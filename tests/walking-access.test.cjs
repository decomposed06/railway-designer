const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const dir=path.join(__dirname,'../www/simulation');
const source=fs.readFileSync(path.join(dir,'demand.js'),'utf8');
const worker=fs.readFileSync(path.join(dir,'assignment-worker.js'),'utf8');
const context=vm.createContext({document:{createElement:()=>({style:{}})},canEdit:true});
const run=code=>vm.runInContext(code,context);
run(source.slice(source.indexOf('const defaultWalkingCurve='),source.indexOf('function elevationSampler')));
run('const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)]; const dist=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);');
run(source.slice(source.indexOf('function assignmentAccessCells('),source.indexOf('function routeAccessCells(')));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
test('default curve and linear interpolation',()=>{
 for(const [m,f] of [[0,1],[150,.99],[300,.98],[400,.89],[500,.8],[600,.65],[700,.5],[800,.4],[900,.3],[1050,.15],[1200,0],[1500,0],[2100,0]])near(run('walkingAccessModel().factor('+m/1000+')'),f);
});
test('old default migrates; explicit custom curves stay unchanged',()=>{
 assert.equal(run('restoredWalkingCurve(legacyDefaultWalkingCurve)'),run('defaultWalkingCurve'));
 assert.equal(run('restoredWalkingCurve("0:100, 500:60, 1500:0")'),'0:100, 500:60, 1500:0');
 assert.equal(run('restoredWalkingCurve("invalid")'),run('defaultWalkingCurve'));
});
test('editable and validated; assignment uses curve independently of stop density',()=>{
 assert.equal(run("parseWalkingCurve('0:100,300:75,600:80,2000:0')"),null);
 assert.equal(run("parseWalkingCurve('0:100,300:100,300:0')"),null);
 assert.equal(run("parseWalkingCurve('0:100,300:100')"),null);
 run("walkingCurve.value='0:100, 600:100, 1000:0'");
 near(run('walkingAccessModel().factor(.8)'),.5);
 const result=run("assignmentAccessCells({path:[[0,0]]},walkingAccessModel(),new Map([['0,5',[0,.55/70]],['0,8',[0,.85/70]],['0,13',[0,1.35/70]]]),[0],new Map())");
 assert.equal(result.length,2);near(result[0][3],1);near(result[1][3],.375);
 run('walkingCurve.value=defaultWalkingCurve');
});
const key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
const a=[50,16],b=[50.02,16],c=[50.04,16],d=[50.06,16],e=[50.08,16];
const plan=(name,pts,cells)=>({l:{name,path:pts,oneWay:true,interval:10},stops:[0,1],cells,dailyBoardings:0,diag:{direct:0,transfer:0,purposes:{},od:new Map(),jobs:new Map()},loads:Array.from({length:48},()=>new Float64Array(3))});
async function assign(plans,flows,geometry,access,choicePenalty){
 let result;const self={postMessage:m=>{if(m.done||m.error)result=m}};
 vm.runInNewContext(worker,{self,performance});
 await self.onmessage({data:{plans,flows,geometry,share:1,access,choicePenalty}});
 if(result.error)throw Error(result.error);return result;
}
const trip=(a,b,n=100)=>({a,b,n,hour:8,kind:'work'});
test('direct journey: both ends multiplied; missing access distinct from no connection',async()=>{
 const x=plan('A',[a,b],[[key(a),0,.7,.8],[key(b),1,.5,.95]]);
 const y=plan('B',[d,e],[[key(d),0,.1,1],[key(e),1,.1,1]]);
 const r=await assign([x,y],[trip(a,b),trip(a,c),trip(a,e),trip(d,e)],[[],[]]);
 near(r.direct,176);near(r.lostAccess,24);near(r.unserved,200);near(r.unservedAccess,100);
 near(r.plans[0].dailyBoardings,76);near(r.plans[0].stopCounts[0][0],76);near(r.direct+r.changed+r.unserved+r.lostAccess,400);
});
test('transfer retains actual initial stop factor, applies final factor once',async()=>{
 const x=plan('A',[a,b],[[key(a),0,.7,.8]]);
 const y=plan('B',[b,c],[[key(c),1,.9,.6]]);
 const r=await assign([x,y],[trip(a,c)],[[1,1,0,0],[]]);
 near(r.changed,48);near(r.lostAccess,52);near(r.unserved,0);near(r.plans[0].dailyBoardings,48);near(r.plans[1].dailyBoardings,48);
});

