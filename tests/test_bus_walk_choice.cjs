const fs=require('fs'),vm=require('vm'),assert=require('assert');
let done;
const context={console,performance,setTimeout,Float64Array,Map,Set,WeakMap,self:{postMessage(o){if(o.error)throw Error(o.error);if(o.done)done=o}}};
vm.createContext(context);context.importScripts=(...paths)=>paths.forEach(path=>vm.runInContext(fs.readFileSync('www'+path.split('?')[0],'utf8'),context));vm.runInContext(fs.readFileSync('www/simulation/assignment-worker.js','utf8'),context);
const a=[50.8,16.3],b=[50.818,16.3],c=[50.821,16.3],d=[50.821,16.306],e=[50.823,16.306];
const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
const line=(pts)=>({geometry:{type:'LineString',coordinates:pts.map(([lat,lon])=>[lon,lat])},properties:{tags:{highway:'footway'}}});
const features=[line([a,b,c]),line([d,e])],points=[a,b,c,d,e].map(p=>[key(p),p]);
const plans=interval=>[{l:{name:'6',path:[a,b,c,d],interval,oneWay:true},stops:[0,1,2,3]}];
const flows=[{a:b,b:c,n:100,kind:'school',hour:14},{a,b:c,n:70,kind:'work',hour:14},{a:c,b:d,n:50,kind:'work',hour:14},{a:d,b:e,n:20,kind:'other',hour:14}];
const sum=r=>r.direct+r.changed+r.walked+r.unserved+r.lostAccess;
const eq=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
async function run(limit,interval=30,walkingFeatures=features){
 await context.self.onmessage({data:{plans:plans(interval),buildAccess:true,walkingFeatures,access:{points,curve:[[0,100],[300,100],[1200,0]],directWalkLimit:limit,walkPairs:[[],[2], [3], [4],[]]}}});
 const packed=done.access;assert(packed);assert.strictEqual(packed.walkRecords,limit>0&&walkingFeatures?2:0);
 await context.self.onmessage({data:{plans:plans(interval),flows,share:1,geometry:[[]],access:packed,collectGroups:true}});return done;
}
(async()=>{
 const baseline=await run(0);eq(baseline.walked,0);eq(sum(baseline),240);eq(baseline.direct,220);
 const r=await run(15);eq(sum(r),240);assert(r.walked>110&&r.walked<115);assert(r.direct<130&&r.direct>=125-1e-6);
 // Long OD remains on the bus even though it traverses a short last segment.
 const od=[...r.plans[0].diag.od.values()];eq(od.find(x=>x.kind==='work'&&key(x.a)===key(a)).n,70);
 // Nearby but disconnected pedestrian routes are not treated as shortcuts.
 eq(od.find(x=>key(x.a)===key(c)&&key(x.b)===key(d)).n,50);
 // The residual travelling by bus is represented in solver groups; walk trips never enter them.
 eq([...r.demandGroups.values()].reduce((s,n)=>s+n,0),r.plans[0].dailyBoardings);
 eq(r.direct+r.unserved+r.walked+r.lostAccess,240);
 const fast=await run(15,10);assert(fast.walked<r.walked,'shorter wait should retain more bus passengers');eq(sum(fast),240);
 const noGraph=await run(15,30,null);eq(noGraph.walked,0);
 console.log('Walk choice: slow bus',r.walked,'fast bus',fast.walked,'baseline',baseline.walked,'balance OK');
})().catch(err=>{console.error(err);process.exit(1)});
