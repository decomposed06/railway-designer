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
run(source.slice(source.indexOf('const defaultWalkingCurve='),source.indexOf('function buildCoverageGraph')));
run('const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)]; const dist=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);');
run(source.slice(source.indexOf('function assignmentAccessCells('),source.indexOf('function routeAccessCells(')));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
test('default curve and linear interpolation',()=>{
 for(const [m,f] of [[0,1],[300,1],[400,.975],[500,.95],[700,.8],[900,.6],[1200,.35],[1500,.15],[1750,.075],[2000,0],[2100,0]])near(run('walkingAccessModel().factor('+m/1000+')'),f);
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
async function assign(plans,flows,geometry){
 let result;const self={postMessage:m=>{if(m.done||m.error)result=m}};
 vm.runInNewContext(worker,{self,performance});
 await self.onmessage({data:{plans,flows,geometry,share:1}});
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
run(source.slice(source.indexOf('function buildCoverageGraph('),source.indexOf('async function paintBuildingCoverage(')));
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
 near(factor([0,0]),1);near(factor([0,.01]),.8);near(factor([0,.02]),1);near(factor([0,.04]),0);
 near(factor([.01,.01]),0);
 const empty=await run('graph.distances([],2)');context.ds=empty;near(factor([0,0]),0);
});
test('heatmap endpoints are red, yellow and green',()=>{
 assert.equal(run('coverageColor(0)'),'rgb(220,38,38)');
 assert.equal(run('coverageColor(.5)'),'rgb(234,179,8)');
 assert.equal(run('coverageColor(1)'),'rgb(22,163,74)');
});
