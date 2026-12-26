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

 // A stable spatial hit index for polygonal footprints, independent of the
 // Leaflet canvas that happens to receive a click.
 function footprintIndex(features,step=.002){
  const bins=new Map(),large=[];
  const axis=x=>Math.floor(x/step);
  for(const f of features){
   const g=f.geometry,polygons=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
   for(const polygon of polygons){
    const outer=polygon[0];if(!outer||outer.length<3)continue;
    let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity,area=0;
    const origin=outer[0];
    for(let i=0;i<outer.length;i++){const [x,y]=outer[i],q=outer[(i+1)%outer.length];west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);area+=(x-origin[0])*(q[1]-origin[1])-(y-origin[1])*(q[0]-origin[0])}
    if(![west,east,south,north].every(Number.isFinite))continue;
    const entry={f,polygon,west,east,south,north,area:Math.abs(area)};
    const x0=axis(west),x1=axis(east),y0=axis(south),y1=axis(north);
    if((x1-x0+1)*(y1-y0+1)>128){large.push(entry);continue}
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=x+','+y;let list=bins.get(k);if(!list)bins.set(k,list=[]);list.push(entry)}
   }
  }
  // 0 outside, 1 inside, 2 boundary. Boundaries of holes remain clickable.
  function ringHit(ring,x,y){
   let inside=false;
   for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[j],[bx,by]=ring[i],dx=bx-ax,dy=by-ay;
    if((dx||dy)&&Math.abs((x-ax)*dy-(y-ay)*dx)<=1e-12*Math.max(Math.abs(dx),Math.abs(dy))&&x>=Math.min(ax,bx)-1e-12&&x<=Math.max(ax,bx)+1e-12&&y>=Math.min(ay,by)-1e-12&&y<=Math.max(ay,by)+1e-12)return 2;
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
   }
   return inside?1:0;
  }
  return {hit(x,y){
   if(!Number.isFinite(x)||!Number.isFinite(y))return null;
   let best=null;
   for(const e of [...(bins.get(axis(x)+','+axis(y))||[]),...large]){
    if(x<e.west||x>e.east||y<e.south||y>e.north||(best&&e.area>=best.area))continue;
    if(ringHit(e.polygon[0],x,y)===0||e.polygon.slice(1).some(r=>ringHit(r,x,y)===1))continue;
    best=e;
   }
   return best?.f||null;
  }};
 }
 // A DOM capture listener sees clicks even if a higher Leaflet Canvas
 // consumes their normal bubbling. Defer selection until ordinary POI,
 // stop and population popups have had a chance to open.
 function attachInspector(map,{active,allowed,find,show,defer=fn=>setTimeout(fn,0)}){
  const container=map.getContainer();let popupVersion=0,latestPopup=null,clickVersion=0;
  const popupOpened=e=>{popupVersion++;latestPopup=e.popup};
  map.on('popupopen',popupOpened);
  const click=e=>{
   if(e.button!==0||e.target?.closest?.('.leaflet-control,.leaflet-popup,.leaflet-tooltip')||!active()||!allowed()||map.dragging?.moved?.()||map.boxZoom?.moved?.())return;
   const clickId=++clickVersion,start=popupVersion,p=map.mouseEventToLatLng(e),force=e.shiftKey===true;
   // No need to search when a higher-priority object has handled this click.
   defer(()=>{
    if(clickId!==clickVersion||!active()||!allowed()||(!force&&popupVersion!==start&&latestPopup&&map.hasLayer(latestPopup)))return;
    const f=find(p.lng,p.lat);if(f)show(f,p);
   });
  };
  container.addEventListener('click',click,true);
  return ()=>{container.removeEventListener('click',click,true);map.off('popupopen',popupOpened)};
 }
 return {generatorIds,matches,summarize,footprintIndex,attachInspector};
});