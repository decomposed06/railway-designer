/* Preschool demand: separate child population budget, declared enrolment,
   broad municipal origins and accompanied child journeys. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.kindergartenDemandModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const isKindergarten=f=>{const p=f?.properties||f||{},t=p.tags||{},name=p.name||t.name||'';return p.kind==='kindergarten'||p.categories?.includes('kindergarten')||t.amenity==='kindergarten'||(/^przedszkole\b|\bprzedszkole\s+(?:nr\b|publiczne\b|miejskie\b|samorządowe\b|niepubliczne\b)/iu.test(name)&&!/(?:zespół\s+szkół|szkolno[-– ]przedszkolny)/iu.test(name))};
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 const nameKey=s=>String(s||'').trim().toLocaleLowerCase('pl').replace(/\s+/g,' ');
 // Match the exact OSM id first. Also merge named duplicate POIs/areas of
 // the same preschool nearby, but never merge two different named schools.
 function targets(osm,work,manual,center,distance){
  const found=[],byId=new Map(),skipWork=new Set(),aliases=new Map();
  function insert(src,origin){
   const p=origin==='manual'?[src.lat,src.lon]:center(src);if(!p)return;
   const props=src.properties||src,id=origin==='manual'?'manual/'+src.id:src.id;
   const name=props.name||props.tags?.name||'',children=count(props.children)?props.children:props.children===undefined&&count(props.students)?props.students:null;
   const known=children!==null,regions=props.childOrigins??(props.children===undefined?props.studentOrigins:[])??[],nk=nameKey(name);
   const item={p,id,name,children,regions,origin,staff:props.employees,estimated:props.estimated};
   let t=byId.get(id);
   if(!t&&nk&&nk!=='kindergarten')t=found.find(o=>nameKey(o.name)===nk&&distance(o.p,p)<.15);
   if(!t){t={...item,ids:new Set([id]),workIds:new Set()};found.push(t)}
   else{
    t.ids.add(id);
    // Declared counts and the employment editor are authoritative over OSM.
    if((known&&t.children===null)||(known&&origin==='manual')||(known&&origin==='work'&&props.estimated===false&&t.origin!=='manual')||(t.origin==='osm'&&origin!=='osm')){
     const prior=t.children,priorRegions=t.regions;
     Object.assign(t,item);
     if(!known&&prior!==null){t.children=prior;t.regions=priorRegions}
    }else if(!t.name&&name)t.name=name;
   }
   if(origin==='work'||origin==='manual'&&props.employees>0)t.workIds.add(id);
   for(const k of t.ids)byId.set(k,t);
  }
  for(const f of osm)if(isKindergarten(f))insert(f,'osm');
  for(const f of work)if(isKindergarten(f))insert(f,'work');
  for(const g of manual)if(g.enabled!==false&&g.kind==='kindergarten')insert(g,'manual');
  for(const t of found){
   // A named duplicate can have two employment entries. Prefer the selected
   // canonical ID if it has employment; otherwise retain one employment entry.
   const staffId=t.workIds.has(t.id)?t.id:[...t.workIds][0];
   for(const id of t.workIds)if(id!==staffId)skipWork.add(id);
   for(const id of t.ids)if(id!==t.id)aliases.set(id,t.id);
   t.staffId=staffId;
  }
  return {targets:found,skipWork,aliases};
 }
 function sameArea(a,b,d,range){return a&&b?a===b:d<=range}
 // Allocate an exact integer quota across origin cells without exhausting
 // anyone's preschool-age budget. Broad distance decay, not nearest-only.
 function allocate(candidates,wanted){
  const result=[];let left=Math.max(0,wanted);
  const a=candidates.map(({home,weight})=>({home,weight,remaining:home.remaining,assigned:0})).filter(x=>x.remaining>0&&x.weight>0);
  while(left>0&&a.some(x=>x.remaining>0)){
   const active=a.filter(x=>x.remaining>0),sum=active.reduce((n,x)=>n+x.weight*x.remaining,0);if(!sum)break;
   const quota=left,order=[];let used=0;
   for(const x of active){const raw=quota*x.weight*x.remaining/sum,n=Math.min(x.remaining,Math.floor(raw));x.remaining-=n;x.assigned+=n;used+=n;order.push([raw-Math.floor(raw),x])}
   left-=used;if(!left)break;
   order.sort((x,y)=>y[0]-x[0]);for(const [,x] of order){if(!left)break;if(x.remaining>0){x.remaining--;x.assigned++;left--;used++}}
   if(!used)break;
  }
  for(const x of a)if(x.assigned){x.home.remaining-=x.assigned;result.push({home:x.home,n:x.assigned})}
  return {allocations:result,missing:left};
 }
 function stats(records,share=()=>0){
  const hours=Array.from({length:24},(_,hour)=>({hour,in:0,out:0,potentialIn:0,potentialOut:0}));let trips=0,potential=0;
  for(const f of records){if(f.kind!=='kindergarten')continue;const n=Number(f.n)||0,q=n*share(f),r=hours[f.hour];trips+=n;potential+=q;if(!r)continue;if(f.hour===7){r.in+=n;r.potentialIn+=q}else{r.out+=n;r.potentialOut+=q}}
  return {trips,potential,hours:hours.filter(r=>r.in||r.out)};
 }
 async function assign({homes,targets,city,distance,range,halfDistance=1.5,random,stage=async()=>{},escort=1,emit,diagnostic}){
  const h=homes.map(x=>({...x,area:city(x.p)})),t=targets.map(x=>({...x,area:city(x.p),remaining:x.children,manual:0,automatic:0,regionsDiagnostic:[],batches:[]}));
  const weight=d=>Math.exp(-Math.min(50,Math.LN2*d/Math.max(.1,halfDistance)));
  const emitBatch=(target,batch,kind)=>{for(const {home,n} of batch){target[kind]+=n;target.batches.push({home,n,kind});if(target.remaining!==null)target.remaining-=n}};
  // Explicit origins override municipal boundaries. A shortfall in a manually
  // specified region remains unassigned, rather than silently moving children.
  for(const x of t){for(const r of x.regions){const n=Math.min(r.count,x.remaining??r.count);const candidates=h.filter(o=>o.remaining>0&&distance(o.p,[r.lat,r.lon])<=r.radius).map(home=>({home,weight:1}));const q=allocate(candidates,n);emitBatch(x,q.allocations,'manual');if(x.remaining!==null)x.remaining-=q.missing;x.regionsDiagnostic.push({...r,assigned:n-q.missing,unassigned:q.missing})}}
  const known=t.filter(x=>x.children!==null).sort((a,b)=>a.id.toString().localeCompare(b.id.toString()));
  let k=0;
  for(const x of known){if(k++%10===0)await stage('Przedszkola: zadeklarowane dzieci',k,known.length);if(!(x.remaining>0))continue;
   const candidates=h.filter(o=>o.remaining>0).map(home=>({home,d:distance(home.p,x.p)})).filter(({home,d})=>sameArea(home.area,x.area,d,range)).map(({home,d})=>({home,weight:weight(d)}));
   emitBatch(x,allocate(candidates,x.remaining).allocations,'automatic');
  }
  // With no enrolment declaration, distribute remaining children to the
  // mapped preschools in their municipality (or bounded distance fallback).
  const unknown=t.filter(x=>x.children===null);k=0;
  for(const home of h){if(k++%200===0)await stage('Przedszkola: pozostałe dzieci',k,h.length);if(!home.remaining||!unknown.length)continue;
   const candidates=unknown.map(x=>({x,d:distance(home.p,x.p)})).filter(({x,d})=>sameArea(home.area,x.area,d,range)).map(({x,d})=>({x,w:weight(d)}));
   const sum=candidates.reduce((n,c)=>n+c.w,0);if(!sum)continue;
   let left=home.remaining;while(left>0){let r=random()*sum,i=0;while(i<candidates.length-1&&(r-=candidates[i].w)>0)i++;const n=Math.max(1,Math.ceil(left/3));emitBatch(candidates[i].x,[{home,n}],'automatic');home.remaining-=n;left-=n}
  }
  let assigned=0,declaredMissing=0;
  for(const x of t){
   const children=x.manual+x.automatic;assigned+=children;if(x.children!==null)declaredMissing+=Math.max(0,x.children-children);
   // Exact, balanced integer pickup quotas across the whole facility.
   // Alternate through 14/15/16 rather than using a random hour independently
   // for every small origin. Both passengers on each child/escort trip share
   // the same OD and hour; no speculative separate parent commute is added.
   const pickup=[0,0,0];let cursor=0;
   for(const {home,n,kind} of x.batches){const by=[Math.floor(n/3),Math.floor(n/3),Math.floor(n/3)];for(let j=0;j<n%3;j++)by[(cursor+j)%3]++;cursor=(cursor+n)%3;
    emit(home.p,x.p,n*(1+escort),'kindergarten',7,x.id,kind);
    for(let i=0;i<3;i++){pickup[i]+=by[i];if(by[i])emit(x.p,home.p,by[i]*(1+escort),'kindergarten',14+i,x.id,kind)}
   }
   diagnostic(x,{childrenDeclared:x.children,childrenManual:x.manual,childrenAutomatic:x.automatic,childrenAssigned:children,childRegions:x.regionsDiagnostic,pickup,escort,municipality:x.area??null});
  }
  return {assigned,declaredMissing,unassigned:h.reduce((n,o)=>n+o.remaining,0)};
 }
 return {isKindergarten,targets,allocate,assign,stats};
});
