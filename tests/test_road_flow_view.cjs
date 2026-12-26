const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('www/simulation/demand.js','utf8');
const start=source.indexOf('function busRoadFactor('),end=source.indexOf('\n}',source.indexOf('return {assign,route,preferredPoints,',start))+2;
assert(start>=0&&end>start,'Extract production road graph');
const viewStart=source.indexOf('async function ensureRoadFlowGraph('),viewEnd=source.indexOf('function draw(){',viewStart);
assert(viewStart>=0&&viewEnd>viewStart);
const a=[50,16],b=[50,16.002],c=[50,16.004],off=[51,15];
const features=[{geometry:{type:'LineString',coordinates:[a,b,c].map(p=>[p[1],p[0]])},properties:{categories:['road'],tags:{highway:'residential'}}}];
const flows=[{a,b:c,n:12,kind:'work',hour:7},{a:c,b:a,n:8,kind:'work',hour:7},{a:off,b:a,n:3,kind:'work',hour:7}];
const drawn=[],info={textContent:''},roadMode={checked:true},min={value:1};
const ctx=vm.createContext({networkPerformance:require('../www/simulation/network-performance.js'),setTimeout,Date,console,osmDataReady:Promise.resolve({features}),info,roadMode,min,drawn,
 L:{polyline:(path,options)=>({addTo:()=>drawn.push({path,options})})},layer:{},canvas:{},fetch:async()=>{throw Error('unexpected refetch')}});
vm.runInContext(`
const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)];
const key=p=>cell(p).join(',');
function dist(a,b){return Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}
${source.slice(start,end)}
let roadGraph=null,roadGraphPending=null,roadDisplayCache=null,drawVersion=1,flows=[],bounds=null,manualFocus=null,manualPoiFocus=null;
const filter={value:'all'},allDay={checked:true},hour={value:7},direction={value:'both'};
${source.slice(viewStart,viewEnd)}
this.setFlows=f=>flows=f;this.newVersion=()=>++drawVersion;this.getGraph=()=>roadGraph;this.getCache=()=>roadDisplayCache;
this.clearGraph=()=>{roadGraph=null;roadDisplayCache=null};
`,ctx);
(async()=>{
 const graph=ctx.demandRoadGraph(features);
 assert.equal(graph.edgeCount,2);
 const expected=graph.assign(flows),ticks=[];
 const result=await graph.assignAsync(flows,{budgetMs:0,onProgress:p=>ticks.push(p)});
 const normalize=o=>JSON.parse(JSON.stringify(o.segments));
 assert.deepEqual(normalize(result),normalize(expected));
 assert.equal(result.missed,3); assert.equal(result.segments.length,2);
 assert(result.segments.every(s=>s.n===20));
 assert(ticks.some(t=>t.phase==='routes'));
 let cancel=false;
 assert.equal(await graph.assignAsync(flows,{budgetMs:0,onProgress:()=>{cancel=true},cancelled:()=>cancel}),null);
 // Restored OD snapshot starts with no graph. The view must load roads and
 // draw the exact same road segments, not straight OD chords.
 ctx.setFlows(flows);assert.equal(ctx.getGraph(),null);
 await ctx.drawRoadFlows(flows,23,1);
 assert.equal(drawn.length,2);assert(ctx.getGraph());assert.match(info.textContent,/2 odcinków/);assert.match(info.textContent,/bez połączenia: 3/);
 const cached=ctx.getCache();drawn.length=0;min.value=21;
 await ctx.drawRoadFlows(flows,23,ctx.newVersion());assert.equal(ctx.getCache(),cached);assert.equal(drawn.length,0);
 min.value=1;const next=ctx.newVersion();const pending=ctx.drawRoadFlows(flows,23,next);roadMode.checked=false;ctx.newVersion();await pending;assert.equal(drawn.length,0);
 roadMode.checked=true;ctx.clearGraph();ctx.osmDataReady=Promise.reject(Error('offline'));ctx.osmDataReady.catch(()=>{});ctx.fetch=async()=>({ok:false,status:503});
 await ctx.drawRoadFlows(flows,23,ctx.newVersion());assert.match(info.textContent,/OSM HTTP 503/);assert.equal(drawn.length,0);
 ctx.osmDataReady=Promise.resolve({features});await ctx.drawRoadFlows(flows,23,ctx.newVersion());assert.equal(drawn.length,2);
 console.log('Road flow view: restored snapshots, real road segments, progress, cache, cancellation and retry OK');
})().catch(err=>{console.error(err);process.exitCode=1});
