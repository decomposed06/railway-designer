const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const perf=require('../www/simulation/network-performance.js');
const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)],key=p=>cell(p).join(','),dist=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
function reference(path,points,reach,range,stops=null){
 const result=new Set(),at=p=>{const [x,y]=cell(p);for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){const k=[x+dx,y+dy].join(','),a=points.get(k);if(a&&dist(a,p)<=reach(a))result.add(k)}};
 if(stops){for(const i of stops)at(path[i]);return result}
 for(let i=0;i<path.length;i++){const p=path[i],q=path[Math.min(i+1,path.length-1)],steps=Math.max(1,Math.ceil(dist(p,q)/.1));for(let j=0;j<=steps;j++){const t=j/steps;at([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}}
 return result;
}
test('sparse access and OD matching exactly preserve old results including endpoints, variable radii and order',()=>{
 let seed=3917;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/2**32);
 const points=new Map();for(let i=0;i<2500;i++){const p=[(rnd()-.5)*.07,(rnd()-.5)*.07];points.set(key(p),p)}
 const keys=[...points.keys()],od=Array.from({length:10000},()=>({ak:keys[Math.floor(rnd()*keys.length)],bk:keys[Math.floor(rnd()*keys.length)]}));
 const reach=p=>.1+Math.abs(Math.sin(p[0]*5000+p[1]*300))*.8,range=10;
 const index=perf.planningIndex(od,points,{distance:dist,cell,reach,range,maxEntries:90,maxRecords:5000});
 for(let t=0;t<35;t++){const path=Array.from({length:6},()=>[(rnd()-.5)*.06,(rnd()-.5)*.06]);for(const stops of [null,[0,3,5]]){
  const expected=reference(path,points,reach,range,stops),actual=index.cells(path,stops);assert.deepEqual([...actual],[...expected]);assert.deepEqual(index.matches(actual),od.flatMap((f,i)=>expected.has(f.ak)&&expected.has(f.bk)?[i]:[]));
 }}assert.ok(index.stats().weight<=5000);assert.ok(index.stats().entries<=90);
});
test('route memo is directed, distinguishes manual restrictions, caches failures, and protects array ownership',()=>{
 let computed=0;const m=perf.routeMemo((a,b,manual)=>{computed++;return a===9?null:{path:[[a],[b]],km:manual?2:1}},{maxEntries:4,maxVertices:8});
 assert.equal(m.route(1,2).km,1);m.route(1,2).path.reverse();assert.deepEqual(m.route(1,2).path,[[1],[2]]);assert.equal(computed,1);
 assert.deepEqual(m.route(2,1).path,[[2],[1]]);assert.equal(m.route(1,2,true).km,2);assert.equal(m.route(9,1),null);assert.equal(m.route(9,1),null);assert.equal(computed,4);m.route(3,4);assert.ok(m.stats().weight<=8);assert.ok(m.stats().entries<=4);
});
const demandSource=readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
function graphFactory(source){return new Function('networkPerformance','networkStopModel','stopKey','cell','key','dist',source.slice(source.indexOf('function busRoadFactor('),source.indexOf('const demandPane='))+'\nreturn demandRoadGraph;')(perf,require('../www/simulation/network-stops.js'),p=>p.map(x=>x.toFixed(5)).join(','),cell,key,dist)}
const feature=(a,b,tags)=>({properties:{categories:['road'],tags},geometry:{type:'LineString',coordinates:[a,b].map(p=>p.slice().reverse())}});
test('reused A* search state preserves directions, failures, service-road priority and manual weighted routing',()=>{
 const A=[50,16],B=[50,16.004],C=[50.010,16.002],D=[50.020,16.002];
 const road={highway:'primary'},features=[feature(A,B,{highway:'service',oneway:'yes'}),feature(A,C,road),feature(C,B,road),feature(C,D,{...road,oneway:'yes'})];
 const g=graphFactory(demandSource)(features,true,true);
 assert.deepEqual(g.route(A,B).path,[A,C,B]);assert.deepEqual(g.routeManual(A,B).path,[A,B]);assert.deepEqual(g.route(B,A).path,[B,C,A]);assert.equal(g.route(D,A),null);assert.deepEqual(g.route(A,D).path,[A,C,D]);assert.equal(g.route(D,B),null);assert.deepEqual(g.route(A,B).path,[A,C,B]);assert.equal(g.route(D,A),null);assert.ok(g.routeStats().hits>=2);
});
test('time slicing yields by elapsed budget and coalesces overlapping notifications',async()=>{
 let time=0,count=0,unblock;const pause=perf.createYielder({now:()=>time,budget:30,yieldTask:()=>{count++;return new Promise(r=>unblock=r)}});
 await pause();time=29;await pause();assert.equal(count,0);time=31;const a=pause(),b=pause();await Promise.resolve();assert.equal(count,1);unblock();await Promise.all([a,b]);await pause();assert.equal(count,1);
});
test('profiler accumulates recurring stages and stops before user decision',()=>{
 let t=0;const p=perf.profiler(()=>t);p.stage('Obsługa zakładu: A');t=1500;p.stage('Obsługa zakładu: B');t=2100;p.stage('MILP · wybór linii z 100 kandydatów');t=3900;const done=p.finish();assert.deepEqual(done,{seconds:3.9,stages:[{stage:'Obsługa zakładu',seconds:2.1},{stage:'MILP · wybór sieci roboczej',seconds:1.8}]});t=50000;assert.deepEqual(p.finish(),done);
});

test('existing platform is a routable graph vertex and first endpoint choice',()=>{
 const A=[50,16],B=[50,16.02],P=[50,16.01];
 const features=[feature(A,B,{highway:'primary'}),{id:'bus-stop',properties:{categories:['transit'],tags:{highway:'bus_stop',name:'Rynek'}},geometry:{type:'Point',coordinates:[16.01,50.00003]}}];
 const g=graphFactory(demandSource)(features,true,true);
 assert.deepEqual(g.route(A,B).path,[A,P,B]);
 assert.deepEqual(g.preferredPoints([50,16.008],.3)[0],P);
 assert.equal(g.stopCatalogue.catalogue.size,1);
});
