/* Modal weights are calibration assumptions, not measured local demographics.
   Normalize against raw inter-cell passenger trips, before walking/assignment.
   Workplace overrides are fixed constraints, not multiplied or scaled. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.travellerShareModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=3;
 const GROUPS={
  preschool:['Przedszkolaki z opiekunem',.1],primary1:['Podstawówka I–III',.4],primary2:['Podstawówka IV–VI',.6],primary3:['Podstawówka VII–VIII',1.2],secondary:['Szkoła ponadpodstawowa <18',3],secondaryAdult:['Szkoła ponadpodstawowa 18+',2],student:['Studenci',2.5],work:['Pracujący',1],inactive:['Niepracujący',1.3],senior:['Emeryci i renciści',1.5],unknown:['Nieustalona grupa',1]
 };
 function schoolType(name){name=String(name||'').toLowerCase();if(/uniwersytet|politechnik|akademia|uczelnia|szkoła wyższa/.test(name))return 'student';if(/liceum|technikum|branżow|zawodow|ponadpodstaw|szkół średnich|\blo\b/.test(name))return 'secondary';if(/podstawow|\b(?:p?sp)\s*(?:nr\.?\s*)?\d/.test(name))return 'primary';return 'unknown'}
 const primary=[['primary1',3/8],['primary2',3/8],['primary3',2/8]],secondary=[['secondary',.75],['secondaryAdult',.25]];
 const generatorKey=(kind,id)=>JSON.stringify([String(kind),String(id)]);
 const CLASSIFICATIONS={primary:'Szkoła podstawowa (mieszane klasy)',secondaryMix:'Szkoła ponadpodstawowa (mieszany wiek)',...Object.fromEntries(Object.entries(GROUPS).map(([k,[label]])=>[k,label]))};
 function normalizeOverrides(input){const result={};for(const [k,v] of Object.entries(input||{})){try{const pair=JSON.parse(k);if(Array.isArray(pair)&&pair.length===2&&pair.every(x=>typeof x==='string'&&x.length)&&['work','school','kindergarten','shop','clinic','hospital','office','tourism'].includes(pair[0])&&Object.hasOwn(CLASSIFICATIONS,v))result[generatorKey(...pair)]=v}catch{}}return result}
 const DEFAULT_MIX={generalSenior:.30,generalInactive:.15,medicalSenior:.60,medicalInactive:.15};
 function mix(f,diagnostics={},composition=DEFAULT_MIX,overrides={}){
  const classification=f.poiId==null?null:overrides[generatorKey(f.kind,f.poiId)];
  if(classification==='primary')return primary;
  if(classification==='secondaryMix')return secondary;
  if(Object.hasOwn(GROUPS,classification))return [[classification,1]];
  if(Object.hasOwn(GROUPS,f.travellerGroup))return [[f.travellerGroup,1]];
  if(f.kind==='work')return [['work',1]];
  if(f.kind==='rail')return [['unknown',1]];
  // A generated kindergarten flow already includes escort(s). Use the same
  // probability for the child and escort, never assign their journeys separately.
  if(f.kind==='kindergarten')return [['preschool',1]];
  if(f.kind==='school'){
   const t=f.schoolType||diagnostics[f.poiId]?.schoolType||schoolType(diagnostics[f.poiId]?.name);
   if(t==='primary')return primary;if(t==='secondary')return secondary;if(t==='student')return [['student',1]];
   return [['unknown',1]];
  }
  // Explicit adjustable assumptions for the otherwise unknown age/status mix.
  const prefix=['clinic','hospital'].includes(f.kind)?'medical':'general';
  const senior=composition[prefix+'Senior'],inactive=composition[prefix+'Inactive'];
  return [['senior',senior],['inactive',inactive],['unknown',1-senior-inactive]].filter(([,p])=>p>0);
 }
 function normalizeWeights(input={}){return Object.fromEntries(Object.entries(GROUPS).map(([k,[,d]])=>{const raw=input[k],n=Number(raw);return [k,raw!==''&&raw!=null&&Number.isFinite(n)&&n>=0&&n<=10?n:d]}))}
 function create(records,{target,key,weights={},diagnostics={},density=()=>1,composition=DEFAULT_MIX,overrides={}}){
  if(!Number.isFinite(target)||target<0||target>1)throw Error('Udział KZ musi wynosić 0–100%.');
  weights=normalizeWeights(weights);overrides=normalizeOverrides(overrides);composition={...DEFAULT_MIX,...composition};
  for(const prefix of ['general','medical']){const a=composition[prefix+'Senior'],b=composition[prefix+'Inactive'];if(![a,b].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||a+b>1)throw Error('Udziały emerytów i niepracujących muszą sumować się do najwyżej 100%.');}
  const rows=new WeakMap(),bins=new Map(),groups=Object.fromEntries(Object.entries(GROUPS).map(([k,[label]])=>[k,{key:k,label,weight:weights[k],raw:0,potential:0}]));
  let raw=0,fixed=0,available=0,railRaw=0;
  function describe(f){
   const parts=mix(f,diagnostics,composition,overrides),d=Number(density(f)),override=f.kind==='work'?diagnostics[f.poiId]?.transitShare:null;
   const locked=typeof override==='number'&&Number.isFinite(override)&&override>=0&&override<=100?override/100:null;
   return {parts,locked,components:parts.map(([k,p])=>[k,p,weights[k]*Math.max(0,Number.isFinite(d)?d:1)])};
  }
  for(const f of records){const r=describe(f);const n=Number(f.n);if(!Number.isFinite(n)||n<0)throw Error('Nieprawidłowa liczba podróży');if(key(f.a)===key(f.b))continue;
   if(f.kind==='rail'){railRaw+=n;continue;}
   raw+=n;for(const [k,p,c] of r.components){const q=n*p;groups[k].raw+=q;if(r.locked!==null)fixed+=q*r.locked;else if(c>0){available+=q;bins.set(c,(bins.get(c)||0)+q)}}
  }
  const requested=target*raw,tol=Math.max(1e-7,raw*1e-10),lower=fixed,upper=fixed+available;
  if(raw&&(requested<lower-tol||requested>upper+tol))throw Error('Docelowy udział KZ '+(100*target).toFixed(2)+'% jest niemożliwy przy ręcznych udziałach zakładów i wagach. Zakres: '+(100*lower/raw).toFixed(2)+'–'+(100*upper/raw).toFixed(2)+'%.');
  const sorted=[...bins].sort((a,b)=>a[0]-b[0]);let lo=0,hi=sorted.length?1/sorted[0][0]:0;
  const total=s=>fixed+sorted.reduce((n,[v,count])=>n+Math.min(1,s*v)*count,0);
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(total(m)<requested)lo=m;else hi=m}
  const scale=requested<=lower?0:(lo+hi)/2;
  const component=(r,c)=>r.locked??Math.min(1,scale*c);
  const rate=r=>Math.max(0,Math.min(1,r.components.reduce((n,[k,p,c])=>n+p*component(r,c),0)));
  const share=f=>f.kind==='rail'?1:(rows.get(f)??rate(describe(f)));
  for(const f of records){if(f.kind==='rail')continue;const r=describe(f);rows.set(f,rate(r));if(key(f.a)===key(f.b))continue;for(const [k,p,c] of r.components)groups[k].potential+=Number(f.n)*p*component(r,c)}
  const potential=Object.values(groups).reduce((n,g)=>n+g.potential,0);
  share.summary={version:VERSION,target:target*100,actual:raw?100*potential/raw:0,raw,potential,railRaw,totalPotential:potential+railRaw,fixed,scale,groups:Object.values(groups),composition,generatorOverrides:overrides,method:'estimated purpose mix and school type; no local age census'};
  return share;
 }
 return {VERSION,GROUPS,CLASSIFICATIONS,DEFAULT_MIX,generatorKey,normalizeOverrides,schoolType,mix,normalizeWeights,create};
});
