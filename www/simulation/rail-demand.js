/* UTK exchange = boardings + alightings. Only external journeys are new feeder demand.
   Internal rail trips remain in the existing OD model until rail assignment exists. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.railDemandModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=2,DEFAULTS={externalShare:50,range:8};
 const nameKey=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ł/g,'l').replace(/[^a-z0-9]+/g,' ').trim();
 const valid=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 function normalize(input){const result={};for(const [id,v] of Object.entries(input||{})){if(!id.startsWith('rail:')||!v||typeof v!=='object')continue;const o={};for(const [k,min,max] of [['daily',0,1e7],['externalShare',0,100]])if(valid(v[k],min,max))o[k]=v[k];if(typeof v.name==='string'&&v.name.trim()&&Array.isArray(v.p)&&v.p.length===2&&valid(v.p[0],-90,90)&&valid(v.p[1],-180,180)){o.name=v.name.trim();o.p=v.p;}if(Object.keys(o).length)result[id]=o;}return result;}
 function stations(features,records,overrides,center,range=DEFAULTS.range){
  overrides=normalize(overrides);range=valid(range,.1,100)?range:DEFAULTS.range;
  const imported=new Map(),duplicate=new Set();for(const r of records||[]){const k=nameKey(r.name);if(!k||!valid(r.daily,0,1e7))continue;if(imported.has(k)){duplicate.add(k);continue;}imported.set(k,r);}
  const byName=new Map();for(const f of features||[]){const t=f.properties?.tags||{},k=nameKey(t.name);if(!k||!['station','halt'].includes(t.railway)||t.station==='subway'||t.disused==='yes')continue;const p=center(f);if(!p)continue;const prev=byName.get(k);if(!prev||f.geometry?.type==='Point'&&prev.priority!==1)byName.set(k,{name:t.name,p,priority:f.geometry?.type==='Point'?1:0});}
  for(const [id,v] of Object.entries(normalize(overrides)))if(v.p&&v.name)byName.set(id.slice(5),{name:v.name,p:v.p});
  return [...byName].sort(([a],[b])=>a.localeCompare(b)).map(([k,s])=>{const id='rail:'+k,r=duplicate.has(k)?null:imported.get(k),o=overrides?.[id]||{};return {id,name:s.name,p:s.p,...DEFAULTS,range,daily:r?.daily??null,min:r?.min??null,max:r?.max??null,source:r?'UTK':duplicate.has(k)?'Niejednoznaczna nazwa UTK':'Brak danych UTK',...o};});
 }
 // Systematic integer allocation: exactly total, with error <1 per weighted bin.
 function allocate(total,weights){const sum=weights.reduce((a,b)=>a+b,0);if(!sum)return weights.map(()=>0);let prefix=0,prev=0;return weights.map(w=>{prefix+=w;const next=Math.round(total*prefix/sum),n=next-prev;prev=next;return n;});}
 // Gravity model analogous to the work kernel. Station exchange is the
 // observed destination margin; there are no observed household rail-trip margins.
 // Shared catchments compete by exchange and distance; every station keeps its
 // declared external passenger total (unless no populated origin is in range).
 function assign({stations,homes,distance,emit,diagnostic}){
  let exchange=0,external=0,assigned=0,unassigned=0,missing=0;
  const origins=homes.filter(h=>h.n>0).slice().sort((a,b)=>a.p[0]-b.p[0]||a.p[1]-b.p[1]);
  const attraction=new Float64Array(origins.length);
  const entries=stations.map(t=>{
   const n=t.daily===null?0:Math.round(t.daily*t.externalShare/100),edges=[];
   if(n>0)for(let i=0;i<origins.length;i++){const d=distance(origins[i].p,t.p);if(d>t.range)continue;const k=Math.exp(-Math.LN2*Math.pow(d/Math.max(.1,t.range/4),1.5));edges.push({i,k});attraction[i]+=n*k;}
   return {t,n,edges};
  });
  for(const {t,n,edges} of entries){
   if(t.daily===null){missing++;diagnostic(t,{railDaily:null,railExternal:0,railAssigned:0,railUnassigned:0});continue;}
   const weights=edges.map(({i,k})=>origins[i].n*k*(n*k/attraction[i]));
   exchange+=t.daily;external+=n;let count=0;
   // Integer station totals and hourly margins, without choosing modes here.
   for(const [direction,total,hours,profile] of [[0,Math.ceil(n/2),[5,6,7,8,9,12,15,17,19],[8,20,24,16,8,6,7,7,4]],[1,Math.floor(n/2),[7,9,12,14,15,16,17,18,20,22],[4,5,7,12,16,18,16,10,8,4]]]){
    if(!weights.length)continue;
    const counts=allocate(total,weights),remaining=allocate(total,profile);
    for(let i=0;i<counts.length;i++){if(!counts[i])continue;const bins=allocate(counts[i],remaining),p=origins[edges[i].i].p;for(let j=0;j<hours.length;j++){const q=bins[j];if(!q)continue;remaining[j]-=q;emit(direction?t.p:p,direction?p:t.p,q,'rail',hours[j],t.id,'rail-external');count+=q;}}
   }
   assigned+=count;unassigned+=n-count;diagnostic(t,{railDaily:t.daily,railExternal:n,railAssigned:count,railUnassigned:n-count});
  }
  return {stations:stations.length,exchange,external,assigned,unassigned,missing};
 }

 return {VERSION,DEFAULTS,nameKey,normalize,stations,assign,allocate};
});
