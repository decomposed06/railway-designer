const assert=require('node:assert/strict');
const m=require('../www/simulation/medical-demand.js');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const point=(id,name,kind,p)=>({id,p,properties:{categories:[kind],tags:{name}}});
const osm=[point('node/1','Mikulicz','hospital',[0,0]),point('way/2','Mikulicz','hospital',[.1,0]),point('node/3','Inny','hospital',[2,0]),point('node/4','Poradnia','clinic',[0,0])];
const targets=m.targets(osm,[],f=>f.p,distance);
assert.equal(targets.length,3);
assert.deepEqual(targets.find(t=>t.id==='way/2').aliases,['node/1']);
assert.deepEqual(m.targets(osm.slice().reverse(),[],f=>f.p,distance),targets);
const homes=[{p:[0,1],n:8000},{p:[2,1],n:2000}];
async function run(config={},ranges={hospital:10,clinic:10}){
 const flows=[],diag={};const summary=await m.assign({homes,targets,config,rates:{hospital:.5,clinic:2},ranges,distance,emit:(a,b,n,kind,h,id,assignment)=>flows.push({a,b,n,kind,h,id,assignment}),diagnostic:(t,d)=>diag[t.id]=d});return {flows,diag,summary};
}
(async()=>{
 const a=await run();assert.equal(a.summary.assigned,250);assert.equal(a.flows.reduce((n,f)=>n+f.n,0),500);
 assert.deepEqual(await run(),a);
 const b=await run({'hospital:node/1':{patients:42,visitors:8},'hospital:node/3':{patients:0,visitors:0}});
 assert.equal(b.diag['way/2'].visitsAssigned,50);
 assert.equal(b.diag['node/3'].visitsAssigned,0);
 assert.equal(b.flows.filter(f=>f.id==='way/2'&&f.assignment==='medical-patient').reduce((n,f)=>n+f.n,0),84);
 assert.equal(b.flows.filter(f=>f.id==='way/2'&&f.assignment==='medical-visitor').reduce((n,f)=>n+f.n,0),16);
 assert.equal(b.flows.filter(f=>f.kind==='clinic').reduce((n,f)=>n+f.n,0),400);
 for(let i=0;i<b.flows.length;i+=2){const [f,g]=b.flows.slice(i,i+2);assert.deepEqual(f.a,g.b);assert.deepEqual(f.b,g.a);assert.equal(f.n,g.n);assert.ok(g.h>f.h);}
 const c=await run({'hospital:way/2':{patients:10}},{hospital:.1,clinic:.1});assert.equal(c.summary.assigned,0);assert.equal(c.summary.unassigned,10);assert.equal(c.summary.noFacilityEstimate,250);
 assert.deepEqual(m.normalize({'hospital:a':{patients:-3,visitors:0},'clinic:b':{patients:2.5},'work:c':{patients:9}}),{'hospital:a':{visitors:0}});
 console.log('medical demand: deduplication, automatic totals, explicit replacement, zero, round trips, coverage and deterministic assignment OK');
})().catch(err=>{console.error(err);process.exitCode=1});
