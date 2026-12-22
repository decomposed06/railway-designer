/* GUS/SIO intermunicipal school OD quotas. Manual assignments have precedence. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.gusSchoolModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=6,types=['primary','secondary'],code=x=>/^\d{6}[12345]$/.test(String(x))?String(x).replace(/[45]$/,'3'):null,key=(t,a,b)=>[t,a,b].join('|');
 function valid(d){return d?.version===1&&(!d.schools||Array.isArray(d.schools)&&d.schools.every(r=>typeof r.id==='string'&&code(r.municipality)&&types.includes(r.kind)&&typeof r.name==='string'&&Number.isSafeInteger(r.students)&&r.students>=0))&&/^\d{4}\/\d{4}$/.test(d.schoolYear)&&types.every(t=>Array.isArray(d.flows?.[t])&&d.flows[t].length&&d.flows[t].every(v=>Array.isArray(v)&&v.length===3&&code(v[0])&&code(v[1])&&v[0]!==v[1]&&Number.isSafeInteger(v[2])&&v[2]>=3))}
 function schoolType(t,override,infer){
  if(t.rspoIds?.length)return t.schoolType;
  if(['primary','primary1','primary2','primary3'].includes(override))return 'primary';
  if(['secondary','secondaryAdult','secondaryMix'].includes(override))return 'secondary';
  if(override==='student')return 'student';
  if(t.schoolType==='primary'||t.schoolType==='secondary')return t.schoolType;
  return infer(t.name);
 }
 // Registry coordinates are optional. Never invent locations for unverified addresses.
 // GUGiK UUG exact address lookups (EPSG:4326, 2026-12-21).
 const verifiedPosition=r=>{
  if(r.municipality==='0219072'&&norm(r.locality)==='mokrzeszow'&&!norm(r.street)){
   if(r.id==='52969'&&norm(r.house)==='23a')return [50.8486340134383,16.3709311458559];
   if(['104455','104456'].includes(r.id)&&norm(r.house)==='111')return [50.8492553419427,16.3688711999771];
  }
  if(r.municipality!=='0219063')return null;
  if(r.id==='25130'&&norm(r.locality)==='kostrza'&&norm(r.street).endsWith('zeromskiego')&&norm(r.house)==='22')return [50.9821841334548,16.2664464339992];
  if(r.id==='122365'&&norm(r.locality)==='jaroszow'&&!norm(r.street)&&norm(r.house)==='98')return [50.9882846303353,16.4176739533297];
  return null;
 };
 const registryPosition=r=>verifiedPosition(r)||(validPosition(r.position)?r.position:null);
 // Situs from the project, checked against the public school address lists.
 // A satellite inferred from the map is explicitly not an independent RSPO enrolment.
 function knownCampus(t,distance){
  const n=norm(t.name),p=t.p||t.position;
  if(!validPosition(p))return null;
  if(n.includes('witkow')&&n.includes('filia')&&distance(p,[50.797153,16.130469])<=.08)return {rspo:'103381',reason:'Filia w Witkowie, Witków 89; brak liczby uczniów w imporcie SIO'};
  if(numberKey(n)==='szkola podstawowa|6|regular'&&distance(p,[50.83855125,16.50505472])<=.08)return {rspo:'86800',reason:'SP6 Świdnica – drugi budynek (Jodłowa 21); brak rozdziału liczby uczniów pomiędzy budynki'};
  return null;
 }
 const validPosition=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=49&&p[0]<=55&&p[1]>=14&&p[1]<=25;
 const norm=s=>String(s||'').toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const roman={i:'1',ii:'2',iii:'3',iv:'4',v:'5',vi:'6',vii:'7',viii:'8',ix:'9',x:'10',xi:'11',xii:'12'};
 function numberKey(name){
  let n=norm(name).replace(/\b(?:psp|sp)\b/g,'szkola podstawowa').replace(/\blo\b/g,'liceum ogolnoksztalcace');
  n=n.replace(/\b(i{1,3}|iv|v|vi{1,3}|ix|x|xi|xii) (liceum)\b/g,(_,r,t)=>t+' nr '+roman[r]);
  const match=n.match(/(szkola podstawowa|liceum|technikum|branzowa szkola)[^0-9]*?(?:nr )?(\d+)\b/);
  if(!match)return null;return match[1]+'|'+match[2]+'|'+(/specjaln/.test(n)?'special':'regular');
 }
 function sameAddress(t,r){
  const street=norm(t.street).replace(/^(ul|al|pl) /,''),house=norm(t.house);
  return street&&house&&street===norm(r.street).replace(/^(ul|al|pl) /,'')&&house===norm(r.house);
 }
 // Map records are independent of demand generation. A school may have a
 // confirmed address and a missing/ambiguous generator in the last snapshot.
 function mapSchools({registry=[],report=null,diagnostics={},inScope=()=>true}={}){
  const matched=new Map(),unmatched=new Map(),seen=new Set(),sites=new Map();
  for(const t of report?.matched||[])for(const id of t.rspoIds||[])matched.set(String(id),t);
  for(const r of report?.unmatched||[])unmatched.set(String(r.id),r.reason);
  const position=registryPosition;
  function put(p,record){
   const k=p.map(v=>v.toFixed(5)).join(',');
   if(!sites.has(k))sites.set(k,{position:p,records:[]});
   sites.get(k).records.push(record);
  }
  for(const r of registry){
   if(!inScope(r))continue;
   const id=String(r.id),m=matched.get(id),d=m&&diagnostics[m.id],p=position(r)||(validPosition(d?.position)?d.position:null);
   if(!p)continue;
   seen.add(id);
   put(p,{id,name:r.name,students:r.students,locality:r.locality,street:r.street,house:r.house,kind:r.kind,generatorId:m?.id??null,reason:unmatched.get(id)||null,matched:!!m&&!!d});
  }
  // Old snapshots still show their calibrated generators when the current
  // register cannot be downloaded, without claiming per-school allocations.
  for(const t of report?.matched||[]){
   const ids=(t.rspoIds||[]).map(String),d=diagnostics[t.id];
   if(!ids.length||ids.some(id=>seen.has(id))||!validPosition(d?.position))continue;
   put(d.position,{id:ids.join(', '),name:t.name,students:t.students,kind:t.kind,generatorId:t.id,matched:true,reason:null});
  }
  return [...sites.values()];
 }
 // Resolve an RSPO marker against the generated demand, not its map cell.
 // A marker may have no OSM object or the old snapshot may lack match metadata.
 function schoolFlowView({record,diagnostics={},flows=[]}){
  const rspoIds=String(record?.id||'').split(/,\s*/).filter(id=>/^\d+$/.test(id));
  const candidates=new Set();
  if(record?.generatorId!=null)candidates.add(String(record.generatorId));
  for(const id of rspoIds)candidates.add('sio/'+id);
  for(const [id,d] of Object.entries(diagnostics)){
   if(d?.rspoIds?.some(v=>rspoIds.includes(String(v)))||rspoIds.includes(String(d?.sharedEnrollmentRspo)))candidates.add(id);
  }
  const byId=new Map();
  for(const f of flows)if(f.kind==='school'&&f.poiId!=null&&candidates.has(String(f.poiId))){
   const id=String(f.poiId);if(!byId.has(id))byId.set(id,[]);byId.get(id).push(f);
  }
  const generatorId=[...candidates].find(id=>byId.has(id))??[...candidates].find(id=>Object.hasOwn(diagnostics,id))??record?.generatorId??null;
  const d=generatorId!=null?diagnostics[generatorId]:null,sharedCampus=String(d?.sharedEnrollmentRspo||'');
  const generatorIds=sharedCampus?[...candidates].filter(id=>String(diagnostics[id]?.sharedEnrollmentRspo||'')===sharedCampus):generatorId!=null?[String(generatorId)]:[];
  const records=generatorIds.flatMap(id=>byId.get(id)||[]);
  const sharedIds=d?.rspoIds?.map(String)||rspoIds;
  return {generatorId,generatorIds,records,trips:records.reduce((n,f)=>n+Number(f.n||0),0),shared:sharedIds.length>1,sharedIds,position:d?.position??null};
 }
 function normalizeOrigins(input){
  const out={};
  for(const [id,list] of Object.entries(input||{})){
   if(!/^\d+$/.test(id)||!Array.isArray(list)||list.length>200)continue;
   if(list.every(o=>o&&Number.isFinite(o.lat)&&Math.abs(o.lat)<=90&&Number.isFinite(o.lon)&&Math.abs(o.lon)<=180&&Number.isFinite(o.radius)&&o.radius>0&&o.radius<=100&&Number.isInteger(o.count)&&o.count>=0&&o.count<=100000))out[id]=list.map(({lat,lon,radius,count})=>({lat,lon,radius,count}));
  }
  return out;
 }
 function originsFor(records,legacy,overrides){
  if(!records.some(r=>Object.hasOwn(overrides,r.id)))return legacy||[];
  // A per-RSPO correction replaces the old aggregate catchment of this
  // generator, including an explicit empty correction. Never add both.
  return records.flatMap(r=>{
   let remaining=r.students;
   return (overrides[r.id]||[]).map(o=>{const count=Math.min(remaining,o.count);remaining-=count;return {...o,count}}).filter(o=>o.count>0);
  });
 }
 function matchRegister({schools,registry,locate,typeOf,distance,municipalities=[],originOverrides={}}){
  const groups=new Map(),claimed=new Map(),unmatched=[],duplicate=new Set(),matched=[],added=[],recovered=[],manualConflicts=[],territoryFallback=[];
  const overrides=normalizeOrigins(originOverrides);
  schools=[...schools];
  const territories=new Set([...schools.map(t=>code(locate(t.p))),...municipalities.map(code)].filter(Boolean));
  // A verified RSPO address may lie in a hole of an incomplete OSM boundary.
  // Never discard it just because the polygon lookup returned nothing.
  function locatedRecord(r){const p=registryPosition(r),actual=p&&code(locate(p)),official=code(r.municipality);
   if(!p||!official||!territories.has(official))return null;
   if(actual&&actual!==official&&!verifiedPosition(r))return null;
   if(actual!==official&&!territoryFallback.some(v=>v.rspo===r.id))territoryFallback.push({rspo:r.id,name:r.name,official,actual,reason:'Potwierdzony adres SIO; niepełna lub sprzeczna geometria gminy'});
   return p;
  }
  for(const t of schools){const k=code(locate(t.p));if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t)}
  for(const r of registry){
   if(!territories.has(code(r.municipality)))continue;
   const point=registryPosition(r);
   const p=locatedRecord(r);
   const candidate=[],nearby=[];
   const candidates=[...(groups.get(code(r.municipality))||[]),...(p?(groups.get(null)||[]).filter(t=>distance(t.p,p)<=.30):[])];
   for(const t of candidates){
    const a=norm(t.name),b=norm(r.name),parent=norm(r.parentName),ak=numberKey(a),bk=numberKey(b),kind=typeOf(t);
    let score=0;
    const d=p?distance(t.p,p):Infinity;
    if(p&&d<=.12)nearby.push(t);
    if(p&&d>.30&&String(t.rspo||'')!==r.id)continue;
    if(t.rspo&&String(t.rspo)===r.id)score=100;
    else if(a&&a===b)score=95;
    else if(a&&parent&&a===parent)score=90;
    else if(ak&&ak===bk)score=80;
    else if(sameAddress(t,r)&&(kind===r.kind||kind==='unknown'))score=75;
    else if(a.length>=15&&(b.includes(a)||a.includes(b))&&kind===r.kind)score=70;
    else if(parent&&a.length>=18&&(parent.includes(a)||a.includes(parent)))score=70;
    if(!score&&d<=.12&&(kind===r.kind||kind==='unknown')&&(!a||['school','szkola','szkola podstawowa','szkola srednia'].includes(a)))score=65;
    if(score)candidate.push({t,score});
   }
   // Recover an existing hand-edited school only when it is the sole
   // compatible manual object and there is no second known campus nearby.
   if(!candidate.length&&p){
    const manualNearby=nearby.filter(t=>(t.capacity!==undefined||(t.studentOrigins||[]).length||String(t.id).startsWith('manual/'))&&(!t.rspo||String(t.rspo)===r.id)&&(typeOf(t)===r.kind||typeOf(t)==='unknown'));
    const differentSite=registry.some(other=>other.id!==r.id&&other.municipality===r.municipality&&other.kind===r.kind&&(()=>{const q=registryPosition(other);return validPosition(q)&&distance(q,p)>.015&&distance(q,p)<=.24})());
    if(manualNearby.length===1&&!differentSite)candidate.push({t:manualNearby[0],score:60});
   }
   candidate.sort((a,b)=>b.score-a.score||String(a.t.id).localeCompare(String(b.t.id)));
   if(!candidate.length){
    if(!p||nearby.length){unmatched.push({...r,reason:p?'niejednoznaczny obiekt przy adresie':point?'punkt poza gminą':'brak potwierdzonego adresu'});continue}
    const t={id:'sio/'+r.id,p,name:r.name,schoolType:r.kind,street:r.street,house:r.house,rspo:r.id,n:1,studentOrigins:[],registryAdded:true};
    schools.push(t);
    // Keep distinct RSPO institutions as distinct targets, even on one campus.
    claimed.set(t,[r]);continue;
   }
   const [first,second]=candidate;
   if(second&&first.score===second.score&&distance(first.t.p,second.t.p)>.12){unmatched.push({...r,reason:'niejednoznaczne dopasowanie'});continue}
   if(!claimed.has(first.t))claimed.set(first.t,[]);claimed.get(first.t).push(r);
   for(const c of candidate.slice(1))if(c.score===first.score&&distance(c.t.p,first.t.p)<=.12&&!(c.t.studentOrigins||[]).length&&c.t.capacity===undefined)duplicate.add(c.t);
  }
  const result=[];
  for(const t of schools){
   let records=claimed.get(t);
   if(records?.length>1&&new Set(records.map(r=>norm(r.street)).filter(Boolean)).size>1){
    const address=records.filter(r=>sameAddress(t,r)),direct=records.filter(r=>norm(t.name)===norm(r.name)||String(t.rspo||'')===r.id||numberKey(t.name)&&numberKey(t.name)===numberKey(r.name));
    const keep=address.length?address:direct;
    for(const r of records)if(!keep.includes(r))unmatched.push({...r,reason:'zespół w kilku lokalizacjach'});
    records=keep;
   }
   if(!records?.length){if(!duplicate.has(t))result.push(t);continue}
   const byType=new Map();for(const r of records){if(!byType.has(r.kind))byType.set(r.kind,[]);byType.get(r.kind).push(r)}
   if(byType.size>1&&(t.studentOrigins||[]).length&&!records.some(r=>Object.hasOwn(overrides,r.id))){
    // Keep the manual editor's aggregate catchment on the original school;
    // split the SIO capacity between types, without dropping any record.
    manualConflicts.push({id:t.id,name:t.name,reason:'Zespół mieszany – dotychczasowe rejony przypisano do pierwszego typu; edytuj rejony według RSPO'});
   }
   const entries=[...byType].sort((a,b)=>(b[0]===typeOf(t))-(a[0]===typeOf(t)));
   entries.forEach(([kind,rs],i)=>{
    const total=rs.reduce((s,r)=>s+r.students,0);
    const newTarget={...t,id:i?t.id+'#SIO-'+kind:t.id,name:i?t.name+' – '+(kind==='primary'?'podstawowa':'ponadpodstawowa'):t.name,schoolType:kind,schoolMunicipality:code(rs[0].municipality),rspoIds:rs.map(r=>r.id),registryStudents:total,n:total,weight:total,capacity:total,studentOrigins:originsFor(rs,i||records.some(r=>Object.hasOwn(overrides,r.id))?[]:t.studentOrigins,overrides)};
    if(!i&&(!norm(t.name)||['school','szkola','szkola podstawowa','szkola srednia'].includes(norm(t.name)))&&rs.length===1)newTarget.name=rs[0].name;
    if(t.registryAdded)added.push({id:newTarget.id,name:newTarget.name,kind,students:total,rspoIds:newTarget.rspoIds,position:newTarget.p});
    result.push(newTarget);matched.push({id:newTarget.id,name:newTarget.name,kind,students:total,rspoIds:newTarget.rspoIds,previousCapacity:t.capacity??null});
   });
  }
  const accepted=new Set(matched.flatMap(t=>t.rspoIds)),reasonById=new Map(unmatched.map(r=>[r.id,r.reason]));
  const verified=[];
  for(const r of registry){
   if(!territories.has(code(r.municipality)))continue;
   const point=locatedRecord(r);
   if(!point)continue;
   verified.push({r,p:point});
   if(accepted.has(r.id))continue;
   const t={id:'sio/'+r.id,p:point,name:r.name,schoolType:r.kind,schoolMunicipality:code(r.municipality),street:r.street,house:r.house,rspo:r.id,rspoIds:[r.id],registryAdded:true,registryStudents:r.students,n:r.students,weight:r.students,capacity:r.students,studentOrigins:originsFor([r],[],overrides)};
   result.push(t);accepted.add(r.id);
   const item={id:t.id,name:t.name,kind:r.kind,students:r.students,rspoIds:t.rspoIds,position:point};
   added.push(item);matched.push({...item,previousCapacity:null});
   recovered.push({id:r.id,name:r.name,reason:reasonById.get(r.id)||'brak powiązania z OSM'});
  }
  // SIO replaces nearby uncalibrated estimates of the same kind (or unknown
  // kind). Explicit manual generators/regions and known different types
  // survive; possible conflicts are reported rather than silently deleted.
  const verifiedMerges=[];
  const final=result.filter(t=>{
   const canonical=t.id==='way/1119490546'&&norm(t.name)==='szkola podstawowa w marcinowicach'&&result.find(u=>u!==t&&u.rspoIds?.length===1&&u.rspoIds.includes('73767')&&distance(t.p,u.p)<=.12);
   if(canonical&&!t.rspoIds?.length){
    // Preserve a legacy manual catchment only if it does not compete with
    // an explicit RSPO correction or a different canonical catchment.
    const legacy=t.studentOrigins||[],current=canonical.studentOrigins||[];
    if(legacy.length&&!Object.hasOwn(overrides,'73767')&&current.length&&JSON.stringify(current)!==JSON.stringify(legacy)){
     manualConflicts.push({id:t.id,name:t.name,rspoIds:['73767'],reason:'Duplikat Marcinowice: sprzeczne rejony ręczne – wymaga rozstrzygnięcia'});
     return true;
    }
    if(legacy.length&&!current.length&&!Object.hasOwn(overrides,'73767'))canonical.studentOrigins=originsFor([{id:'73767',students:canonical.registryStudents}],[],{'73767':legacy});
    duplicate.add(t);
    verifiedMerges.push({id:t.id,name:t.name,position:t.p,canonicalId:canonical.id,rspoIds:['73767'],reason:'Potwierdzony drugi zapis tej samej szkoły, ul. Kolejowa 18'});
    return false;
   }
   if(t.rspoIds?.length)return true;
   if(knownCampus(t,distance))return true;
   const kind=typeOf(t),near=verified.filter(({r,p})=>(kind===r.kind||kind==='unknown')&&distance(t.p,p)<=.12);
   if(!near.length)return true;
   if(t.capacity!==undefined||(t.studentOrigins||[]).length||String(t.id).startsWith('manual/')||t.rspo){
    manualConflicts.push({id:t.id,name:t.name,rspoIds:near.map(({r})=>r.id),reason:'Zachowano ręczny lub jawnie oznaczony generator obok SIO – sprawdź, czy nie jest duplikatem'});return true;
   }
   duplicate.add(t);return false;
  });
  const sharedCampuses=[];
  for(const t of final){
   if(t.rspoIds?.length)continue;
   const campus=knownCampus(t,distance);
   if(!campus||campus.rspo!=='86800')continue; // Witków is a separate RSPO institution.
   const canonical=final.find(u=>u.rspoIds?.length===1&&u.rspoIds.includes(campus.rspo));
   if(!canonical||typeOf(t)!=='primary'||t.capacity!==undefined||(t.studentOrigins||[]).length)continue;
   const group=canonical.sharedEnrollmentPool||{remaining:canonical.capacity,total:canonical.registryStudents};
   if(!Number.isFinite(group.remaining)||!Number.isFinite(group.total))continue;
   for(const site of [canonical,t]){
    site.sharedEnrollmentPool=group;
    site.sharedEnrollmentRspo=campus.rspo;
    // The existing manual and automatic allocators both debit capacity.
    // Share that one counter, but do not claim independent school totals.
    Object.defineProperty(site,'capacity',{enumerable:true,configurable:true,get:()=>group.remaining,set:n=>{group.remaining=Math.max(0,n)}});
   }
   t.schoolType='primary';t.schoolMunicipality=canonical.schoolMunicipality;
   sharedCampuses.push({id:t.id,canonicalId:canonical.id,rspo:campus.rspo,total:group.total,reason:'Wspólny limit SIO dla czynnych budynków; rozkład modelowy wg obwodów i odległości, nie dane o klasach'});
  }
  return {schools:final,report:{matched,unmatched:unmatched.filter(r=>!accepted.has(r.id)),added,recovered,manualConflicts,territoryFallback,verifiedMerges,sharedCampuses,matchedStudents:matched.reduce((s,r)=>s+r.students,0),suppressedDuplicates:[...duplicate].filter(t=>!claimed.has(t)).map(t=>t.id),duplicateDetails:[...duplicate].filter(t=>!claimed.has(t)&&!final.includes(t)).map(t=>({id:t.id,name:t.name,position:t.p}))}};
 }
 // The flow count is all generated school journeys, including returns.
 // Missing RSPO does not establish that a school has closed.
 function generatorAudit({diagnostics={},flows=[],report=null,closed=[],distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70)}={}){
  const rows=new Map(),conflicts=new Map((report?.manualConflicts||[]).map(r=>[String(r.id),r]));
  const put=(id,data)=>rows.set(String(id),{id:String(id),trips:0,students:null,...data});
  for(const [id,d] of Object.entries(diagnostics)){
   if(!d.generatorKinds?.includes('school')&&!d.schoolType&&!d.rspoIds?.length)continue;
   const conflict=conflicts.get(id),ids=d.rspoIds||[],campus=!ids.length&&knownCampus(d,distance);
   put(id,{name:d.name||id,position:d.position,rspoIds:ids,students:(d.studentsManual||0)+(d.studentsAutomatic||0),declared:d.registryStudents??d.studentsDeclared??null,relatedRspo:campus?.rspo??null,status:conflict?'conflict':ids.length?'matched':campus?'campus':report?'unverified':'no-register',reason:conflict?.reason||(d.sharedEnrollmentRspo?'Wspólny limit uczniów SIO dla kilku budynków; rozkład modelowy według obwodów i odległości':campus?.reason)||(!ids.length?(report?'Brak dopasowania do SIO; możliwa filia, inny budynek lub nieaktualny OSM':'Nie przeprowadzono dopasowania do rejestru'):null)});
  }
  for(const f of flows)if(f.kind==='school'){
   const id=String(f.poiId??'unknown');
   if(!rows.has(id))put(id,{name:id,position:null,status:'unverified',reason:'Potok bez diagnostyki generatora',rspoIds:[]});
   rows.get(id).trips+=Number(f.n)||0;
  }
  for(const r of closed)put(r.id,{...r,status:'closed',students:0,trips:0,rspoIds:[]});
  const merges=new Map((report?.verifiedMerges||[]).map(r=>[String(r.id),r]));
  for(const r of report?.duplicateDetails||[]){
   if(rows.has(String(r.id)))continue;
   const merge=merges.get(String(r.id));
   put(r.id,{...r,...merge,status:'duplicate',students:0,trips:0,reason:merge?.reason||'Zastąpiono oszacowanie dopasowanym generatorem SIO'});
  }
  return {registryAvailable:!!report,rows:[...rows.values()].sort((a,b)=>(a.status==='matched')-(b.status==='matched')||b.trips-a.trips||a.name.localeCompare(b.name,'pl'))};
 }
 async function assign({data,budget,schools,manual=[],locate,typeOf,distance,emit,stage=async()=>{},populationUnits={},catchments=null}){
  if(!valid(data))throw Error('Nieprawidłowa macierz uczniów GUS');
  const homes=[...budget.keys()],hc=new Map(homes.map(h=>[h,code(h.municipality)||code(locate(h.p))])),tc=new Map(schools.map(t=>[t,code(t.schoolMunicipality)||code(locate(t.p))])),tt=new Map(schools.map(t=>[t,typeOf(t)]));
  const population=new Map(),homeGroups=new Map(),schoolGroups=new Map(),relations=new Map(),used=new Map(),initial=new Map(budget);
  for(const h of homes){const a=hc.get(h);if(!a)continue;population.set(a,(population.get(a)||0)+h.n);if(!homeGroups.has(a))homeGroups.set(a,[]);homeGroups.get(a).push(h)}
  for(const t of schools){const b=tc.get(t),kind=tt.get(t);if(!b)continue;const k=key(kind,'',b);if(!schoolGroups.has(k))schoolGroups.set(k,[]);schoolGroups.get(k).push(t)}
  function relation(kind,a,b){const k=key(kind,a,b);if(!relations.has(k))relations.set(k,{kind,from:a,to:b,published:0,target:0,manual:0,automatic:0});return relations.get(k)}
  function record(h,t,n,isManual){const kind=tt.get(t),a=hc.get(h),b=tc.get(t);if(!used.has(h))used.set(h,{primary:0,secondary:0});if(types.includes(kind))used.get(h)[kind]+=n;if(a&&b&&a!==b&&types.includes(kind)){const r=relation(kind,a,b);r[isManual?'manual':'automatic']+=n}}
  for(const {h,t,n} of manual){initial.set(h,(initial.get(h)||0)+n);record(h,t,n,true)}
  let externalOut=0,externalIn=0;
  for(const kind of types)for(const [rawA,rawB,n] of data.flows[kind]){
   const a=code(rawA),b=code(rawB);if(a===b)continue;
   const hasHome=homeGroups.has(a),hasSchoolRegion=homeGroups.has(b)||schools.some(t=>tc.get(t)===b);
   if(!hasHome){if(hasSchoolRegion)externalIn+=n;continue}
   if(!hasSchoolRegion){externalOut+=n;continue}
   const r=relation(kind,a,b);r.published+=n;
  }
  for(const r of relations.values()){const pop=populationUnits[r.from]?.population;const factor=pop>0?Math.min(1,(population.get(r.from)||0)/pop):1;r.target=Math.round(r.published*factor)}
  function available(t){return t.n>0?Math.max(0,t.capacity??Infinity):0}
  function take(h,t,n){if(!n)return;budget.set(h,budget.get(h)-n);if(t.capacity!==undefined)t.capacity-=n;record(h,t,n,false);emit(h,t,n)}
  function edges(H,T,limit){const e=[];for(const h of H)if(budget.get(h)>0)for(const t of T)if(available(t)>0){const d=distance(h.p,t.p);if(d<=limit)e.push({h,t,d})}return e.sort((a,b)=>a.d-b.d||String(a.t.id).localeCompare(String(b.t.id)))}
  // Split scarce source budgets proportionally between published cross-gmina targets.
  const sourcePlans=new Map();for(const r of relations.values())if(r.target>r.manual){if(!sourcePlans.has(r.from))sourcePlans.set(r.from,[]);sourcePlans.get(r.from).push(r)}
  for(const [a,plans] of sourcePlans){
   const cap=(homeGroups.get(a)||[]).reduce((s,h)=>s+budget.get(h),0),total=plans.reduce((s,r)=>s+r.target-r.manual,0);
   const amounts=plans.map(r=>(r.target-r.manual)*Math.min(1,cap/Math.max(1,total)));
   let remain=Math.min(total,cap)-amounts.reduce((s,n)=>s+Math.floor(n),0);
   const order=amounts.map((n,i)=>[n%1,i]).sort((a,b)=>b[0]-a[0]);
   plans.forEach((r,i)=>r.plan=Math.floor(amounts[i]));for(let i=0;i<remain;i++)plans[order[i][1]].plan++;
  }
  const todo=[...relations.values()].filter(r=>r.plan>0).sort((a,b)=>b.plan-a.plan||key(a.kind,a.from,a.to).localeCompare(key(b.kind,b.from,b.to)));
  for(let i=0;i<todo.length;i++){
   const r=todo[i];if(i%10===0)await stage('GUS – dojazdy uczniów między gminami',i,todo.length);
   let left=r.plan;const H=homeGroups.get(r.from)||[],T=schoolGroups.get(key(r.kind,'',r.to))||[];
   const e=edges(H,T,Infinity);
   for(const fixed of [true,false])for(const {h,t} of e){if(!left)break;if((t.capacity!==undefined)!==fixed)continue;const n=Math.min(left,budget.get(h),available(t));take(h,t,n);left-=n}
  }
  // Estimate age cohorts only for residual local trips. Observed cross-gmina
  // and manually declared pupils are allocated first, not forced into 2:1.
  const localPrimary=new Map();
  for(const h of homes){const cap=budget.get(h),u=used.get(h)||{primary:0,secondary:0};localPrimary.set(h,Math.min(cap,Math.max(0,Math.round((initial.get(h)||0)*2/3)-u.primary)))}
  let localAssigned=0;
  // Address corrections apply only to residual local primary-school pupils.
  // Manual assignments and published cross-gmina flows have already been honored.
  const correction=catchments?{...catchments.stats,requested:0,assigned:0,capacityFallback:0,bySchool:[]}:null;
  if(catchments){
   const byId=new Map(),totals=new Map(),carry=new Map();
   for(const t of schools)if(tt.get(t)==='primary')for(const id of t.rspoIds||[])byId.set(String(id),t);
   const campusOf=(id,h)=>{
    const main=byId.get(id);if(!main?.sharedEnrollmentPool)return main;
    return schools.filter(t=>t.sharedEnrollmentPool===main.sharedEnrollmentPool).reduce((best,t)=>distance(h.p,t.p)<distance(h.p,best.p)?t:best,main);
   };
   for(const h of homes){
    const w=catchments.weights.get(h),p=localPrimary.get(h);if(!w||!p||!h.n)continue;
    const shares=[...w].map(([id,res])=>({id,desired:p*res/h.n})).filter(v=>v.desired>0);
    const total=Math.min(p,Math.round(shares.reduce((n,x)=>n+x.desired,0)));
    for(const x of shares)x.n=Math.floor(x.desired);
    let remaining=total-shares.reduce((n,x)=>n+x.n,0);
    shares.sort((a,b)=>(b.desired%1)-(a.desired%1)||(carry.get(b.id)||0)-(carry.get(a.id)||0)||a.id.localeCompare(b.id));
    for(let i=0;i<remaining&&i<shares.length;i++)shares[i].n++;
    for(const x of shares){
     carry.set(x.id,(carry.get(x.id)||0)+x.desired-x.n);
     const t=campusOf(x.id,h),n=t&&hc.get(h)===tc.get(t)?Math.min(x.n,budget.get(h),localPrimary.get(h),available(t)):0;
     if(!totals.has(x.id))totals.set(x.id,{rspo:x.id,name:t?.name||null,requested:0,assigned:0});
     const row=totals.get(x.id);row.requested+=x.n;row.assigned+=n;
     correction.requested+=x.n;correction.assigned+=n;
     if(n){take(h,t,n);localPrimary.set(h,localPrimary.get(h)-n);localAssigned+=n}
    }
   }
   // Registry enrolment is an observed count, not just a capacity ceiling.
   // If the estimated 2:1 age split underfills a school, distribute additional
   // pupils across its recognized catchment using remaining resident budgets.
   // Reserve each home's fractional catchment shares before any school takes
   // them, so overlapping catchments cannot double-count a pupil.
   const extra=new Map();let extraAssigned=0;
   for(const h of homes){
    const w=catchments.weights.get(h),left=budget.get(h);if(!w||!left||!h.n)continue;
    const shares=[...w].map(([id,res])=>({id,desired:left*res/h.n})).filter(x=>x.desired>0);
    const total=Math.min(left,Math.round(shares.reduce((n,x)=>n+x.desired,0)));
    for(const x of shares)x.n=Math.floor(x.desired);
    let remaining=total-shares.reduce((n,x)=>n+x.n,0);
    shares.sort((a,b)=>(b.desired%1)-(a.desired%1)||(carry.get(b.id)||0)-(carry.get(a.id)||0)||a.id.localeCompare(b.id));
    for(let i=0;i<remaining&&i<shares.length;i++)shares[i].n++;
    for(const x of shares){
     carry.set(x.id,(carry.get(x.id)||0)+x.desired-x.n);
     const t=byId.get(x.id);
     if(!x.n||!t||t.registryStudents===undefined||hc.get(h)!==tc.get(t)||!available(t))continue;
     if(!extra.has(x.id))extra.set(x.id,[]);
     extra.get(x.id).push({h,n:x.n});
    }
   }
   for(const [id,H] of extra){
    const t=byId.get(id),sum=H.reduce((n,x)=>n+x.n,0),target=Math.min(sum,available(t));
    if(!target)continue;
    const amounts=H.map(x=>({...x,w:target*x.n/sum}));
    let remain=target-amounts.reduce((n,x)=>n+Math.floor(x.w),0);
    amounts.sort((a,b)=>(b.w%1)-(a.w%1));
    for(const x of amounts){
     const n=Math.min(Math.floor(x.w)+(remain>0?1:0),x.n,budget.get(x.h),available(t));
     if(remain>0)remain--;
     if(!n)continue;
     take(x.h,campusOf(id,x.h)||t,n);localPrimary.set(x.h,Math.max(0,localPrimary.get(x.h)-n));
     localAssigned+=n;extraAssigned+=n;
     if(!totals.has(id))totals.set(id,{rspo:id,name:t.name,requested:0,assigned:0});
     const row=totals.get(id);row.requested+=n;row.assigned+=n;
     correction.requested+=n;correction.assigned+=n;
    }
   }
   correction.enrolmentTopUp=extraAssigned;
   correction.capacityFallback=correction.requested-correction.assigned;correction.bySchool=[...totals.values()];
  }
  for(const [a,H] of homeGroups){
   for(const kind of types){
    const T=schoolGroups.get(key(kind,'',a))||[],e=edges(H,T,kind==='primary'?5:25);
    for(const fixed of [true,false])for(const {h,t} of e){if((t.capacity!==undefined)!==fixed)continue;const p=localPrimary.get(h),n=Math.min(kind==='primary'?p:Math.max(0,budget.get(h)-p),budget.get(h),available(t));if(!n)continue;take(h,t,n);if(kind==='primary')localPrimary.set(h,p-n);localAssigned+=n}
   }
   const unknown=schools.filter(t=>tc.get(t)===a&&!types.includes(tt.get(t)));
   const e=edges(H,unknown,5);
   for(const fixed of [true,false])for(const {h,t} of e){if((t.capacity!==undefined)!==fixed)continue;const n=Math.min(budget.get(h),available(t));take(h,t,n);localAssigned+=n}
  }
  // If territorial lookup is missing, keep the old distance-based fallback
  // but do not count these trips as calibrated.
  const fallback=edges(homes.filter(h=>!hc.get(h)),schools,5);
  for(const fixed of [true,false])for(const {h,t} of fallback){if((t.capacity!==undefined)!==fixed)continue;take(h,t,Math.min(budget.get(h),available(t)))}
  const out=[...relations.values()].map(({plan,...r})=>({...r,assigned:r.manual+r.automatic,delta:r.manual+r.automatic-r.target}));
  return {schoolYear:data.schoolYear,suppressionBelow:data.suppressionBelow,relations:out,externalOut,externalIn,localAssigned,catchments:correction,unassigned:[...budget.values()].reduce((a,b)=>a+b,0),unknownSchools:schools.filter(t=>!types.includes(tt.get(t))).length};
 }
 return {VERSION,valid,schoolType,assign,matchRegister,mapSchools,schoolFlowView,normalizeOrigins,generatorAudit};
});
