const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
self.onmessage=async({data:{plans,flows,share,geometry,buildOnly,walkingFeatures}})=>{try{const started=performance.now();const tick=async(label,n,total)=>{const elapsed=(performance.now()-started)/1000;self.postMessage({progress:true,label,n,total,elapsed})};
 const byCell=new Map();for(const p of plans){p.km=[0];for(let i=1;i<p.l.path.length;i++)p.km.push(p.km[i-1]+dist(p.l.path[i-1],p.l.path[i]));for(const [k,i] of p.cells){if(!byCell.has(k))byCell.set(k,[]);byCell.get(k).push({p,i})}}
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
 const ids=new Map(plans.map((p,i)=>[p,i])),wait=plans.map(p=>Math.max(1,Number(p.l.interval)||30)/2);
 const profile={origins:0,od:0,hits:0,scanMs:0,edgeMs:0,lookupMs:0,loadMs:0,edges:0,vertices:0};let unserved=0,changed=0,direct=0,lastOrigin=null,layers=[],cache=new Map();
 function choose(a,b){
 if(a!==lastOrigin){profile.origins++;lastOrigin=a;cache.clear();layers=[];let states=new Map();
 const put=(map,p,i,v,legs)=>{let m=map.get(p);if(!m)map.set(p,m=new Map());if(!m.has(i)||m.get(i).v>v)m.set(i,{v,i,legs})};
 for(const x of byCell.get(a)||[]){const p=ids.get(x.p);put(states,p,x.i,wait[p],[])}
 for(let depth=0;depth<4&&states.size;depth++){
 const arrivals=new Map(),next=new Map();
 for(const [p,entries] of states){const scanStart=performance.now();const line=plans[p],km=line.km,n=km.length,at=new Array(n);profile.vertices+=line.stops.length;let best=null;
 for(const j of line.stops){if(best)at[j]=best;const e=entries.get(j);if(e&&(!best||e.v-km[j]*2.4<best.v-km[best.i]*2.4))best=e}
 best=null;for(let k=line.stops.length-1;k>=0;k--){const j=line.stops[k],x=at[j];if(best&&(!x||best.v+(km[best.i]-km[j])*2.4<x.v+(km[j]-km[x.i])*2.4))at[j]=best;const e=entries.get(j);if(e&&(!best||e.v+km[j]*2.4<best.v+km[best.i]*2.4))best=e}
 profile.scanMs+=performance.now()-scanStart;arrivals.set(p,at);if(depth===3)continue;
 const edgeStart=performance.now();const edges=geometry[p];profile.edges+=edges.length/4;for(let z=0;z<edges.length;z+=4){const i=edges[z],q=edges[z+1],j=edges[z+2],e=at[i];if(!e)continue;const v=e.v+Math.abs(km[i]-km[e.i])*2.4+edges[z+3]+wait[q];put(next,q,j,v,[...e.legs,[line,e.i,i]])}
 profile.edgeMs+=performance.now()-edgeStart;}layers.push(arrivals);states=next;
 }}
 if(cache.has(b)){profile.hits++;return cache.get(b)}profile.od++;const lookupStart=performance.now();let best=null,cost=Infinity;
 for(const layer of layers)for(const y of byCell.get(b)||[]){const e=layer.get(ids.get(y.p))?.[y.i];if(!e)continue;const v=e.v+Math.abs(y.p.km[e.i]-y.p.km[y.i])*2.4;if(v<cost){cost=v;best=[...e.legs,[y.p,e.i,y.i]]}}
 profile.lookupMs+=performance.now()-lookupStart;cache.set(b,best);return best
 }
 let flowDone=0;const orderedFlows=flows.map(f=>({...f,ak:key(f.a)})).sort((a,b)=>a.ak.localeCompare(b.ak));for(const f of orderedFlows){if(++flowDone%250===0||flowDone===flows.length)await tick('Przypisywanie podróży',flowDone,flows.length);const a=f.ak,b=key(f.b);if(a===b)continue;const n=f.n*share,best=choose(a,b);if(!best){unserved+=n;continue}const loadStart=performance.now();if(best.length>1)changed+=n;else direct+=n;let minutes=f.hour*60;for(const [p,i,j] of best){p.dailyBoardings+=n;p.stopCounts??={};(p.stopCounts[i]??=[0,0])[0]+=n;(p.stopCounts[j]??=[0,0])[1]+=n;const d=p.diag;d[best.length>1?'transfer':'direct']+=n;d.purposes[f.kind]=(d.purposes[f.kind]||0)+n;const dk=[a,b,f.kind].join('|');let v=d.od.get(dk);if(!v){v={a:f.a,b:f.b,kind:f.kind,i,j,n:0};d.od.set(dk,v)}v.n+=n;if(f.kind==='work'){for(const k of new Set([a,b]))d.jobs.set(k,(d.jobs.get(k)||0)+n)}minutes+=p.l.interval/2;const hour=Math.floor(minutes/60)%24,load=p.loads[hour*2+(i>j?1:0)];load[Math.min(i,j)]+=n;load[Math.max(i,j)]-=n;minutes+=Math.abs(p.km[i]-p.km[j])*2.4+3}profile.loadMs+=performance.now()-loadStart}

self.postMessage({done:true,plans,direct,changed,unserved,profile})}catch(e){self.postMessage({error:e.message})}};