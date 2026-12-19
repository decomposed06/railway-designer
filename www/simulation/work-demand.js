/* Work-trip model: integer shift quotas for an entire workplace, and modal
   share determined by residence (not residential density at the factory). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.workDemandModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=3;
 // A modal-share parameter, not a change to the generation of raw school trips.
 const DEFAULT_SCHOOL_SHARE_FACTOR=2;
 function schoolShareFactor(value){const n=Number(value);return Number.isFinite(n)&&n>=1.1&&n<=5?n:DEFAULT_SCHOOL_SHARE_FACTOR}
 function parseConfig(shiftsText,countsText,shareText,employees){
  const shifts=String(shiftsText).split(',').map(s=>s.trim());
  if(!shifts.length||shifts.length>24||new Set(shifts).size!==shifts.length||shifts.some(s=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)))throw Error('Podaj różne godziny zmian (HH:MM, oddzielone przecinkami).');
  let shiftWorkers=null;
  if(String(countsText).trim()){
   const parts=String(countsText).split(',').map(s=>s.trim());
   if(parts.some(s=>!/^\d+$/.test(s)))throw Error('Liczebności zmian muszą być liczbami całkowitymi.');
   shiftWorkers=parts.map(Number);
   if(shiftWorkers.length!==shifts.length||shiftWorkers.some(n=>!Number.isSafeInteger(n)||n>100000)||shiftWorkers.reduce((a,b)=>a+b,0)!==employees)throw Error('Podaj po jednej liczebności na zmianę; suma musi być równa liczbie pracowników.');
  }
  let transitShare=null;
  if(String(shareText).trim()){
   transitShare=Number(String(shareText).replace(',','.'));
   if(!Number.isFinite(transitShare)||transitShare<0||transitShare>100)throw Error('Udział komunikacji musi wynosić od 0 do 100%.');
  }
  return {shifts,shiftWorkers,transitShare};
 }
 function normalizeShifts(shifts,counts,employees){
  const times=Array.isArray(shifts)?[...new Set(shifts.filter(s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)))]:[];
  if(!times.length)times.push('08:00');
  const valid=Array.isArray(counts)&&counts.length===times.length&&counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&counts.reduce((a,b)=>a+b,0)===employees&&employees>0;
  return {times,weights:valid?counts.slice():times.map(()=>1),explicit:valid};
 }
 function quotas(total,weights){
  if(!Number.isSafeInteger(total)||total<0||!weights.length||weights.some(w=>!Number.isFinite(w)||w<0))throw Error('Nieprawidłowe liczebności zmian');
  const sum=weights.reduce((a,b)=>a+b,0);if(!(sum>0))throw Error('Brak dodatniego udziału zmian');
  const raw=weights.map(w=>total*w/sum),out=raw.map(Math.floor),remaining=total-out.reduce((a,b)=>a+b,0);
  const order=raw.map((v,i)=>[v-out[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
  for(let i=0;i<remaining;i++)out[order[i][1]]++;
  return out;
 }
 function createShiftAllocator(total,weights){
  const target=quotas(total,weights),assigned=target.map(()=>0);let used=0;
  // Cumulative weighted fair allocation. Every one-person OD record is
  // assigned in proportion to the remaining target, not always shift #1.
  return {target,assigned,allocate(n){
   if(!Number.isSafeInteger(n)||n<0||used+n>total)throw Error('Przekroczono liczbę przypisanych pracowników');
   const batch=target.map(()=>0);
   if(target.length===1){assigned[0]+=n;used+=n;return [n]}
   for(let q=0;q<n;q++){
    let best=-1,score=-Infinity;
    for(let i=0;i<target.length;i++){if(assigned[i]>=target[i])continue;
     const deficit=(used+1)*target[i]/total-assigned[i];
     if(deficit>score){best=i;score=deficit}
    }
    if(best<0)throw Error('Niespójny bilans zmian');
    assigned[best]++;batch[best]++;used++;
   }
   return batch;
  }};
 }
 const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&Math.abs(a[0]-b[0])<1e-7&&Math.abs(a[1]-b[1])<1e-7;
 function homeIndex(f,diagnostics={}){
  if(f.workHome===0||f.workHome===1)return f.workHome;
  const p=diagnostics[f.poiId]?.position;
  if(same(p,f.b)&&!same(p,f.a))return 0;
  if(same(p,f.a)&&!same(p,f.b))return 1;
  return null;
 }
 function share(f,base,local,dynamic,diagnostics={},schoolFactor=DEFAULT_SCHOOL_SHARE_FACTOR){
  if(f.kind==='school'){
   // School trips use residential density in both directions, as for commuting.
   // Older school records without the POI position still have the generated hours.
   const h=homeIndex(f,diagnostics)??(f.hour===7?0:f.hour===14?1:null);
   const residential=dynamic?(h===null?Math.sqrt(local(f.a)*local(f.b)):local(h===0?f.a:f.b)):base;
   return Math.min(1,residential*schoolShareFactor(schoolFactor));
  }
  if(f.kind==='work'){
   const override=diagnostics[f.poiId]?.transitShare;
   if(typeof override==='number'&&Number.isFinite(override)&&override>=0&&override<=100)return override/100;
   if(!dynamic)return base;
   const h=homeIndex(f,diagnostics);
   if(h!==null)return local(h===0?f.a:f.b);
   // Historical data without an identifiable workplace are only a preview;
   // generation and frequency calculation require regenerating old flows.
  }
  return dynamic?Math.sqrt(local(f.a)*local(f.b)):base;
 }
 function stats(records,shareFn,diagnostics={}){
  const byHour=new Map();let total=0,potential=0,arrivals=0,departure=0;
  for(const f of records){if(f.kind!=='work')continue;const n=Number(f.n)||0,q=n*shareFn(f),idx=homeIndex(f,diagnostics);total+=n;potential+=q;
   if(idx===null)continue;const k=Number(f.hour),row=byHour.get(k)||{hour:k,in:0,out:0,potentialIn:0,potentialOut:0};
   if(idx===0){row.in+=n;row.potentialIn+=q;arrivals+=n}else{row.out+=n;row.potentialOut+=q;departure+=n}
   byHour.set(k,row);
  }
  const hours=[...byHour.values()].sort((a,b)=>a.hour-b.hour);
  return {total,potential,arrivals,departure,hours,peakIn:Math.max(0,...hours.map(r=>r.potentialIn)),peakOut:Math.max(0,...hours.map(r=>r.potentialOut))};
 }
 return {VERSION,DEFAULT_SCHOOL_SHARE_FACTOR,schoolShareFactor,parseConfig,normalizeShifts,quotas,createShiftAllocator,homeIndex,share,stats};
});
