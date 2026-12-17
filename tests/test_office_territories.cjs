// node tests/test_office_territories.cjs
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const cx=vm.createContext({});vm.runInContext(fs.readFileSync('www/simulation/office-pois.js','utf8')+';globalThis.office=publicOfficeModel;',cx);
const model=cx.office;
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]];
const f=(code,name,rings,prefix='')=>({properties:{code,name,prefix},geometry:{type:'Polygon',coordinates:rings}});
const city=rect(16.2,50.7,16.3,50.8),rural=rect(16.1,50.6,16.4,50.9);
const data={features:[
 f('0265','Wałbrzych',[city]),f('0265011','Wałbrzych',[city],'gmina miejska'),
 f('0221','powiat wałbrzyski',[rural,city]),f('0221012','Gmina A',[rect(16.1,50.6,16.2,50.9)],'gmina wiejska'),
 f('0219','powiat świdnicki',[rect(16.4,50.6,16.8,50.9)]),
 f('0219011','Świdnica',[rect(16.4,50.6,16.6,50.9)],'gmina miejska'),
 f('0219022','Świdnica',[rect(16.6,50.6,16.8,50.9)],'gmina wiejska')
],overrides:{'node/1':['0221012','0219022']}};
const a=model.territories(data);
assert(a.available);
const c=a.locate([50.75,16.25]),w=a.locate([50.75,16.15]),su=a.locate([50.75,16.5]),sr=a.locate([50.75,16.7]);
assert.equal(c.county,'0265');assert.equal(w.county,'0221');assert.equal(sr.municipality,'0219022');
const target=(name,p,id='node/2')=>({name,p,id,...model.classify({properties:{tags:{name}}})});
const star=a.service(target('Starostwo Powiatowe w Wałbrzychu',[50.75,16.25]));
assert.equal(star.codes[0],'0221');assert(a.match(w,star).territorial);assert(!a.match(c,star).allowed);
const cityhall=a.service(target('Urząd Miejski w Wałbrzychu',[50.75,16.25]));
assert.equal(cityhall.codes[0],'0265011');assert(!a.match(w,cityhall).allowed);assert(a.match(c,cityhall).territorial);
const ruralGmina=a.service(target('Urząd Gminy Świdnica',[50.75,16.5]));
assert.equal(ruralGmina.codes[0],'0219022');assert(a.match(sr,ruralGmina).territorial);assert(!a.match(su,ruralGmina).allowed);
const override=a.service(target('ZUS',[50.75,16.5],'node/1'));
assert(a.match(sr,override).territorial);assert(a.match(w,override).allowed);assert(!a.match(c,override).allowed);
const soft=a.service(target('Sąd Rejonowy',[50.75,16.25]));
assert(a.match(w,soft).allowed);assert(a.match(c,soft).multiplier>a.match(w,soft).multiplier);
assert(model.territories(null).match(c,model.territories(null).service(target('Urząd Miejski',[50.75,16.25]))).allowed);
// A polygon hole must not be identified as the surrounding county.
assert.equal(a.locate([50.75,16.25]).county,'0265');
console.log('Office jurisdictions: city-county, rural gmina seat, overrides, and fallback OK');
