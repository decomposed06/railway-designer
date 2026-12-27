const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const graphCode=fs.readFileSync('www/simulation/walking-graph.js','utf8');
const workerCode=fs.readFileSync('www/simulation/assignment-worker.js','utf8');
const demand=fs.readFileSync('www/simulation/demand.js','utf8');
const model=vm.runInNewContext(graphCode+'\nwalkingGraphModel',{Float64Array,Uint32Array,Int32Array,console});
const road=(coords,tags={highway:'residential'},type='LineString')=>({properties:{tags},geometry:{type,coordinates:coords}});
const features=[
 road([[16,50],[16,50.001],[16,50.002]]),
 road([[[16,50.002],[16.001,50.002]],[[16.001,50.002],[16.002,50.002]]],{highway:'footway'},'MultiLineString'),
 road([[16,50.002],[16,50.003]],{highway:'trunk',foot:'yes'}),
 road([[16,50.003],[16,50.004]],{highway:'trunk'}),
 road([[16,50.002],[16,50.001]],{highway:'service',access:'private'}),
 road([[16,50.002],[16.003,50.002]],{highway:'service',access:'private',foot:'permissive'}),
 road([[16,50.002],[16.004,50.002]],{highway:'motorway',foot:'yes'}),
 road([[16,50.002],[16.005,50.002]],{highway:'residential',foot:'no'})
];
async function compareGraphs(transfers){
 const packed=model.packRoadGeometry(features,transfers);
 const opts={transfers,subdivide:!transfers},elev=p=>(p[0]-50)*10000;
 const a=await model.build(features,elev,opts),b=await model.build(packed,elev,opts);
 assert.equal(a.size,b.size);assert.equal(a.edgeCount,b.edgeCount);
 for(let u=0;u<a.size;u++){assert.equal(a.head(u),b.head(u));for(let e=a.head(u);e>=0;e=a.next(e)){assert.equal(a.to(e),b.to(e));assert.equal(a.next(e),b.next(e));assert.equal(a.weight(e),b.weight(e))}}
 assert.equal(!!b.snap([50.003,16],.015),!transfers,'explicit permission on trunk only applies to access model');
 assert(!b.snap([50.004,16],.015));
 assert(!b.snap([50.002,16.004],.015));
 assert(b.snap([50.002,16.003],.015));
 return packed;
}
function makeWorker(send){
 const ctx=vm.createContext({console,performance,Float64Array,Float32Array,Uint32Array,Int32Array,Uint8Array,ArrayBuffer,SharedArrayBuffer:undefined,importScripts:()=>{},self:{postMessage:send}});
 vm.runInContext(graphCode,ctx);vm.runInContext(workerCode,ctx);return ctx.self;
}
const plans=[{l:{path:[[50,16],[50.0004,16],[50.002,16]],directionSource:'very-long',directionVariants:[{path:Array(5000).fill([50,16])}]},stops:[0,2]},
 {l:{path:[[50.002,16],[50.002,16.002]]},stops:[0,1]}];
const access={points:[['home',[50,16]],['school',[50.002,16]]],curve:[[0,100],[1200,0]],walkPairs:[[1],[]],directWalkLimit:15,elevation:{width:3,height:3,west:15.998,north:50.004,dx:.002,dy:.002,nodata:-9999,version:'test',values:new Float32Array([0,5,10,5,10,15,10,15,20])}};
async function actualJob(input){let result;const progress=[];const w=makeWorker(d=>{if(d.error)throw Error(d.error);if(d.done)result=d;else progress.push(d)});await w.onmessage({data:input});assert(result);return {result,progress}}
(async()=>{
 const compactAccess=await compareGraphs(false),compactTransfers=await compareGraphs(true);
 const raw=await actualJob({plans,access,buildAccess:true,walkingFeatures:features});
 const packed=await actualJob({plans,access,buildAccess:true,walkingFeatures:compactAccess});
 for(const k of ['offsets','walkOffsets','walkDest','walkDistance'])assert.deepEqual([...raw.result.access[k]],[...packed.result.access[k]]);
 assert.equal(raw.result.access.records,packed.result.access.records);assert.equal(raw.result.access.walkRecords,1);
 for(let i=0;i<raw.result.access.records;i++){const a=raw.result.access.slabs[0],b=packed.result.access.slabs[0];for(const k of ['stop','distance','factor'])assert.equal(a[k][i],b[k][i])}
 const transfers=await actualJob({plans,buildOnly:true,walkingFeatures:compactTransfers});
 const oldInput=await actualJob({plans,buildOnly:true,walkingFeatures:features});
 assert.deepEqual(transfers.result.geometry.map(a=>[...a]),oldInput.result.geometry.map(a=>[...a]));
 assert([...transfers.result.geometry[0]].some((v,i,a)=>i%4===0&&v===2&&a[i+1]===1&&a[i+2]===0&&a[i+3]===0));
 // The real main-thread wrapper must wait for the probe, transfer exact binary
 // buffers, omit all non-stop route vertices and retry a terminated process.
 let starts=0,transmissions=0,terminations=0,failFirst=true;
 class FakeWorker{
  constructor(url){assert(url.endsWith('v=29'));this.id=++starts;this.w=makeWorker((data,transfer=[])=>{const cloned=structuredClone(data,{transfer});queueMicrotask(()=>{if(!this.dead)this.onmessage?.({data:cloned})})})}
  terminate(){this.dead=true;terminations++}
  postMessage(data,transfer=[]){
   if(data.probe){assert.equal(transfer.length,0);queueMicrotask(()=>this.w.onmessage({data}));return}
   assert.equal(data.walkingFeatures.format,'walk-lines-v1');assert.equal(data.plans[0].l.path[1],undefined);
   assert.deepEqual(Object.keys(data.plans[0].l),['path']);
   assert.equal(transfer.length,data.buildAccess?3:2);transmissions++;
   const payload=structuredClone(data,{transfer});
   assert.equal(data.walkingFeatures.coords.byteLength,0);
   if(this.id===1&&failFirst){queueMicrotask(()=>this.onerror({message:''}));return}
   queueMicrotask(()=>this.w.onmessage({data:payload}));
  }
 }
 const ctx=vm.createContext({walkingGraphModel:model,Worker:FakeWorker,console,setTimeout,clearTimeout,Float64Array,Uint32Array,Error});
 vm.runInContext(demand.slice(demand.indexOf("const assignmentWorkerUrl="),demand.indexOf("async function assignInWorker(")),ctx);
 const seen=[],result=await ctx.roadWorkerJob(plans,features,{access,tick:async label=>seen.push(label)});
 assert.equal(starts,2);assert.equal(transmissions,2);assert.equal(terminations,2);
 assert(seen.some(s=>s.includes('ponawiam')));assert(result.records>0);
 assert.equal(access.elevation.values.byteLength,36,'original NMT must not be detached');
 failFirst=false;
 await ctx.roadWorkerJob(plans,features);
 assert.equal(starts,3);assert.equal(transmissions,3);
 console.log('Walking worker: exact binary geometry, NMT and access parity, transfers, handshake, stop-only payload and retry OK');
})().catch(e=>{console.error(e);process.exitCode=1});
