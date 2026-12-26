// Exercise the real inline initializer without a live map or production data.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const model=require('../www/simulation/building-demand.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'../www/simulation/index.html'),'utf8');
const inline=html.split('<script>')[1].split('function studentOriginEditor')[0];
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.value='';this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 prepend(...nodes){this.children.unshift(...nodes)}
 after(){}
 replaceChildren(...nodes){this.children=nodes}
 checkValidity(){return true}
}
const elements=new Map(),document={createElement:t=>new Element(t),createTextNode:t=>t,getElementById:id=>{if(!elements.has(id))elements.set(id,new Element('div'));return elements.get(id)}};
const listeners={},overlays=[],active=new Set(),container=new Element('div');
container.addEventListener=(type,fn,capture)=>{assert.equal(capture,true);container.capture=fn};
container.removeEventListener=()=>{};
const map={setView(){return this},createPane(){return {style:{}}},getContainer:()=>container,hasLayer:l=>active.has(l),getZoom:()=>18,getBounds:()=>({pad(){return this},getWest:()=>0,getEast:()=>.03,getSouth:()=>0,getNorth:()=>.03}),on:(name,fn)=>{(listeners[name]??=[]).push(fn)},off(){},mouseEventToLatLng:e=>({lat:e.y,lng:e.x}),latLngToContainerPoint:p=>({add:()=>p}),containerPointToLatLng:p=>({lat:p[0]+.0001,lng:p[1]+.0001}),dragging:{moved:()=>false},fitBounds(){},closePopup(){},boxZoom:{moved:()=>false}};
let lastPopup=null,lastSvg=null;
function group(items=[],kind='group'){
 const events={};return {items,kind,on:(names,fn)=>{for(const n of names.split(' '))events[n]=fn;return this},addTo(target){if(target===map)active.add(this);else target.items.push(this);events.add?.();return this},clearLayers(){items.length=0;return this},eachLayer(fn){items.forEach(fn)},getBounds(){return map.getBounds()}};
}
const L={
 map:()=>map,tileLayer:()=>group(),canvas:()=>({kind:'canvas'}),svg:()=>({kind:'svg'}),control:{layers:()=>({addTo(){return this},addOverlay(l,label){overlays.push({l,label})}})},
 geoJSON(features,options){const items=features.map(f=>{const l={feature:f,events:{},on(n,fn){this.events[n]=fn;return this},bindTooltip(){return this},bindPopup(){return this},setStyle(v){this.style=v},getBounds(){return {getCenter:()=>({lat:.002,lng:.002})}}};options.onEachFeature?.(f,l);return l});const g=group(items,options.renderer?.kind||'geojson');if(g.kind==='svg')lastSvg=g;return g},
 layerGroup:()=>group(),popup:()=>({setLatLng(p){this.position=p;return this},setContent(root){this.root=root;return this},openOn(){lastPopup=this;active.add(this);for(const cb of listeners.popupopen||[])cb({popup:this});return this},update(){}}),rectangle:()=>group()
};
const polygon={type:'Polygon',coordinates:[[[.001,.001],[.003,.001],[.003,.003],[.001,.003],[.001,.001]]]};
const raw={metadata:{importedAt:'test'},features:[{id:'way/1',geometry:polygon,properties:{categories:['building'],tags:{name:'Dom'}}},{id:'node/2',geometry:{type:'Point',coordinates:[.02,.02]},properties:{categories:['building'],tags:{}}}]};
const pop={metadata:{year:2021,population:5,model_population:5,corrected_buildings:1,weights:{yes:1},densities:{x:1}},features:[{id:'way/1',geometry:polygon,properties:{residents:5,manual:true,manual_residents:true,estimated_residents:3,levels:2,estimated_levels:2,kind:'yes',area:10,municipality:'x',tags:{building:'yes'}}}]};
let post=null,invalidated=0;
const fetch=async (url,options={})=>{let data;
 if(url==='/session-status.php')data={logged_in:true,csrf:'test'};
 else if(url==='/api/walbrzych.php')data=raw;
 else if(url==='/api/admin-boundaries.php')data={features:[]};
 else if(url==='/api/population.php'&&options.method==='POST'){post=JSON.parse(options.body);assert.equal(options.headers['X-CSRF-Token'],'test');data={ok:true,residents:7,manual:true,manual_residents:true,levels:2,kind:'yes',model_population:7,corrected_buildings:1}}
 else if(url==='/api/population.php')data=pop;else throw Error(url);
 return {ok:true,json:async()=>data};
};
const window={designerBuildingStats:()=>{const p=new Element('p');p.textContent='Potoki testowe';return p},designerWorkDemandChanged:()=>invalidated++};
const context={document,window,L,fetch,URL,URLSearchParams,location:{origin:'https://test',search:''},buildingDemandModel:model,publicOfficeModel:{territories:()=>({available:false}),targets:()=>[]},console,requestAnimationFrame:fn=>fn(),setTimeout,clearTimeout};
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
 // Raw-only building remains inspectable but cannot be sent to the population API.
 container.capture({button:0,x:.02,y:.02,target:{closest:()=>null}});await tick();
 const rawEl=allElements(lastPopup.root);assert(rawEl.some(e=>e.textContent.includes('nie występuje w modelu ludności')));assert(!rawEl.some(e=>e.textContent==='Zapisz zmiany'));
 window.designerBuildingStats=()=>{throw Error('test diagnostics')};context.console={...console,error:()=>{}};
 lastSvg.items[0].events.click({latlng:{lat:.002,lng:.002},originalEvent:{}});await tick();
 const failure=allElements(lastPopup.root);assert(failure.some(e=>e.textContent==='Zapisz zmiany'));assert(failure.some(e=>e.textContent==='Nie można wyświetlić potoków: test diagnostics'));
 console.log('Unified building UI: popup, edit, save, raw-only and diagnostics failure OK');
})().catch(err=>{console.error(err);process.exitCode=1});
