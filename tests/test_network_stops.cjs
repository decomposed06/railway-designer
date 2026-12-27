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
  async()=>features,{features,route(){throw Error('Nie wolno ponownie trasować istniejącej linii')}},null,()=>{},l=>l.directionVariants,l=>'shared-v3:'+l.stops.join(','),l=>l.stops,m.stopKey,async()=>{},()=>catalog,null,()=>new Set(),(r,c,k)=>{calls.push({r,c,k});return {before:2,after:3,existing:1,added:1,removed:0,stops:[[0,1,2]]}},async()=>{}
 );
 const report={};
 assert.equal(await plan(routes,{shared:true,forceShared:true,sharedReport:report}),0);
 assert.equal(calls.length,1);assert.equal(calls[0].r,routes);assert.equal(report.after,3);
 assert.equal(await plan(routes,{reference:true}),0);assert.equal(calls.length,1);
 routes[0].sharedStopPlan='shared-v3:0,2';
 assert.equal(await plan(routes,{shared:true,forceShared:true}),0);assert.equal(calls.length,2);
 assert.doesNotMatch(source,/unifyStopsButton|Ujednolić przystanki \(istniejące OSM\)/);
 assert.match(source,/async function balanceNetwork\(routes,\{review=true,shared=true,forceShared=false,generationFallback=false\}/);
 assert.match(source,/await balanceNetwork\(next,\{forceShared:true\}\);if\(!await persistNetwork\(next\)\)/);
});


test('OSM-first access policy does not propagate redundant synthetic seeds on a busy corridor',()=>{
 const path=Array.from({length:31},(_,i)=>[50,16+i/700]); // about 100 m spacing
 const catalog=new Map([5,15,25].map(i=>[k(path[i]),{p:path[i],name:'OSM '+i,neighbors:new Set([k(path[i-1]),k(path[i+1])])}]));
 const entries=Array.from({length:13},(_,j)=>entry(path,[0,...Array.from({length:9},(_,i)=>1+(i*3+j)%29).sort((a,b)=>a-b),30]));
 const index=p=>Math.round((p[1]-16)*700);
 // Every relevant cell is reachable from a real stop or terminal.
 const cells=p=>{const i=index(p);return [0,5,15,25,30].filter(j=>Math.abs(i-j)<=3).map(String)};
 const result=m.unify(entries,catalog,{accessCells:cells});
 assert.deepEqual(result.stops[0],[0,5,15,25,30]);
 assert.ok(result.stops.every(a=>a.join(',')==='0,5,15,25,30'));
 assert.equal(result.existing,3);assert.equal(result.uncoveredAccess,0);
});
test('a synthetic stop is retained for a real coverage gap and assigned to all lines sharing the road',()=>{
 const path=Array.from({length:21},(_,i)=>[50,16+i/700]);
 const catalog=new Map([[k(path[4]),{p:path[4],name:'OSM',neighbors:new Set([k(path[3]),k(path[5])])}]]);
 const entries=[entry(path,[0,4,10,11,20]),entry(path,[0,4,12,20]),entry(path.slice().reverse(),[0,8,16,20])];
 const index=p=>Math.round((p[1]-16)*700);
 const cells=p=>{const i=index(p);return [0,4,11,20].filter(j=>Math.abs(i-j)<=2).map(String)};
 const result=m.unify(entries,catalog,{accessCells:cells});
 assert.equal(result.uncoveredAccess,0);assert.equal(result.after,4);
 assert.ok(result.stops.every(a=>a.length===4));
 const synthetic=result.stops[0].find(i=>i>4&&i<20);assert.ok(synthetic>=9&&synthetic<=13);
 assert.ok(entries.every((e,j)=>uses(result,entries,j,path[synthetic])));
});
test('near duplicates on a shared road are consolidated, but mandatory anchors stay even in tight spacing',()=>{
 const path=Array.from({length:21},(_,i)=>[50,16+i/3500]); // 20 m steps
 const catalog=new Map([4,5].map(i=>[k(path[i]),{p:path[i],name:'Rynek',neighbors:new Set([k(path[i-1]),k(path[i+1])])}]));
 const e=[entry(path,[0,4,5,6,9,20]),entry(path,[0,5,8,20])];
 const result=m.unify(e,catalog,{accessCells:()=>['served'],keep:new Set([k(path[9])])});
 assert.equal(result.duplicateOSM,1);assert.equal(result.existing,1);
 assert.ok(e.every((_,i)=>uses(result,e,i,path[9])));
 assert.equal(result.uncoveredAccess,0);
});
test('spacing conflicts are diagnostic, not silently turned into excessive synthetic stops',()=>{
 const path=Array.from({length:11},(_,i)=>[50,16+i/3500]);
 const entries=[entry(path,[0,5,10])],cells=p=>k(p)===k(path[5])?['unique']:['other'];
 const result=m.unify(entries,new Map(),{accessCells:cells});
 assert.equal(result.uncoveredAccess,1);
 assert.deepEqual(result.stops,[[0,10]]);
});

