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
 function discover(routes,scenarios=[],{pointKey=key,dist=distance,minKm=1.5,minLines=3,maxCorridors=24}={}){
  const {edges,paths}=roadIndex(routes,{pointKey,dist}),proposals=[],seen=new Set();
  for(const [i,l] of routes.entries()){
   if(l.circular||l.oneWay||l.manualDirections)continue;
   const list=paths[i],stops=(l.stops||[]).slice().sort((a,b)=>a-b);
   for(let start=0;start<list.length;){
    const first=edges.get(list[start].key);if(first?.ids.size<minLines||!first){start++;continue}
    let end=start+1,members=new Set(first.ids);
    while(end<list.length){const ids=edges.get(list[end].key)?.ids;if(!ids)break;const common=new Set([...members].filter(j=>ids.has(j)));if(common.size<minLines)break;members=common;end++}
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
  proposals.sort((a,b)=>b.peak-a.peak||b.score-a.score||b.km-a.km);
  const selected=[];
  for(const c of proposals){
   if(selected.some(s=>{if(c.peak>0&&c.peakEdge===s.peakEdge)return true;let overlap=0;for(const k of c.keys)if(s.keys.has(k))overlap+=edges.get(k)?.km||0;return overlap>=.65*Math.min(c.km,s.km)}))continue;
   selected.push(c);if(selected.length>=maxCorridors)break;
  }
  return selected;
 }
 function cut(l,a,b,{dist=distance}={}){
  if(b<=a)return null;
  const path=l.path.slice(a,b+1),km=tripEdges(path,key,dist).reduce((n,e)=>n+e.km,0);
  if(km<.35)return null;
  const stops=[...new Set([0,...(l.stops||[]).filter(i=>i>a&&i<b).map(i=>i-a),path.length-1])].sort((a,b)=>a-b);
  return {path,km,stops,tier:l.tier||'peripheral'};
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
   offer(cut(source,c.a,c.b,{dist}),{tier:'main',corridorRole:'trunk',corridorId:ci,parts:[c.source],hourlyProfile:source.hourlyProfile||null});
   if(c.shortA!==c.a||c.shortB!==c.b)offer(cut(source,c.shortA,c.shortB,{dist}),{tier:'main',corridorRole:'trunk',corridorId:ci,shortTurn:true,parts:[c.source]});
   for(const id of c.members){
    const l=routes[id];if(l.circular||l.oneWay||l.manualDirections)continue;
    const a=l.path.findIndex(p=>pointKey(p)===pointKey(c.from)),b=l.path.findIndex(p=>pointKey(p)===pointKey(c.to));
    if(a<0||b<0||a===b)continue;
    const lo=Math.min(a,b),hi=Math.max(a,b),section=tripEdges(l.path.slice(lo,hi+1),pointKey,dist);
    const shared=section.reduce((n,e)=>n+(c.keys.has(e.key)?e.km:0),0);
    if(shared<c.km*.85||shared<section.reduce((n,e)=>n+e.km,0)*.85)continue;
    const profile=l.hourlyProfile||null;
    offer(cut(l,0,lo,{dist}),{tier:'secondary',corridorRole:'feeder',corridorId:ci,parts:[id],hourlyProfile:profile});
    offer(cut(l,hi,l.path.length-1,{dist}),{tier:'secondary',corridorRole:'feeder',corridorId:ci,parts:[id],hourlyProfile:profile});
   }
   if(out.length>=maxAdded)break;
  }
  return out;
 }
 function price(candidates,corridors,{pointKey=key,dist=distance,occupancy=.75,estimate,profile}={}){
  const constraints=corridors.map(c=>({peak:c.peak,peakHour:c.peakHour,km:c.km,from:c.from,to:c.to,baselineLines:c.members.length,
   desired:Math.max(1,Math.ceil(c.peak/(120*occupancy*3))),through:[],capacity:[],headway:c.peak>=120?20:c.peak>=60?30:null}));
  const routes=candidates.map((l,i)=>{
   const list=tripEdges(l.path,pointKey,dist),keys=new Set(list.map(e=>e.key)),matches=[];
   for(const [j,c] of corridors.entries()){
    const shared=list.reduce((n,e)=>n+(c.keys.has(e.key)?e.km:0),0);
    if(!l.oneWay&&!l.circular&&!l.manualDirections&&(shared>=.85*c.km||l.shortTurn&&l.corridorId===j&&keys.has(c.peakEdge)))matches.push(j);
   }
   let hourly=l.hourlyProfile||profile(l),headway=null;
   if(matches.length){
    hourly=Array.from(hourly||Array(24).fill(0),(v,h)=>Math.max(v,...matches.map(j=>corridors[j].hourly[h]/Math.max(1,Math.ceil(corridors[j].peak/(120*occupancy*6))))));
    const targets=matches.map(j=>constraints[j].headway).filter(Boolean);if(targets.length)headway=Math.min(...targets);
   }
   const cycle=l.directionVariants?.length&&l.directionVariants.every(v=>Number.isFinite(v?.km))?l.directionVariants.reduce((n,v)=>n+v.km,0):(l.oneWay||l.circular?1:2)*l.km;
   const service=(matches.length||l.corridorRole)?estimate(l.km,hourly||Array(24).fill(0),occupancy,{cycleKm:cycle,maxHeadway:headway}):l.service;
   const r={...l,service:service||null,hourlyProfile:hourly,...(matches.length?{corridorRole:'trunk',corridorHeadway:headway}:{})};
   for(const [j,c] of corridors.entries()){
    const q=constraints[j];if(matches.includes(j)&&!l.shortTurn)q.through.push(i);
    if(l.oneWay||l.circular||!keys.has(c.peakEdge)||!service)continue;
    const interval=service.intervals?.[q.peakHour],available=interval?60/interval*(cap[service.type]||0)*occupancy:0;
    if(available>0)q.capacity.push([i,available]);
   }
   return r;
  });
  return {routes,constraints:constraints.filter(q=>q.through.length||q.capacity.length)};
 }
 return {seedPrimary,measured,discover,alternatives,price,edge};
});
