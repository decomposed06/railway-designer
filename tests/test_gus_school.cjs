const assert=require('node:assert/strict'),m=require('../www/simulation/gus-school.js');
(async()=>{
 const A='0265011',B='0219011',C='0219021',D='0201011';
 const h1={p:[0,A],n:100},h2={p:[10,B],n:100},h3={p:[20,C],n:100};
 const primary={p:[1,B],id:'p',n:10,capacity:4,kind:'primary'},secondary={p:[11,B],id:'s',n:20,capacity:8,kind:'secondary'},local={p:[0,A],id:'l',n:20,kind:'primary'},local2={p:[2,A],id:'l2',n:20,kind:'secondary'};
 const budget=new Map([[h1,19],[h2,10],[h3,10]]),data={version:1,schoolYear:'2025/2026',suppressionBelow:3,flows:{primary:[[A,B,5],[A,D,3]],secondary:[[A,B,6],[C,B,5],[D,B,4]]}};
 const records=[];const r=await m.assign({data,budget,schools:[primary,secondary,local,local2],manual:[{h:h1,t:primary,n:1}],locate:p=>p[1],typeOf:t=>t.kind,distance:(a,b)=>Math.abs(a[0]-b[0]),emit:(h,t,n)=>records.push({h,t,n})});
 const p=r.relations.find(x=>x.kind==='primary'&&x.from===A&&x.to===B);assert.equal(p.assigned,5);assert.equal(p.manual,1);assert.equal(primary.capacity,0);
 const s=r.relations.find(x=>x.kind==='secondary'&&x.from===A&&x.to===B);assert.equal(s.assigned,6);
 assert.equal(secondary.capacity,0);assert.equal(r.externalOut,3);assert.equal(r.externalIn,4);
 assert(records.every(x=>x.n>0&&Number.isInteger(x.n)));assert.equal(records.reduce((n,x)=>n+x.n,0)+r.unassigned,39);
 assert(records.filter(x=>x.h===h1&&x.t===primary).every(x=>x.t.kind==='primary'));
 assert.equal(m.schoolType({name:'nieznana'},'secondaryMix',()=> 'unknown'),'secondary');
 const h={p:[0,A],n:50},t={p:[2,B],n:50,kind:'primary'},r2=await m.assign({data,budget:new Map([[h,10]]),schools:[t],locate:p=>p[1],typeOf:t=>t.kind,distance:()=>2,populationUnits:{[A]:{population:100}},emit:()=>{}});
 assert.equal(r2.relations.find(x=>x.kind==='primary'&&x.from===A).target,3);
 console.log('GUS school: observed OD, manual priority, finite capacity, coverage, external and balance OK');
})().catch(e=>{console.error(e);process.exitCode=1});
{
 const A='0265011';
 const t={id:'osm/1',name:'PSP nr 21',p:[0,A],n:1},duplicate={id:'osm/2',name:'SP 21',p:[.01,A],n:1},campus={id:'osm/3',name:'Zespół Szkół nr 5',p:[10,A],n:1};
 const schools=[t,duplicate,campus],registry=[
  {id:'1',municipality:A,name:'PUBLICZNA SZKOŁA PODSTAWOWA NR 21 IM. OLIMPIJCZYKÓW POLSKICH W WAŁBRZYCHU',kind:'primary',students:723,street:'Grodzka',house:'71'},
  {id:'2',municipality:A,name:'TECHNIKUM NR 1',parentName:'Zespół Szkół nr 5',kind:'secondary',students:300,street:'A',house:'2'},
  {id:'3',municipality:A,name:'BRANŻOWA SZKOŁA I STOPNIA NR 1',parentName:'Zespół Szkół nr 5',kind:'secondary',students:100,street:'A',house:'2'},
  {id:'4',municipality:A,name:'TECHNIKUM NR 9',kind:'secondary',students:123,street:'B',house:'3'}];
 const r=m.matchRegister({schools,registry,locate:p=>p[1],typeOf:t=>t===campus?'unknown':'primary',distance:(a,b)=>Math.abs(a[0]-b[0])});
 assert.equal(r.schools.length,2);assert.equal(r.schools.find(s=>s.id==='osm/1').capacity,723);assert.equal(r.schools.find(s=>s.id==='osm/3').capacity,400);
 assert.equal(r.report.unmatched.length,1);assert.equal(r.report.matchedStudents,1123);
 console.log('SIO register: school number, campus aggregation, duplicates, unmatched schools OK');
}
{
 const A='0219063',B='0219011',p=[50.982184,16.266446],j=[50.9882846,16.417674];
 const registry=[
  {id:'25130',municipality:A,locality:'Kostrza',street:'Stefana Żeromskiego',house:'22',name:'Szkoła Podstawowa im. Jana Pawła II',kind:'primary',students:85},
  {id:'122365',municipality:A,locality:'Jaroszów',street:'',house:'98',name:'Szkoła Podstawowa im. Janusza Korczaka',kind:'primary',students:179},
  {id:'3',municipality:A,name:'Inna szkoła',kind:'primary',students:30,position:[51.2,16.2]},
  {id:'4',municipality:B,name:'Poza zakresem',kind:'primary',students:20,position:[50.1,16.2]},
 ];
 const distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 const opts={registry,municipalities:[A],locate:x=>x[0]>51?B:A,typeOf:()=> 'unknown',distance};
 const result=m.matchRegister({...opts,schools:[{p:j,id:'osm/j',name:'school',n:1}]});
 assert.equal(result.schools.find(s=>s.id==='sio/25130').capacity,85);
 assert.equal(result.schools.find(s=>s.id==='osm/j').capacity,179);
 assert.equal(result.report.added.length,1);assert.equal(result.report.unmatched.length,1);
 const existing=m.matchRegister({...opts,schools:[{p,id:'osm/k',name:'Szkoła Podstawowa im. Jana Pawła II',n:1}]});
 assert.equal(existing.schools.find(s=>s.id==='osm/k').capacity,85);
 assert(!existing.schools.some(s=>s.id==='sio/25130'));
 const ambiguous=m.matchRegister({...opts,schools:[{p,id:'osm/other',name:'Inne liceum',n:1}]});
 assert.equal(ambiguous.schools.find(s=>s.id==='sio/25130').capacity,85);
 assert(!ambiguous.schools.some(s=>s.id==='osm/other'));
 assert.equal(ambiguous.report.recovered.length,1);
 console.log('SIO geocoded schools: Kostrza, Jaroszów, existing targets, territorial filtering OK');
}
{
 const registry=[
  {id:'25130',municipality:'0219063',locality:'Kostrza',street:'ul. Stefana Żeromskiego',house:'22',name:'SP Kostrza',kind:'primary',students:85},
  {id:'52969',municipality:'0219072',locality:'Mokrzeszów',street:'',house:'23A',name:'SP Mokrzeszów',kind:'primary',students:116},
  {id:'104455',municipality:'0219072',locality:'Mokrzeszów',street:'',house:'111',name:'Technikum',kind:'secondary',students:162},
  {id:'104456',municipality:'0219072',locality:'Mokrzeszów',street:'',house:'111',name:'Branżowa',kind:'secondary',students:26}
 ];
 const fresh=m.mapSchools({registry});assert.equal(fresh.length,3);assert.equal(fresh.flatMap(s=>s.records).length,4);assert(fresh.every(s=>s.records.every(r=>!r.matched)));
 const report={matched:[{id:'osm/1',name:'Zespół szkół',rspoIds:['104455','104456'],students:188,kind:'secondary'}],unmatched:[{id:'25130',reason:'niejednoznaczny obiekt'}]};
 const diagnostics={'osm/1':{position:[50.849255,16.368871]}};
 const sites=m.mapSchools({registry,report,diagnostics});assert.equal(sites.find(s=>s.records.length===2).records.filter(r=>r.matched).length,2);assert.equal(sites.find(s=>s.records[0].id==='25130').records[0].reason,'niejednoznaczny obiekt');
 assert.equal(m.mapSchools({registry,report,diagnostics,inScope:r=>r.locality==='Mokrzeszów'}).length,2);
 assert.equal(m.mapSchools({report,diagnostics}).length,1);
 console.log('SIO map: visible before assignment, campus grouping, matched and unresolved school status OK');
}
{
 const A='0219072',p=[50.848634,16.370931],q=[50.849255,16.368871],o={lat:50.85,lon:16.37,radius:1,count:20},legacy={...o,count:10};
 const registry=[
  {id:'52969',municipality:A,locality:'Mokrzeszów',street:'',house:'23A',name:'Szkoła podstawowa w Mokrzeszowie',kind:'primary',students:116},
  {id:'104455',municipality:A,locality:'Mokrzeszów',street:'',house:'111',name:'Technikum',kind:'secondary',students:162},
  {id:'104456',municipality:A,locality:'Mokrzeszów',street:'',house:'111',name:'Szkoła branżowa',kind:'secondary',students:26}
 ];
 const distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 const schools=[{id:'osm/ambiguous',p,name:'Ogólny obiekt oświatowy',n:1,kind:'unknown'},{id:'osm/t',p:q,name:'Technikum',n:1,kind:'secondary',capacity:200,studentOrigins:[legacy]}];
 const opts={schools,registry,municipalities:[A],locate:()=>A,typeOf:t=>t.kind||t.schoolType||'unknown',distance};
 const before=m.matchRegister(opts);
 assert.equal(before.report.matchedStudents,304);assert.equal(before.report.unmatched.length,0);
 assert.equal(before.schools.find(s=>s.id==='osm/t').studentOrigins[0].count,10);
 assert(!before.schools.some(s=>s.id==='osm/ambiguous'));
 const corrected=m.matchRegister({...opts,originOverrides:{52969:[o],104455:[{...o,count:999}]}});
 assert.equal(corrected.report.matchedStudents,304);
 assert.equal(corrected.schools.find(s=>s.rspoIds?.includes('52969')).studentOrigins[0].count,20);
 assert.equal(corrected.schools.find(s=>s.rspoIds?.includes('104455')).studentOrigins[0].count,162);
 assert.equal(corrected.schools.reduce((n,s)=>n+(s.registryStudents||0),0),304);
 assert.deepEqual(m.normalizeOrigins({52969:[],1:[{...o,count:-1}]}),{52969:[]});
 const cleared=m.matchRegister({...opts,originOverrides:{104455:[]}});
 assert.deepEqual(cleared.schools.find(s=>s.rspoIds?.includes('104455')).studentOrigins,[]);
 console.log('SIO authority: ambiguous OSM recovery, no estimated duplicates, stable RSPO origins, legacy priority and bounded corrections OK');
}
{
 const A='0219063',p=[50.982184,16.266446],o={lat:50.98,lon:16.26,radius:1,count:20},registry=[{id:'25130',municipality:A,locality:'Kostrza',street:'Stefana Żeromskiego',house:'22',name:'Szkoła podstawowa Kostrza',kind:'primary',students:85}];
 const res=m.matchRegister({schools:[{id:'manual/k',p,name:'Ręcznie dodana szkoła',capacity:95,studentOrigins:[o],kind:'unknown'}],registry,municipalities:[A],locate:()=>A,typeOf:t=>t.kind||'primary',distance:(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)});
 assert.equal(res.schools.length,1);assert.equal(res.schools[0].id,'manual/k');assert.equal(res.schools[0].capacity,85);assert.equal(res.schools[0].studentOrigins[0].count,20);
}
