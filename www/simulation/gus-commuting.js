/* GUS margins and historical OD priors. No artificial workplaces or persons. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.gusCommutingModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const sum=a=>a.reduce((x,y)=>x+y,0),pair=(a,b)=>a+'|'+b;
 function code(s){s=String(s||'');return /^\d{7}$/.test(s)?(/[45]$/.test(s)?s.slice(0,6)+'3':s):null}
 function valid(data){return data?.version===1&&Number.isInteger(data.year)&&data.units&&Object.keys(data.units).length>0&&Object.entries(data.units).every(([k,u])=>code(k)===k&&['population','residentsWorking','workplaceWorkers'].every(f=>Number.isFinite(u[f])&&u[f]>=0)&&u.population>0&&u.residentsWorking<=u.population)&&Array.isArray(data.flows)&&data.flows.every(r=>Array.isArray(r)&&r.length===3&&code(r[0])===r[0]&&code(r[1])===r[1]&&Number.isSafeInteger(r[2])&&r[2]>=0)}
 function margins({origins,jobs,locate,rate,data}){
  if(data&&!valid(data))throw Error('Nieprawidłowe dane kalibracji GUS');
  const units=data?.units||{},originCodes=origins.map(h=>code(locate(h.p)?.municipality)||'?'),jobCodes=jobs.map(j=>code(locate(j.p)?.municipality)||'?');
  const homeTotals=new Map(),jobTotals=new Map();
  origins.forEach((h,i)=>homeTotals.set(originCodes[i],(homeTotals.get(originCodes[i])||0)+h.n));jobs.forEach((j,i)=>jobTotals.set(jobCodes[i],(jobTotals.get(jobCodes[i])||0)+j.n));
  const rows=origins.map((h,i)=>h.n*(units[originCodes[i]]?units[originCodes[i]].residentsWorking/units[originCodes[i]].population:rate));
  const cols=jobs.map((j,i)=>{const k=jobCodes[i],u=units[k];return j.n*(u?Math.min(1,u.workplaceWorkers/jobTotals.get(k)):1)});
  const local=new Set([...homeTotals.keys(),...jobTotals.keys()].filter(k=>k!=='?')),observed=new Map(),out=new Map(),incoming=new Map();let externalIn=0,externalOut=0;
  for(const [a,b,n] of data?.flows||[]){if(a===b)continue;observed.set(pair(a,b),(observed.get(pair(a,b))||0)+n);out.set(a,(out.get(a)||0)+n);incoming.set(b,(incoming.get(b)||0)+n);if(local.has(a)&&!local.has(b))externalOut+=n;if(!local.has(a)&&local.has(b))externalIn+=n}
  // Published OD is historical and not a complete census of every daily trip;
  // external relations remain diagnostic, not invented trips or hard zeroes.
  const summary={year:data?.year??null,matrixYear:data?.matrixYear??null,mode:data?'BDL'+(observed.size?' + NSP (priorytety OD)':''):'model grawitacyjny',populationCovered:sum(origins.map((h,i)=>units[originCodes[i]]?h.n:0)),population:sum(origins.map(h=>h.n)),workers:sum(rows),positions:sum(cols),externalIn,externalOut,municipalities:[...local].sort().map(k=>({code:k,name:units[k]?.name||k,population:homeTotals.get(k)||0,bdlResidentsWorking:units[k]?.residentsWorking??null,bdlWorkplaceWorkers:units[k]?.workplaceWorkers??null,declaredJobs:jobTotals.get(k)||0}))};
  const hasMatrix=observed.size>0;
  function prior(a,b){if(!hasMatrix||!units[a]||!units[b])return null;if(a===b)return Math.max(1,units[a].residentsWorking-(out.get(a)||0));return (observed.get(pair(a,b))||0)+1}
  return {rows,cols,originCodes,jobCodes,summary,prior,hasMatrix};
 }
 function calibrateKernel(kernel,rows,cols,m){
  if(!m.hasMatrix)return;
  const as=[...new Set(m.originCodes)],bs=[...new Set(m.jobCodes)],ai=new Map(as.map((k,i)=>[k,i])),bi=new Map(bs.map((k,i)=>[k,i])),ri=m.originCodes.map(k=>ai.get(k)),ci=m.jobCodes.map(k=>bi.get(k)),nr=as.length,nc=bs.length,base=Array.from({length:nr},()=>new Float64Array(nc)),r=new Float64Array(nr),c=new Float64Array(nc);
  for(let i=0;i<rows.length;i++){r[ri[i]]+=rows[i];for(let j=0;j<cols.length;j++)base[ri[i]][ci[j]]+=kernel[i][j]*rows[i]*cols[j]}
  for(let j=0;j<cols.length;j++)c[ci[j]]+=cols[j];
  const totalRows=Math.max(1,sum(rows));const target=base.map((rr,i)=>Float64Array.from(rr,(v,j)=>m.prior(as[i],bs[j])??Math.max(1e-30,v/totalRows)));
  for(let t=0;t<100;t++){
   for(let i=0;i<nr;i++){const n=sum(target[i]);if(n>0)for(let j=0;j<nc;j++)target[i][j]*=r[i]/n}
   for(let j=0;j<nc;j++){let n=0;for(let i=0;i<nr;i++)n+=target[i][j];if(n>0)for(let i=0;i<nr;i++)target[i][j]*=c[j]/n}
  }
  const ratio=base.map((rr,i)=>Float64Array.from(rr,(v,j)=>v>0?Math.max(1e-8,Math.min(1e8,target[i][j]/v)):1));
  for(let i=0;i<rows.length;i++)for(let j=0;j<cols.length;j++)kernel[i][j]*=ratio[ri[i]][ci[j]];
  m.summary.odTargets=as.flatMap((a,i)=>bs.map((b,j)=>({from:a,to:b,target:target[i][j]}))).filter(v=>v.target>0.001);
 }
 return {valid,margins,calibrateKernel};
});
