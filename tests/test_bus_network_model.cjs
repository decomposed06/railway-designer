const assert=require('node:assert/strict');
const {test}=require('node:test');
const model=require('../www/simulation/network-selection.js');
const route=(km,cells,stops)=>({km,cells:new Set(cells),stops:new Set(stops)});
const od=(ak,bk,n)=>({ak,bk,n});
const options={limit:5,preferredKm:10};
test('shared stop enables transfer, no fictitious transfer between disjoint stops',()=>{
 const routes=[route(10,['a'],['x']),route(10,['b'],['x']),route(5,['b'],['y'])];
 const m=model.build(routes,[od('a','b',100)],options);
 assert.deepEqual(m.input.pairs,[[0,1]]);
 assert.deepEqual(m.input.coverage,[[100,[],[0]]]);
 assert.equal(m.modeledDemand,100);
});
test('parallel lines and duplicate OD do not multiply demand',()=>{
 const routes=[route(10,['a','b'],['x']),route(10,['a','b'],['x'])];
 const m=model.build(routes,[od('a','b',70),od('a','b',30),od('a','z',25)],options);
 assert.deepEqual(m.input.coverage,[[100,[0,1],[]]]);
 assert.equal(m.uncoveredDemand,25);
 const checked=model.verify(m,{ok:true,selected:[0,1],direct:100,transfer:0,cost:2,score:98});
 assert.equal(checked.direct,100);
 assert.throws(()=>model.verify(m,{ok:true,selected:[0,1],direct:200,transfer:0,cost:2,score:198}),/bilans/);
 assert.throws(()=>model.verify(m,{ok:true,selected:[0,0]}),/zestawu/);
});
test('transfer requires both selected routes and is not double counted',()=>{
 const routes=[route(10,['a'],['x']),route(10,['b'],['x']),route(10,['a','b'],['y'])];
 const m=model.build(routes,[od('a','b',100)],options);
 assert.equal(model.verify(m,{ok:true,selected:[0,1],direct:0,transfer:100,cost:2,score:73}).transfer,100);
 assert.equal(model.verify(m,{ok:true,selected:[0,1,2],direct:100,transfer:0,cost:3,score:97}).transfer,0);
 assert.throws(()=>model.verify(m,{ok:true,selected:[0],direct:0,transfer:100,cost:1,score:74}),/bilans/);
});

test('zintegrowany wybór nie narzuca liczby linii i chroni dostępność oraz potencjał bazowy',()=>{
 const routes=[{...route(5,['a','b'],['x']),serviceCost:5},
  {...route(5,['b','c'],['x']),serviceCost:5},
  {...route(10,['a','b','c'],['x']),serviceCost:6}];
 const modelled=model.build(routes,[od('a','c',100),od('a','b',40)],{
  limit:routes.length,preferredKm:10,compact:true,required:[[0,2],[1,2]],baselineIds:[0,1],loss:.02});
 assert.equal(modelled.input.maxLines,3);
 assert.equal(modelled.input.minServed,137.2);
 const cost=modelled.input.costs[2];
 assert.equal(model.verify(modelled,{ok:true,selected:[2],direct:140,transfer:0,cost,score:140-cost}).direct,140);
 assert.throws(()=>model.verify(modelled,{ok:true,selected:[0]}),/ochronę/);
});
