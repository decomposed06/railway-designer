/* Four self-contained, portrait social media graphics from saved assignment results. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.facebookExport=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const W=1080,H=1350,ink='#173449',muted='#526875',teal='#087e83',red='#ad354b';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const fmt=n=>n!=null&&Number.isFinite(Number(n))?Math.round(n).toLocaleString('pl-PL'):'—';
 const pct=n=>Number.isFinite(n)?n.toLocaleString('pl-PL',{maximumFractionDigits:1})+'%':'—';
 const t=(x,y,s,size=25,fill=ink,weight=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+esc(s)+'</text>';
 const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
 const pathValid=p=>Array.isArray(p)&&p.length>=2&&p.every(q=>Array.isArray(q)&&q.length>=2&&q.slice(0,2).every(Number.isFinite));
 const variants=l=>l.directionSource===JSON.stringify(l.path)&&Array.isArray(l.directionVariants)&&l.directionVariants.length&&l.directionVariants.every(v=>pathValid(v?.path))?l.directionVariants:null;
 function routesFromLines(lines){
  return lines.map(l=>({name:l.name,color:l.color,paths:(variants(l)||[{path:l.path}]).filter(v=>pathValid(v.path)).map(v=>({path:v.path,stops:[]}))})).filter(l=>l.paths.length);
 }
 function segmentLoads(lines){
  const edges=new Map();let missing=0,known=0;
  const key=p=>p.map(n=>n.toFixed(7)).join(',');
  function add(path,loads,dir){
   if(!pathValid(path)||!Array.isArray(loads)||!Array.from({length:24},(_,h)=>loads[h*2+dir]).every(row=>Array.isArray(row)&&row.length>=path.length&&row.every(Number.isFinite))){missing++;return}
   known++;const sums=new Float64Array(path.length-1);
   for(let h=0;h<24;h++){let n=0;const row=loads[h*2+dir];for(let i=0;i<sums.length;i++){n+=row[i];sums[i]+=Math.max(0,n)}}
   for(let i=0;i<sums.length;i++){if(sums[i]<=1e-8)continue;const a=path[i],b=path[i+1],ka=key(a),kb=key(b);if(ka===kb)continue;const k=ka<kb?ka+'|'+kb:kb+'|'+ka;const old=edges.get(k);if(old)old.n+=sums[i];else edges.set(k,{a,b,n:sums[i]})}
  }
  for(const l of lines){const v=variants(l),dirs=l.oneWay||l.circular?1:2;if(v){for(let d=0;d<dirs;d++)add(v[d]?.path,l.directionResults?.[d]?.loads,0)}else for(let d=0;d<dirs;d++)add(l.path,l.loads,d)}
  const segments=[...edges.values()];return {segments,missing,known,max:segments.reduce((m,s)=>Math.max(m,s.n),0)};
 }
 function sameReport(saved,current){
  if(!saved?.rows?.length||current?.rows?.length!==saved.rows.length)return false;
  const byName=new Map(saved.rows.map(r=>[String(r.name),r]));
  return current.rows.every(r=>{const s=byName.get(String(r.name));return s&&['km','interval','type','boarding','buses'].every(k=>s[k]===r[k])&&JSON.stringify(s.servicePlan??null)===JSON.stringify(r.servicePlan??null)});
 }
 function boundsOf(routes){
  let s=90,w=180,n=-90,e=-180;for(const l of routes)for(const r of l.paths)for(const [lat,lon] of r.path){s=Math.min(s,lat);n=Math.max(n,lat);w=Math.min(w,lon);e=Math.max(e,lon)}
  const dy=Math.max(.008,(n-s)*.055),dx=Math.max(.008,(e-w)*.055);return [s-dy,w-dx,n+dy,e+dx];
 }
 function frame(title,subtitle,body,report,source=''){
  const date=String(report.date||'').slice(0,10);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="DejaVu Sans, Arial, sans-serif">'+rect(0,0,W,H,'#f3f6f7')+rect(0,0,W,13,teal)+t(60,63,'PHOTOTRANS DESIGNER  /  MODEL TRANSPORTU',22,teal,700)+t(60,124,title,49,ink,700)+t(60,166,subtitle,25,muted)+body+rect(60,1270,960,2,'#ced9dd')+t(60,1303,'Symulacja, nie pomiar rzeczywisty'+(date?'  •  '+date:''),20,muted)+t(60,1332,source||'Region wałbrzysko-świdnicki',20,muted)+'</svg>';
 }
 function mapEmbed(svg){return svg.replace(/^<svg /,'<svg x="60" y="185" ')}
 function build({lines,report,features=[],topography=[]},mapBuilder){
  if(!report?.demandAudit?.travellerShare?.groups?.length||!report?.totals||!report.assignment)throw Error('Brak kompletnego zapisanego raportu. Przelicz sieć.');
  const routes=routesFromLines(lines),loads=segmentLoads(lines);if(!routes.length||!loads.known)throw Error('Brak zapisanej geometrii lub obciążeń linii. Przelicz sieć.');
  if(loads.missing)throw Error('Brak obciążeń dla '+loads.missing+' kierunków. Przelicz sieć przed publikacją.');
  const share=report.demandAudit.travellerShare,tot=report.totals,verified=report.optimizer?.verified||report.optimizer?.baseline||{};
  const geo=features.filter(f=>{const t=f.properties?.tags||{};return !t.building&&!['residential','service','footway','path','track','steps','living_street','unclassified'].includes(t.highway)&&(!t.place||['city','town','village'].includes(t.place))});
  const base={bounds:boundsOf(routes),lines:routes,features:geo,topography,social:true};
  const source=geo.length||topography.length?'Dane mapy © OpenStreetMap contributors':'Brak podkładu mapowego – zapisane geometrie tras';
  const network=mapEmbed(mapBuilder(base).svg);
  const flow=mapEmbed(mapBuilder({...base,segments:loads.segments,flowMax:loads.max}).svg);
  const networkBody=network+t(60,1190,fmt(tot.lines)+' linii  •  '+fmt(tot.stops)+' przystanków  •  '+fmt(tot.km)+' km tras',30,ink,700)+t(60,1232,'Numery linii pokazane w miarę miejsca; kolory zgodne z projektem.',21,muted);
  let flowBody=flow;
  const samples=[.01,.1,1];
  samples.forEach((v,i)=>{const x=60+i*320;flowBody+='<path d="M'+x+' 1184h65" stroke="'+red+'" stroke-width="'+(.7+10*Math.sqrt(v))+'" stroke-linecap="round"/>'+t(x+79,1192,fmt(loads.max*v),24,ink,700)});
  flowBody+=t(60,1232,'Pasażerowie na odcinku / dobę, suma obu kierunków i identycznych odcinków.',20,muted);
  let stats='';
  const metrics=[['Podróże autobusem / dobę',verified.served],['Potencjalne podróże KZ / dobę',share.totalPotential??share.potential],['Wejścia do autobusów / dobę',tot.boarding],['Liczba linii',tot.lines],['Przystanki',tot.stops],['Pojazdy w planie',tot.buses]];
  metrics.forEach(([label,value],i)=>{const x=60+(i%2)*490,y=200+Math.floor(i/2)*174;stats+=rect(x,y,470,154,'#fff',16)+t(x+24,y+72,fmt(value),57,ink,700)+t(x+24,y+119,label,25,muted)});
  stats+=t(60,771,'Struktura taboru',34,ink,700);
  let x=60;const types=Object.entries(report.fleet?.byType||{}).filter(([,v])=>v.buses>0),colors=['#087e83','#517ba0','#d17844','#87949d'];
  types.forEach(([k,v],i)=>{const w=960*v.buses/Math.max(1,tot.buses);stats+=rect(x,805,w,52,colors[i%4]);if(w>70)stats+=t(x+w/2,840,fmt(v.buses),25,'#fff',700,'middle');x+=w});
  types.forEach(([k,v],i)=>{const y=902+i*43;stats+=rect(60,y-18,24,24,colors[i%4],4)+t(100,y+2,v.label,25,ink)+t(1020,y+2,fmt(v.buses)+' poj.',25,ink,700,'end')});
  stats+=t(60,1095,(share.railRaw?'Udział KZ poza dojazdami kolejowymi: ':'Potencjalny udział komunikacji zbiorowej: ')+pct(share.actual),29,teal,700)+t(60,1138,'Linie przeciążone: '+fmt(tot.overloaded)+'  •  Długość tras: '+fmt(tot.km)+' km',25,ink)+t(60,1185,'Wejścia obejmują każde wejście po przesiadce; podróż liczymy raz.',21,muted)+t(60,1225,'Plan pojemnościowy nie jest jeszcze gotowym rozkładem jazdy.',21,muted);
  const groups=share.groups,step=Math.min(82,Math.floor(905/groups.length)),barX=450,barW=455,start=236;
  let chart=t(60,210,'Grupa podróżnych',22,muted,700)+t(1020,210,'Udział KZ',22,muted,700,'end');
  const targetX=barX+barW*Math.min(100,Math.max(0,share.target))/100;
  for(let i=0;i<groups.length;i++){
   const g=groups[i],y=start+i*step,v=g.raw>0?100*g.potential/g.raw:NaN,label=g.key==='secondary'?'Szkoła średnia (<18 lat)':g.key==='secondaryAdult'?'Szkoła średnia (18+ lat)':g.label;
   chart+=t(60,y+30,label,23,ink)+rect(barX,y+8,barW,27,'#dde6e9',5)+rect(barX,y+8,barW*(Number.isFinite(v)?Math.max(0,Math.min(100,v))/100:0),27,teal,5)+t(1020,y+30,pct(v),25,ink,700,'end');
  }
  chart+='<path d="M'+targetX+' '+start+' V'+(start+step*groups.length-15)+'" stroke="#173449" stroke-width="2" stroke-dasharray="6 5"/>'+t(60,1176,'Średnia ważona: '+pct(share.actual)+'  •  Cel: '+pct(share.target),29,teal,700)+t(60,1217,(share.railRaw?'Poza dojazdami kolejowymi; szacunki, nie badanie ankietowe.':'Szacunki według grup i celu podróży, nie lokalne badanie ankietowe.'),21,muted);
  const subtitle='Region wałbrzysko-świdnicki';
  return [
   ['01-siec-autobusowa.png','Projekt sieci autobusowej',frame('Projekt sieci autobusowej',subtitle,networkBody,report,source)],
   ['02-potoki-pasazerskie.png','Potoki pasażerskie',frame('Potoki pasażerskie','Przypisane do autobusów na odcinkach sieci',flowBody,report,source)],
   ['03-statystyki-sieci.png','Sieć w liczbach',frame('Sieć w liczbach',subtitle,stats,report)],
   ['04-grupy-podroznych.png','Grupy podróżnych',frame('Kto korzysta z autobusów?','Modelowany udział KZ w podróżach każdej grupy',chart,report)]
  ].map(([filename,title,svg])=>({filename,title,svg}));
 }
 async function pngBlob(svg){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Nie udało się odczytać grafiki SVG'));img.src=url});
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.getContext('2d').drawImage(img,0,0,W,H);
   return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Nie udało się utworzyć PNG')),'image/png'));
  }finally{URL.revokeObjectURL(url)}
 }
 async function preview(graphics){
  const d=document.createElement('dialog'),heading=document.createElement('h2'),close=document.createElement('button'),status=document.createElement('p'),grid=document.createElement('div'),urls=[];
  d.style.cssText='width:min(920px,90vw);max-height:85vh;overflow:auto;border:1px solid #cbd5e1;border-radius:12px;padding:20px;color:#173449';
  heading.textContent='Eksport na Facebooka — 1080 × 1350 px';close.textContent='Zamknij';close.onclick=()=>d.close();grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px';
  d.append(heading,close,status,grid);document.body.append(d);d.addEventListener('close',()=>{for(const u of urls)URL.revokeObjectURL(u);d.remove()},{once:true});d.showModal();
  try{for(const [i,g] of graphics.entries()){if(!d.open)return;status.textContent='Tworzenie PNG '+(i+1)+' / '+graphics.length+'…';await new Promise(r=>setTimeout(r,20));const b=await pngBlob(g.svg);if(!d.open)return;const u=URL.createObjectURL(b);urls.push(u);const item=document.createElement('div'),image=document.createElement('img'),a=document.createElement('a');image.src=u;image.alt=g.title;image.style.cssText='width:100%;height:auto;display:block;border:1px solid #cbd5e1';a.href=u;a.download=g.filename;a.textContent='Pobierz PNG — '+g.title;a.style.cssText='display:block;margin:10px 0;font-weight:bold';item.append(image,a);grid.append(item)}status.textContent='Cztery osobne pliki PNG. Pobierz wybrane grafiki.'}catch(e){if(d.open)status.textContent='Błąd eksportu: '+e.message;throw e}
 }
 return {build,segmentLoads,routesFromLines,sameReport,pngBlob,preview};
});
