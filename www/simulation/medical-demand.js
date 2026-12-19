// Daily visits, not admissions or employees. One visit generates two trip legs.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.medicalDemandModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=1, kinds=['hospital','clinic'];
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const nameKey=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
 const configKey=t=>t.kind+':'+t.id;
 function normalize(config){
  const result={};
  for(const [key,value] of Object.entries(config||{})){
   if(!/^(hospital|clinic):.+$/.test(key)||!value||typeof value!=='object')continue;
   const clean={};
   for(const k of ['patients','visitors'])if(Number.isSafeInteger(value[k])&&value[k]>=0&&value[k]<=1000000)clean[k]=value[k];
   if(Object.keys(clean).length)result[key]=clean;
  }
  return result;
 }
 function targets(osm,manual,center,distance){
  const rows=[];
  for(const f of osm){const cats=f.properties?.categories||[],kind=kinds.find(k=>cats.includes(k));if(!kind||f.id==null)continue;const p=center(f);if(p)rows.push({id:String(f.id),kind,p,name:f.properties?.tags?.name||f.properties?.name||''});}
  for(const g of manual)if(g.enabled!==false&&kinds.includes(g.kind)&&g.id!=null&&Number.isFinite(g.lat)&&Number.isFinite(g.lon))rows.push({id:'manual/'+g.id,kind:g.kind,p:[g.lat,g.lon],name:g.name||'',manual:true});
  // Prefer manually defined locations, then OSM areas, over duplicate POI nodes.
  const rank=t=>t.manual?0:/^(way|relation)\//.test(t.id)?1:2;
  rows.sort((a,b)=>rank(a)-rank(b)||cmp(a.id,b.id));
  const result=[];
  for(const t of rows){const same=result.find(u=>u.kind===t.kind&&(u.id===t.id||(nameKey(t.name)&&nameKey(t.name)===nameKey(u.name)&&distance(t.p,u.p)<=.25)));
   if(same){if(same.id!==t.id&&!same.aliases.includes(t.id))same.aliases.push(t.id);}else result.push({...t,aliases:[]});
  }
  return result.sort((a,b)=>cmp(configKey(a),configKey(b)));
 }
 function overrideFor(t,config){for(const id of [t.id,...(t.aliases||[])]){const value=config[t.kind+':'+id];if(value)return value;}return null;}
 // Integer allocation preserves the total, including when small origins have fractional shares.
 function allocate(total,weights){const sum=weights.reduce((a,b)=>a+b,0);if(!sum||!total)return weights.map(()=>0);let cumulative=0,previous=0;return weights.map((w,i)=>{cumulative+=w;const next=i===weights.length-1?total:Math.min(total,Math.round(total*cumulative/sum));const n=next-previous;previous=next;return n;});}
 async function assign({homes,targets,config,rates,ranges,distance,emit,diagnostic=()=>{},stage=async()=>{}}){
  const overrides=normalize(config),summary={assigned:0,unassigned:0,noFacilityEstimate:0};
  for(const kind of kinds){
   const list=targets.filter(t=>t.kind===kind).map(t=>({t,entries:[],estimate:0,override:overrideFor(t,overrides)}));
   const range=Math.max(.1,Number(ranges[kind])||.1),rate=Math.max(0,Number(rates[kind])||0)/100;
   for(let i=0;i<homes.length;i++){
    if(i%500===0)await stage('Wizyty medyczne: '+(kind==='hospital'?'szpitale':'przychodnie'),i,homes.length);
    const h=homes[i],visits=h.n*rate;if(!(h.n>0))continue;
    const reachable=list.map(s=>({s,d:distance(h.p,s.t.p)})).filter(e=>e.d<=range).map(e=>({...e,w:Math.exp(-4.5*e.d/range)}));
    const sum=reachable.reduce((n,e)=>n+e.w,0);
    if(!sum){summary.noFacilityEstimate+=visits;continue;}
    for(const {s,w} of reachable){const estimate=visits*w/sum;s.estimate+=estimate;s.entries.push({h,estimated:estimate,explicit:h.n*w});}
   }
   const automatic=list.filter(s=>!s.override),autoCounts=allocate(Math.round(automatic.reduce((n,s)=>n+s.estimate,0)),automatic.map(s=>s.estimate));let ai=0;
   for(const s of list){
    const {t,entries,override}=s;
    const quantities=override?[['medical-patient',override.patients??0],['medical-visitor',override.visitors??0]]:[['medical-estimated',autoCounts[ai++]]];
    let assigned=0,requested=0;
    for(const [assignment,total] of quantities){
     requested+=total;const amounts=allocate(total,entries.map(e=>override?e.explicit:e.estimated));
     for(let i=0;i<entries.length;i++){const n=amounts[i];if(!n)continue;const h=entries[i].h,hour=7+(i%7);emit(h.p,t.p,n,kind,hour,t.id,assignment);emit(t.p,h.p,n,kind,hour+(kind==='hospital'?2:1),t.id,assignment);assigned+=n;}
    }
    const missing=requested-assigned;summary.assigned+=assigned;summary.unassigned+=missing;
    diagnostic(t,{medicalSource:override?'declared':'estimated',patientsDeclared:override?override.patients??0:null,visitorsDeclared:override?override.visitors??0:null,visitsEstimated:s.estimate,visitsRequested:requested,visitsAssigned:assigned,visitsUnassigned:missing});
   }
  }
  return summary;
 }
 return {VERSION,normalize,targets,configKey,overrideFor,allocate,assign};
});
