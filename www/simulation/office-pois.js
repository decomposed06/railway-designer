// Shared classifier and de-duplicated destinations for map and demand generator.
// Relative attractiveness and catchment multipliers are modelling assumptions,
// not measured visitor counts. Range is multiplied by the configured office radius.
const publicOfficeModel=(()=>{
 const normalize=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l').trim();
 function classify(f){
  const t=f.properties?.tags||{},name=normalize(t.name||f.properties?.name),gov=normalize(t.government),office=normalize(t.office),amenity=normalize(t.amenity);
  // A stop or a street named after an institution is not an institution.
  if(t.highway||t.public_transport||t.railway||t.place||t.shop||['bus_station','parking','clinic','doctors','hospital','restaurant','cafe'].includes(amenity)||/^(parking|przystanek|ksero)\b/.test(name))return null;
  const type=(label,weight,rangeFactor)=>({label,weight,rangeFactor});
  if(/wydzial .*cudzoziemcow|spraw cudzoziemcow|wydzial paszportow|punkt paszportow|biuro paszportow/.test(name)||['immigration','passport'].includes(gov))return type('Sprawy cudzoziemców / paszporty',16,4);
  if(/urz(ad|edu) wojewodzki|delegatura .*urz(edu|ad) wojewodzki/.test(name)||['regional_government','provincial_government'].includes(gov))return type('Urząd wojewódzki / delegatura',16,4);
  if(/starostwo|urzad powiatowy/.test(name)||['county_government','district_government'].includes(gov))return type('Starostwo powiatowe',12,2.5);
  if(/\bzus\b|zaklad ubezpieczen spolecznych/.test(name)||['social_security','social_insurance'].includes(gov))return type('ZUS / ubezpieczenia społeczne',12,2.5);
  if(/\bkrus\b|kasa rolniczego ubezpieczenia spolecznego/.test(name))return type('KRUS',7,2.5);
  if(/\bnfz\b|narodowy fundusz zdrowia/.test(name)||gov==='health_insurance')return type('NFZ',9,2.5);
  if(/prokuratur/.test(name)||['prosecutor','prosecution'].includes(gov))return type('Prokuratura',5,2);
  if(/\bsad (rejonowy|okregowy|apelacyjny|administracyjny|wojewodzki|najwyzszy)|\bsad w\b/.test(name)||amenity==='courthouse')return type('Sąd',9,2.5);
  if(/urz(ad|edu) skarbow|izba administracji skarbowej/.test(name)||office==='tax'||['tax','tax_office','revenue'].includes(gov))return type('Urząd skarbowy',9,2);
  if(/wydzial komunikacji|rejestracja pojazdow|prawa jazdy|biuro obslugi mieszkancow|biuro obslugi mieszkanca|centrum obslugi mieszkancow|centrum obslugi mieszkanca|biuro obslugi interesantow/.test(name)||name==='bom')return type('Wydział komunikacji / obsługa mieszkańców',14,2);
  if(/wydzial spraw obywatelskich|urz(ad|edu) stanu cywilnego/.test(name)||name==='usc')return type('Sprawy obywatelskie / USC',9,1.5);
  if(/urz(ad|edu) (miejski|miasta|gminy|dzielnicy)/.test(name)||amenity==='townhall'||['municipal_government','local_government'].includes(gov))return type('Urząd miasta / gminy',8,1);
  if(/urz(ad|edu) pracy|\bpup\b/.test(name)||gov==='employment_agency')return type('Urząd pracy',10,2.5);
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
  const out=[];for(const t of candidates){if(out.some(v=>distance(v.p,t.p)<.15&&(normalize(v.name)===normalize(t.name)||(!v.name||!t.name)&&(v.label===t.label||v.weight===2||t.weight===2))))continue;out.push(t)}return out;
 }
 return {classify,targets,center};
})();