test('50 m is the common proximity threshold for selected OSM stops, not 35 m',()=>{
 const p=x=>[50,16+x/70],path=[p(0),p(.5),p(.54),p(.8),p(1)],e=[entry(path,[0,1,2,4])];
 const catalog=new Map([1,2].map(i=>[k(path[i]),{p:path[i],name:'OSM '+i,neighbors:new Set([k(path[i-1]),k(path[i+1])])}]));
 const r=m.unify(e,catalog,{accessCells:()=>['served']});
 assert.equal(m.MERGE_RADIUS_KM,.05);assert.equal(r.duplicateOSM,1);assert.equal(r.existing,1);
 const separate=[p(0),p(.5),p(.551),p(.8),p(1)],cat2=new Map([1,2].map(i=>[k(separate[i]),{p:separate[i],name:'OSM '+i,neighbors:new Set([k(separate[i-1]),k(separate[i+1])])}]));
 assert.equal(m.unify([entry(separate,[0,1,2,4])],cat2).existing,2);
});
const terminalFixture=(distance=.04)=>{
 const p=x=>[50,16+x/70],near=p(1),far=p(1+distance),origin1=p(0),origin2=p(.1),common=p(.8);
 const A=[entry([origin1,common,near,far],[0,3]),entry([far,near,common,origin1],[0,3])];
 const B=[entry([origin2,common,near],[0,2]),entry([near,common,origin2],[0,2])];
 return {A,B,near,far,groups:[{entries:A},{entries:B}]};
};
test('nearby factory termini consolidate at an existing terminus in both actual directions',()=>{
 const {A,B,near,far,groups}=terminalFixture(),keep=new Set([k(far)]);
 const r=m.mergeNearbyTerminals(groups,new Map(),{keep,accessCells:()=>['Toyota']});
 assert.equal(r.merged,1);assert.equal(r.replacements.size,2);
 assert.deepEqual(r.replacements.get(A[0]).path.at(-1),near);assert.deepEqual(r.replacements.get(A[1]).path[0],near);
 assert.deepEqual(r.replacements.get(A[0]).stops,[0,2]);assert.deepEqual(r.replacements.get(A[1]).stops,[0,2]);
 assert(!r.replacements.has(B[0]));assert(keep.has(k(near)));
 assert.deepEqual(A[0].path.at(-1),far,'input geometry must not be mutated');
});
test('separated termini, manual directions, inaccessible return and protected access never trim incorrectly',()=>{
 const distant=terminalFixture(.051);assert.equal(m.mergeNearbyTerminals(distant.groups).merged,0);
 const manual=terminalFixture();manual.A.forEach(e=>e.locked=true);assert.equal(m.mergeNearbyTerminals(manual.groups).merged,0);
 const noReturn=terminalFixture();noReturn.A[1].path[1]=[50.0004,noReturn.near[1]];assert.equal(m.mergeNearbyTerminals(noReturn.groups).merged,0);
 const protectedFixture=terminalFixture();assert.equal(m.mergeNearbyTerminals(protectedFixture.groups,new Map(),{keep:new Set([k(protectedFixture.far)]),accessCells:p=>k(p)===k(protectedFixture.far)?['Toyota']:[]}).merged,0);
 const circular=terminalFixture();circular.groups[0].circular=true;assert.equal(m.mergeNearbyTerminals(circular.groups).merged,0);
});
test('directional normalization persists consolidated krańce, coordinates, distances and new stops',()=>{
 const {A,B,near}=terminalFixture(),routes=[A,B].map((entries,i)=>{const variants=entries.map(e=>({path:e.path,stops:e.stops.map(j=>e.path[j]),stopPositions:e.stops.map(j=>e.path[j])}));return {name:String(i+1),path:entries[0].path,stops:entries[0].stops,directionVariants:variants,directionSource:JSON.stringify(entries[0].path)}});
 const source=require('fs').readFileSync('www/simulation/demand.js','utf8');
 const code=source.slice(source.indexOf('function stopLayoutSignature('),source.indexOf('// Keep access anchors when normalizing'));
 const normalize=new Function('networkStopModel','stopKey','dist','currentDirections','lineStops','synchronizeStops','planningStopAccessCells','generationProtectedStops',code+'\nreturn normalizeDirectionalStopLayout;')(m,k,m.distance,l=>l.directionVariants,l=>l.stops,()=>{},()=>null,null);
 const r=normalize(routes,{catalogue:new Map(),expand:p=>p});
 assert.equal(r.terminalMerged,1);assert(r.removed>0);assert(r.after<r.before);
 assert.deepEqual(routes[0].path.at(-1),near);assert.deepEqual(routes[0].directionVariants[1].path[0],near);
 assert.equal(routes[0].directionSource,JSON.stringify(routes[0].path));
 assert.equal(routes[0].directionVariants[0].stopKm.at(-1),routes[0].km);
 assert.match(routes[0].sharedStopPlan,/^shared-v3:/);
});
test('map grouping uses the closest stop up to 50 m in the same direction',()=>{
 const source=require('fs').readFileSync('www/simulation/demand.js','utf8'),code=source.slice(source.indexOf('function nearbyStopGroup('),source.indexOf('let refreshStopOffsets'));
 const group=new Function('networkStopModel','dist',code+'\nreturn nearbyStopGroup;')(m,m.distance);
 const p=x=>[50,16+x/70],a={p:p(.049),heading:0},b={p:p(.02),heading:0},opposite={p:p(.001),heading:4};
 assert.equal(group(new Map([['a',a],['b',b],['opposite',opposite]]),p(0),0),b);
 assert.equal(group(new Map([['a',a]]),p(0),0),a);
 assert.equal(group(new Map([['far',{p:p(.051),heading:0}]]),p(0),0),null);
 assert.equal(group(new Map([['opposite',opposite]]),p(0),0),null);
});
