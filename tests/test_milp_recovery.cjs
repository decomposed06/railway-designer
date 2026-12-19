const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const balance=source.slice(source.indexOf('async function balanceNetwork(routes){'),source.indexOf('recalcFreq.onclick=async()=>'));
async function scenario(kind){
 const starts={version:1,intervals:[60,30],hours:Array(24).fill(0)};
 const line={name:'C',km:10,interval:60,vehicleType:'solo',servicePlan:starts};
 const routes=[line],flows=[{n:100}],baseline={served:100,boardings:120,unserved:7,lostAccess:3};
 const ctx={structuredClone,console,Math,Number,Array,Object,JSON,Error,Map,Set,String,
  balanceMode:{value:kind==='journeys'?'joint-recheck':'fixed'},occupancy:{value:75},fleetTypes:{mini:{capacity:30,cost:1},solo:{capacity:80,cost:1}},
  servicePeriodModel:{TACTS:[30,60],automaticFleet:()=>false,fleetAllowed:()=>true,sparse:()=>false,label:l=>String(l.interval),worst:(l,cap)=>({peak:l.peak,capacity:cap*60/l.interval,hour:8,direction:1,overloaded:l.peak>cap*60/l.interval})},
  cycleKm:l=>20,fleetCount:l=>Math.ceil(60/l.interval),lineDiagnostics:new WeakMap(),planDirectionalGeometry:async()=>{},sharedDemandMatrix:()=>[],corridorProfile:()=>({parts:[]}),netStage:async()=>{},
  missedSnapshot:null,missedFlows:null,missedRoadCache:null,assignmentProfileBody:{append(){}},assignmentProfile:{},assignmentProfileTitle:{},document:{createElement:()=>({append(){},style:{}})},
  milpPlanReview:{needsReview:()=>false,isCancelled:()=>false},
  fetch:async url=>({ok:true,json:async()=>url.includes('session-status')?{logged_in:true,csrf:'x'}:{ok:true,choices:[['capacity','declared'].includes(kind)?1:2],fallback:kind==='declared'?{overloaded:true,diagnostic:{kind:'capacity'}}:undefined,linePeaks:[40],lineBoardings:[120],allocations:[]}}),
 };
 function frequencyPlan(rs,label){ if(kind==='journeys'&&label.startsWith('Weryfikacja')){frequencyPlan.stats={...baseline,served:97,boardings:115};line.dailyBoardings=115;line.stopCounts={0:[115,0]};ctx.missedSnapshot={signature:'candidate'};return 13;} if(kind==='baseline')throw Error('assignment failed');
  const diag={peak:{n:40},od:[{n:10}],hours:[]},counts={0:[120,0]};
  Object.assign(line,{diag,stopCounts:counts,loads:[[40]],directionResults:[{loads:[[40]],stopCounts:counts}],dailyBoardings:120,peak:40,buses:2});
  ctx.missedSnapshot={assignmentMethod:'common-lines-v1',signature:'new'};ctx.missedFlows=[{n:10}];frequencyPlan.stats={...baseline};frequencyPlan.summary='baseline';frequencyPlan.solverInput={groups:[],plans:[]};
  return {missed:10,result:{},materialize(){line.dailyBoardings=kind==='balance'?123:120;line.diag={peak:{n:40},hours:[]};line.peak=40;line.buses=ctx.fleetCount(line);line.loads=[[999]];line.stopCounts={0:[999,0]};}};
 }
 ctx.frequencyPlan=frequencyPlan;ctx.fixedDemandModel={apply:async()=>{line.stopCounts[0][0]=999;line.diag.od[0].n=999;if(kind==='partial'){const e=Error('bad group');e.milpDiagnostic={expected:120,actual:122,delta:2,line:0};throw e;}return {boardings:[kind==='balance'?123:120],records:1}}};
 vm.createContext(ctx);vm.runInContext(balance+'\nglobalThis.run=balanceNetwork',ctx);
 if(kind==='baseline'){await assert.rejects(ctx.run(routes),/assignment failed/);return;}
 const missed=await ctx.run(routes);assert.equal(missed,10);
 const opt=frequencyPlan.optimizer;
 if(kind==='declared'){assert.equal(opt.valid,false);assert.equal(opt.rejected,undefined);assert.equal(line.interval,60);return;}
 if(kind==='valid'){assert.equal(opt.valid,true);assert.equal(line.interval,30);assert.equal(line.loads[0][0],999);return;}
 assert.equal(opt.rejected,true);assert.equal(opt.valid,false);assert.equal(opt.verified.served,100);assert.equal(opt.verified.boardings,120);assert.equal(line.vehicleType,'solo');assert.equal(line.interval,60);assert.equal(line.servicePlan,starts);assert.equal(line.dailyBoardings,120);assert.equal(line.stopCounts[0][0],120);assert.equal(line.directionResults[0].stopCounts[0][0],120);assert.equal(line.diag.od[0].n,10);assert.equal(line.loads[0][0],40);assert.equal(ctx.missedSnapshot.assignmentMethod,'common-lines-v1');assert.equal(ctx.missedFlows[0].n,10);assert.equal(ctx.lineDiagnostics.get(line),line.diag);
 const saved=JSON.parse(JSON.stringify(opt));assert(!('allocations' in saved.solver));
 if(kind==='capacity'){assert.equal(saved.failure.overloaded[0].extra,17.5);assert.equal(saved.failure.deltaServed,0);}
 if(kind==='balance'){assert.equal(saved.failure.deltaBoardings,3);assert.equal(saved.failure.deltaServed,0);}
 if(kind==='journeys'){assert.equal(saved.failure.deltaServed,-3);assert.equal(saved.failure.deltaBoardings,-5);}
 if(kind==='partial'){assert.equal(saved.failure.accounting.delta,2);assert.equal(saved.failure.accounting.lineName,'C');assert.equal(saved.failure.deltaBoardings,null);}
}
(async()=>{for(const kind of ['capacity','balance','journeys','partial','declared','valid','baseline'])await scenario(kind);console.log('MILP recovery: capacity failure, boarding and journey mismatch, partial mutation, declared fallback, valid plan, baseline failure OK')})().catch(e=>{console.error(e);process.exitCode=1});
