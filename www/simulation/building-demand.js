// Building footprints are not OD origins: home demand is aggregated into ~100 m cells.
(function(root,factory){const model=factory();if(typeof module==='object'&&module.exports)module.exports=model;else root.buildingDemandModel=model})(typeof globalThis==='object'?globalThis:this,()=>{
 function generatorIds(featureId,diagnostics={}){
  if(featureId==null)return new Set();
  const id=String(featureId),ids=new Set([id]);
  for(const [canonical,d] of Object.entries(diagnostics))if(canonical===id||(d.aliases||[]).some(a=>String(a)===id)){
   ids.add(canonical);for(const alias of d.aliases||[])ids.add(String(alias));
  }
  return ids;
 }
 function matches(f,scope,key){
  if(scope.ids)return f.poiId!=null&&scope.ids.has(String(f.poiId));
  return key(f.a)===scope.cell||key(f.b)===scope.cell;
 }
 function summarize(flows,{cell,ids=null,key,share,diagnostics={}}){
  const local=new Map(),generator=new Map();let localTrips=0,generatorTrips=0;
  function add(map,f,a,b,n,kz){
   const v=map.get(f.kind)||{in:0,out:0,kzIn:0,kzOut:0};
   if(b){v.in+=n;v.kzIn+=kz}if(a){v.out+=n;v.kzOut+=kz}map.set(f.kind,v);
  }
  for(const f of flows){
   const a=key(f.a),b=key(f.b),near=a===cell||b===cell,exact=ids&&f.poiId!=null&&ids.has(String(f.poiId));
   if(!near&&!exact)continue;
   const n=Number(f.n);if(!Number.isFinite(n)||n<=0)continue;
   const kz=n*share(f);
   if(near){localTrips+=n;add(local,f,a===cell,b===cell,n,kz)}
   if(exact){generatorTrips+=n;const position=diagnostics[String(f.poiId)]?.position;const target=position?key(position):cell;add(generator,f,a===target,b===target,n,kz)}
  }
  return {local,generator,localTrips,generatorTrips};
 }
 return {generatorIds,matches,summarize};
});