// Footprints and nearest-stop coverage are independent of demand generation.
run(source.slice(source.indexOf('function elevationSampler('),source.indexOf('async function paintBuildingCoverage(')));
run('const key=p=>cell(p).join(",");');
test('building footprint centroid, bounds and multipolygon; ignore roads',()=>{
 const shape={properties:{categories:['building']},geometry:{type:'Polygon',coordinates:[[[16,50],[16.002,50],[16.002,50.002],[16,50.002],[16,50]]]}};
 context.shape=shape;
 const b=run('coverageBuildingGeometry(shape)');near(b.point[0],50.001);near(b.point[1],16.001);
 near(b.west,16);near(b.north,50.002);
 shape.geometry={type:'MultiPolygon',coordinates:[shape.geometry.coordinates,[[[17,51],[17.0001,51],[17,51.0001],[17,51]]]]};
 const multi=run('coverageBuildingGeometry(shape)');near(multi.point[0],50.001);near(multi.east,17.0001);
 shape.properties.categories=['road'];assert.equal(run('coverageBuildingGeometry(shape)'),null);
});
test('nearest stop along walking network and disconnected building',async()=>{
 const road=(coords)=>({properties:{tags:{highway:'footway'}},geometry:{type:'LineString',coordinates:coords}});
 context.features=[road([[0,0],[.01,0],[.02,0]]),road([[.04,0],[.05,0]])];
 run('const graph=buildCoverageGraph(features);');
 // 0.02 longitude is about 1.4 km; two stops at opposite ends.
 const ds=await run('graph.distances([[0,0],[0,.02]],2)');
 context.ds=ds;
 const factor=point=>{context.point=point;return run('coverageFactor(graph.snap(point,.15),ds,walkingAccessModel())')};
 near(factor([0,0]),1);near(factor([0,.01]),.5);near(factor([0,.02]),1);near(factor([0,.04]),0);
 near(factor([.01,.01]),0);
 const empty=await run('graph.distances([],2)');context.ds=empty;near(factor([0,0]),0);
});
test('heatmap endpoints are red, yellow and green',()=>{
 assert.equal(run('coverageColor(0)'),'rgb(220,38,38)');
 assert.equal(run('coverageColor(.5)'),'rgb(234,179,8)');
 assert.equal(run('coverageColor(1)'),'rgb(22,163,74)');
});


