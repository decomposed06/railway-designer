/* Sparse planning model, independent of passenger assignment and timetables. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.networkSelectionModel=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const MAX_GROUPS=50000,MAX_REFERENCES=500000,MAX_PAIRS=20000,TRANSFER_OD_LIMIT=2000;
 function build(candidates,od,{limit,preferredKm,costWeight=1,transferWeight=.75,fixedKm=0}){
  if(!candidates.length)throw Error('Brak linii kandydujących do MILP');
  const byCell=new Map();
  candidates.forEach((l,i)=>{for(const cell of l.cells){if(!byCell.has(cell))byCell.set(cell,[]);byCell.get(cell).push(i)}});
  // Only for the bounded transfer search: favor shorter route combinations.
  const shortByCell=new Map();
  function short(cell){
   if(!shortByCell.has(cell))shortByCell.set(cell,[...(byCell.get(cell)||[])].sort((a,b)=>candidates[a].km-candidates[b].km||a-b).slice(0,12));
   return shortByCell.get(cell);
  }
  const transferable=new Map(),intersects=(a,b)=>{if(a.size>b.size)[a,b]=[b,a];for(const k of a)if(b.has(k))return true;return false};
  function pairKey(a,b){return a<b?a+','+b:b+','+a}
  function canTransfer(a,b){
   const k=pairKey(a,b);
   if(!transferable.has(k))transferable.set(k,intersects(candidates[a].stops,candidates[b].stops));
   return transferable.get(k);
  }
  const pairs=[],pairIds=new Map(),coverage=[],groups=new Map();
  let total=0,modeledDemand=0,omittedDemand=0,uncoveredDemand=0,refs=0,transferSearch=0;
  for(const f of od){
   if(!Number.isFinite(f.n)||f.n<=0||f.ak===f.bk)continue;
   total+=f.n;
   const a=byCell.get(f.ak)||[],b=byCell.get(f.bk)||[];
   if(!a.length||!b.length){uncoveredDemand+=f.n;continue}
   const bs=new Set(b),direct=a.filter(i=>bs.has(i));
   const alternatives=[];
   // A transfer is valid in this approximate planning model only where
   // both proposed routes have the same planned stop. The full assignment
   // subsequently uses actual walking network, direction and service.
   if(transferSearch<TRANSFER_OD_LIMIT){
    transferSearch++;
    const directIds=new Set(direct),seen=new Set();
    for(const i of short(f.ak))for(const j of short(f.bk)){
     if(i===j||directIds.has(i)||directIds.has(j))continue;
     const k=pairKey(i,j);
     if(seen.has(k)||!canTransfer(i,j))continue;
     seen.add(k);alternatives.push({k,cost:candidates[i].km+candidates[j].km});
    }
    alternatives.sort((x,y)=>x.cost-y.cost||x.k.localeCompare(y.k));
   }
   const transfers=alternatives.slice(0,6).map(v=>v.k).sort();
   if(!direct.length&&!transfers.length){uncoveredDemand+=f.n;continue}
   const signature=direct.join(',')+'|'+transfers.join(';'),existing=groups.get(signature);
   if(existing){existing[0]+=f.n;modeledDemand+=f.n;continue}
   if(coverage.length>=MAX_GROUPS||refs+direct.length+transfers.length>MAX_REFERENCES||
      pairs.length+transfers.filter(k=>!pairIds.has(k)).length>MAX_PAIRS){omittedDemand+=f.n;continue}
   const ids=transfers.map(k=>{
    if(!pairIds.has(k)){pairIds.set(k,pairs.length);pairs.push(k.split(',').map(Number))}
    return pairIds.get(k)
   });
   const row=[f.n,direct,ids];groups.set(signature,row);coverage.push(row);
   refs+=direct.length+ids.length;modeledDemand+=f.n;
  }
  const rate=Math.max(1,total*.001)*Math.max(.000001,costWeight)/Math.max(1,preferredKm);
  const input={mode:'network-selection',costs:candidates.map(l=>Math.max(.000001,(l.km+Math.max(0,fixedKm))*rate)),pairs,coverage,
   maxLines:Math.min(candidates.length,Math.max(1,Math.floor(limit))),transferWeight};
  return {input,total,modeledDemand,omittedDemand,uncoveredDemand,transferSearch};
 }
 function verify(model,result){
  const n=model.input.costs.length,ids=result?.selected;
  if(!result?.ok||!Array.isArray(ids)||!ids.length||ids.length>model.input.maxLines||
     new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>=n))
   throw Error(result?.error||'MILP nie zwrócił prawidłowego zestawu linii');
  const selected=new Set(ids);
  const active=model.input.pairs.map(([a,b])=>selected.has(a)&&selected.has(b));
  let direct=0,transfer=0;
  for(const [w,d,t] of model.input.coverage){if(d.some(i=>selected.has(i)))direct+=w;else if(t.some(i=>active[i]))transfer+=w}
  const cost=ids.reduce((v,i)=>v+model.input.costs[i],0),score=direct+model.input.transferWeight*transfer-cost;
  for(const [k,v] of Object.entries({direct,transfer,cost,score})){
   if(!Number.isFinite(result[k])||Math.abs(result[k]-v)>Math.max(.0001,Math.abs(v)*1e-8))
    throw Error('Niezgodny bilans MILP sieci: '+k);
  }
  return {selected:ids.slice(),direct,transfer,cost,score,optimal:result.optimal===true,
   gap:Number.isFinite(result.gap)?result.gap:null,total:model.total,modeledDemand:model.modeledDemand,
   omittedDemand:model.omittedDemand,uncoveredDemand:model.uncoveredDemand,transferSearch:model.transferSearch,
   candidates:n,groups:model.input.coverage.length,pairs:model.input.pairs.length};
 }
 return {build,verify};
});
