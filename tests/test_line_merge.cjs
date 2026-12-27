const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const model=require('../www/simulation/line-merge.js');
const p=x=>Array.isArray(x)?x:[50,x/100];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])*100;
const variant=(vertices,stops=vertices.map((_,i)=>i))=>{
 const path=vertices.map(p),stopPositions=stops.map(i=>path[i]);return {path,stops:stopPositions,stopPositions};
};
function source(name,vertices,stops,reverse=null,oneWay=false){
 const f=variant(vertices,stops);
 const variants=oneWay?[f]:[f,reverse||variant([...vertices].reverse(),stops.map(i=>vertices.length-1-i).reverse())];
 return {line:{name,path:f.path,interval:30,color:'#123456',tier:'secondary',stops,stopNames:Object.fromEntries(stops.map(i=>[i,'P'+vertices[i]]))},variants};
}
const key=p=>p.join(',');
const allStops=v=>new Set(v.stopPositions.map(key));
function assertContains(actual,expected){const set=allStops(actual);for(const stop of expected.stopPositions)assert(set.has(key(stop)),'missing '+key(stop))}
const noRoute=()=>null;
{
 const a=source('9',[1,2,3,4],[0,2,3]),b=source('43',[3,4,5,6],[0,1,2,3]),before=JSON.stringify([a,b]);
 const {line,stopCounts,connectorKm}=model.merge(a,b,{distance,route:noRoute});
 assert.equal(line.name,'9-43');assert.deepEqual(line.path,[1,2,3,4,5,6].map(p));
 assert.deepEqual(line.stops,[0,2,3,4,5]);assert.deepEqual(stopCounts,[5,5]);assert.equal(connectorKm,0);
 assert.equal(line.manualDirections,true);assert.equal(line.directionSource,JSON.stringify(line.path));
 assert.equal(line.stopNames[4],'P5');assert.equal(line.demand,null);assert.equal(line.directionVariants.length,2);
 for(let d=0;d<2;d++)for(const src of [a,b])assertContains(line.directionVariants[d],src.variants[d]);
 assert.equal(JSON.stringify([a,b]),before,'must not modify source lines');
}
{
 // Orient the first line towards the common terminal. Keep the actual separate carriageways.
 const a=source('1',[4,3,2],[0,1,2],variant([2,[50.001,.03],4]));
 const b=source('2',[4,5,6],[0,1,2],variant([6,[50.001,.05],4]));
 const {line}=model.merge(a,b,{distance,route:noRoute});
 assert.deepEqual(line.path,[p(2),[50.001,.03],p(4),p(5),p(6)]);
 assert.deepEqual(line.directionVariants[1].path,[p(6),[50.001,.05],p(4),p(3),p(2)]);
 assertContains(line.directionVariants[0],a.variants[1]);assertContains(line.directionVariants[0],b.variants[0]);
 assertContains(line.directionVariants[1],b.variants[1]);assertContains(line.directionVariants[1],a.variants[0]);
}
{
 const a=source('1',[1,2],[0,1]),b=source('2',[4,5],[0,1]);
 const connector=(a,b)=>({path:[a,p(3),b]});
 const result=model.merge(a,b,{distance,route:connector});
 assert.deepEqual(result.line.path,[1,2,3,4,5].map(p));assert.deepEqual(result.line.stops,[0,1,3,4]);
 assert(Math.abs(result.connectorKm-4)<1e-8);
 assert.throws(()=>model.merge(a,b,{distance,route:noRoute}),/Brak legalnego/);
 assert.throws(()=>model.merge(a,b,{distance,route:()=>({path:[p(99),p(100)]})}),/Brak legalnego/);
}
{
 const a=source('A',[1,2],[0,1],null,true),b=source('B',[2,3,1],[0,1,2],null,true);
 const {line}=model.merge(a,b,{distance,route:noRoute});
 assert(line.circular);assert(!line.oneWay);assert.deepEqual(line.stops,[0,1,2,3]);assert.equal(line.directionVariants.length,1);
}
{
 const a=source('1',[1,2],[0,1],null,true),b=source('2',[2,3],[0,1]);
 const {line,newReverse}=model.merge(a,b,{distance,route:(a,b)=>({path:[a,b]})});
 assert.equal(newReverse,'1');assert.equal(line.directionVariants.length,2);assert.deepEqual(line.path,[1,2,3].map(p));
 assert.deepEqual(line.directionVariants[1].path,[3,2,1].map(p));
 assert.throws(()=>model.merge(a,b,{distance,route:noRoute}),/kierunku powrotnego/);
}
{
 const a=source('1',[1,2],[0,1]),b=source('2',[2,3],[0,1]);
 b.variants[0].stopPositions=[p(2),p(99),p(3)];
 assert.throws(()=>model.merge(a,b,{distance,route:noRoute}),/Przystanek nie leży/);
}
// The actual UI handler is tested in isolation using a stubbed persistence layer.
const js=fs.readFileSync('www/simulation/demand.js','utf8');
const html=fs.readFileSync('www/simulation/index.html','utf8');
assert(html.indexOf('line-merge.js?v=1')<html.indexOf('demand.js?v=stop-merge-50m'));
assert(js.includes("mergeLink.textContent='Połącz z linią'"));
assert(!js.includes("addStopLink.textContent='Dodaj przystanek'"));
assert(js.includes('const select=async p=>{if(lineMergeState){await chooseLineMerge(line);return}'));
assert(js.includes('lineBadge.onclick=e=>{e.stopPropagation();if(lineMergeState){chooseLineMerge(line);return}'));
assert(js.includes('row.onclick=()=>{if(lineMergeState)chooseLineMerge(line)}'));
const ui=js.slice(js.indexOf('function lineMergeNotice('),js.indexOf('let activeEditor=null;'));
async function testUi({keep=false,decision=true,save=true}={}){
 const a=source('9',[1,2],[0,1]),b=source('43',[2,3],[0,1]);
 for(const x of [a,b]){x.line.manualDirections=true;x.line.directionVariants=x.variants}
 let alerts=[],writes=[],renders=0,confirmations=0;
 const el=()=>({disabled:false,hidden:false,textContent:'',scrollIntoView(){}});
 const ctx={lineMergeState:null,lines:[a.line,b.line],lineMergeBox:el(),lineMergeMessage:el(),lineMergeCancel:el(),generate:el(),recalcFreq:el(),slimButton:el(),newLine:el(),run:el(),undoOptimize:el(),netProgress:el(),netProgressText:el(),status:el(),minDemand:{value:12},activeEditor:null,optimizingAll:false,pendingNetworkSaves:0,serverRevision:1,serverReady:true,serverFailed:false,listDetails:{open:false},map:{closePopup(){}},document:{addEventListener(){}},requireEdit(){},alert:s=>alerts.push(s),renderNet(){renders++},netStage:async()=>{},cachedNetworkFeatures:async()=>features,directionGraph:{features:null,routeManual:()=>null},busGraph:null,demandRoadGraph:f=>({features:f,routeManual:()=>null}),synchronizeStops(){},lineStops:l=>l.stops,currentDirections:l=>l.directionVariants,savedForwardStopsMatch:()=>true,lineMergeModel:model,dist:distance,nameNetworkStops:async()=>{},persistNetwork:async next=>{writes.push(next);return save},assignmentGeometryCache:{},optimizationBackup:{}};
 const features=[];
 vm.createContext(ctx);
 vm.runInContext(ui,ctx);
 ctx.confirmLineMerge=async()=>{confirmations++;return decision?{keep}:null};
 ctx.beginLineMerge(a.line);
 assert.equal(ctx.lineMergeState.first,a.line);assert(ctx.listDetails.open);assert(!ctx.lineMergeBox.hidden);
 await ctx.chooseLineMerge(a.line);assert.equal(confirmations,0);assert.equal(writes.length,0);
 await ctx.chooseLineMerge(b.line);
 assert.equal(confirmations,1);assert.equal(writes.length,decision?1:0);
 assert.equal(ctx.lineMergeState,null);assert(ctx.lineMergeBox.hidden);assert(!ctx.generate.disabled);
 if(decision&&save){assert.equal(ctx.lines.length,keep?3:1);assert(ctx.lines.some(l=>l.name==='9-43'));assert.equal(ctx.minDemand.value,0);assert.equal(ctx.assignmentGeometryCache,null)}
 else {assert.equal(ctx.lines.length,2);assert.equal(ctx.lines[0],a.line)}
 if(decision&&!save)assert(alerts.some(s=>s.includes('Serwer nie potwierdził')));
 assert(renders>=2);
}
(async()=>{await testUi();await testUi({keep:true});await testUi({decision:false});await testUi({save:false});console.log('Line merge: overlap, all directional stops, legal connectors, circular/mixed routes, map/sidebar selection, confirmation and transactional save OK')})().catch(err=>{console.error(err);process.exitCode=1});
