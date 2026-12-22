/* Corridor-first planning on actual shared road edges, not city names.
   The first pass uses routed OD demand; the later pass uses measured
   directional hourly loads from independent baseline assignments. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkCorridorModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const key=p=>p.map(x=>Number(x).toFixed(5)).join(',');
 const distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 const edge=(a,b,k=key)=>{const x=k(a),y=k(b);return x<y?x+'|'+y:y+'|'+x};
 const cap={mini:30,solo:80,articulated:120};
 const tripEdges=(path,k=key,d=distance)=>path.slice(1).map((b,i)=>({key:edge(path[i],b,k),km:d(path[i],b)}));
 // Count a routed OD's demand once per physical edge. Do not count
 // every OD reachable near a candidate as if it were already on board.
 function seedPrimary(routed,{minKm=0,maxKm=Infinity,pointKey=key,dist=distance}={}){
  const loads=new Map(),rows=[];
  for(const {route,n} of routed){
   if(!(n>0)||!route?.path?.length)continue;
   const edges=tripEdges(route.path,pointKey,dist),unique=new Map(edges.map(e=>[e.key,e]));
   for(const e of unique.values())if(e.km>0)loads.set(e.key,(loads.get(e.key)||0)+n);
   if(route.km>=minKm&&route.km<=maxKm)rows.push({route,edges:[...unique.values()]});
  }
  let max=0;for(const n of loads.values())max=Math.max(max,n);const threshold=Math.max(25,max*.18),covered=new Set(),chosen=[];
  // Demand, then uncovered passenger-km. A second route must contribute
  // an additional busy road section; no prescribed number of lines.
  while(rows.length){
   let best=-1,score=0,detail=null;
   for(const [i,r] of rows.entries()){
    let value=0,peak=0,km=0;
    for(const e of r.edges){const n=loads.get(e.key)||0;if(!covered.has(e.key)&&n>=threshold){value+=e.km*n;km+=e.km;peak=Math.max(peak,n)}}
    if(km<Math.min(1,Math.max(.35,r.route.km*.25)))continue;
    const s=value/Math.sqrt(Math.max(1,r.route.km));
    if(best<0||peak>detail.peakDaily||peak===detail.peakDaily&&s>score){best=i;score=s;detail={peakDaily:peak,newBusyKm:km}}
   }
   if(best<0)break;
   const r=rows.splice(best,1)[0];for(const e of r.edges)if((loads.get(e.key)||0)>=threshold)covered.add(e.key);
   chosen.push({route:r.route,...detail,score});
  }
  return {chosen,peakDaily:max,threshold,sampledTrips:routed.reduce((n,r)=>n+(r.route&&r.n>0?r.n:0),0),busyEdges:covered.size};
 }
 function roadIndex(routes,{pointKey=key,dist=distance}={}){
  const edges=new Map(),paths=routes.map((r,i)=>{
   const list=tripEdges(r.path,pointKey,dist);
   for(const e of list){if(e.km<=1e-8)continue;let v=edges.get(e.key);if(!v){v={km:e.km,ids:new Set()};edges.set(e.key,v)}v.ids.add(i)}
   return list;
  });
  return {edges,paths};
 }
 // 48 values per physical edge (hour + direction). Reference and working
 // assignments are alternative scenarios, never added to one another.
 function measured(routes,{pointKey=key,dist=distance}={}){
  const index=roadIndex(routes,{pointKey,dist}),loads=new Map();
  for(const [k,e] of index.edges)if(e.ids.size>=2)loads.set(k,new Float64Array(48));
  for(const l of routes){
   const variants=l.directionVariants,results=l.directionResults;
   if(!Array.isArray(variants)||!Array.isArray(results))continue;
   for(const [d,v] of variants.entries()){
    const src=results[d]?.loads;if(!v?.path?.length||!src)continue;
    const targets=v.path.slice(1).map((b,i)=>{const a=v.path[i],k=edge(a,b,pointKey);return {values:loads.get(k),dir:pointKey(a)<pointKey(b)?0:1}});
    for(let h=0;h<24;h++){let n=0;for(let i=0;i<targets.length;i++){n+=Number(src[h*2]?.[i])||0;const t=targets[i];if(t.values)t.values[h*2+t.dir]+=Math.max(0,n)}}
   }
  }
  return loads;
 }
 function corridorProfile(keys,scenarios){
  const hourly=Array(24).fill(0);let peak=0,peakHour=0,peakEdge=keys[0];
  for(const k of keys)for(const m of scenarios){const a=m?.get(k);if(!a)continue;for(let h=0;h<24;h++){const n=Math.max(a[h*2]||0,a[h*2+1]||0);hourly[h]=Math.max(hourly[h],n);if(n>peak){peak=n;peakHour=h;peakEdge=k}}}
  return {hourly,peak,peakHour,peakEdge};
 }
 function discover(routes,scenarios=[],{pointKey=key,dist=distance,minKm=1.5,minLines=3,maxCorridors=120}={}){
  const {edges,paths}=roadIndex(routes,{pointKey,dist}),proposals=[],seen=new Set();
  for(const [i,l] of routes.entries()){
   if(l.circular||l.oneWay||l.manualDirections)continue;
   const list=paths[i],stops=(l.stops||[]).slice().sort((a,b)=>a-b);
   // Restart the scan at higher common-line counts too. Otherwise the
   // first three sharing an approach hide the dense interurban core.
   const maxSupport=list.reduce((n,e)=>Math.max(n,edges.get(e.key)?.ids.size||0),0);
   const thresholds=[...new Set([minLines,4,6,8,12,16,24,32,48,64,maxSupport])].filter(n=>n>=minLines&&n<=maxSupport).sort((a,b)=>a-b);
   for(const count of thresholds)for(let start=0;start<list.length;){
    const first=edges.get(list[start].key);if(first?.ids.size<count||!first){start++;continue}
    let end=start+1,members=new Set(first.ids);
    while(end<list.length){const ids=edges.get(list[end].key)?.ids;if(!ids)break;const common=new Set([...members].filter(j=>ids.has(j)));if(common.size<count)break;members=common;end++}
    const inside=stops.filter(j=>j>=start&&j<=end),a=inside[0],b=inside.at(-1);
    if(inside.length>=2&&b>a){
     const rows=list.slice(a,b),km=rows.reduce((n,e)=>n+e.km,0);
     if(km>=minKm){
      const keys=rows.map(e=>e.key),signature=[...new Set(keys)].sort().join(';');
      if(!seen.has(signature)){seen.add(signature);const p=corridorProfile(keys,scenarios);
       const peakIndex=keys.indexOf(p.peakEdge);let busyStart=peakIndex,busyEnd=peakIndex;
       if(p.peak>0){
        const busy=k=>corridorProfile([k],scenarios).peak>=p.peak*.6;
        while(busyStart>0&&busy(keys[busyStart-1]))busyStart--;
        while(busyEnd+1<keys.length&&busy(keys[busyEnd+1]))busyEnd++;
       }
       const shortA=inside.filter(j=>j<=a+busyStart).at(-1)??a,shortB=inside.find(j=>j>=a+busyEnd+1)??b;
       proposals.push({source:i,a,b,shortA,shortB,keys:new Set(keys),km,members:[...members],from:l.path[a],to:l.path[b],...p,score:km*(members.size-1)*(1+Math.log1p(p.peak/60))})}
     }
    }
    start=end;
   }
  }
  // Retain the section with the most duplicate routes before removing
  // overlapping proposals; that is the corridor which needs consolidation.
  proposals.sort((a,b)=>b.members.length-a.members.length||b.score-a.score||b.km-a.km);
  const selected=[];
  for(const c of proposals){
   if(selected.some(s=>{let overlap=0;for(const k of c.keys)if(s.keys.has(k))overlap+=edges.get(k)?.km||0;return overlap>=.65*Math.min(c.km,s.km)}))continue;
   selected.push(c);if(selected.length>=maxCorridors)break;
  }
  return selected.sort((a,b)=>b.peak-a.peak||b.score-a.score||b.km-a.km);
 }
 function cut(l,a,b,{dist=distance}={}){
  if(b<=a)return null;
  const path=l.path.slice(a,b+1),km=tripEdges(path,key,dist).reduce((n,e)=>n+e.km,0);
  if(km<.35)return null;
  const stops=[...new Set([0,...(l.stops||[]).filter(i=>i>a&&i<b).map(i=>i-a),path.length-1])].sort((a,b)=>a-b);
  return {path,km,stops,tier:l.tier||'peripheral'};
 }
 function sectionProfile(l,a,b,pointKey=key){
  if(!Array.isArray(l.directionVariants)||!Array.isArray(l.directionResults))return null;
  const section=new Set(tripEdges(l.path.slice(a,b+1),pointKey).map(e=>e.key)),hourly=Array(24).fill(0);
  let found=false;
  for(const [d,v] of l.directionVariants.entries()){
   const loads=l.directionResults[d]?.loads;if(!loads||!v?.path?.length)continue;
   const hit=v.path.slice(1).map((p,i)=>section.has(edge(v.path[i],p,pointKey)));
   if(!hit.some(Boolean))continue;found=true;
   for(let h=0;h<24;h++){let n=0;for(let i=0;i<hit.length;i++){n+=Number(loads[h*2]?.[i])||0;if(hit[i])hourly[h]=Math.max(hourly[h],n)}}
  }
  return found?hourly:null;
 }
 // A cut only uses existing physical stop positions and actual routed
 // sections. Old through routes remain available to protect direct trips.
 function alternatives(routes,corridors,{pointKey=key,dist=distance,canReverse=()=>true,maxKm=Infinity,maxAdded=250}={}){
  const out=[],seen=new Set(),sig=l=>{const a=l.path.map(pointKey),b=a.slice().reverse();return (a.join(';')<b.join(';')?a:b).join(';')};
  for(const r of routes)seen.add(sig(r));
  function offer(l,meta){
   if(!l||l.km>maxKm||out.length>=maxAdded||!canReverse(l.path))return;
   const k=sig(l);if(seen.has(k))return;seen.add(k);out.push({...l,...meta});
  }
  for(const [ci,c] of corridors.entries()){
   const source=routes[c.source];
   offer(cut(source,c.a,c.b,{dist}),{tier:'main',corridorRole:'trunk',corridorId:ci,parts:[c.source],hourlyProfile:null});
   if(c.shortA!==c.a||c.shortB!==c.b)offer(cut(source,c.shortA,c.shortB,{dist}),{tier:'main',corridorRole:'trunk',corridorId:ci,shortTurn:true,parts:[c.source]});
   for(const id of c.members){
    const l=routes[id];if(l.circular||l.oneWay||l.manualDirections)continue;
    const a=l.path.findIndex(p=>pointKey(p)===pointKey(c.from)),b=l.path.findIndex(p=>pointKey(p)===pointKey(c.to));
    if(a<0||b<0||a===b)continue;
    const lo=Math.min(a,b),hi=Math.max(a,b),section=tripEdges(l.path.slice(lo,hi+1),pointKey,dist);
    const shared=section.reduce((n,e)=>n+(c.keys.has(e.key)?e.km:0),0);
    if(shared<c.km*.85||shared<section.reduce((n,e)=>n+e.km,0)*.85)continue;
    offer(cut(l,0,lo,{dist}),{tier:'secondary',corridorRole:'feeder',corridorId:ci,parts:[id],hourlyProfile:sectionProfile(l,0,lo,pointKey)||l.hourlyProfile||null});
    offer(cut(l,hi,l.path.length-1,{dist}),{tier:'secondary',corridorRole:'feeder',corridorId:ci,parts:[id],hourlyProfile:sectionProfile(l,hi,l.path.length-1,pointKey)||l.hourlyProfile||null});
   }
   if(out.length>=maxAdded)break;
  }
  return out;
 }
 function price(candidates,corridors,{pointKey=key,dist=distance,occupancy=.75,estimate,profile}={}){
  const maxCapacity=120*occupancy*6;
  const constraints=corridors.map(c=>({peak:c.peak,peakHour:c.peakHour,km:c.km,from:c.from,to:c.to,baselineLines:c.members.length,
   desired:c.peak>maxCapacity?2:1,maxThrough:2,through:[],capacity:[]}));
  const routes=candidates.map((l,i)=>{
   const list=tripEdges(l.path,pointKey,dist),keys=new Set(list.map(e=>e.key)),matches=[],dedicated=[];
   for(const [j,c] of corridors.entries()){
    const shared=list.reduce((n,e)=>n+(c.keys.has(e.key)?e.km:0),0);
    if(shared>=.85*c.km)matches.push(j);
    // Capacity is assigned to a route designed FOR this corridor, not
    // every line passing through it (especially a distant rural tail).
    if(!l.oneWay&&!l.circular&&!l.manualDirections&&
       ((shared>=.85*c.km&&shared>=.65*l.km)||(l.shortTurn&&l.corridorId===j&&keys.has(c.peakEdge))))dedicated.push(j);
   }
   let hourly=l.hourlyProfile||profile(l),role=l.corridorRole==='feeder'?'feeder':null;
   if(dedicated.length){
    hourly=Array.from(hourly||Array(24).fill(0),(v,h)=>Math.max(v,...dedicated.map(j=>Math.min(maxCapacity,corridors[j].hourly[h]/constraints[j].desired))));
    role='trunk';
   }
   const cycle=l.directionVariants?.length&&l.directionVariants.every(v=>Number.isFinite(v?.km))?l.directionVariants.reduce((n,v)=>n+v.km,0):(l.oneWay||l.circular?1:2)*l.km;
   const service=(dedicated.length||role==='feeder')?estimate(l.km,hourly||Array(24).fill(0),occupancy,{cycleKm:cycle}):l.service||estimate(l.km,hourly||Array(24).fill(0),occupancy,{cycleKm:cycle});
   // No inherited trunk status/headway: final frequency is based on this
   // route's own assigned passengers, not on all passengers on the road.
   const {corridorRole,corridorHeadway,...geometry}=l;
   const r={...geometry,service:service||null,hourlyProfile:hourly,...(role?{corridorRole:role}:{})};
   for(const [j,c] of corridors.entries()){
    const q=constraints[j];if(matches.includes(j))q.through.push(i);
    // Crossing one busy urban edge is not service of the whole corridor.
    if(!matches.includes(j)||!keys.has(c.peakEdge)||!service)continue;
    const interval=service.intervals?.[q.peakHour],available=interval?60/interval*(cap[service.type]||0)*occupancy:0;
    if(available>0)q.capacity.push([i,available]);
   }
   return r;
  });
  return {routes,constraints:constraints.filter(q=>q.through.length>=3)};
 }
 // Access repairs run after the MILP. Recheck the actual chosen geometry:
 // trim excess through lines at common stops rather than just relabelling
 // them. Every stop must remain served, and a feeder must be reversible.
 function consolidate(routes,corridors,{pointKey=key,dist=distance,canReverse=()=>true,profile=l=>l.hourlyProfile||l.hourly||[],maxThrough=2,preserves=()=>true}={}){
  let active=routes.slice(),changed=0,feeders=0;
  corridors=[...new Map(corridors.map(c=>[[...c.keys].sort().join(';'),c])).values()];
  const cache=new WeakMap(),segments=l=>{if(!cache.has(l))cache.set(l,tripEdges(l.path,pointKey,dist));return cache.get(l)};
  const stops=l=>(l.stops||[]).filter(i=>Number.isInteger(i)&&l.path[i]);
  const match=(l,c)=>{const a=segments(l);let km=0,lo=-1,hi=-1;for(let i=0;i<a.length;i++)if(c.keys.has(a[i].key)){km+=a[i].km;if(lo<0)lo=i;hi=i+1}return {l,km,lo,hi}};
  const matches=c=>active.map(l=>match(l,c)).filter(v=>v.km>=.85*c.km);
  const served=ls=>new Set(ls.flatMap(l=>stops(l).map(i=>pointKey(l.path[i]))));
  for(const c of corridors){
   const rows=matches(c);if(rows.length<=maxThrough)continue;
   rows.sort((a,b)=>(b.km/b.l.km-a.km/a.l.km)*40+
     (Math.max(0,...(profile(b.l)||[]))-Math.max(0,...(profile(a.l)||[])))*.1||
     a.l.km-b.l.km);
   const keep=rows.slice(0,maxThrough).map(v=>v.l),transferStops=served(keep);
   for(const {l,lo,hi} of rows.slice(maxThrough).reverse()){
    if(!active.includes(l)||l.oneWay||l.circular||l.manualDirections)continue;
    const shared=stops(l).filter(i=>i>=lo&&i<=hi&&transferStops.has(pointKey(l.path[i])));
    if(shared.length<2)continue;
    const a=shared[0],b=shared.at(-1),pieces=[];
    if(a>0)pieces.push(cut(l,0,a,{dist}));
    if(b<l.path.length-1)pieces.push(cut(l,b,l.path.length-1,{dist}));
    if(pieces.some(p=>!p||!canReverse(p.path)||match(p,c).km>=.85*c.km))continue;
    const remaining=active.filter(r=>r!==l),already=served(remaining);
    // Do not create two services to replace one. Entirely redundant tails
    // need no feeder at all; two distinct uncovered tails belong in the
    // global candidate model (where they can be attached to another line).
    const necessary=pieces.filter(p=>stops(p).some(i=>!already.has(pointKey(p.path[i]))));
    if(necessary.length>1)continue;
    const coverage=served([...remaining,...necessary]);
    if(stops(l).some(i=>!coverage.has(pointKey(l.path[i]))))continue;
    const replacement=necessary.map(p=>({...p,name:l.name,color:l.color,interval:30,vehicleType:'mini',corridorRole:'feeder'}));
    const trial=[...remaining,...replacement];
    if(!preserves(active,trial,l))continue;
    active=trial;changed++;feeders+=replacement.length;
   }
  }
  const excess=corridors.map(c=>({from:c.from,to:c.to,km:c.km,lines:matches(c).map(v=>v.l.name)})).filter(c=>c.lines.length>maxThrough);
  return {routes:active,report:{changed,feeders,excess}};
 }
 // A missed solver must not bypass corridor consolidation. Discover again
 // after each pass: removal of a busy overlap can reveal another corridor.
 function consolidateNetwork(routes,corridors=[],options={}){
  let active=routes.slice(),changed=0,feeders=0,passes=0,excess=[];
  const known=new Map(corridors.map(c=>[[...c.keys].sort().join(';'),c]));
  for(let pass=0;pass<4;pass++){
   for(const c of discover(active,[],options))known.set([...c.keys].sort().join(';'),c);
   const r=consolidate(active,[...known.values()],options);
   active=r.routes;changed+=r.report.changed;feeders+=r.report.feeders;excess=r.report.excess;passes++;
   if(!r.report.changed)break;
  }
  return {routes:active,report:{changed,feeders,passes,excess}};
 }
 // Rural primary school requirements: aggregate raw morning pupils by
 // named village and assigned school, not by city-wide demand or modal share.
 // Representative origin = most populated school-origin cell in the village.
 function schoolRelations(flows,diagnostics,settlements,{pointKey=key,dist=distance,walkKm=1.2}={}){
  const groups=new Map(),origins=new Map();
  for(const f of flows){
   const school=diagnostics[f.poiId];
   if(f.kind!=='school'||Number(f.hour)!==7||school?.schoolType!=='primary'||!school.position||!(f.n>0)||dist(f.b,school.position)>.25||dist(f.a,f.b)<=walkKm)continue;
   const a=pointKey(f.a);
   if(!origins.has(a)){
    let nearest=null,d=2;
    for(const v of settlements){const z=dist(f.a,v.p);if(z<d){nearest=v;d=z}}
    origins.set(a,nearest);
   }
   const v=origins.get(a);if(!v||!['village','hamlet'].includes(v.kind))continue;
   const k=pointKey(v.p)+'|'+f.poiId,g=groups.get(k)||{village:v.name,school:school.name||f.poiId,b:school.position,n:0,homes:new Map()};
   const h=g.homes.get(a)||{p:f.a,n:0};h.n+=f.n;g.homes.set(a,h);g.n+=f.n;groups.set(k,g);
  }
  return [...groups.values()].filter(g=>g.n>=1).map(({homes,...g})=>({...g,a:[...homes.values()].sort((a,b)=>b.n-a.n)[0].p})).sort((a,b)=>b.n-a.n);
 }
 function directSchoolGroups(routes,relations,cells,pointKey=key){
  const access=routes.map(l=>l.oneWay||l.circular?null:cells(l));
  return relations.map(r=>{const a=pointKey(r.a),b=pointKey(r.b);return access.flatMap((s,i)=>s?.has(a)&&s.has(b)?[i]:[])});
 }
 // Stitch existing road fragments before the final corridor check. A
 // replacement follows only vertices of the two old lines, preserves their
 // complete stop sequences (in either direction), and introduces no loop.
 // No synthetic connector, dropped stop or fixed line-count target.
 function stitchContinuity(routes,{pointKey=key,dist=distance,canReverse=()=>true,maxKm=Infinity,shortKm=4,profile=()=>null,maxPeak=Infinity,maxPasses=4}={}){
  let active=routes.slice(),changes=[];
  const cache=new WeakMap(),data=l=>{
   if(!cache.has(l)){const keys=l.path.map(pointKey),pos=new Map(keys.map((k,i)=>[k,i]));cache.set(l,{keys,pos,unique:pos.size===keys.length})}
   return cache.get(l);
  };
  const eligible=l=>!l.circular&&!l.oneWay&&!l.manualDirections&&(!l.vehicleMode||l.vehicleMode==='auto')&&Array.isArray(l.stops)&&l.stops.length>=2&&data(l).unique;
  const orient=(l,rev)=>rev?{path:l.path.slice().reverse(),keys:data(l).keys.slice().reverse(),stops:l.stops.map(i=>l.path.length-1-i).reverse()}:{path:l.path,keys:data(l).keys,stops:l.stops};
  function offer(a,b){
   if(!eligible(a)||!eligible(b))return null;
   const aProfile=profile(a),bProfile=profile(b);
   if(aProfile?.length&&bProfile?.length&&aProfile.some((v,h)=>v+(bProfile[h]||0)>maxPeak))return null;
   let best=null;
   for(const [outer,inner] of [[a,b],[b,a]])for(const rev of [false,true]){
    const A=orient(outer,false),B=orient(inner,rev),start=data(outer).pos.get(B.keys[0]);
    if(start===undefined||start+B.keys.length>A.keys.length||!B.keys.every((k,j)=>k===A.keys[start+j]))continue;
    const stops=[...new Set([...A.stops,...B.stops.map(j=>j+start)])].sort((a,b)=>a-b);
    best={path:A.path,km:outer.km,stops,shared:inner.km,kind:'contained',owner:outer,score:100+inner.km};
    break;
   }
   if(!best&&Math.min(a.km,b.km)<=shortKm){
    for(const ra of [false,true])for(const rb of [false,true]){
     const A=orient(a,ra),B=orient(b,rb),start=A.keys.lastIndexOf(B.keys[0]);
     if(start<0)continue;
     const overlap=A.keys.length-start;
     if(overlap>=B.keys.length||!A.keys.slice(start).every((k,j)=>k===B.keys[j]))continue;
     const path=A.path.concat(B.path.slice(overlap)),keys=A.keys.concat(B.keys.slice(overlap));
     if(new Set(keys).size!==keys.length)continue;
     const km=tripEdges(path,pointKey,dist).reduce((n,e)=>n+e.km,0);
     if(km>maxKm||dist(path[0],path.at(-1))<.75*Math.max(dist(a.path[0],a.path.at(-1)),dist(b.path[0],b.path.at(-1))))continue;
     const stops=[...new Set([...A.stops,...B.stops.map(j=>j+start)])].sort((x,y)=>x-y),shared=Math.max(0,a.km+b.km-km);
     const score=10+shared-Math.min(a.km,b.km)*.25;
     if(!best||score>best.score)best={path,km,stops,shared,kind:'through',owner:a.km>=b.km?a:b,score};
    }
   }
   if(!best||best.km>maxKm)return null;
   const {owner,path,km,stops,kind,shared,score}=best;
   if(!canReverse(path))return null;
   const tier=a.tier==='main'||b.tier==='main'?'main':a.tier==='secondary'||b.tier==='secondary'?'secondary':'peripheral';
   const replacement={path,km,stops,tier,name:owner.name,color:owner.color,interval:30,vehicleType:owner.vehicleType||'solo'};
   return {replacement,kind,shared,score};
  }
  for(let pass=0;pass<maxPasses;pass++){
   const byPoint=new Map(),pairs=new Set(),offers=[];
   active.forEach((l,i)=>{if(!eligible(l))return;for(const k of data(l).keys){if(!byPoint.has(k))byPoint.set(k,[]);byPoint.get(k).push(i)}});
   active.forEach((l,i)=>{
    if(!eligible(l))return;
    for(const p of [l.path[0],l.path.at(-1)])for(const j of byPoint.get(pointKey(p))||[]){
     if(j===i)continue;
     const x=Math.min(i,j),y=Math.max(i,j),k=x+','+y;if(pairs.has(k))continue;pairs.add(k);
     const o=offer(active[x],active[y]);if(o)offers.push({...o,x,y});
    }
   });
   offers.sort((a,b)=>b.score-a.score||a.replacement.km-b.replacement.km);
   const used=new Set(),merged=[];
   for(const o of offers){
    if(used.has(o.x)||used.has(o.y))continue;
    used.add(o.x);used.add(o.y);merged.push(o.replacement);
    changes.push({lines:[active[o.x].name,active[o.y].name],line:o.replacement.name,kind:o.kind,km:o.replacement.km,sharedKm:o.shared});
   }
   if(!merged.length)break;
   active=active.filter((_,i)=>!used.has(i)).concat(merged);
  }
  return {routes:active,report:{before:routes.length,after:active.length,changes}};
 }
 return {seedPrimary,measured,discover,alternatives,price,edge,sectionProfile,consolidate,consolidateNetwork,schoolRelations,directSchoolGroups,stitchContinuity};
});
