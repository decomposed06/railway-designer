/* Build longer through-line alternatives from actual routed sections.
   This module does not mutate the source network or claim timetable feasibility. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.networkCompactModel=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function settings(rawLoss){
  const valid=rawLoss!==null&&rawLoss!==''&&(typeof rawLoss==='number'||typeof rawLoss==='string'&&rawLoss.trim()!=='');
  const loss=Number(rawLoss);
  if(!valid||!Number.isFinite(loss)||loss<0||loss>10)throw Error('Dopuszczalna utrata podróży: wpisz liczbę od 0 do 10%.');
  return {loss:loss/100};
 }
 // The same takt and vehicle run through every section. For an hourly
 // profile the busiest constituent section determines required capacity.
 // The actual new through demand is verified by a full reassignment.
 function profile(line){
  if(Array.isArray(line.diag?.hours)&&line.diag.hours.length===24)
   return line.diag.hours.map(h=>Math.max(0,...h.map(Number)));
  if(Array.isArray(line.hourly)&&line.hourly.length===24)return line.hourly.map(v=>Math.max(0,Number(v)||0));
  return null;
 }
 function estimateService(km,hourly,occupancy=.75){
  if(!Array.isArray(hourly)||hourly.length!==24||hourly.some(x=>!Number.isFinite(x)||x<0)||
    !Number.isFinite(km)||km<=0||!(occupancy>0&&occupancy<=1))return null;
  let best=null;
  for(const [type,capacity,weight] of [['mini',30,.65],['solo',80,1],['articulated',120,1.35]]){
   const intervals=hourly.map(p=>p<=0?0:[120,60,30,20,10].find(t=>60/t*capacity*occupancy>=p-1e-8)??-1);
   if(intervals.includes(-1))continue;
   const active=intervals.filter(t=>t>0),cycle=2*km/25*60+10;
   const buses=active.length?Math.max(...active.map(t=>Math.ceil(cycle/t))):1;
   const vehicleKm=2*km*Math.max(1,active.reduce((n,t)=>n+60/t,0));
   const cost=2*buses*(.75+.25*weight)+vehicleKm/50*weight;
   const plan={type,intervals,buses,vehicleKm,cost,maxPeak:Math.max(...hourly)};
   if(!best||cost<best.cost)best=plan;
  }
  return best;
 }
 function combinedProfile(a,b){
  return a&&b?a.map((p,h)=>Math.max(p,b[h])):null;
 }
 function join(a,b,link,pointKey,maxKm){
  if(!a?.path?.length||!b?.path?.length||!link?.path?.length||
   ![a.km,b.km,link.km].every(x=>Number.isFinite(x)&&x>=0)||a.km+b.km+link.km>maxKm||
   pointKey(a.path.at(-1))!==pointKey(link.path[0])||pointKey(b.path[0])!==pointKey(link.path.at(-1)))return null;
  const offset=a.path.length+link.path.length-2,path=a.path.concat(link.path.slice(1),b.path.slice(1));
  if(new Set(path.map(pointKey)).size!==path.length)return null;
  const stops=[...new Set([...a.stops,...b.stops.map(i=>i+offset),a.path.length-1,offset,0,path.length-1])].sort((a,b)=>a-b);
  return {path,km:a.km+b.km+link.km,stops,hourlyProfile:combinedProfile(a.hourlyProfile,b.hourlyProfile),tier:a.tier==='main'||b.tier==='main'?'main':a.tier==='secondary'||b.tier==='secondary'?'secondary':'peripheral'};
 }
 // Extend one terminal without rerouting or deleting any existing stops.
 // Only the newly appended road vertices must be disjoint from the old path.
 function extendTerminal(line,link,side,pointKey,maxKm){
  if(line.circular||line.oneWay||line.manualDirections||!['start','end'].includes(side)||
   !line?.path?.length||!Array.isArray(line.stops)||!link?.path?.length||
   !(link.km>0)||!Number.isFinite(line.km)||line.km+link.km>maxKm)return null;
  const start=side==='start';
  if(pointKey(start?link.path.at(-1):link.path[0])!==pointKey(start?line.path[0]:line.path.at(-1)))return null;
  const added=start?link.path.slice(0,-1):link.path.slice(1),keys=added.map(pointKey),old=new Set(line.path.map(pointKey));
  if(!keys.length||keys.some(k=>old.has(k))||new Set(keys).size!==keys.length)return null;
  const path=start?added.concat(line.path):line.path.concat(added),shift=start?added.length:0;
  const stops=[...new Set([0,...line.stops.map(i=>i+shift),path.length-1])].sort((a,b)=>a-b);
  return {path,km:line.km+link.km,stops,shift};
 }
 // Extra workplace riders may occupy the original sections as well. Use
 // a conservative hourly addition for pricing, not a cheap empty extension.
 function extensionService(lineKm,newKm,existing,extra,occupancy){
  if(!Array.isArray(existing)||!Array.isArray(extra)||existing.length!==24||extra.length!==24)return null;
  const old=estimateService(lineKm,existing,occupancy),hourly=existing.map((p,h)=>p+extra[h]);
  const service=estimateService(newKm,hourly,occupancy);
  return old&&service?{service,hourly,costIncrease:service.cost-old.cost}:null;
 }
 function reverse(l){return {...l,path:l.path.slice().reverse(),stops:l.stops.map(i=>l.path.length-1-i).reverse()}}
 // Two rounds of disjoint greedy chaining, retaining the best alternatives
 // independently for MILP. Prefer a nearby terminal, few added km and a
 // through route in the preferred length range; no cycles or shared vertices.
 async function candidates(lines,{distance,pointKey,route,canReverse,preferredKm,maxKm,maxAdded=800,occupancy=.75,progress=async()=>{}}){
  const original=lines.map((l,i)=>{const hourlyProfile=profile(l);return {...l,hourlyProfile,service:estimateService(l.km,hourlyProfile,occupancy),parts:[i]}}),out=[],seen=new Set(),cache=new Map();
  let active=original,tests=0;
  const links=new Map();
  const reversible=l=>{
   if(l.circular||l.oneWay)return false;
   if(!cache.has(l.path))cache.set(l.path,canReverse(l.path));
   return cache.get(l.path);
  };
  const orientations=l=>l.circular||l.oneWay?[]:reversible(l)?[l,reverse(l)]:[l];
  const signature=l=>{const a=l.path.map(pointKey).join(';'),b=l.path.slice().reverse().map(pointKey).join(';');return a<b?a:b};
  for(let round=0;round<3&&active.length>1&&out.length<maxAdded;round++){
   const choices=[],oriented=active.map(orientations);
   for(let i=0;i<active.length&&out.length<maxAdded;i++){
    const a=active[i],options=[];
    if(a.km>=maxKm-1)continue;
    for(let j=0;j<active.length;j++){
     if(j===i||active[j].km+a.km>maxKm)continue;
     for(const A of oriented[i])for(const B of oriented[j]){
      const d=distance(A.path.at(-1),B.path[0]);
      // A connector should be short relative to the combined lines.
      if(d>Math.min(3,Math.max(.7,(A.km+B.km)*.3)))continue;
      options.push({A,B,j,d,score:d+Math.abs(preferredKm-A.km-B.km)*.08});
     }
    }
    options.sort((a,b)=>a.score-b.score||a.j-b.j);
    const local=[],usedPartners=new Set();
    for(const o of options.slice(0,20)){
     if(local.length>=4)break;
     if(usedPartners.has(o.j))continue;
     const end=o.A.path.at(-1),start=o.B.path[0];
     const connection=pointKey(end)+'>'+pointKey(start);
     if(!links.has(connection)){links.set(connection,pointKey(end)===pointKey(start)?{path:[end],km:0}:await route(end,start));tests++}
     const link=links.get(connection);
     if(!link||link.km>Math.min(4,Math.max(1,(o.A.km+o.B.km)*.4)))continue;
     const l=join(o.A,o.B,link,pointKey,maxKm);if(!l)continue;
     l.service=estimateService(l.km,l.hourlyProfile,occupancy);
     // A candidate with inadequate vehicle capacity is not a valid merge.
     if(!l.service||!o.A.service||!o.B.service)continue;
     usedPartners.add(o.j);
     l.parts=[...a.parts,...active[o.j].parts].sort((x,y)=>x-y);
     const saving=o.A.service.cost+o.B.service.cost-l.service.cost;
     const score=link.km+Math.abs(preferredKm-l.km)*.11-(Math.min(a.km,active[o.j].km)<5?1:0)-saving*.5;
     local.push({i,j:o.j,l,score});
    }
    local.sort((a,b)=>a.score-b.score||a.j-b.j);
    for(const c of local.slice(0,3)){
     choices.push(c);
     const key=signature(c.l);
     if(!seen.has(key)&&out.length<maxAdded){seen.add(key);out.push(c.l)}
    }
    if(i%5===0||i+1===active.length)await progress(round+1,i+1,active.length,out.length);
   }
   const used=new Set(),joined=[];
   choices.sort((a,b)=>a.score-b.score||a.i-b.i||a.j-b.j);
   for(const c of choices){if(used.has(c.i)||used.has(c.j))continue;used.add(c.i);used.add(c.j);joined.push(c.l)}
   if(!joined.length)break;
   active=active.filter((_,i)=>!used.has(i)).concat(joined);
  }
  return {routes:out,original,tests,rounds:active.length,merged:original.length-active.length};
 }
 // The bounded MILP coverage model cannot see every walking/transfer
 // alternative. Rank original routes against the actual unserved OD for
 // a repair pass, rather than forcing an arbitrary route count.
 function recoveryOrder(fallbacks,missed,key){
  const byCell=new Map(),scores=new Float64Array(fallbacks.length);
  fallbacks.forEach((f,i)=>{for(const k of f.cells){if(!byCell.has(k))byCell.set(k,[]);byCell.get(k).push(i)}});
  for(const f of missed||[]){
   if(!Number.isFinite(f.n)||f.n<=0||!f.a||!f.b)continue;
   const a=byCell.get(key(f.a))||[],b=byCell.get(key(f.b))||[],bs=new Set(b);
   for(const i of a)scores[i]+=f.n*(bs.has(i)?1:f.reason==='origin'?.5:.2);
   for(const i of b)if(!a.includes(i))scores[i]+=f.n*(f.reason==='destination'?.5:.2);
  }
  return fallbacks.map((f,i)=>({f,score:scores[i]})).sort((a,b)=>b.score-a.score||(b.f.boarding||0)-(a.f.boarding||0)).map(x=>x.f);
 }
 // The existing project's assignment is allowed to use its historic
 // fallback for an incomplete saved direction. A generated candidate is
 // never accepted on that basis; invalid working routes can be excluded.
 function directionalRoutes(routes,getDirections,policy='strict'){
  if(!['strict','reference','working'].includes(policy))throw Error('Nieznany tryb weryfikacji kierunków');
  const complete=[],incomplete=[];
  for(const l of routes){
   const vs=getDirections(l),expected=l.circular||l.oneWay?1:2;
   if(Array.isArray(vs)&&vs.length===expected&&vs.every(v=>v?.path?.length>=2))complete.push(l);
   else incomplete.push(l);
  }
  const names=incomplete.map(l=>String(l.name));
  if(policy==='strict'&&names.length)throw Error('Brak pełnych kierunków: '+names.join(', '));
  if(policy==='working'&&!complete.length)throw Error('Żadna linia robocza nie ma pełnego legalnego przebiegu');
  return {routes:policy==='working'?complete:routes,issues:names};
 }
 function verifyQuality(base,trial,loss){
  if(!base||!trial||!Number.isFinite(base.served)||!Number.isFinite(trial.served)||!Number.isFinite(trial.direct)||base.served<=0||trial.served<0||trial.direct<0||trial.direct>trial.served+1e-6)throw Error('Brak wiarygodnego przypisania bazowego');
  if(base.weightedId!==trial.weightedId||!base.weightedId)throw Error('Popyt zmienił się podczas porównania');
  const lost=Math.max(0,base.served-trial.served),fraction=lost/base.served;
  return {ok:fraction<=loss+1e-8,baseServed:base.served,served:trial.served,lost,fraction,
   directShare:trial.served>0?trial.direct/trial.served:0,weightedId:base.weightedId};
 }
 return {settings,join,candidates,verifyQuality,profile,estimateService,combinedProfile,recoveryOrder,directionalRoutes,extendTerminal,extensionService};
});
