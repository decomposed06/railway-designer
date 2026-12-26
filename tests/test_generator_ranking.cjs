
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const model=require('../www/simulation/generator-ranking.js'),building=require('../www/simulation/building-demand.js');
const a=[50,16],b=[50,16.01],c=[50,16.02],key=p=>p.join(','),share=f=>f.kind==='rail'?1:.2;
const records=[
 {a,b,n:50,kind:'work',poiId:'way/1'},
 {a:b,b:a,n:50,kind:'work',poiId:'way/1'},
 {a,b,n:10,kind:'shop',poiId:'way/1'},
 {a:b,b,n:20,kind:'shop',poiId:'way/1'},
 {a,b,n:30,kind:'rail',poiId:'node/3'},
 {a,b:c,n:25,kind:'school',poiId:'node/2'},
 {a,b:c,n:15,kind:'school',poiId:'node/20'},
 {a,b:c,n:5,kind:'school',poiId:'node/21'},
 {a,b:c,n:500,kind:'work',poiId:null},
 {a,b:c,n:7,kind:'clinic',poiId:'unknown'},
];
const diagnostics={'way/1':{name:'Galeria',position:b},'node/3':{name:'Dworzec',position:b},'node/2':{name:'Szkoła',position:c,aliases:['node/20','node/21']},'node/21':{name:'Inna szkoła',position:c}};
const data=model.aggregate(records,{diagnostics,share,key});
assert.equal(data.length,5);
const gallery=data.find(r=>r.id==='way/1'),school=data.find(r=>r.id==='node/2');
assert.equal(gallery.raw,130);assert.equal(gallery.potential,22);
assert.equal(school.raw,40);assert.equal(school.potential,8);assert.deepEqual(school.ids,['node/2','node/20']);
assert.equal(data.find(r=>r.id==='unknown').p,null);
assert.equal(model.rank(data)[0].id,'node/3');assert.equal(model.rank(data,{metric:'raw'})[0].id,'way/1');
assert.equal(model.rank(data,{kind:'shop'})[0].raw,30);
assert.equal(model.rank(data,{kind:'shop'})[0].potential,2);
assert.equal(model.rank(data,{query:'SZKOŁA'}).length,2);
assert.equal(data.reduce((n,r)=>n+r.raw,0),records.filter(f=>f.poiId!=null).reduce((n,f)=>n+f.n,0));
assert.equal(data.reduce((n,r)=>n+r.potential,0),records.filter(f=>f.poiId!=null&&key(f.a)!==key(f.b)).reduce((n,f)=>n+f.n*share(f),0));
// Test the actual map-click handler and its exact generator scope.
const src=fs.readFileSync('www/simulation/demand.js','utf8'),start=src.indexOf('function generatorMapPopup('),end=src.indexOf('function makeGeneratorRanking(',start);
assert(start>=0&&end>start);
const elem=tag=>({tag,style:{},children:[],append(...e){this.children.push(...e)}});
let popup,view,draws=0;
const ctx=vm.createContext({document:{createElement:elem},map:{setView(p,z){view={p,z}},closePopup(){}},L:{popup(){return {setLatLng(p){this.p=p;return this},setContent(e){popup=e;return this},openOn(){return this}}}},key,manualFocus:null,manualPoiFocus:null,clearManualFocus:{hidden:true},bounds:{},outline:{clearLayers(){}},allDay:{checked:false},filter:{value:'work'},draw(){draws++}});
vm.runInContext(src.slice(start,end),ctx);
ctx.generatorMapPopup(school,'school');assert.deepEqual(view.p,c);assert.equal(view.z,17);assert.equal(popup.children[0].textContent,'Szkoła');
popup.children.find(e=>e.tag==='button').onclick();
assert.equal(ctx.filter.value,'school');assert.equal(ctx.allDay.checked,true);assert.equal(draws,1);
assert.deepEqual(records.filter(f=>building.matches(f,{cell:ctx.manualFocus,ids:ctx.manualPoiFocus},key)).map(f=>f.poiId),['node/2','node/20']);
const html=fs.readFileSync('www/simulation/index.html','utf8'),reports=fs.readFileSync('www/simulation/reports.js','utf8');
assert(html.indexOf('generator-ranking.js?v=1')<html.indexOf('demand.js?v=object-flows-office-1'));
assert.match(src,/showAll\.textContent='Pokaż wszystkie'/);
assert.match(reports,/generatorRanking=all\.slice\(0,20\)/);
assert.match(reports,/r\.p\?rptPoint\(win,r\.p,r\.name/);
console.log('Generator ranking: totals, purposes, aliases, full list, top 20 report, exact map link OK');
