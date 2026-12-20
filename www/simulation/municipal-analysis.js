/* Counterfactual comparison: same demand, existing local corridors, independent
   constant-headway fleet sizing. GeoJSON [lon,lat], network points [lat,lon]. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.municipalAnalysis=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const km=(a,b)=>Math.hypot((a[0]-b[0])*111.195,(a[1]-b[1])*111.195*Math.cos((a[0]+b[0])*Math.PI/360));
 const posKey=p=>p.map(x=>x.toFixed(5)).join(',');
 const length=p=>p.slice(1).reduce((n,b,i)=>n+km(p[i],b),0);
 const box=p=>p.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])],[Infinity,Infinity,-Infinity,-Infinity]);
 const inside=(p,b)=>p[0]>=b[0]-1e-10&&p[0]<=b[2]+1e-10&&p[1]>=b[1]-1e-10&&p[1]<=b[3]+1e-10;
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 function contains(p,ring){
  let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[j],b=ring[i],v=sub(b,a),w=sub(p,a);
   if((v[0]||v[1])&&Math.abs(cross(v,w))<1e-12&&inside(p,box([a,b])))return true;
   if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
  }return yes;
 }
 function territories(data){
  const features=(data?.features||[]).filter(f=>/^\d{7}$/.test(String(f.properties?.code||''))),codes=new Set(features.map(f=>String(f.properties.code))),units=new Map(),edges=new Map(),parts=[],step=.02;
  const bins=b=>{const out=[];for(let i=Math.floor(b[0]/step);i<=Math.floor(b[2]/step);i++)for(let j=Math.floor(b[1]/step);j<=Math.floor(b[3]/step);j++)out.push(i+','+j);return out};
  for(const f of features){let code=String(f.properties.code);const parent=code.slice(0,6)+'3';if(/[45]$/.test(code)&&codes.has(parent))continue;
   if(/[45]$/.test(code))code=parent;
   const g=f.geometry,polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
   for(const poly of polys){const rings=poly.filter(r=>r.length>=4).map(r=>r.map(([x,y])=>[y,x]));if(!rings.length)continue;
    const part={code,rings,box:box(rings[0])};parts.push(part);if(!units.has(code))units.set(code,String(f.properties.name||code)+' ('+code+')');
    for(const ring of rings)for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i];if(a[0]===b[0]&&a[1]===b[1])continue;const edge={a,b};for(const k of bins(box([a,b]))){if(!edges.has(k))edges.set(k,[]);edges.get(k).push(edge)}}
   }
  }
  if(!units.size)throw Error('Brak granic gmin TERYT. Zaimportuj granice administracyjne na serwerze.');
  const cache=new Map();
  function locate(p){const k=p.join(',');if(cache.has(k))return cache.get(k);const found=parts.find(v=>inside(p,v.box)&&contains(p,v.rings[0])&&!v.rings.slice(1).some(r=>contains(p,r)));const c=found?.code||null;cache.set(k,c);return c}
  function splitEdge(a,b){
   const bounds=box([a,b]),candidates=new Set(bins(bounds).flatMap(k=>edges.get(k)||[])),d=sub(b,a),cuts=[0,1];
   for(const e of candidates){const v=sub(e.b,e.a),den=cross(d,v);if(Math.abs(den)<1e-16)continue;const w=sub(e.a,a),t=cross(w,v)/den,u=cross(w,d)/den;if(t>1e-9&&t<1-1e-9&&u>=-1e-9&&u<=1+1e-9)cuts.push(t)}
   cuts.sort((x,y)=>x-y);return cuts.slice(1).flatMap((t,i)=>t-cuts[i]<1e-9?[]:[{a:lerp(a,b,cuts[i]),b:lerp(a,b,t),code:locate(lerp(a,b,(cuts[i]+t)/2)),first:cuts[i]===0,last:t===1}]);
  }
  return {units,locate,splitEdge};
 }
 function directions(line,baseStops){
  const variants=line.directionSource===JSON.stringify(line.path)&&Array.isArray(line.directionVariants)&&line.directionVariants.length&&line.directionVariants.every(v=>v?.path?.length>1)?line.directionVariants:null;
  if(variants)return variants.map(v=>{let from=0;const stops=[];for(const p of v.stopPositions||v.stops||[]){const i=v.path.findIndex((q,j)=>j>=from&&posKey(q)===posKey(p));if(i<0)throw Error('Niespójne przystanki linii '+line.name);stops.push(i);from=i}return {path:v.path,stops:[...new Set(stops)],circular:!!line.circular}});
  const path=line.path,stops=baseStops(line);
  return [{path,stops,circular:!!line.circular},...(!line.oneWay&&!line.circular?[{path:[...path].reverse(),stops:[...stops].reverse().map(i=>path.length-1-i),circular:false}]:[])];
 }
 function fragments(direction,territory){
  const {path,stops}=direction,stopSet=new Set(stops),out=[];let current=null,outsideKm=0,dropped=0;
  function flush(){if(!current)return;const s=[...new Set(current.stops)];if(s.length>=2&&s[0]!==s.at(-1)){const from=s[0],to=s.at(-1);out.push({code:current.code,path:current.path.slice(from,to+1),stops:s.map(i=>i-from),circular:false})}else if(s.length)dropped++;current=null}
  for(let i=1;i<path.length;i++){
   for(const e of territory.splitEdge(path[i-1],path[i])){
    if(!e.code){outsideKm+=km(e.a,e.b);flush();continue}
    if(!current||current.code!==e.code){flush();current={code:e.code,path:[e.a],stops:[]}}
    // No invented stop at a municipal border. A boundary stop belongs to
    // either adjacent fragment only if it is an actual existing stop.
    if(e.first&&stopSet.has(i-1))current.stops.push(current.path.length-1);
    current.path.push(e.b);if(e.last&&stopSet.has(i))current.stops.push(current.path.length-1);
   }
  }
  flush();
  if(direction.circular&&out.length>1){const first=out[0],last=out.at(-1);if(first.code===last.code&&posKey(last.path.at(-1))===posKey(first.path[0])){const offset=last.path.length-1;out[0]={code:first.code,path:[...last.path,...first.path.slice(1)],stops:[...new Set([...last.stops,...first.stops.map(i=>i+offset)])],circular:false};out.pop()}}
  if(direction.circular&&out.length===1&&outsideKm<1e-8&&posKey(out[0].path[0])===posKey(out[0].path.at(-1)))out[0].circular=true;
  return {parts:out,outsideKm,dropped};
 }
 function networks(lines,territory,baseStops){
  const integrated=[],local=[];let outsideKm=0,droppedFragments=0,unpaired=0,fallbackDirections=0;
  for(const [i,line] of lines.entries()){
   const dirs=directions(line,baseStops);if(!(line.directionSource===JSON.stringify(line.path)&&line.directionVariants?.length&&line.directionVariants.every(v=>v?.path?.length>1)))fallbackDirections++;
   const base={name:String(line.name),vehicleMode:line.vehicleMode,color:line.color};
   integrated.push({...base,id:'a'+i,directions:dirs,code:null,cycleKm:dirs.reduce((n,d)=>n+length(d.path),0)});
   const parts=dirs.map(d=>{const r=fragments(d,territory);outsideKm+=r.outsideKm;droppedFragments+=r.dropped;return r.parts});
   const used=new Set();let serial=0;
   // Pair opposite-direction fragments of the original service only when
   // their real terminal stops are within 750 m. Unpaired runs include an
   // estimated empty return in fleet/work calculation, not passenger routing.
   for(const [d,items] of parts.entries())for(const [j,p] of items.entries()){
    if(used.has(d+':'+j))continue;used.add(d+':'+j);const directions=[p];
    if(parts.length===2&&!p.circular){const other=1-d;let best=null;
     for(const [k,q] of parts[other].entries()){if(used.has(other+':'+k)||p.code!==q.code)continue;const a=km(p.path[0],q.path.at(-1)),b=km(p.path.at(-1),q.path[0]);if(a>.75||b>.75)continue;if(!best||a+b<best.score)best={q,k,score:a+b}}
     if(best){used.add(other+':'+best.k);directions.push(best.q)}
    }
    const emptyReturn=directions.length===1&&!p.circular&&!line.oneWay;if(emptyReturn)unpaired++;
    local.push({...base,id:'g'+i+'-'+(++serial),name:base.name+' / '+p.code+' / '+serial,code:p.code,directions,cycleKm:directions.reduce((n,q)=>n+length(q.path),0)*(emptyReturn?2:1),emptyReturn});
   }
  }
  return {integrated,local,outsideKm,droppedFragments,unpaired,fallbackDirections};
 }
 function plans(services){return services.flatMap((s,i)=>s.directions.map(d=>({parent:i,l:{name:s.id,path:d.path,interval:s.interval,oneWay:true,circular:d.circular,municipality:s.code},stops:d.stops})))}
 function peak(result){let max=0;for(let h=0;h<24;h++){let n=0;for(const change of result.loads[h*2]){n+=change;max=Math.max(max,n)}}return max}
 function selectFleet(s,peak,types,occupancy,tacts,fleetAllowed){
  const cycle=s.cycleKm/25*60+10,choices=[];
  for(const [type,t] of Object.entries(types)){if(s.vehicleMode&&s.vehicleMode!=='auto'&&s.vehicleMode!==type)continue;
   for(const interval of tacts){if(!fleetAllowed(type,interval,!s.vehicleMode||s.vehicleMode==='auto'))continue;
    const cap=t.capacity*occupancy*60/interval,buses=Math.ceil(cycle/interval),cost=buses*(1+.25*t.cost)+s.cycleKm*60/interval*t.cost/25;choices.push({type,interval,capacity:cap,buses,cost,adequate:cap+1e-7>=peak});
   }
  }
  choices.sort((a,b)=>Number(b.adequate)-Number(a.adequate)||(!a.adequate&&!b.adequate?b.capacity-a.capacity:0)||a.cost-b.cost||a.buses-b.buses||a.interval-b.interval);
  if(!choices.length)throw Error('Brak dopuszczalnego taboru dla '+s.name);return choices[0]
 }
 function stats(result,services,routing,types,occupancy){
  const rows=services.map(s=>({id:s.id,name:s.name,code:s.code,interval:s.interval,type:s.type,cycleKm:s.cycleKm,buses:Math.ceil((s.cycleKm/25*60+10)/s.interval),vehicleKm:s.cycleKm*18*60/s.interval,peak:0,boardings:0,capacity:types[s.type].capacity*occupancy*60/s.interval}));
  routing.forEach((p,i)=>{const r=rows[p.parent],q=result.plans[i];r.peak=Math.max(r.peak,peak(q));r.boardings+=q.dailyBoardings});
  rows.forEach(r=>{r.overloaded=r.peak>r.capacity+1e-6;r.cost=r.buses*(1+.25*types[r.type].cost)+r.vehicleKm*types[r.type].cost/25});
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  return {direct:result.direct,changed:result.changed,served:result.direct+result.changed,walked:result.walked,unserved:result.unserved,lostAccess:result.lostAccess,boardings:sum('boardings'),buses:sum('buses'),vehicleKm:sum('vehicleKm'),cost:sum('cost'),overloaded:rows.filter(r=>r.overloaded).length,lines:rows.length,groups:[...(result.analysisGroups||new Map()).values()],rows};
 }
 function aggregate(groups,k){const m=new Map();for(const g of groups){const id=g[k],v=m.get(id)||{potential:0,served:0,direct:0,changed:0,walked:0,minutes:0};for(const a of Object.keys(v))v[a]+=g[a];m.set(id,v)}return m}
 function losses(a,b){
  const group=g=>{const m=new Map();for(const r of g){const swap=r.origin>r.destination,key=swap?r.destination+'|'+r.origin:r.origin+'|'+r.destination;const v=m.get(key)||{origin:swap?r.destination:r.origin,destination:swap?r.origin:r.destination,served:0,potential:0,from:[0,0],to:[0,0]};v.served+=r.served;v.potential+=r.potential;const x=swap?r.to:r.from,y=swap?r.from:r.to;for(let j=0;j<2;j++){v.from[j]+=x[j];v.to[j]+=y[j]}m.set(key,v)}return m};
  const aa=group(a),bb=group(b);return [...aa].map(([k,r])=>({origin:r.origin,destination:r.destination,n:r.served-(bb.get(k)?.served||0),a:r.from.map(v=>v/Math.max(r.potential,1e-12)),b:r.to.map(v=>v/Math.max(r.potential,1e-12))})).filter(r=>r.n>1e-6).sort((a,b)=>b.n-a.n)
 }
 return {territories,directions,fragments,networks,plans,peak,selectFleet,stats,aggregate,losses};
});
