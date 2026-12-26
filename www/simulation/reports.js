/* Reporting module. The simulator lives in an async IIFE, so dependencies
   are injected explicitly rather than assumed to be global. Mutable network
   state is obtained through getters at the time the report is opened. */
function createSimulationReports({matomiStatus=()=>null,currentDirections,lineStops,stopKey,networkReport,removalCandidates,settlementPopulationReport,workplaceCoverageReport,kindergartenReport=()=>[],railReport=()=>[],gapInfo,fleetTypes,fleetCount,lineDiagnostics,stopRelation,key,map,L,getLines,getReports,getOccupancy,cycleKm,getMissedSnapshot,getGeneratorRanking=()=>[]}){

const rptLabels={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'};
const rptColors=['#2563eb','#0f766e','#c2410c','#7c3aed','#be123c','#475569'];
const rptNum=n=>n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('pl-PL',{maximumFractionDigits:1});
const rptHour=h=>String(h).padStart(2,'0')+':00–'+String(h+1).padStart(2,'0')+':00';
const rptDelta=(a,b)=>a==null||b==null?null:a-b;
const rptDeltaText=(a,b)=>{const d=rptDelta(a,b);return d==null?'—':(d>0?'+':'')+rptNum(d)+(b?' ('+(d>0?'+':'')+rptNum(100*d/b)+'%)':'')};
function rptStopName(line,p,i=null){
 return line.directionStopNames?.[stopKey(p)]||(i!=null?line.stopNames?.[i]:null)||'Przystanek '+p.map(x=>x.toFixed(5)).join(', ');
}
function rptDirectionData(line){
 const variants=currentDirections(line),base=lineStops(line),out=[];
 function make(path,idx,dir,raw,reverseLegacy=false,hasGeometry=true){
  if(!path?.length||idx.length<2)return;
  const stops=idx.map((i,n)=>{
   const p=path[i],original=reverseLegacy?line.path.length-1-i:
    dir===0&&stopKey(line.path[i]||p)===stopKey(p)?i:null;
   return {i,p,n:n+1,name:rptStopName(line,p,original),counts:raw?.stopCounts?raw.stopCounts[i]||[0,0]:null};
  });
  out.push({dir,path,stops,raw,reverseLegacy,hasGeometry,label:stops[0].name+' → '+stops.at(-1).name});
 }
 if(variants?.some(v=>v?.path?.length)){
  for(const [dir,v] of variants.entries()){
   if(!v?.path?.length)continue;const idx=[];let from=0,matched=0;
   const positions=v.stopPositions||v.stops||[];
   // Identical adjacent waypoints can refer to one stop. Match the routing
   // worker's nondecreasing search and deduplicate its actual path indices.
   for(const pos of positions){const i=v.path.findIndex((p,j)=>j>=from&&stopKey(p)===stopKey(pos));if(i<0)break;if(idx.at(-1)!==i)idx.push(i);from=i;matched++}
   make(v.path,idx,dir,line.directionResults?.[dir]||null,false,matched===positions.length);
  }
 }else{
  make(line.path,base,0,null);
  if(!line.circular&&!line.oneWay)make([...line.path].reverse(),[...base].reverse().map(i=>line.path.length-1-i),1,null,true);
 }
 return out;
}
function rptSegmentLoads(line,d,h){
 if(!d.hasGeometry||!Number.isInteger(h)||h<0||h>23)return null;
 const split=!!currentDirections(line),arr=split?d.raw?.loads?.[h*2]:line.loads?.[h*2+d.dir];
 if(!arr||arr.length<d.path.length)return null;
 let sum=0;let edge=Array.from({length:d.path.length-1},(_,i)=>{sum+=Number(arr[i])||0;return Math.max(0,sum)});
 if(d.reverseLegacy)edge.reverse();
 return d.stops.slice(0,-1).map((a,j)=>{const b=d.stops[j+1];let n=0;for(let i=a.i;i<b.i;i++)n=Math.max(n,edge[i]||0);return {a,b,n,dir:d.dir,h,path:d.path.slice(a.i,b.i+1)}});
}
function rptLinePeak(line,directions=rptDirectionData(line)){
 let best=null;
 for(const d of directions)for(let h=0;h<24;h++)for(const r of rptSegmentLoads(line,d,h)||[])if(!best||r.n>best.n)best=r;
 return best;
}
function rptNetworkStops(routes){
 const stops=new Map();
 function add(line,p,name,counts){
  const k=stopKey(p),s=stops.get(k)||{k,p,name,boarding:0,alighting:0,known:true,lines:[]};
  if(name&&!name.startsWith('Przystanek '))s.name=name;
  if(counts){s.boarding+=Number(counts[0])||0;s.alighting+=Number(counts[1])||0}else s.known=false;
  if(!s.lines.includes(line.name))s.lines.push(line.name);stops.set(k,s);
 }
 for(const line of routes){
  const directions=rptDirectionData(line),variants=currentDirections(line);
  if(variants&&line.directionResults?.some(Boolean)){
   for(const d of directions)for(const s of d.stops)add(line,s.p,s.name,s.counts);
  }else{
   // Legacy combined counts are already attached to the base geometry: never
   // add the reverse direction a second time.
   const base=new Set();for(const i of lineStops(line)){base.add(stopKey(line.path[i]));add(line,line.path[i],rptStopName(line,line.path[i],i),line.stopCounts?line.stopCounts[i]||[0,0]:null)}
   for(const d of directions)if(d.dir===1&&variants)for(const s of d.stops)if(!base.has(stopKey(s.p)))add(line,s.p,s.name,null);
  }
 }
 return stops;
}
function rptEl(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e}
function rptButton(text,action,cls='rpt-link'){const b=rptEl('button',text,cls);b.type='button';b.onclick=action;return b}
function rptAppend(e,v){if(v instanceof Node)e.append(v);else e.append(document.createTextNode(v==null?'—':String(v)))}
function rptCols(label,get,render=null){return {label,get,render}}
function rptCompare(a,b,dir){if(a==null||b==null)return a==null?(b==null?0:1):-1;return dir*(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),'pl',{numeric:true,sensitivity:'base'}))}
let rptWindowCounter=0,rptMapLayer=null;
function rptWindow(title,subtitle,parent=null){
 if(parent)parent.suspend();
 const dialog=rptEl('dialog',null,'rpt-dialog'),head=rptEl('div',null,'rpt-header'),nav=rptEl('nav',null,'rpt-nav'),body=rptEl('div',null,'rpt-body'),actions=rptEl('div',null,'rpt-actions'),id='rpt-'+(++rptWindowCounter)+'-';
 let suspended=false,disposed=false;
 const win={dialog,actions,body,section(name){
  const s=rptEl('section',null,'rpt-section'),h=rptEl('h3',name);s.id=id+body.children.length;s.append(h);body.append(s);
  nav.append(rptButton(name,()=>s.scrollIntoView({block:'start',behavior:'smooth'})));return s;
 },suspend(){suspended=true;if(dialog.open)dialog.close()},resume(){if(disposed)return;suspended=false;if(!dialog.open)dialog.showModal()},dispose(restoreParent=true){if(disposed)return;disposed=true;dialog.remove();if(restoreParent)parent?.resume();else parent?.dispose(false)}};
 const heading=rptEl('div');heading.append(rptEl('h2',title),rptEl('p',subtitle,'rpt-muted'));actions.append(rptButton(parent?'Wróć do raportu':'Zamknij',()=>dialog.close(),'rpt-primary'));head.append(heading,actions);dialog.append(head,nav,body);
 dialog.addEventListener('close',()=>{if(!suspended&&!dialog.open)win.dispose()});document.body.append(dialog);dialog.showModal();return win;
}
function rptFocus(win,{paths=[],points=[],title='',detail='',color='#f59e0b',objectId=null}){
 if(rptMapLayer){rptMapLayer.remove();rptMapLayer=null}
 win.suspend();map.closePopup();
 const layer=L.layerGroup().addTo(map);rptMapLayer=layer;
 for(const p of paths.filter(p=>p.length>1))L.polyline(p,{color,weight:9,opacity:.9,pane:'busNetwork',interactive:false}).addTo(layer).bringToFront();
 for(const x of points){const m=L.circleMarker(x.p,{radius:8,color,fillColor:color,fillOpacity:1,weight:3}).addTo(layer);if(x.name){const t=rptEl('span',x.name);m.bindTooltip(t)}}
 const all=[...paths.flat(),...points.map(x=>x.p)];if(!all.length){layer.remove();win.resume();return}
 if(all.length===1)map.setView(all[0],17);else map.fitBounds(L.latLngBounds(all),{padding:[45,45],maxZoom:17});
 const content=rptEl('div');content.append(rptEl('strong',title),rptEl('p',detail),rptButton('Wróć do raportu',()=>{returning=true;map.closePopup();win.resume()},'rpt-primary'));let returning=false;
 const at=points[0]?.p||all[Math.floor(all.length/2)];const unified=objectId==null?null:globalThis.window?.designerOpenObjectById?.(objectId,at,content);const popup=unified||L.popup().setLatLng(at).setContent(content);
 popup.on('remove',()=>{layer.remove();if(rptMapLayer===layer)rptMapLayer=null;if(!returning)win.dispose(false)});if(!unified)popup.openOn(map);
}
function rptLineLink(win,name,analysis=false){
 const l=getLines().find(x=>String(x.name)===String(name));if(!l)return rptEl('span',String(name)+' (brak w projekcie)','rpt-muted');
 const b=rptButton(analysis?'Analiza':String(name),()=>{
  if(analysis){showReportLine(l,win);return}
  const paths=(currentDirections(l)||[{path:l.path}]).filter(Boolean).map(v=>v.path);
  rptFocus(win,{paths,title:'Linia '+l.name,detail:stopRelation(l),points:[{p:paths[0][0],name:rptStopName(l,paths[0][0],0)},{p:paths[0].at(-1),name:rptStopName(l,paths[0].at(-1),l.path.length-1)}]});
 });return b;
}
function rptLineLinks(win,names){const x=rptEl('span',null,'rpt-line-links');for(const n of names||[])x.append(rptLineLink(win,n));if(!x.children.length)x.textContent='—';return x}
function rptPoint(win,p,name,detail='',objectId=null){return rptButton(name,()=>rptFocus(win,{points:[{p,name}],title:name,detail,objectId}))}
function rptFilter(parent,placeholder,options=null){
 const bar=rptEl('div',null,'rpt-toolbar'),input=rptEl('input');input.type='search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);bar.append(input);
 let select=null;if(options){select=rptEl('select');select.setAttribute('aria-label','Filtr wyników');for(const [v,t] of options){const o=rptEl('option',t);o.value=v;select.append(o)}bar.append(select)}
 parent.append(bar);return {bar,input,select};
}
function rptTable(parent,cols,initial,{sort=0,desc=false,pageSize=35,search='Szukaj…',searchBy=null,filters=null,match=null}={}){
 const {bar,input,select}=rptFilter(parent,search,filters),count=rptEl('span',null,'rpt-muted');bar.append(count);
 const wrap=rptEl('div',null,'rpt-table-wrap'),t=rptEl('table',null,'rpt-table'),head=t.createTHead().insertRow(),body=t.createTBody(),foot=rptEl('div',null,'rpt-toolbar');
 const prev=rptButton('‹ Poprzednia',()=>{page--;draw()},'rpt-secondary'),next=rptButton('Następna ›',()=>{page++;draw()},'rpt-secondary'),pageLabel=rptEl('span');
 let rows=initial||[],page=0,direction=desc?-1:1;
 const buttons=cols.map((c,i)=>{const th=rptEl('th'),b=rptButton(c.label,()=>{direction=sort===i?-direction:rows.some(r=>typeof c.get(r)==='number')?-1:1;sort=i;page=0;draw()});th.append(b);head.append(th);return b});
 foot.append(prev,pageLabel,next);wrap.append(t);parent.append(wrap,foot);
 function draw(){
  const q=input.value.trim().toLocaleLowerCase('pl'),selected=rows.filter(r=>(!match||match(r,select?.value))&&(!q||(searchBy?searchBy(r):cols.map(c=>c.get(r))).some(v=>String(v??'').toLocaleLowerCase('pl').includes(q))));
  selected.sort((a,b)=>rptCompare(cols[sort].get(a),cols[sort].get(b),direction));const pages=Math.max(1,Math.ceil(selected.length/pageSize));page=Math.max(0,Math.min(page,pages-1));count.textContent=rptNum(selected.length)+' / '+rptNum(rows.length)+' pozycji';pageLabel.textContent=(page+1)+' / '+pages;prev.disabled=page===0;next.disabled=page>=pages-1;
  buttons.forEach((b,i)=>{b.textContent=cols[i].label+(sort===i?(direction===1?' ↑':' ↓'):'');b.parentElement.setAttribute('aria-sort',sort===i?(direction===1?'ascending':'descending'):'none')});
  body.replaceChildren();for(const r of selected.slice(page*pageSize,(page+1)*pageSize)){const tr=body.insertRow();for(const c of cols){const td=tr.insertCell(),v=c.get(r);if(typeof v==='number')td.classList.add('rpt-number');rptAppend(td,c.render?c.render(r,v):typeof v==='number'?rptNum(v):v)}}
  if(!selected.length){const td=body.insertRow().insertCell();td.colSpan=cols.length;td.textContent='Brak pozycji spełniających filtr.'}
 }
 input.oninput=()=>{page=0;draw()};if(select)select.onchange=()=>{page=0;draw()};draw();return {setRows(v){rows=v;page=0;draw()},input,select};
}
function rptSimple(parent,heads,rows){const wrap=rptEl('div',null,'rpt-table-wrap'),t=rptEl('table',null,'rpt-table'),h=t.createTHead().insertRow();for(const name of heads)h.append(rptEl('th',name));const tb=t.createTBody();for(const row of rows){const tr=tb.insertRow();for(const x of row)rptAppend(tr.insertCell(),x)}wrap.append(t);parent.append(wrap)}
function rptKpis(parent,values){const grid=rptEl('div',null,'rpt-kpis');for(const [name,value,note] of values){const c=rptEl('div',null,'rpt-kpi');c.append(rptEl('div',name,'rpt-muted'),rptEl('strong',value));if(note)c.append(rptEl('small',note));grid.append(c)}parent.append(grid)}
function rptBars(parent,title,rows,labels=['Teraz'],max=null){
 const card=rptEl('div',null,'rpt-chart');card.append(rptEl('h4',title));const legend=rptEl('div',null,'rpt-legend');labels.forEach((s,i)=>{const x=rptEl('span',s);x.style.setProperty('--swatch',rptColors[i%rptColors.length]);legend.append(x)});card.append(legend);
 max=max||Math.max(1,...rows.flatMap(r=>r.values.map(v=>Number(v)||0)));
 for(const row of rows){const item=rptEl('div',null,'rpt-bar-row'),label=rptEl('div',null,'rpt-bar-label');rptAppend(label,row.label);const series=rptEl('div');row.values.forEach((v,i)=>{const r=rptEl('div',null,'rpt-bar-series'),track=rptEl('div',null,'rpt-track'),bar=rptEl('div',null,'rpt-fill');bar.style.width=Math.max(0,Math.min(100,(Number(v)||0)/max*100))+'%';bar.style.background=rptColors[i%rptColors.length];track.append(bar);r.append(track,rptEl('span',rptNum(v),'rpt-number'));series.append(r)});item.append(label,series);card.append(item)}
 if(!rows.length)card.append(rptEl('p','Brak danych.','rpt-muted'));parent.append(card);return card;
}
function rptDownload(name,data,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

const rptActions={
 add:'Wzmocnij linię',reduce:'Ogranicz ofertę',review:'Sprawdź połączenie / usunięcie',
 protect:'Chroń dostęp',schedule:'Ułóż kursy pod potoki',watch:'Blisko limitu',missing:'Przelicz potoki',keep:'Zostaw bez zmian',
 tail:'Sprawdź skrócenie'
};
const rptTone={add:'red',reduce:'green',review:'green',protect:'amber',schedule:'amber',watch:'amber',missing:'gray',keep:'gray',tail:'green'};
const rptDecisionColor={add:'#dc2626',reduce:'#15803d',review:'#15803d',tail:'#15803d',protect:'#d97706',schedule:'#d97706',watch:'#d97706',missing:'#64748b',keep:'#64748b'};
function rptBadge(action){return rptEl('span',rptActions[action]||action,'rpt-badge rpt-'+(rptTone[action]||'gray'))}
function rptVariant(o){return o?(fleetTypes[o.type]?.label||o.type)+' / '+(o.frequency||rptNum(o.interval)+' min')+' · '+o.buses+' poj.':'—'}
function rptDecisionSections(win,lines,current,removal,dated){
 const C=rptCols,occ=Number(getOccupancy());
 const section=win.section('Decyzje: dodaj / zabierz');
 const description=rptEl('p','Najpierw miejsca wymagające działania. Propozycje wynikają z obecnego potoku godzinowego, docelowego napełnienia '+rptNum(occ)+'% oraz kosztu pracy taboru. Nic nie jest zmieniane automatycznie.','rpt-muted');section.append(description);
 if(!dated)section.append(rptEl('p','Uwaga: zapisane wyniki mogą nie odpowiadać bieżącej geometrii sieci. Przed wprowadzeniem zmian przelicz zapotrzebowanie.','rpt-decision-warning'));
 if(!Number.isFinite(occ)||occ<=0||occ>100){section.append(rptEl('p','Ustaw docelowe napełnienie od 1 do 100%.'));return null}
 const specs=lines.map(line=>{
  const split=!!currentDirections(line),dirs=rptDirectionData(line).map(d=>({dir:d.dir,path:d.path,stops:d.stops,reverseLegacy:d.reverseLegacy,hasGeometry:d.hasGeometry,loads:Array.from({length:24},(_,h)=>split?d.raw?.loads?.[h*2]:line.loads?.[h*2+d.dir])}));
  return {name:String(line.name),type:line.vehicleType,vehicleMode:line.vehicleMode,interval:Number(line.interval),servicePlan:line.servicePlan,cycleKm:cycleKm(line),boarding:line.dailyBoardings,directions:dirs,missingDirection:dirs.length!==(line.circular||line.oneWay?1:2)};
 });
 const decisions=reportDecisionModel.analyze(specs,{fleet:fleetTypes,occupancy:occ,removal}),missed=reportDecisionModel.hotspots(getMissedSnapshot());
 const relation=new Map(lines.map(l=>[String(l.name),stopRelation(l)])),list=decisions.decisions.map((r,i)=>({...r,priority:i,relation:relation.get(r.name)}));
 const counts=Object.fromEntries(Object.keys(rptActions).map(k=>[k,list.filter(r=>r.action===k).length]));
 const interesting=['add','reduce','review','protect','schedule','watch','missing'];
 const cardGrid=rptEl('div',null,'rpt-decision-cards');section.append(cardGrid);
 const buttons=(label,filter,n,theme)=>{const b=rptButton('',()=>{table.select.value=filter;table.select.dispatchEvent(new Event('change'));table.input.value='';table.input.dispatchEvent(new Event('input'))},'rpt-decision-card rpt-card-'+theme);b.append(rptEl('strong',rptNum(n)),rptEl('span',label));cardGrid.append(b)};
 buttons('Wzmocnić','add',counts.add,'red');buttons('Odchudzić','cut',counts.reduce+counts.review,'green');buttons('Chronić dostęp','protect',counts.protect,'amber');buttons('Sprawdzić rozkład','schedule',counts.schedule,'amber');buttons('Blisko limitu','watch',counts.watch,'gray');buttons('Wszystkie linie','all',list.length,'gray');
 const jumpGrid=rptEl('div',null,'rpt-decision-jumps');section.append(jumpGrid);
 const jump=(title,n,note,target,tone)=>{const b=rptButton('',()=>target().scrollIntoView({block:'start',behavior:'smooth'}),'rpt-decision-card rpt-card-'+tone);b.append(rptEl('strong',rptNum(n)),rptEl('span',title),rptEl('small',note));jumpGrid.append(b)};
 jump('Obszarów bez dojścia',missed?.access.length??null,missed?.access.length?'Największy: '+rptNum(missed.access[0].n)+' podróży/dobę':'Wymaga aktualnego przypisania',()=>access,'red');
 jump('Wspólnych odcinków z rezerwą',decisions.corridors.filter(r=>r.kind==='spare').length,'Do 35% wykorzystania w szczycie',()=>{shared._decisionFilter.value='spare';shared._decisionFilter.dispatchEvent(new Event('change'));return shared},'green');
 jump('Odcinki ze znikomym potokiem',decisions.lowDemand.filter(r=>r.band<=10).length,'Do 10 pasażerów / dobę / kierunek',()=>low,'amber');
 jump('Końcówek do sprawdzenia',decisions.tails.filter(r=>r.action==='tail').length,'Słaby potok, inne linie na przystankach',()=>ends,'green');
 const noUrgent=counts.add===0&&counts.reduce===0&&counts.review===0;
 if(noUrgent)section.append(rptEl('div','Nie znaleziono przeciążonych linii ani oczywistych oszczędności samej pojemności. Szukaj rezerwy w słabych końcówkach i wspólnych odcinkach poniżej.','rpt-decision-ok'));
 const table=rptTable(section,[
  C('Decyzja / priorytet',r=>r.priority,r=>rptBadge(r.action)),
  C('Linia i relacja',r=>r.name,r=>{const box=rptEl('div',null,'rpt-decision-line');box.append(rptLineLink(win,r.name),rptEl('small',r.relation||'—'));return box}),
  C('Aktualnie',r=>r.current?.interval,r=>rptVariant(r.current)),
  C('Propozycja',r=>r.best?.interval,r=>['add','reduce'].includes(r.action)?rptVariant(r.best):r.action==='review'?'Sprawdź alternatywy OD':r.action==='protect'?'Nie usuwaj w ciemno':r.action==='schedule'?'Kursy o godzinach popytu':'—'),
  C('Szczyt / limit os./h',r=>r.util,r=>r.peak==null?'—':rptNum(r.peak)+' / '+rptNum(r.current.capacity)+' ('+rptNum(100*r.util)+'%)'),
  C('Δ poj.',r=>['add','reduce'].includes(r.action)?r.delta:null,r=>['add','reduce'].includes(r.action)&&r.delta!=null?(r.delta>0?'+':'')+r.delta:'—'),
  C('Δ kosztu',r=>['add','reduce'].includes(r.action)?-r.saving:null,r=>['add','reduce'].includes(r.action)&&r.saving!=null?(r.saving<0?'+':'')+rptNum(-r.saving):'—'),
  C('Powód / mapa',r=>r.reason,r=>{const box=rptEl('div',null,'rpt-decision-reason');box.append(rptEl('span',r.reason));if(r.hot&&r.peak>0)box.append(rptButton('Odcinek szczytowy',()=>rptFocus(win,{paths:[r.hot.path],points:[{p:r.hot.a.p,name:r.hot.a.name},{p:r.hot.b.p,name:r.hot.b.name}],title:'Linia '+r.name+' · '+rptHour(r.hot.hour),detail:rptNum(r.peak)+' os./h · limit '+rptNum(r.current.capacity),color:rptDecisionColor[r.action]})));box.append(rptLineLink(win,r.name,true));return box})
 ],list,{sort:0,pageSize:12,search:'Numer lub relacja linii',searchBy:r=>[r.name,r.relation,r.reason],filters:[['action','Wymaga uwagi'],['add','Wzmocnij'],['cut','Ogranicz / sprawdź usunięcie'],['protect','Chroń dostęp'],['schedule','Sprawdź rozkład'],['watch','Blisko limitu'],['missing','Brak danych'],['all','Wszystkie']],match:(r,v)=>v==='all'||v==='action'&&interesting.includes(r.action)||v==='cut'&&['reduce','review'].includes(r.action)||v===r.action});
 section.append(rptEl('p','Zmiana kosztu to względny wskaźnik MILP, nie kwota w PLN. Sugestie dotyczą każdej linii osobno i obecnego przypisania pasażerów. Po edycji trzeba ponownie sprawdzić sieć; takty bardzo rzadkie wymagają osobnego rozkładu jazdy.','rpt-muted'));
 const nearest=p=>{let best=null,d=Infinity;for(const s of current.stops){const z=Math.hypot((s.p[0]-p[0])*111.195,(s.p[1]-p[1])*70);if(z<d){best=s;d=z}}return best&&d<=1.5?'okolice '+best.name:p.map(x=>x.toFixed(5)).join(', ')};
 const access=win.section('Gdzie dodać dostęp');
 if(!missed)access.append(rptEl('p','Brak aktualnych danych nieobsłużonych podróży – przelicz zapotrzebowanie.','rpt-muted'));
 else{
  rptKpis(access,[['Brak dojścia',rptNum(missed.noAccess),'podróży/dobę'],['Spadek atrakcyjności dojścia',rptNum(missed.partial),'brak lokalizacji tej części utraty w zapisanym wyniku'],['Obszary bez dojścia',rptNum(missed.access.length),'komórki ~500 m']]);
  access.append(rptEl('p','Zacznij od największych skupisk: sprawdź możliwość dodania przystanku, przesunięcia go albo przedłużenia linii. Punkty to ważone środki komórek ~500 m, a nazwy oznaczają okolice najbliższego istniejącego przystanku. Dla podróży bez dojścia na obu końcach oba obszary są wskazane osobno.','rpt-muted'));
  const places=missed.access.map(r=>({...r,name:nearest(r.p)}));
  rptTable(access,[C('Obszar',r=>r.name,r=>rptPoint(win,r.p,r.name,rptNum(r.n)+' podróży/dobę bez dojścia w tej komórce')),C('Podróże/dobę',r=>r.n),C('Sugestia',()=> 'Sprawdź dojście lub nowy przystanek')],places,{sort:1,desc:true,pageSize:12,search:'Obszar'});
  if(missed.connections.length){access.append(rptEl('h4','Brak połączenia mimo dostępnych przystanków'));rptTable(access,[C('Od',r=>nearest(r.p),r=>rptPoint(win,r.p,nearest(r.p))),C('Do',r=>nearest(r.other),r=>rptButton(nearest(r.other),()=>rptFocus(win,{points:[{p:r.p,name:nearest(r.p)},{p:r.other,name:nearest(r.other)}],title:'Nieobsługiwana relacja',detail:rptNum(r.n)+' podróży / dobę',color:'#dc2626'}))),C('Podróże/dobę',r=>r.n)],missed.connections,{sort:2,desc:true,pageSize:10})}
 }
 const shared=win.section('Wspólne odcinki: gdzie zmienić ofertę');
 shared.append(rptEl('p','Kierunkowe odcinki drogowe z identycznymi parami wierzchołków. Odcinki z brakującymi danymi lub powtórnym przejazdem tej samej linii pomijamy. Pokazujemy sumę potoków w tej samej godzinie i sumę pojemności linii. Wolne miejsca na wspólnej drodze nie oznaczają jeszcze wspólnej relacji pasażerów.','rpt-muted'));
 const sharedLabel={over:'Wzmocnij korytarz',tight:'Sprawdź rezerwę',spare:'Sprawdź ograniczenie'};
 const sharedColor={over:'red',tight:'amber',spare:'green'};
 const corridors=decisions.corridors.map((r,i)=>({...r,priority:i,from:nearest(r.path[0]),to:nearest(r.path.at(-1))}));
 const corridorTable=rptTable(shared,[C('Ocena',r=>r.priority,r=>rptEl('span',sharedLabel[r.kind],'rpt-badge rpt-'+sharedColor[r.kind])),C('Odcinek',r=>r.from+' → '+r.to,r=>rptButton(r.from+' → '+r.to,()=>rptFocus(win,{paths:[r.path],points:[{p:r.hot[0],name:'Przekrój szczytowy'}],title:'Wspólny odcinek · '+r.names.join(', '),detail:rptNum(r.peak)+' / '+rptNum(r.capacity)+' os./h · '+rptHour(r.hour),color:r.kind==='over'?'#dc2626':r.kind==='spare'?'#15803d':'#d97706'}))),C('Linie',r=>r.names.join(', '),r=>rptLineLinks(win,r.names)),C('km',r=>r.km),C('Szczyt os./h',r=>r.peak),C('Limit os./h',r=>r.capacity),C('Wykorzystanie %',r=>100*r.util),C('Godzina',r=>r.hour,r=>rptHour(r.hour))],corridors,{sort:0,pageSize:15,search:'Linia lub odcinek',searchBy:r=>[...r.names,r.from,r.to],filters:[['all','Wszystkie wskazania'],['over','Przeciążone'],['tight','≥ 90% limitu'],['spare','≤ 35% limitu']],match:(r,v)=>v==='all'||r.kind===v});shared._decisionFilter=corridorTable.select;
 const ends=win.section('Słabe końcówki tras');
 ends.append(rptEl('p','Odcinki od terminala długości co najmniej 1 km, na których nawet w szczycie wykorzystano do 25% docelowej pojemności. Przystanki bez innej linii w tym samym punkcie są chronione. Wsiadania + wysiadania to operacje na przystankach, nie liczba unikalnych podróży.','rpt-muted'));
 rptTable(ends,[C('Ocena',r=>r.action,r=>rptBadge(r.action)),C('Linia',r=>r.name,r=>rptLineLink(win,r.name)),C('Końcówka',r=>r.a.name+' → '+r.b.name,r=>rptButton(r.a.name+' → '+r.b.name,()=>rptFocus(win,{paths:[r.path],points:[{p:r.a.p,name:r.a.name},{p:r.b.p,name:r.b.name}],title:'Słaba końcówka · '+r.name,detail:rptNum(r.km)+' km · '+rptNum(r.peak)+' os./h · '+r.unshared+' przystanków bez innej linii',color:rptDecisionColor[r.action]}))),C('km',r=>r.km),C('Szczyt os./h',r=>r.peak),C('Wsiada + wysiada / dobę',r=>r.affected),C('Bez alternatywy',r=>r.unshared),C('Inne linie',r=>r.alt.join(', '),r=>rptLineLinks(win,r.alt))],decisions.tails,{sort:3,desc:true,pageSize:15,search:'Linia lub przystanek',searchBy:r=>[r.name,r.a.name,r.b.name,...r.alt],filters:[['tail','Sprawdź skrócenie'],['protect','Chroń dostęp'],['all','Wszystkie']],match:(r,v)=>v==='all'||r.action===v});
 const low=win.section('Odcinki ze znikomą liczbą pasażerów');
 low.append(rptEl('p','Sąsiednie odcinki między przystankami o podobnie małym potoku, oddzielnie dla każdego kierunku. Potok dobowy to największa suma przejazdów przez dowolny przekrój odcinka w 24 godzinach, a nie liczba wsiadań. Nie zależy od pojemności ani taktu. Wskazanie informacyjne do projektowania linii – nie usuwa ani nie skraca kursów.','rpt-muted'));
 if(!dated)low.append(rptEl('p','Uwaga: odcinki wymagają aktualnego przypisania potoków do bieżącej geometrii sieci.','rpt-decision-warning'));
 const bandLabel={0:'Brak potoku',5:'Do 5 os./dobę',10:'5–10 os./dobę',20:'10–20 os./dobę'};
 const lowColor=r=>r.band===0?'#dc2626':r.band<=5?'#c2410c':'#d97706';
 rptTable(low,[C('Ocena',r=>r.band,r=>rptEl('span',bandLabel[r.band],'rpt-badge rpt-'+(r.band===0?'red':'amber'))),C('Linia',r=>r.name,r=>rptLineLink(win,r.name)),C('Kierunek',r=>r.dir,r=>r.dir===0?'A → B':'B → A'),C('Odcinek',r=>r.a.name+' → '+r.b.name,r=>rptButton(r.a.name+' → '+r.b.name,()=>rptFocus(win,{paths:[r.path],points:[{p:r.a.p,name:r.a.name},{p:r.b.p,name:r.b.name}],title:'Znikomy potok · linia '+r.name,detail:rptNum(r.daily)+' os./dobę · szczyt '+rptNum(r.peak)+' os./h · '+rptNum(r.km)+' km',color:lowColor(r)}))),C('km',r=>r.km),C('Maks. os./dobę/kier.',r=>r.daily),C('Maks. os./h/kier.',r=>r.peak)],decisions.lowDemand,{sort:4,desc:true,pageSize:20,search:'Linia lub przystanek',searchBy:r=>[r.name,r.a.name,r.b.name],filters:[['10','Do 10 os./dobę'],['0','Brak potoku'],['5','Do 5 os./dobę'],['20','Do 20 os./dobę']],match:(r,v)=>r.band<=Number(v)});
 return {decisions,missed};
}
function openNetworkReport(){
 const lines=getLines(),{latestReport:saved,previousReport:old}=getReports(),current=networkReport(lines,saved?.assignment||null),prior=new Map((old?.rows||[]).map(r=>[String(r.name),r]));
 const dated=saved?.date&&saved.rows?.length===current.rows.length&&current.rows.every(r=>{const s=saved.rows.find(x=>String(x.name)===String(r.name));return s&&['boarding','peak','km','interval','type','buses'].every(k=>s[k]===r[k])&&JSON.stringify(s.servicePlan??null)===JSON.stringify(r.servicePlan??null)});
 if(dated){current.date=saved.date;current.optimizer=saved.optimizer||null;current.demandAudit=saved.demandAudit||null;}else current.assignment=null;
 const win=rptWindow('Raport sieci',dated?'Wynik: '+new Date(current.date).toLocaleString('pl-PL'):'Bieżący projekt · ostatni raport może nie odpowiadać zmianom w sieci');
 const C=rptCols,F=r=>String(r.name),lineMap=r=>rptLineLink(win,r.name),analysis=r=>rptLineLink(win,r.name,true);
 const previous=r=>prior.get(F(r))?.boarding??null;
 const rows=current.rows.map(r=>({...r,relation:lines.find(l=>String(l.name)===F(r))?stopRelation(lines.find(l=>String(l.name)===F(r))):'—',before:previous(r),change:rptDelta(r.boarding,previous(r)),capacity:r.maxUtil??(r.peak!=null&&r.interval>0&&fleetTypes[r.type]?r.peak*r.interval/(60*fleetTypes[r.type].capacity)*100:null)}));
 const removal=removalCandidates(lines),decisionReport=rptDecisionSections(win,lines,current,removal,dated);
 const overview=win.section('Podsumowanie');
 rptKpis(overview,[['Linie',rptNum(current.totals.lines)],['Przystanki',rptNum(current.totals.stops)],['Wsiadania / dobę',rptNum(current.totals.boarding)],['Pojazdy',rptNum(current.totals.buses)],['Bez pasażerów',rptNum(current.totals.zero)],['Powyżej docelowego napełnienia',rptNum(current.totals.overloaded)]]);
 if(old)overview.append(rptEl('p','Porównanie z '+new Date(old.date).toLocaleString('pl-PL'),'rpt-muted'));
 const metrics=[['Linie','lines'],['Przystanki','stops'],['Długość tras (km)','km'],['Wsiadania','boarding'],['Tabor','buses'],['Linie bez pasażerów','zero'],['Linie przeciążone','overloaded']];
 rptSimple(overview,['Wskaźnik','Poprzednio','Teraz','Zmiana'],metrics.map(([label,k])=>[label,rptNum(old?.totals?.[k]),rptNum(current.totals[k]),rptDeltaText(current.totals[k],old?.totals?.[k])]));
 overview.append(rptEl('p',current.assignment||'Brak aktualnego zapisanego wyniku przypisania podróży. Przelicz sieć, aby odświeżyć potoki.'),rptEl('p',gapInfo.textContent,'rpt-muted'),rptEl('p','Wsiadania obejmują przesiadki. Liczba przystanków uwzględnia rzeczywiste lokalizacje obu kierunków; starsze raporty mogły liczyć tylko kierunek A → B.','rpt-muted'));
 const generatorSection=win.section('Największe generatory ruchu'),generatorNote=rptEl('p','Wczytywanie rankingu…','rpt-muted');
 generatorSection.append(generatorNote);
 let generatorRanking=[];
 const generatorTable=rptTable(generatorSection,[C('Generator',r=>r.name,r=>r.p?rptPoint(win,r.p,r.name,'Podróże/dobę: '+rptNum(r.raw)+' · potencjał KZ: '+rptNum(r.potential),r.id):r.name),C('Cele podróży',r=>r.kinds.map(k=>rptLabels[k.kind]||k.kind).join(', ')),C('Podróże / dobę',r=>r.raw),C('Potencjał KZ / dobę',r=>r.potential)],[],{sort:3,desc:true,pageSize:20,search:'Nazwa generatora'});
 setTimeout(()=>{try{const all=generatorRankingModel.rank(getGeneratorRanking());generatorRanking=all.slice(0,20);generatorTable.setRows(generatorRanking);generatorNote.textContent=all.length?'Największe '+generatorRanking.length+' z '+all.length+' obiektów według potencjału KZ przed wyborem dojścia i przypisaniem do linii. Pełny ranking: Statystyki → Największe generatory ruchu. Dane bieżącego modelu popytu.':'Brak potoków przypisanych do generatorów.'}catch(e){generatorNote.textContent='Błąd rankingu generatorów: '+e.message;console.error(e)}},0);
 if(dated&&current.demandAudit){
  const cur=current.demandAudit,prev=old?.demandAudit,sec=win.section('Kontrola popytu – niezależnie od sieci');
  const same=prev?.weightedId===cur.weightedId,sameRaw=prev?.rawId===cur.rawId;
  sec.append(rptEl('p',!prev?'Poprzedni raport nie zapisał identyfikatora popytu. Kolejne przeliczenie będzie można porównać dokładnie.':same?'Identyczny popyt wejściowy KZ – można porównywać efekty zmian sieci.':sameRaw?'Zmieniono udziały KZ lub gęstość, mimo identycznych surowych potoków.':'Zmieniono wejściowe potoki podróży. Wyników nie należy interpretować jako efektu samej zmiany sieci.',same?'rpt-muted':'rpt-issue'));
  sec.append(rptEl('p','Źródło: '+(cur.sourceDate||'brak daty')+' · ID podróży: '+cur.rawId+' · ID popytu KZ: '+cur.weightedId));
  const signed=n=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(3):'—';
  rptSimple(sec,['Wskaźnik','Poprzednio','Teraz','Różnica'],[
   ['Wszystkie podróże',rptNum(prev?.raw),rptNum(cur.raw),prev?signed(cur.raw-prev.raw):'—'],
   ['Docelowy średni udział KZ poza dojazdami kolejowymi (%)',prev?.travellerShare?.target??'—',cur.travellerShare?.target??'—','—'],
   ['Obliczony średni udział KZ poza dojazdami kolejowymi (%)',prev?.travellerShare?.actual?.toFixed(3)??'—',cur.travellerShare?.actual?.toFixed(3)??'—','—'],
   ['Potencjalny popyt KZ (między komórkami)',rptNum(prev?.potential),rptNum(cur.potential),prev?signed(cur.potential-prev.potential):'—'],
   ['Popyt wewnątrz komórki (pominięty)',rptNum(prev?.local),rptNum(cur.local),prev?signed(cur.local-prev.local):'—'],
   ['Bilans przypisania (wynik − wejście)',prev?signed(prev.delta):'—',signed(cur.delta),'—']
  ]);
  if(cur.travellerShare){
   const t=cur.travellerShare;sec.append(rptEl('h3','Grupy podróżnych – normalizacja udziału KZ'));
   sec.append(rptEl('p','Udział ważony podróżami między komórkami, przed wyborem dojścia pieszego. Klasy i grupy są szacowane, nie pochodzą z lokalnych danych demograficznych. Grupa nieustalona obejmuje pozostałe podróże bez informacji o wieku. Ręczne udziały zakładów zachowano. Dojazdy kolejowe nie wchodzą do normalizacji: są rozdzielane między dojście piesze a autobus według dostępności i czasu.'));
   if(t.composition)sec.append(rptEl('p','Szacowany udział emerytów: inne cele '+(100*t.composition.generalSenior).toFixed(0)+'%, medyczne '+(100*t.composition.medicalSenior).toFixed(0)+'%. Niepracujący odpowiednio '+(100*t.composition.generalInactive).toFixed(0)+'% i '+(100*t.composition.medicalInactive).toFixed(0)+'%.'));
   rptSimple(sec,['Grupa','Waga','Podróże','Potencjał KZ','Udział KZ (%)'],t.groups.map(g=>[g.label,g.weight,rptNum(g.raw),rptNum(g.potential),g.raw?(100*g.potential/g.raw).toFixed(2):'—']));
  }
  const labels={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka'};
  for(const [title,field,keyFn,labelFn] of [['Cele podróży','purposes',v=>v.kind,v=>labels[v.kind]||v.kind],['Szpitale – konkretne obiekty','hospitals',v=>v.id,v=>v.name||v.id]]){
   const before=new Map((prev?.[field]||[]).map(v=>[keyFn(v),v])),now=new Map((cur[field]||[]).map(v=>[keyFn(v),v]));
   const list=[...new Set([...before.keys(),...now.keys()])].map(k=>{const x=before.get(k),y=now.get(k),oldN=prev?(x?.potential||0):null,newN=y?.potential||0;return {label:labelFn(y||x),p:field==='hospitals'?(y||x).position:null,oldN,newN,delta:prev?newN-oldN:null}});
   if(!list.length)continue;
   sec.append(rptEl('h3',title));rptTable(sec,[C('Cel / obiekt',v=>v.label,v=>v.p?rptPoint(win,v.p,v.label):v.label),C('KZ poprzednio',v=>v.oldN),C('KZ teraz',v=>v.newN),C('Zmiana KZ',v=>v.delta,v=>signed(v.delta))],list,{sort:3,desc:true,search:'Nazwa',searchBy:v=>[v.label]});
  }
 }
 if(['joint-leg-milp-v1','fixed-demand-milp-v2','fixed-demand-periods-v1','fixed-demand-scheduled-v2'].includes(current.optimizer?.method)){
  const opt=current.optimizer,sec=win.section('Optymalizacja korytarzowa (MILP)'),sol=opt.solver,frozen=opt.method!=='joint-leg-milp-v1',capacityFallback=sol.fallback?.overloaded===true;
  if(opt.rejected){
   const f=opt.failure||{},signed=n=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(3):'nie ustalono';
   sec.append(rptEl('p','Przypisanie zakończone. Optymalizacja taboru nieudana. Odrzucono plan MILP; zapisano popyt bazowy i poprzedni plan taborowy. Potoki nie stanowią gwarancji przewozu wszystkich osób.','rpt-issue'));
   sec.append(rptEl('p','Przyczyna: '+(f.reason||'brak szczegółów')));
   rptSimple(sec,['Wskaźnik','Baza','Odrzucony plan','Różnica (plan − baza)'],[
    ['Podróże',rptNum(opt.baseline.served),rptNum(f.candidate?.served),signed(f.deltaServed)],
    ['Wsiadania',rptNum(opt.baseline.boardings),rptNum(f.candidate?.boardings),signed(f.deltaBoardings)]
   ]);
   if(f.accounting){const a=f.accounting;sec.append(rptEl('p',a.message+' · '+(a.line!=null?'linia '+(a.lineName??current.rows[a.line]?.name??a.line)+' · ':'')+'oczekiwano '+a.expected+' · odtworzono '+a.actual+' · różnica '+signed(a.delta)));}
   const shortages=f.overloaded?.length?f.overloaded:(f.diagnostic?.bottlenecks||[]).map(b=>({line:current.rows[b.line]?.name??String(b.line),hour:b.hour,direction:b.direction,peak:b.needed,capacity:b.maxCapacity,extra:b.extra}));
   if(shortages.length){
    sec.append(rptEl('h3','Niedobór pojemności w odrzuconym planie'));
    rptTable(sec,[C('Linia',r=>r.line,r=>rptLineLink(win,r.line,true)),C('Godzina',r=>r.hour,r=>rptHour(r.hour)),C('Kierunek',r=>r.direction==null?'—':r.direction===0?'A → B':'B → A'),C('Popyt os./h/kier.',r=>r.peak),C('Oferta os./h/kier.',r=>r.capacity),C('Brakuje os./h/kier.',r=>r.extra??Math.max(0,r.peak-r.capacity))],shortages,{sort:5,desc:true});
   }
   sec.append(rptEl('p','Brak pełnego odtworzenia może uniemożliwić obliczenie różnicy globalnej. Powyżej pokazano dostępne dane zamiast zakładać różnicę równą zero.','rpt-muted'));
   sec.append(rptEl('h3','Zachowany plan – stan po przeliczeniu'));
   rptKpis(sec,[['Przypisane podróże',rptNum(opt.verified.served)],['Wsiadania',rptNum(opt.verified.boardings)],['Pojazdy',rptNum(opt.verified.buses)],['Linie powyżej docelowego napełnienia',rptNum(opt.overloaded?.length)]]);
  }else{
  sec.append(rptEl('p',opt.valid?(frozen?'Kontrola bilansu i pojemności OK — stały popyt, bez ponownego wyboru tras.':'Weryfikacja OK — brak przeciążonych linii i spadku sumy obsługiwanych podróży.'):capacityFallback?'UWAGA: zapisano wariant z niedoborem pojemności. Potoki są popytem, a nie gwarantowaną liczbą przewiezionych osób.':'UWAGA: wariant eksperymentalny nie przeszedł weryfikacji.','rpt-issue'));
  rptKpis(sec,[['Przypisania całej sieci',rptNum(opt.assignmentPasses)],['Grupy relacji',rptNum(sol.groups)],['Grupy ze wspólnymi liniami',rptNum(sol.flexibleGroups)],['Status solvera',sol.optimal?(opt.noiseConsolidation?.length?'Optimum przed konsolidacją':'Optimum (tolerancja 1%)'):capacityFallback?'Plan z niedoborem':sol.fallback?'Plan awaryjny (nieoptymalny)':'Dopuszczalny plan'],['Koszt względny przed',rptNum(opt.prior.cost)],['Koszt względny po',rptNum(opt.verified.cost)]]);
  rptSimple(sec,['Wskaźnik','Przed zmianą','Weryfikacja','Zmiana'],[
   ['Pojazdy',rptNum(opt.prior.buses),rptNum(opt.verified.buses),rptDeltaText(opt.verified.buses,opt.prior.buses)],
   [capacityFallback?'Przypisane podróże (baza 30 min)':'Obsłużone podróże (baza 30 min)',rptNum(opt.baseline.served),rptNum(opt.verified.served),rptDeltaText(opt.verified.served,opt.baseline.served)],
   ['Wsiadania (baza 30 min)',rptNum(opt.baseline.boardings),rptNum(opt.verified.boardings),rptDeltaText(opt.verified.boardings,opt.baseline.boardings)]
  ]);
  sec.append(rptEl('p',frozen?'Jedno przypisanie bazowe. MILP rozdziela całe nogi podróży między dopuszczalne linie o tych samych przystankach. Napełnienia i wejścia odtworzono z rozdziału i niezależnie sprawdzono jego ograniczenia. Nie sprawdza to rzeczywistego czasu oczekiwania ani możliwości przesiadek w rozkładzie minutowym. Koszt jest wskaźnikiem pracy taboru, nie wynikiem finansowym w PLN.':'Model zachowuje całe relacje między tymi samymi przystankami i godziny wsiadania z bazowego przypisania. Weryfikacja ponownie wybiera trasy; różnice nie są automatycznie korygowane. Koszt jest względnym wskaźnikiem pracy taboru, nie wynikiem finansowym w PLN.','rpt-muted'));
  }
  if(opt.noiseConsolidation?.length){
   sec.append(rptEl('h3','Konsolidacja znikomych potoków'));
   if(opt.milpVerified)sec.append(rptEl('p','Koszt względny po samym MILP: '+rptNum(opt.milpVerified.cost)+' → po konsolidacji: '+rptNum(opt.verified.cost)+'.','rpt-muted'));
   sec.append(rptEl('p','Po sprawdzeniu MILP na liniach, których szczyt jest niższy niż połowa pojemności minibusa co 120 min, liczba kursów w każdym kierunku wynika z zaokrąglenia w górę dobowych wsiadań podzielonych przez 75% pojemności minibusa (lub niższe docelowe napełnienie). Nie usunięto żadnej podróży. W nowych obliczeniach podstawowe kursy zachowują najważniejsze potoki szkolne (od jednej osoby na kierunek i pół dnia). Dodatkowy kurs wymusza co najmniej pięć dojazdów uczniów lub pracowników łącznie w godzinie i kierunku. Mniejsze potoki pozostają w bilansie, ale mogą zmienić godzinę. Godziny w raporcie linii odpowiadają proponowanym kursom, a nie pierwotnemu popytowi. Przesiadki i obiegi wymagają sprawdzenia.','rpt-decision-warning'));
   rptTable(sec,[C('Linia',r=>r.name,r=>rptLineLink(win,r.name,true)),C('Wsiadania / dobę',r=>r.boarding),C('Przed',r=>r.before),C('Po',r=>r.after),C('Pojazdy',r=>r.buses,r=>r.beforeBuses+' → '+r.buses),C('Popyt A / B',r=>r.directionBoardings?.map(rptNum).join(' / ')??'—'),C('Maks. przesunięcie (h)',r=>r.maxShift),C('Godziny chronione A / B',r=>r.protectedHours?.map(ds=>ds.length?ds.map(h=>rptHour(h)).join(', '):'brak').join(' / ')??'brak danych'),C('Kursy A / B',r=>r.departures.map(ds=>ds.map(h=>String(h).padStart(2,'0')+':00').join(', ')).join(' / '))],opt.noiseConsolidation,{sort:1,search:'Numer linii'});
  }
  if(opt.overloaded?.length){
   sec.append(rptEl('h3',opt.rejected?'Linie wymagające wzmocnienia w zachowanym planie':'Linie wymagające wzmocnienia'));
   rptTable(sec,[C('Linia',r=>r.line,r=>rptLineLink(win,r.line,true)),C('Godzina',r=>r.hour,r=>rptHour(r.hour)),C('Kierunek',r=>r.direction==null?'—':r.direction===0?'A → B':'B → A'),C('Popyt os./h/kier.',r=>r.peak),C('Oferta os./h/kier.',r=>r.capacity),C('Brakuje os./h/kier.',r=>r.extra??Math.max(0,r.peak-r.capacity))],opt.overloaded,{sort:5,desc:true});
   sec.append(rptEl('p','Najgorsze wykorzystanie pojemności dla każdej linii; niedobór nie jest liczbą nieprzewiezionych podróży w całej dobie. Szczegóły odcinków są w raporcie pojemności i analizie linii.','rpt-muted'));
  }
  if(!opt.rejected){
  const detail=(opt.lineResults||[]).map(r=>({...r,over:r.overloaded??r.verifiedPeak>r.capacity+1e-5,diff:r.verifiedPeak-r.modelPeak}));
  rptTable(sec,[C('Linia',F,lineMap),C('Plan: wsiadania',r=>r.modelBoarding),C(frozen?'Odtworzone wsiadania':'Weryfikacja: wsiadania',r=>r.verifiedBoarding),C('Plan: szczyt os./h',r=>r.modelPeak),C(frozen?'Odtworzony szczyt os./h':'Weryfikacja: szczyt os./h',r=>r.verifiedPeak),C('Limit os./h (największe wykorzystanie)',r=>r.capacity),C('Takt max/min',r=>r.frequency??'—'),C('Różnica szczytu',r=>r.diff),C('Ocena',r=>r.over?'Przeciążenie':r.noiseConsolidation?'Konsolidacja godzinowa':'OK')],detail,{sort:6,desc:true,search:'Numer linii',searchBy:r=>[r.name],filters:[['all','Wszystkie'],['over','Przeciążone']],match:(r,v)=>v==='all'||r.over});
  }
 }
 const charts=win.section('Wykresy porównawcze'),chartDetails=rptEl('details'),grid=rptEl('div',null,'rpt-chart-grid');chartDetails.append(rptEl('summary','Rozwiń wykresy'),grid);charts.append(chartDetails);
 const ranked=rows.filter(r=>r.boarding!=null).sort((a,b)=>b.boarding-a.boarding).slice(0,12);
 rptBars(grid,'Największe potoki – wsiadania / dobę',ranked.map(r=>({label:lineMap(r),values:old?[r.boarding,r.before]:[r.boarding]})),old?['Teraz','Poprzednio']:['Teraz']);
 const intervals=[['do 15',r=>r.interval<=15],['16–30',r=>r.interval>15&&r.interval<=30],['31–60',r=>r.interval>30&&r.interval<=60],['61–119',r=>r.interval>60&&r.interval<120],['≥ 120',r=>r.interval>=120]];
 rptBars(grid,'Najkrótszy takt – liczba linii',intervals.map(([label,fn])=>({label:label+' min',values:old?[rows.filter(fn).length,(old.rows||[]).filter(fn).length]:[rows.filter(fn).length]})),old?['Teraz','Poprzednio']:['Teraz']);
 rptBars(grid,'Tabor – liczba pojazdów',Object.entries(current.fleet.byType).filter(([k,v])=>v.buses||old?.fleet?.byType?.[k]?.buses).map(([k,v])=>({label:v.label,values:old?[v.buses,old.fleet?.byType?.[k]?.buses??null]:[v.buses]})),old?['Teraz','Poprzednio']:['Teraz']);
 rptBars(grid,'Największe wzrosty i spadki (wsiadania)',rows.filter(r=>r.change!==null&&r.change!==0).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)).slice(0,10).map(r=>({label:rptButton(r.name+' · '+(r.change>0?'+':'')+rptNum(r.change),()=>rptLineLink(win,r.name).click()),values:[r.boarding,r.before]})),old?['Teraz','Poprzednio']:['Teraz','Poprzednio']);
 const lineSection=win.section('Linie');
 lineSection.append(rptEl('p','Kliknij numer linii, by pokazać przebieg na mapie. Takt max/min: najdłuższy i najkrótszy odstęp w godzinach kursowania. Napełnienie [%] to najgorsza relacja potoku godzinowego do nominalnej przepustowości w tej samej godzinie.','rpt-muted'));
 rptTable(lineSection,[C('Linia',F,lineMap),C('Relacja',r=>r.relation),C('Poprzednio',r=>r.before),C('Wsiadania',r=>r.boarding),C('Zmiana',r=>r.change,r=>rptDeltaText(r.boarding,r.before)),C('Szczyt os./h/kier.',r=>r.peak),C('Napełnienie %',r=>r.capacity),C('Takt max/min',r=>r.interval,r=>r.frequency||rptNum(r.interval)+' min'),C('Prawo Matomiego',r=>r.matomi?.social?'Częstotliwość socjalna':r.matomi?.warning?'Do przebudowy':'—'),C('Tabor',r=>fleetTypes[r.type]?.label||'—'),C('Pojazdy',r=>r.buses),C('Wozokm/dobę',r=>r.vehicleKm),C('km',r=>r.km),C('Analiza',F,analysis)],rows,{sort:3,desc:true,search:'Numer lub relacja linii',searchBy:r=>[r.name,r.relation],filters:[['all','Wszystkie linie'],['zero','Bez pasażerów'],['missing','Brak potoków'],['over','Przeciążone'],['rare','Takt ≥ 120 min'],['social','Częstotliwość socjalna'],['mini','Minibus'],['solo','Solo'],['articulated','Przegubowe']],match:(r,v)=>v==='all'||v==='zero'&&r.boarding===0||v==='missing'&&r.boarding==null||v==='over'&&r.overloaded||v==='rare'&&r.interval>=120||v==='social'&&r.matomi?.social||v===r.type});
 if(lines.some(l=>servicePeriodModel.valid(l.servicePlan))){
  const section=win.section('Częstotliwości i godziny kursów'),planned=lines.filter(l=>servicePeriodModel.valid(l.servicePlan)),projected=Array.from({length:24},(_,h)=>({h,buses:planned.reduce((n,l)=>n+servicePeriodModel.fleetAt(l,cycleKm(l)/25*60+10,h),0),rates:planned.reduce((n,l)=>{const v=servicePeriodModel.at(l,h);return n+(v>0?60/v:0)},0)}));
  section.append(rptEl('p','Takt max/min lub pojedyncze kursy A → B i B → A. Godziny kursów są wskazaniami dla rozkładu, nie sprawdzonymi odjazdami z krańca. Liczba pojazdów jest szacunkowa, bez obiegów i dojazdów technicznych.','rpt-muted'));
  rptBars(section,'Szacowany tabor według godziny',projected.map(r=>({label:rptHour(r.h),values:[r.buses]})),['Pojazdy']);
  rptTable(section,[C('Linia',l=>l.name,l=>rptLineLink(win,l.name,true)),C('Takt max/min',l=>servicePeriodModel.limits(l).min,l=>servicePeriodModel.label(l)),C('Godziny wzmocnienia / kursów',l=>servicePeriodModel.departureLabel(l)||servicePeriodModel.hourRanges(servicePeriodModel.peakHours(l))||'—'),C('Bez kursów',l=>servicePeriodModel.hourRanges(Array.from({length:24},(_,h)=>h).filter(h=>servicePeriodModel.at(l,h)===0))||'—'),C('Wozokm/dobę',l=>servicePeriodModel.vehicleKm(l,cycleKm(l),18,currentDirections(l)?.map(v=>v?.km))),C('Pojazdy maks.',l=>fleetCount(l))],planned,{search:'Numer linii',searchBy:l=>[l.name],sort:5,desc:true});
 }
 const stopSection=win.section('Przystanki'),oldStops=new Map((old?.stops||[]).map(r=>[r.k,r]));
 const stopRows=current.stops.map(r=>({...r,board:r.known?r.boarding:null,alight:r.known?r.alighting:null,before:oldStops.get(r.k)?.known?oldStops.get(r.k).boarding:null,pop:r.population?.[1]??null}));
 const stopMap=r=>rptPoint(win,r.p,r.name,r.lines.join(', '));
 rptBars(stopSection,'Największe węzły – wsiadania i wysiadania / dobę',stopRows.filter(r=>r.known).sort((a,b)=>(b.board+b.alight)-(a.board+a.alight)).slice(0,10).map(r=>({label:stopMap(r),values:[r.board,r.alight]})),['Wsiada','Wysiada']);
 rptTable(stopSection,[C('Przystanek',r=>r.name+' '+r.k,stopMap),C('Wsiadania przed',r=>r.before),C('Wsiada',r=>r.board),C('Wysiada',r=>r.alight),C('Mieszkańcy 300 m',r=>r.population?.[0]),C('500 m',r=>r.pop),C('800 m',r=>r.population?.[2]),C('Linie',r=>r.lines.join(', '),r=>rptLineLinks(win,r.lines))],stopRows,{sort:2,desc:true,search:'Przystanek, współrzędne lub linia',searchBy:r=>[r.name,r.k,...r.lines],filters:[['all','Wszystkie przystanki'],['zero','Bez pasażerów'],['low','Dużo mieszkańców, mały potok'],['unknown','Brak danych']],match:(r,v)=>v==='all'||v==='zero'&&r.board===0&&r.alight===0||v==='low'&&r.known&&r.pop>=2000&&r.board<100||v==='unknown'&&!r.known});
 stopSection.append(rptEl('p','Ludność w promieniu liczona w linii prostej; nie należy sumować mieszkańców z nakładających się zasięgów.','rpt-muted'));
 const removalSection=win.section('Słabe linie – dane szczegółowe');
 removalSection.append(rptEl('p','Próg roboczy: < 20 wsiadań/dobę lub < 0,1 wsiadania/wozokm. Wozokilometry dla 18 h kursowania; utrata dostępu według promienia dojścia w linii prostej, przy usunięciu jednej linii. Alternatywna linia nie gwarantuje tej samej relacji OD.','rpt-muted'));
 rptTable(removalSection,[C('Linia',F,lineMap),C('Wsiadania',r=>r.board),C('Wozokm/dobę',r=>r.vehicleKm),C('Wejścia/wozokm',r=>r.efficiency,r=>r.efficiency?.toFixed(3)??'—'),C('Śr. napełnienie',r=>r.averageLoad,r=>r.averageLoad?.toFixed(2)??'—'),C('Ludność bez dostępu',r=>r.pop),C('Przystanki bez alternatywy',r=>r.unique),C('Alternatywne linie',r=>r.alternatives.join(', '),r=>rptLineLinks(win,r.alternatives)),C('Ocena',r=>r.status)],removal,{sort:3,filters:[['weak','Słabe linie i brak danych'],['candidate','Kandydaci'],['protect','Chronić dostępność'],['all','Wszystkie linie']],match:(r,v)=>v==='all'||v==='weak'&&r.status!=='Poza progiem'||v==='candidate'&&r.candidate||v==='protect'&&r.status==='Chronić dostępność'});
 const settlements=win.section('Miejscowości'),vInfo=rptEl('p','Wczytywanie danych…','rpt-muted');settlements.append(vInfo);let settlementPopulation=null;
 const villageTable=rptTable(settlements,[C('Miejscowość',r=>r.name,r=>rptPoint(win,r.p,r.name,'Pokrycie: '+rptNum(r.coverage)+'%')),C('Ludność',r=>r.population),C('Obsłużeni',r=>r.covered),C('Pokrycie %',r=>r.coverage),C('Przystanki',r=>r.stops),C('Linie',r=>r.lines.join(', '),r=>rptLineLinks(win,r.lines)),C('Najlepszy takt',r=>r.interval)],[],{sort:1,desc:true,search:'Nazwa miejscowości',searchBy:r=>[r.name],filters:[['all','Wszystkie'],['none','Bez obsługi'],['low','Pokrycie < 80%'],['rare','Takt > 30 min']],match:(r,v)=>v==='all'||v==='none'&&r.population>0&&r.covered===0||v==='low'&&r.coverage!=null&&r.coverage<80||v==='rare'&&r.interval>30});
 settlementPopulationReport().then(data=>{settlementPopulation=data;vInfo.textContent='Mieszkańcy przypisani do najbliższego punktu miejscowości w promieniu 5 km, nie do granic administracyjnych. Nieprzypisani: '+rptNum(data.unassigned)+'. Dostępność według promienia dojścia w linii prostej.';villageTable.setRows(data.rows)}).catch(e=>{vInfo.textContent='Błąd: '+e.message});
 const workplaces=win.section('Zakłady pracy'),jInfo=rptEl('p','Wczytywanie danych…','rpt-muted');workplaces.append(jInfo);let workplaceCoverage=null;
 const jobsTable=rptTable(workplaces,[C('Zakład',r=>r.name,r=>rptPoint(win,r.p,r.name,r.status,r.id)),C('Pracownicy',r=>r.employees),C('Przypisani',r=>r.assigned),C('Podróże pracy/dobę',r=>r.trips),C('Potencjał KZ/dobę',r=>r.potential),C('Udział KZ (%)',r=>r.transitShare==null?null:Math.round(r.transitShare*10)/10),C('Szczyt do pracy (os./h)',r=>r.peakIn==null?null:Math.round(r.peakIn)),C('Szczyt z pracy (os./h)',r=>r.peakOut==null?null:Math.round(r.peakOut)),C('Przystanek (m)',r=>r.nearest),C('Zasięg (m)',r=>r.radius),C('Linie',r=>r.lines.join(', '),r=>rptLineLinks(win,r.lines)),C('Takt min',r=>r.bestInterval),C('Status',r=>r.status)],[],{sort:1,desc:true,search:'Nazwa zakładu',searchBy:r=>[r.name],filters:[['poor','Brak obsługi lub rzadkie kursy'],['all','Wszystkie'],['none','Bez przystanku'],['rare','Rzadkie kursy']],match:(r,v)=>v==='all'||v==='poor'&&r.status!=='Przystanek dostępny'||v==='none'&&!r.lines.length||v==='rare'&&r.status==='Rzadkie kursy'});
 workplaceCoverageReport().then(data=>{workplaceCoverage=data;const missing=data.filter(j=>!j.lines.length);jInfo.textContent='Zakłady: '+data.length+' · bez przystanku: '+missing.length+' · pracownicy bez przystanku: '+rptNum(missing.reduce((n,j)=>n+j.employees,0))+' · odległości w linii prostej; potencjał KZ przed stratami dojścia, nie napełnienie autobusów.';jobsTable.setRows(data)}).catch(e=>{jInfo.textContent='Błąd: '+e.message});
 const preschoolSection=win.section('Przedszkola'),preschools=kindergartenReport();
 preschoolSection.append(rptEl('p',preschools.length?'Przyjazdy 07–08, powroty 14–17. Podróże obejmują dzieci z opiekunami, bez podróży pracowników. Potencjał KZ przed stratami dojścia.':'Brak danych przedszkoli – wygeneruj potoki w nowym modelu.','rpt-muted'));
 rptTable(preschoolSection,[C('Przedszkole',r=>r.name,r=>rptPoint(win,r.p,r.name,'',r.id)),C('Dzieci zadeklarowane',r=>r.children),C('Dzieci przypisane',r=>r.assigned),C('Pracownicy',r=>r.workers),C('Podróże dzieci z opiekunami/dobę',r=>r.trips),C('Potencjał KZ/dobę',r=>r.potential),C('KZ rano os./h',r=>r.peakIn),C('KZ powrót – maks. os./h',r=>r.peakOut)],preschools,{sort:5,desc:true,search:'Nazwa przedszkola',searchBy:r=>[r.name]});
 const railSection=win.section('Stacje kolejowe – dojazdy'),railStations=railReport();
 railSection.append(rptEl('p',railStations.length?'Wymiana dobowa UTK to wsiadania i wysiadania. Udział podróży zewnętrznych jest założeniem. Wszystkie te podróże uczestniczą w wyborze pieszo/autobusem. Udział autobusu to wynik ostatniego przypisania, a piesze obejmują również lokalne podróże w jednej komórce. Przy MILP ze stałym popytem wybór dotyczy taktu bazowego, nie końcowego rozkładu.':'Brak danych kolejowych – wygeneruj podróże po imporcie lub uzupełnieniu wymiany.','rpt-muted'));
 rptTable(railSection,[C('Stacja',r=>r.name,r=>rptPoint(win,r.p,r.name)),C('Rok',r=>r.year),C('Źródło',r=>r.source),C('Wymiana / dobę',r=>r.daily),C('Podróże zewn.',r=>r.external),C('Przypisano do rejonów',r=>r.assigned),C('Brak rejonu',r=>r.unassigned),C('Pieszo',r=>r.walked),C('Autobusem',r=>r.bus),C('Brak obsługi',r=>r.unserved),C('Udział autobusu (%)',r=>r.share),C('Podstawa wyboru',r=>r.basis)],railStations,{sort:7,desc:true,search:'Nazwa stacji',searchBy:r=>[r.name]});
 win.actions.prepend(rptButton('Eksport JSON',()=>rptDownload('raport-sieci.json',JSON.stringify({current,previous:old,workplaceCoverage,preschools,railStations,removal,settlementPopulation,decisionReport,generatorRanking})),'rpt-secondary'));
}
function showReportLine(line,parent=null){
 const d=line.diag||lineDiagnostics.get(line);if(!d||!Array.isArray(d.hours)||!Array.isArray(d.od)||!Array.isArray(d.jobs)){alert('Przelicz zapotrzebowanie całej sieci, aby uzyskać analizę tej linii.');return}
 const directions=rptDirectionData(line),peak=rptLinePeak(line,directions),win=rptWindow('Analiza potoków · linia '+line.name,stopRelation(line),parent),C=rptCols;
 const mapLine=()=>rptFocus(win,{paths:directions.map(d=>d.path),title:'Linia '+line.name,detail:stopRelation(line)});
 win.actions.prepend(rptButton('Pokaż linię na mapie',mapLine,'rpt-secondary'));
 const top=win.section('Podsumowanie');
 const capacity=fleetTypes[line.vehicleType]?.capacity;
 rptKpis(top,[['Wsiadania / dobę',rptNum(line.dailyBoardings)],['Bezpośrednie',rptNum(d.direct)],['Z przesiadką',rptNum(d.transfer)],['Szczyt os./h/kier.',rptNum(peak?.n??line.peak)],['Takt max/min',servicePeriodModel.label(line)],['Pojazdy',rptNum(fleetCount(line))]]);
 if(peak&&peak.n>0){
  const card=rptEl('div',null,'rpt-peak');card.append(rptEl('strong','Największy potok: '+rptNum(peak.n)+' os./h · '+rptHour(peak.h)),rptEl('h3',peak.a.name+' → '+peak.b.name),rptEl('p',capacity&&servicePeriodModel.at(line,peak.h,peak.dir)>0?'Szacunkowo '+rptNum(peak.n*servicePeriodModel.at(line,peak.h,peak.dir)/60)+' osób na kurs · '+rptNum(100*peak.n*servicePeriodModel.at(line,peak.h,peak.dir)/(60*capacity))+'% nominalnej pojemności.':'Kierunek '+(peak.dir?'B → A':'A → B')),rptButton('Pokaż odcinek na mapie',()=>rptFocus(win,{paths:[peak.path],points:[{p:peak.a.p,name:peak.a.name},{p:peak.b.p,name:peak.b.name}],title:'Największe napełnienie · '+line.name,detail:peak.a.name+' → '+peak.b.name+' · '+rptNum(peak.n)+' os./h · '+rptHour(peak.h)}),'rpt-primary'));top.append(card);
 }else top.append(rptEl('p',peak?'Nie zarejestrowano potoku na linii.':'Brak dokładnego profilu kierunkowego – przelicz zapotrzebowanie.','rpt-muted'));
 if(line.noiseConsolidation)top.append(rptEl('p','Konsolidacja znikomych potoków: kursy wyznaczono według dobowych wsiadań. '+(line.noiseConsolidation.protectedHours?'Chronione godziny uczniów i pracowników'+(line.noiseConsolidation.minimumProtectedHourly?' (dodatkowy kurs od '+rptNum(line.noiseConsolidation.minimumProtectedHourly)+' os./h/kier.)':'')+': '+line.noiseConsolidation.protectedHours.map(v=>v.length?v.map(rptHour).join(', '):'brak').join(' / ')+'. ':'')+'Maksymalne przesunięcie godziny popytu: '+rptNum(line.noiseConsolidation.maxShift)+' h; przesiadki i obiegi wymagają weryfikacji.','rpt-decision-warning'));
 if(matomiStatus(line)?.social)top.append(rptEl('p','Linia kursuje z częstotliwością socjalną.','rpt-muted'));
 if(servicePeriodModel.sparse(line.servicePlan))top.append(rptEl('p',servicePeriodModel.departureLabel(line)+' · proponowane godziny kursów', 'rpt-muted'));
 const hourly=win.section('Godziny'),hourRow=rptEl('div',null,'rpt-hour-chart'),hasPeriods=servicePeriodModel.valid(line.servicePlan),caps=Array.from({length:24},(_,h)=>[0,1].map(k=>servicePeriodModel.capacity(line,h,(capacity||0)*getOccupancy()/100,k))),max=Math.max(1,...d.hours.flat(),...(hasPeriods?caps.flat():[]));
 for(let h=0;h<24;h++){const item=rptButton(String(h).padStart(2,'0'),()=>{hourSelect.value=String(h);drawProfile();profile.scrollIntoView({block:'start',behavior:'smooth'})},'rpt-hour');const bars=rptEl('div',null,'rpt-hour-bars');for(let k=0;k<2;k++){const bar=rptEl('span');bar.style.height=(100*Math.max(0,Number(d.hours[h]?.[k])||0)/max)+'%';bar.style.background=rptColors[k];bars.append(bar)}if(hasPeriods){for(const c of caps[h]){const capBar=rptEl('span');capBar.style.height=(100*c/max)+'%';capBar.style.background='#94a3b8';bars.append(capBar)}const v=servicePeriodModel.at(line,h);item.append(rptEl('small',servicePeriodModel.hourLabel(line,h)));if(line.servicePlan.hours?.[h]===1&&v>0)item.style.background='#fef3c7';}
 item.prepend(bars);item.title=rptHour(h)+' · '+d.hours[h].map(rptNum).join(' / ')+' os./h'+(hasPeriods?' · '+servicePeriodModel.hourLabel(line,h)+' · pojemność A/B '+caps[h].map(rptNum).join('/'):'');hourRow.append(item)}hourly.append(rptEl('p','Kliknij godzinę, aby zobaczyć profil przystankowy. Niebieski – A → B, zielony – B → A.'+(hasPeriods?' Szary – docelowa pojemność A/B; pod godziną takt w minutach lub AB/BA (pojedynczy kurs), żółte tło – szczyt. — oznacza brak kursów.':''),'rpt-muted'),hourRow);
 rptTable(hourly,[C('Godzina',r=>r.h,r=>rptButton(rptHour(r.h),()=>{hourSelect.value=String(r.h);drawProfile();profile.scrollIntoView({block:'start',behavior:'smooth'})})),C('A → B os./h',r=>r.a),C('B → A os./h',r=>r.b),C('Takt / kurs',r=>servicePeriodModel.hourLabel(line,r.h)),C('Limit A → B',r=>caps[r.h][0]),C('Limit B → A',r=>caps[r.h][1]),C('Wykorzystanie limitu',r=>Math.max(...[r.a,r.b].map((n,k)=>caps[r.h][k]>0?100*n/caps[r.h][k]:n>1e-5?Infinity:0)),r=>[r.a,r.b].map((n,k)=>caps[r.h][k]>0?rptNum(100*n/caps[r.h][k])+'%':n>1e-5?'brak pojemności':'—').join(' / '))],d.hours.map((v,h)=>({h,a:v[0],b:v[1]})),{pageSize:24});
 const profile=win.section('Profil między przystankami'),controls=rptEl('div',null,'rpt-toolbar'),hourSelect=rptEl('select'),dirSelect=rptEl('select');
 for(let h=0;h<24;h++){const o=rptEl('option',rptHour(h));o.value=h;hourSelect.append(o)}hourSelect.value=String(peak?.h??d.peak?.h??8);hourSelect.setAttribute('aria-label','Godzina potoku');
 for(const dr of directions){const o=rptEl('option',(dr.dir?'B → A':'A → B')+' · '+dr.label);o.value=dr.dir;dirSelect.append(o)}dirSelect.value=String(peak?.dir??directions[0]?.dir??0);dirSelect.setAttribute('aria-label','Kierunek linii');
 controls.append(rptEl('span','Godzina'),hourSelect,rptEl('span','Kierunek'),dirSelect);profile.append(controls);const profileBody=rptEl('div');profile.append(profileBody);
 function showSegment(r){rptFocus(win,{paths:[r.path],points:[{p:r.a.p,name:r.a.name},{p:r.b.p,name:r.b.name}],title:'Linia '+line.name+' · '+rptHour(r.h),detail:r.a.name+' → '+r.b.name+' · '+rptNum(r.n)+' os./h'})}
 function drawProfile(){profileBody.replaceChildren();const dr=directions.find(x=>x.dir===Number(dirSelect.value)),h=Number(hourSelect.value),segments=dr&&rptSegmentLoads(line,dr,h);
  if(!segments){profileBody.append(rptEl('p','Brak danych dla tego kierunku. Przelicz zapotrzebowanie sieci.'));return}
  const max=Math.max(0,...segments.map(r=>r.n));rptBars(profileBody,'Potok na kolejnych odcinkach · '+rptHour(h),segments.map(r=>({label:rptButton(r.a.n+'. '+r.a.name+' → '+r.b.name,()=>showSegment(r)),values:[r.n]})),['os./h'],Math.max(1,max));
  rptTable(profileBody,[C('Lp.',r=>r.a.n),C('Od',r=>r.a.name,r=>rptPoint(win,r.a.p,r.a.name)),C('Do',r=>r.b.name,r=>rptPoint(win,r.b.p,r.b.name)),C('Potok os./h',r=>r.n),C('Osób/kurs',r=>servicePeriodModel.at(line,h,dr.dir)>0?r.n*servicePeriodModel.at(line,h,dr.dir)/60:null),C('Napełnienie %',r=>capacity&&servicePeriodModel.at(line,h,dr.dir)>0?100*r.n*servicePeriodModel.at(line,h,dr.dir)/(60*capacity):null),C('Mapa',r=>r.a.n,r=>rptButton('Odcinek',()=>showSegment(r)))],segments,{sort:0,search:'Nazwa przystanku',searchBy:r=>[r.a.name,r.b.name],pageSize:50});
 }
 hourSelect.onchange=dirSelect.onchange=drawProfile;drawProfile();
 const stopSection=win.section('Wsiadania i wysiadania'),stops=directions.flatMap(dr=>dr.stops.map(s=>({...s,dir:dr.dir}))).filter(s=>s.counts);
 if(stops.length)rptTable(stopSection,[C('Kierunek',r=>r.dir?'B → A':'A → B'),C('Lp.',r=>r.n),C('Przystanek',r=>r.name,r=>rptPoint(win,r.p,r.name)),C('Wsiada/dobę',r=>r.counts[0]),C('Wysiada/dobę',r=>r.counts[1])],stops,{sort:3,desc:true,filters:[['all','Oba kierunki'],['0','A → B'],['1','B → A']],match:(r,v)=>v==='all'||r.dir===Number(v)});
 else if(line.stopCounts)rptTable(stopSection,[C('Przystanek',r=>r.name,r=>rptPoint(win,r.p,r.name)),C('Wsiada/dobę',r=>r.counts[0]),C('Wysiada/dobę',r=>r.counts[1])],lineStops(line).map(i=>({p:line.path[i],name:rptStopName(line,line.path[i],i),counts:line.stopCounts[i]||[0,0]})),{sort:1,desc:true});
 else stopSection.append(rptEl('p','Brak danych przystankowych.'));
 const purposes=win.section('Cele podróży');rptBars(purposes,'Wsiadania według celu',Object.entries(d.purposes||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>({label:rptLabels[k]||k,values:[n]})),['wsiadania/dobę']);
 const od=win.section('Relacje OD');od.append(rptEl('p','Do 30 największych relacji modelu; punkty oznaczają komórki źródłowe/docelowe, nie pojedynczych pasażerów.','rpt-muted'));
 const coords=p=>p.map(x=>x.toFixed(5)).join(', ');
 rptTable(od,[C('Cel podróży',r=>rptLabels[r.kind]||r.kind),C('Z',r=>coords(r.a),r=>rptPoint(win,r.a,'Źródło '+coords(r.a))),C('Do',r=>coords(r.b),r=>rptPoint(win,r.b,'Cel '+coords(r.b))),C('Wsiadania/dobę',r=>r.n),C('Mapa',r=>r.n,r=>rptButton('Oba punkty',()=>rptFocus(win,{points:[{p:r.a,name:'Źródło'},{p:r.b,name:'Cel'}],title:'Relacja OD · '+line.name,detail:rptNum(r.n)+' wejść/dobę'})))],d.od,{sort:3,desc:true,filters:[['all','Wszystkie cele'],...Object.entries(rptLabels)],match:(r,v)=>v==='all'||r.kind===v});
 const jobs=win.section('Miejsca pracy'),jobInfo=rptEl('p','Wczytywanie nazw zakładów…','rpt-muted');jobs.append(jobInfo);
 const jobsTable=rptTable(jobs,[C('Zakład / komórka',r=>r.name,r=>r.p?rptPoint(win,r.p,r.name):r.name),C('Wsiadania/dobę',r=>r.n)],[],{sort:1,desc:true});
 fetch('/api/workplaces.php').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(data=>{const by=new Map();for(const f of data.features||[]){if(f.geometry?.type!=='Point')continue;const p=[f.geometry.coordinates[1],f.geometry.coordinates[0]],k=key(p);if(!by.has(k))by.set(k,[]);by.get(k).push({p,name:f.properties?.name||f.id})}jobsTable.setRows(d.jobs.map(v=>{const list=by.get(v.k)||[];return {...v,name:list.map(x=>x.name).join(', ')||v.k,p:list.length===1?list[0].p:null}}));jobInfo.textContent='Nazwy dopasowane do komórek modelu; przy kilku obiektach w komórce nie wskazujemy jednego zakładu jako celu.'}).catch(e=>{jobInfo.textContent='Nie wczytano nazw zakładów: '+e.message;jobsTable.setRows(d.jobs.map(v=>({...v,name:v.k})))});
}

 function showMilpFailure(routes,plans,options,diagnostic){
  const win=rptWindow('Brak dopuszczalnego planu MILP','Diagnoza ostatniej próby • nie zapisano zmian');
  const sec=win.section('Gdzie brakuje pojemności');
  const rows=diagnostic.bottlenecks.map(b=>{
   const line=routes[b.line],plan=plans[b.plan],opt=options[b.line].reduce((a,c)=>c.capacity>a.capacity?c:a);
   const fullPath=plan.directionIndex!=null?currentDirections(line)?.[plan.directionIndex]?.path:line.path;
   const reverse=b.direction===1;
   let from=b.fromIndex,to=b.toIndex;
   // Expand only the stop labels, not the highlighted bottleneck geometry.
   // Legacy reverse plans use original path indices; directional plans already
   // use indices in their physical direction of travel.
   const dirs=rptDirectionData(line);
   const dir=dirs.find(d=>d.dir===(plan.directionIndex??(reverse?1:0)));
   let a,z;
   if(dir?.stops?.length&&fullPath?.length){
    const first=reverse?fullPath.length-1-to:from,last=reverse?fullPath.length-1-from:to;
    a=dir.stops.filter(s=>s.i<=first).at(-1);z=dir.stops.find(s=>s.i>=last);
   }
   const path=fullPath?.slice(from,to+1)||[];if(reverse)path.reverse();
   const label=(a?.name||'Punkt '+(reverse?to:from))+' → '+(z?.name||'Punkt '+(reverse?from:to));
   return {...b,name:String(line.name),path,label,opt,a,z};
  });
  rptKpis(sec,[['Linie z niedoborem',rptNum(rows.length)],['Brakująca pojemność',rptNum(diagnostic.totalExtra),'suma dodatkowej pojemności os./h/kier. na liniach, nie liczba utraconych podróży'],['Diagnoza',diagnostic.optimal?'Minimalna suma niedoborów':'Przykładowy wariant','cały popyt zachowany']]);
  sec.append(rptEl('p','Solver sprawdził maksymalną dozwoloną ofertę każdej linii. Poniżej jeden wariant rozdziału całego popytu z niedoborem pojemności. Na wspólnym korytarzu niedobór może zostać przeniesiony na inną linię; nie każda pozycja wymaga niezależnego wzmocnienia. Kliknij odcinek, aby pokazać go na mapie.'));
  rptTable(sec,[
   rptCols('Linia',r=>r.name),rptCols('Odcinek',r=>r.label,(r,v)=>r.path.length>1?rptButton(v,()=>rptFocus(win,{paths:[r.path],title:'Linia '+r.name+' · niedobór pojemności',detail:r.label+' · '+rptHour(r.hour)+' · '+rptNum(r.needed)+' / '+rptNum(r.maxCapacity)+' os./h/kier.',color:'#dc2626'})):v),
   rptCols('Godzina',r=>r.hour,(r,v)=>rptHour(v)),
   rptCols('Popyt os./h/kier.',r=>r.needed),rptCols('Maks. oferta',r=>r.maxCapacity),rptCols('Brakuje',r=>r.extra),
   rptCols('Maksymalny wariant',r=>(fleetTypes[r.opt.type]?.label||r.opt.type)+' co '+rptNum(r.opt.interval)+' min'),
   rptCols('Przyczyna',r=>r.exclusive?'Popyt bez alternatywy przekracza limit':'Niedobór przy wspólnym podziale')
  ],rows,{sort:5,desc:true,search:'Szukaj linii lub odcinka…'});
  const help=win.section('Co zmienić');
  help.append(rptEl('p','Jeżeli linia ma narzucony typ taboru, sprawdź ustawienie Auto lub większy autobus. Jeśli już osiąga maksymalną ofertę, rozważ dodatkowe połączenie obsługujące tę samą relację lub zmianę przebiegu sąsiedniej linii. Nie obniżaj popytu tylko po to, aby solver się zmieścił. Następnie przelicz sieć ponownie.'));
  return win;
 }
 return {rptNetworkStops,openNetworkReport,showReportLine,rptDirectionData,rptSegmentLoads,rptLinePeak,rptCompare,showMilpFailure};
}

