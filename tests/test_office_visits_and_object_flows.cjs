const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const building=require('../www/simulation/building-demand.js'),retailDemandModel=require('../www/simulation/retail-demand.js');
const cx=vm.createContext({});vm.runInContext(fs.readFileSync('www/simulation/office-pois.js','utf8')+';globalThis.office=publicOfficeModel;',cx);
const model=cx.office,source=fs.readFileSync('www/simulation/demand.js','utf8');
const a=[50.8,16.3],b=[50.8,16.31],c=[50.8,16.32],d=[50.8,16.33],near=[50.8001,16.3101];
const f=(id,name,p,extra={})=>({id,properties:{tags:{name,...extra},categories:['office']},geometry:{type:'Point',coordinates:[p[1],p[0]]}});
const office=f('way/1','Urząd Marszałkowski Województwa Dolnośląskiego',b,{amenity:'townhall'}),court=f('node/2','Sąd Rejonowy',c);
assert.equal(model.classify(office).scope,'province');assert.equal(model.classify(office).label,'Urząd marszałkowski');
const duplicate=f('node/3',office.properties.tags.name,near);
const targets=model.targets([office,court,duplicate]);assert.equal(targets.length,2);
assert(targets[0].aliases.includes('node/3'));
const config=model.normalizeOverrides({'way/1':0,'node/2':173,'node/3':-3,'invalid':99});assert.deepEqual(JSON.parse(JSON.stringify(config)),{'way/1':0,'node/2':173});
assert.equal(model.overrideFor(targets[0],{'node/3':7}),7);
const distance=(p,q)=>Math.hypot((p[0]-q[0])*111,(p[1]-q[1])*70);
const territories={locate:p=>({allowed:p!==d}),match:(origin,service)=>({allowed:origin.allowed,territorial:true,multiplier:1})};
const homes=new Map([['a',{p:a,n:100}],['b',{p:b,n:200}],['d',{p:d,n:50000}]]);
const res=model.declaredOrigins(targets[0],homes.values(),173,{territories,range:8,distance});assert.equal(res.assigned,173);assert.equal(res.allocations.reduce((n,r)=>n+r.n,0),173);assert(res.allocations.every(v=>v.h.p!==d));assert.equal(model.declaredOrigins(targets[0],[],23,{territories,range:8,distance}).unassigned,23);
// Execute the actual demand-generation block, not a substitute allocator.
const start=source.indexOf('const officeConfig=publicOfficeModel.normalizeOverrides(officeOverrides);'),end=source.indexOf("await stage('Dojazdy do stacji kolejowych…');",start);
assert(start>=0&&end>start);
async function generate(officeOverrides){
 const diagnostics={},records=[],cfg={office:5,officeDistance:8};
 const context=vm.createContext({publicOfficeModel:model,retailDemandModel,officeOverrides,targets:{shop:[],office:targets.map(t=>({...t,service:{}}))},cfg,homes,officeTerritories:territories,dist:distance,round:Math.round,random:()=>.1,stage:async()=>{},diag:t=>diagnostics[t.id]??={},add:(a,b,n,kind,hour,poiId,assignment)=>records.push({a,b,n,kind,hour,poiId,assignment})});
 await vm.runInContext('(async()=>{'+source.slice(start,end)+';globalThis.missing=unassignedOffice})()',context);
 const visits=id=>records.filter(r=>r.poiId===id).reduce((n,r)=>n+r.n,0)/2;
 return {records,diagnostics,visits,missing:context.missing};
}
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.textContent='';this.value='';}
 append(...nodes){this.children.push(...nodes)}
 insertRow(){const e=new Element('tr');this.append(e);return e}
 insertCell(){const e=new Element('td');this.append(e);return e}
 checkValidity(){return true}
}
const all=e=>[e,...e.children.filter(v=>v instanceof Element).flatMap(all)];
(async()=>{
 const baseline=await generate({}),manual=await generate({'way/1':173}),zero=await generate({'way/1':0});
 assert.equal(manual.visits('way/1'),173);assert.equal(zero.visits('way/1'),0);
 assert.equal(manual.visits('node/2'),baseline.visits('node/2'));
 assert.equal(zero.visits('node/2'),baseline.visits('node/2'));
 assert.equal(manual.diagnostics['way/1'].officeAssigned,173);assert.equal(manual.diagnostics['way/1'].officeEstimated,baseline.visits('way/1'));
 const pairs=manual.records.filter(r=>r.poiId==='way/1');for(let i=0;i<pairs.length;i+=2){assert.equal(pairs[i].b.join(','),b.join(','));assert.equal(pairs[i+1].a.join(','),b.join(','));assert.equal(pairs[i].n,pairs[i+1].n)}
 // A hospital and another office share the same 100 m cell but are not the inspected office.
 const key=p=>Math.floor(p[0]*1110)+','+Math.floor(p[1]*700),flows=[
 {a,b,n:24,kind:'office',poiId:'way/1'},{a:b,b:a,n:24,kind:'office',poiId:'way/1'},
 {a,b:near,n:1469,kind:'office',poiId:'node/44'},{a,b:near,n:4,kind:'hospital',poiId:'node/55'}
 ];
 const diagnostics={'way/1':{position:b},'node/44':{position:near},'node/55':{position:near}};
 const ctx=vm.createContext({window:{designerOfficeTarget:()=>targets[0]},document:{createElement:t=>new Element(t)},buildingDemandModel:building,publicOfficeModel:model,retailDemandModel,officeAdminModel:{service:()=>({}),describe:()=>'Obszar województwa'},officeOverrides:{},poiDiagnostics:diagnostics,flows,poiCalculatedAt:null,center:model.center,key,transitShareModel:()=>()=>.2,residentialHubs:[],preschoolStats:()=>{},canEdit:true,stateLoaded:{settings:true},demandGenerating:false,generate:{disabled:false},recalcFreq:{disabled:false},settingsQueue:Promise.resolve(),settingsPayload:()=>({controls:{test:1}}),writeState:async(kind,payload)=>{ctx.saved=payload},officeStatus:{},manualFocus:null,manualPoiFocus:null,clearManualFocus:{},bounds:{},outline:{clearLayers(){}},filter:{value:'hospital'},allDay:{checked:false},direction:{value:'to'},map:{closePopup(){}},draw:()=>{ctx.drawn=true}});
 const uiStart=source.indexOf('function focusObjectFlows('),uiEnd=source.indexOf('function renderManual(items)',uiStart);
 vm.runInContext(source.slice(uiStart,uiEnd),ctx);
 const els=all(ctx.window.designerPoiStats(office)),texts=els.map(e=>e.textContent);
 assert(texts.some(v=>v.includes('24 wizyt')));assert(texts.includes('24 / 24'));assert(!texts.includes('Szpital'));assert(!texts.some(v=>v.includes('1469')));
 const btn=els.find(e=>e.textContent==='Pokaż potoki obiektu');assert(btn);btn.onclick();
 assert.equal(ctx.direction.value,'both');assert.equal(ctx.filter.value,'all');assert(ctx.allDay.checked);
 assert.deepEqual(flows.filter(r=>building.matches(r,{ids:ctx.manualPoiFocus,cell:ctx.manualFocus},key)).map(r=>r.poiId),['way/1','way/1']);assert(ctx.drawn);
 const count=els.find(e=>e.tagName==='input');count.value='0';await els.find(e=>e.textContent==='Zapisz liczbę interesantów').onclick();
 assert.equal(ctx.saved.officeOverrides['way/1'],0);
 count.value='';await els.find(e=>e.textContent==='Zapisz liczbę interesantów').onclick();assert(!Object.hasOwn(ctx.saved.officeOverrides,'way/1'));
 const local=all(ctx.window.designerBuildingStats(office,{includeGenerator:false}));assert(local.some(e=>e.tagName==='details'));assert(local.some(e=>e.textContent==='Potoki okolicy – komórka 100 × 100 m (nie tego obiektu)'));
 assert(source.includes("objectFlowPane.style.zIndex='445'"));
 console.log('Office visits: replacement, territorial allocation, save/reset, exact object-only flows, separate neighborhood OK');
})().catch(e=>{console.error(e);process.exitCode=1});
