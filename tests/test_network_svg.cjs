const assert=require('node:assert/strict');
const {build,classify}=require('../www/simulation/network-svg.js');
const p=(x,y)=>[50.8+y*.00018,16.3+x*.00025];
const names=['Aleja & Dworzec','Szczawno-Zdrój – Długa','Wysockiego <centrum>','Plac Grunwaldzki'];
const route=(name,color,path,stops=path)=>({name,color,paths:[{path,stops:stops.map((p,i)=>({p,name:names[i%names.length],terminal:i===0||i===stops.length-1}))},{path:[...path].reverse(),stops:stops.map((p,i)=>({p,name:names[i%names.length]}))}],interval:15,km:4,buses:2,vehicle:'solo',relation:'Dworzec – Centrum'});
const feature=(id,tags,type,coordinates)=>({id,properties:{tags},geometry:{type,coordinates}});
const lonlat=p=>[p[1],p[0]];
const ring=[p(-3,-3),p(20,-3),p(20,25),p(-3,25),p(-3,-3)].map(lonlat);
const topography=[
 feature('forest',{natural:'wood'},'Polygon',[ring]),feature('water',{natural:'water'},'MultiPolygon',[[ring]]),
 feature('rail',{railway:'rail'},'LineString',[p(-2,3),p(22,3)].map(lonlat)),
 feature('river',{waterway:'river'},'LineString',[p(4,-2),p(4,22)].map(lonlat))
];
const features=[
 feature('road',{highway:'primary'},'LineString',[p(-3,3),p(20,3)].map(lonlat)),
 feature('building',{building:'yes'},'Polygon',[[p(1,1),p(2,1),p(2,2),p(1,2),p(1,1)].map(lonlat)]),
 feature('town',{place:'town',name:'Świebodzice'},'Point',lonlat(p(7,7))),
 feature('sameForest',{landuse:'forest'},'Polygon',[ring]),
];
const l1=route('147','#dc2626',[p(0,0),p(5,5),p(10,10),p(12,15)]),
 l2=route('20','#2563eb',[p(0,0),p(5,5),p(10,10),p(20,15)]);
const dense={name:'9',color:'#15803d',paths:[{path:Array.from({length:110},(_,i)=>p(8+(i%11)*.055,8+Math.floor(i/11)*.055)),stops:Array.from({length:110},(_,i)=>({p:p(8+(i%11)*.055,8+Math.floor(i/11)*.055),name:'Bardzo długa nazwa przystanku '+i}))}],interval:10,km:3,buses:1,relation:'Bardzo długa nazwa przystanku – Dworzec'};
const result=build({lines:[l1,l2,dense],features,topography});
assert.equal(result.stats.lines,3);
assert(result.stats.stops>5);
assert.equal(result.stats.stopNames,result.stats.mapNames+result.stats.indexNames);
assert(result.svg.includes('Aleja &amp; Dworzec'));
assert(result.svg.includes('Wysockiego &lt;centrum&gt;'));
for(const k of ['forest','water','rail','waterway','major','building'])assert(result.stats.topography[k]>0,k);
for(const label of result.placements)assert(label.box.every(Number.isFinite));
for(let i=0;i<result.placements.length;i++)for(let j=i+1;j<result.placements.length;j++){
 const a=result.placements[i].box,b=result.placements[j].box;
 assert(!(a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]),'overlap: '+result.placements[i].name+' vs '+result.placements[j].name);
}
assert.equal(classify({landuse:'forest'}),'forest');
assert.throws(()=>build({lines:[]}),/Brak geometrii/);
const plain=build({lines:[l1]});
assert.equal(plain.stats.stopNames,4);
assert.equal(plain.stats.mapNames,4);
assert.equal(plain.stats.indexNames,0);
assert(!plain.svg.includes('NaN'));
console.log('network SVG: shared stops, topology layers, escaped names, dense collision-free labels, no-data export OK',result.stats);

// A line which only passes through a terminus must not appear in its card.
// Opposing directions at the same stop must not duplicate the line number.
const t=[p(0,0),p(5,5),p(10,10)];
const through=route('20','#2563eb',t),ending=route('147','#dc2626',t.slice(0,2));
const loop={name:'L',color:'#15803d',paths:[{path:[t[1],t[2],t[1]],stops:[{p:t[1],name:names[1],terminal:true},{p:t[2],name:names[2]},{p:t[1],name:names[1],terminal:true}]}]};
const termini=build({lines:[through,ending,loop]});
assert.equal(termini.stats.terminalGroups,3);
assert.equal(termini.stats.mapTerminals,3);
assert.equal(termini.stats.indexTerminals,0);
const groups=[...termini.svg.matchAll(/data-terminal-lines="([^"]+)"/g)].map(m=>m[1]).sort();
assert.deepEqual(groups,['147,L','20','20,147'].sort());
assert(termini.svg.includes('id="terminal-badges"'));
assert(termini.svg.includes('Koniec linii 147, L'));
assert(termini.svg.includes('Bahnschrift Condensed'));
assert(termini.svg.includes('font-stretch="condensed"'));
for(let i=0;i<termini.placements.length;i++)for(let j=i+1;j<termini.placements.length;j++){
 const a=termini.placements[i].box,b=termini.placements[j].box;
 assert(!(a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1]));
}
console.log('terminal badges: shared terminus, through-line exclusion, loop deduplication, condensed font and collision-free labels OK');
