const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('../www/simulation/network-slimming.js');
test('leg groups aggregate by interchangeable lines, even in opposite directions and hours',()=>{
 const input=m.build({costs:[10,5,3],fixed:[0],required:[[0,1],[1,2],[2,1]],maxLegLoss:.02,
  assignment:{plans:[{line:0},{line:1},{line:1},{line:2}],groups:[[0,90,[[0,0,1],[1,0,1]]],[1,5,[[1,0,1],[3,0,1]]],[12,5,[[2,0,1],[3,0,1]]]]}});
 assert.deepEqual(input.legGroups,[[10,[1,2]]]);
 assert.deepEqual(input.required,[[1,2]]);
 assert.equal(input.fixedLegs,90);
 assert.deepEqual(m.verify(input,{ok:true,selected:[0,2],cost:13,totalLegs:100,droppedLegs:0}).selected,[0,2]);
 assert.throws(()=>m.verify(input,{ok:true,selected:[0],cost:10,totalLegs:100,droppedLegs:10}),/ochronę/);
});
test('client rejects excess leg loss and a false solver balance',()=>{
 const input={costs:[1,5],fixed:[0],required:[],legGroups:[[5,[1]]],fixedLegs:95,maxLegLoss:.02};
 assert.throws(()=>m.verify(input,{ok:true,selected:[0],cost:1,totalLegs:100,droppedLegs:5}),/limit/);
 assert.throws(()=>m.verify(input,{ok:true,selected:[0,1],cost:6,totalLegs:100,droppedLegs:1}),/bilans/);
});
test('never split an existing connected component or eliminate it',()=>{
 assert.equal(m.preservesComponents([[0,1,2],[3]],[0,2,3],[[0,1],[2]]),true);
 assert.equal(m.preservesComponents([[0,1,2],[3]],[0,2,3],[[0],[1],[2]]),false);
 assert.equal(m.preservesComponents([[0,1,2],[3]],[0,2],[[0,1]]),false);
});
test('feeder extension keeps the former terminal and all previous stops',()=>{
 const l={km:4,path:[[1,1],[1,2],[1,3]]},k={km:1,path:[[0,0],[1,0],[1,1]]};
 const r=m.prependFeeder(l,k,[0,1,2],[0,2],p=>p.join(','),10);
 assert.deepEqual(r.path,[[0,0],[1,0],[1,1],[1,2],[1,3]]);
 assert.deepEqual(r.stops,[0,2,3,4]);
 assert.equal(r.km,5);
 assert.equal(m.prependFeeder(l,k,[0,2],[0,2],p=>p.join(','),4),null);
 assert.equal(m.prependFeeder(l,{km:1,path:[[1,3],[1,1]]},[0,2],[0,1],p=>p.join(','),10),null);
});

test('default slimming settings and user-defined thresholds are valid',()=>{
 assert.deepEqual(m.parseSettings('2','150'),{lossTolerance:.02,thresholdBoardings:150});
 assert.deepEqual(m.parseSettings('0','1'),{lossTolerance:0,thresholdBoardings:1});
 assert.deepEqual(m.parseSettings('2.25','100'),{lossTolerance:.0225,thresholdBoardings:100});
 for(const v of ['',-1,11,NaN,null])assert.throws(()=>m.parseSettings(v,150),/utrata/);
 for(const v of ['',0,10001,1.5,NaN,null])assert.throws(()=>m.parseSettings(2,v),/Próg/);
});
