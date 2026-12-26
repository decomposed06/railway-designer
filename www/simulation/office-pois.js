// Shared classifier and de-duplicated destinations for map and demand generator.
// Relative attractiveness and catchment multipliers are modelling assumptions,
// not measured visitor counts. Range is multiplied by the configured office radius.
const publicOfficeModel=(()=>{
 const normalize=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').trim();
 function classify(f){
  const t=f.properties?.tags||{},name=normalize(t.name||f.properties?.name),gov=normalize(t.government),office=normalize(t.office),amenity=normalize(t.amenity);
  // A stop or a street named after an institution is not an institution.
  if(t.highway||t.public_transport||t.railway||t.place||t.shop||['bus_station','parking','clinic','doctors','hospital','restaurant','cafe'].includes(amenity)||/^(parking|przystanek|ksero)\b/.test(name))return null;
  const type=(label,weight,rangeFactor,scope='distance')=>({label,weight,rangeFactor,scope});
  if(/wydzial .*cudzoziemcow|spraw cudzoziemcow|wydzial paszportow|punkt paszportow|biuro paszportow/.test(name)||['immigration','passport'].includes(gov))return type('Sprawy cudzoziemców / paszporty',16,4,'province');
  if(/urz(ad|edu) marszalkowski|urz(ad|edu) marszalkowskiego/.test(name))return type('Urząd marszałkowski',16,4,'province');
  if(/urz(ad|edu) wojewodzki|delegatura .*urz(edu|ad) wojewodzki/.test(name)||['regional_government','provincial_government'].includes(gov))return type('Urząd wojewódzki / delegatura',16,4,'province');
  if(/starostwo|urzad powiatowy/.test(name)||['county_government','district_government'].includes(gov))return type('Starostwo powiatowe',12,2.5,'county');
  if(/\bzus\b|zaklad ubezpieczen spolecznych/.test(name)||['social_security','social_insurance'].includes(gov))return type('ZUS / ubezpieczenia społeczne',12,2.5,'preferCounty');
  if(/\bkrus\b|kasa rolniczego ubezpieczenia spolecznego/.test(name))return type('KRUS',7,2.5,'preferCounty');
  if(/\bnfz\b|narodowy fundusz zdrowia/.test(name)||gov==='health_insurance')return type('NFZ',9,2.5,'preferProvince');
  if(/prokuratur/.test(name)||['prosecutor','prosecution'].includes(gov))return type('Prokuratura',5,2,'preferCounty');
  if(/\bsad (rejonowy|okregowy|apelacyjny|administracyjny|wojewodzki|najwyzszy)|\bsad w\b/.test(name)||amenity==='courthouse')return type('Sąd',9,2.5,'preferCounty');
  if(/urz(ad|edu) skarbow|izba administracji skarbowej/.test(name)||office==='tax'||['tax','tax_office','revenue'].includes(gov))return type('Urząd skarbowy',9,2,'preferCounty');
  if(/wydzial komunikacji|rejestracja pojazdow|prawa jazdy/.test(name))return type('Wydział komunikacji',14,2,'county');
  if(/biuro obslugi mieszkancow|biuro obslugi mieszkanca|centrum obslugi mieszkancow|centrum obslugi mieszkanca|biuro obslugi interesantow/.test(name)||name==='bom')return type('Obsługa mieszkańców',14,2,'municipality');
  if(/wydzial spraw obywatelskich|urz(ad|edu) stanu cywilnego/.test(name)||name==='usc')return type('Sprawy obywatelskie / USC',9,1.5,'municipality');
  if(/urz(ad|edu) (miejski|miasta|gminy|dzielnicy)/.test(name)||amenity==='townhall'||['municipal_government','local_government'].includes(gov))return type('Urząd miasta / gminy',8,1,'municipality');
  if(/urz(ad|edu) pracy|\bpup\b/.test(name)||gov==='employment_agency')return type('Urząd pracy',10,2.5,'preferCounty');
  if(office==='government'||office==='administrative'||office==='tax'||(gov&&gov!=='no')||amenity==='public_building'||f.properties?.categories?.includes('office'))return type('Inny urząd / budynek publiczny',2,1);
  return null;
 }
 function center(f){const g=f.geometry;if(!g)return null;if(g.type==='Point')return [g.coordinates[1],g.coordinates[0]];const ring=g.type==='Polygon'?g.coordinates[0]:g.type==='MultiPolygon'?g.coordinates[0][0]:null;if(!ring?.length)return null;let x=0,y=0;for(const p of ring){x+=p[0];y+=p[1]}return [y/ring.length,x/ring.length]}
 const distance=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*70);
 function targets(features){
  const candidates=[];for(const f of features){const info=classify(f);if(!info)continue;const p=center(f);if(!p||!p.every(Number.isFinite))continue;const name=f.properties?.tags?.name||f.properties?.name||'';candidates.push({f,p,id:f.id,name,n:1,...info})}
  // Prefer a named, specifically classified object over an anonymous building
  // with the same nearby mapped function; keep different named institutions.
  candidates.sort((a,b)=>Number(!!b.name)-Number(!!a.name)||b.weight-a.weight);
  const out=[];for(const t of candidates){const duplicate=out.find(v=>distance(v.p,t.p)<.15&&(normalize(v.name)===normalize(t.name)||(!v.name||!t.name)&&(v.label===t.label||v.weight===2||t.weight===2)));if(duplicate){if(t.id!=null&&String(t.id)!==String(duplicate.id))duplicate.aliases.push(String(t.id));continue}out.push({...t,aliases:[]})}return out;
 }

 // The actual administrative service area is distinct from the office address.
 // Codes are TERYT TERC (province 2 / county 4 / municipality 7 characters).
 function territories(data){
  const features=Array.isArray(data?.features)?data.features:[],units=new Map();
  function bounds(ring){let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [x,y] of ring){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}return [x0,y0,x1,y1]}
  function inBounds(x,y,b){return x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3]}
  function ringContains(x,y,ring){
   let inside=false;
   for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j],dx=xj-xi,dy=yj-yi;
    if((dx||dy)&&Math.abs((x-xi)*dy-(y-yi)*dx)<1e-12&&x>=Math.min(xi,xj)-1e-10&&x<=Math.max(xi,xj)+1e-10&&y>=Math.min(yi,yj)-1e-10&&y<=Math.max(yi,yj)+1e-10)return true;
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
   }return inside
  }
  for(const f of features){const code=String(f.properties?.code||'');if(!/^(?:\d{2}|\d{4}|\d{7})$/.test(code))continue;const g=f.geometry,polys=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];const parts=polys.filter(p=>p?.[0]?.length>=4).map(p=>({rings:p,box:bounds(p[0])}));if(parts.length)units.set(code,{code,name:f.properties.name||code,prefix:f.properties.prefix||'',parts})}
  const municipal=[...units.values()].filter(u=>u.code.length===7),counties=[...units.values()].filter(u=>u.code.length===4),provinces=[...units.values()].filter(u=>u.code.length===2);
  const available=municipal.length>0&&counties.length>0;
  function contains(u,p){const [y,x]=p;return u.parts.some(({rings,box})=>inBounds(x,y,box)&&ringContains(x,y,rings[0])&&!rings.slice(1).some(ring=>ringContains(x,y,ring)))}
  const cache=new Map();
  function locate(p){if(!p||!available)return {};const k=p.join(',');if(cache.has(k))return cache.get(k);const m=municipal.find(u=>contains(u,p)),c=m?m.code.slice(0,4):counties.find(u=>contains(u,p))?.code,v=c?c.slice(0,2):provinces.find(u=>contains(u,p))?.code;const a={municipality:m?.code,county:c,province:v};cache.set(k,a);return a}
  const scopeLength={municipality:7,county:4,province:2};
  const description=c=>{const u=units.get(c);return u?(u.prefix?u.prefix+' ':'')+u.name+' ('+c+')':c==='02'?'województwo dolnośląskie (02)':c};
  function municipalityByName(t,loc){
   const name=normalize(t.name),isRural=/urz(ad|edu) gminy\b/.test(name),isUrban=/urz(ad|edu) (miejski|miasta)\b/.test(name);
   if(!isRural&&!isUrban)return null;
   // Stem matching accommodates names such as Świdnica / Świdnicy.
   const stem=u=>normalize(u.name).replace(/^gmina(?: miejska| wiejska| miejsko-wiejska)?\s+/,'').replace(/[aeouyi]$/,'');
   const matched=municipal.filter(u=>{const n=stem(u);return n.length>=4&&name.includes(n)});
   const preferred=matched.filter(u=>isRural?u.code.endsWith('2')||u.code.endsWith('3'):u.code.endsWith('1')||u.code.endsWith('3'));
   const select=preferred.length?preferred:matched;
   if(select.length===1)return select[0].code;
   if(select.length>1&&loc.municipality&&select.some(u=>u.code===loc.municipality))return loc.municipality;
   // An unnamed Urząd Gminy in a city may serve a separate rural gmina
   // of the same name; prefer the rural entity when it is unambiguous.
   if(isRural&&loc.municipality){const here=units.get(loc.municipality);const rural=here?municipal.filter(u=>u.code.endsWith('2')&&stem(u)===stem(here)):[];if(rural.length===1)return rural[0].code}
   return null;
  }
  function service(t){
   const sc=t.scope||'distance';
   if(!available)return {scope:sc,codes:[],source:'Brak granic – model odległościowy'};
   const override=data?.overrides?.[String(t.id)];
   if(Array.isArray(override)&&override.length&&override.every(c=>typeof c==='string'&&(units.has(c)||c==='02'))){return {scope:'explicit',codes:[...new Set(override)],source:'Jawnie przypisany obszar obsługi'}}
   const loc=locate(t.p),name=normalize(t.name);
   let code=null,source='Granice właściwej jednostki (model)';
   if(sc==='municipality'){const named=municipalityByName(t,loc);code=named||loc.municipality;if(named&&named!==loc.municipality)source='Jednostka rozpoznana po nazwie urzędu'}
   else if(sc==='county'){
    code=loc.county;
    // The Wałbrzych land county has its seat in the separate city-county.
    // City departments stay with the city; a starostwo serves the land county.
    const starostwo=t.label==='Starostwo powiatowe'||/starostw|powiat walbrzyski/.test(name);
    if(starostwo&&loc.county==='0265'&&units.has('0221')){code='0221';source='Siedziba powiatu ziemskiego w mieście na prawach powiatu'}
   }else if(sc==='province')code=loc.province;
   else if(sc==='preferCounty'){code=loc.county;source='Preferencja powiatowa (nie właściwość ustawowa)'}
   else if(sc==='preferProvince'){code=loc.province;source='Preferencja wojewódzka (nie właściwość ustawowa)'}
   return {scope:sc,codes:code?[code]:[],source:code?source:'Brak ustalonego obszaru – model odległościowy'};
  }
  function match(origin,area){
   if(!area?.codes?.length)return {allowed:true,territorial:false,multiplier:1};
   const matched=area.codes.some(c=>origin?.[c.length===7?'municipality':c.length===4?'county':'province']===c);
   if(area.scope==='preferCounty'||area.scope==='preferProvince')return {allowed:true,territorial:false,multiplier:matched?2:1};
   if(matched)return {allowed:true,territorial:true,multiplier:1};
   // If the origin is known at this level, never send it across a strict
   // territorial border. With missing origin geometry don't claim a match;
   // use the distance fallback only if a broader known unit is compatible.
   const unknownCompatible=area.codes.some(c=>{
    const loc=origin?.[c.length===7?'municipality':c.length===4?'county':'province'];
    if(loc)return false;
    return (!origin?.province||origin.province===c.slice(0,2))&&(!origin?.county||c.length<4||origin.county===c.slice(0,4));
   });
   return {allowed:unknownCompatible,territorial:false,multiplier:1};
  }
  function describe(area){const codes=area?.codes||[];return codes.length?area.source+': '+codes.map(description).join(', '):area?.source||'Model odległościowy'}
  return {available,locate,service,match,describe,counts:{municipalities:municipal.length,counties:counties.length,provinces:provinces.length}};
 }
 // A blank override means automatic; zero is a deliberate disabled generator.
 function normalizeOverrides(data){
  const out={};for(const [id,n] of Object.entries(data||{}))if(/^(node|way|relation)\/\d+$/.test(id)&&Number.isInteger(n)&&n>=0&&n<=1000000)out[id]=n;return out;
 }
 function overrideFor(t,overrides){
  for(const id of [String(t.id),...(t.aliases||[])])if(Object.hasOwn(overrides,id))return overrides[id];return null;
 }
 // A declared number REPLACES the original estimate for this destination.
 // Distribute it over eligible inhabited cells proportionally to population,
 // territorial preference and the same distance deterrence used by the model.
 function declaredOrigins(t,homes,n,{territories,range,distance}){
  if(!n)return {allocations:[],assigned:0,unassigned:0};
  const candidates=[],radius=Math.max(.1,range*(t.rangeFactor||1));
  let max=-Infinity;for(const h of homes){
   if(!(h.n>0))continue;const d=distance(h.p,t.p),relation=territories.match(territories.locate(h.p),t.service);
   if(!relation.allowed||(!relation.territorial&&d>radius)||!(relation.multiplier>0)||!Number.isFinite(d))continue;
   const log=Math.log(h.n)+Math.log(relation.multiplier)-4.5*d/radius;max=Math.max(max,log);candidates.push({h,relation,log});
  }
  if(!candidates.length)return {allocations:[],assigned:0,unassigned:n};
  let sum=0;for(const v of candidates){v.w=Math.exp(v.log-max);sum+=v.w}
  let assigned=0;for(const v of candidates){const q=n*v.w/sum;v.n=Math.floor(q);v.frac=q-v.n;assigned+=v.n}
  candidates.sort((a,b)=>b.frac-a.frac||a.h.p[0]-b.h.p[0]||a.h.p[1]-b.h.p[1]);
  for(let i=0;i<n-assigned;i++)candidates[i].n++;
  return {allocations:candidates.filter(v=>v.n>0),assigned:n,unassigned:0};
 }
 return {classify,targets,center,territories,normalizeOverrides,overrideFor,declaredOrigins};
})();
