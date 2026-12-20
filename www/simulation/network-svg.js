/* Geographic, editable SVG export. Inputs use [lat, lon] for transit and
   GeoJSON [lon, lat] for background. No raster tiles or external SVG resources. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkSvg=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const num=n=>Number(n).toFixed(1).replace(/\.0$/,'');
 const key=p=>p.map(x=>Number(x).toFixed(5)).join(',');
 const vertex=p=>p.map(x=>Number(x).toFixed(7)).join(',');
 const edgeKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
 const format=p=>p.map(num).join(',');
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const natural=(a,b)=>String(a).localeCompare(String(b),'pl',{numeric:true});
 const valid=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
 // Prefer the named condensed face, then the condensed width of the variable
 // Bahnschrift family. The SVG stays editable and does not embed font files.
 const fontFamily='"Bahnschrift Condensed", Bahnschrift, "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
 const safeColor=c=>/^#[0-9a-f]{6}$/i.test(c||'')?c:'#315c87';
 const collide=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
 const pointBox=(p,r)=>[p[0]-r,p[1]-r,p[0]+r,p[1]+r];
 const grow=(b,d)=>[b[0]-d,b[1]-d,b[2]+d,b[3]+d];
 const pathBox=p=>{let b=[Infinity,Infinity,-Infinity,-Infinity];for(const q of p){b[0]=Math.min(b[0],q[0]);b[1]=Math.min(b[1],q[1]);b[2]=Math.max(b[2],q[0]);b[3]=Math.max(b[3],q[1])}return b};
 const inside=(b,a)=>b[0]>=a[0]&&b[1]>=a[1]&&b[2]<=a[2]&&b[3]<=a[3];
 function grid(cell=64){
  const cells=new Map();const visit=(b,fn)=>{for(let i=Math.floor(b[0]/cell);i<=Math.floor(b[2]/cell);i++)for(let j=Math.floor(b[1]/cell);j<=Math.floor(b[3]/cell);j++){if(fn(i+','+j))return true}return false};
  return {add(b){visit(b,k=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(b);return false})},hits(b){return visit(b,k=>(cells.get(k)||[]).some(a=>collide(a,b)))}};
 }
 function textWidth(s,size,bold=false,measure){
  // Conservative fallback and additional margin protect labels when font
  // substitution happens in a standalone SVG viewer.
  const approx=[...String(s)].reduce((w,c)=>w+(/[ilI1.,:; !|']/u.test(c)?.36:/[MW@%]/u.test(c)?.96:/[A-ZĄĆĘŁŃÓŚŹŻ]/u.test(c)?.72:.6),0)*size*(bold?1.06:1);
  return Math.max(approx,Number(measure?.(s,size,bold))||0)+size*.15;
 }
 function wrap(s,max,size,bold,measure){
  const words=String(s).trim().split(/\s+/u),out=[];let line='';
  for(const w of words){const next=line?line+' '+w:w;if(line&&textWidth(next,size,bold,measure)>max){out.push(line);line=w}else line=next}
  if(line)out.push(line);return out.length?out:[''];
 }
 function text(x,y,s,size=16,attrs=''){return '<text x="'+num(x)+'" y="'+num(y)+'" font-size="'+size+'" '+attrs+'>'+esc(s)+'</text>'}
 function linesText(x,y,rows,size,attrs='',leading=size*1.22){return rows.map((s,i)=>text(x,y+i*leading,s,size,attrs)).join('')}
 function layer(id,label,body,attrs=''){return '<g id="'+id+'" inkscape:groupmode="layer" inkscape:label="'+esc(label)+'" '+attrs+'>'+body+'</g>'}
 function polyline(p,attrs){return p.length>1?'<polyline points="'+p.map(format).join(' ')+'" '+attrs+'/>':''}
 function pathD(rings){return rings.filter(r=>r.length>=3).map(r=>'M'+r.map(format).join(' L')+' Z').join(' ')}
 function area(p){let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=p[j][0]*p[i][1]-p[i][0]*p[j][1];return Math.abs(a/2)}
 function simplify(p,tolerance=.9){
  if(p.length<=3)return p;const keep=new Uint8Array(p.length),stack=[[0,p.length-1]],tol2=tolerance*tolerance;keep[0]=keep[p.length-1]=1;
  while(stack.length){const [i,j]=stack.pop(),a=p[i],b=p[j],dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy;let best=tol2,k=-1;
   for(let m=i+1;m<j;m++){const c=p[m],t=len2?Math.max(0,Math.min(1,((c[0]-a[0])*dx+(c[1]-a[1])*dy)/len2)):0,d=(c[0]-a[0]-dx*t)**2+(c[1]-a[1]-dy*t)**2;if(d>best){best=d;k=m}}
   if(k>=0){keep[k]=1;stack.push([i,k],[k,j])}
  }return p.filter((_,i)=>keep[i]);
 }
 function samplePath(p){const cum=[0];for(let i=1;i<p.length;i++)cum.push(cum[i-1]+distance(p[i],p[i-1]));const length=cum.at(-1);
  return {length,at(d){let lo=1,hi=p.length-1;while(lo<hi){const m=(lo+hi)>>1;if(cum[m]<d)lo=m+1;else hi=m}const a=p[lo-1],b=p[lo],t=(d-cum[lo-1])/Math.max(1e-8,cum[lo]-cum[lo-1]);return {p:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],angle:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI}}};
 }
 function classify(tags){
  if(['water','bay'].includes(tags.natural)||tags.water||['reservoir','basin'].includes(tags.landuse))return 'water';
  if(['river','stream','canal','ditch','drain'].includes(tags.waterway))return 'waterway';
  if(tags.natural==='wood'||tags.landuse==='forest')return 'forest';
  if(['park','garden','nature_reserve','recreation_ground'].includes(tags.leisure)||['grass','meadow','recreation_ground','village_green','cemetery','orchard'].includes(tags.landuse)||['grassland','scrub','heath','wetland'].includes(tags.natural))return 'green';
  if(['residential','industrial','commercial','retail','railway'].includes(tags.landuse))return 'urban';
  if(tags.building&&tags.building!=='no')return 'building';
  if(['rail','light_rail','narrow_gauge','tram'].includes(tags.railway))return 'rail';
  if(tags.highway&&!['footway','path','steps','bridleway','cycleway','track','construction','proposed','raceway'].includes(tags.highway)){
   if(/^(motorway|trunk|primary)/.test(tags.highway))return 'major';
   if(/^(secondary|tertiary)/.test(tags.highway))return 'secondary';
   if(['service','living_street','residential','unclassified','road'].includes(tags.highway))return 'minor';
  }return null;
 }
 function background(features,topography,project,mapBox,pxKm){
  const groups={forest:[],green:[],urban:[],building:[],water:[],waterway:[],minor:[],secondary:[],major:[],rail:[]},seen=new Set(),places=[],rank={city:0,town:1,village:2,suburb:3,hamlet:4,quarter:5,neighbourhood:6};
  // Generalise individual footprints into a fine built-up mosaic. Larger
  // footprints are drawn as actual polygons; no invented building positions.
  const buildingCells=new Map(),cell=Math.max(5,Math.min(10,pxKm*.065));
  const process=f=>{
   const g=f.geometry,t=f.properties?.tags||{};if(!g?.coordinates)return;
   if(g.type==='Point'&&t.name&&Object.hasOwn(rank,t.place)&&valid(g.coordinates)){const p=project([g.coordinates[1],g.coordinates[0]]);if(inside(pointBox(p,1),mapBox))places.push({p,name:t.name,rank:rank[t.place]});return}
   const kind=classify(t);if(!kind)return;const ident=f.id!=null?kind+'|'+f.id:null;if(ident&&seen.has(ident))return;if(ident)seen.add(ident);
   const cv=r=>r.filter(valid).map(c=>project([c[1],c[0]]));
   const polygons=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
   for(const polygon of polygons){const outer=cv(polygon[0]||[]);if(outer.length<3||!collide(grow(pathBox(outer),1),mapBox))continue;
    const a=area(outer);if(kind==='building'&&a<cell*cell*1.7){
     const b=pathBox(outer),x=Math.floor((b[0]+b[2])/2/cell),y=Math.floor((b[1]+b[3])/2/cell),k=x+','+y;const v=buildingCells.get(k)||{x,y,a:0};v.a+=a;buildingCells.set(k,v);continue;
    }
    if(!['forest','green','urban','building','water'].includes(kind)||a<2)continue;
    const rings=[simplify(outer,.8),...polygon.slice(1).map(cv).filter(r=>r.length>=3&&area(r)>3).map(r=>simplify(r,.8))];
    groups[kind].push('<path d="'+pathD(rings)+'"/>');
   }
   const parts=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[];
   if(['waterway','minor','secondary','major','rail'].includes(kind))for(const r of parts){const p=cv(r);if(p.length>1&&collide(grow(pathBox(p),2),mapBox))groups[kind].push(polyline(simplify(p,.55),'fill="none"'))}
  };
  for(const f of topography||[])process(f);
  for(const f of features||[])process(f);
  // Cell opacity reflects footprint coverage, not population.
  for(const v of buildingCells.values())groups.building.push('<rect x="'+num(v.x*cell)+'" y="'+num(v.y*cell)+'" width="'+num(cell+.1)+'" height="'+num(cell+.1)+'" fill-opacity="'+(Math.min(.88,.16+v.a/(cell*cell)*.49)).toFixed(2)+'"/>');
  const styles={forest:'fill="#dce8d7"',green:'fill="#e8eedb"',urban:'fill="#ece7df"',building:'fill="#c9c4ba"',water:'fill="#bedbe5" stroke="#a9cbd9" stroke-width=".8"',waterway:'stroke="#a6cddc" stroke-width="1.7"',minor:'stroke="#dedbd2" stroke-width="1.15"',secondary:'stroke="#ccc7bd" stroke-width="2.2"',major:'stroke="#bfb7aa" stroke-width="3.2"',rail:'stroke="#a7a5a1" stroke-width="1.7" stroke-dasharray="6 4"'};
  const names={forest:'Lasy',green:'Zieleń',urban:'Tereny zabudowane',building:'Zabudowa',water:'Wody',waterway:'Rzeki i cieki',minor:'Drogi lokalne',secondary:'Drogi zbiorcze',major:'Drogi główne',rail:'Kolej'};
  return {svg:Object.keys(groups).map(k=>layer('topo-'+k,names[k],groups[k].join(''),styles[k]+' fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round"')).join(''),places,counts:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length]))};
 }
 function collectStops(routes){
  const stops=new Map(),lineData=[];
  for(const [i,l] of routes.entries()){
   const directed=new Set(),edges=new Set(),runs=[];let longest=null;
   for(const r of l.paths){const p=r.path;for(let j=1;j<p.length;j++){const a=vertex(p[j-1]),b=vertex(p[j]);if(a===b)continue;directed.add(a+'|'+b);edges.add(edgeKey(a,b))}
    for(const s of r.stops||[]){if(!valid(s.p))continue;const k=key(s.p),v=stops.get(k)||{key:k,p:s.p,names:new Map(),lines:new Set(),positions:[],terminal:false,terminalLines:new Set()};const name=String(s.name||'').trim();if(name)v.names.set(name,(v.names.get(name)||0)+1);v.lines.add(i);if(s.terminal){v.terminal=true;v.terminalLines.add(i)}stops.set(k,v)}
   }
   lineData.push({l,i,directed,edges,runs,longest});
  }
  for(const s of stops.values()){s.name=[...s.names].sort((a,b)=>b[1]-a[1]||natural(a[0],b[0]))[0]?.[0]||'Przystanek '+s.p.map(v=>v.toFixed(5)).join(', ')}
  return {stops,lineData};
 }
 function buildRoutes(lineData,stops,project,routeGrid,compact=false){
  const shared=new Map();
  for(const d of lineData)for(const e of d.edges){if(!shared.has(e))shared.set(e,[]);shared.get(e).push(d.i)}
  const laneGap=compact?2.3:6.4,stroke=compact?2:4.5;
  for(const d of lineData){
   let longest=null;const drawn=new Set(),positions=new Map();
   const addPos=(p,a)=>{const k=key(p);if(!stops.get(k)?.lines.has(d.i))return;const arr=positions.get(k)||[];arr.push(a);positions.set(k,arr)};
   for(const r of d.l.paths){let run=[],both=null;const all=[];
    const flush=()=>{if(run.length>1){d.runs.push({p:run,both});for(let i=1;i<run.length;i++)routeGrid.add(grow(pathBox([run[i-1],run[i]]),stroke/2+2))}run=[]};
    for(let j=1;j<r.path.length;j++){const a=r.path[j-1],b=r.path[j],ak=vertex(a),bk=vertex(b),A=project(a),B=project(b),dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy);if(len<.001||ak===bk)continue;
     const k=ak+'|'+bk,rev=bk+'|'+ak,bi=d.directed.has(rev),ids=shared.get(edgeKey(ak,bk)),off=(ids.indexOf(d.i)-(ids.length-1)/2)*laneGap*(ak<bk?1:-1),nx=-dy/len*off,ny=dx/len*off,p=[A[0]+nx,A[1]+ny],q=[B[0]+nx,B[1]+ny];
     addPos(a,p);addPos(b,q);
     if(!all.length)all.push(p);else all[all.length-1]=[(all.at(-1)[0]+p[0])/2,(all.at(-1)[1]+p[1])/2];all.push(q);
     if(drawn.has(k)||(bi&&drawn.has(rev))){flush();both=null;continue}drawn.add(k);
     if(both!==bi){flush();both=bi}
     if(run.length){run[run.length-1]=[(run.at(-1)[0]+p[0])/2,(run.at(-1)[1]+p[1])/2]}else run.push(p);run.push(q);
    }flush();if(all.length>1){const samples=samplePath(all);if(!longest||samples.length>longest.length)longest=samples}
   }
   d.longest=longest;
   for(const [k,ps] of positions){const a=ps.reduce((s,p)=>[s[0]+p[0],s[1]+p[1]],[0,0]).map(n=>n/ps.length);stops.get(k).positions.push(a)}
  }
  const casings=[],colors=[],arrows=[];
  for(const d of lineData){const color=safeColor(d.l.color);for(const r of d.runs){const w=r.both?stroke:compact?1.5:3.2;casings.push(polyline(r.p,'fill="none" stroke="#fff" stroke-width="'+(w+2)+'"'));colors.push(polyline(r.p,'fill="none" stroke="'+color+'" stroke-width="'+w+'"'));
   if(!r.both&&!compact){const samples=samplePath(r.p),n=samples.length<14?0:Math.min(35,Math.max(1,Math.floor(samples.length/140)));for(let i=0;i<n;i++){const {p,angle}=samples.at(samples.length*(i+.5)/n);arrows.push('<path d="M-5 -3 L3 0 L-5 3" fill="none" stroke="'+color+'" stroke-width="2.1" transform="translate('+format(p)+') rotate('+num(angle)+')"/>')}}
  }}
  return layer('line-casings','Obrysy linii',casings.join(''),'stroke-linecap="round" stroke-linejoin="round"')+layer('routes','Linie autobusowe',colors.join(''),'stroke-linecap="round" stroke-linejoin="round"')+layer('direction-arrows','Kierunki jazdy',arrows.join(''));
 }
 function buildSymbols(stops,project,occupied,pxKm){
  const marks=[],groups=[],byName=new Map();
  for(const [i,s] of [...stops.values()].entries()){
   s.anchor=project(s.p);if(!s.positions.length)s.positions=[s.anchor];const points=s.positions;
   let a=points[0],b=a,d=0;for(const p of points)for(const q of points){const z=distance(p,q);if(z>d){a=p;b=q;d=z}}
   const radius=s.lines.size>1?6.6:4.7;let body;
   if(d>2)body='<path d="M'+format(a)+' L'+format(b)+'" stroke="#34434a" stroke-width="'+(radius*1.8)+'" stroke-linecap="round"/><path d="M'+format(a)+' L'+format(b)+'" stroke="#fff" stroke-width="'+(radius*1.25)+'" stroke-linecap="round"/>';
   else body='<circle cx="'+num(a[0])+'" cy="'+num(a[1])+'" r="'+radius+'" fill="white" stroke="#34434a" stroke-width="1.8"/>';
   s.anchor=[(a[0]+b[0])/2,(a[1]+b[1])/2];s.box=grow(pathBox([a,b]),radius+3);s.id='stop-'+(i+1);occupied.add(s.box);
   marks.push('<g id="'+s.id+'"><title>'+esc(s.name)+'</title>'+body+'</g>');
   const existing=byName.get(s.name)||[];let g=existing.find(g=>distance(g.origin,s.anchor)<=.07*pxKm);
   if(!g){g={name:s.name,origin:s.anchor,stops:[],lines:new Set(),terminal:false};existing.push(g);byName.set(s.name,existing);groups.push(g)}
   g.stops.push(s);for(const l of s.lines)g.lines.add(l);g.terminal||=s.terminal;
  }
  for(const g of groups){g.anchor=g.stops.reduce((a,s)=>[a[0]+s.anchor[0],a[1]+s.anchor[1]],[0,0]).map(n=>n/g.stops.length);g.box=pathBox(g.stops.flatMap(s=>[[s.box[0],s.box[1]],[s.box[2],s.box[3]]]));}
  return {svg:layer('bus-stops','Przystanki',marks.join('')),groups};
 }
 function candidate(anchor,w,h,dx,dy,dist){
  let x=anchor[0]+dx*dist,y=anchor[1]+dy*dist;
  if(dx<0)x-=w;else if(dx===0)x-=w/2;
  if(dy<0)y-=h;else if(dy===0)y-=h/2;
  return [x,y,x+w,y+h];
 }
 function nearest(box,p){return [Math.max(box[0],Math.min(box[2],p[0])),Math.max(box[1],Math.min(box[3],p[1]))]}
 function terminalBadgeLayout(lines,measure){
  const rows=[];let row=[],width=0;
  for(const l of lines){const name=String(l.name),w=Math.max(24,textWidth(name,15,true,measure)+12);
   if(row.length&&width+w+3>194){rows.push(row);row=[];width=0}
   row.push({name,w,color:safeColor(l.color)});width+=w+(row.length>1?3:0);
  }
  if(row.length)rows.push(row);
  return {rows,w:Math.max(...rows.map(r=>r.reduce((n,b)=>n+b.w+3,0)-3))+8,h:rows.length*25+5};
 }
 function terminalBadge(box,layout){
  let body='<rect x="'+num(box[0])+'" y="'+num(box[1])+'" width="'+num(layout.w)+'" height="'+num(layout.h)+'" rx="4" fill="white" stroke="#64748b" stroke-width="1.25"/>';
  for(const [i,row] of layout.rows.entries()){let x=box[0]+4;const y=box[1]+4+i*25;
   for(const b of row){body+='<rect x="'+num(x)+'" y="'+num(y)+'" width="'+num(b.w)+'" height="22" rx="3" fill="'+b.color+'"/>'+text(x+b.w/2,y+16,b.name,15,'fill="white" text-anchor="middle" font-weight="700"');x+=b.w+3}
  }return body;
 }
 function placeTerminals(groups,lineData,occupied,routeGrid,mapBox,measure){
  const out=[],leaders=[],placements=[],unplaced=[];
  const ends=groups.filter(g=>g.terminal).map(g=>{
   const stops=g.stops.filter(s=>s.terminalLines.size),ids=[...new Set(stops.flatMap(s=>[...s.terminalLines]))].sort((a,b)=>a-b),lines=ids.map(i=>lineData[i].l);
   const anchor=stops.reduce((a,s)=>[a[0]+s.anchor[0],a[1]+s.anchor[1]],[0,0]).map(n=>n/stops.length);
   return {g,stops,lines,anchor,layout:terminalBadgeLayout(lines,measure)};
  }).sort((a,b)=>b.lines.length-a.lines.length||a.anchor[1]-b.anchor[1]||a.anchor[0]-b.anchor[0]);
  const dirs=[[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]];
  for(const e of ends){const {anchor,layout}=e;let best=null,penalty=Infinity;
   // Reserve the terminal cards before the ordinary stop and line labels.
   // Their nearest available position is preferred; a connector keeps their
   // meaning clear even at crowded junctions.
   for(let d=11;d<=1000;d+=d<50?8:d<160?16:30){
    for(const [dx,dy] of dirs){const b=candidate(anchor,layout.w,layout.h,dx,dy,d),padding=grow(b,4);
     if(!inside(padding,mapBox)||occupied.hits(padding))continue;
     const score=distance(anchor,nearest(b,anchor))+(routeGrid.hits(grow(b,2))?85:0)+(dy>0?5:0);
     if(score<penalty){best=b;penalty=score}
    }
    if(best&&d>penalty+16)break;
   }
   if(!best){unplaced.push(e);continue}
   occupied.add(grow(best,4));
   const names=e.lines.map(l=>String(l.name));
   for(const stop of e.stops){const p=stop.anchor,q=nearest(best,p);leaders.push('<path d="M'+format(p)+' L'+format(q)+'" fill="none" stroke="#64748b" stroke-width="1.2"/>')}
   out.push('<g data-terminal-lines="'+esc(names.join(','))+'" data-stop="'+esc(e.stops[0].id)+'"><title>'+esc('Koniec linii '+names.join(', ')+' · '+e.g.name)+'</title>'+terminalBadge(best,layout)+'</g>');
   placements.push({kind:'terminal',name:names.join(', '),stop:e.g.name,box:best});
  }
  return {svg:layer('terminal-badges','Krańcówki linii',out.join('')),leaders:layer('terminal-leaders','Odnośniki do krańcówek',leaders.join('')),placements,unplaced,count:ends.length};
 }
 function labelLayout(groups,occupied,routeGrid,mapBox,measure){
  const labels=[],leaders=[],unplaced=[],placements=[];
  const dirs=[[1,-1],[1,1],[-1,-1],[-1,1],[1,0],[-1,0],[0,-1],[0,1]];
  function find(anchor,w,h,max=380,min=10){
   let best=null,penalty=Infinity;
   for(let dist=min;dist<=max;dist+=dist<30?8:dist<100?14:24){
    for(const [dx,dy] of dirs){const b=candidate(anchor,w,h,dx,dy,dist),padding=grow(b,4);
     if(!inside(padding,mapBox)||occupied.hits(padding))continue;
     const score=distance(anchor,nearest(b,anchor))+(routeGrid.hits(grow(b,2))?135:0)+(dx===0?8:0);
     if(score<penalty){best=b;penalty=score}
    }
    if(best&&dist>penalty+16)break;
   }return best;
  }
  // Transfer points and termini first. A group with the same name comprises
  // at most nearby (70 m) physical stop positions.
  const order=[...groups].sort((a,b)=>b.lines.size-a.lines.size||Number(b.terminal)-Number(a.terminal)||b.name.length-a.name.length||a.anchor[1]-b.anchor[1]);
  function putName(g,max,min){
   const bold=g.lines.size>1||g.terminal,size=16,rows=wrap(g.name,210,size,bold,measure),w=Math.max(...rows.map(s=>textWidth(s,size,bold,measure)))+8,h=rows.length*size*1.22+5;
   const box=find(g.anchor,w,h,max,min);
   if(!box)return false;occupied.add(grow(box,4));
   const attrs='fill="#253139" font-weight="'+(bold?'600':'400')+'" stroke="#fbfaf6" stroke-width="3.6" paint-order="stroke" stroke-linejoin="round"';
   labels.push('<g data-stop="'+esc(g.stops[0].id)+'">'+linesText(box[0]+4,box[1]+size+1,rows,size,attrs)+'</g>');
   for(const s of g.stops){const p=s.anchor,q=nearest(box,p);if(distance(p,q)>10)leaders.push('<path d="M'+format(p)+' L'+format(q)+'" fill="none" stroke="#777e7e" stroke-width=".95" opacity=".8"/>')}
   placements.push({name:g.name,box,kind:'stop'});return true;
  }
  const retry=[];
  for(const g of order)if(!putName(g,460,Math.max(11,Math.min(36,Math.max(g.box[2]-g.box[0],g.box[3]-g.box[1])/2+7))))retry.push(g);
  // Only after every nearby label has been placed, try a wider search for
  // remaining long names before falling back to the side index.
  for(const g of retry)if(!putName(g,850,460))unplaced.push(g);
  // No forced overlapping labels: rare dense cases are indexed in a dedicated
  // list. A small non-overlapping callout code is added when possible.
  for(const [i,g] of unplaced.entries()){g.code='P'+(i+1);const size=14,w=textWidth(g.code,size,true,measure)+10,h=22,box=find(g.anchor,w,h,760,12);if(box){occupied.add(grow(box,4));const q=nearest(box,g.anchor);leaders.push('<path d="M'+format(g.anchor)+' L'+format(q)+'" fill="none" stroke="#879093" stroke-width="1.2"/>');labels.push('<rect x="'+num(box[0])+'" y="'+num(box[1])+'" width="'+num(w)+'" height="'+num(h)+'" rx="3" fill="#fff" stroke="#66747a"/>'+text(box[0]+5,box[1]+16,g.code,size,'font-weight="700"'));placements.push({name:g.code,box,kind:'callout'});g.called=true}}
  return {leaders:layer('stop-label-leaders','Odnośniki do przystanków',leaders.join('')),svg:layer('stop-labels','Nazwy przystanków',labels.join('')),unplaced,placements};
 }
 function placeBadges(lineData,occupied,mapBox,measure,once=false){
  const out=[],leaders=[],placements=[],offsets=[[0,0],[0,-22],[0,22],[22,0],[-22,0],[25,-22],[-25,22],[0,-43],[0,43],[45,0],[-45,0]];
  const put=(d,target)=>{const {p}=d.longest.at(target),label=String(d.l.name),w=Math.max(25,textWidth(label,15,true,measure)+14),h=23,color=safeColor(d.l.color);
   for(const [dx,dy] of offsets){const x=p[0]+dx,y=p[1]+dy,b=[x-w/2,y-h/2,x+w/2,y+h/2];if(!inside(grow(b,3),mapBox)||occupied.hits(grow(b,3)))continue;occupied.add(grow(b,3));if(dx||dy)leaders.push('<path d="M'+format(p)+' L'+format(nearest(b,p))+'" stroke="'+color+'" stroke-width="1.2" fill="none"/>');out.push('<rect x="'+num(b[0])+'" y="'+num(b[1])+'" width="'+num(w)+'" height="'+h+'" rx="4" fill="#fff" stroke="'+color+'" stroke-width="2"/>'+text(x,y+5,label,15,'text-anchor="middle" fill="'+color+'" font-weight="700"'));placements.push({kind:'line',name:label,box:b});return true}return false};
  for(const d of lineData){if(!d.longest)continue;for(const f of [.5,.25,.75,.1,.9,.36,.64,.04,.96])if(put(d,d.longest.length*f))break}
  if(!once)for(const d of lineData){if(!d.longest)continue;const n=Math.min(50,Math.max(1,Math.floor(d.longest.length/370)));for(let i=0;i<n;i++)put(d,d.longest.length*(i+.5)/n)}
  return {svg:layer('line-badges','Numery linii',leaders.join('')+out.join('')),placements};
 }
 function placeTowns(places,occupied,mapBox,measure){
  const out=[],placements=[];for(const f of [...places].sort((a,b)=>a.rank-b.rank||natural(a.name,b.name))){
   const size=f.rank===0?31:f.rank===1?25:f.rank===2?18:15,w=textWidth(f.name,size,true,measure)+8,h=size*1.35;
   let placed=false;
   for(const dist of (f.rank<2?[0,20,45,75,120,180]:[0,16,32,55])){for(const [dx,dy] of (dist?[[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1]]:[[0,0]])){const b=candidate(f.p,w,h,dx,dy,dist);if(!inside(grow(b,4),mapBox)||occupied.hits(grow(b,5)))continue;occupied.add(grow(b,5));out.push(text(b[0]+4,b[1]+size,f.name,size,'fill="#6b756e" font-weight="700" stroke="#fbfaf6" stroke-width="4" paint-order="stroke"'));placements.push({kind:'place',name:f.name,box:b});placed=true;break}if(placed)break}
  }return {svg:layer('place-names','Miejscowości i dzielnice',out.join('')),placements};
 }
 function build(input){
  const routes=(input.lines||[]).filter(l=>l.paths?.length).map(l=>({...l,paths:l.paths.filter(r=>Array.isArray(r.path)&&r.path.length>1&&r.path.every(valid))})).filter(l=>l.paths.length).sort((a,b)=>natural(a.name,b.name));
  if(!routes.length)throw Error('Brak geometrii sieci do eksportu');
  const {stops,lineData}=collectStops(routes),measure=input.measureText;
  let minLat=90,maxLat=-90,minLon=180,maxLon=-180;
  for(const l of routes)for(const r of l.paths)for(const [lat,lon] of r.path){minLat=Math.min(minLat,lat);maxLat=Math.max(maxLat,lat);minLon=Math.min(minLon,lon);maxLon=Math.max(maxLon,lon)}
  const lonKm=111.195*Math.cos((minLat+maxLat)/2*Math.PI/180),latKm=111.195,spanX=Math.max(.35,(maxLon-minLon)*lonKm),spanY=Math.max(.35,(maxLat-minLat)*latKm),long=Math.max(spanX,spanY);
  // Scale automatically for regional networks, keeping enough room for names.
  const longest=Math.max(4400,Math.min(14500,Math.max(long*200,Math.sqrt(Math.max(1,stops.size))*430))),pxKm=longest/long;
  const frameScale=Math.max(1,Math.min(2.6,longest/5500)),header=Math.ceil(132*frameScale),margin=Math.ceil(54*frameScale),padding=260,mw=Math.max(1250,Math.ceil(spanX*pxKm+2*padding)),mh=Math.max(1050,Math.ceil(spanY*pxKm+2*padding)),mapBox=[margin,header,margin+mw,header+mh],dx=(mw-spanX*pxKm)/2,dy=(mh-spanY*pxKm)/2;
  const project=p=>[margin+dx+(p[1]-minLon)*lonKm*pxKm,header+dy+(maxLat-p[0])*latKm*pxKm];
  const occupied=grid(72),routeGrid=grid(80);
  const topo=background(input.features||[],input.topography||[],project,mapBox,pxKm);
  const lines=buildRoutes(lineData,stops,project,routeGrid);
  const symbols=buildSymbols(stops,project,occupied,pxKm),terminals=placeTerminals(symbols.groups,lineData,occupied,routeGrid,mapBox,measure),labels=labelLayout(symbols.groups,occupied,routeGrid,mapBox,measure);
  const badges=placeBadges(lineData,occupied,mapBox,measure),towns=placeTowns(topo.places,occupied,mapBox,measure);
  const sideScale=Math.max(1,Math.min(2.15,mw/5000)),sideX=mapBox[2]+Math.ceil(58*sideScale),sideW=710,width=Math.ceil(sideX+sideW*sideScale+margin);
  const totalKm=routes.reduce((a,l)=>a+(Number(l.km)||0),0),totalBuses=routes.reduce((a,l)=>a+(Number(l.buses)||0),0);
  let y=28,side=[];
  const sx=0;
  side.push(text(sx,y,'Wykaz linii',34,'font-weight="700"'));y+=38;
  side.push(text(sx,y,routes.length+' linii  ·  '+stops.size+' przystanków  ·  '+Math.round(totalKm).toLocaleString('pl-PL')+' km',19,'fill="#5d696f"'));y+=27;
  if(routes.some(l=>l.buses!=null)){side.push(text(sx,y,'Szacowany tabor: '+Math.round(totalBuses)+' pojazdów',19,'fill="#5d696f"'));y+=32}
  side.push('<path d="M'+sx+' '+y+'h'+sideW+'" stroke="#d4d7d4"/>');y+=28;
  side.push(text(sx,y,'Linia',15,'font-weight="700" fill="#677279"')+text(sx+490,y,'Takt',15,'font-weight="700" fill="#677279"')+text(sx+605,y,'Tabor',15,'font-weight="700" fill="#677279"'));y+=18;
  for(const [i,l] of routes.entries()){
   const rows=wrap(l.relation||'',380,17,false,measure),h=Math.max(42,rows.length*21+16),color=safeColor(l.color);
   if(i%2===0)side.push('<rect x="'+(sx-10)+'" y="'+y+'" width="'+(sideW+20)+'" height="'+h+'" fill="#f3f5f2"/>');
   side.push('<rect x="'+sx+'" y="'+(y+8)+'" width="70" height="27" rx="4" fill="'+color+'"/>'+text(sx+35,y+28,l.name,19,'fill="white" text-anchor="middle" font-weight="700"'));
   side.push(linesText(sx+84,y+24,rows,17,'fill="#34434a"',21));
   side.push(text(sx+490,y+25,l.frequency||(Number.isFinite(+l.interval)&&+l.interval>0?String(l.interval)+' min':'—'),18,'font-weight="600"'));
   side.push(text(sx+605,y+24,l.buses==null?'—':l.buses+' × '+(l.vehicle||''),16,'fill="#56646b"'));y+=h;
  }
  y+=35;side.push(text(sx,y,'Legenda',24,'font-weight="700"'));y+=37;
  const legends=[['#dce8d7','Lasy',topo.counts.forest],['#e8eedb','Zieleń',topo.counts.green],['#c9c4ba','Zabudowa',topo.counts.building+topo.counts.urban],['#bedbe5','Wody',topo.counts.water+topo.counts.waterway]];
  for(const [c,name,count] of legends){if(!count)continue;side.push('<rect x="'+sx+'" y="'+(y-14)+'" width="27" height="18" rx="2" fill="'+c+'"/>'+text(sx+40,y,name,17));y+=25}
  if(topo.counts.minor+topo.counts.secondary+topo.counts.major){side.push('<path d="M'+sx+' '+(y-5)+'h28" stroke="#bfb7aa" stroke-width="3"/>'+text(sx+40,y,'Drogi',17));y+=25}
  if(topo.counts.rail){side.push('<path d="M'+sx+' '+(y-5)+'h28" stroke="#a7a5a1" stroke-width="2" stroke-dasharray="6 4"/>'+text(sx+40,y,'Kolej',17));y+=28}
  side.push('<circle cx="'+(sx+13)+'" cy="'+(y-5)+'" r="5" fill="#fff" stroke="#34434a" stroke-width="1.8"/>'+text(sx+40,y,'Przystanek',17));y+=28;
  side.push('<path d="M'+(sx+5)+' '+(y-5)+'h18" stroke="#34434a" stroke-width="10" stroke-linecap="round"/><path d="M'+(sx+5)+' '+(y-5)+'h18" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'+text(sx+40,y,'Wspólny przystanek linii',17));y+=28;
  side.push('<path d="M'+(sx+4)+' '+(y-5)+'h23m-6 -4 6 4 -6 4" stroke="#34434a" fill="none" stroke-width="2"/>'+text(sx+40,y,'Jeden kierunek',17));y+=35;
  {const example=terminalBadgeLayout([{name:'20',color:'#2563eb'},{name:'147',color:'#dc2626'}],measure);
   side.push(terminalBadge([sx,y-19,sx+example.w,y-19+example.h],example)+text(sx+example.w+13,y,'Koniec linii',17));y+=38}
  if(terminals.unplaced.length){
   side.push(text(sx,y,'Krańcówki – odnośniki',24,'font-weight="700"'));y+=30;
   for(const e of terminals.unplaced){const rows=wrap(e.g.name,sideW-20,16,false,measure),box=[sx,y+rows.length*20+5,sx+e.layout.w,y+rows.length*20+5+e.layout.h];
    side.push('<a href="#'+e.stops[0].id+'">'+linesText(sx,y,rows,16,'fill="#253139"')+terminalBadge(box,e.layout)+'</a>');y=box[3]+30;
   }
  }
  if(!(input.topography||[]).length){const rows=wrap('Nie wczytano dodatkowego podkładu topograficznego.',sideW-20,15,false,measure);side.push(linesText(sx,y,rows,15,'fill="#6b756e"'));y+=rows.length*20+20}
  if(labels.unplaced.length){
   side.push(text(sx,y,'Przystanki – odnośniki',24,'font-weight="700"'));y+=28;
   side.push(text(sx,y,'Nazwy w miejscach o największym zagęszczeniu.',15,'fill="#65727a"'));y+=27;
   for(const g of labels.unplaced){const rows=wrap(g.name,sideW-70,16,false,measure),anchor='<a href="#'+g.stops[0].id+'">';
    side.push(anchor+text(sx,y,g.called?g.code:'•',16,'font-weight="700"')+linesText(sx+68,y,rows,16,'fill="#253139"')+'</a>');y+=rows.length*21+9;
   }
  }
  const height=Math.ceil(Math.max(mapBox[3]+120*frameScale,header+y*sideScale+60));
  const scaleKm=[.2,.5,1,2,5,10].filter(n=>n*pxKm<=350).at(-1)||.1;
  const scaleX=margin+6,scaleY=mapBox[3]+39*frameScale,scaleW=scaleKm*pxKm;
  const title=input.title||'Sieć komunikacji autobusowej';
  const subtitle=input.subtitle||'Region wałbrzysko-świdnicki';
  let svg='<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" font-family="'+esc(fontFamily)+'" font-stretch="condensed" fill="#24323a"><title>'+esc(title)+'</title><desc>Geograficzny schemat sieci autobusowej. Dane mapowe: OpenStreetMap contributors.</desc><defs><clipPath id="map-clip"><rect x="'+margin+'" y="'+header+'" width="'+mw+'" height="'+mh+'"/></clipPath></defs>';
  svg+='<rect width="'+width+'" height="'+height+'" fill="white"/>'+text(margin,58*frameScale,title,Math.round(43*frameScale),'font-weight="700"')+text(margin,91*frameScale,subtitle,Math.round(22*frameScale),'fill="#59666a"');
  svg+='<rect x="'+margin+'" y="'+header+'" width="'+mw+'" height="'+mh+'" fill="#faf9f4"/><g clip-path="url(#map-clip)">'+topo.svg+lines+terminals.leaders+labels.leaders+towns.svg+symbols.svg+labels.svg+badges.svg+terminals.svg+'</g><rect x="'+margin+'" y="'+header+'" width="'+mw+'" height="'+mh+'" fill="none" stroke="#cfd4ce" stroke-width="1.5"/>';
  svg+=layer('map-legend','Skala i opis','<path d="M'+scaleX+' '+scaleY+'h'+num(scaleW)+' M'+scaleX+' '+(scaleY-7)+'v14 M'+num(scaleX+scaleW)+' '+(scaleY-7)+'v14" fill="none" stroke="#34434a" stroke-width="2"/>'+text(scaleX,scaleY+24,'0',15)+text(scaleX+scaleW,scaleY+24,scaleKm+' km',15,'text-anchor="end"')+text(scaleX+scaleW+44,scaleY+5,'↑ N',20,'font-weight="700"')+text(margin,scaleY+59*frameScale,'© OpenStreetMap contributors  ·  Podkład uproszczony; nazwy przystanków częściowo orientacyjne',Math.round(16*frameScale),'fill="#68747a"'));
  svg+=layer('line-index','Wykaz linii i legenda',side.join(''),'transform="translate('+sideX+' '+header+') scale('+sideScale.toFixed(3)+')"')+'</svg>';
  return {svg,stats:{lines:routes.length,stops:stops.size,stopNames:symbols.groups.length,mapNames:symbols.groups.length-labels.unplaced.length,indexNames:labels.unplaced.length,terminalGroups:terminals.count,mapTerminals:terminals.placements.length,indexTerminals:terminals.unplaced.length,topography:topo.counts,width,height},placements:[...terminals.placements,...labels.placements,...badges.placements,...towns.placements]};
 }
 // A4 map panels use the same cartographic symbols and label collision
 // engine as the large editable network SVG, but at a print-readable scale.
 function bookMap({bounds,lines=[],features=[],topography=[],segments=null,tiles=[],measureText,overview=false,flowMax=null,social=false}){
  const [south,west,north,east]=bounds,W=social?960:920,H=social?960:1120,lonKm=111.195*Math.cos((south+north)/2*Math.PI/180),latKm=111.195;
  const spanX=Math.max(.02,(east-west)*lonKm),spanY=Math.max(.02,(north-south)*latKm),pxKm=Math.min((W-20)/spanX,(H-36)/spanY);
  const x=(W-spanX*pxKm)/2,y=(H-36-spanY*pxKm)/2,box=[x,y,x+spanX*pxKm,y+spanY*pxKm];
  const project=p=>[x+(p[1]-west)*lonKm*pxKm,y+(north-p[0])*latKm*pxKm];
  const topo=background(features,topography,project,box,pxKm),occupied=grid(72),routeGrid=grid(80);
  const {stops,lineData}=collectStops(lines),routes=segments?'':buildRoutes(lineData,stops,project,routeGrid,social);
  let body=topo.svg,missing=[],terminalMissing=[];
  // Width uses a fixed regional maximum, not a local rescale.
  if(segments){
   const mx=Math.max(1,Number(flowMax)||segments.reduce((n,r)=>Math.max(n,Number(r.n)||0),0)),width=n=>.7+Math.min(11,10*Math.sqrt(n/mx));
   body+=layer('road-flow',social?'Przypisane potoki pasażerskie':'Potencjalne podróże KZ',segments.filter(r=>r.n>0).sort((a,b)=>a.n-b.n).map(r=>polyline([project(r.a),project(r.b)],'fill="none" stroke="#ad354b" stroke-opacity=".68" stroke-width="'+num(width(r.n))+'"')).join(''),'stroke-linecap="round"');
  }else if(social){
   body+=routes+placeTowns(topo.places,occupied,box,measureText).svg;
   body+=placeBadges(lineData,occupied,box,measureText,true).svg;
  }else if(overview){
   // The atlas locator deliberately omits individual stops.
   body+=routes;
  }else{
   const symbols=buildSymbols(stops,project,occupied,pxKm),ends=placeTerminals(symbols.groups,lineData,occupied,routeGrid,box,measureText),labels=labelLayout(symbols.groups,occupied,routeGrid,box,measureText),badges=placeBadges(lineData,occupied,box,measureText);
   body+=routes+ends.leaders+labels.leaders+symbols.svg+labels.svg+badges.svg+ends.svg;
   missing=labels.unplaced.map(g=>({code:g.called?g.code:'',name:g.name}));
   terminalMissing=ends.unplaced.map(e=>({name:e.g.name,lines:e.lines.map(l=>l.name).join(', ')}));
  }
  if(!social||segments)body+=placeTowns(topo.places,occupied,box,measureText).svg;
  if(tiles.length)for(const t of tiles){const a=project([t.bounds[2],t.bounds[1]]),b=project([t.bounds[0],t.bounds[3]]);body+='<rect x="'+num(a[0])+'" y="'+num(a[1])+'" width="'+num(b[0]-a[0])+'" height="'+num(b[1]-a[1])+'" fill="none" stroke="#334155" stroke-width="1.8" stroke-dasharray="6 4"/>'+text(a[0]+7,a[1]+24,t.id,19,'font-weight="700" fill="#172554" stroke="#fff" stroke-width="4" paint-order="stroke"')}
  const scaleKm=[.1,.2,.5,1,2,5,10,20].filter(n=>n*pxKm<=230).at(-1)||.1;
  const legend='<path d="M12 '+(H-20)+'h'+num(scaleKm*pxKm)+'" stroke="#34434a" stroke-width="3"/>'+text(12,H-5,'0',12)+text(12+scaleKm*pxKm,H-5,scaleKm+' km',12,'text-anchor="end"')+text(W-10,H-10,'↑ N',18,'text-anchor="end" font-weight="700"');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="'+esc(fontFamily)+'" fill="#24323a"><defs><clipPath id="book-clip"><rect x="'+num(box[0])+'" y="'+num(box[1])+'" width="'+num(box[2]-box[0])+'" height="'+num(box[3]-box[1])+'"/></clipPath></defs><rect width="'+W+'" height="'+H+'" fill="#fff"/><rect x="'+num(box[0])+'" y="'+num(box[1])+'" width="'+num(box[2]-box[0])+'" height="'+num(box[3]-box[1])+'" fill="#faf9f4"/><g clip-path="url(#book-clip)">'+body+'</g><rect x="'+num(box[0])+'" y="'+num(box[1])+'" width="'+num(box[2]-box[0])+'" height="'+num(box[3]-box[1])+'" fill="none" stroke="#cfd4ce"/>'+legend+'</svg>';
  return {svg,missing,terminalMissing};
 }
 return {build,bookMap,classify,fontFamily};
});
