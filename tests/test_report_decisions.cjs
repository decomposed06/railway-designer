const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const context=vm.createContext({console});
vm.runInContext(fs.readFileSync('www/simulation/service-periods.js','utf8'),context);
vm.runInContext(fs.readFileSync('www/simulation/report-decisions.js','utf8')+'\nglobalThis.model=reportDecisionModel',context);
const M=context.model, fleet={mini:{capacity:30,cost:.65},solo:{capacity:80,cost:1},articulated:{capacity:120,cost:1.35}};
const p=[[50,16],[50.01,16],[50.02,16],[50.03,16]],stops=p.map((p,i)=>({i,p,name:'Przystanek '+i,counts:[1,1]}));
function make(name,interval,type,segmentLoads,vehicleMode='auto',boarding=100){
 const delta=[segmentLoads[0],segmentLoads[1]-segmentLoads[0],segmentLoads[2]-segmentLoads[1],-segmentLoads[2],0];
 return {name,interval,type,vehicleMode,boarding,cycleKm:6,directions:[{dir:0,path:p,stops,loads:Array.from({length:24},(_,h)=>h===8?delta:[0,0,0,0,0])}]};
}
const lines=[make('A',60,'mini',[4,40,4]),make('B',15,'solo',[4,6,4]),make('C',640,'mini',[.2,.3,.2],'mini',3)];
const r=M.analyze(lines,{fleet,occupancy:75});
const a=r.decisions.find(x=>x.name==='A'),b=r.decisions.find(x=>x.name==='B'),c=r.decisions.find(x=>x.name==='C');
assert.equal(a.action,'add');assert(a.best.capacity>=40);
assert.equal(b.action,'reduce');assert(b.best.cost<b.current.cost);assert(b.best.capacity>=6);
assert.equal(c.action,'schedule');
const middle=r.corridors.find(x=>x.path.some(q=>q[0]===50.01)&&x.names.includes('A'));
assert(middle);assert(middle.capacity>=264);assert(middle.peak>0);
assert(r.tails.some(t=>t.name==='A'&&t.action==='tail'&&t.unshared===0));
const exclusive=M.analyze([lines[0]],{fleet,occupancy:75});assert(exclusive.tails.every(t=>t.action==='protect'));
const incomplete=M.analyze([{...lines[0],directions:[{...lines[0].directions[0],loads:[]}]},lines[1]],{fleet,occupancy:75});assert.equal(incomplete.decisions.find(x=>x.name==='B').action,'reduce');assert.equal(incomplete.decisions.find(x=>x.name==='A').action,'missing');assert.equal(incomplete.corridors.length,0);
const tight=M.analyze([make('X',60,'solo',[60,60,60])],{fleet,occupancy:75});assert.notEqual(tight.decisions[0].action,'add');
const m=M.hotspots({stale:false,accessLoss:{partial:100,noAccess:10},flows:[{a:p[0],b:p[1],n:6,reason:'origin'},{a:p[0],b:p[2],n:4,reason:'both'},{a:p[1],b:p[2],n:2,reason:'connection'}]});
assert.equal(m.access[0].n,10);assert.equal(m.access[1].n,4);assert.equal(m.connections[0].n,2);assert.equal(M.hotspots({stale:true,flows:[]}),null);
console.log('report decisions: overload, economical option, exact shared road, protected tail, missing loads and access hotspots OK');

// Absolute daily crossing counts, independent of capacity or vehicle selection.
const low=M.analyze([make('49',60,'solo',[0,4,11])],{fleet,occupancy:75}).lowDemand;
assert.equal(low.length,3);assert.equal(low.find(r=>r.band===0).daily,0);assert.equal(low.find(r=>r.band===5).daily,4);assert.equal(low.find(r=>r.band===20).daily,11);
const multi=make('50',60,'solo',[1,4,1]);
multi.directions[0].loads[9]=multi.directions[0].loads[8].slice();
const lowMulti=M.analyze([multi],{fleet,occupancy:75}).lowDemand;
assert.equal(lowMulti.find(r=>r.band===10).daily,8);assert.equal(lowMulti.find(r=>r.band===10).peak,4);
const merged=M.analyze([make('51',60,'solo',[2,3,4])],{fleet,occupancy:75}).lowDemand;
assert.equal(merged.length,1);assert.equal(merged[0].daily,4);assert.equal(merged[0].path.length,4);
assert.equal(incomplete.lowDemand.some(r=>r.name==='A'),false);
const corrupt=make('52',60,'solo',[0,0,0]);corrupt.directions[0].loads[0][0]=null;
assert.equal(M.analyze([corrupt],{fleet,occupancy:75}).lowDemand.length,0);
console.log('low demand: absolute daily crossings, empty sections, grouped sections, hourly peak, missing and corrupt data OK');
