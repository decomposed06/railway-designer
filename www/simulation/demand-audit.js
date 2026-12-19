// Independent demand accounting. No line geometry or frequency is an input.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.demandAuditModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function hash(s,seed){let h=seed;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
 function accumulator(){let a=0,b=0;return {add(s){a=(a+hash(s,2166136261))>>>0;b=(b+hash(s,0x9e3779b9))>>>0},value:()=>[a,b].map(n=>n.toString(16).padStart(8,'0')).join('')}}
 function capture(flows,share,key,diagnostics={},metadata={}){
  const rawHash=accumulator(),weightedHash=accumulator(),purposes=new Map(),hospitals=new Map();
  let raw=0,potential=0,local=0;
  const weighted=flows.map(f=>{
   const n=Number(f.n),ratio=share(f),q=n*ratio;
   if(!Number.isFinite(n)||n<0||!Number.isFinite(ratio)||ratio<0||ratio>1)throw Error('Nieprawidłowy popyt lub udział KZ: '+f.kind+' / '+String(f.poiId));
   const fields=[f.a,f.b,f.kind,f.hour,f.poiId??null,f.assignment??null,f.workHome??null,n];
   const signature=JSON.stringify(fields);rawHash.add(signature);weightedHash.add(JSON.stringify([fields,q]));
   const same=key(f.a)===key(f.b),kind=String(f.kind||'other'),p=purposes.get(kind)||{kind,raw:0,potential:0,local:0};
   raw+=n;p.raw+=n;
   if(same){local+=q;p.local+=q}else{potential+=q;p.potential+=q}
   purposes.set(kind,p);
   if(kind==='hospital'&&f.poiId!=null){
    const id=String(f.poiId),h=hospitals.get(id)||{id,name:diagnostics[id]?.name||id,position:diagnostics[id]?.position??null,raw:0,potential:0};
    h.raw+=n;if(!same)h.potential+=q;hospitals.set(id,h);
   }
   return {...f,n:q};
  });
  const audit={version:1,...metadata,records:flows.length,raw,potential,local,rawId:rawHash.value(),weightedId:weightedHash.value(),purposes:[...purposes.values()].sort((a,b)=>a.kind.localeCompare(b.kind)),hospitals:[...hospitals.values()].sort((a,b)=>b.potential-a.potential||a.id.localeCompare(b.id))};
  return {weighted,audit};
 }
 function verify(audit,result){
  const accounted=['direct','changed','walked','unserved','lostAccess'].reduce((n,k)=>n+Number(result[k]),0);
  const delta=accounted-audit.potential,tolerance=Math.max(.001,audit.potential*1e-8);
  return {...audit,accounted,delta,tolerance,valid:Number.isFinite(delta)&&Math.abs(delta)<=tolerance};
 }
 // API order is not a model parameter; use a fixed order before seeded draws.
 function stableRecords(records){
  const id=f=>String(f.id??'');
  const cmp=(a,b)=>a<b?-1:a>b?1:0;
  return records.slice().sort((a,b)=>cmp(id(a),id(b))||cmp(JSON.stringify(a),JSON.stringify(b)));
 }
 return {capture,verify,stableRecords};
});
