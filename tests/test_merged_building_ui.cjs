// Exercise the real inline initializer without a live map or production data.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const model=require('../www/simulation/building-demand.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../www/simulation/index.html'),'utf8');
const inline=html.split('<script>')[1].split('const gusLayer=')[0];
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 prepend(...nodes){this.children.unshift(...nodes)}
 after(){}
 replaceChildren(...nodes){this.children=nodes}
 checkValidity(){return true}
 addEventListener(name,fn){this[name]=fn}
 querySelector(tag){return this.children.find(x=>x.tagName===tag)}
}
const elements=new Map(),document={createElement:t=>new Element(t),createTextNode:t=>t,getElementById:id=>{if(!elements.has(id))elements.set(id,new Element('div'));return elements.get(id)}};
const listeners={},overlays=[],active=new Set(),container=new Element('div');
container.addEventListener=(type,fn,capture)=>{assert.equal(capture,true);container.capture=fn};
container.removeEventListener=()=>{};
const panes=new Map([['popupPane',{style:{}}]]);const map={setView(){return this},createPane(name){const pane={style:{}};panes.set(name,pane);return pane},getPane:name=>panes.get(name),getContainer:()=>container,hasLayer:l=>active.has(l),getZoom:()=>18,getBounds:()=>({pad(){return this},getWest:()=>0,getEast:()=>.03,getSouth:()=>0,getNorth:()=>.03}),on:(name,fn)=>{(listeners[name]??=[]).push(fn)},off(){},mouseEventToLatLng:e=>({lat:e.y,lng:e.x}),latLngToContainerPoint:p=>({add:()=>p}),containerPointToLatLng:p=>({lat:p[0]+.0001,lng:p[1]+.0001}),dragging:{moved:()=>false},fitBounds(){},closePopup(){},boxZoom:{moved:()=>false}};
let lastPopup=null,lastSvg=null,stopped=0,isolated=0;
function group(items=[],kind='group'){
 const events={};return {items,kind,on:(names,fn)=>{for(const n of names.split(' '))events[n]=fn;return this},addTo(target){if(target===map)active.add(this);else target.items.push(this);events.add?.();return this},clearLayers(){items.length=0;return this},eachLayer(fn){items.forEach(fn)},getBounds(){return map.getBounds()}};
}
const L={
 DomEvent:{stopPropagation(){stopped++},disableClickPropagation(){isolated++},disableScrollPropagation(){}},
 map:()=>map,tileLayer:()=>group(),canvas:()=>({kind:'canvas'}),svg:()=>({kind:'svg'}),control:{layers:()=>({addTo(){return this},addOverlay(l,label){overlays.push({l,label})}})},
 geoJSON(features,options){const items=features.map(f=>{const l={feature:f,events:{},on(n,fn){this.events[n]=fn;return this},bindTooltip(){return this},bindPopup(){return this},setStyle(v){this.style=v},setRadius(v){this.radius=v},getLatLng(){return {lat:.002,lng:.002}},getBounds(){return {getCenter:()=>({lat:.002,lng:.002})}}};options.onEachFeature?.(f,l);return l});const g=group(items,options.renderer?.kind||'geojson');if(g.kind==='svg')lastSvg=g;return g},
 layerGroup:()=>group(),popup:()=>({setLatLng(p){this.position=p;return this},setContent(root){this.root=root;return this},openOn(){lastPopup=this;active.add(this);for(const cb of listeners.popupopen||[])cb({popup:this});return this},update(){}}),rectangle:()=>group()
};
const polygon={type:'Polygon',coordinates:[[[.001,.001],[.003,.001],[.003,.003],[.001,.003],[.001,.001]]]};
const raw={metadata:{importedAt:'test'},features:[{id:'way/1',geometry:polygon,properties:{categories:['building','shop'],tags:{name:'Sklep w budynku'}}},{id:'node/2',geometry:{type:'Point',coordinates:[.02,.02]},properties:{categories:['building'],tags:{}}},{id:'node/3',geometry:{type:'Point',coordinates:[.002,.002]},properties:{categories:['shop'],tags:{name:'Kiosk'}}},{id:'node/4',geometry:{type:'Point',coordinates:[.025,.025]},properties:{categories:['workplace'],tags:{name:'Fabryka'}}},{id:'node/5',geometry:{type:'Point',coordinates:[.027,.027]},properties:{categories:['office'],tags:{name:'Sąd Rejonowy'}}}]};
const pop={metadata:{year:2021,population:5,model_population:5,corrected_buildings:1,weights:{yes:1},densities:{x:1}},features:[{id:'way/1',geometry:polygon,properties:{residents:5,manual:true,manual_residents:true,estimated_residents:3,levels:2,estimated_levels:2,kind:'yes',area:10,municipality:'x',tags:{building:'yes'}}}]};
const work={features:[{id:'way/1',geometry:{type:'Point',coordinates:[.002,.002]},properties:{name:'Sklep w budynku',employees:12,shifts:['08:00'],source:'OSM estimate',kind:'shop'}},{id:'node/3',geometry:{type:'Point',coordinates:[.002,.002]},properties:{name:'Kiosk',employees:2,shifts:['08:00'],source:'OSM estimate',kind:'shop'}},{id:'node/4',geometry:{type:'Point',coordinates:[.025,.025]},properties:{name:'Fabryka',employees:78,shifts:['06:00','14:00'],source:'OSM estimate',kind:'industrial'}}]};
let post=null,workPost=null,invalidated=0;
const fetch=async (url,options={})=>{let data;
 if(url==='/session-status.php')data={logged_in:true,csrf:'test'};
 else if(url==='/api/walbrzych.php')data=raw;
 else if(url==='/api/admin-boundaries.php')data={features:[]};
 else if(url==='/api/population.php'&&options.method==='POST'){post=JSON.parse(options.body);assert.equal(options.headers['X-CSRF-Token'],'test');data={ok:true,residents:7,manual:true,manual_residents:true,levels:2,kind:'yes',model_population:7,corrected_buildings:1}}
 else if(url==='/api/population.php')data=pop;
 else if(url==='/api/workplaces.php'&&options.method==='POST'){workPost=JSON.parse(options.body);assert.equal(options.headers['X-CSRF-Token'],'test');assert.equal(options.headers['X-Requested-With'],'WorkplaceEditor');data={ok:true,properties:{employees:workPost.employees,shifts:workPost.shifts,source:'Korekta ręczna'}};}
 else if(url==='/api/workplaces.php')data=work;else throw Error(url);
 return {ok:true,json:async()=>data};
};
const window={designerPoiStats:f=>{const el=new Element('p');el.textContent='Potoki generatora '+f.id;return el},designerBuildingStats:()=>{const p=new Element('p');p.textContent='Potoki testowe';return p},designerWorkDemandChanged:()=>invalidated++};
const context={document,window,L,fetch,URL,URLSearchParams,location:{origin:'https://test',search:''},buildingDemandModel:model,retailDemandModel:require('../www/simulation/retail-demand.js'),kindergartenDemandModel:{isKindergarten:()=>false},workDemandModel:{parseConfig:(shifts,counts,share)=>({shifts:shifts.split(', ').map(s=>s.trim()),shiftWorkers:null,transitShare:share===''?null:Number(share)})},publicOfficeModel:{territories:()=>({available:false}),targets:features=>features.filter(f=>f.id==='node/5').map(f=>({f,id:f.id,aliases:[]}))},console,requestAnimationFrame:fn=>fn(),setTimeout,clearTimeout};
vm.runInNewContext(inline,context);
const tick=()=>new Promise(r=>setTimeout(r,10));
const allElements=(el)=>[el,...el.children.filter(c=>c instanceof Element).flatMap(allElements)];
(async()=>{
 await tick();
 const buildings=overlays.filter(o=>/Budynki|Ludność – budynki/.test(o.label));assert.equal(buildings.length,1);assert.match(buildings[0].label,/Budynki i ludność \(2\)/);assert.equal(buildings[0].l.items.length,2);
 // Disabled layer must not inspect invisible footprints.
 container.capture({button:0,x:.002,y:.002,target:{closest:()=>null}});await tick();assert.equal(lastPopup,null);
 buildings[0].l.addTo(map);assert(lastSvg);assert.equal(lastSvg.items.length,2);
 // Real SVG handler uses the same inspector as the Canvas fallback.
 lastSvg.items[0].events.click({latlng:{lat:.002,lng:.002},originalEvent:{}});
 await tick();
 const el=allElements(lastPopup.root),count=el.find(x=>x.tagName==='input'&&x.max===100000);
 assert(count);assert.equal(count.value,5);assert(el.some(e=>e.textContent==='Potoki testowe'));
 count.value='7';count.oninput();el.find(e=>e.textContent==='Zapisz zmiany').onclick();await tick();
 assert.equal(post.id,'way/1');assert.equal(post.residents,7);assert.equal(invalidated,1);assert.equal(window.designerBuildingPopulation('way/1'),7);
 // The same popup contains employment and POI data, not just population.
 assert(el.some(e=>e.textContent==='Potoki generatora way/1'));
 const workCount=el.find(e=>e.tagName==='input'&&e.value===12);
 assert(workCount);workCount.value='19';await el.find(e=>e.textContent==='Zapisz korektę').onclick();
 assert.equal(workPost.id,'way/1');assert.equal(workPost.employees,19);assert.equal(invalidated,2);
 // A separately mapped shop inside the building has its own editing section.
 const contained=el.find(e=>e.tagName==='details'&&e.children.some(c=>c.textContent?.includes('Kiosk · zatrudnienie')));
 assert(contained);contained.open=true;contained.toggle();const containedEls=allElements(contained);
 assert(containedEls.some(e=>e.tagName==='input'&&e.value===2));assert(containedEls.some(e=>e.textContent==='Potoki generatora node/3'));
 // Workplace and shop layers open the shared inspector even when the building layer is off.
 const employment=overlays.find(o=>o.label==='Zatrudnienie');
 assert(employment);assert.equal(panes.get('employmentEditor').style.zIndex,'440');assert.equal(panes.get('buildingHitTargets').style.zIndex,'430');assert.equal(panes.get('officePois').style.zIndex,'435');assert.equal(panes.get('popupPane').style.zIndex,'1200');
 const demand=fs.readFileSync(require('node:path').join(__dirname,'../www/simulation/demand.js'),'utf8');
 const netZ=Number(demand.match(/netPane\.style\.zIndex='(\d+)'/)[1]),stopZ=Number(demand.match(/stopPane\.style\.zIndex='(\d+)'/)[1]);
 assert(Number(panes.get('employmentEditor').style.zIndex)<netZ&&netZ<stopZ);
 assert(Number(panes.get('buildingHitTargets').style.zIndex)<netZ);assert(Number(panes.get('officePois').style.zIndex)<netZ);
 assert.match(demand,/sioPane\.style\.pointerEvents='none';const sioRenderer=L\.svg/);assert.match(demand,/renderer:sioRenderer,className:'sio-school-hit-target'/);assert.match(demand,/missedPane\.style\.zIndex='420'/);
 const court=overlays.find(o=>o.label.startsWith('Urzędy i instytucje'));const before=stopped;court.l.items[0].events.click({latlng:{lat:.027,lng:.027},originalEvent:{}});await tick();assert.equal(stopped,before+1);assert(isolated>0);assert(allElements(lastPopup.root).some(e=>e.textContent==='Potoki generatora node/5'));
 employment.l.items[2].events.click({latlng:{lat:.025,lng:.025},originalEvent:{}});await tick();
 let factory=allElements(lastPopup.root);assert(factory.some(e=>e.tagName==='input'&&e.value===78));
 assert(factory.some(e=>e.textContent==='Potoki generatora node/4'));
 factory.find(e=>e.tagName==='input'&&e.value===78).value='83';await factory.find(e=>e.textContent==='Zapisz korektę').onclick();
 assert.equal(workPost.id,'node/4');assert.equal(workPost.employees,83);
 const shops=overlays.find(o=>o.label.startsWith('Sklepy'));
 shops.l.items[1].events.click({latlng:{lat:.002,lng:.002},originalEvent:{}});await tick();
 const kiosk=allElements(lastPopup.root);assert(kiosk.some(e=>e.tagName==='input'&&e.value===2));assert(kiosk.some(e=>e.tagName==='input'&&e.value===7));assert(kiosk.some(e=>e.textContent==='Potoki generatora node/3'));
 assert(window.designerOpenObjectById('way/1',[.002,.002]));await tick();
 assert(allElements(lastPopup.root).some(e=>e.tagName==='input'&&e.value===19));
 // Raw-only building remains inspectable but cannot be sent to the population API.
 container.capture({button:0,x:.02,y:.02,target:{closest:()=>null}});await tick();
 const rawEl=allElements(lastPopup.root);assert(rawEl.some(e=>e.textContent.includes('nie występuje w modelu ludności')));assert(!rawEl.some(e=>e.textContent==='Zapisz zmiany'));
 window.designerBuildingStats=()=>{throw Error('test diagnostics')};context.console={...console,error:()=>{}};
 lastSvg.items[0].events.click({latlng:{lat:.002,lng:.002},originalEvent:{}});await tick();
 const failure=allElements(lastPopup.root);assert(failure.some(e=>e.textContent==='Zapisz zmiany'));assert(failure.some(e=>e.textContent==='Zapisz korektę'));assert(failure.some(e=>e.textContent==='Nie można wyświetlić potoków: test diagnostics'));
 console.log('Unified object UI: buildings, shops, workplaces, distinct contained IDs, save and independent diagnostics failure OK');
})().catch(err=>{console.error(err);process.exitCode=1});
