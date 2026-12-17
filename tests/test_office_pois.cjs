// Run from the repository root: node tests/test_office_pois.cjs
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const cx=vm.createContext({});vm.runInContext(fs.readFileSync('www/simulation/office-pois.js','utf8')+';globalThis.office=publicOfficeModel;',cx);
const f=(name,lat=50.8,lon=16.3,t={})=>({id:name,properties:{tags:{name,...t}},geometry:{type:'Point',coordinates:[lon,lat]}});
const types=[['Urząd Wojewódzki',16],['Starostwo Powiatowe',12],['ZUS Oddział',12],['Urząd Skarbowy',9],['Sąd Rejonowy',9],['Prokuratura Rejonowa',5],['Powiatowy Urząd Pracy',10],['Wydział Komunikacji',14],['Biuro Obsługi Mieszkańców',14],['Narodowy Fundusz Zdrowia',9],['KRUS',7],['Urząd Stanu Cywilnego',9],['Wydział Paszportowy',16],['Urząd Miejski',8]];
for(const [name,w] of types){const info=cx.office.classify(f(name));assert.equal(info?.weight,w,name)}
assert.equal(cx.office.classify(f('ZUS',50.8,16.3,{highway:'bus_stop'})),null);
assert.equal(cx.office.classify(f('Przychodnia NFZ',50.8,16.3,{amenity:'clinic'})),null);
assert.equal(cx.office.classify(f('Sklep obok Urzędu Miejskiego',50.8,16.3,{shop:'convenience'})),null);
assert.equal(cx.office.targets([f('ZUS'),f('ZUS',50.8001),f('Urząd Miejski',50.8001)]).length,2);
assert.equal(cx.office.targets([f('ZUS'),f('',50.8001,16.3,{office:'government'})]).length,1);
console.log('Office classifier and deduplication OK');
