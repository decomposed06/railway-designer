const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const retail=require('../www/simulation/retail-demand.js'),building=require('../www/simulation/building-demand.js');
const center=f=>f.geometry.type==='Point'?[f.geometry.coordinates[1],f.geometry.coordinates[0]]:f.geometry.coordinates[0].slice(0,4).reduce((p,c)=>[p[0]+c[1]/4,p[1]+c[0]/4],[0,0]);
const polygon=(id,name,x,y,width,height,t={})=>({id,properties:{categories:['shop'],tags:{name,...t}},geometry:{type:'Polygon',coordinates:[[[x,y],[x+width,y],[x+width,y+height],[x,y+height],[x,y]]]}});
const point=(id,name,x,y,t)=>({id,properties:{categories:['shop'],tags:{name,...t}},geometry:{type:'Point',coordinates:[x,y]}});
const a=polygon('way/1','Czerwona Torebka',16.3,50.8,.0004,.0002,{building:'mall',shop:'mall'});
const dino=point('node/2','Dino',16.3002,50.8001,{shop:'supermarket'});
const near=point('node/3','Inny sklep',16.3007,50.8003,{shop:'convenience'});
const big=polygon('way/4','Galeria',16.32,50.80,.0015,.001,{shop:'mall'});
const alias=point('node/5','Galeria',16.3205,50.8003,{shop:'mall'});
const features=[a,dino,near,big,alias];
function make(overrides={}){return retail.targets(features,{center,footprintIndex:building.footprintIndex,maxRange:15,overrides:retail.normalize(overrides)})}
const rows=make(),byId=new Map(rows.map(t=>[t.id,t]));
assert.equal(rows.length,4);assert.deepEqual(byId.get('way/4').aliases,['node/5']);
const mall=byId.get('way/1'),store=byId.get('node/2');
assert.equal(mall.mall,false);assert.equal(store.parentId,mall.id);assert.equal(mall.children[0],store.id);
assert(Math.abs(mall.area+store.area-mall.grossArea)<1e-8);
assert(mall.area<100);assert(store.area<800);assert(store.range<5);
assert.equal(byId.get('node/3').parentId,null);
assert(byId.get('way/4').mall);assert(byId.get('way/4').range>store.range);
const corrected=make({'way/1':{area:1200},'node/2':{area:800,visits:250}});
const p=corrected.find(t=>t.id==='way/1'),c=corrected.find(t=>t.id==='node/2');
assert.equal(p.area,400);assert.equal(p.weight,4);assert.equal(p.range,3);assert.equal(c.area,800);assert.equal(c.weight,8);
assert.equal(c.declared,250);
assert.equal(retail.attraction(400).range,3);assert.equal(retail.attraction(100).range,1.5);assert.equal(retail.attraction(200).weight,2);assert.equal(retail.attraction(100000).range,15);
assert.deepEqual(retail.normalize({'way/1':{area:0,visits:0,bad:999},bad:{area:5},'node/2':{area:-1,visits:.5}}),{'way/1':{area:0,visits:0}});
const distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
const homes=new Map([['a',{p:[50.8,16.3],n:100}],['b',{p:[50.801,16.31],n:200}],['x',{p:[51.8,17.0],n:100000}]]);
const fixed=retail.declaredOrigins(c,homes.values(),173,distance);
assert.equal(fixed.assigned,173);assert.equal(fixed.allocations.reduce((n,r)=>n+r.n,0),173);assert.equal(fixed.allocations.length,2);
assert.equal(retail.declaredOrigins(c,[],23,distance).unassigned,23);
// Execute the production demand block, checking manual counts replace rather
// than add to the model's automatic shopping assignment.
const source=fs.readFileSync('www/simulation/demand.js','utf8'),start=source.indexOf('const officeConfig=publicOfficeModel.normalizeOverrides(officeOverrides);'),end=source.indexOf("await stage('Dojazdy do stacji kolejowych…');",start);
const cx=vm.createContext({});vm.runInContext(fs.readFileSync('www/simulation/office-pois.js','utf8')+';globalThis.office=publicOfficeModel;',cx);
async function generate(override){
 const diagnostics={},records=[],cfg={shop:30,mallDistance:15};
 const ctx=vm.createContext({retailDemandModel:retail,publicOfficeModel:cx.office,officeOverrides:{},targets:{shop:make(override),office:[]},cfg,homes,dist:distance,round:Math.round,random:()=>.1,stage:async()=>{},diag:t=>diagnostics[t.id]??={},add:(a,b,n,kind,hour,poiId,assignment)=>records.push({a,b,n,kind,hour,poiId,assignment})});
 await vm.runInContext('(async()=>{'+source.slice(start,end)+'})()',ctx);
 return {records,diagnostics,visits:id=>records.filter(r=>r.poiId===id).reduce((n,r)=>n+r.n,0)/2};
}
(async()=>{
 const baseline=await generate({}),manual=await generate({'node/2':{visits:173}}),zero=await generate({'node/2':{visits:0}});
 assert.equal(manual.visits('node/2'),173);assert.equal(zero.visits('node/2'),0);
 assert.equal(manual.visits('node/3'),baseline.visits('node/3'));
 assert.equal(manual.diagnostics['node/2'].shopEstimated,baseline.visits('node/2'));
 assert.equal(manual.diagnostics['node/2'].shopAssigned,173);assert.equal(manual.diagnostics['node/2'].shopUnassigned,0);
 assert.equal(manual.visits('way/1'),baseline.visits('way/1'));
 // UI uses the same canonical ID and saves the values in settings.
 class Element{constructor(tag){this.tagName=tag;this.children=[];this.style={};this.textContent='';this.value=''}append(...x){this.children.push(...x)}checkValidity(){return true}}
 const ctx=vm.createContext({document:{createElement:t=>new Element(t)},retailDemandModel:retail,shopOverrides:{},retailUiCache:null,objectFmt:n=>String(Math.round(n*10)/10),flows:[],canEdit:true,stateLoaded:{settings:true},demandGenerating:false,generate:{disabled:false},recalcFreq:{disabled:false},settingsQueue:Promise.resolve(),settingsPayload:()=>({controls:{test:1}}),writeState:async(kind,payload)=>{ctx.saved=payload}});
 const from=source.indexOf('function shopVisitEditor('),to=source.indexOf('window.designerPoiStats=function',from);
 vm.runInContext(source.slice(from,to),ctx);
 const els=e=>[e,...e.children.filter(v=>v instanceof Element).flatMap(els)],all=els(ctx.shopVisitEditor(c,[],null)),inputs=all.filter(e=>e.tagName==='input');
 inputs[0].value='750';inputs[1].value='0';await all.find(e=>e.textContent==='Zapisz korektę sklepu').onclick();
 assert.deepEqual(JSON.parse(JSON.stringify(ctx.saved.shopOverrides)),{'node/2':{area:750,visits:0}});
 inputs[0].value='';inputs[1].value='';await all.find(e=>e.textContent==='Zapisz korektę sklepu').onclick();assert(!Object.hasOwn(ctx.saved.shopOverrides,'node/2'));
 console.log('Retail area, proportional attractiveness/radius, contained shop deduplication, manual counts and save/reset OK');
})().catch(e=>{console.error(e);process.exitCode=1});
