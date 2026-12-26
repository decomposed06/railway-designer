// Rank actual modeled OD trips by individual generator, never by stop or cell.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.generatorRankingModel=api})(typeof globalThis==='object'?globalThis:this,()=>{
 'use strict';
 const LABELS={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'};
 const validPosition=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
 function aggregate(flows,{diagnostics={},share,key}){
  const aliases=new Map(),rows=new Map();
  // Only fold declared aliases without their own independent generator record.
  for(const [id,d] of Object.entries(diagnostics))for(const alias of d?.aliases||[]){const a=String(alias);if(!Object.hasOwn(diagnostics,a)){if(!aliases.has(a))aliases.set(a,id);else if(aliases.get(a)!==id)aliases.set(a,null)}}
  for(const f of flows){
   if(f.poiId==null)continue;const n=Number(f.n);if(!Number.isFinite(n)||n<=0)continue;
   const sourceId=String(f.poiId),id=aliases.get(sourceId)||sourceId,d=diagnostics[id]||diagnostics[sourceId]||{},kind=String(f.kind||'other');
   let row=rows.get(id);if(!row){row={id,ids:new Set(),name:d.name||id,p:validPosition(d.position)?d.position:null,raw:0,potential:0,kinds:new Map()};rows.set(id,row)}
   row.ids.add(sourceId);
   let v=row.kinds.get(kind);if(!v){v={kind,raw:0,potential:0};row.kinds.set(kind,v)}
   // Match the network's independent demand audit: intra-cell travel counts
   // in total trips, but not in inter-cell potential for public transport.
   const ratio=key(f.a)===key(f.b)?0:share(f);
   if(!Number.isFinite(ratio)||ratio<0||ratio>1)throw Error('Nieprawidłowy udział KZ: '+kind+' / '+sourceId);
   const potential=n*ratio;row.raw+=n;row.potential+=potential;v.raw+=n;v.potential+=potential;
  }
  return [...rows.values()].map(r=>({...r,ids:[...r.ids],kinds:[...r.kinds.values()].sort((a,b)=>b.raw-a.raw||a.kind.localeCompare(b.kind))}));
 }
 function rank(rows,{kind='all',metric='potential',query=''}={}){
  const q=String(query).trim().toLocaleLowerCase('pl'),field=metric==='raw'?'raw':'potential';
  return rows.flatMap(r=>{
   if(q&&!(r.name+' '+r.id+' '+r.kinds.map(v=>LABELS[v.kind]||v.kind).join(' ')).toLocaleLowerCase('pl').includes(q))return [];
   if(kind==='all')return [r];const k=r.kinds.find(v=>v.kind===kind);return k?[{...r,raw:k.raw,potential:k.potential,kinds:[k]}]:[];
  }).sort((a,b)=>b[field]-a[field]||b.raw-a.raw||a.name.localeCompare(b.name,'pl')||a.id.localeCompare(b.id));
 }
 return {LABELS,aggregate,rank,validPosition};
});
