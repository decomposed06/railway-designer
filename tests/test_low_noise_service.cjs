const assert=require('node:assert/strict');
const m=require('../www/simulation/low-noise-service.js'),service=require('../www/simulation/service-periods.js');
const row=n=>[n,0,-n,0],rows=Array.from({length:24},(_,h)=>row(h>=5&&h<=20?h===7?3:.4:0)),boards=rows.map(r=>r[0]);
const a=m.bundle(rows,boards,22.5);
assert(a);assert.equal(a.departures.length,1);assert(Math.abs(a.total-9)<1e-8);assert(Math.abs(a.departureBoardings[0]-9)<1e-8);
for(let i=0;i<row(0).length;i++)assert(Math.abs(rows.reduce((n,r)=>n+r[i],0)-a.shifted.reduce((n,r)=>n+r[i],0))<1e-8);
assert(a.peaks.every(p=>p<=22.5));
const spread=Array.from({length:24},()=>row(3)),b=m.bundle(spread,spread.map(r=>r[0]),22.5);
assert(b);assert.equal(b.departures.length,4);assert(b.departureBoardings.every(n=>n<=22.5));assert.equal(b.departureBoardings.reduce((n,p)=>n+p,0),72);
const fractional=Array.from({length:24},(_,i)=>row(i===7?22.6:0)),f=m.bundle(fractional,fractional.map(r=>r[0]),22.5);
assert(f);assert.equal(f.departures.length,2);assert.equal(f.mapping[7].length,2);assert.equal(f.departureBoardings.reduce((n,p)=>n+p,0),22.6);
const boundary=Array.from({length:24},(_,i)=>row(i<2?22.5:0));assert.equal(m.bundle(boundary,boundary.map(r=>r[0]),22.5).departures.length,2);
const invalid=rows.map(r=>r.slice());invalid[0]=[0,-2,2,0];assert.equal(m.bundle(invalid,boards,22.5),null);
const loads=rows.flatMap(r=>[r.slice(),r.slice()]);
const line={name:'77',km:15,path:[[0,0],[0,1],[0,2]],dailyBoardings:18,peak:3,vehicleType:'mini',interval:60,servicePlan:{version:1,intervals:[60,60],hours:Array(24).fill(0)},diag:{hours:rows.map(r=>[r[0],r[0]]),direct:10,transfer:8},loads};
const cfg={fleet:{mini:{capacity:30,cost:.65},solo:{capacity:80,cost:1}},occupancy:.75,cycleKm:30,service,directionBoardings:[boards,boards]};
const p=m.propose(line,cfg);assert(p);assert(p.diagnostic.cost<p.diagnostic.beforeCost);assert.equal(p.update.diag.transfer,8);assert.equal(line.servicePlan.version,1);assert.equal(p.update.servicePlan.version,2);assert.equal(service.worst({...line,...p.update},22.5).overloaded,false);assert.deepEqual(p.update.servicePlan.departures.map(x=>x.length),[1,1]);
assert.equal(m.threshold(30),7.5);assert.equal(m.propose({...line,dailyBoardings:101},cfg),null);
const strong=rows.map(r=>r.slice());strong[0]=row(7.5);const sb=strong.map(r=>r[0]);assert.equal(m.propose({...line,dailyBoardings:33,loads:strong.flatMap(r=>[r.slice(),r.slice()])},{...cfg,directionBoardings:[sb,sb]}),null);
const split={...line,directionVariants:[{},{}],directionResults:[0,1].map(()=>({loads:rows.flatMap(r=>[r.slice(),row(0)]),stopCounts:{0:[1,0]}}))};
const z=m.propose(split,cfg);assert(z);assert.deepEqual(z.update.directionResults[0].stopCounts,split.directionResults[0].stopCounts);
assert.deepEqual(z.update.directionResults[0].loads.filter((_,i)=>i%2===0),a.shifted);
assert.equal(m.propose({...line,vehicleMode:'solo'},cfg),null);
console.log('low noise: exact directional ceil, segment conservation, fractional group split, threshold, scope and capacity OK');

