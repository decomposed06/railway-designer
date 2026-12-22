const fs=require('fs'),vm=require('vm'),assert=require('assert'),{spawnSync}=require('child_process');
let done;
const context=vm.createContext({console,performance,setTimeout,Float64Array,Map,Set,WeakMap,self:{postMessage(o){if(o.error)throw Error(o.error);if(o.done)done=o}}});
context.importScripts=(...paths)=>paths.forEach(path=>vm.runInContext(fs.readFileSync('www'+path.split('?')[0],'utf8'),context));
vm.runInContext(fs.readFileSync('www/simulation/assignment-worker.js','utf8')+'\nglobalThis.model=fixedDemandModel;',context);
const a=[50.8,16.3],b=[50.81,16.3],c=[50.82,16.3],key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
const plans=[{l:{name:"20",path:[a,b,c],interval:30,oneWay:true},stops:[0,1,2],cells:[[key(a),0,0,1],[key(b),1,0,1],[key(c),2,0,1]]},{l:{name:"147",path:[a,b],interval:30,oneWay:true},stops:[0,1],cells:[[key(a),0,0,1],[key(b),1,0,1]]}];
const pristinePlans=JSON.stringify(plans);
const near=(x,y)=>assert(Math.abs(x-y)<1e-6, x+' != '+y);
(async()=>{
 await context.self.onmessage({data:{plans,flows:[{a,b,n:100,kind:'work',hour:8},{a,b:c,n:20,kind:'office',hour:8}],share:1,geometry:[[],[]],collectGroups:true,collectDetails:true}});
 assert(done);near(done.direct,120);
 const groups=[...done.demandGroups].map(([key,n])=>{const [hour,alts]=key.split('|');return [+hour,n,alts.split(';').map(s=>s.split(',').map(Number))]});
 const input={plans:[{line:0,length:3,oneWay:true,circular:false},{line:1,length:2,oneWay:true,circular:false}],groups,
 options:[[{capacity:20,cost:5},{capacity:100,cost:30}],[{capacity:20,cost:3},{capacity:100,cost:10}]],returnAllocations:true};
 const proc=spawnSync('python3',['scripts/solve-bus-corridors.py'],{input:JSON.stringify(input),encoding:'utf8'});assert.equal(proc.status,0,proc.stderr);
 const solved=JSON.parse(proc.stdout);assert(solved.ok,solved.error);assert.deepEqual(solved.choices,[0,1]);assert.equal(solved.allocations.length,1);
 done.flexibleBatches=[done.flexibleBatch];
 const baseline=context.model.baselineAccounting(done,input,2);
 near(baseline.directionBoardings[0][0][8],done.plans[0].dailyBoardings);near(baseline.directionBoardings[1][0][8],done.plans[1].dailyBoardings);
 near(baseline.directionProtected.reduce((n,r)=>n+r[0][8],0),100);near(baseline.directionBoardings.reduce((n,r)=>n+r[0][8],0),120);
 assert.throws(()=>context.model.baselineAccounting({...done,flexibleBatches:[]},input,2),/Niepełny zapis/);
 const checked=await context.model.apply(done,input,solved);
 near(checked.boardings[0],20);near(checked.boardings[1],100);near(checked.directionBoardings[0][0][8],20);near(checked.directionBoardings[1][0][8],100);near(checked.directionBoardings[1][1][8],0);near(checked.directionProtected[0][0][8],0);near(checked.directionProtected[1][0][8],100);near(checked.peaks[0],20);near(checked.peaks[1],100);near(done.direct,120);
 near(done.plans[0].diag.purposes.office,20);near(done.plans[0].diag.purposes.work,0);
 near(done.plans[1].diag.purposes.work,100);near(done.plans[1].diag.jobs.get(key(a)),100);near(done.plans[1].stopCounts[0][0],100);near(done.plans[1].stopCounts[1][1],100);
 assert.equal(done.plans[0].diag.od.size,1);assert.equal(done.plans[1].diag.od.size,1);
 // The same worker output must be independently reconstructed by the two-period solver.
 await context.self.onmessage({data:{plans:JSON.parse(pristinePlans),flows:[{a,b,n:100,kind:'school',hour:8},{a,b:c,n:20,kind:'office',hour:8},{a,b:c,n:10,kind:'office',hour:12}],share:1,geometry:[[],[]],collectGroups:true,collectDetails:true}});
 const pg=[...done.demandGroups].map(([key,n])=>{const [hour,alts]=key.split('|');return [+hour,n,alts.split(';').map(s=>s.split(',').map(Number))]});
 const mask=Array(24).fill(-1);mask[8]=1;mask[12]=0;
 const pi={...input,groups:pg,periods:[mask,mask],options:input.options.map(os=>[...os.map((o,i)=>({...o,type:'solo',interval:i?15:60})),{type:'solo',interval:0,capacity:0,cost:0}])};
 const ps=JSON.parse(spawnSync('python3',['scripts/solve-bus-corridors.py'],{input:JSON.stringify(pi),encoding:'utf8'}).stdout);assert(ps.ok,ps.error);
 done.flexibleBatches=[done.flexibleBatch];const baseSchool=context.model.baselineAccounting(done,pi,2);near(baseSchool.directionSchool.reduce((n,r)=>n+r[0][8],0),100);near(baseSchool.directionBoardings[0][0][12],10);const pc=await context.model.apply(done,pi,ps);
 near(pc.boardings.reduce((a,b)=>a+b,0),130);near(pc.directionBoardings[0][0][12],10);near(pc.directionSchool.reduce((n,r)=>n+r[0][8],0),100);near(pc.directionProtected.reduce((n,r)=>n+r[0][8],0),100);near(done.direct,130);
 for(const [i,p] of done.plans.entries()){let n=0,v=0;for(const x of p.loads[24])v=Math.max(v,n+=x);near(v,ps.periodPeaks[i][0])}
 console.log('fixed demand: two periods preserve worker boarding groups and capacity');
 // Transfer legs retain their baseline times and OD purpose; copies of a
 // group from separate workers must all contribute to the same allocation.
 const p0={dailyBoardings:6,stopCounts:{0:[6,0],1:[0,6]},diag:{direct:0,transfer:6,purposes:{work:6},od:new Map([[key(a)+'|'+key(b)+'|work',{a,b,kind:'work',i:0,j:1,n:6}]]),jobs:new Map([[key(a),6],[key(b),6]])},loads:Array.from({length:48},()=>new Float64Array(3))};
 p0.loads[16][0]=6;p0.loads[16][1]=-6;p0.diag.protectedHours=Array(48).fill(0);p0.diag.protectedHours[16]=6;p0.diag.schoolHours=Array(48).fill(0);
 const p1={dailyBoardings:0,stopCounts:{},diag:{direct:0,transfer:0,purposes:{},od:new Map(),jobs:new Map()},loads:Array.from({length:48},()=>new Float64Array(3))};
 p1.diag.protectedHours=Array(48).fill(0);p1.diag.schoolHours=Array(48).fill(0);const r1=context.model.recorder(),r2=context.model.recorder();for(const [r,n] of [[r1,2],[r2,4]])r.add('8|0,0,1;1,0,1',0,n,true,'work',a,b);
 const second={plans:[p0,p1],flexibleBatches:[r1.finish(),r2.finish()]};
 const si={plans:[{line:0,length:2,oneWay:true,circular:false},{line:1,length:2,oneWay:true,circular:false}],groups:[[8,6,[[0,0,1],[1,0,1]]]]};
 const ss={allocations:[[0,[0,6]]],linePeaks:[0,6],lineBoardings:[0,6],boardings:6};
 const sc=await context.model.apply(second,si,ss);near(sc.directionProtected[0][0][8],0);near(sc.directionProtected[1][0][8],6);near(p0.diag.transfer,0);near(p1.diag.transfer,6);near(p1.loads[16][0],6);
 console.log('fixed demand: real worker → SciPy MILP → stop, OD, purpose, hourly load and transfer accounting OK');
})().catch(err=>{console.error(err);process.exit(1)});
