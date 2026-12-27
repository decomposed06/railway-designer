/* A single stop catalogue for the actual road network. OSM positions are
   projected onto their nearest bus-accessible road edge and inserted as
   graph vertices. Stop placement is separate from route geometry. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkStopModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const MERGE_RADIUS_KM=.05;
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
 // A terminal is a path endpoint, not an ordinary stop index. Merge automatic
 // terminals only by trimming existing road geometry (never by moving a point
 // off the road). A bidirectional line must retain a valid matching endpoint
 // in both saved directions. Manual routes and circular services are fixed.
 function mergeNearbyTerminals(groups,catalogue=new Map(),{keep=new Set(),dist=distance,accessCells=null}={}){
  const radius=MERGE_RADIUS_KM,epsilon=1e-8,cuts=new Map(),candidates=new Map(),endpointKeys=new Set();
  for(const group of groups){
   const entries=group.entries;
   if(!entries.length||group.circular||entries.some(e=>e.path.length<2||stopKey(e.path[0])===stopKey(e.path.at(-1))))continue;
   for(const e of entries)cuts.set(e,{start:0,end:e.path.length-1});
   for(const side of ['start','end']){
    const refs=[{e:entries[0],side}];if(entries.length===2)refs.push({e:entries[1],side:side==='start'?'end':'start'});
    const fixed=entries.some(e=>e.locked),ends=refs.map(({e,side})=>e.path[side==='start'?0:e.path.length-1]),descriptor={refs,fixed,ends,options:new Map(),used:false};
    const options=refs.map(({e,side},r)=>{
     const path=e.path,n=path.length,last=side==='start'?0:n-1,step=side==='start'?1:-1,points=new Map(),selected=new Set(e.stops),protectedCells=keep.has(stopKey(ends[r]))&&accessCells?[...accessCells(ends[r])]:null;let length=0;
     for(let i=last;i>=0&&i<n;i+=step){
      if(i!==last)length+=dist(path[i-step],path[i]);if(length>radius+epsilon||i+step<0||i+step>=n)break;
      const k=stopKey(path[i]);
      // Do not change hand-edited termini or drop an intermediate stop.
      if((!fixed||i===last)&&(!e.excluded?.has(k)||i===last)&&(!protectedCells||i===last||(()=>{const covered=new Set(accessCells(path[i]));return protectedCells.every(id=>covered.has(id))})()))points.set(k,{i,neighbor:stopKey(path[i+step]),length});
      if(fixed||i!==last&&selected.has(i))break;
     }
     return points;
    });
    for(const [k,v] of options[0]){
     if(!options.every(o=>o.has(k)))continue;
     const positions=options.map(o=>o.get(k)),neighbors=new Set(positions.map(o=>o.neighbor));
     const option={descriptor,k,positions,neighbors,move:positions.reduce((n,x)=>n+x.length,0)};
     descriptor.options.set(k,option);if(!candidates.has(k))candidates.set(k,[]);candidates.get(k).push(option);
     if(!option.move)endpointKeys.add(k);
    }
   }
  }
  // Existing OSM stop first, then the choice serving the most termini and
  // requiring the least trimming. An existing terminal is required, so an
  // ordinary OSM platform does not become an unverified turning point.
  const possible=[];
  for(const [k,options] of candidates){
   if(options.length<2||!endpointKeys.has(k))continue;
   const byRoad=new Map();
   for(const o of options)for(const edge of o.neighbors){if(!byRoad.has(edge))byRoad.set(edge,[]);byRoad.get(edge).push(o)}
   for(const opts of byRoad.values())if(opts.length>=2&&opts.some(o=>o.move>epsilon))possible.push({k,opts,real:catalogue.has(k),move:opts.reduce((n,o)=>n+o.move,0)});
  }
  possible.sort((a,b)=>Number(b.real)-Number(a.real)||b.opts.length-a.opts.length||a.move-b.move||a.k.localeCompare(b.k));
  let merged=0;
  for(const {k,opts} of possible){
   const eligible=opts.filter(o=>!o.descriptor.used&&o.descriptor.refs.every(({e,side},j)=>{const c=cuts.get(e),i=o.positions[j].i;return side==='start'?i<c.end:i>c.start}));
   if(eligible.length<2||!eligible.some(o=>o.move<=epsilon)||!eligible.some(o=>o.move>epsilon))continue;
   // Do not collapse the two endpoints of a short route into one point.
   const seen=new Set(),safe=[];
   for(const o of eligible){if(o.descriptor.refs.some(({e})=>seen.has(e)))continue;safe.push(o);for(const {e} of o.descriptor.refs)seen.add(e)}
   if(safe.length<2||!safe.some(o=>o.move<=epsilon))continue;
   for(const o of safe){
    o.descriptor.used=true;if(o.move>epsilon)merged++;
    for(const [j,{e,side}] of o.descriptor.refs.entries()){const c=cuts.get(e);c[side]=o.positions[j].i;if(keep.has(stopKey(o.descriptor.ends[j])))keep.add(k)}
   }
  }
  const replacements=new Map();
  for(const [e,{start,end}] of cuts)if(start>0||end<e.path.length-1){
   const path=e.path.slice(start,end+1),stops=[...new Set([0,...e.stops.filter(i=>i>=start&&i<=end).map(i=>i-start),path.length-1])].sort((a,b)=>a-b);
   replacements.set(e,{...e,path,stops});
  }
  return {replacements,merged};
 }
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
    const d=Math.abs(km[r.j][r.i]-km[r.j][i]);return d<=MERGE_RADIUS_KM+1e-8||(name&&name===n&&d<=.10+1e-8);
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
  // The earlier spacing pass is coverage-driven. Also coalesce selected
  // stops within 50 m on a common road, without touching pinned/manual stops
  // or sacrificing access. A selected OSM or mandatory vertex is preferred.
  const selected=new Map();
  for(const [j,e] of entries.entries())for(const i of chosen[j]){const k=stopKey(e.path[i]);if(!selected.has(k))selected.set(k,[]);selected.get(k).push({j,i})}
  const picked=[...selected].map(([k,refs])=>({k,refs,p:entries[refs[0].j].path[refs[0].i],priority:(candidates.get(k)?.pinned.length?2:0)+(catalogue.has(k)?1:0)})).sort((a,b)=>b.priority-a.priority||b.refs.length-a.refs.length||a.k.localeCompare(b.k)),bins=new Map();
  const active=new Set(picked.map(v=>v.k));let nearbyMerged=0;
  for(const target of picked){
   if(!active.has(target.k))continue;
   const c=candidates.get(target.k),[x,y]=bucket(target.p,MERGE_RADIUS_KM);
   // All earlier representative stops are in the spatial index.
   const nearby=[];
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const anchor of bins.get((x+dx)+','+(y+dy))||[])if(dist(anchor.p,target.p)<=MERGE_RADIUS_KM+1e-8)nearby.push(anchor);
   nearby.sort((a,b)=>b.priority-a.priority||dist(a.p,target.p)-dist(b.p,target.p));
   if(!c.pinned.length){
    for(const anchor of nearby){
     const replacement=candidates.get(anchor.k),moves=[];
     for(const r of target.refs){const ref=replacement.refs.find(q=>q.j===r.j&&Math.abs(km[q.j][q.i]-km[r.j][r.i])<=MERGE_RADIUS_KM+1e-8);if(ref)moves.push({r,ref})}
     if(moves.length!==target.refs.length)continue;
     if(accessCells){const covered=new Set(cells(replacement));if(cells(c).some(k=>!covered.has(k)))continue}
     for(const {r,ref} of moves){chosen[r.j].delete(r.i);chosen[ref.j].add(ref.i)}
     active.delete(target.k);nearbyMerged++;break;
    }
   }
   if(active.has(target.k)){const k=x+','+y;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(target)}
  }
  const uncoveredAccess=accessCells?pending.reduce((n,a)=>n+a.size,0):null;
  const result=chosen.map(s=>[...s].sort((a,b)=>a-b));let added=0,removed=0;
  entries.forEach((e,j)=>{const old=new Set(e.stops),next=new Set(result[j]);for(const i of next)if(!old.has(i))added++;for(const i of old)if(!next.has(i))removed++});
  const before=new Set(entries.flatMap(e=>e.stops.map(i=>stopKey(e.path[i])))),after=new Set(entries.flatMap((e,j)=>result[j].map(i=>stopKey(e.path[i]))));
  return {stops:result,before:before.size,after:after.size,added,removed,existing:[...after].filter(k=>catalogue.has(k)).length,duplicateOSM,nearbyMerged,uncoveredAccess};
 }
 return {MERGE_RADIUS_KM,prepare,unify,mergeNearbyTerminals,realIndices,busStop,stopKey,distance,edgeKey};
});