// Regression: a shortage on A must not suppress otherwise eligible routes.
// Exercise the actual post-validation block of balanceNetwork, including its
// guard against unaccepted, non-capacity failures and its per-line exclusion.
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const block=source.slice(source.indexOf(' const noiseConsolidation=[],milpVerified={...verified};'),source.indexOf(' frequencyPlan.optimizer={method:variable?'));
assert(block.includes('lowNoiseService.propose'));
function attempt(valid,capacityFallback,variable=true,frozen=true){
 const routes=[{...line,name:'A'},{...line,name:'77'},{...line,name:'84'}];
 const overloaded=valid?[]:[{line:'A',peak:138.06,capacity:135}];
 const cfg2={...cfg,directionBoardings:undefined};
 const verified={served:100,boardings:54,cost:300,buses:3},initial={...verified};
 const ctx={routes,valid,capacityFallback,variable,frozen,overloaded,verified,maxHeadways:[null,null,null],occ:.75,cycleKm:()=>30,fleetTypes:cfg2.fleet,servicePeriodModel:service,lowNoiseService:m,accounting:{directionBoardings:routes.map(()=>[boards,boards])},lineDiagnostics:new WeakMap(),measure:()=>({...initial,cost:200}),record:()=>{},before:[],frequencyPlan:{summary:''}};
 vm.createContext(ctx);vm.runInContext(block+'\nglobalThis.out={noiseConsolidation,milpVerified}',ctx);
 return {routes,overloaded,verified,initial,...ctx.out};
}
const fallback=attempt(false,true);
assert.deepEqual(Array.from(fallback.noiseConsolidation,v=>v.name),['77','84']);
assert.equal(fallback.routes[0].servicePlan.version,1);
assert.deepEqual(fallback.routes.slice(1).map(l=>service.courses(l)),[2,2]);
assert.deepEqual(fallback.overloaded,[{line:'A',peak:138.06,capacity:135}]);
assert.equal(fallback.verified.boardings,fallback.initial.boardings);
assert.equal(fallback.verified.served,fallback.initial.served);
assert.equal(fallback.milpVerified.cost,300);
assert.equal(attempt(true,false).noiseConsolidation.length,3);
assert.equal(attempt(false,false).noiseConsolidation.length,0);
assert.equal(attempt(false,true,false).noiseConsolidation.length,0);
assert.equal(attempt(false,true,true,false).noiseConsolidation.length,0);
console.log('low noise: accepted capacity fallback isolates overloaded lines; rejects other invalid plans');

// A 7:00 school leg previously moved to a weighted median at 9:00 or later.
const schoolRows=Array.from({length:24},(_,h)=>row(h===7?1:h===9?5:h===14?2:0)),schoolBoards=schoolRows.map(r=>r[0]);
const protected7=Array.from({length:24},(_,h)=>h===7?1:0);
const free=m.bundle(schoolRows,schoolBoards,22.5);assert.deepEqual(free.departures,[9]);
const school=m.bundle(schoolRows,schoolBoards,22.5,11,protected7,protected7);assert.deepEqual(school.departures,[7]);assert.deepEqual(school.mapping[7],[{to:7,share:1}]);
const twice=protected7.slice();twice[14]=1;
const two=m.bundle(schoolRows,schoolBoards,22.5,11,twice,twice);assert.deepEqual(two.departures,[7,14]);assert.deepEqual(two.mapping[14],[{to:14,share:1}]);assert.equal(two.departureBoardings.reduce((a,b)=>a+b,0),8);
assert.equal(m.bundle(schoolRows,schoolBoards,22.5,1,twice,twice),null);
const full=Array.from({length:24},(_,h)=>row(h===7?23:0));assert.equal(m.bundle(full,full.map(r=>r[0]),22.5,11,protected7),null);
const otherProtected=Array.from({length:24},(_,h)=>h===14?1:0);
const schoolLine={...line,dailyBoardings:16,diag:{...line.diag,purposes:{school:2}},loads:schoolRows.flatMap(r=>[r.slice(),r.slice()])};
const schoolCfg={...cfg,directionBoardings:[schoolBoards,schoolBoards],directionProtected:[protected7,otherProtected],directionSchool:[protected7,otherProtected]};
const schoolPlan=m.propose(schoolLine,schoolCfg);assert(schoolPlan);assert.deepEqual(schoolPlan.update.servicePlan.departures,[[7],[14]]);assert.deepEqual(schoolPlan.diagnostic.protectedHours,[[7],[14]]);
assert.equal(m.propose(schoolLine,{...schoolCfg,directionProtected:undefined}),null);
console.log('protected demand: original school/work hours, additional courses when required, reject impossible capacity');

