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
test('aggregate capacity prices the trunk with frequent regular service, without hard line count',()=>{
 const trunk=[[0,0],[0,1],[0,2],[0,3]];
 const lines=Array.from({length:5},(_,i)=>route([[i+1,0],...trunk,[i+1,3]],20));
 const observed=new Map(trunk.slice(1).map((p,i)=>{const a=new Float64Array(48);a[14]=162;return [c.edge(trunk[i],p,k),a]}));
 const corridors=c.discover(lines,[observed],{pointKey:k,dist,minKm:1});
 const alts=c.alternatives(lines,corridors,{pointKey:k,dist,maxKm:20});
 const input=[...lines.map(l=>({...l,service:compact.estimateService(l.km,l.hourly,.75)})),...alts];
 const priced=c.price(input,corridors,{pointKey:k,dist,estimate:compact.estimateService,profile:compact.profile,occupancy:.75});
 const t=priced.routes.find(l=>l.corridorRole==='trunk'&&l.km===3);
 assert.equal(t.corridorHeadway,20);assert.ok(t.service.intervals[7]<=20);
 assert.ok(t.service.intervals.every(v=>v<=20));
 const q=priced.constraints[0];assert.equal(q.peak,162);assert.ok(q.capacity.some(([i,v])=>priced.routes[i]===t&&v>=162));assert.equal(q.desired,1);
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
 assert.ok(s.indexOf('networkCorridorModel.seedPrimary')<s.indexOf('const major=top.slice'));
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
