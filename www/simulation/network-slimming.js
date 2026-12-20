/* Model and independent checks for pruning an existing network. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.networkSlimmingModel=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function build({costs,fixed,required,assignment,maxLegLoss}){
  const n=costs.length,fixedSet=new Set(fixed),hard=new Map(),groups=new Map();
  const ids=g=>[...new Set(g)].sort((a,b)=>a-b);
  for(const g of required){
   const list=ids(g);
   if(list.length&&!list.some(i=>fixedSet.has(i)))hard.set(list.join(','),list);
  }
  let fixedLegs=0,totalLegs=0;
  for(const [,w,alts] of assignment.groups){
   if(!Number.isFinite(w)||w<=0)continue;
   const list=ids(alts.map(([p])=>assignment.plans[p]?.line));
   if(!list.length||list.some(i=>!Number.isInteger(i)||i<0||i>=n))throw Error('Niespójna relacja bazowa');
   totalLegs+=w;
   if(list.some(i=>fixedSet.has(i))){fixedLegs+=w;continue}
   const k=list.join(','),old=groups.get(k);
   if(old)old[0]+=w;else groups.set(k,[w,list]);
  }
  if(!(totalLegs>0))throw Error('Brak bazowych wsiadań');
  const requiredGroups=[...hard.values()],legGroups=[...groups.values()];
  if(requiredGroups.length+legGroups.length>60000||
    requiredGroups.reduce((v,g)=>v+g.length,0)+legGroups.reduce((v,[,g])=>v+g.length,0)>700000)
   throw Error('Za duży model redukcji. Zmniejsz próg kandydatów.');
  return {mode:'network-slimming',costs,fixed:ids(fixed),required:requiredGroups,legGroups,fixedLegs,maxLegLoss};
 }
 function verify(input,result){
  const s=result?.selected,n=input.costs.length;
  if(!result?.ok||!Array.isArray(s)||!s.length||new Set(s).size!==s.length||
    s.some(i=>!Number.isInteger(i)||i<0||i>=n))throw Error(result?.error||'Nieprawidłowy zestaw linii');
  const set=new Set(s),has=g=>g.some(i=>set.has(i));
  if(!input.fixed.every(i=>set.has(i))||!input.required.every(has))throw Error('MILP naruszył ochronę linii lub punktów');
  let dropped=0,total=input.fixedLegs;
  for(const [w,g] of input.legGroups){total+=w;if(!has(g))dropped+=w}
  const cost=s.reduce((v,i)=>v+input.costs[i],0),eps=Math.max(.001,total*1e-8);
  if(dropped>input.maxLegLoss*total+eps)throw Error('MILP przekroczył limit utraty odcinków podróży');
  for(const [k,v] of Object.entries({totalLegs:total,droppedLegs:dropped,cost})){
   if(!Number.isFinite(result[k])||Math.abs(result[k]-v)>Math.max(.001,Math.abs(v)*1e-8))throw Error('Niezgodny bilans MILP: '+k);
  }
  return {selected:s.slice(),totalLegs:total,droppedLegs:dropped,cost,optimal:result.optimal===true,gap:Number.isFinite(result.gap)?result.gap:null};
 }
 // before indexes are global line indexes; after groups index into selected.
 function preservesComponents(before,selected,after){
  const newGroups=new Map();
  after.forEach((g,j)=>g.forEach(i=>newGroups.set(selected[i],j)));
  return before.every(g=>{
   const retained=g.filter(i=>newGroups.has(i));
   return retained.length>0&&retained.every(i=>newGroups.get(i)===newGroups.get(retained[0]));
  });
 }
 // Append a new catchment in front of an existing feeder without changing
 // its original alignment/stops, and without repeating any road vertex.
 function prependFeeder(line,link,oldStops,linkStops,pointKey,maxKm){
  if(!line?.path?.length||!link?.path?.length||!(link.km>0)||line.km+link.km>maxKm||
    pointKey(link.path.at(-1))!==pointKey(line.path[0]))return null;
  const shift=link.path.length-1,path=link.path.slice(0,-1).concat(line.path);
  if(new Set(path.map(pointKey)).size!==path.length)return null;
  const stops=[...new Set([...linkStops,...oldStops.map(i=>i+shift),0,shift,path.length-1])].sort((a,b)=>a-b);
  return {path,km:line.km+link.km,stops,shift};
 }
 function costs(fleet,km){return 1+2*Math.max(0,fleet)+Math.max(0,km)/50}
 function parseSettings(rawLoss,rawThreshold){
  const validRaw=v=>(typeof v==='string'&&v.trim()!=='')||typeof v==='number';
  const percent=Number(rawLoss),threshold=Number(rawThreshold);
  if(!validRaw(rawLoss)||!Number.isFinite(percent)||percent<0||percent>10)
   throw Error('Dopuszczalna utrata podróży: wpisz liczbę od 0 do 10%.');
  if(!validRaw(rawThreshold)||!Number.isInteger(threshold)||threshold<1||threshold>10000)
   throw Error('Próg kandydatów: wpisz całkowitą liczbę od 1 do 10000 wsiadań/dobę.');
  return {lossTolerance:percent/100,thresholdBoardings:threshold};
 }
 return {build,verify,preservesComponents,prependFeeder,costs,parseSettings};
});
