const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const start=source.indexOf('function busRoadFactor(');
const end=source.indexOf('\n}',source.indexOf('return {assign,route,preferredPoints,',start))+2;
assert(start>=0&&end>start,'Extract production road graph');
const ctx=vm.createContext({networkPerformance:require('../www/simulation/network-performance.js'),networkStopModel:require('../www/simulation/network-stops.js')});
vm.runInContext(`
const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];
const key=p=>cell(p).join(',');
const stopKey=p=>p.map(x=>x.toFixed(5)).join(',');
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
// Even when a service road is much shorter than the detour, it may not be
// used in automation if an ordinary and directionally valid route exists.
const x=pt(0,0),y=pt(.1,0),up=pt(0,1),down=pt(.1,1);
const ordinary=f([x,up,down,y],{highway:'residential'});
const serviceShortcut=f([x,y],service({bus:'designated'}));
const strict=graph([ordinary,serviceShortcut],true,true);
const coords=r=>Array.from(r.path,p=>Array.from(p));
assert.deepEqual(coords(strict.route(latlon(x),latlon(y))),wanted(x,up,down,y),'No optional service shortcut even with a long detour');
assert.deepEqual(coords(strict.routeManual(latlon(x),latlon(y))),wanted(x,y),'Manual routing keeps weighted service-road access');
const directedFallback=graph([f([x,up,down,y],{highway:'residential',oneway:'yes'}),serviceShortcut],true,true);
assert.deepEqual(coords(directedFallback.route(latlon(x),latlon(y))),wanted(x,up,down,y));
assert.deepEqual(coords(directedFallback.route(latlon(y),latlon(x))),wanted(y,x),'Service road allowed when ordinary route unavailable in this direction');
const terminal=pt(.1,-.05);
const necessary=graph([ordinary,serviceShortcut,f([y,terminal],service({}))],true,true);
assert.deepEqual(coords(necessary.route(latlon(x),latlon(terminal))),wanted(x,up,down,y,terminal),'Only the necessary final service segment is used');
// Approximate destinations may be served by normal roads within the access
// limit, while exact clicks and isolated destinations retain service access.
assert.deepEqual(Array.from(g.preferredPoints(latlon(d),.1),p=>Array.from(p)),wanted(b,d));
assert.deepEqual(Array.from(g.preferredPoints(latlon(d),.03),p=>Array.from(p)),wanted(d));
assert.deepEqual(Array.from(g.preferredPoints(latlon(d),.1,p=>Math.abs(p[0]-latlon(d)[0])<1e-8),p=>Array.from(p)),wanted(d),'Respect actual walking-access predicate');
console.log('Bus road access, strict automatic priority, manual routing and destination snapping tests OK');
// Return stops must lie on the opposing carriageway, not repeatedly send
// the bus around the entire one-way loop to the forward stop.
const forward=[0,.5,1,1.5,2].map(x=>pt(x,0));
const backward=[2,1.5,1,.5,0].map(x=>pt(x,.05));
const dual=graph([f(forward,{highway:'primary',oneway:'yes'}),f(backward,{highway:'primary',oneway:'yes'}),f([forward.at(-1),backward[0]],{highway:'residential'}),f([backward.at(-1),forward[0]],{highway:'residential'})],true,true);
const seq=forward.slice().reverse().map(latlon),original={path:[],km:0,stopKm:[0],stopPositions:seq,stops:seq};
for(let i=1;i<seq.length;i++){const leg=dual.route(seq[i-1],seq[i]);original.path.push(...(original.path.length?leg.path.slice(1):leg.path));original.km+=leg.km;original.stopKm.push(original.km)}
const recovered=dual.recoverDirectionalStops(seq,original);
assert(recovered.km<original.km*.4,'Avoid repeated laps of a divided road');
assert.equal(recovered.stopPositions.length,seq.length);
assert.deepEqual(Array.from(recovered.stopPositions[1]),latlon(backward[1]));
assert.deepEqual(Array.from(recovered.stopPositions[0]),seq[0]);
assert.deepEqual(Array.from(recovered.stopPositions.at(-1)),seq.at(-1));
console.log('Directional stops: adjacent carriageway recovery OK');
