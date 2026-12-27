// Retail trip generators. The area controls attractiveness and the base radius;
// OSM footprints and type defaults are estimates, not measured selling space.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.retailDemandModel=api})(typeof globalThis==='object'?globalThis:this,()=>{
 'use strict';
 const VERSION=1,MAX=1000000,validId=id=>/^(node|way|relation)\/\d+$/.test(String(id));
 const tags=f=>f.properties?.tags||{};
 const norm=x=>String(x||'').trim().toLocaleLowerCase('pl').replace(/\s+/g,' ');
 const isMall=f=>['mall','shopping_centre','shopping_center'].includes(tags(f).shop)||tags(f).building==='mall';
 const isShop=f=>isMall(f)||((f.properties?.categories||[]).includes('shop')&&!['no','vacant','closed'].includes(tags(f).shop));
 function normalize(data){
  const out={};for(const [id,v] of Object.entries(data||{})){if(!validId(id)||!v||typeof v!=='object')continue;const row={};for(const k of ['area','visits'])if(Number.isInteger(v[k])&&v[k]>=0&&v[k]<=MAX)row[k]=v[k];if(Object.keys(row).length)out[id]=row}return out
 }
 function overrideFor(t,overrides){
  const out={};for(const id of [...(t.aliases||[])].reverse().concat(String(t.id)))Object.assign(out,overrides[id]||{});return out;
 }
 function parseArea(value){
  if(typeof value==='number')return Number.isFinite(value)&&value>0&&value<=MAX?value:null;
  if(typeof value!=='string')return null;const m=value.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:m2|m²|sqm)?$/i);if(!m)return null;const n=Number(m[1].replace(',','.'));return n>0&&n<=MAX?n:null;
 }
 const polygons=f=>f.geometry?.type==='Polygon'?[f.geometry.coordinates]:f.geometry?.type==='MultiPolygon'?f.geometry.coordinates:[];
 function polygonArea(f){
  let total=0;for(const p of polygons(f)){const ring=p[0];if(!ring?.length)continue;const [x0,y0]=ring[0],xScale=111195*Math.cos(y0*Math.PI/180),yScale=111195;
   const area=r=>{let a=0;for(let i=0;i<r.length;i++){const u=r[i],v=r[(i+1)%r.length];a+=(u[0]-x0)*(v[1]-y0)-(v[0]-x0)*(u[1]-y0)}return Math.abs(a)*xScale*yScale/2};
   total+=Math.max(0,area(ring)-p.slice(1).reduce((n,r)=>n+area(r),0))
  }return Number.isFinite(total)&&total>0?total:0;
 }
 function defaultArea(f){
  if(isMall(f))return 1200;
  return ({hypermarket:3500,supermarket:800,discount:500,department_store:1500,convenience:100,kiosk:20,bakery:70,greengrocer:80,clothes:150,furniture:800,hardware:500,doityourself:2000})[tags(f).shop]||100;
 }
 function baseArea(f){
  for(const k of ['shop:area','retail:area','sales_area','floor_area']){const n=parseArea(tags(f)[k]);if(n!=null)return {area:n,source:'tag OSM ('+k+')'}}
  const footprint=polygonArea(f);return footprint>0?{area:footprint,source:'powierzchnia rzutu OSM'}:{area:defaultArea(f),source:'szacunek według typu sklepu'};
 }
 function attraction(area,maxRange=15){
  const max=Math.max(.1,Number(maxRange)||15),n=Math.max(0,Number(area)||0);
  return {weight:n/100,range:Math.min(max,Math.max(.5,1.5*Math.sqrt(n/100)))};
 }
 function sameShop(a,b){
  const an=norm(a.name),bn=norm(b.name);if(an&&bn)return an===bn;
  // An unnamed duplicate mall outline/point is still the same place.
  return a.taggedMall&&b.taggedMall||!a.taggedMall&&!b.taggedMall&&a.type!=='shop'&&a.type===b.type;
 }
 function targets(features,{center,footprintIndex,overrides={},maxRange=15}){
  const all=features.filter(f=>f.id!=null&&isShop(f)).flatMap(f=>{
   const p=center(f);if(!p||!p.every(Number.isFinite))return [];
   return [{f,id:String(f.id),p,name:tags(f).name||f.properties?.name||String(f.id),named:!!(tags(f).name||f.properties?.name),type:tags(f).shop||'shop',taggedMall:isMall(f),polygon:polygons(f).length>0,footprint:polygonArea(f),aliases:[],children:[],parent:null}]
  });
  const byId=new Map(all.map(t=>[t.id,t])),aliases=new Set(),shapes=all.filter(t=>t.polygon);
  const separate=(a,b)=>Math.hypot((a.p[0]-b.p[0])*111,(a.p[1]-b.p[1])*70);
  const attachAlias=(parent,child)=>{parent.aliases.push(child.id,...child.aliases);if(!parent.named&&child.named){parent.name=child.name;parent.named=true}aliases.add(child.id)};
  const indexes=new Map(),inside=(shape,x,y)=>{if(!indexes.has(shape.id))indexes.set(shape.id,footprintIndex([shape.f]));return !!indexes.get(shape.id).hit(x,y)};
  // Relation and way can both describe the same named outline. Require actual
  // geometric overlap, not just a common chain name in the neighborhood.
  const groups=new Map();
  for(const t of shapes.sort((a,b)=>b.footprint-a.footprint||a.id.localeCompare(b.id))){if(!t.named)continue;const k=norm(t.name),group=groups.get(k)||[];const duplicate=group.find(v=>separate(v,t)<.25&&(inside(v,t.p[1],t.p[0])||inside(t,v.p[1],v.p[0])));if(duplicate)attachAlias(duplicate,t);else{group.push(t);groups.set(k,group)}}
  const index=footprintIndex(shapes.filter(t=>!aliases.has(t.id)).map(t=>t.f));
  for(const child of all){
   if(aliases.has(child.id))continue;
   let parent=null;
   if(child.polygon){
    const candidates=index.visible(child.p[1],child.p[0],child.p[1],child.p[0])||[];
    parent=candidates.map(f=>byId.get(String(f.id))).filter(t=>t!==child&&(t.taggedMall||t.type==='shop')&&t.footprint>child.footprint&&polygons(child.f).every(p=>p[0].every(([x,y])=>inside(t,x,y)))).sort((a,b)=>a.footprint-b.footprint)[0];
   }else{
    parent=byId.get(String(index.hit(child.p[1],child.p[0])?.id));
    // A named duplicate point just outside its outline may be an OSM entrance.
    if(!parent&&child.named)parent=(groups.get(norm(child.name))||[]).find(t=>separate(t,child)<.05)
   }
   if(!parent||parent===child)continue;
   if(!child.polygon&&sameShop({...parent,name:parent.named?parent.name:''},{...child,name:child.named?child.name:''})){attachAlias(parent,child);continue}
   child.parent=parent;parent.children.push(child);
  }
  const active=all.filter(t=>!aliases.has(t.id));
  for(const t of active){const base=baseArea(t.f),ov=overrideFor(t,overrides);t.grossArea=Math.max(0,ov.area??base.area);t.area=t.grossArea;t.areaSource=ov.area!==undefined?'korekta ręczna':base.source;t.declared=ov.visits??null;t.explicitArea=ov.area!==undefined||base.source.startsWith('tag OSM')}
  function partition(parent,available){
   if(!parent.children.length){parent.area=available;return}
   // Explicit tenant areas take priority. Estimated tenants share the remaining
   // area proportionally. The parent only represents otherwise unmapped space.
   const fixed=parent.children.filter(t=>t.explicitArea),estimated=parent.children.filter(t=>!t.explicitArea);
   const fixedArea=fixed.reduce((n,t)=>n+t.grossArea,0),estimate=estimated.reduce((n,t)=>n+t.grossArea,0),remaining=Math.max(0,available-fixedArea),scale=estimate>0?Math.min(1,remaining/estimate):1;
   parent.areaConflict=fixedArea>available;
   parent.area=Math.max(0,available-fixedArea-estimate*scale);
   for(const t of fixed)partition(t,t.grossArea);
   for(const t of estimated){if(scale<1)t.areaSource+=' · ograniczona powierzchnią budynku';partition(t,t.grossArea*scale)}
  }
  for(const t of active.filter(t=>!t.parent))partition(t,t.grossArea);
  return active.map(t=>{
   const {weight,range}=attraction(t.area,maxRange),large=t.area>=5000,mall=t.taggedMall&&large;
   return {id:t.id,p:t.p,name:t.name,type:t.type,taggedMall:t.taggedMall,mall,large,area:t.area,grossArea:t.grossArea,areaSource:t.areaSource,areaConflict:!!t.areaConflict,aliases:t.aliases,parentId:t.parent?.id??null,children:t.children.map(c=>c.id),weight,range:t.area===0&&t.declared>0?attraction(t.grossArea,maxRange).range:range,n:weight>0?1:0,declared:t.declared}
  });
 }
 // Exact manual visits replace the estimate; distribute to eligible origins
 // using the same distance deterrence and largest-remainder rounding.
 function declaredOrigins(t,homes,n,distance){
  if(!n)return {allocations:[],assigned:0,unassigned:0};
  const rows=[];let total=0;
  for(const h of homes){const d=distance(h.p,t.p);if(!(h.n>0)||!Number.isFinite(d)||d>t.range)continue;const w=h.n*Math.exp(-4.5*d/Math.max(.1,t.range));if(w>0){rows.push({h,w});total+=w}}
  if(!total)return {allocations:[],assigned:0,unassigned:n};
  let used=0;for(const r of rows){const q=n*r.w/total;r.n=Math.floor(q);r.fraction=q-r.n;used+=r.n}
  rows.sort((a,b)=>b.fraction-a.fraction||a.h.p[0]-b.h.p[0]||a.h.p[1]-b.h.p[1]);for(let i=0;i<n-used;i++)rows[i].n++;
  return {allocations:rows.filter(r=>r.n>0),assigned:n,unassigned:0}
 }
 return {VERSION,normalize,overrideFor,isShop,isMall,baseArea,polygonArea,attraction,targets,declaredOrigins};
});
