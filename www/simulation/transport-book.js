/* A4 transport plan: pure book layout from the simulator's saved results.
   SVG is kept vector; the browser's native PDF printer embeds local fonts. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.transportBook=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(n,d=1)=>n!=null&&Number.isFinite(Number(n))?Number(n).toLocaleString('pl-PL',{maximumFractionDigits:d}):'—';
 const valid=n=>n!=null&&Number.isFinite(Number(n));
 const sum=(a,f)=>a.reduce((n,x)=>n+(Number(f(x))||0),0);
 const chunk=(rows,n)=>Array.from({length:Math.ceil(rows.length/n)},(_,i)=>rows.slice(i*n,(i+1)*n));
 const byName=(a,b)=>String(a.name).localeCompare(String(b.name),'pl',{numeric:true});
 const color=s=>/^#[0-9a-f]{6}$/i.test(s||'')?s:'#315c87';
 const purpose={work:'Praca',school:'Szkoła',kindergarten:'Przedszkole',shop:'Zakupy',clinic:'Przychodnia',hospital:'Szpital',office:'Urząd',rail:'Kolej – dojazdy',tourism:'Turystyka i kultura'};
 const date=s=>s?new Date(s).toLocaleString('pl-PL',{timeZone:'Europe/Warsaw'}):'brak daty';
 const hour=h=>String(h).padStart(2,'0')+':00';
 const hRange=h=>hour(h)+'–'+hour(h+1);
 const bounds=paths=>{let b=[90,180,-90,-180];for(const p of paths)for(const [a,z] of p){b=[Math.min(b[0],a),Math.min(b[1],z),Math.max(b[2],a),Math.max(b[3],z)]}return b};
 const pad=(b,n=.025)=>[b[0]-n,b[1]-n,b[2]+n,b[3]+n];
 const inside=(p,b)=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
 const intersects=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
 // Liang–Barsky line clipping, preserving exact real endpoints.
 function clipSegment(a,b,r){
  let lo=0,hi=1;const dy=b[0]-a[0],dx=b[1]-a[1];
  for(const [p,q] of [[-dy,a[0]-r[0]],[dy,r[2]-a[0]],[-dx,a[1]-r[1]],[dx,r[3]-a[1]]]){
   if(!p){if(q<0)return null;continue}const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null;
  }
  if(hi-lo<1e-10)return null;
  const pt=t=>t===0?a:t===1?b:[a[0]+dy*t,a[1]+dx*t];
  return [pt(lo),pt(hi)];
 }
 const same=(a,b)=>a&&b&&Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-9;
 function clipRoutes(routes,b){
  const out=[];
  for(const l of routes){
   const paths=[];
   for(const r of l.paths){
    let run=[];
    const flush=()=>{if(run.length>1)paths.push({path:run,stops:(r.stops||[]).filter(s=>inside(s.p,b)&&run.some(p=>same(p,s.p)))});run=[]};
    for(let i=1;i<r.path.length;i++){
     const x=clipSegment(r.path[i-1],r.path[i],b);
     if(!x){flush();continue}
     if(run.length&&!same(run.at(-1),x[0]))flush();if(!run.length)run.push(x[0]);run.push(x[1]);
    }flush();
   }
   if(paths.length)out.push({...l,paths});
  }return out;
 }
 function atlas(routes){
  const extent=pad(bounds(routes.flatMap(l=>l.paths.map(r=>r.path))),.009),lonKm=111.195*Math.cos((extent[0]+extent[2])/2*Math.PI/180);
  // Same geographic scale on every sheet, with 10% overlap to retain context.
  // Limit extremely large studies to a manageable number of atlas sheets.
  const w=Math.max(6.5,(extent[3]-extent[1])*lonKm/11),h=w*1120/920,dx=w/lonKm,dy=h/111.195,sx=dx*.9,sy=dy*.9;
  const cols=Math.max(1,Math.ceil(((extent[3]-extent[1])-dx)/sx)+1),rows=Math.max(1,Math.ceil(((extent[2]-extent[0])-dy)/sy)+1),out=[];
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
   const b=[extent[2]-i*sy-dy,extent[1]+j*sx,extent[2]-i*sy,extent[1]+j*sx+dx],lines=clipRoutes(routes,b);
   if(lines.length)out.push({id:String.fromCharCode(65+i%26)+(i>=26?Math.floor(i/26)+1:'')+(j+1),bounds:b,lines});
  }
  return {extent,tiles:out,overviewExtent:bounds(out.map(t=>[[t.bounds[0],t.bounds[1]],[t.bounds[2],t.bounds[3]]]))};
 }
 function geometryBounds(f){
  let b=[90,180,-90,-180];const visit=v=>{if(!Array.isArray(v))return;if(typeof v[0]==='number'&&typeof v[1]==='number'){b=[Math.min(b[0],v[1]),Math.min(b[1],v[0]),Math.max(b[2],v[1]),Math.max(b[3],v[0])]}else for(const x of v)visit(x)};
  visit(f.geometry?.coordinates);return b;
 }
 function work(l,periods,cycleKm,directions,lengths=null){
  if(periods.sparse?.(l.servicePlan)){const courses=periods.courses(l),vehicleKm=periods.vehicleKm(l,cycleKm,18,lengths);return {cycles:courses/directions,courses,meanKm:courses?vehicleKm/courses:null,vehicleKm}}
  const estimatedCycles=periods.valid(l.servicePlan)?sum(Array.from({length:24},(_,h)=>periods.at(l,h)),i=>i>0?60/i:0):l.interval>0?18*60/l.interval:0;
  return {cycles:estimatedCycles,courses:estimatedCycles*directions,meanKm:directions?cycleKm/directions:null,vehicleKm:estimatedCycles*cycleKm};
 }
 const label=(n,unit='')=>fmt(n)+(valid(n)?unit:'');
 const t=(headers,rows,classes='')=>'<table class="'+classes+'"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const note=s=>'<p class="note">'+esc(s)+'</p>';
 const subtitle=s=>'<p class="sub">'+esc(s)+'</p>';
 const kpis=rows=>'<div class="kpis">'+rows.map(([a,b])=>'<div><span>'+esc(a)+'</span><strong>'+esc(b)+'</strong></div>').join('')+'</div>';
 const image=(svg,cls='map')=>'<img class="'+cls+'" alt="Mapa" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)+'">';
 const lineTag=l=>'<span class="line-tag" style="background:'+color(l.color)+'">'+esc(l.name)+'</span>';
 function hourChart(l){
  const hours=l.hours||[],cap=l.hourCap||[],tact=l.tacts||[],has=hours.some(x=>x&&x.some(valid));if(!tact.length&&!has)return note('Brak obliczeń godzinowych.');
  const max=Math.max(1,...hours.flatMap(a=>Array.isArray(a)?a.filter(valid).map(Number):[]),...cap.filter(valid).map(Number)),W=690,H=165,base=125,top=14,X=39,step=26.5,scale=(base-top)/max;
  let svg='<svg class="hour-chart" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg"><g font-family="Arial, sans-serif" font-size="9" fill="#334155">';
  for(let i=0;i<=4;i++){const v=max*i/4,y=base-v*scale;svg+='<path d="M37 '+y+'H678" stroke="#dbe2e8" stroke-width=".7"/><text x="34" y="'+(y+3)+'" text-anchor="end">'+esc(fmt(v,0))+'</text>'}
  for(let h=0;h<24;h++){const x=X+h*step;
   for(let d=0;d<2;d++)if(valid(hours[h]?.[d])){const z=Math.max(0,Number(hours[h][d]))*scale;svg+='<rect x="'+(x+d*8)+'" y="'+(base-z)+'" width="7" height="'+z+'" fill="'+(d?'#16867d':'#315c87')+'"/>'}
   for(let d=0;d<2;d++){const c=l.hourCaps?.[h]?.[d]??cap[h];if(valid(c)){const y=base-Math.max(0,Number(c))*scale;svg+='<path d="M'+(x+d*8)+' '+y+'h7" stroke="#bb6a22" stroke-width="1.7"/>'}}
   svg+='<text x="'+(x+7)+'" y="139" text-anchor="middle">'+String(h).padStart(2,'0')+'</text><text x="'+(x+7)+'" y="154" text-anchor="middle" font-weight="700">'+esc(l.sparse?(l.departures||[]).map((ds,d)=>ds.includes(h)?(d?'BA':'AB'):'').filter(Boolean).join('/')||'—':tact[h]>0?fmt(tact[h]):tact[h]===0?'—':'?')+'</text>';
  }svg+='</g></svg>';
  return '<div class="legend"><i style="background:#315c87"></i>A → B <i style="background:#16867d"></i>B → A <i style="background:#bb6a22"></i>Limit pojemności</div>'+svg+note('Górny wykres: największy potok na odcinku w danej godzinie (os./h/kier.). Dolny wiersz: takt [min] lub AB/BA dla pojedynczych kursów; — oznacza brak kursów.'+(!has?' Brak danych o obciążeniu.':'')+(l.sparse?' '+l.departureLabel+' (godziny modelowe, nie gotowy rozkład).':'')+(l.legacy?' Stały takt modelowy nie określa godzin rozpoczęcia i zakończenia kursów.':'')); 
 }
 function segmentTable(rows,max){
  return '<table class="segments"><thead><tr><th>Lp.</th><th>Przystanek</th><th>Wsiada / wysiada<br>na dobę</th><th>Potok na następnym odcinku<br>os./h</th><th>Na kurs</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.n)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.counts?fmt(r.counts[0],0)+' / '+fmt(r.counts[1],0):'—')+'</td><td>'+(valid(r.load)?'<div class="segbar"><i style="width:'+Math.min(100,100*r.load/Math.max(1,max))+'%"></i><b>'+esc(fmt(r.load,0))+'</b></div>':'—')+'</td><td>'+esc(fmt(r.perCourse))+'</td></tr>').join('')+'</tbody></table>';
 }
 const css=`
 @page{size:A4 portrait;margin:0}
 *{box-sizing:border-box} body{margin:0;background:#dce1e6;color:#172734;font-family:"Bahnschrift Condensed",Bahnschrift,"DejaVu Sans",Arial,sans-serif;font-size:10pt;line-height:1.28}
 .toolbar{position:sticky;top:0;z-index:5;background:#122e43;color:#fff;display:flex;align-items:center;justify-content:center;gap:12px;padding:12px;font:14px Arial,sans-serif}
 button{background:#fff;border:0;border-radius:4px;padding:9px 16px;font-weight:bold;cursor:pointer;color:#122e43}
 .page{position:relative;background:#fff;margin:12px auto;width:210mm;height:296.8mm;padding:13mm 14mm 17mm;page-break-after:always;break-after:page;overflow:hidden;box-shadow:0 3px 14px #0002}
 .page:last-child{page-break-after:auto;break-after:auto}.page-body{transform-origin:top left}.page-body.compact{font-size:9pt}.page-body.compact table{font-size:8pt}.page-body.compact td,.page-body.compact th{padding:1.15mm 1.2mm}.page-body.compact .map{height:185mm}.running{font-size:8pt;letter-spacing:1px;color:#577589;display:flex;justify-content:space-between;border-bottom:1px solid #d5e0e8;padding-bottom:2.5mm;margin-bottom:4mm}
 .foot{position:absolute;bottom:8mm;left:14mm;right:14mm;display:flex;justify-content:space-between;border-top:1px solid #d5e0e8;padding-top:2mm;color:#577589;font-size:8pt}.foot b{color:#122e43}
 h1,h2,h3,p{margin:0 0 2.8mm}h1{font-size:24pt;line-height:1.06;color:#122e43}h2{font-size:16pt;color:#122e43;margin-top:3mm}h3{font-size:11pt;color:#315c87}
 .sub{color:#526a79;font-size:10pt;margin-bottom:4mm}.note{font-size:8.5pt;line-height:1.3;color:#526a79;margin:2.5mm 0;overflow-wrap:anywhere}
 .cover{background:linear-gradient(145deg,#fff 0%,#fff 58%,#e1ebf0 100%)}.cover h1{font-size:40pt;max-width:170mm;line-height:1.05;margin-top:23mm}.cover .deck{font-size:18pt;color:#315c87;margin-bottom:9mm}.cover .cover-mark{width:26mm;height:4mm;background:#d07338;margin-bottom:8mm}
 .cover .meta{border-left:3px solid #315c87;padding-left:4mm;margin:11mm 0;font-size:11pt}.cover .summary{max-width:160mm;font-size:12pt;color:#526a79}
 .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:2.5mm;margin:3mm 0 4mm}.kpis>div{background:#edf3f7;border-top:2px solid #315c87;padding:3mm;min-width:0}.kpis span{display:block;color:#526a79;font-size:8.5pt}.kpis strong{display:block;font-size:18pt;line-height:1.12;overflow-wrap:anywhere;color:#122e43}
 table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9pt;line-height:1.22;margin:2mm 0 3mm}thead{background:#17384e;color:white}th{text-align:left;font-weight:600;padding:2mm 1.5mm;overflow-wrap:anywhere}td{padding:1.6mm 1.5mm;vertical-align:top;border-bottom:1px solid #dce5eb;overflow-wrap:anywhere}tr:nth-child(even) td{background:#f2f6f8}
 .two td:first-child,.two th:first-child{width:60%}.wide-first td:first-child,.wide-first th:first-child{width:42%}.rank td:first-child,.rank th:first-child{width:13%}
 .toc td:first-child{width:85%}.toc td:last-child{text-align:right;font-weight:bold}.toc td{padding:2.4mm 1.5mm}
 .map{display:block;width:100%;height:202mm;object-fit:contain;margin:1mm 0}.map-caption{display:flex;justify-content:space-between;color:#526a79;font-size:8pt}.line-tag{color:white;display:inline-block;padding:1mm 3mm;border-radius:2mm;min-width:12mm;text-align:center;vertical-align:middle}
 .legend{display:flex;gap:2mm;align-items:center;font-size:8.5pt;color:#526a79;margin-bottom:1mm}.legend i{width:4mm;height:2.5mm;display:inline-block;margin-left:2mm}
 .hour-chart{width:100%;height:auto;display:block}.segments th:nth-child(1){width:8%}.segments th:nth-child(2){width:36%}.segments th:nth-child(3){width:21%}.segments th:nth-child(4){width:25%}.segments th:nth-child(5){width:10%}
 .segbar{position:relative;min-height:5mm;background:#e8eef2;display:flex;align-items:center;justify-content:flex-end;padding:0 1mm;overflow:hidden}.segbar i{position:absolute;left:0;top:0;bottom:0;background:#a4c6dd}.segbar b{z-index:1;font-size:8.5pt;color:#17384e}
 .split{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.split table{font-size:8.2pt}.split td,.split th{padding:1.3mm}.rankgrid{display:grid;grid-template-columns:1fr 1fr;gap:3mm}.rankgrid h3{margin:2mm 0 0}.rankgrid table{font-size:8.4pt;margin:1mm 0}
 .callout{border-left:3px solid #d07338;background:#fff5e9;padding:3mm;margin-top:3mm;font-size:9pt}.mini{font-size:8pt}.nowrap{white-space:nowrap}.page a{color:inherit;text-decoration:none}
 @media print{body{background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{display:none}.page{margin:0;box-shadow:none}}
 `;
 function build(data,mapBuilder){
  const pages=[],lines=[...(data.lines||[])].sort(byName),routes=lines.map(l=>({name:l.name,color:l.color,paths:l.directions.map(d=>({path:d.path,stops:d.stops.map((s,i)=>({p:s.p,name:s.name,terminal:i===0||i===d.stops.length-1}))}))})),atlasData=atlas(routes);
  const title=data.title||'Plan transportowy',report=data.report||{},totals=report.totals||{},sources=(data.features||[]).map(f=>({f,b:geometryBounds(f)})),topo=(data.topography||[]).map(f=>({f,b:geometryBounds(f)}));
  const select=(src,b,overview=false)=>src.filter(x=>intersects(x.b,b)&&(!overview||!x.f.properties?.tags?.building&&!['minor'].includes(data.classify?.(x.f.properties?.tags||{})))).map(x=>x.f);
  const makeMap=(b,l,opts={})=>mapBuilder({bounds:b,lines:l,features:select(sources,b,opts.overview||Boolean(opts.segments)),topography:select(topo,b,opts.overview||Boolean(opts.segments)),...opts});
  const add=(section,heading,body,cls='',toc=true)=>{pages.push({section,heading,body,cls,toc});return pages.length};
  // Cover and table of contents are numbered once all sheets are known.
  add('Okładka',null,'<div class="cover-mark"></div><h1>'+esc(title)+'</h1><p class="deck">'+esc(data.region||'Region wałbrzysko-świdnicki')+'</p><p class="summary">Koncepcja sieci komunikacji autobusowej. Analiza popytu, dostępności, oferty przewozowej i zapotrzebowania na tabor.</p><div class="meta">Scenariusz: dzień roboczy<br>Wygenerowano: '+esc(date(data.date))+'<br>Stan potoków: '+esc(date(data.demandDate))+'<br>Stan obliczeń sieci: '+esc(date(data.assignmentDate))+'</div>'+kpis([['Linie',fmt(lines.length,0)],['Przystanki',fmt(totals.stops,0)],['Wozokilometry / dobę',fmt(sum(lines,l=>l.work?.vehicleKm),0)],['Wsiadania / dobę',fmt(totals.boarding,0)],['Pojazdy w ruchu',fmt(totals.buses,0)],['Mieszkańcy modelu',fmt(data.population,0)]])+note('Opracowanie koncepcyjne oparte na syntetycznym modelu podróży. Nie jest zatwierdzonym rozkładem jazdy ani ustawowym planem transportowym.'),'cover',false);
  add('Spis treści','Spis treści','', '',false);
  const lineIndexes=chunk(lines,23).map((l,i)=>({rows:l,page:add('Skorowidz','Skorowidz linii'+(i?' · cd.':''),'','',false)}));
  const sheetIndexes=chunk(atlasData.tiles,27).map((l,i)=>({rows:l,page:add('Skorowidz','Skorowidz arkuszy mapy'+(i?' · cd.':''),'','',false)}));
  add('Zakres i metodyka','Zakres opracowania',subtitle('Obszar badania, dane wejściowe i interpretacja wyników')+kpis([['Mieszkańcy',fmt(data.population,0)],['Podróże wszystkich środków / dobę',fmt(data.totalTrips,0)],['Potencjał KZ / dobę',fmt(data.potentialTrips,0)],['Długość linii łącznie',label(totals.km,' km')],['Linie z przeciążeniem',fmt(totals.overloaded,0)],['Linie bez obliczeń',fmt(lines.filter(l=>l.boarding==null).length,0)]])+
    t(['Zakres','Opis'],[['Obszar',data.region||'Region wałbrzysko-świdnicki'],['Model czasowy','Dzień roboczy, 24 godziny; model syntetyczny'],['Geometria','Trasy kierunkowe po grafie drogowym, wspólne przystanki; NMT dla dojść, gdy dostępne'],['Źródła','Dane ludności modelu, OpenStreetMap, zakłady pracy i generatory ręczne'],['Obszar linii (WGS84)',atlasData.extent.map(v=>v.toFixed(4)).join(' / ')],['Pojazdy','Minibus 30, solo 80, przegubowy 120 miejsc nominalnych']],'two')+
    '<h2>Interpretacja</h2>'+note('Podróże OD są liczone raz, wsiadania obejmują także przesiadki. Potok na odcinku to największe obciążenie w kierunku, nie liczba wsiadań. Praca przewozowa wynika z modelowych częstotliwości, nie z rozkładu minutowego.')+(data.assignment?'<div class="callout"><b>Ostatnie przypisanie</b><p>'+esc(data.assignment)+'</p></div>':note('Brak zapisanego podsumowania przypisania dla aktualnego projektu.'))+
    (data.warnings||[]).map(x=>note(x)).join(''));
  const parameters=data.parameters||[];
  for(const [i,rows] of chunk(parameters,21).entries())add('Parametry symulacji','Parametry symulacji'+(i?' · cd.':''),subtitle(data.parametersNote||'Ustawienia powiązane z projektem')+t(['Parametr','Wartość'],rows,'two'),'',i===0);
  const gen=[...(data.generators||[])].sort((a,b)=>(b.potential||0)-(a.potential||0)).slice(0,100);
  if(!gen.length)add('Generatory ruchu','Najważniejsze generatory ruchu',note('Brak powiązanych danych o generatorach.'));
  for(const [i,rows] of chunk(gen,15).entries())add('Generatory ruchu','Najważniejsze generatory ruchu'+(i?' · cd.':''),subtitle('Ranking do 100 obiektów wg potencjalnych podróży KZ na dobę.')+t(['Obiekt / lokalizacja','Cel','Pracownicy / uczniowie','Podróże / dobę','Potencjał KZ'],rows.map(r=>[r.name,r.kind,fmt(r.people,0),fmt(r.trips,0),fmt(r.potential,0)]),'wide-first')+note('Dane o zatrudnieniu i uczniach tylko dla obiektów, dla których zadeklarowano liczbę. Liczby podróży są syntetyczne.'),'',i===0);
  const places=[...(data.settlements||[])].filter(r=>r.population>0).sort((a,b)=>b.population-a.population).slice(0,100);
  for(const [i,rows] of chunk(places,20).entries())add('Osiedla i miejscowości','Osiedla i miejscowości'+(i?' · cd.':''),subtitle('Do 100 największych skupisk ludności; przyporządkowanie do nazw miejscowości/osiedli według istniejącego raportu.')+t(['Osiedle / miejscowość','Ludność','W zasięgu','Przystanki','Najkrótszy takt'],rows.map(r=>[r.name,fmt(r.population,0),label(r.coverage,'%'),fmt(r.stops,0),label(r.interval,' min')]),'wide-first')+note('Zasięg planistyczny wg odległości geometrycznej; nie jest to analiza realnych dojść pieszych.'),'',i===0);
  if(!places.length)add('Osiedla i miejscowości','Osiedla i miejscowości',note('Brak danych z raportu ludności i osiedli.'));
  if(data.roadSegments?.length){
   const flowB=pad(bounds(data.roadSegments.map(r=>[r.a,r.b])),.008),map=makeMap(flowB,[],{segments:data.roadSegments,overview:true,flowMax:data.roadMax});
   add('Mapa potoków','Potencjalne potoki komunikacji zbiorowej',subtitle('Podróże w całej dobie, oba kierunki łącznie; potoki przypisane do odcinków grafu drogowego.')+image(map.svg)+ '<div class="map-caption"><span>Grubsza linia = większy potok · od '+esc(fmt(data.roadMinimum,0))+' podr./dobę</span><span>© OpenStreetMap contributors</span></div>'+note('To potencjał KZ, nie napełnienie autobusów. Bez dopasowania drogowego: '+fmt(data.roadMissed,0)+' podróży. Maks. na odcinku: '+fmt(data.roadMax,0)+'.'));
  }else add('Mapa potoków','Potencjalne potoki komunikacji zbiorowej',note(data.roadError||'Brak danych o potokach po drogach.'));
  const ov=makeMap(atlasData.overviewExtent,routes,{tiles:atlasData.tiles,overview:true});
  add('Atlas sieci','Schemat ogólny i skorowidz arkuszy',subtitle('Każdy arkusz A4 zachowuje skalę atlasu; przyległe arkusze częściowo się pokrywają.')+image(ov.svg)+'<div class="map-caption"><span>Granice arkuszy · '+atlasData.tiles.length+' części</span><span>© OpenStreetMap contributors</span></div>'+note('Na arkuszach: kolor linii, numer, nazwa przystanku, strzałki kierunku, kolorowe oznaczenia krańcówek. Odnośniki do wyjątkowo zagęszczonych etykiet na kolejnych stronach.'));
  for(const tile of atlasData.tiles){
   const m=makeMap(tile.bounds,tile.lines);
   add('Atlas sieci','Arkusz '+tile.id,subtitle('Linie: '+tile.lines.slice(0,30).map(l=>l.name).join(', ')+(tile.lines.length>30?' i '+(tile.lines.length-30)+' kolejnych':''))+image(m.svg)+'<div class="map-caption"><span>Uproszczone tło topograficzne</span><span>© OpenStreetMap contributors</span></div>', '',true);
   const missing=[...m.missing.map(v=>[v.code||'—',v.name,'Przystanek']),...m.terminalMissing.map(v=>['Koniec',v.name,'Linie '+v.lines])];
   for(const [i,rows] of chunk(missing,22).entries())add('Atlas sieci','Arkusz '+tile.id+' · indeks etykiet'+(i?' · cd.':''),t(['Odnośnik','Nazwa','Znaczenie'],rows,'wide-first'),'',false);
  }
  const metrics=[['Najdłuższe','km',l=>l.km,-1],['Najkrótsze','km',l=>l.km,1],['Najczęstsze (min. takt)','min',l=>l.minTact>0?l.minTact:null,1],['Najrzadsze (maks. takt)','min',l=>l.maxTact>0?l.maxTact:null,-1],['Najbardziej zatłoczone','%',l=>l.util,-1],['Najmniej zatłoczone','%',l=>l.util,1]];
  add('Ranking linii','Ranking linii',subtitle('Po pięć pozycji w każdej kategorii. Napełnienie względem nominalnej pojemności pojazdu.')+'<div class="rankgrid">'+metrics.map(([name,unit,fn,dir])=>'<div><h3>'+esc(name)+'</h3>'+t(['Linia','Relacja','Wartość'],lines.filter(l=>valid(fn(l))).sort((a,b)=>dir*(fn(a)-fn(b))||byName(a,b)).slice(0,5).map(l=>[l.name,l.relation,label(fn(l),' '+unit)]),'rank')+'</div>').join('')+'</div>'+note('Linie bez danych o napełnieniu są pominięte w rankingu zatłoczenia. Linie z popytem i brakiem kursów: '+(lines.filter(l=>l.noCapacity).map(l=>l.name).join(', ')||'brak zidentyfikowanych')+'.'));
  const groups=new Map();for(const l of lines){const k=l.vehicle||'Nieokreślony',v=groups.get(k)||{type:k,courses:0,vehicleKm:0,buses:0,lines:0};v.lines++;v.courses+=l.work?.courses||0;v.vehicleKm+=l.work?.vehicleKm||0;v.buses+=l.buses||0;groups.set(k,v)}
  const all=[...groups.values()],courses=sum(all,r=>r.courses),vkm=sum(all,r=>r.vehicleKm);
  add('Praca przewozowa','Bilans pracy przewozowej',subtitle('Szacunek liczby kursów i wozokilometrów w dniu roboczym.')+kpis([['Kursy / dobę',fmt(courses,1)],['Wozokilometry / dobę',fmt(vkm,0)],['Pojazdy w ruchu',fmt(sum(all,r=>r.buses),0)]])+t(['Typ taboru','Linie','Pojazdy','Kursy / dobę','Wozokm / dobę'],[...all,{type:'Łącznie',lines:lines.length,buses:sum(all,r=>r.buses),courses,vehicleKm:vkm}].map(r=>[r.type,fmt(r.lines,0),fmt(r.buses,0),fmt(r.courses),fmt(r.vehicleKm,0)]),'wide-first')+
    '<h2>Metoda obliczeń</h2>'+note('Dla pojedynczych kursów: ich rzeczywista liczba w każdym kierunku. Dla zmiennego taktu: suma 60 / takt w każdej aktywnej godzinie × liczba kierunków. Dla starszego stałego modelu przyjęto te same 18 godzin pracy co w istniejącym raporcie. Wozokilometry = suma liczby kursów × długość trasy w każdym kierunku; w tabeli liniowej użyto średniej długości kursu. Dopuszczono wartości ułamkowe, bo nie ma rozkładu minutowego. Nie obejmuje dojazdów technicznych, zjazdów, rezerw ani kosztów finansowych.'));
  for(const [i,rows] of chunk(lines,24).entries())add('Praca przewozowa','Praca przewozowa według linii'+(i?' · cd.':''),t(['Linia','Tabor','Kursy/dobę','Śr. km/kurs','Wozokm/dobę','Pojazdy'],rows.map(l=>[l.name,l.vehicle,fmt(l.work?.courses),fmt(l.work?.meanKm,2),fmt(l.work?.vehicleKm,0),fmt(l.buses,0)])),'',i===0);
  const gaps=data.gaps||[];
  add('Ocena sieci','Dostępność i zalecenia',kpis([['Przeciążone linie',fmt(totals.overloaded,0)],['Linie bez wsiadań',fmt(totals.zero,0)],['Nieobsługiwane podróże',fmt(data.unserved,0)]])+
   '<h2>Największe straty dostępności / połączeń</h2>'+(gaps.length?t(['Relacja / rejon','Potencjalne podróże','Przyczyna'],gaps.slice(0,10).map(r=>[r.name,fmt(r.n,0),r.reason]),'wide-first'):note('Brak aktualnych danych o nieobsługiwanych relacjach.'))+
   '<h2>Rekomendacje do dalszego planowania</h2><ul><li>Zweryfikować linie przeciążone oraz dopasować takt do godzin zmian i szczytów szkolnych.</li><li>Sprawdzić dostęp do dużych zakładów, urzędów, placówek zdrowia i osiedli bez przystanku.</li><li>Przy ograniczaniu linii chronić unikalne odcinki i skoordynować kursy na wspólnych korytarzach.</li><li>Przed wdrożeniem sprawdzić miejsca zawracania, przejezdność dla taboru, czasy przejazdu, rezerwę pojazdów i budżet operatora.</li></ul>'+note('Model pojemnościowy nie jest symulacją rozkładu jazdy. Kwoty finansowe wymagają odrębnych stawek i danych operatora.'));
  for(const l of lines){
   const head=lineTag(l)+' '+esc(l.relation||'');
   add('Karty linii','Linia '+l.name, '<p class="sub">'+head+'</p>'+kpis([['Długość',label(l.km,' km')],['Takt max/min',l.frequency||'—'],['Tabor / liczba',l.vehicle+' · '+fmt(l.buses,0)],['Wsiadania / dobę',fmt(l.boarding,0)],['Szczyt os./h/kier.',fmt(l.peak,0)],['Napełnienie maks.',l.noCapacity?'brak kursów':label(l.util,'%')]])+
    '<h2>Obciążenie i częstotliwość w ciągu doby</h2>'+hourChart(l)+
    '<div class="split"><div><h3>Cele podróży</h3>'+(l.purposes?.length?t(['Cel','Wsiadania/dobę'],l.purposes.slice(0,8).map(([k,n])=>[purpose[k]||k,fmt(n,0)])):note('Brak danych.'))+'</div><div><h3>Największe generatory / komórki</h3>'+(l.generators?.length?t(['Cel / komórka','Wsiadania/dobę'],l.generators.slice(0,6).map(r=>[r.name.length>150?r.name.slice(0,147)+'…':r.name,fmt(r.n,0)])):note('Brak zapisanych powiązań.'))+'</div></div>'+
    note('Generatory: dopasowanie komórek modelu do nazw obiektów. Dla pracy użyto zapisanych komórek miejsc pracy, dla pozostałych celów największych zapisanych relacji OD. Nie jest to dokładne przypisanie do pojedynczego obiektu.'), '',true);
   for(const d of l.directions){
    const rows=d.stops.map((s,i)=>({...s,load:d.profile?.[i]?.n??null,perCourse:valid(d.profile?.[i]?.n)&&(l.sparse?l.departures?.[d.dir]?.includes(d.peakHour):l.tacts?.[d.peakHour]>0)?d.profile[i].n*(l.sparse?1:l.tacts[d.peakHour]/60):null})),max=Math.max(1,...rows.map(x=>x.load||0));
    for(const [i,part] of chunk(rows,18).entries())add('Karty linii','Linia '+l.name+' · '+(d.dir?'B → A':'A → B')+(i?' · cd.':''),subtitle(d.label||l.relation)+note(valid(d.peakHour)?'Profil odcinkowy w godzinie szczytu tego kierunku: '+hRange(d.peakHour)+' · wykres ma wspólną skalę dla kierunku.':'Brak danych odcinkowych; wykaz rzeczywistej kolejności przystanków.')+segmentTable(part,max)+note('Ostatni przystanek nie ma odcinka wyjazdowego. Liczby na kurs są szacunkiem przy równym takcie.'),'',false);
   }
  }
  for(const idx of lineIndexes)pages[idx.page-1].body=t(['Linia','Relacja','Strona'],idx.rows.map(l=>[l.name,l.relation,pages.findIndex(p=>p.section==='Karty linii'&&p.heading==='Linia '+l.name)+1]),'rank');
  for(const idx of sheetIndexes)pages[idx.page-1].body=t(['Arkusz','Strona'],idx.rows.map(tile=>[tile.id,pages.findIndex(p=>p.section==='Atlas sieci'&&p.heading==='Arkusz '+tile.id)+1]),'two');
  // Generate compact TOC by chapter, plus line and atlas page ranges.
  const chapters=[];for(let i=2;i<pages.length;i++){const p=pages[i],last=chapters.at(-1);if(last?.section===p.section)last.end=i+1;else chapters.push({section:p.section,start:i+1,end:i+1})}
  pages[1].body=t(['Rozdział','Strony'],chapters.map(c=>[c.section,c.start===c.end?c.start:c.start+'–'+c.end]),'toc')+note('Skorowidz linii: karty ułożono rosnąco według numeru. Arkusze mapy opisano kodem siatki na schemacie ogólnym.');
  const content=pages.map((p,i)=>'<section class="page '+p.cls+'" id="p'+(i+1)+'"><div class="running"><span>PLAN TRANSPORTOWY</span><span>'+esc(p.section.toLocaleUpperCase('pl'))+'</span></div>'+'<div class="page-body">'+(p.heading?'<h1>'+esc(p.heading)+'</h1>':'')+p.body+'</div><footer class="foot"><span>Region wałbrzysko-świdnicki · dzień roboczy</span><b>'+(i+1)+' / '+pages.length+'</b></footer></section>').join('');
  return {html:'<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+css+'</style></head><body><div class="toolbar"><button id="print-book">Zapisz PDF / Drukuj</button><span>'+pages.length+' stron A4 · w oknie drukowania wybierz „Zapisz jako PDF”; wyłącz nagłówki i stopki przeglądarki.</span></div>'+content+'</body></html>',pages:pages.length,atlasPages:atlasData.tiles.length,chapters};
 }
 async function fitPages(doc){
  await doc.fonts?.ready;
  await Promise.all([...doc.images].map(i=>i.decode()));
  const tooDense=[];
  for(const [i,p] of [...doc.querySelectorAll('.page')].entries()){
   const body=p.querySelector('.page-body'),foot=p.querySelector('.foot');if(!body||!foot)continue;
   const available=foot.getBoundingClientRect().top-body.getBoundingClientRect().top-9;
   body.classList.remove('compact');body.style.zoom='';
   if(body.getBoundingClientRect().height>available)body.classList.add('compact');
   const actual=body.getBoundingClientRect().height;
   if(actual>available){const ratio=available/actual;if(ratio<.84)tooDense.push(i+1);else body.style.zoom=String(Math.max(.84,ratio-.015))}
  }
  return tooDense;
 }
 return {build,atlas,clipRoutes,work,purpose,fitPages};
});
