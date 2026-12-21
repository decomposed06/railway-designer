/* A single stop catalogue for the actual road network. OSM positions are
   projected onto their nearest bus-accessible road edge and inserted as
   graph vertices. Stop placement is separate from route geometry. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkStopModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const key=p=>p.map(x=>Number(x).toFixed(7)).join(','),stopKey=p=>p.map(x=>Number(x).toFixed(5)).join(',');
 const xy=p=>[p[0]*111,p[1]*70],distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 const edgeKey=(a,b)=>{const x=key(a),y=key(b);return x<y?x+'|'+y:y+'|'+x};
 const bucket=(p,size=.1)=>xy(p).map(v=>Math.floor(v/size));
 function busStop(f){
  const t=f.properties?.tags||{},g=f.geometry;
  if(!g||f.properties?.approximate||t.public_transport==='stop_area'||t.bus==='no')return null;
  const explicit=['yes','designated'].includes(t.bus)||t.highway==='bus_stop';
  if(!explicit)return null;
  if(!['stop_position','platform'].includes(t.public_transport)&&t.highway!=='bus_stop')return null;
  let points=g.type==='Point'?[g.coordinates]:g.type==='LineString'?g.coordinates:g.type==='Polygon'?g.coordinates[0]:null;
  if(!points?.length)return null;
  if(points.length>1&&points[0].join(',')===points.at(-1).join(','))points=points.slice(0,-1);
  const p=[points.reduce((n,q)=>n+q[1],0)/points.length,points.reduce((n,q)=>n+q[0],0)/points.length];
  if(!p.every(Number.isFinite))return null;
  return {p,id:String(f.id??t.ref??key(p)),name:t.name||t['name:pl']||'',position:t.public_transport==='stop_position'};
 }
 function project(p,a,b){
  const x=(p[0]-a[0])*111,y=(p[1]-a[1])*70,dx=(b[0]-a[0])*111,dy=(b[1]-a[1])*70,t=Math.max(0,Math.min(1,(x*dx+y*dy)/Math.max(1e-14,dx*dx+dy*dy)));
  return {t,p:t<1e-8?a:t>1-1e-8?b:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])],d:Math.hypot(x-dx*t,y-dy*t)};
 }
 function prepare(features,{roadAllowed,maxDistance=.045}={}){
  const stops=features.map(busStop).filter(Boolean),bins=new Map(),best=new Map(),roads=new Map();
  for(const s of stops){const k=bucket(s.p).join(',');if(!bins.has(k))bins.set(k,[]);bins.get(k).push(s)}
  for(const f of features){
   if(!roadAllowed?.(f)||!f.geometry||!stops.length)continue;
   const g=f.geometry,lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
   for(const [li,line] of lines.entries())for(let j=1;j<line.length;j++){
    const a=[line[j-1][1],line[j-1][0]],b=[line[j][1],line[j][0]],A=xy(a),B=xy(b);
    const lo=A.map((v,i)=>Math.floor((Math.min(v,B[i])-maxDistance)/.1)),hi=A.map((v,i)=>Math.floor((Math.max(v,B[i])+maxDistance)/.1));
    for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(const s of bins.get(x+','+y)||[]){
     const v=project(s.p,a,b);if(v.d>maxDistance)continue;
     // Choose the closest road, with an exact OSM stop_position taking
     // precedence over a platform's approximate projection.
     const score=v.d+(f.properties?.tags?.highway==='service'&&v.d>.002?.008:0);
     if(!best.has(s)||score<best.get(s).score)best.set(s,{...v,score,f,li,j,a,b,s});
    }
   }
  }
  const byRoad=new Map();
  for(const v of best.values()){
   if(!byRoad.has(v.f))byRoad.set(v.f,[]);
   byRoad.get(v.f).push(v);
  }
  const byEdge=new Map();
  for(const rows of byRoad.values()){
   rows.sort((a,b)=>Number(b.s.position)-Number(a.s.position)||a.d-b.d||a.s.id.localeCompare(b.s.id));
   const kept=[];
   for(const v of rows){
    const same=kept.find(w=>w.li===v.li&&Math.abs(w.j-v.j)<=2&&distance(w.p,v.p)<=.025&&(w.s.name===v.s.name||!w.s.name||!v.s.name));
    if(same){if(!same.s.name&&v.s.name)same.s={...same.s,name:v.s.name};continue}
    kept.push(v);
   }
   for(const v of kept){const k=edgeKey(v.a,v.b);if(!byEdge.has(k))byEdge.set(k,[]);byEdge.get(k).push(v)}
  }
  const catalogue=new Map(),splits=new Map();
  // Collapse a stop_position + its nearby, equally named platform on the
  // same edge. Distinct carriageways are never combined by proximity.
  for(const [k,values] of byEdge){
   values.sort((a,b)=>Number(b.s.position)-Number(a.s.position)||a.d-b.d||a.s.id.localeCompare(b.s.id));
   const retained=[];
   for(const v of values){
    const same=retained.find(w=>distance(w.p,v.p)<=.018&&(w.s.name===v.s.name||!w.s.name||!v.s.name));
    if(same){if(!same.s.name&&v.s.name)same.s={...same.s,name:v.s.name};continue}
    retained.push(v);
   }
   const first=values[0],a=first.a,b=first.b,forward=key(a)<key(b);
   const canonical=retained.map(v=>({...v,t:project(v.p,a,b).t})).sort((v,w)=>v.t-w.t),points=[a];
   for(const v of canonical)if(v.t>1e-8&&v.t<1-1e-8&&key(points.at(-1))!==key(v.p))points.push(v.p);
   points.push(b);splits.set(k,forward?points:points.slice().reverse());
   for(const v of canonical){
    const i=points.findIndex(p=>key(p)===key(v.p));if(i<0)continue;
    const sk=stopKey(points[i]);let record=catalogue.get(sk);
    if(!record){record={p:points[i],name:v.s.name,id:v.s.id,neighbors:new Set()};catalogue.set(sk,record)}
    if(!record.name&&v.s.name)record.name=v.s.name;
    for(const j of [i-1,i+1])if(points[j])record.neighbors.add(stopKey(points[j]));
   }
  }
  function expand(path){
   const out=path.length?[path[0]]:[];
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],ps=splits.get(edgeKey(a,b));
    if(ps?.length>2){const ordered=key(a)<key(b)?ps:ps.slice().reverse();out.push(...ordered.slice(1,-1))}
    out.push(b);
   }
   return out;
  }
  // Expand all identical road edges consistently, including duplicated ways.
  if(splits.size)for(const f of features){if(!roadAllowed?.(f)||!f.geometry)continue;const g=f.geometry,lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];let changed=false;
   const expanded=lines.map(line=>{const old=line.map(p=>[p[1],p[0]]),path=expand(old);if(path.length===old.length)return line;changed=true;return path.map(p=>[p[1],p[0]])});
   if(changed)roads.set(f,g.type==='LineString'?{...g,coordinates:expanded[0]}:{...g,coordinates:expanded});
  }
  const stopBins=new Map();for(const v of catalogue.values()){const k=bucket(v.p).join(',');if(!stopBins.has(k))stopBins.set(k,[]);stopBins.get(k).push(v)}
  function nearby(p,max,accept){
   const [x,y]=bucket(p),r=Math.ceil(max/.1),out=[];
   for(let a=x-r;a<=x+r;a++)for(let b=y-r;b<=y+r;b++)for(const v of stopBins.get(a+','+b)||[]){const d=distance(p,v.p);if(d<=max&&(!accept||accept(v.p)))out.push({p:v.p,d})}
   return out.sort((a,b)=>a.d-b.d).map(v=>v.p);
  }
  return {catalogue,geometry:f=>roads.get(f)||f.geometry,expand,nearby,matched:best.size,imported:stops.length};
 }
 function neighbors(path,i){return [path[i-1],path[i+1]].filter(Boolean).map(stopKey)}
 function realAt(path,i,catalogue){const v=catalogue?.get(stopKey(path[i]));return v&&neighbors(path,i).some(k=>v.neighbors.has(k))?v:null}
 function realIndices(path,catalogue){const out=[];for(let i=0;i<path.length;i++)if(realAt(path,i,catalogue))out.push(i);return out}
 // Entries represent actual individual directions. A coordinate alone is
 // insufficient: a bus must share an adjacent road edge, not merely cross
 // the other route at an intersection. Manual directions/exclusions survive.
 function unify(entries,catalogue=new Map(),{shift=.35,minGap=.4,fallbackGap=.25,keep=new Set(),dist=distance,accessCells=null}={}){
  const locations=new Map(),chosen=entries.map(()=>new Set()),km=entries.map(e=>{const out=[0];for(let i=1;i<e.path.length;i++)out.push(out[i-1]+dist(e.path[i-1],e.path[i]));return out});
  const candidates=new Map(),compatible=(a,b)=>a.some(k=>b.includes(k));
  function candidate(k){let c=candidates.get(k);if(!c){c={k,seeds:[],real:[],pinned:[],refs:[]};candidates.set(k,c)}return c}
  for(const [j,e] of entries.entries()){
   const seeds=new Set(e.stops),excluded=e.excluded||new Set();
   for(let i=0;i<e.path.length;i++){
    const k=stopKey(e.path[i]),n=neighbors(e.path,i),pin=i===0||i===e.path.length-1||keep.has(k),seed=seeds.has(i)||pin;
    const ref={j,i,k,n};
    if(e.locked){if(seeds.has(i)){chosen[j].add(i);candidate(k).pinned.push(ref)}continue}
    if(excluded.has(k)&&!pin)continue;
    if(seed)candidate(k).seeds.push(ref);
    if(pin)candidate(k).pinned.push(ref);
    if(realAt(e.path,i,catalogue))candidate(k).real.push(ref);
   }
  }
  for(const [j,e] of entries.entries())for(let i=0;i<e.path.length;i++){
   const k=stopKey(e.path[i]);if(!candidates.has(k))continue;
   if(!locations.has(k))locations.set(k,[]);locations.get(k).push({j,i,k,n:neighbors(e.path,i)});
  }
  // Keep the stop at a crossing on the correct road. Propagation only
  // applies to entries which share an actual incident edge with a seed.
  for(const c of candidates.values()){
   const sources=[...c.real,...c.pinned,...c.seeds];c.refs=(locations.get(c.k)||[]).filter(r=>{
    const e=entries[r.j];return !e.locked&&(!e.excluded?.has(c.k)||r.i===0||r.i===e.path.length-1)&&sources.some(s=>s.j===r.j&&s.i===r.i||compatible(s.n,r.n));
   });
  }
  // OSM and mandatory anchors form the initial network. Synthetic seed
  // positions are only candidates for genuinely uncovered access, never
  // mandatory merely because an independently generated line used them.
  const seenCells=new Map(),cells=c=>{
   if(!accessCells)return [];
   if(!seenCells.has(c.k)){const r=c.real[0]||c.pinned[0]||c.seeds[0];seenCells.set(c.k,r?[...new Set(accessCells(entries[r.j].path[r.i])||[])]:[])}
   return seenCells.get(c.k);
  };
  const pending=entries.map(()=>new Set()),seedRefs=entries.map(()=>[]);
  for(const c of candidates.values())for(const r of c.seeds){
   if(accessCells)for(const k of cells(c))pending[r.j].add(k);
   else seedRefs[r.j].push(r);
  }
  const cover=(r,c)=>{
   if(accessCells){for(const k of cells(c))pending[r.j].delete(k)}
   else for(const seed of seedRefs[r.j])if(Math.abs(km[r.j][seed.i]-km[r.j][r.i])<=shift+1e-8)seed.covered=true;
  };
  const add=(refs,c)=>{for(const r of refs){chosen[r.j].add(r.i);cover(r,c)}};
  const sourceRefs=(c,sources)=>c.refs.filter(r=>sources.some(s=>s.j===r.j&&s.i===r.i||compatible(s.n,r.n)));
  const realChosen=entries.map(()=>new Map());
  // Terminals, protected access points and explicitly edited directions
  // are exceptions to spacing. They must survive regardless of density.
  for(const c of candidates.values())if(c.pinned.length)add(sourceRefs(c,c.pinned),c);
  const normName=name=>String(name||'').toLowerCase().replace(/\bul\.?\s*/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const actual=[...candidates.values()].filter(c=>c.real.length).sort((a,b)=>b.real.length-a.real.length||b.refs.length-a.refs.length||a.k.localeCompare(b.k));
  let duplicateOSM=0;
  for(const c of actual){
   const refs=sourceRefs(c,c.real),name=normName(catalogue.get(c.k)?.name);
   // Near-identical platform/stop_position pairs on the same road should
   // not both become stops. Distinct carriageways are not merged.
   const duplicate=refs.length&&refs.every(r=>[...realChosen[r.j]].some(([i,n])=>{
    const d=Math.abs(km[r.j][r.i]-km[r.j][i]);return d<=.035+1e-8||(name&&name===n&&d<=.10+1e-8);
   }));
   if(duplicate&&!c.pinned.length){duplicateOSM++;continue}
   add(refs,c);for(const r of refs)realChosen[r.j].set(r.i,name);
  }
  function gain(c){
   if(accessCells){let n=0;for(const r of c.refs)for(const k of cells(c))if(pending[r.j].has(k))n++;return n}
   let n=0;for(const r of c.refs)for(const seed of seedRefs[r.j])if(!seed.covered&&Math.abs(km[r.j][seed.i]-km[r.j][r.i])<=shift+1e-8)n++;return n;
  }
  const fits=(c,gap)=>c.refs.every(r=>[...chosen[r.j]].every(i=>i===r.i||Math.abs(km[r.j][r.i]-km[r.j][i])>=gap-1e-8));
  const synthetic=[...candidates.values()].filter(c=>c.seeds.length&&!c.real.length&&!c.pinned.length);
  // A single shared position can cover many previously uncovered seed
  // areas. Prefer it over stop lists independently accumulated per line.
  const ordered=synthetic.map(c=>({c,n:gain(c)})).sort((a,b)=>b.n-a.n||b.c.refs.length-a.c.refs.length||b.c.seeds.length-a.c.seeds.length||a.c.k.localeCompare(b.c.k));
  for(const {c} of ordered)if(gain(c)&&fits(c,minGap))add(c.refs,c);
  for(const {c} of ordered)if(gain(c)&&fits(c,fallbackGap))add(c.refs,c);
  // Without a demand map (for example manual editing) preserve the old
  // seed-replacement guarantee; with demand data never add an unnecessary
  // nearby synthetic stop. The uncovered line/cell pairs are diagnostic.
  if(!accessCells)for(const {c} of ordered)if(gain(c))add(c.refs,c);
  const uncoveredAccess=accessCells?pending.reduce((n,a)=>n+a.size,0):null;
  const result=chosen.map(s=>[...s].sort((a,b)=>a-b));let added=0,removed=0;
  entries.forEach((e,j)=>{const old=new Set(e.stops),next=new Set(result[j]);for(const i of next)if(!old.has(i))added++;for(const i of old)if(!next.has(i))removed++});
  const before=new Set(entries.flatMap(e=>e.stops.map(i=>stopKey(e.path[i])))),after=new Set(entries.flatMap((e,j)=>result[j].map(i=>stopKey(e.path[i]))));
  return {stops:result,before:before.size,after:after.size,added,removed,existing:[...after].filter(k=>catalogue.has(k)).length,duplicateOSM,uncoveredAccess};
 }
 return {prepare,unify,realIndices,busStop,stopKey,distance,edgeKey};
});
