importScripts('/simulation/walking-graph.js?v=1','/simulation/fixed-demand.js?v=3');
const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
// Do not materialize the full stop x demand-cell matrix in each worker.
// One coarse stop index and a bounded LRU supply candidates on demand.
function spatialAccessIndex(plans,access){
 const points=new Map(access.points),curve=access.curve,max=curve.at(-1)[0]/1000,bins=new Map();
 const bin=p=>[Math.floor(p[0]*111),Math.floor(p[1]*70)],range=Math.ceil(max);
 let order=0;for(const p of plans)for(const i of p.stops){const pos=p.l.path[i],k=bin(pos).join(',');if(!bins.has(k))bins.set(k,[]);bins.get(k).push({p,i,pos,order:order++})}
 function factor(d){const m=d*1000;if(m<=0)return 1;if(m>=curve.at(-1)[0])return 0;for(let i=1;i<curve.length;i++){const [x,y]=curve[i],[a,b]=curve[i-1];if(m<=x)return (b+(y-b)*(m-a)/(x-a))/100}return 0}
 const cache=new Map();let records=0,peak=0,queries=0,hits=0;
 function get(k){
  if(cache.has(k)){const v=cache.get(k);cache.delete(k);cache.set(k,v);hits++;return v}
  queries++;const q=points.get(k),out=[];if(q){const [x,y]=bin(q);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++)for(const st of bins.get((x+dx)+','+(y+dy))||[]){const d=dist(q,st.pos),f=factor(d);if(f>0)out.push({p:st.p,i:st.i,d,factor:f,order:st.order})}out.sort((a,b)=>a.order-b.order)}
  while(cache.size&&(cache.size>=2048||records+out.length>100000)){const k=cache.keys().next().value;records-=cache.get(k).length;cache.delete(k)}
  if(out.length<=100000){cache.set(k,out);records+=out.length;peak=Math.max(peak,records)}return out;
 }
 return {get,has:k=>get(k).length>0,stats:()=>({accessQueries:queries,accessHits:hits,accessPeakRecords:peak})};
}
// Bounded shortest paths on the walkable OSM network, not straight-line catchments.
// Use one graph and one precomputation worker; packed results are reused by every assignment iteration.
function elevationSampler(grid){
 if(!grid)return ()=>null;
 let raw=grid.values;if(!raw){const binary=atob(grid.data),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);raw=new Float32Array(bytes.buffer)}
 return p=>{const x=(p[1]-grid.west)/grid.dx-.5,y=(grid.north-p[0])/grid.dy-.5,i=Math.floor(x),j=Math.floor(y);if(i<0||j<0||i+1>=grid.width||j+1>=grid.height)return null;
 const a=raw[j*grid.width+i],b=raw[j*grid.width+i+1],c=raw[(j+1)*grid.width+i],d=raw[(j+1)*grid.width+i+1];if([a,b,c,d].some(z=>!Number.isFinite(z)||z===grid.nodata))return null;
 const fx=x-i,fy=y-j;return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy};
}
function effectiveWalkDistance(d,a,b){return Number.isFinite(a)&&Number.isFinite(b)?d+Math.abs(a-b)*.006:d}
async function pedestrianAccessIndex(plans,access,features,tick){
 const elevation=elevationSampler(access.elevation),graph=await walkingGraphModel.build(features,elevation,{tick}),atStop=new Map(),points=new Map(access.points),curve=access.curve,max=curve.at(-1)[0]/1000;
 const snap=graph.snap,pointIds=new Map(access.points.map(([k],i)=>[k,i])),snaps=new Map(),walkMax=(access.directWalkLimit||0)*4.5/60;
 // Reuse the same bounded search for short OD walking alternatives, regardless of stops.
 const pointSnap=i=>{if(!snaps.has(i))snaps.set(i,snap(access.points[i][1],.15));return snaps.get(i)};
 function factor(d){const m=d*1000;if(m>=curve.at(-1)[0])return 0;for(let i=1;i<curve.length;i++){const [x,y]=curve[i],[a,b]=curve[i-1];if(m<=x)return (b+(y-b)*(m-a)/(x-a))/100}return 0}
 let order=0;for(const p of plans)for(const i of p.stops){const pos=p.l.path[i],s=snap(pos,.075);if(s){const [u,d]=s;if(!atStop.has(u))atStop.set(u,[]);atStop.get(u).push({p,i,d,order})}order++}
 const ds=new Float64Array(graph.size),marks=new Uint32Array(graph.size);let stamp=0,queries=0;
 function get(k){queries++;const id=pointIds.get(k),start=id===undefined?null:pointSnap(id),out=[],walks=[],targets=new Map(),heap=[];out.walks=walks;if(!start)return out;
  for(const j of access.walkPairs?.[id]||[]){const node=pointSnap(j);if(!node)continue;const [u,d]=node;if(!targets.has(u))targets.set(u,[]);targets.get(u).push([j,d])}
  const searchMax=Math.max(max,targets.size?walkMax:0);stamp++;const [u0,d0]=start;if(d0>=searchMax)return out;
  function push(v){let i=heap.length;heap.push(v);while(i){const j=(i-1)>>1;if(heap[j][0]<=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}
  function pop(){const t=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return t}
  marks[u0]=stamp;ds[u0]=d0;push([d0,u0]);
  while(heap.length){const [d,u]=pop();if(marks[u]!==stamp||ds[u]!==d)continue;for(const [j,end] of targets.get(u)||[]){const km=d+end;if(km<=walkMax)walks.push([j,km])}for(const st of atStop.get(u)||[]){const walk=d+st.d,f=factor(walk);if(f>0)out.push({p:st.p,i:st.i,d:walk,factor:f,order:st.order})}for(let e=graph.head(u);e>=0;e=graph.next(e)){const v=graph.to(e),z=d+graph.weight(e);if(z<=searchMax&&(marks[v]!==stamp||z<ds[v])){marks[v]=stamp;ds[v]=z;push([z,v])}}}
  out.sort((a,b)=>a.order-b.order);walks.sort((a,b)=>a[0]-b[0]);return out;
 }
 return {get,stats:()=>({accessQueries:queries,walkGraphNodes:graph.size,walkGraphEdges:graph.edgeCount,walkGraphSlabBytes:graph.bytes})};
}
// Pack once on a dedicated worker. Fixed-size slabs avoid a temporary giant JS array.
const ACCESS_SLAB=32768;
function accessBuffer(bytes){return typeof SharedArrayBuffer==='function'?new SharedArrayBuffer(bytes):new ArrayBuffer(bytes)}
async function packAccess(plans,access,tick,walkingFeatures){
 const index=walkingFeatures?await pedestrianAccessIndex(plans,access,walkingFeatures,tick):spatialAccessIndex(plans,access),keys=access.points.map(([k])=>k),offsets=new Uint32Array(accessBuffer((keys.length+1)*4)),slabs=[],ids=new Map(plans.map((p,i)=>[p,i]));
 const stops=[],stopIds=plans.map(()=>new Map());for(const [p,plan] of plans.entries())for(const i of plan.stops){stopIds[p].set(i,stops.length);stops.push([p,i])}
 const pairCount=walkingFeatures?(access.walkPairs||[]).reduce((n,a)=>n+(a?.length||0),0):0;
 const walkBytes=pairCount*12+(keys.length+1)*4;if(walkBytes+offsets.byteLength>(access.maxBytes||128*1048576))return null;
 const walkOffsets=new Uint32Array(accessBuffer((keys.length+1)*4)),walkDest=new Uint32Array(accessBuffer(pairCount*4)),walkDistance=new Float64Array(accessBuffer(pairCount*8));let walkRecords=0;
 let records=0;for(let i=0;i<keys.length;i++){const candidates=index.get(keys[i]);for(const [j,km] of candidates.walks||[]){walkDest[walkRecords]=j;walkDistance[walkRecords++]=km}walkOffsets[i+1]=walkRecords;for(const c of candidates){if(records===0xffffffff)throw Error('Zbyt wiele dojść do przystanków');const local=records%ACCESS_SLAB;
  if(!local){if(walkBytes+offsets.byteLength+(slabs.length+1)*ACCESS_SLAB*20>(access.maxBytes||128*1048576))return null;slabs.push({stop:new Uint32Array(accessBuffer(ACCESS_SLAB*4)),distance:new Float64Array(accessBuffer(ACCESS_SLAB*8)),factor:new Float64Array(accessBuffer(ACCESS_SLAB*8))})}
  const slab=slabs.at(-1);slab.stop[local]=stopIds[ids.get(c.p)].get(c.i);slab.distance[local]=c.d;slab.factor[local]=c.factor;records++}offsets[i+1]=records;
  if((i+1)%250===0||i+1===keys.length)await tick('Dostępność komórek podróży',i+1,keys.length)}
 return {keys,offsets,slabs,stops,records,walkOffsets,walkDest,walkDistance,walkRecords,directWalkLimit:access.directWalkLimit||0,bytes:walkBytes+offsets.byteLength+slabs.length*ACCESS_SLAB*20,graphStats:{...index.stats?.(),walkRecords}};
}
function packedAccessIndex(plans,access){
 const ids=new Map(access.keys.map((k,i)=>[k,i])),cache=new Map();let records=0,peak=0,queries=0,hits=0;
 function get(k){
  if(cache.has(k)){const v=cache.get(k);cache.delete(k);cache.set(k,v);hits++;return v}
  queries++;const id=ids.get(k),out=[];if(id!==undefined)for(let i=access.offsets[id];i<access.offsets[id+1];i++){const slab=access.slabs[Math.floor(i/ACCESS_SLAB)],j=i%ACCESS_SLAB,[p,stop]=access.stops[slab.stop[j]];out.push({p:plans[p],i:stop,d:slab.distance[j],factor:slab.factor[j]})}
  while(cache.size&&(cache.size>=2048||records+out.length>100000)){const k=cache.keys().next().value;records-=cache.get(k).length;cache.delete(k)}
  if(out.length<=100000){cache.set(k,out);records+=out.length;peak=Math.max(peak,records)}return out;
 }
 function directWalkKm(a,b){const i=ids.get(a),j=ids.get(b);if(i===undefined||j===undefined||!access.walkOffsets)return null;let lo=access.walkOffsets[i],hi=access.walkOffsets[i+1];while(lo<hi){const m=(lo+hi)>>>1;if(access.walkDest[m]<j)lo=m+1;else hi=m}return lo<access.walkOffsets[i+1]&&access.walkDest[lo]===j?access.walkDistance[lo]:null}
 return {get,directWalkKm,has:k=>{const i=ids.get(k);return i!==undefined&&access.offsets[i+1]>access.offsets[i]},stats:()=>({accessQueries:queries,accessHits:hits,accessPeakRecords:peak})};
}
// Smooth time-based mode choice; leave a residual transit demand for people
// who cannot or do not want to walk. Fade out at the configurable walk horizon.
function walkingDiversionShare(walkMinutes,busMinutes,limit){
 if(!Number.isFinite(walkMinutes)||limit<=0||walkMinutes>=limit)return 0;
 const taper=Math.min(1,(limit-walkMinutes)/Math.min(3,limit));
 return taper*Math.min(.95,1/(1+Math.exp((walkMinutes-busMinutes)/3)));
}
// Railway passengers have already chosen the train; compare their local leg
// using actual walking and estimated door-to-door bus travel time, not a
// demographic modal-share assumption.
function railWalkingShare(walkMinutes,busMinutes,limit){
 return Number.isFinite(walkMinutes)&&limit>0&&walkMinutes<=limit&&(!Number.isFinite(busMinutes)||walkMinutes<=busMinutes)?1:0;
}

self.onmessage=async({data:{plans,flows,share,geometry,buildOnly,walkingFeatures,access,buildAccess,choicePenalty=30,collectGroups=false,collectDetails=false,analysisMode=null}})=>{try{const started=performance.now();const tick=async(label,n,total)=>{const elapsed=(performance.now()-started)/1000;self.postMessage({progress:true,label,n,total,elapsed})};
 if(buildAccess){const packed=await packAccess(plans,access,tick,walkingFeatures);if(!packed){self.postMessage({done:true,access:null});return}const buffers=[packed.offsets.buffer,packed.walkOffsets.buffer,packed.walkDest.buffer,packed.walkDistance.buffer,...packed.slabs.flatMap(s=>[s.stop.buffer,s.distance.buffer,s.factor.buffer])].filter(b=>b instanceof ArrayBuffer);self.postMessage({done:true,access:packed},buffers);return}
 if(buildOnly){
 const bins=new Map(),edges=plans.map(()=>[]);for(let p=0;p<plans.length;p++){const l=plans[p];for(const i of l.stops){const k=key(l.l.path[i]);if(!bins.has(k))bins.set(k,[]);bins.get(k).push([p,i])}}
 const nodes=[],ids=new Map(),spatial=new Map();
 function node(p){const k=p.join(',');if(ids.has(k))return ids.get(k);const i=nodes.length;ids.set(k,i);nodes.push({p,adj:[]});const b=key(p);if(!spatial.has(b))spatial.set(b,[]);spatial.get(b).push(i);return i}
 for(const f of walkingFeatures||[]){const t=f.properties?.tags||{},g=f.geometry;if(!t.highway||['motorway','motorway_link','trunk','trunk_link','construction','proposed','raceway'].includes(t.highway)||['no','private'].includes(t.foot)||(!['yes','designated','permissive'].includes(t.foot)&&['no','private'].includes(t.access)))continue;for(const path of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){for(let i=1;i<path.length;i++){const a=node([path[i-1][1],path[i-1][0]]),b=node([path[i][1],path[i][0]]),d=dist(nodes[a].p,nodes[b].p);nodes[a].adj.push([b,d]);nodes[b].adj.push([a,d])}}}
 function snap(p){const [x,y]=key(p).split(',').map(Number);let best=-1,d=.075;for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const i of spatial.get([x+dx,y+dy].join(','))||[]){const z=dist(p,nodes[i].p);if(z<=d){best=i;d=z}}return [best,d]}
 const stops=new Map(),atNode=new Map();for(const entries of bins.values())for(const [p,i] of entries){const pos=plans[p].l.path[i],k=pos.join(',');if(!stops.has(k)){const [n,d]=snap(pos);const v={n,d,entries:[]};stops.set(k,v);if(n>=0){if(!atNode.has(n))atNode.set(n,[]);atNode.get(n).push(v)}}stops.get(k).entries.push([p,i])}
 let done=0;for(const source of stops.values()){const connect=(target,d)=>{if(d>.375)return;for(const [p,i] of source.entries)for(const [q,j] of target.entries)if(p!==q)edges[p].push(i,q,j,d*60/4.5)};connect(source,0);if(source.n>=0){const distances=new Map([[source.n,source.d]]),queue=[[source.d,source.n]];while(queue.length){queue.sort((a,b)=>b[0]-a[0]);const [d,u]=queue.pop();if(d!==distances.get(u)||d>.375)continue;for(const target of atNode.get(u)||[])if(target!==source)connect(target,d+target.d);for(const [v,w] of nodes[u].adj){const z=d+w;if(z<=.375&&z<(distances.get(v)??Infinity)){distances.set(v,z);queue.push([z,v])}}}}if(++done%100===0||done===stops.size)await tick('Piesze węzły przesiadkowe',done,stops.size)}
 const packed=edges.map(e=>{const buffer=typeof SharedArrayBuffer==='function'?new SharedArrayBuffer(e.length*8):new ArrayBuffer(e.length*8);const a=new Float64Array(buffer);a.set(e);return a});self.postMessage({done:true,geometry:packed});return
 }
 const legacyCells=new Map();for(const p of plans){p.km=[0];for(let i=1;i<p.l.path.length;i++)p.km.push(p.km[i-1]+dist(p.l.path[i-1],p.l.path[i]));const v=p.l.directionSource===JSON.stringify(p.l.path)?p.l.directionVariants:null;p.directionKm=v?.map((x,d)=>{if(!x?.path?.length)return null;const m={};if(x.stopKm?.length===p.stops.length){p.stops.forEach((i,j)=>m[i]=x.stopKm[d?p.stops.length-1-j:j]);return m}const total=p.km.at(-1);for(const i of p.stops)m[i]=total>0?x.km*(d?1-p.km[i]/total:p.km[i]/total):0;return m});if(!access)for(const [k,i,d=0,factor=1] of p.cells||[]){if(!legacyCells.has(k))legacyCells.set(k,[]);legacyCells.get(k).push({p,i,d,factor})}}
 const byCell=access?(access.slabs?packedAccessIndex(plans,access):spatialAccessIndex(plans,access)):legacyCells;
 for(const p of plans){p.dailyBoardings=0;p.diag={direct:0,transfer:0,purposes:{},protectedHours:Array(48).fill(0),schoolHours:Array(48).fill(0),od:new Map(),jobs:new Map(),hours:[],peak:null};p.loads=Array.from({length:48},()=>new Float64Array(p.l.path.length+1));}
 const travel=(p,i,j)=>{if(i===j)return 0;if(p.l.circular){const m=p.directionKm?.[0]||p.km,km=p.directionKm?.[0]?p.l.directionVariants[0].km:p.km.at(-1);if(!km)return Infinity;return ((m[j]-m[i]+km)%km)*2.4}const d=i>j?1:0;if(p.l.oneWay&&d)return Infinity;if(p.directionKm){const m=p.directionKm[d];return m?Math.abs(m[i]-m[j])*2.4:Infinity}return Math.abs(p.km[i]-p.km[j])*2.4};const edgesByStop=geometry.map(edges=>{const m=new Map();for(let z=0;z<edges.length;z+=4){const i=edges[z];if(!m.has(i))m.set(i,[]);m.get(i).push(z)}return m});const ids=new Map(plans.map((p,i)=>[p,i])),wait=plans.map(p=>Math.max(1,Number(p.l.interval)||30)/2);
 // Generalised travel cost: the access curve influences route choice at both ends.
 // Keep it separate from actual journey minutes and apply the demand factor only once.
 const penalty=Number.isFinite(choicePenalty)?Math.max(0,Math.min(120,choicePenalty)):30;
 const accessPenalty=f=>penalty&&f<1?penalty*-Math.log(Math.max(Number.MIN_VALUE,f)):0;
 const walkCost=c=>c.choiceCost??=(c.d*60/4.5+accessPenalty(c.factor));
 // The graph still searches minimum-cost paths; loading is fractional instead of winner-takes-all.
 // An acceptable alternative may cost up to 15 extra generalized minutes. At identical
 // boarding/alighting stops, passengers can take the first suitable bus even when
 // that bus has a long headway. Weight those services by departures/hour and
 // exponentially discount extra travel/walking cost (5-minute scale).
 const extraMinutes=15,choiceScale=5,stopKey=p=>p.map(x=>x.toFixed(5)).join(',');
 const service=p=>p.l.name==null?ids.get(p):String(p.l.name);
 const headway=p=>Math.max(1,Number(p.l.interval)||30);
 const atStop=new Map(),positions=new Map();
 for(const p of plans){const m=new Map();positions.set(p,m);for(const i of p.stops){const k=stopKey(p.l.path[i]);m.set(i,k);if(!atStop.has(k))atStop.set(k,[]);atStop.get(k).push([p,i])}}
 const stopAt=(p,i)=>positions.get(p).get(i);
 function weightedOptions(options){
  if(options.length===1){const x=options[0];return [{...x,share:1,wait:headway(x.leg[0])/2}]}
  // Take the first acceptable service at a shared stop. For a different
  // boarding stop, compare its total expected cost, including waiting.
  const groups=new Map();
  for(const x of options){const k=stopAt(x.leg[0],x.leg[1]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
  const sets=[];
  for(const opts of groups.values()){
   const min=opts.reduce((m,x)=>Math.min(m,x.base),Infinity);
   let frequency=0,total=0;
   for(const x of opts){const f=1/headway(x.leg[0]);frequency+=f;x.weight=f*Math.exp(-(x.base-min)/choiceScale);total+=x.weight}
   const wait=.5/frequency,cost=wait+opts.reduce((n,x)=>n+x.base*x.weight/total,0);
   sets.push({opts,total,wait,cost});
  }
  const min=sets.reduce((m,x)=>Math.min(m,x.cost),Infinity);let total=0;
  for(const set of sets){set.weight=Math.exp(-(set.cost-min)/choiceScale);total+=set.weight}
  return sets.flatMap(set=>set.opts.map(x=>({...x,share:set.weight/total*x.weight/set.total,wait:set.wait})));
 }
 function directOptions(candidates,best){
  const [p,i,j]=best.legs[0],a=stopAt(p,i),b=stopAt(p,j),base=best.cost-headway(p)/2;
  const options=[];
  for(const x of candidates.values()){
   const [q,u,v]=x.legs[0],t=x.cost-headway(q)/2;
   const common=stopAt(q,u)===a&&stopAt(q,v)===b&&Math.abs(t-base)<=extraMinutes;
   if(x.cost<=best.cost+extraMinutes||common)options.push({leg:x.legs[0],base:t,factor:x.factor});
  }
  return weightedOptions(options);
 }
 // Also split each leg of the best transfer itinerary at its actual shared stops.
 // Index only physical stops (not coarse OD cells), so a substitute preserves all
 // walking links and its direction. Cache a bounded number of stop-pair lookups.
 const commonPairs=new Map();
 function commonLegs(a,b){
  const k=a+'>'+b;
  if(commonPairs.has(k))return commonPairs.get(k);
  const ends=new Map();for(const [p,j] of atStop.get(b)||[]){if(!ends.has(p))ends.set(p,[]);ends.get(p).push(j)}
  const out=[];for(const [p,i] of atStop.get(a)||[])for(const j of ends.get(p)||[]){const t=travel(p,i,j);if(i!==j&&Number.isFinite(t)&&t>0)out.push({leg:[p,i,j],base:t})}
  if(commonPairs.size>=4096)commonPairs.delete(commonPairs.keys().next().value);
  commonPairs.set(k,out);return out;
 }
 function transferOptions(legs,region){
  const required=new Set(legs.map(([p])=>service(p)));
  const alternatives=legs.map(([p,i,j])=>{
   const base=travel(p,i,j),name=service(p),bestByService=new Map([[name,{leg:[p,i,j],base}]]);
   for(const x of commonLegs(stopAt(p,i),stopAt(p,j))){
    if(region&&x.leg[0].l.municipality!==region)continue;
    const other=service(x.leg[0]);
    if(other!==name&&required.has(other))continue;
    if(Math.abs(x.base-base)>extraMinutes&&x.base+headway(x.leg[0])/2>base+headway(p)/2+extraMinutes)continue;
    const prev=bestByService.get(other);
    if(!prev||x.base+headway(x.leg[0])/2<prev.base+headway(prev.leg[0])/2)bestByService.set(other,{...x});
   }
   return [...bestByService.values()];
  });
  // Do not simulate boarding the same substitute service twice in one itinerary.
  const uses=new Map();for(const opts of alternatives)for(const x of opts){const name=service(x.leg[0]);uses.set(name,(uses.get(name)||0)+1)}
  return alternatives.map(opts=>weightedOptions(opts.filter(x=>required.has(service(x.leg[0]))||uses.get(service(x.leg[0]))===1)));
 }
 const profile={origins:0,od:0,hits:0,scanMs:0,edgeMs:0,lookupMs:0,loadMs:0,edges:0,vertices:0,splitDirectOD:0,splitTransferOD:0,splitModeOD:0,splitPassengers:0,walkedOD:0};let walked=0,unserved=0,unservedAccess=0,lostAccess=0,changed=0,direct=0,lastOrigin=null,layers=[],cache=new Map();
 function choose(a,b,region=null){
 const originKey=region?a+'|'+region:a;
 if(originKey!==lastOrigin){profile.origins++;lastOrigin=originKey;cache.clear();layers=[];let states=new Map();
 const put=(map,p,i,v,legs,originFactor)=>{let m=map.get(p);if(!m)map.set(p,m=new Map());if(!m.has(i)||m.get(i).v>v)m.set(i,{v,i,legs,originFactor})};
 for(const x of byCell.get(a)||[]){if(region&&x.p.l.municipality!==region)continue;const p=ids.get(x.p);put(states,p,x.i,wait[p]+walkCost(x),[],x.factor)}
 for(let depth=0;depth<4&&states.size;depth++){
 const arrivals=new Map(),next=new Map();
 for(const [p,entries] of states){const scanStart=performance.now();const line=plans[p],km=line.km,at=new Map();profile.vertices+=line.stops.length;let best=null;
 if(line.l.circular){for(const j of line.stops){let cost=Infinity;for(const e of entries.values()){if(e.i===j)continue;const v=e.v+travel(line,e.i,j);if(v<cost){cost=v;at.set(j,e)}}}}else{for(const j of line.stops){if(best&&Number.isFinite(travel(line,best.i,j)))at.set(j,best);const e=entries.get(j);const coord=i=>line.directionKm?.[0]?.[i]??km[i];if(e&&(!best||e.v-coord(j)*2.4<best.v-coord(best.i)*2.4))best=e}
 best=null;for(let k=line.stops.length-1;k>=0;k--){const j=line.stops[k],x=at.get(j);if(best&&Number.isFinite(travel(line,best.i,j))&&(!x||best.v+travel(line,best.i,j)<x.v+travel(line,x.i,j)))at.set(j,best);const e=entries.get(j);const coord=i=>line.directionKm?.[1]?.[i]??-km[i];if(e&&(!best||e.v-coord(j)*2.4<best.v-coord(best.i)*2.4))best=e}
 }profile.scanMs+=performance.now()-scanStart;arrivals.set(p,at);if(depth===3)continue;
 const edgeStart=performance.now();const edges=geometry[p];for(const [i,offsets] of edgesByStop[p]){const e=at.get(i);if(!e)continue;const base=e.v+travel(line,e.i,i);profile.edges+=offsets.length;for(const z of offsets){const q=edges[z+1],j=edges[z+2];if(region&&plans[q].l.municipality!==region)continue;const v=base+edges[z+3]+wait[q];const existing=next.get(q)?.get(j);if(existing&&existing.v<=v)continue;put(next,q,j,v,[...e.legs,[line,e.i,i]],e.originFactor)}}
 profile.edgeMs+=performance.now()-edgeStart;}layers.push(arrivals);states=next;
 }}
 if(cache.has(b)){profile.hits++;return cache.get(b)}profile.od++;const lookupStart=performance.now();let best=null,cost=Infinity;
  const destination=byCell.get(b)||[],directCandidates=new Map();
  for(let depth=0;depth<layers.length;depth++)for(const y of destination){
   const e=layers[depth].get(ids.get(y.p))?.get(y.i);if(!e)continue;
   const v=e.v+travel(y.p,e.i,y.i)+walkCost(y);if(!Number.isFinite(v))continue;
   const name=depth===0?service(y.p):null,previous=depth===0?directCandidates.get(name):null;
   if(v<cost||(depth===0&&(!previous||v<previous.cost))){
    const candidate={legs:[...e.legs,[y.p,e.i,y.i]],factor:e.originFactor*y.factor,cost:v};
    if(depth===0&&(!previous||v<previous.cost))directCandidates.set(name,candidate);
    if(v<cost){cost=v;best=candidate}
   }
  }
  let choice=null;
  if(best){
   let directSet=null,transferSet=null,directShare=0;
   if(best.legs.length===1){directSet=directOptions(directCandidates,best);directShare=1}
   else{
    transferSet=transferOptions(best.legs,region);
    // Compare a direct service set against the fastest transfer path when the
    // latter won the original search. Never add a needless, slower transfer
    // to an already competitive direct journey.
    const bestDirect=[...directCandidates.values()].reduce((x,y)=>!x||y.cost<x.cost?y:x,null);
    if(bestDirect){
     const opts=directOptions(directCandidates,bestDirect);
     const directCost=opts.reduce((m,x)=>Math.min(m,x.base+x.wait),Infinity);
     let transferCost=best.cost;
     for(let k=0;k<best.legs.length;k++){
      const leg=best.legs[k];transferCost-=headway(leg[0])/2+travel(...leg);
      transferCost+=transferSet[k].reduce((n,x)=>n+x.share*(x.wait+x.base),0);
     }
     const extra=directCost-transferCost;
     if(extra<=0){directSet=opts;directShare=1;transferSet=null}
     else if(extra<=extraMinutes){directSet=opts;const w=Math.exp(-extra/choiceScale);directShare=w/(1+w)}
    }
   }
   const sharedDirect=directSet?.length>1,sharedTransfer=transferSet?.some(x=>x.length>1),mixed=directShare>0&&directShare<1;
   if(sharedDirect)profile.splitDirectOD++;if(sharedTransfer)profile.splitTransferOD++;if(mixed)profile.splitModeOD++;
   // Compare physical modelled time, not the artificial access-curve penalty.
   let busMinutes=0;
   if(directSet)busMinutes+=directShare*directSet.reduce((n,x)=>n+x.share*(x.base+x.wait-accessPenalty(x.factor)),0);
   if(transferSet){let minutes=best.cost-accessPenalty(best.factor);for(let k=0;k<best.legs.length;k++){const leg=best.legs[k];minutes-=headway(leg[0])/2+travel(...leg);minutes+=transferSet[k].reduce((n,x)=>n+x.share*(x.wait+x.base),0)}busMinutes+=(1-directShare)*minutes}
   choice={directSet,transferSet,directShare,factor:best.factor,split:sharedDirect||sharedTransfer||mixed,busMinutes:Math.max(0,busMinutes)};
  }
  profile.lookupMs+=performance.now()-lookupStart;cache.set(b,choice);return choice
 }
 // Only the baseline collects demand. Alternatives are interchangeable only
// when both physical stops match; every recorded passenger traverses a full leg.
const demandGroups=new Map(), optionKeys=new WeakMap(),flexibleRecorder=collectDetails?fixedDemandModel.recorder():null;
function collectLeg(option,options,hour,n,transfer,f){
 if(!collectGroups||!(n>0))return;
 let k=optionKeys.get(option);
 if(k===undefined){
  const [p,i,j]=option.leg,a=stopAt(p,i),b=stopAt(p,j);
  const variants=[...new Set(options.filter(x=>stopAt(x.leg[0],x.leg[1])===a&&stopAt(x.leg[0],x.leg[2])===b).map(x=>[ids.get(x.leg[0]),x.leg[1],x.leg[2]].join(',')))].sort();
  k=variants.join(';');optionKeys.set(option,k);
 }
 const id=hour+'|'+k;demandGroups.set(id,(demandGroups.get(id)||0)+n);
 if(flexibleRecorder&&k.includes(';')){const [p,i,j]=option.leg,alt=k.split(';').indexOf([ids.get(p),i,j].join(','));if(alt<0)throw Error('Brak wariantu relacji bazowej');flexibleRecorder.add(id,alt,n,transfer,f.kind,f.a,f.b)}
}
const analysisGroups=analysisMode?new Map():null;
function analysisRecord(f,direct,changed,walked,minutes){
 if(!analysisGroups)return;
 const origin=f.originMunicipality,destination=f.destinationMunicipality,kind=f.kind||'other',k=JSON.stringify([origin,destination,kind]);
 const v=analysisGroups.get(k)||{origin,destination,kind,potential:0,served:0,direct:0,changed:0,walked:0,minutes:0,from:[0,0],to:[0,0]};
 const n=f.n*share;v.potential+=n;v.direct+=direct;v.changed+=changed;v.served+=direct+changed;v.walked+=walked;v.minutes+=minutes*(direct+changed);
 for(let i=0;i<2;i++){v.from[i]+=f.a[i]*n;v.to[i]+=f.b[i]*n}analysisGroups.set(k,v);
}
const railStations={};
function recordRail(f,walked,bus,unserved,lost){
 if(f.kind!=='rail'||f.poiId==null)return;
 const r=railStations[f.poiId]??={potential:0,walked:0,bus:0,unserved:0,lost:0};
 r.potential+=f.n*share;r.walked+=walked;r.bus+=bus;r.unserved+=unserved;r.lost+=lost;
}
const missedFlows=[];let flowDone=0;const orderedFlows=flows.map(f=>({...f,ak:key(f.a)})).sort((a,b)=>a.ak.localeCompare(b.ak));for(const f of orderedFlows){if(++flowDone%250===0||flowDone===flows.length)await tick('Przypisywanie podróży',flowDone,flows.length);const a=f.ak,b=key(f.b);if(a===b)continue;let n=f.n*share,walkedPart=0;const strict=analysisMode==='isolated',blocked=strict&&(!f.originMunicipality||f.originMunicipality!==f.destinationMunicipality);const choice=blocked?null:choose(a,b,strict?f.originMunicipality:null);const walkingKm=byCell.directWalkKm?.(a,b);if(walkingKm!=null){const diversion=n*(f.kind==='rail'?railWalkingShare:walkingDiversionShare)(walkingKm*60/4.5,choice?.busMinutes??Infinity,access.directWalkLimit);if(diversion>0){walked+=diversion;walkedPart=diversion;n-=diversion;profile.walkedOD++}}if(!choice){recordRail(f,walkedPart,0,n,0);analysisRecord(f,0,0,walkedPart,0);unserved+=n;if(!byCell.has(a)||!byCell.has(b))unservedAccess+=n;if(!analysisMode&&n>0)missedFlows.push({a:f.a,b:f.b,n,kind:f.kind,hour:f.hour,reason:!byCell.has(a)&&!byCell.has(b)?'both':!byCell.has(a)?'origin':!byCell.has(b)?'destination':'connection',originLines:[...new Set((byCell.get(a)||[]).map(y=>y.p.l.name))],destinationLines:[...new Set((byCell.get(b)||[]).map(y=>y.p.l.name))],originWalkKm:byCell.has(a)?(byCell.get(a)||[]).reduce((m,y)=>Math.min(m,y.d),Infinity):null,destinationWalkKm:byCell.has(b)?(byCell.get(b)||[]).reduce((m,y)=>Math.min(m,y.d),Infinity):null});continue}const loadStart=performance.now();
  function board([p,i,j],n,minutes,transfer,option,options){
   if(!(n>0))return;
   p.dailyBoardings+=n;p.stopCounts??={};(p.stopCounts[i]??=[0,0])[0]+=n;(p.stopCounts[j]??=[0,0])[1]+=n;
   const d=p.diag;d[transfer?'transfer':'direct']+=n;d.purposes[f.kind]=(d.purposes[f.kind]||0)+n;const dk=[a,b,f.kind].join('|');let v=d.od.get(dk);if(!v){v={a:f.a,b:f.b,kind:f.kind,i,j,n:0};d.od.set(dk,v)}v.n+=n;
   if(f.kind==='work'){for(const k of new Set([a,b]))d.jobs.set(k,(d.jobs.get(k)||0)+n)}
   const hour=Math.floor(minutes/60)%24,load=p.loads[hour*2+(p.l.circular?0:i>j?1:0)];
   if(f.kind==='school'||f.kind==='work')d.protectedHours[hour*2+(p.l.circular?0:i>j?1:0)]+=n;
   if(f.kind==='school')d.schoolHours[hour*2+(p.l.circular?0:i>j?1:0)]+=n;
   collectLeg(option,options,hour,n,transfer,f);
   if(p.l.circular&&i>j){load[i]+=n;load[p.l.path.length-1]-=n;load[0]+=n;load[j]-=n}else{load[Math.min(i,j)]+=n;load[Math.max(i,j)]-=n;}
  }
  let accepted=0,acceptedDirect=0;
  if(choice.directSet){
   let directAccepted=0;
   for(const x of choice.directSet){const portion=n*choice.directShare*x.share*x.factor;directAccepted+=portion;board(x.leg,portion,f.hour*60+x.wait,false,x,choice.directSet)}
   direct+=directAccepted;accepted+=directAccepted;acceptedDirect=directAccepted;
  }
  if(choice.transferSet){
   const transferAccepted=n*(1-choice.directShare)*choice.factor;changed+=transferAccepted;accepted+=transferAccepted;
   if(choice.transferSet.every(opts=>opts.length===1)){
    let minutes=f.hour*60;
    for(const [x] of choice.transferSet){minutes+=x.wait;board(x.leg,transferAccepted,minutes,true,x,[x]);minutes+=travel(...x.leg)+3}
   }else{
    // Same physical transfer stops: carry the entire accepted demand over every leg.
    // Preserve the hourly arrival distribution rather than replicate passengers.
    let arrivals=new Map([[f.hour*60,transferAccepted]]);
    for(const opts of choice.transferSet){
     const next=new Map();
     for(const [minutes,amount] of arrivals)for(const x of opts){
      const portion=amount*x.share,t=minutes+x.wait;
      board(x.leg,portion,t,true,x,opts);
      // Bucket by minute to bound the number of states even with several shared legs.
      const arrival=Math.round(t+travel(...x.leg)+3);next.set(arrival,(next.get(arrival)||0)+portion);
     }
     arrivals=next;
    }
   }
  }
  let lost=Math.max(0,n-accepted);
  if(f.kind==='rail'&&walkingKm!=null&&access.directWalkLimit>0&&walkingKm*60/4.5<=access.directWalkLimit){walked+=lost;walkedPart+=lost;lost=0;}
  recordRail(f,walkedPart,accepted,0,lost);
  analysisRecord(f,acceptedDirect,accepted-acceptedDirect,walkedPart,choice.busMinutes);lostAccess+=lost;if(choice.split)profile.splitPassengers+=accepted;
  profile.loadMs+=performance.now()-loadStart}


Object.assign(profile,byCell.stats?.()||{});const output=plans.map(p=>({dailyBoardings:p.dailyBoardings,stopCounts:p.stopCounts,diag:p.diag,loads:p.loads})),flexibleBatch=flexibleRecorder?.finish();self.postMessage({done:true,plans:output,direct,changed,walked,unserved,unservedAccess,lostAccess,missedFlows,profile,railStations,analysisGroups,demandGroups:collectGroups?demandGroups:null,flexibleBatch},[...output.flatMap(p=>p.loads.map(a=>a.buffer)),...(flexibleBatch?.slabs||[]).map(a=>a.buffer)])}catch(e){self.postMessage({error:e.message})}};

