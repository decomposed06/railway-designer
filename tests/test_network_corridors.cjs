const assert=require('node:assert/strict');
const {test}=require('node:test');
const c=require('../www/simulation/network-corridors.js');
const compact=require('../www/simulation/network-compact.js');
const selection=require('../www/simulation/network-selection.js');
const k=p=>p.join(',');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const route=(path,hourly=10)=>({path,km:path.slice(1).reduce((n,p,i)=>n+dist(p,path[i]),0),stops:path.map((_,i)=>i),hourly:Array(24).fill(hourly)});
test('initial planning starts at greatest routed demand rather than previously enumerated origin pairs',()=>{
 const low=route([[5,0],[5,1],[5,2]]),high=route([[0,0],[0,1],[0,2]]);
 const input=[{route:low,n:100},{route:high,n:150},{route:high,n:200}];
 const r=c.seedPrimary(input,{pointKey:k,dist,minKm:1,maxKm:10});
 assert.equal(r.chosen[0].route,high);assert.equal(r.chosen[0].peakDaily,350);
 assert.equal(r.chosen.filter(x=>x.route===high).length,1);
});
test('opposite directions are aggregated separately and independent reference scenarios are not double counted',()=>{
 const path=[[0,0],[0,1],[0,2]],rev=path.slice().reverse();
 const create=(a,b)=>({...route(path),directionVariants:[{path},{path:rev}],directionResults:[{loads:Array.from({length:48},(_,h)=>h===14?[a,0,-a]:[0,0,0])},{loads:Array.from({length:48},(_,h)=>h===14?[b,0,-b]:[0,0,0])}]});
 const lines=[create(50,20),create(60,40),create(70,50)];
 const measured=c.measured(lines,{pointKey:k,dist}),r=c.discover(lines,[measured,measured],{pointKey:k,dist,minKm:1});
 assert.equal(r.length,1);assert.equal(r[0].peak,180);assert.equal(r[0].peakHour,7);
});
test('shared trunk alternatives preserve tails, common stops and actual road geometry',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3]];
 const lines=Array.from({length:5},(_,i)=>route([[i+1,0],...trunk,[i+1,3]],30));
 const corridors=c.discover(lines,[],{pointKey:k,dist,minKm:1});
 assert.equal(corridors[0].members.length,5);
 const before=JSON.stringify(lines),a=c.alternatives(lines,corridors,{pointKey:k,dist,maxKm:20});
 assert.equal(JSON.stringify(lines),before);
 assert.ok(a.some(l=>l.corridorRole==='trunk'&&l.km===3));
 assert.equal(a.filter(l=>l.corridorRole==='feeder').length,10);
 assert.ok(a.filter(l=>l.corridorRole==='feeder').every(l=>l.stops.length===2));
 assert.equal(c.alternatives(lines,corridors,{pointKey:k,dist,canReverse:()=>false}).length,0);
});
test('only a dedicated trunk is priced for combined demand; at most two through routes',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3]];
 const lines=Array.from({length:5},(_,i)=>route([[i+1,0],...trunk,[i+1,3]],20));
 const observed=new Map(trunk.slice(1).map((p,i)=>{const a=new Float64Array(48);a[14]=162;return [c.edge(trunk[i],p,k),a]}));
 const corridors=c.discover(lines,[observed],{pointKey:k,dist,minKm:1});
 const alts=c.alternatives(lines,corridors,{pointKey:k,dist,maxKm:20});
 const input=[...lines.map(l=>({...l,service:compact.estimateService(l.km,l.hourly,.75)})),...alts];
 const priced=c.price(input,corridors,{pointKey:k,dist,estimate:compact.estimateService,profile:compact.profile,occupancy:.75});
 const t=priced.routes.find(l=>l.corridorRole==='trunk'&&l.km===3);
 assert.equal(t.corridorHeadway,undefined);assert.ok(t.service.intervals[7]<=30);
 assert.ok(priced.routes.slice(0,5).every(l=>l.corridorRole!=='trunk'&&l.corridorHeadway===undefined));
 const q=priced.constraints[0];assert.equal(q.peak,162);assert.ok(q.capacity.some(([i,v])=>priced.routes[i]===t&&v>=162));assert.equal(q.desired,1);assert.equal(q.maxThrough,2);
});
test('corridor MILP independently verifies shortage and duplicate penalty, not a hard limit',()=>{
 const a=[{km:4,cells:new Set(['a','b']),stops:new Set(['s']),serviceCost:5},{km:4,cells:new Set(['a','b']),stops:new Set(['s']),serviceCost:5}];
 const m=selection.build(a,[{ak:'a',bk:'b',n:100}],{limit:2,preferredKm:4,compact:true,corridors:[{capacity:[[0,100],[1,100]],through:[0,1],peak:150,desired:1,km:4}]});
 const q=m.input.corridors[0],cost=m.input.costs[0]+m.input.costs[1]+q.duplicateCost;
 const r=selection.verify(m,{ok:true,selected:[0,1],direct:100,transfer:0,cost,score:100-cost});
 assert.equal(r.corridors[0].shortage,0);assert.equal(r.corridors[0].duplicates,1);
 assert.throws(()=>selection.verify(m,{ok:true,selected:[0,1],direct:100,transfer:0,cost:cost-1,score:101-cost}),/bilans/);
});
test('application builds busy corridor seeds before other hub pairs and uses final measured corridor MILP',()=>{
 const s=require('node:fs').readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
 assert.ok(s.indexOf('networkCorridorModel.seedPrimary')<s.indexOf('const major=compact?'));
 assert.match(s,/networkCorridorModel\.discover\(original,\[workingDemand,referenceDemand\]/);
 assert.match(s,/corridors:priced\.constraints/);
 assert.match(s,/generationFallback:true/);
});


test('measured peak takes precedence over redundant distance and line count',()=>{
 const slow=[[0,0],[0,2],[0,4]],fast=[[10,0],[10,1],[10,2]];
 const lines=[...Array.from({length:6},()=>route(slow)),...Array.from({length:3},()=>route(fast))];
 const obs=new Map();
 for(const [path,n] of [[slow,60],[fast,200]])for(let i=1;i<path.length;i++){const a=new Float64Array(48);a[14]=n;obs.set(c.edge(path[i-1],path[i],k),a)}
 const groups=c.discover(lines,[obs],{pointKey:k,dist,minKm:1});
 assert.deepEqual(groups.map(v=>v.peak),[200,60]);
 assert.equal(groups[0].members.length,3);
});

test('dense common core is not hidden by three lines sharing an approach',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3]],approach=[[-3,0],[-2,0],[-1,0]];
 const lines=Array.from({length:12},(_,i)=>route([...(i<3?approach:[[i+1,0]]),...trunk,[i+1,3]]));
 const groups=c.discover(lines,[],{pointKey:k,dist,minKm:1});
 assert.ok(groups.some(g=>g.members.length===12&&g.km>=3));
});
test('post-repair trimming preserves tails and physical stops, removes duplicates',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3]];
 const lines=Array.from({length:5},(_,i)=>({...route([[i+1,0],...trunk]),name:String(i+1)}));
 const corridors=c.discover(lines,[],{pointKey:k,dist,minKm:1});
 const r=c.consolidate(lines,corridors,{pointKey:k,dist});
 assert.equal(r.report.changed,3);assert.equal(r.report.excess.length,0);assert.ok(r.routes.length<=lines.length);
 const old=new Set(lines.flatMap(l=>l.path.map(k))),now=new Set(r.routes.flatMap(l=>l.path.map(k)));
 assert.deepEqual(now,old);
 assert.equal(new Set(r.routes.map(l=>l.name)).size,r.routes.length);
 assert.ok(r.routes.filter(l=>l.corridorRole==='feeder').every(l=>l.path.length===2));
 const both=lines.map((l,i)=>({...route([...l.path,[i+1,3]]),name:l.name}));
 const twoTails=c.consolidate(both,c.discover(both,[],{pointKey:k,dist,minKm:1}),{pointKey:k,dist});
 assert.ok(twoTails.routes.length<=both.length);assert.equal(twoTails.report.changed,0);
 const illegal=c.consolidate(lines,corridors,{pointKey:k,dist,canReverse:()=>false});
 assert.equal(illegal.report.changed,0);assert.ok(illegal.report.excess.length);
});
test('tail profile uses local loads rather than the peak in town',()=>{
 const path=[[0,0],[0,1],[0,2],[0,3]];
 const l={...route(path),directionVariants:[{path}],directionResults:[{loads:Array.from({length:48},(_,h)=>h===14?[190,-185,-3,-2]:[0,0,0,0])}]};
 assert.equal(c.sectionProfile(l,0,3,k)[7],190);
 assert.equal(c.sectionProfile(l,2,3,k)[7],2);
});
test('client rejects undocumented violation of hard corridor ceiling',()=>{
 const a=Array.from({length:3},()=>({km:4,cells:new Set(['a','b']),stops:new Set(['s']),serviceCost:5}));
 const m=selection.build(a,[{ak:'a',bk:'b',n:100}],{limit:3,preferredKm:4,compact:true,corridors:[{capacity:[[0,100],[1,100],[2,100]],through:[0,1,2],peak:300,desired:2,maxThrough:2,km:4}]});
 const q=m.input.corridors[0],cost=m.input.costs.reduce((n,v)=>n+v,0)+q.duplicateCost;
 const r={ok:true,selected:[0,1,2],direct:100,transfer:0,cost,score:100-cost};
 assert.throws(()=>selection.verify(m,r),/limit dwóch/);
 assert.equal(selection.verify(m,{...r,corridorLimitRelaxed:true}).corridors[0].excess,1);
});

