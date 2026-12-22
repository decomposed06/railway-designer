const test=require('node:test');
const assert=require('node:assert/strict');
const model=require('../www/simulation/network-tails.js');
const p=x=>[0,x/70.3];
function variant(path,stops=path){return {path,stopPositions:stops,stops}}
function result(path,segments){
 const loads=Array.from({length:48},()=>Array(path.length).fill(0));
 for(const [h,levels] of segments){const r=loads[h*2];let last=0;levels.forEach((v,i)=>{r[i]=v-last;last=v});r[path.length-1]=-last;}
 return {loads};
}
const f=variant([p(0),p(2),p(4),p(6),p(8),p(10)]);
const r=variant([p(10),p(8),p(6),p(5),p(4),p(2),p(0)],[p(10),p(8),p(6),p(4),p(2),p(0)]);
const mk=(a=[100,85,8,7,5],b=[4,6,8,8,85,100])=>({name:'154',directionResults:[result(f.path,[[7,a],[15,a]]),result(r.path,[[8,b],[16,b]])]});
test('directional loads are cumulative segment maxima and daily totals',()=>{
 const d=model.directionalProfile(f,mk().directionResults[0]);
 assert.deepEqual([...d.peak],[100,85,8,7,5]);
 assert.deepEqual([...d.daily],[200,170,16,14,10]);
});
test('detects weak tail on end with separately routed return path',()=>{
 const c=model.inspect(mk(),[f,r])[0];
 assert.equal(c.side,'end');assert.equal(c.fi,2);assert.equal(c.ri,3);assert.equal(c.j,4);
 assert.deepEqual(c.tailPeak,[8,8]);assert.equal(c.corePeak,100);
});
test('detects weak tail at start; busy return prevents split',()=>{
 assert.equal(model.inspect(mk([5,6,7,90,100],[100,90,7,7,6,5]),[f,r])[0].side,'start');
 assert.equal(model.inspect(mk(undefined,[50,50,50,50,85,100]),[f,r]).length,0);
});
test('one-way, circular, missing and corrupt load data are not interpreted',()=>{
 assert.equal(model.inspect({...mk(),oneWay:true},[f,r]).length,0);
 assert.equal(model.inspect({...mk(),circular:true},[f,r]).length,0);
 const l=mk();l.directionResults[0].loads[1][0]=5;assert.equal(model.inspect(l,[f,r]).length,0);
 const m=mk();m.directionResults[0].loads[14][5]=0;assert.equal(model.inspect(m,[f,r]).length,0);
});
test('split preserves directional stop sequences and refuses unavailable connectors',async()=>{
 const l=mk(),c=model.inspect(l,[f,r])[0],terminal={p:p(4.1),name:'Pętla',source:'test'};
 const g=await model.splitAt(l,[f,r],c,terminal,{route:async(a,b)=>({path:[a,b],km:.1})});
 assert.ok(g);assert.deepEqual(g.core[0].stopPositions,[p(0),p(2),p(4),p(4.1)]);
 assert.deepEqual(g.tail[0].stopPositions,[p(4.1),p(4),p(6),p(8),p(10)]);
 assert.deepEqual(g.core[1].stopPositions,[p(4.1),p(4),p(2),p(0)]);
 assert.deepEqual(g.tail[1].stopPositions,[p(10),p(8),p(6),p(4),p(4.1)]);
 assert.equal(await model.splitAt(l,[f,r],c,terminal,{route:async()=>null}),null);
 assert.equal(await model.splitAt(l,[f,r],c,terminal,{route:async(a,b)=>({path:[a,b],km:1})}),null);
});
test('requires full bidirectional sequence to reuse another line',()=>{
 assert.equal(model.coveredSequence([['a','b','c'],['c','b','a']],[['a','c'],['c','a']]),true);
 assert.equal(model.coveredSequence([['a','b','c']],[['a','c'],['c','a']]),false);
});
test('protected OD/hour losses are not offset by gains elsewhere',()=>{
 const trip=(kind,h,n)=>({kind,hour:h,a:p(0),b:p(8),n});
 const a=[trip('school',7,5),trip('work',6,3)],b=[trip('school',7,4),trip('work',6,4),trip('other',10,99)];
 assert.deepEqual(model.missingProtected(a,b),{increase:1,relations:1});
});
test('trial must preserve demand and coverage while reducing costs and km',()=>{
 const a={weightedId:'same',valid:true,served:1000,unservedAccess:4,buses:30,km:1000,cost:3000},b={...a,buses:29,km:900,cost:2800};
 assert.equal(model.checkTrial(a,b).ok,true);
 for(const d of [{weightedId:'other'},{valid:false},{served:990},{unservedAccess:5},{buses:31},{km:1000},{cost:3000},{km:NaN},{buses:NaN}])assert.equal(model.checkTrial(a,{...b,...d}).ok,false);
 for(const options of [{missingStops:1},{missingSchool:1},{protectedIncrease:1},{feederInvalid:1}])assert.equal(model.checkTrial(a,b,options).ok,false);
});
