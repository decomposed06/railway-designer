// Compact pedestrian graph. The original 50 m subdivision, OSM restrictions,
// NMT edge costs and spatial snapping are retained. Typed slabs avoid allocating
// millions of per-node/per-edge JS objects.
const walkingGraphModel=(()=>{
 const SLAB=32768,SHIFT=15,MASK=SLAB-1;
 const dist=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];
 // Access and transfer calculations historically have slightly different trunk rules.
 function allowed(t,transfers=false){
  return !!t.highway&&!['motorway','motorway_link','construction','proposed','raceway'].includes(t.highway)&&!['no','private'].includes(t.foot)&&!(transfers&&['trunk','trunk_link'].includes(t.highway))&&(['yes','designated','permissive'].includes(t.foot)||(!['no','private'].includes(t.access)&&!['trunk','trunk_link'].includes(t.highway)));
 }
 function* roadLines(features,transfers=false){
  if(features?.format==='walk-lines-v1'){
   if(features.transfers!==transfers)throw Error('Nieprawidłowy typ geometrii pieszej');
   for(let i=1;i<features.offsets.length;i++)yield features.coords.subarray(features.offsets[i-1]*2,features.offsets[i]*2);
   return;
  }
  for(const f of features||[]){const g=f.geometry;if(!g||!allowed(f.properties?.tags||{},transfers))continue;for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[])if(line.length>=2)yield line}
 }
 // No nested GeoJSON arrays or copies of tags are structured-cloned into a worker.
 // Coordinates remain Float64: no simplification, rounding or change in connectivity.
 function packRoadGeometry(features,transfers=false){
  let count=0,vertices=0;
  for(const line of roadLines(features,transfers)){count++;vertices+=line.length}
  if(vertices>0xffffffff)throw Error('Zbyt wiele wierzchołków sieci pieszej');
  const offsets=new Uint32Array(count+1),coords=new Float64Array(vertices*2);let i=0,k=0;
  for(const line of roadLines(features,transfers)){for(const p of line){coords[k++]=p[0];coords[k++]=p[1]}offsets[++i]=k/2}
  return {format:'walk-lines-v1',transfers,offsets,coords};
 }
 async function build(features,elevation=()=>null,{tick=async()=>{},isCurrent=()=>true,transfers=false,subdivide=true}={}){
  const nodes=[],edges=[],vertices=new Map(),bins=new Map();let size=0,edgeCount=0,processed=0;
  function addNode(p,vertex){
   const id=vertex?p.join(','):null;if(vertex&&vertices.has(id))return vertices.get(id);
   const i=size++,j=i&MASK;if(!j){const head=new Int32Array(SLAB);head.fill(-1);nodes.push({lat:new Float64Array(SLAB),lon:new Float64Array(SLAB),z:new Float64Array(SLAB),head})}
   const part=nodes[i>>>SHIFT];part.lat[j]=p[0];part.lon[j]=p[1];const z=elevation(p);part.z[j]=Number.isFinite(z)?z:NaN;
   if(vertex)vertices.set(id,i);const k=cell(p).join(',');if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);return i
  }
  const nodeHead=u=>nodes[u>>>SHIFT].head[u&MASK],edgeTo=e=>edges[e>>>SHIFT].to[e&MASK],edgeNext=e=>edges[e>>>SHIFT].next[e&MASK],edgeWeight=e=>edges[e>>>SHIFT].weight[e&MASK];
  function addEdge(u,v,w){const e=edgeCount++,j=e&MASK;if(!j)edges.push({to:new Int32Array(SLAB),next:new Int32Array(SLAB),weight:new Float64Array(SLAB)});const p=edges[e>>>SHIFT],n=nodes[u>>>SHIFT];p.to[j]=v;p.next[j]=n.head[u&MASK];p.weight[j]=w;n.head[u&MASK]=e}
  function connect(u,v){if(u===v)return;const a=nodes[u>>>SHIFT],b=nodes[v>>>SHIFT],i=u&MASK,j=v&MASK;let w=Math.hypot((a.lat[i]-b.lat[j])*111,(a.lon[i]-b.lon[j])*70);if(Number.isFinite(a.z[i])&&Number.isFinite(b.z[j]))w+=Math.abs(a.z[i]-b.z[j])*.006;addEdge(u,v,w);addEdge(v,u,w)}
  const packed=features?.format==='walk-lines-v1',total=packed?features.offsets.length-1:features.length;
  await tick('Budowanie grafu dojść pieszych',0,total);
  for(const line of roadLines(features,transfers)){
   if(++processed%5000===0){await tick('Budowanie grafu dojść pieszych',processed,total);if(!isCurrent())throw Error('Przerwano budowę grafu dojść')}
   const count=packed?line.length/2:line.length,point=j=>packed?[line[j*2+1],line[j*2]]:[line[j][1],line[j][0]];
   for(let j=1;j<count;j++){
    const a=point(j-1),b=point(j);if(!a.every(Number.isFinite)||!b.every(Number.isFinite))continue;
    const steps=subdivide?Math.max(1,Math.ceil(dist(a,b)/.05)):1;let u=addNode(a,true);
    for(let k=1;k<=steps;k++){const p=k===steps?b:[a[0]+(b[0]-a[0])*k/steps,a[1]+(b[1]-a[1])*k/steps],v=addNode(p,k===steps);connect(u,v);u=v}
   }
  }
  vertices.clear();await tick('Graf dojść pieszych: '+size.toLocaleString('pl-PL')+' węzłów',total,total);if(!isCurrent())throw Error('Przerwano budowę grafu dojść');
  function snapCandidates(p,limit,count=1,slack=0){
   const [x,y]=cell(p),range=Math.ceil(limit*10)+1,best=[];
   for(let i=-range;i<=range;i++)for(let j=-range;j<=range;j++)for(const u of bins.get((x+i)+','+(y+j))||[]){const n=nodes[u>>>SHIFT],k=u&MASK,z=Math.hypot((p[0]-n.lat[k])*111,(p[1]-n.lon[k])*70);if(z>limit||(best.length===count&&z>best.at(-1)[1]))continue;let at=best.findIndex(v=>z<=v[1]);if(at<0)at=best.length;best.splice(at,0,[u,z]);if(best.length>count)best.pop()}
   return best.length?best.filter(v=>v[1]<=best[0][1]+slack+1e-12):best
  }
  const snap=(p,limit)=>snapCandidates(p,limit)[0]||null;
  return {size,edgeCount,head:nodeHead,to:edgeTo,next:edgeNext,weight:edgeWeight,snap,snapCandidates,bytes:nodes.length*SLAB*28+edges.length*SLAB*16}
 }
 // Approximate potential entrances by sampling the outside of each footprint.
 function footprintPoints(geometry,interval=.025,cap=40){
  const polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
  const edges=[];let total=0;for(const poly of polygons){const ring=poly[0]||[];for(let i=0;i<ring.length;i++){const a=[ring[i][1],ring[i][0]],q=ring[(i+1)%ring.length],b=[q[1],q[0]],length=dist(a,b);if(length>0&&Number.isFinite(length)){edges.push({a,b,length,start:total});total+=length}}}
  if(!total)return [];const count=Math.min(cap,Math.max(4,Math.ceil(total/interval))),out=[];let i=0;for(let k=0;k<count;k++){const x=k*total/count;while(i+1<edges.length&&x>=edges[i+1].start)i++;const {a,b,length,start}=edges[i],t=(x-start)/length;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}return out
 }
 function footprintFactor(geometry,graph,distances,walking,initial=0){
  let best=initial;for(const p of footprintPoints(geometry)){for(const [u,d] of graph.snapCandidates(p,.075,3,.015)){best=Math.max(best,walking.factor(distances[u]+d));if(best>=.999)return best}}return best
 }
 return {build,packRoadGeometry,footprintPoints,footprintFactor};
})();