test('stop cost is charged once even if two lines use a common stop',()=>{
 const a=[{km:4,cells:new Set(['a','b']),stops:new Set(['s','x']),serviceCost:5},{km:4,cells:new Set(['b','c']),stops:new Set(['s','y']),serviceCost:5}];
 const m=selection.build(a,[{ak:'a',bk:'b',n:100},{ak:'b',bk:'c',n:100}],{limit:2,preferredKm:4,compact:true,stopCost:k=>k==='s'?1:2});
 const stop=m.input.stopCosts.reduce((n,g)=>n+g[0],0);
 assert.equal(m.input.stopCosts.length,3);
 const cost=m.input.costs.reduce((n,v)=>n+v,0)+stop;
 assert.equal(selection.verify(m,{ok:true,selected:[0,1],direct:200,transfer:0,cost,score:200-cost}).stopCost,stop);
});

test('fallback discovers and consolidates corridors without MILP, keeping unique feeder stops',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3],[0,4]];
 const lines=['a','b','c','d'].map(name=>({...route(name==='d'?[...trunk,[0,5]]:trunk),name}));
 const snapshot=JSON.stringify(lines);
 const r=c.consolidateNetwork(lines,[],{pointKey:k,dist});
 assert.equal(r.report.excess.length,0);
 assert.equal(r.routes.filter(l=>l.km>=4).length,2);
 assert.equal(JSON.stringify(lines),snapshot);
 assert.deepEqual(new Set(r.routes.flatMap(l=>l.stops.map(i=>k(l.path[i])))),new Set(lines.flatMap(l=>l.stops.map(i=>k(l.path[i])))));
 const guarded=c.consolidateNetwork(lines,[],{pointKey:k,dist,preserves:()=>false});
 assert.equal(guarded.report.changed,0);assert.ok(guarded.report.excess.length);
});
test('school planning aggregates primary pupils by village and excludes town, return and secondary trips',()=>{
 const village={name:'Village',p:[0,0],kind:'village'},town={name:'Town',p:[0,8],kind:'town'};
 const diagnostics={s:{name:'School',position:[0,4],schoolType:'primary'},h:{position:[0,4],schoolType:'secondary'}};
 const f=(a,b,n,poiId='s',hour=7)=>({a,b,n,kind:'school',poiId,hour});
 const rel=c.schoolRelations([f([0,0],[0,4],3),f([0,.1],[0,4],2),f([0,4],[0,0],3,'s',13),f([0,8],[0,4],10),f([0,0],[0,4],10,'h')],diagnostics,[village,town],{pointKey:k,dist});
 assert.equal(rel.length,1);assert.equal(rel[0].n,5);assert.deepEqual(rel[0].a,[0,0]);
 const lines=[route([[0,0],[0,4]]),{...route([[0,0],[0,4]]),oneWay:true}];
 assert.deepEqual(c.directSchoolGroups(lines,rel,l=>new Set(l.path.map(k)),k),[[0]]);
});
test('working-route fallback still proceeds to corridor consolidation, assignment and reporting',()=>{
 const src=require('node:fs').readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
 assert.match(src,/compactFallback:true/);
 assert.ok(src.indexOf('compactFallback:true')<src.indexOf('networkCorridorModel.consolidateNetwork'));
 assert.ok(src.indexOf('networkCorridorModel.consolidateNetwork')<src.indexOf("Automatyczny zapis roboczy tras przed obliczaniem częstotliwości"));
 assert.match(src,/schoolReturn\(h,t,n,assignment\).*n\*\.6,'school',13.*n\*\.4,'school',14/);
 assert.match(src,/generatorSelection\.schoolTransport\.missingHours/);
});

