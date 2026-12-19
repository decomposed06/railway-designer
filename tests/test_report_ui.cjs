const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
class El {
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentElement=null;this.className='';this._text='';this.value='';this.style={setProperty(){}};this.classList={add(){}};this.listeners={};this.open=false}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
 set textContent(s){this._text=String(s);this.children=[]}
 append(...nodes){for(const node of nodes){const el=node instanceof El?node:new El('#text');if(el!==node)el.textContent=node;el.parentElement=this;this.children.push(el);if(this.tagName==='SELECT'&&this.children.length===1)this.value=el.value}}
 prepend(...nodes){for(const n of nodes.reverse()){n.parentElement=this;this.children.unshift(n)}}
 replaceChildren(...n){this.children=[];this._text='';this.append(...n)}
 createTHead(){const e=new El('thead');this.append(e);return e}
 createTBody(){const e=new El('tbody');this.append(e);return e}
 insertRow(){const e=new El('tr');this.append(e);return e}
 insertCell(){const e=new El('td');this.append(e);return e}
 setAttribute(){}
 addEventListener(name,fn){this.listeners[name]=fn}
 dispatchEvent(e){this['on'+e.type]?.(e);this.listeners[e.type]?.(e)}
 showModal(){this.open=true}
 close(){this.open=false;this.listeners.close?.()}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this)}
 scrollIntoView(){this.scrolled=true}
}
const document={body:new El('body'),createElement:t=>new El(t),createTextNode:t=>{const e=new El('#text');e.textContent=t;return e}};
const context=vm.createContext({document,Node:El,Event:class {constructor(type){this.type=type}},console,Intl,Date,Map,Set});
vm.runInContext(fs.readFileSync('www/simulation/service-periods.js','utf8'),context);
vm.runInContext(fs.readFileSync('www/simulation/report-decisions.js','utf8'),context);
vm.runInContext(fs.readFileSync('www/simulation/reports.js','utf8')+'\nglobalThis.create=createSimulationReports',context);
const fleetTypes={mini:{label:'Minibus',capacity:30,cost:.65},solo:{label:'Solo',capacity:80,cost:1},articulated:{label:'Przegubowy',capacity:120,cost:1.35}};
const path=[[50,16],[50.01,16],[50.02,16],[50.03,16]],stops=[0,1,2,3],make=(name,interval,type,peak)=>({name,interval,vehicleType:type,km:3,oneWay:true,path,stops,stopNames:stops.map(i=>'Przystanek '+i),dailyBoardings:80,peak,loads:Array.from({length:48},(_,h)=>h===16?[1,peak-1,1-peak,-1,0]:[0,0,0,0,0])});
const lines=[make('14',60,'mini',40),make('20',15,'solo',6),make('55',640,'mini',1)];const rows=lines.map(l=>({name:l.name,boarding:l.dailyBoardings,peak:l.peak,interval:l.interval,buses:1,type:l.vehicleType,km:l.km,overloaded:l.name==='14'}));
const report={date:new Date().toISOString(),assignment:'Test',rows,stops:path.map((p,i)=>({p,k:p.join(','),name:'Przystanek '+i,known:true,boarding:10,alighting:0,population:[2,4,8],lines:['14','20','55']})),fleet:{totalBuses:3,byType:{mini:{buses:2,label:'Minibus'},solo:{buses:1,label:'Solo'}}},totals:{lines:3,stops:4,km:9,boarding:240,buses:3,zero:0,overloaded:1}};
const api=context.create({currentDirections:()=>null,lineStops:l=>l.stops,stopKey:p=>p.map(x=>x.toFixed(5)).join(','),networkReport:()=>({...report}),removalCandidates:()=>[],settlementPopulationReport:async()=>({rows:[],unassigned:0}),workplaceCoverageReport:async()=>[],gapInfo:{textContent:'Test dostępności'},fleetTypes,fleetCount:()=>1,lineDiagnostics:new WeakMap(),stopRelation:()=> 'Dworzec – Centrum – Osiedle',getLines:()=>lines,getReports:()=>({latestReport:report,previousReport:null}),getOccupancy:()=>75,cycleKm:()=>6,getMissedSnapshot:()=>({flows:[{a:path[0],b:path[1],reason:'origin',n:14}],accessLoss:{partial:10,noAccess:14}})});
api.openNetworkReport();
function descendants(e,filter){return [...(filter(e)?[e]:[]),...e.children.flatMap(n=>descendants(n,filter))]}
const sections=descendants(document.body,e=>e.className==='rpt-section');
assert.equal(sections[0].children[0].textContent,'Decyzje: dodaj / zabierz');
const cards=descendants(sections[0],e=>e.tagName==='BUTTON'&&e.className.startsWith('rpt-decision-card'));
const cut=cards.find(e=>e.textContent.includes('Odchudzić'));cut.onclick();
assert.equal(descendants(sections[0],e=>e.tagName==='SELECT')[0].value,'cut');
const access=cards.find(e=>e.textContent.includes('Obszarów bez dojścia'));access.onclick();assert(sections[1].scrolled);
const shared=cards.find(e=>e.textContent.includes('Wspólnych odcinków z rezerwą'));shared.onclick();assert(sections[2].scrolled);assert.equal(descendants(sections[2],e=>e.tagName==='SELECT')[0].value,'spare');
console.log('report UI: decision dashboard, working filters and section links OK');
const failed=api.showMilpFailure(lines,[{line:0,length:4,directionIndex:null}],[[{type:'mini',capacity:30,interval:1}]],{kind:'capacity',optimal:true,totalExtra:10,bottlenecks:[{line:0,plan:0,hour:8,direction:0,fromIndex:1,toIndex:2,needed:40,maxCapacity:30,extra:10,exclusive:true}]});
assert(failed.dialog.open);
assert(failed.dialog.textContent.includes('Przystanek 1 → Przystanek 2'));
assert(failed.dialog.textContent.includes('08:00–09:00'));
assert(failed.dialog.textContent.includes('Popyt bez alternatywy przekracza limit'));
assert(descendants(failed.dialog,e=>e.tagName==='BUTTON'&&e.textContent==='Przystanek 1 → Przystanek 2').length===1);
console.log('report UI: capacity diagnostic and segment link OK');