test('lazy spatial access is equivalent to materialized candidates, including transfers',async()=>{
 const x=[50,16],mid=[50.02,16],z=[50.04,16],origin=[50,16+.7/70],dest=[50.04,16+.5/70],far=[50.1,16];
 const coords=new Map([origin,dest,far].map(p=>[key(p),p]));
 const walking=run('walkingAccessModel()');
 const make=()=>[plan('A',[x,mid],[]),plan('B',[mid,z],[])];
 const full=make();
 for(const p of full){context.inputPlan=p;context.inputPoints=coords;p.cells=run('assignmentAccessCells(inputPlan.l,walkingAccessModel(),inputPoints,inputPlan.stops,new Map())')}
 const trips=[trip(origin,dest),trip(origin,far)];
 const edges=[[1,1,0,0],[]];
 const old=await assign(full,trips,edges);
 const result=await assign(make().map(({l,stops})=>({l,stops})),trips,edges,{points:[...coords],curve:walking.points});
 near(result.changed,40);near(result.unservedAccess,100);
 for(const k of ['direct','changed','unserved','lostAccess','unservedAccess'])near(result[k],old[k]);
 near(result.plans[0].dailyBoardings,old.plans[0].dailyBoardings);
 assert.ok(!('l' in result.plans[0]));assert.ok(!('cells' in result.plans[0]));
 assert.ok(result.profile.accessPeakRecords<100001);
});
test('spatial index does not keep unbounded cached candidates',()=>{
 const scope=vm.createContext({});vm.runInContext(worker.slice(0,worker.indexOf('self.onmessage')),scope);
 scope.p=plan('A',[[50,16],[50.02,16]],[]);
 scope.access={curve:[[0,100],[2000,0]],points:Array.from({length:3000},(_,i)=>['test'+i,[50,16]])};
 const index=vm.runInContext('spatialAccessIndex([p],access)',scope);
 for(let i=0;i<3000;i++)assert.equal(index.get('test'+i).length,1);
 const first=index.stats();index.get('test0');assert.equal(index.stats().accessQueries,first.accessQueries+1);
 assert.ok(index.stats().accessPeakRecords<=2048);
});
test('single precomputation packs all stop candidates and reuses them in assignment',async()=>{
 const x=[50,16],mid=[50.02,16],z=[50.04,16],origin=[50,16+.7/70],dest=[50.04,16+.5/70],far=[50.1,16];
 const coords=new Map([origin,dest,far].map(p=>[key(p),p]));
 const access={points:[...coords],curve:run('walkingAccessModel().points')};
 const make=()=>[plan('A',[x,mid],[]),plan('B',[mid,z],[])].map(({l,stops})=>({l,stops}));
 let response;const self={postMessage:m=>{if(m.done||m.error)response=m}};vm.runInNewContext(worker,{self,performance});
 await self.onmessage({data:{plans:make(),access,buildAccess:true}});
 assert.ok(response.done);const packed=response.access;assert.ok(packed.slabs.length);assert.equal(packed.offsets.length,4);assert.equal(packed.offsets[3],packed.records);
 const trips=[trip(origin,dest),trip(origin,far)],edges=[[1,1,0,0],[]];
 const lazy=await assign(make(),trips,edges,access),precomputed=await assign(make(),trips,edges,packed);
 for(const k of ['direct','changed','unserved','lostAccess','unservedAccess'])near(precomputed[k],lazy[k]);
 near(precomputed.plans[0].dailyBoardings,40);near(precomputed.plans[1].dailyBoardings,40);
});
test('packed index respects memory cap and can fall back without dropping journeys',async()=>{
 const x=[50,16],mid=[50.02,16];
 const access={points:[[key(x),x]],curve:[[0,100],[2000,0]],maxBytes:1};
 let response;const self={postMessage:m=>{if(m.done||m.error)response=m}};vm.runInNewContext(worker,{self,performance,SharedArrayBuffer:undefined});
 await self.onmessage({data:{plans:[{l:{path:[x,mid]},stops:[0,1]}],access,buildAccess:true}});
 assert.ok(response.done);assert.equal(response.access,null);
});

test('choice penalises poor access at either end before reducing demand',async()=>{
 for(const end of ['origin','destination']){
  const make=()=>{const local=plan('Local',[a,b],[[key(a),0,0,1],[key(b),1,0,1]]);local.l.interval=60;
   const remote=plan('Remote',[a,b],[[key(a),0,end==='origin'?1.5:0,end==='origin'?.15:1],[key(b),1,end==='destination'?1.5:0,end==='destination'?.15:1]]);remote.l.interval=2;return [local,remote]};
  const old=await assign(make(),[trip(a,b)],[[],[]],undefined,0);
  near(old.plans[0].dailyBoardings,0);near(old.plans[1].dailyBoardings,15);near(old.lostAccess,85);
  const updated=await assign(make(),[trip(a,b)],[[],[]],undefined,30);
  near(updated.plans[0].dailyBoardings,100);near(updated.plans[1].dailyBoardings,0);near(updated.lostAccess,0);
 }
});
test('poor access still reduces demand only once when no alternative exists',async()=>{
 const x=plan('A',[a,b],[[key(a),0,.7,.8],[key(b),1,.5,.95]]);
 const r=await assign([x],[trip(a,b)],[[]],undefined,30);
 near(r.direct,76);near(r.lostAccess,24);near(r.unserved,0);
});