test('stitching absorbs exact contained duplicate and preserves stops',()=>{
 const trunk={...route([[0,0],[0,1],[0,2],[0,3],[0,4]]),name:'trunk',stops:[0,2,4]},tail={...route([[0,3],[0,2],[0,1]]),name:'duplicate'};
 const r=c.stitchContinuity([trunk,tail],{pointKey:k,dist,maxKm:10});
 assert.equal(r.routes.length,1);assert.deepEqual(r.routes[0].stops,[0,1,2,3,4]);assert.equal(r.report.changes[0].kind,'contained');assert.deepEqual(trunk.stops,[0,2,4]);
});
test('stitching creates continuous line on the original roads, avoids illegal or loop connections',()=>{
 const a={...route([[0,0],[0,1],[0,2]]),name:'a'},b={...route([[0,1],[0,2],[0,3],[0,4]]),name:'b'};
 const r=c.stitchContinuity([a,b],{pointKey:k,dist,maxKm:10});
 assert.equal(r.routes.length,1);assert.deepEqual(r.routes[0].path,[[0,0],[0,1],[0,2],[0,3],[0,4]]);assert.deepEqual(r.routes[0].stops,[0,1,2,3,4]);
 assert.equal(c.stitchContinuity([a,b],{pointKey:k,dist,maxKm:3}).routes.length,2);
 assert.equal(c.stitchContinuity([a,b],{pointKey:k,dist,canReverse:()=>false}).routes.length,2);
 assert.equal(c.stitchContinuity([a,{...b,oneWay:true}],{pointKey:k,dist}).routes.length,2);
 assert.equal(c.stitchContinuity([a,b],{pointKey:k,dist,profile:()=>Array(24).fill(100),maxPeak:150}).routes.length,2);
 const separated={...route([[0,3],[0,4]]),name:'gap'};
 assert.equal(c.stitchContinuity([a,separated],{pointKey:k,dist}).routes.length,2);
});
test('trunks precede school additions; stitching precedes final corridor consolidation',()=>{
 const src=require('node:fs').readFileSync(require.resolve('../www/simulation/demand.js'),'utf8');
 assert.ok(src.indexOf('networkCorridorModel.seedPrimary')<src.indexOf('Uzupełnianie magistral dowozami'));
 assert.ok(src.indexOf('networkCorridorModel.stitchContinuity')<src.indexOf('networkCorridorModel.consolidateNetwork'));
 assert.match(src,/targets.school=targets.school.filter\(t=>!closedSchools.includes\(t\)\)/);
});

test('exact coverage compression avoids pinning unnecessary baseline routes',()=>{
 const compact=require('../www/simulation/network-compact.js');
 const routes=[{cells:new Set(['a','b','c'])},{cells:new Set(['b','d'])},{cells:new Set(['c','d'])}];
 const population=new Map([['a',1],['b',10],['c',20],['d',30]]);
 const c=compact.coverageGroups(routes,population,3,{maxGroups:2,maxRefs:4});
 assert.equal(c.cells,4);assert.equal(c.residents,61);
 assert.equal(c.uniqueGroups,4);assert.equal(c.compressedGroups,2);assert.equal(c.fixed,0);
 assert.deepEqual(c.groups,[[0],[1,2]]);
 // Every possible choice satisfies the original and compressed constraints
 // identically; compression must not hide a gap in population access.
 for(let mask=0;mask<8;mask++){
  const chosen=new Set([0,1,2].filter(i=>mask&(1<<i)));
  assert.equal(c.groups.every(g=>g.some(i=>chosen.has(i))),[...population.keys()].every(k=>routes.some((r,i)=>chosen.has(i)&&r.cells.has(k))));
 }
});
