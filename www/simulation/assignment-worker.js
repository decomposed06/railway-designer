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
 const raw=grid.values||new Float32Array(Uint8Array.from(atob(grid.data),c=>c.charCodeAt(0)).buffer);
 return p=>{const x=(p[1]-grid.west)/grid.dx-.5,y=(grid.north-p[0])/grid.dy-.5,i=Math.floor(x),j=Math.floor(y);if(i<0||j<0||i+1>=grid.width||j+1>=grid.height)return null;
 const a=raw[j*grid.width+i],b=raw[j*grid.width+i+1],c=raw[(j+1)*grid.width+i],d=raw[(j+1)*grid.width+i+1];if([a,b,c,d].some(z=>!Number.isFinite(z)||z===grid.nodata))return null;
 const fx=x-i,fy=y-j;return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy};
}
function effectiveWalkDistance(d,a,b){return Number.isFinite(a)&&Number.isFinite(b)?d+Math.abs(a-b)*.006:d}
function pedestrianAccessIndex(plans,access,features){
 const elevation=elevationSampler(access.elevation);
 const nodes=[],ids=new Map(),bins=new Map(),atStop=new Map(),points=new Map(access.points),curve=access.curve,max=curve.at(-1)[0]/1000;
 const xy=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];
 const node=(p,k)=>{if(ids.has(k))return ids.get(k);const i=nodes.length;ids.set(k,i);nodes.push({p,z:elevation(p),adj:[]});const b=key(p);if(!bins.has(b))bins.set(b,[]);bins.get(b).push(i);return i};
 for(const f of features){const t=f.properties?.tags||{},g=f.geometry;if(!g||!t.highway||['motorway','motorway_link','construction','proposed','raceway'].includes(t.highway)||['no','private'].includes(t.foot)||(!['yes','designated','permissive'].includes(t.foot)&&(['no','private'].includes(t.access)||['trunk','trunk_link'].includes(t.highway))))continue;
  for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[])for(let j=1;j<line.length;j++){const a=[line[j-1][1],line[j-1][0]],b=[line[j][1],line[j][0]],n=Math.max(1,Math.ceil(dist(a,b)/.05));let u=node(a,'v:'+a.join(','));for(let k=1;k<=n;k++){const p=k===n?b:[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],v=node(p,k===n?'v:'+b.join(','):'e:'+u+':'+p.join(',')),w=effectiveWalkDistance(dist(nodes[u].p,p),nodes[u].z,nodes[v].z);if(u!==v){nodes[u].adj.push([v,w]);nodes[v].adj.push([u,w])}u=v}}
 }
 function snap(p,limit){const [x,y]=xy(p),range=Math.ceil(limit*10)+1;let best=-1,d=limit;for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++)for(const u of bins.get((x+i)+','+(y+j))||[]){const z=dist(p,nodes[u].p);if(z<=d){best=u;d=z}}return best<0?null:[best,d]}
 function factor(d){const m=d*1000;if(m>=curve.at(-1)[0])return 0;for(let i=1;i<curve.length;i++){const [x,y]=curve[i],[a,b]=curve[i-1];if(m<=x)return (b+(y-b)*(m-a)/(x-a))/100}return 0}
 let order=0;for(const p of plans)for(const i of p.stops){const pos=p.l.path[i],s=snap(pos,.075);if(s){const [u,d]=s;if(!atStop.has(u))atStop.set(u,[]);atStop.get(u).push({p,i,d,order})}order++}
 const ds=new Float64Array(nodes.length),marks=new Uint32Array(nodes.length);let stamp=0,queries=0;
 function get(k){queries++;const p=points.get(k),start=p&&snap(p,.15);if(!start)return [];const out=[],heap=[];stamp++;const [u0,d0]=start;if(d0>=max)return out;
  function push(v){let i=heap.length;heap.push(v);while(i){const j=(i-1)>>1;if(heap[j][0]<=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}
  function pop(){const t=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=v[0])break;heap[i]=heap[j];i=j}heap[i]=v}return t}
  marks[u0]=stamp;ds[u0]=d0;push([d0,u0]);
  while(heap.length){const [d,u]=pop();if(marks[u]!==stamp||ds[u]!==d)continue;for(const st of atStop.get(u)||[]){const walk=d+st.d,f=factor(walk);if(f>0)out.push({p:st.p,i:st.i,d:walk,factor:f,order:st.order})}for(const [v,w] of nodes[u].adj){const z=d+w;if(z<max&&(marks[v]!==stamp||z<ds[v])){marks[v]=stamp;ds[v]=z;push([z,v])}}}
  out.sort((a,b)=>a.order-b.order);return out;
 }
 return {get,stats:()=>({accessQueries:queries})};
}
// Pack once on a dedicated worker. Fixed-size slabs avoid a temporary giant JS array.
const ACCESS_SLAB=32768;
function accessBuffer(bytes){return typeof SharedArrayBuffer==='function'?new SharedArrayBuffer(bytes):new ArrayBuffer(bytes)}
async function packAccess(plans,access,tick,walkingFeatures){
 const index=walkingFeatures?pedestrianAccessIndex(plans,access,walkingFeatures):spatialAccessIndex(plans,access),keys=access.points.map(([k])=>k),offsets=new Uint32Array(accessBuffer((keys.length+1)*4)),slabs=[],ids=new Map(plans.map((p,i)=>[p,i]));
 const stops=[],stopIds=plans.map(()=>new Map());for(const [p,plan] of plans.entries())for(const i of plan.stops){stopIds[p].set(i,stops.length);stops.push([p,i])}
 let records=0;for(let i=0;i<keys.length;i++){for(const c of index.get(keys[i])){if(records===0xffffffff)throw Error('Zbyt wiele dojść do przystanków');const local=records%ACCESS_SLAB;
  if(!local){if(offsets.byteLength+(slabs.length+1)*ACCESS_SLAB*20>(access.maxBytes||128*1048576))return null;slabs.push({stop:new Uint32Array(accessBuffer(ACCESS_SLAB*4)),distance:new Float64Array(accessBuffer(ACCESS_SLAB*8)),factor:new Float64Array(accessBuffer(ACCESS_SLAB*8))})}
  const slab=slabs.at(-1);slab.stop[local]=stopIds[ids.get(c.p)].get(c.i);slab.distance[local]=c.d;slab.factor[local]=c.factor;records++}offsets[i+1]=records;
  if((i+1)%250===0||i+1===keys.length)await tick('Dostępność komórek podróży',i+1,keys.length)}
 return {keys,offsets,slabs,stops,records,bytes:offsets.byteLength+slabs.length*ACCESS_SLAB*20};
}
function packedAccessIndex(plans,access){
 const ids=new Map(access.keys.map((k,i)=>[k,i])),cache=new Map();let records=0,peak=0,queries=0,hits=0;
 function get(k){
  if(cache.has(k)){const v=cache.get(k);cache.delete(k);cache.set(k,v);hits++;return v}
  queries++;const id=ids.get(k),out=[];if(id!==undefined)for(let i=access.offsets[id];i<access.offsets[id+1];i++){const slab=access.slabs[Math.floor(i/ACCESS_SLAB)],j=i%ACCESS_SLAB,[p,stop]=access.stops[slab.stop[j]];out.push({p:plans[p],i:stop,d:slab.distance[j],factor:slab.factor[j]})}
  while(cache.size&&(cache.size>=2048||records+out.length>100000)){const k=cache.keys().next().value;records-=cache.get(k).length;cache.delete(k)}
  if(out.length<=100000){cache.set(k,out);records+=out.length;peak=Math.max(peak,records)}return out;
 }
 return {get,has:k=>{const i=ids.get(k);return i!==undefined&&access.offsets[i+1]>access.offsets[i]},stats:()=>({accessQueries:queries,accessHits:hits,accessPeakRecords:peak})};
}
self.onmessage=async({data:{plans,flows,share,geometry,buildOnly,walkingFeatures,access,buildAccess,choicePenalty=30}})=>{try{const started=performance.now();const tick=async(label,n,total)=>{const elapsed=(performance.now()-started)/1000;self.postMessage({progress:true,label,n,total,elapsed})};
 if(buildAccess){const packed=await packAccess(plans,access,tick,walkingFeatures);if(!packed){self.postMessage({done:true,access:null});return}const buffers=[packed.offsets.buffer,...packed.slabs.flatMap(s=>[s.stop.buffer,s.distance.buffer,s.factor.buffer])].filter(b=>b instanceof ArrayBuffer);self.postMessage({done:true,access:packed},buffers);return}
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
 for(const p of plans){p.dailyBoardings=0;p.diag={direct:0,transfer:0,purposes:{},od:new Map(),jobs:new Map(),hours:[],peak:null};p.loads=Array.from({length:48},()=>new Float64Array(p.l.path.length+1));}
 const travel=(p,i,j)=>{if(i===j)return 0;if(p.l.circular){const m=p.directionKm?.[0]||p.km,km=p.directionKm?.[0]?p.l.directionVariants[0].km:p.km.at(-1);if(!km)return Infinity;return ((m[j]-m[i]+km)%km)*2.4}const d=i>j?1:0;if(p.l.oneWay&&d)return Infinity;if(p.directionKm){const m=p.directionKm[d];return m?Math.abs(m[i]-m[j])*2.4:Infinity}return Math.abs(p.km[i]-p.km[j])*2.4};const edgesByStop=geometry.map(edges=>{const m=new Map();for(let z=0;z<edges.length;z+=4){const i=edges[z];if(!m.has(i))m.set(i,[]);m.get(i).push(z)}return m});const ids=new Map(plans.map((p,i)=>[p,i])),wait=plans.map(p=>Math.max(1,Number(p.l.interval)||30)/2);
 // Generalised travel cost: the access curve influences route choice at both ends.
 // Keep it separate from actual journey minutes and apply the demand factor only once.
 const penalty=Number.isFinite(choicePenalty)?Math.max(0,Math.min(120,choicePenalty)):30;
 const walkCost=c=>c.choiceCost??=(c.d*60/4.5+(penalty&&c.factor<1?penalty*-Math.log(Math.max(Number.MIN_VALUE,c.factor)):0));
 const profile={origins:0,od:0,hits:0,scanMs:0,edgeMs:0,lookupMs:0,loadMs:0,edges:0,vertices:0};let unserved=0,unservedAccess=0,lostAccess=0,changed=0,direct=0,lastOrigin=null,layers=[],cache=new Map();
 function choose(a,b){
 if(a!==lastOrigin){profile.origins++;lastOrigin=a;cache.clear();layers=[];let states=new Map();
 const put=(map,p,i,v,legs,originFactor)=>{let m=map.get(p);if(!m)map.set(p,m=new Map());if(!m.has(i)||m.get(i).v>v)m.set(i,{v,i,legs,originFactor})};
 for(const x of byCell.get(a)||[]){const p=ids.get(x.p);put(states,p,x.i,wait[p]+walkCost(x),[],x.factor)}
 for(let depth=0;depth<4&&states.size;depth++){
 const arrivals=new Map(),next=new Map();
 for(const [p,entries] of states){const scanStart=performance.now();const line=plans[p],km=line.km,at=new Map();profile.vertices+=line.stops.length;let best=null;
 if(line.l.circular){for(const j of line.stops){let cost=Infinity;for(const e of entries.values()){if(e.i===j)continue;const v=e.v+travel(line,e.i,j);if(v<cost){cost=v;at.set(j,e)}}}}else{for(const j of line.stops){if(best&&Number.isFinite(travel(line,best.i,j)))at.set(j,best);const e=entries.get(j);const coord=i=>line.directionKm?.[0]?.[i]??km[i];if(e&&(!best||e.v-coord(j)*2.4<best.v-coord(best.i)*2.4))best=e}
 best=null;for(let k=line.stops.length-1;k>=0;k--){const j=line.stops[k],x=at.get(j);if(best&&Number.isFinite(travel(line,best.i,j))&&(!x||best.v+travel(line,best.i,j)<x.v+travel(line,x.i,j)))at.set(j,best);const e=entries.get(j);const coord=i=>line.directionKm?.[1]?.[i]??-km[i];if(e&&(!best||e.v-coord(j)*2.4<best.v-coord(best.i)*2.4))best=e}
 }profile.scanMs+=performance.now()-scanStart;arrivals.set(p,at);if(depth===3)continue;
 const edgeStart=performance.now();const edges=geometry[p];for(const [i,offsets] of edgesByStop[p]){const e=at.get(i);if(!e)continue;const base=e.v+travel(line,e.i,i);profile.edges+=offsets.length;for(const z of offsets){const q=edges[z+1],j=edges[z+2],v=base+edges[z+3]+wait[q];const existing=next.get(q)?.get(j);if(existing&&existing.v<=v)continue;put(next,q,j,v,[...e.legs,[line,e.i,i]],e.originFactor)}}
 profile.edgeMs+=performance.now()-edgeStart;}layers.push(arrivals);states=next;
 }}
 if(cache.has(b)){profile.hits++;return cache.get(b)}profile.od++;const lookupStart=performance.now();let best=null,cost=Infinity;
 const destination=byCell.get(b)||[];for(const layer of layers)for(const y of destination){const e=layer.get(ids.get(y.p))?.get(y.i);if(!e)continue;const v=e.v+travel(y.p,e.i,y.i)+walkCost(y);if(v<cost){cost=v;best={legs:[...e.legs,[y.p,e.i,y.i]],factor:e.originFactor*y.factor}}}
 profile.lookupMs+=performance.now()-lookupStart;cache.set(b,best);return best
 }
 const missedFlows=[];let flowDone=0;const orderedFlows=flows.map(f=>({...f,ak:key(f.a)})).sort((a,b)=>a.ak.localeCompare(b.ak));for(const f of orderedFlows){if(++flowDone%250===0||flowDone===flows.length)await tick('Przypisywanie podróży',flowDone,flows.length);const a=f.ak,b=key(f.b);if(a===b)continue;let n=f.n*share;const choice=choose(a,b);if(!choice){unserved+=n;if(!byCell.has(a)||!byCell.has(b))unservedAccess+=n;missedFlows.push({a:f.a,b:f.b,n,kind:f.kind,hour:f.hour,reason:!byCell.has(a)&&!byCell.has(b)?'both':!byCell.has(a)?'origin':!byCell.has(b)?'destination':'connection',originLines:[...new Set((byCell.get(a)||[]).map(y=>y.p.l.name))],destinationLines:[...new Set((byCell.get(b)||[]).map(y=>y.p.l.name))],originWalkKm:byCell.has(a)?(byCell.get(a)||[]).reduce((m,y)=>Math.min(m,y.d),Infinity):null,destinationWalkKm:byCell.has(b)?(byCell.get(b)||[]).reduce((m,y)=>Math.min(m,y.d),Infinity):null});continue}const best=choice.legs;const accepted=n*choice.factor;lostAccess+=n-accepted;n=accepted;const loadStart=performance.now();if(best.length>1)changed+=n;else direct+=n;let minutes=f.hour*60;for(const [p,i,j] of best){p.dailyBoardings+=n;p.stopCounts??={};(p.stopCounts[i]??=[0,0])[0]+=n;(p.stopCounts[j]??=[0,0])[1]+=n;const d=p.diag;d[best.length>1?'transfer':'direct']+=n;d.purposes[f.kind]=(d.purposes[f.kind]||0)+n;const dk=[a,b,f.kind].join('|');let v=d.od.get(dk);if(!v){v={a:f.a,b:f.b,kind:f.kind,i,j,n:0};d.od.set(dk,v)}v.n+=n;if(f.kind==='work'){for(const k of new Set([a,b]))d.jobs.set(k,(d.jobs.get(k)||0)+n)}minutes+=p.l.interval/2;const hour=Math.floor(minutes/60)%24,load=p.loads[hour*2+(p.l.circular?0:i>j?1:0)];if(p.l.circular&&i>j){load[i]+=n;load[p.l.path.length-1]-=n;load[0]+=n;load[j]-=n}else{load[Math.min(i,j)]+=n;load[Math.max(i,j)]-=n;}minutes+=travel(p,i,j)+3}profile.loadMs+=performance.now()-loadStart}

Object.assign(profile,byCell.stats?.()||{});const output=plans.map(p=>({dailyBoardings:p.dailyBoardings,stopCounts:p.stopCounts,diag:p.diag,loads:p.loads}));self.postMessage({done:true,plans:output,direct,changed,unserved,unservedAccess,lostAccess,missedFlows,profile},output.flatMap(p=>p.loads.map(a=>a.buffer)))}catch(e){self.postMessage({error:e.message})}};
