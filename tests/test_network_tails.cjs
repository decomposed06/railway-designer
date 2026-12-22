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
test('hourly cost profile separates the heavily loaded trunk from its tail',()=>{
 const l=mk(),c=model.inspect(l,[f,r])[0],hours=model.sectionHourly(l,[f,r],c);
 assert.equal(hours.core[7],100);assert.equal(hours.tail[7],8);
 assert.equal(hours.core[8],100);assert.equal(hours.tail[8],8);
 assert.equal(hours.whole[8],100);assert.equal(hours.whole[0],0);
});
test('generator offers independently priced trunk and minibus BEFORE route choice',async()=>{
 const compact=require('../www/simulation/network-compact.js');
 const dirs=[{...f,km:10},{...r,km:10}];
 const loads=mk();const l={...loads,path:f.path,km:10,stops:[0,1,2,3,4,5],directionVariants:dirs};
 const options={terminals:[{p:p(4),name:'Pętla',source:'test'}],route:async(a,b)=>({path:[a,b],km:.1}),estimate:compact.estimateService};
 const result=await model.planningAlternatives([l],options);
 assert.equal(result.routes.length,2);
 const [core,tail]=result.routes;assert.equal(core.tailOptimization.role,'core');assert.equal(tail.tailOptimization.role,'feeder');
 assert.equal(tail.service.type,'mini');assert.equal(Math.max(...tail.hourlyProfile),8);assert.equal(Math.max(...core.hourlyProfile),100);
 assert.ok(result.audit[0].newCost<result.audit[0].oldCost);
 assert.ok(result.audit[0].newKm<result.audit[0].oldKm);
 assert.equal(l.km,10);assert.equal(l.path.length,6); // baseline remains eligible to protect direct trips
 assert.equal((await model.planningAlternatives([l],{...options,terminals:[]})).routes.length,0);
});
test('generator does not offer a cut that would cost more to operate',async()=>{
 const l={...mk(),path:f.path,km:10,directionVariants:[{...f,km:10},{...r,km:10}]};
 const result=await model.planningAlternatives([l],{terminals:[{p:p(4),name:'Pętla',source:'test'}],route:async(a,b)=>({path:[a,b],km:.1}),estimate:()=>({cost:100,vehicleKm:100})});
 assert.equal(result.routes.length,0);assert.equal(result.audit[0].status,'brak szacowanej oszczędności');
});
test('always-on generation integration; ordinary frequency recalculation keeps route geometry',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const s=fs.readFileSync(path.join(__dirname,'../www/simulation/demand.js'),'utf8');
 const start=s.indexOf('async function chooseCompactNetwork('),end=s.indexOf('async function refineGeneratedDraft(');
 const generator=s.slice(start,end);
 assert.ok(generator.indexOf('networkTailModel.planningAlternatives(')>0);
 assert.ok(generator.indexOf('networkTailModel.planningAlternatives(')<generator.indexOf('networkSelectionModel.build('));
 assert.match(generator,/\.\.\.tailPlanning\.routes/);
 assert.doesNotMatch(s,/optimizeTails/);
 const recalc=s.slice(s.indexOf('recalcFreq.onclick='),s.indexOf('const toleranceLabel='));
 assert.doesNotMatch(recalc,/refineWeakTerminals/);
 assert.match(s.slice(s.indexOf('generate.onclick=')),/await refineWeakTerminals\(finalRoutes/);
});
test('coverage repair prefers a cheap short feeder over extending a frequent trunk',()=>{
 const compact=require('../www/simulation/network-compact.js'),core=Array(24).fill(100),extra=Array(24).fill(0);extra[7]=8;extra[15]=8;
 assert.equal(model.preferFeeder(core,extra,5,100,compact.estimateService),true);
 assert.equal(model.preferFeeder(core,extra,5,1,compact.estimateService),false);
 assert.equal(model.preferFeeder(core,extra,1,100,compact.estimateService),false);
 const busy=extra.slice();busy[7]=60;assert.equal(model.preferFeeder(core,busy,5,100,compact.estimateService),false);
});
test('the actual network MILP can choose the trunk and feeder, or protect through riders',async()=>{
 const compact=require('../www/simulation/network-compact.js'),selection=require('../www/simulation/network-selection.js'),{spawnSync}=require('node:child_process'),path=require('node:path');
 const key=p=>p.map(x=>x.toFixed(5)).join(',');
 const segments=(levels)=>Array.from({length:14},(_,i)=>[i+6,levels]);
 const l={name:'154',path:f.path,km:10,stops:[0,1,2,3,4,5],directionVariants:[{...f,km:10},{...r,km:10}],
  directionResults:[result(f.path,segments([200,190,2,2,1])),result(r.path,segments([1,2,2,2,190,200]))]};
 const alternatives=await model.planningAlternatives([l],{terminals:[{p:p(4),name:'Pętla',source:'test'}],route:async(a,b)=>({path:[a,b],km:.1}),estimate:compact.estimateService});
 assert.equal(alternatives.routes.length,2);
 const whole=compact.estimateService(10,Array.from({length:24},(_,h)=>h>=6&&h<20?200:0),.75,{cycleKm:20});
 const candidates=[{...l,service:whole},...alternatives.routes].map(l=>({km:l.km,cells:new Set(l.stops.map(i=>key(l.path[i]))),stops:new Set(l.stops.map(i=>key(l.path[i]))),serviceCost:l.service.cost,corridorRole:l.corridorRole}));
 function solve(through){
  const od=[[0,4,2800],[10,0,through],[8,4,20]].map(([a,b,n])=>({ak:key(p(a)),bk:key(p(b)),n}));
  const m=selection.build(candidates,od,{limit:3,preferredKm:10,fixedKm:5,transferWeight:.97,compact:true,baselineIds:[0],loss:0,required:[[0,2],[0,1]]});
  const proc=spawnSync('python3',['scripts/solve-bus-corridors.py'],{cwd:path.join(__dirname,'..'),input:JSON.stringify(m.input),encoding:'utf8'});
  assert.equal(proc.status,0,proc.stderr);return selection.verify(m,JSON.parse(proc.stdout));
 }
 const cheap=solve(4);assert.deepEqual(cheap.selected,[1,2]);assert.equal(cheap.direct+cheap.transfer,2824);
 const direct=solve(20);assert.deepEqual(direct.selected,[0]);assert.equal(direct.direct,2840);
});