// The scheduled fallback is a saved report, not a blocking diagnostic.
report.optimizer={method:'fixed-demand-scheduled-v2',valid:false,solver:{fallback:{overloaded:true},groups:1,flexibleGroups:0},prior:{cost:10,buses:1},baseline:{served:192.17,boardings:192.17},verified:{cost:20,buses:2,served:192.17,boardings:192.17},overloaded:[{line:'14',peak:192.17,capacity:135,extra:57.17,hour:14,direction:0}],lineResults:[]};
api.openNetworkReport();
assert(document.body.textContent.includes('Linie wymagające wzmocnienia'));
assert(document.body.textContent.includes('Plan z niedoborem'));
assert(document.body.textContent.includes('Brakuje os./h/kier.'));
console.log('report UI: saved scheduled overload and deficit breakdown OK');

report.optimizer={method:'fixed-demand-scheduled-v2',valid:false,rejected:true,solver:{},prior:{cost:10,buses:1},baseline:{served:100,boardings:120},verified:{cost:10,buses:1,served:100,boardings:120},failure:{reason:'Błąd bilansu',candidate:{served:98,boardings:123},deltaServed:-2,deltaBoardings:3,overloaded:[{line:'14',peak:40,capacity:30,extra:10,hour:8,direction:0}]},overloaded:[],lineResults:[]};
api.openNetworkReport();
assert(document.body.textContent.includes('Optymalizacja taboru nieudana'));
assert(document.body.textContent.includes('-2.000'));
assert(document.body.textContent.includes('+3.000'));
assert(document.body.textContent.includes('Niedobór pojemności w odrzuconym planie'));
assert(document.body.textContent.includes('Zachowany plan – stan po przeliczeniu'));
console.log('report UI: rejected MILP, signed balance deltas and separate capacity shortage OK');

report.demandAudit={version:1,sourceDate:'2026-12-18T23:00:00Z',rawId:'raw123',weightedId:'weighted123',raw:500,potential:100,local:10,delta:0,valid:true,travellerShare:{target:20,actual:20,groups:[{label:'Emeryci i renciści',weight:1.5,raw:100,potential:25}],composition:{generalSenior:.3,generalInactive:.15,medicalSenior:.6,medicalInactive:.15}},purposes:[{kind:'hospital',potential:40}],hospitals:[{id:'H',name:'Mikulicz',potential:40}]};
api.openNetworkReport();
assert(document.body.textContent.includes('Kontrola popytu'));assert(document.body.textContent.includes('Grupy podróżnych'));assert(document.body.textContent.includes('Emeryci i renciści'));
assert(document.body.textContent.includes('weighted123'));
assert(document.body.textContent.includes('Mikulicz'));
console.log('report UI: independent demand audit and hospital totals OK');

const lowSection=sections.find(e=>e.children[0].textContent==='Odcinki ze znikomą liczbą pasażerów');
assert(lowSection);const lowSelect=descendants(lowSection,e=>e.tagName==='SELECT')[0];assert.equal(lowSelect.value,'10');
const lowCard=cards.find(e=>e.textContent.includes('Odcinki ze znikomym potokiem'));lowCard.onclick();assert(lowSection.scrolled);
assert(descendants(lowSection,e=>e.tagName==='BUTTON'&&e.textContent.includes('Przystanek')).length>0);
console.log('report UI: low demand table, threshold and navigation OK');

report.rows[0].matomi={social:true,warning:false,violation:true};
api.openNetworkReport();assert(document.body.textContent.includes('Częstotliwość socjalna'));
console.log('report UI: social frequency label OK');

