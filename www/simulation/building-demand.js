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
   if(b){v.in+=n*Number(b);v.kzIn+=kz*Number(b)}if(a){v.out+=n*Number(a);v.kzOut+=kz*Number(a)}map.set(f.kind,v);
  }
  for(const f of flows){
   const a=key(f.a),b=key(f.b),near=a===cell||b===cell,exact=ids&&f.poiId!=null&&ids.has(String(f.poiId));
   if(!near&&!exact)continue;
   const n=Number(f.n);if(!Number.isFinite(n)||n<=0)continue;
   const kz=n*share(f);
   if(near){localTrips+=n;add(local,f,a===cell,b===cell,n,kz)}
   if(exact){
    generatorTrips+=n;const position=diagnostics[String(f.poiId)]?.position,target=position?key(position):cell;
    let from=a===target?1:0,to=b===target?1:0;
    // In a local OD cell, both ends can match the cell. The generator is
    // only one end of the actual journey; never count a single trip twice.
    if(from===to){
     if(f.kind==='work'&&(f.workHome===0||f.workHome===1)){from=f.workHome===1?1:0;to=1-from}
     else if(position){const da=Math.hypot((f.a[0]-position[0])*111,(f.a[1]-position[1])*70),db=Math.hypot((f.b[0]-position[0])*111,(f.b[1]-position[1])*70);from=da===db?.5:da<db?1:0;to=1-from}
     else{from=to=.5}
    }
    add(generator,f,from,to,n,kz);
   }
  }
  return {local,generator,localTrips,generatorTrips};
 }

 // Merge by stable OSM ID; population data wins for model values and geometry.
 function mergeBuildings(osm,population){
  const merged=new Map(),modeled=new Set();
  for(const f of osm||[])if(f.id!=null)merged.set(String(f.id),f);
  for(const f of population||[]){
   if(f.id==null)continue;const id=String(f.id),raw=merged.get(id);modeled.add(id);
   merged.set(id,{...raw,...f,geometry:f.geometry||raw?.geometry,properties:{...raw?.properties,...f.properties,tags:{...raw?.properties?.tags,...f.properties?.tags}}});
  }
  return {features:[...merged.values()],modeled};
 }
 // A spatial index for footprint polygons, building nodes and incomplete ways.
 function footprintIndex(features,step=.002){
  const bins=new Map(),large=[],entries=[];
  const axis=x=>Math.floor(x/step);
  function insert(f,points,polygon=null){
   if(!points?.length)return;
   let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity,area=0;
   const origin=points[0];
   for(let i=0;i<points.length;i++){const [x,y]=points[i],q=points[(i+1)%points.length];west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);area+=(x-origin[0])*(q[1]-origin[1])-(y-origin[1])*(q[0]-origin[0])}
   if(![west,east,south,north].every(Number.isFinite))return;
   const entry={f,points,polygon,west,east,south,north,area:Math.abs(area)};entries.push(entry);
   const x0=axis(west),x1=axis(east),y0=axis(south),y1=axis(north);
   if((x1-x0+1)*(y1-y0+1)>128){large.push(entry);return}
   for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=x+','+y;let list=bins.get(k);if(!list)bins.set(k,list=[]);list.push(entry)}
  }
  for(const f of features){
   const g=f.geometry;if(!g)continue;
   if(g.type==='Point')insert(f,[g.coordinates]);
   else if(g.type==='LineString')insert(f,g.coordinates);
   else if(g.type==='MultiLineString')for(const line of g.coordinates)insert(f,line);
   else for(const polygon of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[])if(polygon[0]?.length>=3)insert(f,polygon[0],polygon);
  }
  function candidates(w,s,e,n){
   const x0=axis(w),x1=axis(e),y0=axis(s),y1=axis(n);
   if((x1-x0+1)*(y1-y0+1)>50000)return entries;
   const found=new Set(large);for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(const r of bins.get(x+','+y)||[])found.add(r);return found;
  }
  const intersects=(e,w,s,r,n)=>e.east>=w&&e.west<=r&&e.north>=s&&e.south<=n;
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
  function distance(points,x,y,tx,ty){
   tx=Math.max(tx,1e-12);ty=Math.max(ty,1e-12);let best=Infinity;
   for(let i=0;i<points.length;i++){const a=points[i],b=points[Math.min(i+1,points.length-1)],ax=(a[0]-x)/tx,ay=(a[1]-y)/ty,dx=(b[0]-a[0])/tx,dy=(b[1]-a[1])/ty,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/Math.max(dx*dx+dy*dy,1e-24)));best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy))}
   return best;
  }
  return {hit(x,y,tx=0,ty=0){
   if(!Number.isFinite(x)||!Number.isFinite(y))return null;
   let best=null,near=null,nearDistance=Infinity;
   for(const e of candidates(x-tx,y-ty,x+tx,y+ty)){
    if(!intersects(e,x-tx,y-ty,x+tx,y+ty))continue;
    if(e.polygon&&intersects(e,x,y,x,y)&&ringHit(e.polygon[0],x,y)!==0&&!e.polygon.slice(1).some(r=>ringHit(r,x,y)===1)){if(!best||e.area<best.area)best=e;continue}
    if(!e.polygon){const dist=distance(e.points,x,y,tx,ty);if(dist<=1&&dist<nearDistance){near=e;nearDistance=dist}}
   }
   return best?.f||near?.f||null;
  },visible(w,s,e,n,limit=6000){
   const found=new Set();for(const r of candidates(w,s,e,n))if(intersects(r,w,s,e,n)){found.add(r.f);if(found.size>limit)return null}return [...found];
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
   if((e.button!=null&&e.button!==0)||e.target?.closest?.('.leaflet-control,.leaflet-popup,.leaflet-tooltip')||!active()||!allowed()||map.dragging?.moved?.()||map.boxZoom?.moved?.())return;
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
 return {generatorIds,matches,summarize,mergeBuildings,footprintIndex,attachInspector};
});