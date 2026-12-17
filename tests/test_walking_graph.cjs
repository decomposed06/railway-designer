const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context=vm.createContext({console,performance,setTimeout,Float64Array,Map,Set});
vm.runInContext(fs.readFileSync('www/simulation/walking-graph.js','utf8')+'\nglobalThis.model=walkingGraphModel;',context);
const {model}=context;
const road=(coords,tags={highway:'residential'})=>({geometry:{type:'LineString',coordinates:coords},properties:{tags}});
(async()=>{
 const graph=await model.build([road([[16.3,50.8],[16.3,50.81]]),road([[16.31,50.8],[16.31,50.81]],{highway:'motorway'})]);
 assert(graph.size>20);assert(!graph.snap([50.8,16.31],.075));
 const stop=graph.snap([50.805,16.3],.075);assert(stop);
 const ds=new Float64Array(graph.size);ds.fill(Infinity);ds[stop[0]]=stop[1];const todo=[stop[0]];
 for(let i=0;i<todo.length;i++){const u=todo[i];for(let e=graph.head(u);e>=0;e=graph.next(e)){const v=graph.to(e),d=ds[u]+graph.weight(e);if(d<ds[v]){ds[v]=d;todo.push(v)}}}
 const building={type:'Polygon',coordinates:[[[16.3001,50.804],[16.306,50.804],[16.306,50.806],[16.3001,50.806],[16.3001,50.804]]]};
 assert(!graph.snap([50.805,16.30305],.15),'large building center beyond snap radius');
 const walking={factor:d=>Math.max(0,1-d/1.2)};
 assert(model.footprintFactor(building,graph,ds,walking)>.9,'facade by stop has high coverage');
 const disconnected={type:'Polygon',coordinates:[[[16.31,50.804],[16.311,50.804],[16.311,50.806],[16.31,50.806],[16.31,50.804]]]};
 assert.equal(model.footprintFactor(disconnected,graph,ds,walking),0);
 const incline=await model.build([road([[16.3,50.8],[16.3,50.8001]])],p=>(p[0]-50.8)*100000);
 const edge=incline.head(0);assert(Math.abs(incline.weight(edge)-(.0111+.06))<1e-8);
 // Exercise the real access worker with graph, one stop and one demand cell.
 let result;context.self={postMessage(o){if(o.error)throw Error(o.error);if(o.done)result=o}};
 context.importScripts=()=>{}; // shared graph already loaded
 vm.runInContext(fs.readFileSync('www/simulation/assignment-worker.js','utf8'),context);
 await context.self.onmessage({data:{plans:[{l:{path:[[50.805,16.3]]},stops:[0]}],access:{points:[['home',[50.804,16.3]],['outside',[50.804,16.31]]],curve:[[0,100],[1200,0]]},buildAccess:true,walkingFeatures:[road([[16.3,50.8],[16.3,50.81]])]}});
 assert(result?.access);assert.equal(result.access.records,1);assert.equal(result.access.offsets[1],1);assert.equal(result.access.offsets[2],1);assert(result.access.graphStats.walkGraphNodes>20);
 console.log('walking graph, footprint and worker access tests OK');
})().catch(err=>{console.error(err);process.exit(1)});