// Regression: tiny protected demand cannot create a separate course, even
// when it occurs in many hours; the one-passenger school hour must remain.
const tinyRows=Array.from({length:24},(_,h)=>row(h===7?4:h===14?3:.1));
const tinyBoards=tinyRows.map(r=>r[0]);
const tinyProtected=Array.from({length:24},(_,h)=>h===7?1:h===14?.9:.00035);
const tiny=m.bundle(tinyRows,tinyBoards,22.5,11,tinyProtected,protected7);
assert(tiny);assert.deepEqual(tiny.departures,[7]);assert.deepEqual(tiny.requiredHours,[7]);
assert(Math.abs(tiny.total-tinyBoards.reduce((a,b)=>a+b,0))<1e-8);
assert(Math.abs(tiny.departureBoardings.reduce((a,b)=>a+b,0)-tiny.total)<1e-8);
assert.equal(tiny.mapping[6][0].to,7);
for(let k=0;k<tinyRows[0].length;k++)assert(Math.abs(tinyRows.reduce((n,r)=>n+r[k],0)-tiny.shifted.reduce((n,r)=>n+r[k],0))<1e-8);
const extraRows=tinyRows.map((r,h)=>h===14?row(5):r),extraBoards=extraRows.map(r=>r[0]);
const ret=tinyProtected.slice();ret[14]=5;
assert.deepEqual(m.bundle(extraRows,extraBoards,22.5,11,ret,protected7).departures,[7,14]);
ret[14]=4.9;
assert.deepEqual(m.bundle(extraRows,extraBoards,22.5,11,ret,protected7).departures,[7]);
assert.equal(m.MIN_PROTECTED_HOURLY,5);
assert.equal(schoolPlan.diagnostic.minimumProtectedHourly,5);
assert.deepEqual(schoolPlan.diagnostic.protectedHourly,[protected7,otherProtected]);
console.log('low noise: fractional protected trips retain demand but not separate courses; school anchor retained; additional threshold five');

const returnWaves=Array.from({length:24},(_,h)=>row(h===13?2:h===14?1:0));
const returnBoards=returnWaves.map(r=>r[0]);
const wave=m.bundle(returnWaves,returnBoards,22.5,11,returnBoards,returnBoards);
assert.deepEqual(wave.departures,[13,14]);
assert.deepEqual(wave.mapping[13],[{to:13,share:1}]);assert.deepEqual(wave.mapping[14],[{to:14,share:1}]);
const fallbackBlock=source.slice(source.indexOf('  const noiseConsolidation=[];\n  if(variable&&frozen&&baselineAccounting)'),source.indexOf('  missedSnapshot=savedMissed;'));
assert(fallbackBlock.includes('baselineAccounting.directionSchool'));
const rr=[{...line,name:'weak'},{...line,name:'trunk'}];
const fallbackCtx={routes:rr,variable:true,frozen:true,baselineAccounting:{directionBoardings:[[boards,boards],[boards,boards]],directionProtected:rr.map(()=>[Array(24).fill(0),Array(24).fill(0)]),directionSchool:rr.map(()=>[Array(24).fill(0),Array(24).fill(0)])},maxHeadways:[null,20],lowNoiseService:m,fleetTypes:cfg.fleet,occ:.75,cycleKm:()=>30,servicePeriodModel:service,lineDiagnostics:new WeakMap(),console};
vm.createContext(fallbackCtx);vm.runInContext(fallbackBlock+'\nglobalThis.out=noiseConsolidation;',fallbackCtx);
assert.equal(fallbackCtx.out.length,1);assert.equal(service.courses(rr[0]),2);assert.equal(rr[1].servicePlan.version,1);assert.equal(rr[0].dailyBoardings,18);
console.log('rejected MILP: baseline consolidation preserves both school return waves and regular trunk');
