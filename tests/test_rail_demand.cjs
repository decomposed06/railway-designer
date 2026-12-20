const assert=require('node:assert/strict');
const m=require('../www/simulation/rail-demand.js'),modal=require('../www/simulation/traveller-share.js');
const point=(name,p,railway='station')=>({properties:{tags:{name,railway}},geometry:{type:'Point',coordinates:[p[1],p[0]]}});
const center=f=>[f.geometry.coordinates[1],f.geometry.coordinates[0]];
const records=[{name:'Wałbrzych Centrum',daily:1000,min:1000,max:1000},{name:'Świebodzice',daily:300,min:200,max:400},{name:'Nieistniejąca stacja',daily:333}];
const stations=m.stations([point('Walbrzych Centrum',[0,0]),point('Wałbrzych Centrum',[0,.02]),point('Świebodzice',[10,0],'halt'),point('Świdnica',[20,0],'halt'),point('zwykły przystanek',[0,0],'platform')],records,m.normalize({'rail:swiebodzice':{externalShare:20,busShare:30},'rail:reczna':{name:'Ręczna',p:[40,0],daily:100,externalShare:50,busShare:40}}),center);
assert.equal(stations.length,4);assert.equal(stations.find(t=>t.id==='rail:walbrzych centrum').daily,1000);assert.equal(stations.find(t=>t.id==='rail:swiebodzice').busShare,undefined);
const homes=[{p:[.3,0],n:300},{p:[1.2,0],n:200},{p:[10.3,0],n:500}];
const flows=[],diagnostics={};
const s=m.assign({stations,homes,distance:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),emit:(a,b,n,kind,hour,poiId,assignment)=>flows.push({a,b,n,kind,hour,poiId,assignment}),diagnostic:(t,d)=>diagnostics[t.id]=d});
assert.equal(s.exchange,1400);assert.equal(s.external,610);assert.equal(s.assigned,560);assert.equal(s.unassigned,50);assert.equal(s.missing,1);
assert.equal(flows.reduce((n,f)=>n+f.n,0),560);assert.ok(flows.every(f=>Number.isInteger(f.n)&&f.n>0&&f.kind==='rail'));
for(const t of stations.filter(t=>t.daily&&t.id!=='rail:reczna')){const f=flows.filter(f=>f.poiId===t.id),inbound=f.filter(f=>f.b===t.p).reduce((n,f)=>n+f.n,0),out=f.filter(f=>f.a===t.p).reduce((n,f)=>n+f.n,0);assert.equal(inbound,out);}
const generic={a:[100,0],b:[101,0],kind:'shop',n:1000};const share=modal.create([...flows,generic],{target:.2,key:p=>p.join(','),diagnostics});
assert.ok(Math.abs(share.summary.actual-20)<1e-8);for(const f of flows)assert.equal(share(f),1);assert.ok(Math.abs(share(generic)-.2)<1e-8);assert.equal(share.summary.railRaw,560);assert.ok(Math.abs(share.summary.totalPotential-760)<1e-8);
assert.equal(m.stations([point('Świebodzice',[0,0])],[records[1],{...records[1],daily:999}],{},center)[0].daily,null);
assert.deepEqual(m.normalize({'rail:x':{daily:-1,busShare:101,range:0}}),{});
assert.deepEqual(m.allocate(7,[1,2,3]).reduce((a,b)=>a+b),7);
console.log('rail stations: normalization, duplicate handling, external-only OD, exact balance, missing catchment and separate railway modal choice OK');

const custom=m.stations([point('Świebodzice',[0,0])],records,{'rail:swiebodzice':{range:40,busShare:70}},center,3);
assert.equal(custom[0].range,3);assert.equal(custom[0].busShare,undefined);
const competing=[{id:'a',p:[0,0],daily:300,externalShare:100,range:5},{id:'b',p:[2,0],daily:600,externalShare:100,range:5}];
const districts=[{p:[.1,0],n:300},{p:[1.9,0],n:300}];
const trips=[];const balanced=m.assign({stations:competing,homes:districts,distance:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),emit:(a,b,n,kind,hour,poiId)=>trips.push({a,b,n,poiId}),diagnostic(){}});
assert.equal(balanced.assigned,900);
for(const t of competing)assert.equal(trips.filter(f=>f.poiId===t.id).reduce((s,f)=>s+f.n,0),t.daily);
const toA=trips.filter(f=>f.b===competing[0].p);
assert(toA.filter(f=>f.a===districts[0].p).reduce((s,f)=>s+f.n,0)>toA.filter(f=>f.a===districts[1].p).reduce((s,f)=>s+f.n,0));
