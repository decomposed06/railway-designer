const assert=require('node:assert/strict');
const {test}=require('node:test');
const m=require('../www/simulation/network-stops.js');
const k=m.stopKey;
const road=(id,coords,tags={})=>({id,geometry:{type:'LineString',coordinates:coords},properties:{categories:['road'],tags:{highway:'residential',...tags}}});
const stop=(id,lon,lat,tags={})=>({id,geometry:{type:'Point',coordinates:[lon,lat]},properties:{categories:['transit'],tags:{highway:'bus_stop',name:id,...tags}}});
const allowed=f=>f.properties?.categories?.includes('road');
const entry=(path,stops,extra={})=>({path,stops,...extra});
const uses=(r,e,i,p)=>r.stops[i].some(j=>k(e[i].path[j])===k(p));

test('real platform projects into the road edge, preserving the existing road and separating parallel carriageways',()=>{
 const a=road('A',[[16,50],[16.02,50]]),b=road('B',[[16,50.0004],[16.02,50.0004]],{oneway:'yes'});
 const c=stop('Klonowa A',16.01,50.00005),d=stop('Klonowa B',16.01,50.00035);
 const tram=stop('tram',16.015,50,{highway:'platform',public_transport:'platform',tram:'yes'});
 const prep=m.prepare([a,b,c,d,tram],{roadAllowed:allowed});
 assert.equal(prep.imported,2);assert.equal(prep.matched,2);assert.equal(prep.catalogue.size,2);
 assert.equal(a.geometry.coordinates.length,2);
 const path=prep.geometry(a).coordinates.map(([x,y])=>[y,x]),opposite=prep.geometry(b).coordinates.map(([x,y])=>[y,x]);
 assert.equal(path.length,3);assert.equal(opposite.length,3);
 assert.deepEqual(m.realIndices(path,prep.catalogue),[1]);
 assert.equal(prep.catalogue.get(k(path[1])).name,'Klonowa A');
 assert.equal(prep.catalogue.get(k(opposite[1])).name,'Klonowa B');
 assert.deepEqual(prep.expand([[50,16],[50,16.02]]),path);
 assert.deepEqual(prep.expand([[50,16.02],[50,16]]),path.slice().reverse());
 assert.equal(prep.nearby([50,16.01],.015).length,1);
});

test('same road platforms and stop_position deduplicate, exact position wins',()=>{
 const a=road('A',[[16,50],[16.01,50],[16.02,50]]);
 const x=stop('position',16.01,50,{public_transport:'stop_position',bus:'yes',name:'Rynek'});
 const y=stop('platform',16.0101,50.00005,{public_transport:'platform',name:'Rynek'});
 const prep=m.prepare([a,x,y],{roadAllowed:allowed});
 assert.equal(prep.catalogue.size,1);assert.equal(prep.catalogue.get(k([50,16.01])).name,'Rynek');
 assert.equal(prep.geometry(a).coordinates.length,3);
});

test('common stops follow a common road edge, not an unrelated intersecting street',()=>{
 const p=[50,16.01],a=[50,16],b=[50,16.02],c=[50.01,16.01],d=[49.99,16.01];
 const e=[entry([a,p,b],[0,1,2]),entry([a,p,b],[0,2]),entry([b,p,a],[0,2]),entry([c,p,d],[0,2])];
 const r=m.unify(e);
 assert.ok(uses(r,e,0,p));assert.ok(uses(r,e,1,p));assert.ok(uses(r,e,2,p));
 assert.equal(uses(r,e,3,p),false);
});

