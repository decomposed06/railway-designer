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
