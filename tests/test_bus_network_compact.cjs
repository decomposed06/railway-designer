const assert=require('node:assert/strict');
const {test}=require('node:test');
const m=require('../www/simulation/network-compact.js');
const k=p=>p.join(',');
const h=n=>Array(24).fill(n);
const route=(path,km,peak)=>({path,km,stops:[0,path.length-1],hourly:h(peak),hourlyProfile:h(peak),tier:'peripheral'});

test('scalanie zachowuje wszystkie stare przystanki, odrzuca pętlę i zbyt długi przebieg',()=>{
 const a=route([[0,0],[0,1],[0,2]],2,40),b=route([[0,3],[0,4]],1,10);
 const link={path:[[0,2],[0,3]],km:1};
 const l=m.join(a,b,link,k,10);
 assert.deepEqual(l.stops,[0,2,3,4]);assert.equal(l.km,4);assert.equal(l.hourlyProfile[0],40);
 assert.equal(m.join(a,b,link,k,3),null);
 assert.equal(m.join(a,route([[0,3],[0,1]],1,10),link,k,10),null);
});

test('takt wspólnej linii wynika z najbardziej obciążonego odcinka',()=>{
 const low=h(5),high=h(10);high[7]=180;
 const p=m.combinedProfile(low,high);
 const merged=m.estimateService(20,p,.75);
 const short=m.estimateService(5,p,.75);
 assert.ok(merged);assert.ok(short);
 assert.ok(merged.intervals[7]<merged.intervals[12]);
 assert.ok(merged.buses>=short.buses);assert.ok(merged.vehicleKm>short.vehicleKm);
 const types={mini:30,solo:80,articulated:120};
 p.forEach((v,i)=>assert.ok(v<=60/merged.intervals[i]*types[merged.type]*.75+1e-8));
 assert.equal(m.estimateService(8,h(541),.75),null);
});

test('kandydaci zawierają dłuższe warianty, nie zmieniają wejścia i nie odwracają dróg bez zgody grafu',async()=>{
 const lines=[route([[0,0],[0,1]],1,10),route([[0,1],[0,2]],1,20),route([[0,2],[0,3]],1,30)];
 const before=JSON.stringify(lines);
 const opts={distance:(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),pointKey:k,
  route:async()=>null,canReverse:()=>false,preferredKm:3,maxKm:4};
 const r=await m.candidates(lines,opts);
 assert.equal(JSON.stringify(lines),before);
 assert.ok(r.routes.some(l=>l.parts.length===3&&l.km===3));
 assert.ok(r.routes.every(l=>l.path[0][1]<l.path.at(-1)[1]&&l.service));
 const blocked=await m.candidates([route([[0,0],[0,1]],1,1000),lines[1]],opts);
 assert.equal(blocked.routes.length,0);
});

test('weryfikacja rzeczywistej obsługi wymaga tego samego popytu, nie celu liczby linii',()=>{
 const base={served:100,weightedId:'x'},trial={served:98,direct:60,weightedId:'x'};
 assert.equal(m.verifyQuality(base,trial,.02).ok,true);
 assert.equal(m.verifyQuality(base,{...trial,served:97},.02).ok,false);
 assert.throws(()=>m.verifyQuality(base,{...trial,weightedId:'y'},.02),/Popyt/);
 assert.deepEqual(m.settings('2'),{loss:.02});
 assert.throws(()=>m.settings(''),/utrata/);
});

test('przywracanie linii premiuje rzeczywiście nieobsłużoną relację',()=>{
 const a={cells:new Set(['0,0']),boarding:1000},b={cells:new Set(['0,0','0,1']),boarding:1};
 const order=m.recoveryOrder([a,b],[{a:[0,0],b:[0,1],n:100,reason:'origin'}],k);
 assert.equal(order[0],b);
});

test('historyczny brak kierunku nie blokuje porównania, ale nie jest dopuszczalny w nowym projekcie',()=>{
 const variant={path:[[0,0],[0,1]]};
 const a={name:'1',directionVariants:[variant,variant]},
       b={name:'61',directionVariants:[variant,null]},
       c={name:'3',oneWay:true,directionVariants:[variant]};
 const all=[a,b,c],get=l=>l.directionVariants;
 const reference=m.directionalRoutes(all,get,'reference');
 assert.equal(reference.routes,all);
 assert.deepEqual(reference.issues,['61']);
 const working=m.directionalRoutes(all,get,'working');
 assert.deepEqual(working.routes,[a,c]);
 assert.deepEqual(working.issues,['61']);
 assert.throws(()=>m.directionalRoutes(all,get),/61/);
 assert.throws(()=>m.directionalRoutes([b],get,'working'),/Żadna linia/);
 assert.deepEqual(b.directionVariants,[variant,null]);
});

test('przedłużenie pobliskiej linii na obu krańcach zachowuje wszystkie stare przystanki',()=>{
 const line={path:[[0,0],[0,1],[0,2],[0,3]],km:3,stops:[0,1,3]};
 const before=JSON.stringify(line);
 const end=m.extendTerminal(line,{path:[[0,3],[0,4],[0,5]],km:2},'end',k,10);
 assert.deepEqual(end.stops,[0,1,3,5]);assert.equal(end.km,5);assert.equal(end.shift,0);
 const start=m.extendTerminal(line,{path:[[0,-2],[0,-1],[0,0]],km:2},'start',k,10);
 assert.deepEqual(start.stops,[0,2,3,5]);assert.equal(start.shift,2);
 assert.equal(JSON.stringify(line),before);
 assert.equal(m.extendTerminal(line,{path:[[0,3],[0,4],[0,1]],km:2},'end',k,10),null);
 assert.equal(m.extendTerminal(line,{path:[[0,3],[0,4]],km:1},'end',k,3),null);
 assert.equal(m.extendTerminal({...line,circular:true},{path:[[0,3],[0,4]],km:1},'end',k,10),null);
 assert.equal(m.extendTerminal(line,{path:[[0,2],[0,4]],km:1},'end',k,10),null);
});

test('dociągnięcie do zakładu zwiększa potok i koszt całej linii, odrzuca brak pojemności',()=>{
 const existing=h(10),work=h(0);work[7]=180;
 const longer=m.extensionService(12,15,existing,work,.75);
 assert.ok(longer);
 assert.equal(longer.hourly[7],190);assert.ok(longer.costIncrease>0);
 assert.ok(longer.service.intervals[7]<longer.service.intervals[8]);
 assert.equal(m.extensionService(12,15,h(400),h(150),.75),null);
 assert.equal(m.extensionService(12,15,null,work,.75),null);
});