test('synthetic stops near a real stop consolidate across all passing routes, without losing endpoints',()=>{
 const a=[50,16],p=[50,16.008],q=[50,16.009],b=[50,16.02],path=[a,p,q,b];
 const catalog=new Map([[k(q),{name:'Istniejący',p:q,neighbors:new Set([k(p),k(b)])}]]);
 const e=[entry(path,[0,1,3]),entry(path,[0,3]),entry(path.slice().reverse(),[0,3])];
 const r=m.unify(e,catalog,{shift:.15});
 assert.equal(r.after,3);assert.ok(r.stops.every(i=>i.length===3));assert.ok(e.every((_,i)=>uses(r,e,i,q)));
 assert.ok(e.every((_,i)=>!uses(r,e,i,p)));
 const pinned=m.unify(e,catalog,{keep:new Set([k(p)]),shift:.15});
 assert.ok(e.every((_,i)=>uses(pinned,e,i,p)));
});

test('manual stop choices and explicitly excluded locations are respected',()=>{
 const a=[50,16],p=[50,16.01],b=[50,16.02],path=[a,p,b];
 const e=[entry(path,[0,1,2]),entry(path,[0,2],{locked:true}),entry(path,[0,2],{excluded:new Set([k(p)])})];
 const r=m.unify(e);
 assert.deepEqual(r.stops,[[0,1,2],[0,2],[0,2]]);
});

test('unification is idempotent and a disconnected stop does not get added merely because its name matches',()=>{
 const p=[50,16.01],q=[50.0005,16.01],e=[entry([[50,16],p,[50,16.02]],[0,1,2]),entry([[50.0005,16],q,[50.0005,16.02]],[0,2])];
 const r=m.unify(e),second=m.unify(e.map((v,i)=>({...v,stops:r.stops[i]})));
 assert.deepEqual(second.stops,r.stops);assert.equal(uses(r,e,1,q),false);
});

test('automatic recalculation of a loaded network normalizes saved directions without rerouting or a separate button',async()=>{
 const source=require('node:fs').readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
 const code=source.slice(source.indexOf('function savedForwardStopsMatch('),source.indexOf('function currentDirections('));
 const features=[],catalog={catalogue:new Map(),matched:0,imported:0},calls=[];
 const a=[50,16],b=[50,16.01],c=[50,16.02],path=[a,b,c];
 const routes=[{name:'existing',path,stops:[0,2],directionVariants:[{path,stops:[a,c],stopPositions:[a,c]},{path:[c,b,a],stops:[c,a],stopPositions:[c,a]}]}];
 const plan=new Function('cachedNetworkFeatures','directionGraph','busGraph','synchronizeStops','currentDirections','stopLayoutSignature','lineStops','stopKey','netStage','stopCatalogue','generationProtectedStops','sharedProtectedStops','normalizeDirectionalStopLayout','nameNetworkStops',code+'\nreturn planDirectionalGeometry;')(
  async()=>features,{features,route(){throw Error('Nie wolno ponownie trasować istniejącej linii')}},null,()=>{},l=>l.directionVariants,l=>'shared-v1:'+l.stops.join(','),l=>l.stops,m.stopKey,async()=>{},()=>catalog,null,()=>new Set(),(r,c,k)=>{calls.push({r,c,k});return {before:2,after:3,existing:1,added:1,removed:0,stops:[[0,1,2]]}},async()=>{}
 );
 const report={};
 assert.equal(await plan(routes,{shared:true,forceShared:true,sharedReport:report}),0);
 assert.equal(calls.length,1);assert.equal(calls[0].r,routes);assert.equal(report.after,3);
 assert.equal(await plan(routes,{reference:true}),0);assert.equal(calls.length,1);
 routes[0].sharedStopPlan='shared-v1:0,2';
 assert.equal(await plan(routes,{shared:true,forceShared:true}),0);assert.equal(calls.length,2);
 assert.doesNotMatch(source,/unifyStopsButton|Ujednolić przystanki \(istniejące OSM\)/);
 assert.match(source,/async function balanceNetwork\(routes,\{review=true,shared=true,forceShared=false\}/);
 assert.match(source,/await balanceNetwork\(next,\{forceShared:true\}\);if\(!await persistNetwork\(next\)\)/);
});
