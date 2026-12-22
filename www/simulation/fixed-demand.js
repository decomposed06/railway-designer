// Fixed-demand passenger-leg accounting: retain the baseline OD, walk and
// transfer decisions, then replace only interchangeable full legs with the
// capacity-constrained allocation returned by MILP. No route search is repeated.
const fixedDemandModel=(()=>{
 const STRIDE=9,SLAB=8192,EPS=1e-7;
 const cell=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
 function recorder(){
  const keys=[],ids=new Map(),kinds=[],kindIds=new Map(),slabs=[];
  let count=0;
  function add(key,alternative,n,transfer,kind,a,b){
   let id=ids.get(key);if(id===undefined){id=keys.length;keys.push(key);ids.set(key,id)}
   let k=kindIds.get(kind);if(k===undefined){k=kinds.length;kinds.push(kind);kindIds.set(kind,k)}
   const j=count%SLAB;if(!j){if((slabs.length+1)*SLAB*STRIDE*8>128*1048576)throw Error('Za dużo szczegółów wspólnych relacji w workerze');slabs.push(new Float64Array(SLAB*STRIDE))}
   slabs.at(-1).set([id,alternative,n,transfer?1:0,k,a[0],a[1],b[0],b[1]],j*STRIDE);count++
  }
  return {add,finish:()=>({keys,kinds,slabs,count})};
 }
 const mismatch=(message,expected,actual,context={})=>{const delta=actual-expected,e=Error(message+'; oczekiwano '+expected+', odtworzono '+actual+', różnica '+(Number.isFinite(delta)?delta.toFixed(6):'nie ustalono'));e.milpDiagnostic={message,expected,actual,delta,...context};return e};
 const close=(a,b)=>Math.abs(a-b)<=Math.max(1e-5,Math.max(Math.abs(a),Math.abs(b))*1e-8);
 function change(plan,meta,i,j,h,n,transfer,kind,a,b){
  if(!n)return;
  plan.dailyBoardings+=n;plan.stopCounts??={};
  (plan.stopCounts[i]??=[0,0])[0]+=n;(plan.stopCounts[j]??=[0,0])[1]+=n;
  const d=plan.diag;d[transfer?'transfer':'direct']+=n;d.purposes[kind]=(d.purposes[kind]||0)+n;
  const ak=cell(a),bk=cell(b),dk=[ak,bk,kind].join('|');let v=d.od.get(dk);
  if(!v||v.n<=0&&n>0){if(n< -EPS)throw Error('Brak bazowej relacji OD podczas rozdziału MILP');v={a,b,kind,i,j,n:0};d.od.set(dk,v)}
  v.n+=n;
  if(kind==='work')for(const k of new Set([ak,bk]))d.jobs.set(k,(d.jobs.get(k)||0)+n);
  const load=plan.loads[h*2+(meta.circular?0:i>j?1:0)];
  if(kind==='school'||kind==='work')d.protectedHours[h*2+(meta.circular?0:i>j?1:0)]+=n;
  if(kind==='school')d.schoolHours[h*2+(meta.circular?0:i>j?1:0)]+=n;
  if(meta.circular&&i>j){load[i]+=n;load[meta.length-1]-=n;load[0]+=n;load[j]-=n}
  else{load[Math.min(i,j)]+=n;load[Math.max(i,j)]-=n}
 }
 async function apply(result,input,solved,tick=async()=>{}){
  if(!Array.isArray(solved.allocations))throw Error('Solver nie zwrócił rozdziału wspólnych relacji; zaktualizuj serwer.');
  const groups=input.groups,byKey=new Map(),allocated=new Map(),seen=new Map();
  for(let i=0;i<groups.length;i++){
   const [h,n,alts]=groups[i];
   if(alts.length>1)byKey.set(h+'|'+alts.map(a=>a.join(',')).join(';'),i);
  }
  for(const [id,values] of solved.allocations){
   const g=groups[id];if(!Number.isInteger(id)||!g||g[2].length<2||allocated.has(id)||!Array.isArray(values)||values.length!==g[2].length||values.some(v=>!Number.isFinite(v)||v< -EPS))throw Error('Nieprawidłowy rozdział grupy MILP');
   const total=values.reduce((s,v)=>s+Math.max(0,v),0);
   if(!close(total,g[1])||!(total>0))throw mismatch('MILP zmienił popyt grupy relacji',g[1],total,{group:id,hour:g[0],alternatives:g[2]});
   allocated.set(id,values.map(v=>Math.max(0,v)/total));
  }
  if(allocated.size!==byKey.size)throw Error('Niepełny rozdział wspólnych relacji');
  const batches=result.flexibleBatches||[],totalRecords=batches.reduce((n,b)=>n+b.count,0);
  let processed=0;
  for(const batch of batches){
   const ids=batch.keys.map(k=>byKey.get(k));
   for(let z=0;z<batch.count;z++){
    const slab=batch.slabs[Math.floor(z/SLAB)],p=(z%SLAB)*STRIDE;
    const id=ids[slab[p]],alt=slab[p+1],n=slab[p+2],transfer=!!slab[p+3],kind=batch.kinds[slab[p+4]],a=[slab[p+5],slab[p+6]],b=[slab[p+7],slab[p+8]];
    const g=groups[id],shares=allocated.get(id);
    if(!g||!shares||!Number.isInteger(alt)||alt<0||alt>=shares.length||!(n>0)||!Number.isFinite(n))throw Error('Niespójny zapis bazowej relacji MILP');
    seen.set(id,(seen.get(id)||0)+n);
    for(let i=0;i<shares.length;i++){
     const delta=n*(shares[i]-(i===alt?1:0));if(!delta)continue;
     const [q,u,v]=g[2][i];change(result.plans[q],input.plans[q],u,v,g[0],delta,transfer,kind,a,b);
    }
    if(++processed%8192===0)await tick('Rozdział pasażerów MILP',processed,totalRecords);
   }
  }
  for(const id of allocated.keys())if(!close(seen.get(id)||0,groups[id][1]))throw mismatch('Niepełne odtworzenie wspólnej relacji MILP',groups[id][1],seen.get(id)||0,{group:id,hour:groups[id][0]});
  // Exact hourly boardings per direction, including exclusive legs. This is
  // needed for sparse service: net load differences alone undercount boardings.
  const directionBoardings=solved.lineBoardings.map(()=>[Array(24).fill(0),Array(24).fill(0)]);
  for(const [id,[h,n,alts]] of groups.entries()){
   const shares=alts.length===1?[1]:allocated.get(id);
   if(!shares)throw Error('Brak rozdziału przy liczeniu wsiadań kierunkowych');
   for(let j=0;j<alts.length;j++){
    const [p,i,k]=alts[j],meta=input.plans[p],d=meta.directionIndex??(meta.circular||i<k?0:1);
    directionBoardings[meta.line][d][h]+=n*shares[j];
   }
  }
  // Independently check all reconstructed stop and hourly occupancies against
  // the solver's predicted line peaks and boarding totals, before publishing.
  const peaks=solved.linePeaks.map(()=>0),boardings=solved.lineBoardings.map(()=>0);
  const directionProtected=solved.lineBoardings.map(()=>[Array(24).fill(0),Array(24).fill(0)]);
  const directionSchool=solved.lineBoardings.map(()=>[Array(24).fill(0),Array(24).fill(0)]);
  const clean=v=>{if(v< -1e-5)throw Error('Ujemna liczba pasażerów po rozdziale MILP');return Math.max(0,v)};
  for(let i=0;i<result.plans.length;i++){
   const p=result.plans[i],meta=input.plans[i],line=meta.line,d=p.diag;
   p.dailyBoardings=clean(p.dailyBoardings);boardings[line]+=p.dailyBoardings;
   d.direct=clean(d.direct);d.transfer=clean(d.transfer);
   if(!close(d.direct+d.transfer,p.dailyBoardings))throw mismatch('Niezgodna suma wejść po rozdziale MILP',p.dailyBoardings,d.direct+d.transfer,{line,plan:i});
   for(const k of Object.keys(d.purposes))d.purposes[k]=clean(d.purposes[k]);
   if(d.protectedHours?.length!==48||d.schoolHours?.length!==48)throw Error('Brak godzin dojazdów szkolnych i pracowniczych');
   let protectedTotal=0,schoolTotal=0;
   for(let h=0;h<24;h++)for(let dir=0;dir<2;dir++){
    const n=clean(d.protectedHours[h*2+dir]);protectedTotal+=n;
    directionProtected[line][meta.directionIndex??dir][h]+=n;
    const school=clean(d.schoolHours[h*2+dir]);schoolTotal+=school;directionSchool[line][meta.directionIndex??dir][h]+=school;
    if(school>n+1e-5)throw mismatch('Dojazdy szkolne przekraczają potok chroniony',n,school,{line,plan:i,hour:h,direction:dir});
   }
   const expectedProtected=(d.purposes.school||0)+(d.purposes.work||0);
   if(!close(schoolTotal,d.purposes.school||0))throw mismatch('Niezgodne godziny dojazdów szkolnych',d.purposes.school||0,schoolTotal,{line,plan:i});
   if(!close(protectedTotal,expectedProtected))throw mismatch('Niezgodne godziny dojazdów szkolnych i pracowniczych',expectedProtected,protectedTotal,{line,plan:i});

   for(const [k,v] of d.od){v.n=clean(v.n);if(!v.n)d.od.delete(k)}
   for(const [k,n] of d.jobs){const v=clean(n);if(v)d.jobs.set(k,v);else d.jobs.delete(k)}
   let on=0,off=0;for(const c of Object.values(p.stopCounts||{})){c[0]=clean(c[0]);c[1]=clean(c[1]);on+=c[0];off+=c[1]}
   if(!close(on,p.dailyBoardings))throw mismatch('Niezgodne wejścia MILP',p.dailyBoardings,on,{line,plan:i});if(!close(off,p.dailyBoardings))throw mismatch('Niezgodne wyjścia MILP',p.dailyBoardings,off,{line,plan:i});
   for(const load of p.loads){let sum=0;for(let j=0;j<load.length;j++){sum+=load[j];if(j<meta.length-1)peaks[line]=Math.max(peaks[line],clean(sum));else if(!close(sum,0))throw mismatch('Pasażerowie pozostali na końcu odcinka MILP',0,sum,{line,plan:i})}}
  }
  for(const [line,n] of peaks.entries())if(!close(n,solved.linePeaks[line]))throw mismatch('Niezgodny szczyt MILP',solved.linePeaks[line],n,{line});
  for(const [line,n] of boardings.entries()){
   if(!close(n,solved.lineBoardings[line]))throw mismatch('Niezgodne wsiadania linii MILP',solved.lineBoardings[line],n,{line});
   const directional=directionBoardings[line].flat().reduce((a,b)=>a+b,0);
   if(!close(n,directional))throw mismatch('Niezgodne wsiadania kierunkowe MILP',n,directional,{line});
   for(let dir=0;dir<2;dir++)for(let h=0;h<24;h++)if(directionProtected[line][dir][h]>directionBoardings[line][dir][h]+1e-5)throw mismatch('Dojazdy chronione przekraczają wsiadania',directionBoardings[line][dir][h],directionProtected[line][dir][h],{line,direction:dir,hour:h});
  }
  if(!close(boardings.reduce((n,v)=>n+v,0),solved.boardings))throw mismatch('Niezgodna suma wejść MILP',solved.boardings,boardings.reduce((n,v)=>n+v,0));
  await tick('Sprawdzono bilans pasażerów i napełnienia',totalRecords,totalRecords);
  result.flexibleBatches=null;
  return {peaks,boardings,directionBoardings,directionProtected,directionSchool,records:totalRecords};
 }
 // Exact baseline accounting, with the original alternative of every
 // flexible leg. Unlike allocation replay, this never changes any loads.
 function baselineAccounting(result,input,lineCount){
  const directionBoardings=Array.from({length:lineCount},()=>[Array(24).fill(0),Array(24).fill(0)]);
  const directionProtected=Array.from({length:lineCount},()=>[Array(24).fill(0),Array(24).fill(0)]);
  const directionSchool=Array.from({length:lineCount},()=>[Array(24).fill(0),Array(24).fill(0)]);
  const groupByKey=new Map(),seen=new Map(),planTotals=Array(input.plans.length).fill(0);
  function add(h,n,alt){
   const [p,i,j]=alt,meta=input.plans[p],d=meta.directionIndex??(meta.circular||i<j?0:1);
   if(!Number.isFinite(n)||n<0||!directionBoardings[meta.line]?.[d])throw Error('Nieprawidłowa relacja bazowa');
   directionBoardings[meta.line][d][h]+=n;planTotals[p]+=n;
  }
  for(const [h,n,alts] of input.groups){
   if(alts.length===1)add(h,n,alts[0]);
   else groupByKey.set(h+'|'+alts.map(a=>a.join(',')).join(';'),{h,n,alts});
  }
  for(const batch of result.flexibleBatches||[]){
   const groups=batch.keys.map(k=>groupByKey.get(k));
   for(let z=0;z<batch.count;z++){
    const slab=batch.slabs[Math.floor(z/SLAB)],p=(z%SLAB)*STRIDE;
    const g=groups[slab[p]],alt=g?.alts[slab[p+1]],n=slab[p+2];
    if(!alt||!Number.isFinite(n)||n<=0)throw Error('Niepełny zapis bazowej relacji');
    seen.set(g,(seen.get(g)||0)+n);add(g.h,n,alt);
   }
  }
  for(const g of groupByKey.values())if(!close(g.n,seen.get(g)||0))throw mismatch('Niepełny zapis bazowej relacji',g.n,seen.get(g)||0);
  for(const [i,p] of result.plans.entries()){
   const meta=input.plans[i],d=p.diag,line=meta.line;
   if(!close(planTotals[i],p.dailyBoardings))throw mismatch('Niezgodne wejścia bazowe',p.dailyBoardings,planTotals[i],{line,plan:i});
   if(d.protectedHours?.length!==48||d.schoolHours?.length!==48)throw Error('Brak godzin chronionych w przypisaniu bazowym');
   let protectedTotal=0,schoolTotal=0;
   for(let h=0;h<24;h++)for(let dir=0;dir<2;dir++){
    const protectedN=d.protectedHours[h*2+dir],school=d.schoolHours[h*2+dir],k=meta.directionIndex??dir;
    if(!Number.isFinite(protectedN)||!Number.isFinite(school)||school<0||protectedN<school-EPS)throw Error('Nieprawidłowe godziny chronione');
    directionProtected[line][k][h]+=protectedN;directionSchool[line][k][h]+=school;
    protectedTotal+=protectedN;schoolTotal+=school;
   }
   if(!close(protectedTotal,(d.purposes.school||0)+(d.purposes.work||0))||!close(schoolTotal,d.purposes.school||0))throw Error('Niezgodny bilans chronionego popytu bazowego');
  }
  for(let l=0;l<lineCount;l++)for(let d=0;d<2;d++)for(let h=0;h<24;h++){
   if(directionProtected[l][d][h]>directionBoardings[l][d][h]+EPS)throw Error('Popyt chroniony przekracza bazowe wsiadania');
  }
  return {directionBoardings,directionProtected,directionSchool};
 }
 return {recorder,apply,baselineAccounting};
})();
