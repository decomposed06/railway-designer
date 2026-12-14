const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
self.onmessage=async({data:{plans,flows,share}})=>{try{const started=performance.now();const tick=async(label,n,total)=>{const elapsed=(performance.now()-started)/1000;self.postMessage({progress:true,label,n,total,elapsed})};
 const byCell=new Map();for(const p of plans){p.km=[0];for(let i=1;i<p.l.path.length;i++)p.km.push(p.km[i-1]+dist(p.l.path[i-1],p.l.path[i]));for(const [k,i] of p.cells){if(!byCell.has(k))byCell.set(k,[]);byCell.get(k).push({p,i})}}
 const transfers=new Map(),transferBins=new Map();for(const p of plans){let last=-Infinity;for(let i=0;i<p.l.path.length;i++){if(i!==p.l.path.length-1&&p.km[i]-last<.1)continue;last=p.km[i];const k=key(p.l.path[i]);if(!transferBins.has(k))transferBins.set(k,[]);transferBins.get(k).push({p,i})}}
 let binsDone=0;for(const [k,entries] of transferBins){const [x,y]=k.split(',').map(Number);const neighbors=[];for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++)neighbors.push(...(transferBins.get([x+dx,y+dy].join(','))||[]));for(const a of entries)for(const b of neighbors){if(a.p===b.p||dist(a.p.l.path[a.i],b.p.l.path[b.i])>.3)continue;let m=transfers.get(a.p);if(!m)transfers.set(a.p,m=new Map());let v=m.get(b.p);if(!v)m.set(b.p,v=[]);v.push([a.i,b.i])}if(++binsDone%100===0||binsDone===transferBins.size)await tick('Węzły przesiadkowe',binsDone,transferBins.size)}
 const cache=new Map();let unserved=0,changed=0,direct=0;
 // Compute best arrival at every reachable boarding point once per origin.
 const originCache=new Map();
 function choose(a,b){
 const k=a+'|'+b;if(cache.has(k))return cache.get(k);
 const ride=(p,i,j)=>Math.abs(p.km[i]-p.km[j])*2.4,wait=p=>Math.max(1,Number(p.l.interval)||30)/2;
 let layers=originCache.get(a);
 if(!layers){
 layers=[];let states=new Map();
 const put=(map,p,i,v,legs)=>{let m=map.get(p);if(!m)map.set(p,m=new Map());if(!m.has(i)||m.get(i).v>v)m.set(i,{v,legs,i})};
 for(const x of byCell.get(a)||[])put(states,x.p,x.i,wait(x.p),[]);
 for(let depth=0;depth<4&&states.size;depth++){
 const envelopes=new Map(),next=new Map();
 for(const [p,entries] of states){
 const sorted=[...entries.values()].sort((a,b)=>a.i-b.i),left=[],right=[];
 let best=null;for(const e of sorted){if(!best||e.v-p.km[e.i]*2.4<best.v-p.km[best.i]*2.4)best=e;left.push(best)}
 best=null;for(let z=sorted.length-1;z>=0;z--){const e=sorted[z];if(!best||e.v+p.km[e.i]*2.4<best.v+p.km[best.i]*2.4)best=e;right[z]=best}
 const at=j=>{let lo=0,hi=sorted.length;while(lo<hi){const m=(lo+hi)>>1;if(sorted[m].i<j)lo=m+1;else hi=m}const x=lo?left[lo-1]:null;let z=lo;while(z<sorted.length&&sorted[z].i===j)z++;const y=right[z]||null;return !x?y:!y?x:x.v+ride(p,x.i,j)<=y.v+ride(p,y.i,j)?x:y};
 envelopes.set(p,at);
 if(depth===3)continue;
 for(const [q,pairs] of transfers.get(p)||[])for(const [u,w] of pairs){const e=at(u);if(!e)continue;const v=e.v+ride(p,e.i,u)+dist(p.l.path[u],q.l.path[w])*60/4.5+wait(q);put(next,q,w,v,[...e.legs,[p,e.i,u]])}
 }
 layers.push(envelopes);states=next;
 }
 if(originCache.size>=8)originCache.delete(originCache.keys().next().value);originCache.set(a,layers);
 }
 let best=null,cost=Infinity;
 for(const layer of layers)for(const y of byCell.get(b)||[]){const e=layer.get(y.p)?.(y.i);if(!e)continue;const v=e.v+ride(y.p,e.i,y.i);if(v<cost){cost=v;best=[...e.legs,[y.p,e.i,y.i]]}}
 if(cache.size>=100000)cache.clear();cache.set(k,best);return best
 }
 let flowDone=0;const orderedFlows=flows.map(f=>({...f,ak:key(f.a)})).sort((a,b)=>a.ak.localeCompare(b.ak));for(const f of orderedFlows){if(++flowDone%250===0||flowDone===flows.length)await tick('Przypisywanie podróży',flowDone,flows.length);const a=key(f.a),b=key(f.b);if(a===b)continue;const n=f.n*share,best=choose(a,b);if(!best){unserved+=n;continue}if(best.length>1)changed+=n;else direct+=n;let minutes=f.hour*60;for(const [p,i,j] of best){p.dailyBoardings+=n;const d=p.diag;d[best.length>1?'transfer':'direct']+=n;d.purposes[f.kind]=(d.purposes[f.kind]||0)+n;const dk=[a,b,f.kind].join('|');let v=d.od.get(dk);if(!v){v={a:f.a,b:f.b,kind:f.kind,i,j,n:0};d.od.set(dk,v)}v.n+=n;if(f.kind==='work'){for(const k of new Set([a,b]))d.jobs.set(k,(d.jobs.get(k)||0)+n)}minutes+=p.l.interval/2;const hour=Math.floor(minutes/60)%24,load=p.loads[hour*2+(i>j?1:0)];load[Math.min(i,j)]+=n;load[Math.max(i,j)]-=n;minutes+=Math.abs(p.km[i]-p.km[j])*2.4+3}}

self.postMessage({done:true,plans,direct,changed,unserved})}catch(e){self.postMessage({error:e.message})}};