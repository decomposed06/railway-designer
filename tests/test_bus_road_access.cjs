const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const start=source.indexOf('function busRoadFactor(');
const end=source.indexOf('\n}',source.indexOf('return {assign,route,snapPoint:',start))+2;
assert(start>=0&&end>start,'Extract production road graph');
const ctx=vm.createContext({});
vm.runInContext(`
const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];
const key=p=>cell(p).join(',');
function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
${source.slice(start,end)}
`,ctx);
const factor=ctx.busRoadFactor,graph=ctx.demandRoadGraph;
const service=tags=>({highway:'service',...tags});
assert.equal(factor(service({})),5);
assert.ok(factor(service({service:'driveway'}))>factor(service({})));
assert.ok(factor(service({service:'parking_aisle',access:'customers'}))>factor(service({})));
assert.equal(factor(service({access:'private'})),0);
assert.equal(factor(service({bus:'no',psv:'yes'})),0);
assert.equal(factor(service({motor_vehicle:'no'})),0);
assert.equal(factor(service({access:'private',psv:'designated'})),1.5);
assert.equal(factor(service({access:'delivery'})),0);
assert.equal(factor(service({service:'emergency_access'})),0);
assert.equal(factor(service({surface:'mud'})),0);
assert.equal(factor(service({smoothness:'impassable'})),0);
const pt=(x,y)=>[16+x/70,50+y/111];
const f=(coords,tags)=>({geometry:{type:'LineString',coordinates:coords},properties:{categories:['road'],tags}});
const a=pt(0,0),b=pt(.2,0),c=pt(.4,0),d=pt(.2,.08),gate=pt(.2,.16),market=pt(.4,.16),privateGate=pt(.4,.24),shortcut=pt(.2,-.01);
const roads=[
 f([a,b,c],{highway:'residential'}),
 f([b,d,gate],service({surface:'asphalt'})),
 f([gate,market],service({service:'driveway',access:'customers'})),
 f([market,privateGate],service({access:'private'})),
 f([a,shortcut,c],service({service:'parking_aisle'})),
];
const latlon=p=>[p[1],p[0]];
const g=graph(roads,true,true);
const path=(a,b)=>Array.from(g.route(latlon(a),latlon(b)).path,p=>Array.from(p));
const wanted=(...ps)=>ps.map(latlon);
assert.deepEqual(path(a,gate),wanted(a,b,d,gate),'Access road to factory gate');
assert.deepEqual(path(a,market),wanted(a,b,d,gate,market),'Access to shop');
assert.deepEqual(path(a,c),wanted(a,b,c),'Prefer public road over parking aisle');
assert.deepEqual(Array.from(g.snapPoint(latlon(d))),latlon(d),'Snap to service road near old route');
assert.notDeepEqual(Array.from(g.snapPoint(latlon(privateGate))),latlon(privateGate),'Exclude private access road');
assert.ok(Math.abs(g.route(latlon(a),latlon(gate)).km-.36)<1e-8,'Penalty is not physical distance');
const oneWay=graph([f([a,b,c],{highway:'residential'}),f([b,d,gate],service({oneway:'yes'}))],true,true);
assert.ok(oneWay.route(latlon(a),latlon(gate)));
assert.equal(oneWay.route(latlon(gate),latlon(a)),null,'One-way service road');
console.log('Bus road access and routing tests OK');
