/* UTK exchange = boardings + alightings. Only external journeys are new feeder demand.
   Internal rail trips remain in the existing OD model until rail assignment exists. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.railDemandModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=1,DEFAULTS={externalShare:50,busShare:15,range:8};
 const nameKey=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ł/g,'l').replace(/[^a-z0-9]+/g,' ').trim();
 const valid=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 function normalize(input){const result={};for(const [id,v] of Object.entries(input||{})){if(!id.startsWith('rail:')||!v||typeof v!=='object')continue;const o={};for(const [k,min,max] of [['daily',0,1e7],['externalShare',0,100],['busShare',0,100],['range',.1,50]])if(valid(v[k],min,max))o[k]=v[k];if(typeof v.name==='string'&&v.name.trim()&&Array.isArray(v.p)&&v.p.length===2&&valid(v.p[0],-90,90)&&valid(v.p[1],-180,180)){o.name=v.name.trim();o.p=v.p;}if(Object.keys(o).length)result[id]=o;}return result;}
 function stations(features,records,overrides,center){
  const imported=new Map(),duplicate=new Set();for(const r of records||[]){const k=nameKey(r.name);if(!k||!valid(r.daily,0,1e7))continue;if(imported.has(k)){duplicate.add(k);continue;}imported.set(k,r);}
  const byName=new Map();for(const f of features||[]){const t=f.properties?.tags||{},k=nameKey(t.name);if(!k||!['station','halt'].includes(t.railway)||t.station==='subway'||t.disused==='yes')continue;const p=center(f);if(!p)continue;const prev=byName.get(k);if(!prev||f.geometry?.type==='Point'&&prev.priority!==1)byName.set(k,{name:t.name,p,priority:f.geometry?.type==='Point'?1:0});}
  for(const [id,v] of Object.entries(normalize(overrides)))if(v.p&&v.name)byName.set(id.slice(5),{name:v.name,p:v.p});
  return [...byName].sort(([a],[b])=>a.localeCompare(b)).map(([k,s])=>{const id='rail:'+k,r=duplicate.has(k)?null:imported.get(k),o=overrides?.[id]||{};return {id,name:s.name,p:s.p,...DEFAULTS,daily:r?.daily??null,min:r?.min??null,max:r?.max??null,source:r?'UTK':duplicate.has(k)?'Niejednoznaczna nazwa UTK':'Brak danych UTK',...o};});
 }
 // Systematic integer allocation: exactly total, with error <1 per weighted bin.
 function allocate(total,weights){const sum=weights.reduce((a,b)=>a+b,0);if(!sum)return weights.map(()=>0);let prefix=0,prev=0;return weights.map(w=>{prefix+=w;const next=Math.round(total*prefix/sum),n=next-prev;prev=next;return n;});}
 function assign({stations,homes,distance,emit,diagnostic}){
  let exchange=0,external=0,assigned=0,unassigned=0,potential=0,missing=0;
  for(const t of stations){
   if(t.daily===null){missing++;diagnostic(t,{railDaily:null,railExternal:0,railAssigned:0,railUnassigned:0,railBusPotential:0});continue;}
   const n=Math.round(t.daily*t.externalShare/100),candidates=homes.map(h=>({h,d:distance(h.p,t.p)})).filter(({h,d})=>h.n>0&&d<=t.range).sort((a,b)=>a.d-b.d||a.h.p[0]-b.h.p[0]||a.h.p[1]-b.h.p[1]);const weights=candidates.map(({h,d})=>h.n*Math.exp(-Math.LN2*d/2));
   exchange+=t.daily;external+=n;let count=0;
   // Two directions, each split across a deliberately provisional weekday profile.
   for(const [direction,total,hours,profile] of [[0,Math.ceil(n/2),[5,6,7,8,9,12,15,17,19],[8,20,24,16,8,6,7,7,4]],[1,Math.floor(n/2),[7,9,12,14,15,16,17,18,20,22],[4,5,7,12,16,18,16,10,8,4]]]){
    if(!weights.length)continue;
    const bins=allocate(total,profile);
    for(let j=0;j<hours.length;j++){const counts=allocate(bins[j],weights);for(let i=0;i<counts.length;i++){const q=counts[i];if(!q)continue;const p=candidates[i].h.p;emit(direction?t.p:p,direction?p:t.p,q,'rail',hours[j],t.id,'rail-external');count+=q;}}
   }
   assigned+=count;unassigned+=n-count;potential+=count*t.busShare/100;diagnostic(t,{railDaily:t.daily,railExternal:n,railAssigned:count,railUnassigned:n-count,railBusPotential:count*t.busShare/100});
  }
  return {stations:stations.length,exchange,external,assigned,unassigned,potential,missing};
 }
 return {VERSION,DEFAULTS,nameKey,normalize,stations,assign,allocate};
});
