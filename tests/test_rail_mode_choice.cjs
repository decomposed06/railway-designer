const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let done;
const context={console,performance,setTimeout,Float64Array,Map,Set,WeakMap,self:{postMessage(o){if(o.error)throw Error(o.error);if(o.done)done=o}}};
vm.createContext(context);context.importScripts=(...paths)=>paths.forEach(path=>vm.runInContext(fs.readFileSync('www'+path.split('?')[0],'utf8'),context));vm.runInContext(fs.readFileSync('www/simulation/assignment-worker.js','utf8'),context);
const a=[50.8,16.3],b=[50.803,16.3],c=[50.804,16.3],d=[50.82,16.3];
const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
const line=(pts)=>({geometry:{type:'LineString',coordinates:pts.map(([lat,lon])=>[lon,lat])},properties:{tags:{highway:'footway'}}});
const features=[line([a,b,c])],points=[a,b,c,d].map(p=>[key(p),p]);
const flows=[{a,b,n:100,kind:'rail',poiId:'rail:a',hour:7},{a:b,b:a,n:20,kind:'rail',poiId:'rail:b',hour:8},{a:d,b:a,n:10,kind:'rail',poiId:'rail:b',hour:8}];
const sum=r=>r.direct+r.changed+r.walked+r.unserved+r.lostAccess;
const eq=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
async function run(interval){
 const plans=[{l:{name:'1',path:[a,b,c],interval,oneWay:true},stops:[0,1,2]}];
 await context.self.onmessage({data:{plans,buildAccess:true,walkingFeatures:features,access:{points,curve:[[0,100],[300,100],[1200,0]],directWalkLimit:15,walkPairs:[[1],[0],[],[]]}}});
 const packed=done.access;assert(packed);assert.equal(packed.walkRecords,2);
 await context.self.onmessage({data:{plans,flows,share:1,geometry:[[]],access:packed,collectGroups:true}});return done;
}
(async()=>{
 const slow=await run(30),fast=await run(1);
 eq(sum(slow),130);eq(sum(fast),130);
 eq(slow.railStations['rail:a'].walked,100);eq(slow.railStations['rail:a'].bus,0);
 eq(fast.railStations['rail:a'].bus,100);eq(fast.railStations['rail:a'].walked,0);
 for(const r of [slow,fast]){eq(r.railStations['rail:b'].walked,20);eq(r.railStations['rail:b'].unserved,10);for(const q of Object.values(r.railStations))eq(q.potential,q.walked+q.bus+q.unserved+q.lost);}
 eq([...fast.demandGroups.values()].reduce((s,n)=>s+n,0),100);
 console.log('Rail mode choice: slow bus -> walk, fast bus -> bus, no bus -> walk, no connection -> unserved, station and solver balance OK');
})().catch(err=>{console.error(err);process.exit(1)});
