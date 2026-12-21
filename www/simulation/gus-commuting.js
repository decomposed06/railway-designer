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
 // Fit a positive matrix, then allocate integers without violating either margin.
 // Floors are clipped if IPF has not fully converged; the residual is always
 // feasible because each block is a complete bipartite graph.
 function allocateMatrix(weights,rows,cols){
  const nr=rows.length,nc=cols.length,r=Array.from(rows),c=Array.from(cols);
  if(sum(r)!==sum(c))throw Error('GUS: różne marginesy macierzy');
  const out=Array.from({length:nr},()=>new Float64Array(nc));
  if(!sum(r))return {out,fit:out};
  const u=new Float64Array(nr),v=new Float64Array(nc);v.fill(1);
  for(let t=0;t<100;t++){
   for(let i=0;i<nr;i++){let n=0;for(let j=0;j<nc;j++)n+=weights[i][j]*v[j];u[i]=r[i]?r[i]/n:0}
   for(let j=0;j<nc;j++){let n=0;for(let i=0;i<nr;i++)n+=weights[i][j]*u[i];v[j]=c[j]?c[j]/n:0}
   let error=0;for(let i=0;i<nr;i++){let n=0;for(let j=0;j<nc;j++)n+=weights[i][j]*u[i]*v[j];error=Math.max(error,Math.abs(n-r[i])/Math.max(1,r[i]))}if(error<1e-7)break;
  }
  const fit=weights.map((w,i)=>Float64Array.from(w,(x,j)=>x*u[i]*v[j])),fractions=[];
  function take(i,j,n){out[i][j]+=n;r[i]-=n;c[j]-=n}
  for(let i=0;i<nr;i++)for(let j=0;j<nc;j++){
   const x=fit[i][j];if(!Number.isFinite(x)||x<0)throw Error('GUS: nieprawidłowy wynik IPF');
   take(i,j,Math.min(r[i],c[j],Math.floor(x)));
   if(x%1>0)fractions.push([x%1,i,j]);
  }
  fractions.sort((a,b)=>b[0]-a[0]);for(const [,i,j] of fractions)if(r[i]&&c[j])take(i,j,1);
  for(let i=0;i<nr;i++)if(r[i])for(let j=0;j<nc&&r[i];j++)if(c[j])take(i,j,Math.min(r[i],c[j]));
  if(sum(r)||sum(c))throw Error('GUS: niezbilansowana macierz całkowita');
  return {out,fit};
 }
 function groups(codes,margins){
  const map=new Map();codes.forEach((k,i)=>{if(!margins[i])return;if(!map.has(k))map.set(k,[]);map.get(k).push(i)});
  return [...map].map(([code,indices])=>({code,indices,total:sum(indices.map(i=>margins[i]))}));
 }
 // First enforce municipal OD quotas; then distribute each quota to actual
 // homes and workplaces, and fit micro-OD within that block. No phantom jobs.
 async function allocateCalibrated(kernel,rows,cols,m,emit,stage=async()=>{}){
  const A=groups(m.originCodes,rows),B=groups(m.jobCodes,cols),nr=A.length,nc=B.length;
  const R=A.map(a=>a.total),C=B.map(b=>b.total);
  const homeWeights=A.map(a=>a.indices.map(()=>new Float64Array(nc)));
  const jobWeights=B.map(b=>b.indices.map(()=>new Float64Array(nr)));
  const weights=A.map(()=>new Float64Array(nc));
  for(let a=0;a<nr;a++)for(let b=0;b<nc;b++){
   let base=0;const I=A[a].indices,J=B[b].indices;
   for(let x=0;x<I.length;x++)for(let y=0;y<J.length;y++){
    const i=I[x],j=J[y],w=Math.max(1e-100,kernel[i][j]);
    homeWeights[a][x][b]+=w*cols[j];jobWeights[b][y][a]+=w*rows[i];base+=w*rows[i]*cols[j];
   }
   weights[a][b]=m.prior(A[a].code,B[b].code)??Math.max(1e-30,base/Math.max(1,sum(R)));
  }
  const {out:quota,fit}=allocateMatrix(weights,R,C);
  m.summary.mode='BDL + NSP (bilans OD)';
  m.summary.odTargets=A.flatMap((a,i)=>B.map((b,j)=>({from:a.code,to:b.code,target:fit[i][j],quota:quota[i][j]}))).filter(v=>v.target>0.001||v.quota);
  const home=A.map((a,i)=>allocateMatrix(homeWeights[i],a.indices.map(k=>rows[k]),Array.from(quota[i])).out);
  const job=B.map((b,j)=>allocateMatrix(jobWeights[j],b.indices.map(k=>cols[k]),A.map((_,i)=>quota[i][j])).out);
  let done=0;
  for(let a=0;a<nr;a++)for(let b=0;b<nc;b++){
   if(!quota[a][b])continue;
   if(++done%5===1)await stage('Kalibracja GUS – przypisanie relacji gminnych',done,nr*nc);
   const I=A[a].indices.filter((_,x)=>home[a][x][b]>0),J=B[b].indices.filter((_,y)=>job[b][y][a]>0);
   const r=A[a].indices.map((_,x)=>home[a][x][b]).filter(n=>n>0),c=B[b].indices.map((_,y)=>job[b][y][a]).filter(n=>n>0);
   const w=I.map(i=>Float64Array.from(J,j=>Math.max(1e-100,kernel[i][j])));
   const {out}=allocateMatrix(w,r,c);
   for(let x=0;x<I.length;x++)for(let y=0;y<J.length;y++)if(out[x][y])emit(I[x],J[y],out[x][y]);
  }
 }
 return {valid,margins,calibrateKernel,allocateCalibrated,allocateMatrix};
});
