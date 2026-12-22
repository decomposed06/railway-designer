const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../www/simulation/demand.js'),'utf8');
const preflight=src.slice(src.indexOf('function demandFreshnessIssue()'),src.indexOf('async function frequencyPlan('));
const start=src.indexOf('generate.onclick=async()=>{'),end=src.indexOf(' if(!busGraph){',start);
assert.ok(start>0&&end>start,'generation preflight must precede road preparation');
const generatePrefix=src.slice(start,end)+'\n events.push("begin-route-generation");\n};';
const input=v=>({value:String(v),checkValidity:()=>true});
function context(overrides={}){
 const ctx=vm.createContext({
  demandGenerationParameters:{gusSchool:true,gusSchoolCalibration:{registry:{}},gusSchoolRegistryVersion:5,sioOriginsSignature:'old',gusWork:true},
  gusSchool:{checked:true},gusSchoolModel:{VERSION:6},sioOriginSignature:()=> 'current',
  gusWork:{checked:true},workDemandVersion:1,workDemandModel:{VERSION:1},flows:[{n:1}],demandRestorePending:false,demandGenerating:false,
  modeShare:input(20),occupancy:input(75),travellerControls:{},compositionControls:{},
  canEdit:true,generate:{disabled:false},recalcFreq:{disabled:false},optimizingAll:false,activeEditor:null,
  minKm:input(3),preferredKm:input(10),maxKm:input(30),generationMode:{value:'milp'},networkCompactModel:{settings:()=>({loss:.02})},generationLoss:input(2),
  status:{},netOutcome:{style:{}},lines:[{name:'original'}],info:{textContent:'Nie zapisano potoków'},events:[],confirm:()=>true,...overrides
 });
 vm.runInContext(preflight+generatePrefix,ctx);
 ctx.run={onclick:async()=>{ctx.events.push('refresh-demand');ctx.flows=[{n:2}];ctx.demandGenerationParameters={...ctx.demandGenerationParameters,gusSchoolRegistryVersion:6,sioOriginsSignature:'current'};}};
 return ctx;
}
test('stale SIO data is updated once before route generation',async()=>{
 const c=context();await c.generate.onclick();assert.deepEqual(c.events,['refresh-demand','begin-route-generation']);assert.equal(c.demandFreshnessIssue(),null);
});
test('failed automatic refresh never starts routes or modifies existing project',async()=>{
 const c=context();c.run.onclick=async()=>c.events.push('refresh-demand');await c.generate.onclick();assert.deepEqual(c.events,['refresh-demand']);assert.equal(c.lines[0].name,'original');assert.match(c.status.textContent,/Aktualizacja potoków nie została potwierdzona/);
});
test('a refresh that returns a new but still stale snapshot is rejected',async()=>{
 const c=context();c.run.onclick=async()=>{c.events.push('refresh-demand');c.flows=[{n:999}]};await c.generate.onclick();assert.deepEqual(c.events,['refresh-demand']);assert.match(c.status.textContent,/Zaktualizowano szkoły lub rejony SIO/);
});
test('fresh demand proceeds without extra recalculation and cancelled replacement does nothing',async()=>{
 const c=context();c.demandGenerationParameters.gusSchoolRegistryVersion=6;c.demandGenerationParameters.sioOriginsSignature='current';await c.generate.onclick();assert.deepEqual(c.events,['begin-route-generation']);
 const cancel=context({confirm:()=>false});await cancel.generate.onclick();assert.deepEqual(cancel.events,[]);
});
test('wait for restoration, block invalid parameters; validate before assignment mutation and recovery save',async()=>{
 const c=context({demandRestorePending:true});await c.generate.onclick();assert.deepEqual(c.events,[]);assert.match(c.status.textContent,/wczytywanie potoków/);
 const inv=context({occupancy:input(0)});await inv.generate.onclick();assert.deepEqual(inv.events,[]);assert.match(inv.status.textContent,/parametry taboru/);
 assert.match(src,/async function frequencyPlan\([^\n]+\{\s*assertAssignmentInputs\(\);\s*if\(!fixedFleet\)/);
 assert.match(src,/async function saveGeneratedDraft\([^\n]+\{\s*assertAssignmentInputs\(\);/);
});
test('unchanged freshness checks cover school toggle, SIO revisions and work-model changes',()=>{
 const c=context();
 c.demandGenerationParameters.gusSchool=false;assert.match(c.demandFreshnessIssue(),/kalibrację uczniów/);
 c.demandGenerationParameters.gusSchool=true;c.demandGenerationParameters.gusSchoolRegistryVersion=6;c.demandGenerationParameters.sioOriginsSignature='current';
 c.gusWork.checked=false;assert.match(c.demandFreshnessIssue(),/kalibrację pracy/);
 c.gusWork.checked=true;c.workDemandVersion=0;assert.match(c.demandFreshnessIssue(),/model podróży/);
});
