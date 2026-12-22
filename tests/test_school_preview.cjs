const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const model=require('../www/simulation/gus-school.js');
const p=[50.9821841334548,16.2664464339992],q=[50.985,16.27];
const records=[
 {kind:'school',poiId:'sio/25130',a:q,b:p,n:1,hour:7},
 {kind:'school',poiId:'sio/25130',a:p,b:q,n:1,hour:14},
 {kind:'work',poiId:'sio/25130',a:q,b:p,n:100,hour:8},
 {kind:'school',poiId:'sio/other',a:q,b:p,n:500,hour:7}
];
const record={id:'25130',generatorId:null};
let view=model.schoolFlowView({record,flows:records});
assert.equal(view.generatorId,'sio/25130');
assert.equal(view.trips,2);assert.equal(view.records.length,2);
assert.equal(model.schoolFlowView({record:{id:'99999'},flows:records}).generatorId,null);
view=model.schoolFlowView({record,diagnostics:{'way/7':{rspoIds:['25130','12345'],position:p}},flows:[{kind:'school',poiId:'way/7',n:170}]});
assert.equal(view.generatorId,'way/7');assert.equal(view.trips,170);assert.equal(view.shared,true);
view=model.schoolFlowView({record:{id:'25130',generatorId:'way/7'},flows:[{kind:'school',poiId:'way/7',n:170}]});
assert.equal(view.trips,170);
const source=fs.readFileSync(require.resolve('../www/simulation/demand.js'),'utf8'),start=source.indexOf('function sioSchoolFlowPreview('),end=source.indexOf('async function refreshSioSchools()',start);
assert(start>=0&&end>start);
function element(tag){return {tag,children:[],append(...children){this.children.push(...children)}}}
const markers=[],context=vm.createContext({
 gusSchoolModel:model,document:{createElement:element},
 poiDiagnostics:{},flows:records,manualFocus:null,manualPoiFocus:null,key:()=> 'cell',filter:{value:'work'},allDay:{checked:false},bounds:{old:true},outline:{clearLayers(){context.cleared=true}},clearManualFocus:{hidden:true},draw(){context.drawn=true},map:{closePopup(){context.closed=true}},
 sioLayer:{clearLayers(){markers.length=0}},L:{circleMarker(){const m={addTo(){markers.push(m);return m},bindTooltip(){},bindPopup(fn){m.popup=fn}};return m}},
 sioRegistry:[{id:'25130',municipality:'0219063',locality:'Kostrza',street:'ul. Stefana Żeromskiego',house:'22',name:'SP Kostrza',kind:'primary',students:85}],
 demandGenerationParameters:{gusSchoolRegistryVersion:model.VERSION},sioRegistryError:null,sioMapStatus:element('p'),canEdit:false
});
vm.runInContext(source.slice(start,end)+'\nrenderSioSchools();',context);
assert.equal(markers.length,1);
const box=markers[0].popup();
const flatten=node=>[node,...(node.children||[]).flatMap(flatten)];
let button=flatten(box).find(e=>e.textContent==='Pokaż potoki szkoły');
assert(button);assert.equal(button.disabled,false);
assert(flatten(box).some(e=>e.textContent?.includes('Podróże szkolne: 2')));
button.onclick();
assert.equal(context.manualPoiFocus,'sio/25130');assert.equal(context.filter.value,'school');assert.equal(context.allDay.checked,true);assert.equal(context.bounds,null);assert.equal(context.clearManualFocus.hidden,false);assert(context.drawn&&context.closed&&context.cleared);
context.flows=[];
button=flatten(markers[0].popup()).find(e=>e.textContent==='Pokaż potoki szkoły');
assert(button);assert.equal(button.disabled,true);
console.log('SIO school preview: exact generator, no OSM/report required, shared campus, unmatched and read-only popup, click and zero-flow status OK');
