const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const restore=source.slice(source.indexOf('async function restoreMissedSnapshot(){'),source.indexOf('async function scheduleMissedRoad(){'));
const schedule=source.slice(source.indexOf('async function scheduleMissedRoad(){'),source.indexOf('function missedAtPoint('));
const order=[];
const p={version:1,signature:'current',flows:[{n:12,kind:'work'}]};
let saved=p,geo=false,draws=0,clear=0;
const context={lines:[{}],missedSnapshot:null,lastSavedMissed:null,missedFlows:null,missedRoadCache:null,missedDrawVersion:0,missedGraph:null,missedFeatures:null,missedInfo:{textContent:''},historicalMissedButton:{hidden:true},showHistoricalMissed:false,savedStatus:{textContent:''},demandRestorePending:true,recalcAssigning:false,
 readState:async k=>{assert.equal(k,'unserved');order.push('read');return saved},
 loadWalkingElevation:async()=>{order.push('NMT');geo=true},
 synchronizeStops:()=>order.push('stops'),
 matchesMissedSnapshot:q=>{order.push('signature');assert(geo,'must await NMT');return q.signature==='current'},
 missedLayer:{clearLayers(){clear++}},clearMissedFocus(){},missedPurpose:{value:'all'},map:{hasLayer:()=>true},
 cachedNetworkFeatures:async()=>[],demandRoadGraph:()=>({assign:()=>({missed:0,segments:[{n:12}]})}),
 paintMissedRoad(){draws++},setTimeout,console};
vm.createContext(context);vm.runInContext(restore+schedule,context);
(async()=>{
 await context.scheduleMissedRoad();
 assert.equal(clear,0,'do not clear layer during startup');
 assert.match(context.missedInfo.textContent,/Wczytywanie/);
 await context.restoreMissedSnapshot();
 assert.deepEqual(order,['read','NMT','stops','signature']);
 assert.equal(context.missedFlows,p.flows);
 assert.equal(context.lastSavedMissed,p);
 context.demandRestorePending=false;
 await context.scheduleMissedRoad();
 assert.equal(draws,1);
 assert.equal(context.missedRoadCache.total,12);
 context.recalcAssigning=true;await context.scheduleMissedRoad();
 assert.equal(draws,1);
 context.recalcAssigning=false;await context.scheduleMissedRoad();assert.equal(draws,2);
 saved={...p,signature:'old'};await context.restoreMissedSnapshot();assert.equal(context.missedFlows,null);
 await context.scheduleMissedRoad();assert.match(context.missedInfo.textContent,/Nie potwierdzono aktualności/);assert.equal(context.historicalMissedButton.hidden,false);context.showHistoricalMissed=true;await context.scheduleMissedRoad();assert.equal(context.missedRoadCache.historical,true);assert.equal(context.missedFlows,null,'historical display is not a current assignment');context.showHistoricalMissed=false;
 saved={...p,flows:[]};await context.restoreMissedSnapshot();assert.equal(context.missedFlows,saved.flows,'empty is a valid result');
 // Startup actually runs restoration after demand and before unblocking the layer.
 const tail=source.slice(source.indexOf('// Restore demand without eagerly constructing the road graphs.'));
 assert(tail.indexOf('poiCalculatedAt=saved.savedAt')<tail.indexOf('await restoreMissedSnapshot()'));
 assert(tail.indexOf('await restoreMissedSnapshot()')<tail.indexOf('demandRestorePending=false'));
 assert(source.includes('assignmentGeometryCache=null;if(map.hasLayer(missedLayer))scheduleMissedRoad();}'));
 const signature=source.slice(source.indexOf('function missedSignature(routes,'),source.indexOf('function missedPayload()'));
 const sc={directWalkMinutes:()=>10,workDemandVersion:3,poiCalculatedAt:'2026-12-20',modeShare:{value:'20'},dynamicShare:{checked:false},travellerShareModel:{VERSION:1},travellerWeights:()=>({work:1,student:2}),travellerComposition:()=>({}),generatorOverrides:{},walkingElevationVersion:'nmt',walkingAccessModel:()=>({points:[[0,100],[1200,0]]}),walkingChoiceWeight:()=>1,lineStops:l=>l.stops,currentDirections:l=>l.directionVariants};
 vm.createContext(sc);vm.runInContext(signature,sc);
 const line={name:'1',path:[[50,16],[50.1,16]],stops:[0,1],directionVariants:[{path:[[50,16],[50.1,16]],km:1,stopKm:[0,1],stops:[[50,16],[50.1,16]],stopPositions:[[50,16],[50.1,16]]}]};
 const v=line.directionVariants[0],reordered={...line,directionVariants:[{km:v.km,path:v.path,stops:v.stops,stopKm:v.stopKm,stopPositions:v.stopPositions}]};
 assert.notEqual(sc.missedSignature([line],'raw'),sc.missedSignature([reordered],'raw'));
 assert.equal(sc.missedSignature([line]),sc.missedSignature([reordered]));
 assert(sc.matchesMissedSnapshot({signature:sc.missedSignature([line],'raw')},[reordered]));
 assert(sc.matchesMissedSnapshot({signatureVersion:2,signature:sc.missedSignature([line])},[reordered]));
 assert(!sc.matchesMissedSnapshot({signatureVersion:2,signature:sc.missedSignature([line])},[{...reordered,name:'2'}]));
 console.log('Unserved restore: demand/NMT ordering, saved snapshots, empty and stale results, deferred repaint OK');
})().catch(e=>{console.error(e);process.exit(1)});
