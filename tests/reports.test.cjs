const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx=vm.createContext({});
const run=s=>vm.runInContext(s,ctx);

run(fs.readFileSync(path.join(__dirname,'../www/simulation/reports.js'),'utf8'));
// Production demand.js defines these inside a private IIFE, not globally.
run(`const {rptNetworkStops,rptDirectionData,rptSegmentLoads,rptLinePeak,rptCompare}=(()=>{
 const stopKey=p=>p.map(x=>x.toFixed(5)).join(','),lineStops=l=>l.stops,currentDirections=l=>l.directionVariants||null;
 return createSimulationReports({stopKey,lineStops,currentDirections});
})();`);
assert.equal(run('typeof currentDirections'),'undefined');
const a=[50,16],b=[50.01,16],c=[50.02,16],b2=[50.012,16.002];
const load=(n,arr)=>Array.from({length:48},(_,h)=>h===n?arr:[0,0,0,0]);
const make=()=>({
 name:'17',path:[a,b,c],stops:[0,1,2],stopNames:{0:'A',1:'B',2:'C'},
 directionStopNames:{'50.00000,16.00000':'A','50.01000,16.00000':'B','50.02000,16.00000':'C','50.01200,16.00200':'B powrót'},
 directionVariants:[{path:[a,b,c],stopPositions:[a,b,c]},{path:[c,b2,a],stopPositions:[c,b2,a]}],
 directionResults:[{loads:load(16,[20,10,-30,0]),stopCounts:{0:[20,0],1:[10,0],2:[0,30]}},{loads:load(34,[40,20,-60,0]),stopCounts:{0:[40,0],1:[20,0],2:[0,60]}}]
});
test('peak resolves exact return-direction stop pair and geometry rather than projected index',()=>{
 ctx.l=make();const peak=run('rptLinePeak(l)');assert.equal(peak.n,60);assert.equal(peak.h,17);assert.equal(peak.dir,1);assert.equal(peak.a.name,'B powrót');assert.equal(peak.b.name,'A');assert.deepEqual(JSON.parse(JSON.stringify(peak.path)),[b2,a]);
});
test('network stop report includes separate reverse-direction stop and does not double-count',()=>{
 ctx.l=make();const result=run('[...rptNetworkStops([l]).values()]');assert.equal(result.length,4);assert.equal(result.reduce((n,r)=>n+r.boarding,0),90);assert.equal(result.reduce((n,r)=>n+r.alighting,0),90);assert.equal(result.find(r=>r.name==='B powrót').boarding,20);
});
test('legacy reverse load is reversed per edge, not by indexing projected stop positions',()=>{
 ctx.l={name:'L',path:[a,b,c],stops:[0,1,2],stopNames:{0:'A',1:'B',2:'C'},loads:load(15,[5,10,-15,0]),stopCounts:{0:[2,0],1:[0,1],2:[0,1]}};
 const p=run('rptLinePeak(l)');assert.equal(p.n,15);assert.equal(p.dir,1);assert.equal(p.a.name,'C');assert.equal(p.b.name,'B');
 assert.equal(run('[...rptNetworkStops([l]).values()].reduce((n,r)=>n+r.boarding,0)'),2);
});
test('unknown directional counts and absent profiles stay unknown instead of reporting zeros',()=>{
 ctx.l=make();delete ctx.l.directionResults[1];const p=run('rptSegmentLoads(l,rptDirectionData(l)[1],17)');assert.equal(p,null);
 assert.equal(run('[...rptNetworkStops([l]).values()].find(x=>x.name==="B powrót").known'),false);
});
test('numeric sorting keeps missing observations last in either direction',()=>{
 assert.equal(run('rptCompare(null,5,-1)'),1);assert.equal(run('rptCompare(100,20,-1)'),-80);assert.equal(run('rptCompare("17","43",1)'),-1);
});
test('duplicate snapped stop positions are deduplicated exactly as in assignment worker',()=>{
 ctx.l=make();ctx.l.directionVariants[1].stopPositions=[c,b2,b2,a];
 const d=run('rptDirectionData(l)[1]');assert.equal(d.stops.length,3);assert.equal(d.hasGeometry,true);
 assert.equal(run('rptLinePeak(l).n'),60);assert.equal(run('[...rptNetworkStops([l]).values()].reduce((n,r)=>n+r.boarding,0)'),90);
});
