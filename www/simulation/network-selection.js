/* Sparse planning model, independent of passenger assignment and timetables. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.networkSelectionModel=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const MAX_GROUPS=50000,MAX_REFERENCES=500000,MAX_PAIRS=20000,TRANSFER_OD_LIMIT=2000;
 function build(candidates,od,{limit,preferredKm,costWeight=1,transferWeight=.75,fixedKm=0,compact=false,required=[],baselineIds=null,loss=0,corridors=[],stopCost=null}){
  if(!candidates.length)throw Error('Brak linii kandydujących do MILP');
  const byCell=new Map();
  candidates.forEach((l,i)=>{for(const cell of l.cells){if(!byCell.has(cell))byCell.set(cell,[]);byCell.get(cell).push(i)}});
  // Only for the bounded transfer search: favor shorter route combinations.
  const shortByCell=new Map(), baselineSet=new Set(baselineIds||[]);
  function short(cell){
   if(!shortByCell.has(cell)){
    const all=[...(byCell.get(cell)||[])].sort((a,b)=>(compact?candidates[b].cells.size-candidates[a].cells.size:candidates[a].km-candidates[b].km)||a-b);
    shortByCell.set(cell,compact&&baselineIds?[...new Set([...all.slice(0,8),...all.filter(i=>baselineSet.has(i)).slice(0,4),...all.filter(i=>candidates[i].corridorRole).slice(0,6)])]:all.slice(0,12));
   }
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
   if(transferSearch<(compact?60000:TRANSFER_OD_LIMIT)){
    transferSearch++;
    const directIds=new Set(direct),seen=new Set();
    for(const i of short(f.ak))for(const j of short(f.bk)){
     if(i===j||directIds.has(i)||directIds.has(j))continue;
     const k=pairKey(i,j);
     if(seen.has(k)||!canTransfer(i,j))continue;
     seen.add(k);alternatives.push({k,cost:candidates[i].km+candidates[j].km,baseline:baselineSet.has(i)&&baselineSet.has(j),corridor:!!(candidates[i].corridorRole||candidates[j].corridorRole)});
    }
    alternatives.sort((x,y)=>x.cost-y.cost||x.k.localeCompare(y.k));
   }
   const transfers=[...new Set([...alternatives.slice(0,6),...(compact?[...alternatives.filter(v=>v.baseline).slice(0,2),...alternatives.filter(v=>v.corridor).slice(0,3)]:[])].map(v=>v.k))].sort().filter((k,i,a)=>pairIds.has(k)||pairs.length+a.slice(0,i+1).filter(x=>!pairIds.has(x)).length<=MAX_PAIRS);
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
  const rate=Math.max(1,total*(compact?.00065:.001))*Math.max(.000001,costWeight)/Math.max(1,preferredKm);
  const cost=l=>compact&&Number.isFinite(l.serviceCost)?l.serviceCost+Math.max(0,fixedKm):l.km+Math.max(0,fixedKm);
  const requiredGroups=[...new Map(required.map(g=>{const ids=[...new Set(g)].sort((a,b)=>a-b);if(!ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>=candidates.length))throw Error('Nieprawidłowa grupa ochrony miejsca');return [ids.join(','),ids]})).values()];
  if(requiredGroups.length>5000||requiredGroups.reduce((n,g)=>n+g.length,0)>500000)throw Error('Zbyt duży model ochrony dostępności');
  const input={mode:'network-selection',costs:candidates.map(l=>Math.max(.000001,cost(l)*rate)),pairs,coverage,required:requiredGroups,
   maxLines:Math.min(candidates.length,Math.max(1,Math.floor(limit))),transferWeight};
  // Single activation per physical stop, not one charge per route.
  // Existing OSM stops can be cheaper than creating a new stop.
  if(stopCost){
   const stops=new Map(),groups=new Map();
   candidates.forEach((l,i)=>{for(const k of l.stops){if(!stops.has(k))stops.set(k,[]);stops.get(k).push(i)}});
   for(const [k,ids] of stops){const cost=Number(stopCost(k))*rate;if(!(cost>0&&Number.isFinite(cost)))continue;
    const key=ids.join(','),v=groups.get(key)||[0,ids];v[0]+=cost;groups.set(key,v)}
   input.stopCosts=[...groups.values()];
   if(input.stopCosts.length>25000||input.stopCosts.reduce((n,g)=>n+g[1].length,0)>500000)throw Error('Zbyt duży model kosztów przystanków');
  }
  if(corridors.length)input.corridors=corridors.map(c=>({capacity:c.capacity,through:c.through,demand:c.peak,target:c.desired,...(c.maxThrough?{maxThrough:c.maxThrough}:{}),shortageCost:Math.max(3,rate*2),duplicateCost:Math.max(.001,c.km*6*rate)}));
  if(baselineIds){
   const b=new Set(baselineIds),active=pairs.map(([i,j])=>b.has(i)&&b.has(j));
   const baseline=coverage.reduce((n,[w,d,t])=>n+(d.some(i=>b.has(i))||t.some(i=>active[i])?w:0),0);
   input.minServed=baseline*(1-loss);
   input.seedLines=[...b];
  }
  return {input,total,modeledDemand,omittedDemand,uncoveredDemand,transferSearch};
 }
 function verify(model,result){
  const n=model.input.costs.length,ids=result?.selected;
  if(!result?.ok||!Array.isArray(ids)||!ids.length||ids.length>model.input.maxLines||
     new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>=n))
   throw Error(result?.error||'MILP nie zwrócił prawidłowego zestawu linii');
  const selected=new Set(ids);
  if(!(model.input.required||[]).every(g=>g.some(i=>selected.has(i))))throw Error('MILP naruszył ochronę miejscowości lub generatorów');
  const active=model.input.pairs.map(([a,b])=>selected.has(a)&&selected.has(b));
  let direct=0,transfer=0;
  for(const [w,d,t] of model.input.coverage){if(d.some(i=>selected.has(i)))direct+=w;else if(t.some(i=>active[i]))transfer+=w}
  if(direct+transfer+Math.max(.001,(model.input.minServed||0)*1e-8)<(model.input.minServed||0))throw Error('MILP naruszył minimalny potencjał obsługi');
  const corridorResults=(model.input.corridors||[]).map(c=>{const capacity=c.capacity.reduce((n,[i,v])=>n+(selected.has(i)?v:0),0),lines=c.through.filter(i=>selected.has(i)).length,shortage=Math.max(0,c.demand-capacity),duplicates=Math.max(0,lines-c.target);const excess=c.maxThrough?Math.max(0,lines-c.maxThrough):0;if(excess&&!result.corridorLimitRelaxed)throw Error('MILP przekroczył limit dwóch linii na korytarzu');return {capacity,lines,shortage,duplicates,excess,cost:shortage*c.shortageCost+duplicates*c.duplicateCost}});
  const stopCost=(model.input.stopCosts||[]).reduce((n,[v,ls])=>n+(ls.some(i=>selected.has(i))?v:0),0);
  const cost=ids.reduce((v,i)=>v+model.input.costs[i],0)+corridorResults.reduce((n,c)=>n+c.cost,0)+stopCost,score=direct+model.input.transferWeight*transfer-cost;
  for(const [k,v] of Object.entries({direct,transfer,cost,score})){
   if(!Number.isFinite(result[k])||Math.abs(result[k]-v)>Math.max(.0001,Math.abs(v)*1e-8))
    throw Error('Niezgodny bilans MILP sieci: '+k);
  }
  return {selected:ids.slice(),direct,transfer,cost,score,optimal:result.optimal===true,
   gap:Number.isFinite(result.gap)?result.gap:null,selectionSource:result.selectionSource||'milp',solverDiagnostics:result.solverDiagnostics||[],fallbackDiagnostics:result.fallbackDiagnostics||null,corridorExcess:Number.isFinite(result.corridorExcess)?result.corridorExcess:null,total:model.total,modeledDemand:model.modeledDemand,
   omittedDemand:model.omittedDemand,uncoveredDemand:model.uncoveredDemand,transferSearch:model.transferSearch,
   candidates:n,groups:model.input.coverage.length,pairs:model.input.pairs.length,stopCost,corridorLimitRelaxed:!!result.corridorLimitRelaxed,corridors:corridorResults};
 }
 return {build,verify};
});