// An edited line retains demand:null even after new assignment, because demand
// is the proposal's OD estimate, not the actual assignment's validity marker.
run(source.slice(source.indexOf('function stopEntryPosition('),source.indexOf('function stopEntryName(')));
run(source.slice(source.indexOf('function currentDirections('),source.indexOf('function stopRelation(')));
run("const stopKey=p=>p.map(x=>x.toFixed(5)).join(',');");
test('recalculated edited lines expose both directional stop counts including zero',()=>{
 const p=[[50,16],[50.01,16]],r=[...p].reverse();
 context.stopTestLine={path:p,demand:null,dailyBoardings:7,directionSource:JSON.stringify(p),
  directionVariants:[{path:p,stopPositions:p},{path:r,stopPositions:r}],
  directionResults:[{stopCounts:{0:[7,0]}},{stopCounts:{1:[0,7]}}]};
 const counts=(code)=>JSON.stringify(run(code));
 assert.equal(counts('stopEntryCounts({line:stopTestLine,direction:0,i:0})'),'[7,0]');
 assert.equal(counts('stopEntryCounts({line:stopTestLine,direction:0,i:1})'),'[0,0]');
 assert.equal(counts('stopEntryCounts({line:stopTestLine,direction:1,stopIndex:1})'),'[0,7]');
 assert.equal(counts('stopEntryCounts({line:stopTestLine,direction:1,stopIndex:0})'),'[0,0]');
 run('stopTestLine.dailyBoardings=0;stopTestLine.directionResults=[{stopCounts:{}},{stopCounts:{}}]');
 assert.equal(counts('stopEntryCounts({line:stopTestLine,direction:1,stopIndex:0})'),'[0,0]');
 run('delete stopTestLine.dailyBoardings');
 assert.equal(run('stopEntryCounts({line:stopTestLine,direction:0,i:0})'),null);
});
test('recalculated line with legacy undirected counts and grouped stop popup',()=>{
 context.stopTestLine={path:[[50,16],[50.01,16]],demand:null,dailyBoardings:3,stopCounts:{0:[3,0],1:[0,3]}};
 assert.equal(JSON.stringify(run('stopEntryCounts({line:stopTestLine,i:0})')),'[3,0]');
 const result=run("(()=>{const el={append(x){this.result=x.textContent}};appendStopCounts(el,{entries:[{line:stopTestLine,i:0},{line:stopTestLine,i:1}]});return el.result})()");
 assert.equal(result,'Wsiada: 3 / dobę · wysiada: 3 / dobę');
 run('delete stopTestLine.stopCounts;delete stopTestLine.dailyBoardings');
 assert.equal(run('stopEntryCounts({line:stopTestLine,i:0})'),null);
});

test('packed walking network uses the real detour and rejects disconnected points',async()=>{
 const curve=[[0,100],[300,100],[500,95],[700,80],[900,60],[1200,35],[1500,15],[2000,0]];
 const origin=[0,0],stop=[0,.005],isolated=[.002,.005];
 const route={l:{name:'A',path:[stop,[0,.02]],interval:30},stops:[0,1]};
 const road=coords=>({properties:{tags:{highway:'footway'}},geometry:{type:'LineString',coordinates:coords}});
 // 350 m straight-line distance, but a winding foot route over 1 km.
 const features=[road([[0,0],[0,.004],[.005,.004],[.005,0]]),road([[.005,.002],[.006,.002]])];
 let result;const self={postMessage:m=>{if(m.done||m.error)result=m}};
 vm.runInNewContext(worker,{self,performance});
 const access={curve,points:[origin,isolated,stop].map(p=>[key(p),p])};
 await self.onmessage({data:{plans:[route],access,buildAccess:true,walkingFeatures:features}});
 assert.ok(!result.error,result.error);
 const packed=result.access;
 assert.equal(packed.offsets[1]-packed.offsets[0],1);
 near(packed.slabs[0].distance[0],1.238);
 assert.equal(packed.offsets[2]-packed.offsets[1],0);
 assert.equal(packed.offsets[3]-packed.offsets[2],1);
});
test('NMT elevation adds walking effort and missing heights do not invent elevation',()=>{
 context.grid={west:-.0005,north:.0015,dx:.001,dy:.001,width:3,height:2,nodata:-9999,values:[100,110,120,100,110,120]};
 near(run('elevationSampler(grid)([.001,.0005])'),105);
 near(run('effectiveWalkDistance(.5,100,150)'),.8);
 near(run('effectiveWalkDistance(.5,100,null)'),.5);
});

// Common-line assignment: one demand is distributed, never duplicated.
const directPlan=(name,interval,pts=[a,b],originFactor=1,destinationFactor=1)=>{
 const x=plan(name,pts,[[key(a),0,0,originFactor],[key(b),pts.length-1,0,destinationFactor]]);
 x.l.interval=interval;x.stops=[0,pts.length-1];return x;
};
test('two equivalent lines split a common OD equally, independent of order',async()=>{
 for(const names of [['17','43'],['43','17']]){
  const r=await assign(names.map(n=>directPlan(n,30)),[trip(a,b),trip(a,b,20)],[[],[]]);
  near(r.direct,120);near(r.plans[0].dailyBoardings,60);near(r.plans[1].dailyBoardings,60);
  for(const p of r.plans){near(p.stopCounts[0][0],60);near(p.stopCounts[1][1],60);near(p.loads[16][0],60);near(p.loads[16][1],-60)}
  near(r.lostAccess,0);assert.equal(r.profile.splitDirectOD,1);near(r.profile.splitPassengers,120);
 }
});
test('shared stops use proportional frequency even for a sparse parallel service',async()=>{
 const r=await assign([directPlan('Fast',15),directPlan('Regular',30),directPlan('Rare',120)], [trip(a,b,130)],[[],[],[]]);
 near(r.direct,130);near(r.plans[0].dailyBoardings,80);near(r.plans[1].dailyBoardings,40);near(r.plans[2].dailyBoardings,10);
});
test('a substantial detour is not rewarded just for sharing terminal stops',async()=>{
 const slow=directPlan('Slow',30,[a,[50.05,16.05],b]);
 const r=await assign([directPlan('Direct',30),slow],[trip(a,b)],[[],[]]);
 near(r.plans[0].dailyBoardings,100);near(r.plans[1].dailyBoardings,0);
});
test('similar but different stop pairs compete; walking loss remains conserved',async()=>{
 const other=directPlan('Other',15,[[50,16.001],[50.02,16.001]],.95,.95);
 other.cells=[[key(a),0,.1,.95],[key(b),1,.1,.95]];
 const result=await assign([directPlan('Local',15),other],[trip(a,b)],[[],[]],undefined,30);
 assert.ok(result.plans[0].dailyBoardings>result.plans[1].dailyBoardings);
 assert.ok(result.plans[1].dailyBoardings>0);
 near(result.plans[0].dailyBoardings+result.plans[1].dailyBoardings,result.direct);
 near(result.direct+result.lostAccess,100);
});
test('direction variants of one service are not counted as extra departures',async()=>{
 const r=await assign([directPlan('A',30),directPlan('A',30),directPlan('B',30)], [trip(a,b)],[[],[],[]]);
 near(r.plans[0].dailyBoardings+r.plans[1].dailyBoardings,50);near(r.plans[2].dailyBoardings,50);
});
test('common legs of a transfer itinerary split without inventing extra journeys or reverse travel',async()=>{
 const x=plan('A',[a,b],[[key(a),0,0,1]]),y=plan('B',[a,b],[[key(a),0,0,1]]),
 z=plan('C',[b,c],[[key(c),1,0,1]]),w=plan('D',[b,c],[[key(c),1,0,1]]),
 reverse=plan('Reverse',[b,a],[]);
 x.l.interval=15;y.l.interval=30;z.l.interval=30;w.l.interval=30;
 const r=await assign([x,y,z,w,reverse],[trip(a,c,120)],[[1,2,0,0,1,3,0,0],[1,2,0,0,1,3,0,0],[],[],[]]);
 near(r.changed,120);near(r.direct,0);near(r.plans[0].dailyBoardings,80);near(r.plans[1].dailyBoardings,40);
 near(r.plans[2].dailyBoardings,60);near(r.plans[3].dailyBoardings,60);near(r.plans[4].dailyBoardings,0);
 near(r.lostAccess,0);near(r.profile.splitPassengers,120);assert.equal(r.profile.splitTransferOD,1);
});
test('a competitive direct alternative gets passengers even when a transfer is initially faster',async()=>{
 const direct=plan('Direct',[a,c],[[key(a),0,0,1],[key(c),1,0,1]]);direct.l.interval=30;
 const feeder=plan('Feeder',[a,b],[[key(a),0,0,1]]),main=plan('Main',[b,c],[[key(c),1,0,1]]);
 feeder.l.interval=10;main.l.interval=10;
 const r=await assign([direct,feeder,main],[trip(a,c,100)],[[],[1,2,0,0],[]]);
 assert.ok(r.direct>0&&r.changed>r.direct);
 near(r.direct+r.changed+r.lostAccess,100);
 near(r.plans[0].dailyBoardings,r.direct);near(r.plans[1].dailyBoardings,r.changed);near(r.plans[2].dailyBoardings,r.changed);
 assert.equal(r.profile.splitModeOD,1);
});
