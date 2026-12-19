/* Decision support for the network report. Read-only, with exact hourly
   directional loads instead of the rounded daily summary. */
const reportDecisionModel=(()=>{
 const EPS=1e-5,INTERVALS=[640,320,160,120,90,60,45,40,30,20,15,12,10,7.5,6,5,4,3,2,1];
 const pointKey=p=>p.map(x=>Number(x).toFixed(5)).join(',');
 const km=(a,b)=>Math.hypot((a[0]-b[0])*111.195,(a[1]-b[1])*111.195*Math.cos((a[0]+b[0])*Math.PI/360));
 const ratio=(n,c)=>c>0?n/c:null;
 function option(line,type,interval,fleet,occ){
  const t=fleet[type];if(!t||!(interval>0)||!(line.cycleKm>0))return null;
  const buses=Math.ceil((line.cycleKm/25*60+10)/Math.max(1,interval));
  return {type,interval,buses,capacity:60/interval*t.capacity*occ/100,cost:buses*(1+.25*t.cost)+line.cycleKm*60/interval*t.cost/25};
 }
 function bestOption(line,peak,fleet,occ){
  const options=[];
  for(const type of Object.keys(fleet)){
   const fixed=line.vehicleMode&&line.vehicleMode!=='auto';
   if(fixed&&type!==line.vehicleMode)continue;
   for(const interval of new Set([...INTERVALS,line.interval])){
    if(!fixed&&(type==='articulated'&&interval>30||type==='solo'&&interval>60))continue;
    const o=option(line,type,interval,fleet,occ);if(o&&o.capacity+EPS>=peak)options.push(o);
   }
  }
  return options.sort((a,b)=>a.cost-b.cost||a.buses-b.buses||a.interval-b.interval)[0]||null;
 }
 function profile(d){
  const count=d.path.length-1,valid=d.hasGeometry!==false&&Array.isArray(d.loads)&&d.loads.length===24&&d.loads.every(a=>a&&a.length>=d.path.length);
  const values=valid?new Float64Array(count*24):null,maxima=valid?new Float64Array(count):null;
  if(valid)for(let h=0;h<24;h++){let n=0;for(let i=0;i<count;i++){n+=Number(d.loads[h][i])||0;const j=d.reverseLegacy?count-1-i:i,v=Math.max(0,n);values[j*24+h]=v;maxima[j]=Math.max(maxima[j],v)}}
  return {d,values,maxima,count};
 }
 function addTail(out,line,p,cap,stopLines,fromStart){
  if(!p.maxima||p.d.stops.length<3||!(cap>0))return;
  const {stops,path}=p.d,segments=[];
  for(let j=0;j<stops.length-1;j++){
   const a=stops[j],b=stops[j+1];let peak=0,length=0;for(let i=a.i;i<b.i;i++){peak=Math.max(peak,p.maxima[i]);length+=km(path[i],path[i+1])}segments.push({a,b,peak,length});
  }
  const seq=fromStart?segments:[...segments].reverse(),run=[];let length=0,peak=0;
  for(const x of seq){if(x.peak>cap*.25+EPS)break;run.push(x);length+=x.length;peak=Math.max(peak,x.peak)}
  if(!run.length||run.length===segments.length||length<1)return;
  if(!fromStart)run.reverse();
  const a=run[0].a,b=run.at(-1).b,removed=fromStart?run.map(x=>x.a):run.map(x=>x.b);
  // Only exact common physical stops are counted as alternatives; no claim
  // is made that alternative lines provide the same OD relations.
  const unshared=removed.filter(s=>![...(stopLines.get(pointKey(s.p))||[])].some(n=>n!==line.name)).length;
  const alt=[...new Set(removed.flatMap(s=>[...(stopLines.get(pointKey(s.p))||[])].filter(n=>n!==line.name)))];
  const known=removed.every(s=>Array.isArray(s.counts));
  const affected=known?removed.reduce((n,s)=>n+(Number(s.counts[0])||0)+(Number(s.counts[1])||0),0):null;
  out.push({name:line.name,dir:p.d.dir,a,b,path:path.slice(a.i,b.i+1),km:length,peak,cap,unshared,affected,alt,action:unshared?'protect':'tail'});
 }
 // Flag absolute daily passenger crossings independently of fleet and frequency.
 // A section joins consecutive stop intervals in the same demand band.
 function addLowDemand(out,line,p){
  if(!p.values||!p.d.loads.every(row=>Array.from(row).every(Number.isFinite)))return;
  const {stops,path}=p.d;
  let run=null;
  const flush=()=>{if(run){out.push({...run,name:line.name,dir:p.d.dir,path:path.slice(run.a.i,run.b.i+1)});run=null}};
  for(let j=0;j<stops.length-1;j++){
   const a=stops[j],b=stops[j+1];let daily=0,peak=0,length=0;
   if(a.i<0||b.i>p.count||b.i<=a.i){flush();continue}
   for(let i=a.i;i<b.i;i++){
    let total=0;for(let h=0;h<24;h++)total+=p.values[i*24+h];
    daily=Math.max(daily,total);peak=Math.max(peak,p.maxima[i]);length+=km(path[i],path[i+1]);
   }
   const band=daily<=EPS?0:daily<=5+EPS?5:daily<=10+EPS?10:daily<=20+EPS?20:null;
   if(band===null){flush();continue}
   if(!run||run.band!==band){flush();run={a,b,band,km:length,daily,peak}}
   else{run.b=b;run.km+=length;run.daily=Math.max(run.daily,daily);run.peak=Math.max(run.peak,peak)}
  }
  flush();
 }
 function corridors(edges){
  const items=[];
  for(const e of edges.values()){
   if(e.members.size<2||e.incomplete||e.repeat)continue;
   let peak=0,hour=0,util=-1,cap=0;for(let h=0;h<24;h++){const c=e.capacityHours[h],n=e.loads[h];if(!c&&n<=EPS)continue;const u=c?n/c:Infinity;if(u>util){util=u;peak=n;hour=h;cap=c}}if(util<0)continue;
   const kind=peak>cap+EPS?'over':util>=.9?'tight':util<=.35?'spare':null;
   if(!kind)continue;
   const names=[...e.members].sort((a,b)=>String(a).localeCompare(String(b),'pl',{numeric:true}));
   items.push({...e,capacity:cap,peak,hour,util,kind,names,group:kind+'|'+JSON.stringify(names)});
  }
  const ins=new Map(),outs=new Map(),seen=new Set(),rows=[];
  for(const e of items){const a=e.group+'|'+e.ak,b=e.group+'|'+e.bk;if(!outs.has(a))outs.set(a,[]);outs.get(a).push(e);if(!ins.has(b))ins.set(b,[]);ins.get(b).push(e)}
  function walk(start){if(seen.has(start))return;let e=start,length=0,worst=start;const path=[start.a];while(e&&!seen.has(e)){seen.add(e);path.push(e.b);length+=e.km;if(e.util>worst.util)worst=e;const k=e.group+'|'+e.bk,after=outs.get(k)||[],before=ins.get(k)||[];e=after.length===1&&before.length===1?after[0]:null}
   if(length>=.2||start.kind==='over')rows.push({kind:start.kind,names:start.names,path,km:length,peak:worst.peak,hour:worst.hour,capacity:worst.capacity,util:worst.util,hot:[worst.a,worst.b]});
  }
  for(const e of items){const k=e.group+'|'+e.ak;if((ins.get(k)||[]).length!==1||(outs.get(k)||[]).length!==1)walk(e)}
  for(const e of items)walk(e);
  return rows.sort((a,b)=>({over:0,tight:1,spare:2}[a.kind]-{over:0,tight:1,spare:2}[b.kind])||(a.kind==='spare'?b.km-a.km:b.util-a.util));
 }
 function analyze(lines,{fleet,occupancy,removal=[]}){
  const stopLines=new Map(),edges=new Map(),decisions=[],tails=[],lowDemand=[],weak=new Map(removal.map(r=>[String(r.name),r]));
  for(const l of lines)for(const d of l.directions)for(const s of d.stops){const k=pointKey(s.p);if(!stopLines.has(k))stopLines.set(k,new Set());stopLines.get(k).add(l.name)}
  for(const l of lines){
   const dynamic=servicePeriodModel.valid(l.servicePlan),current=option(l,l.type,l.interval,fleet,occupancy),profiles=l.directions.map(profile),complete=profiles.length>0&&profiles.every(p=>p.values)&&!l.missingDirection;
   
   if(dynamic&&current){current.frequency=servicePeriodModel.label(l);current.buses=servicePeriodModel.fleet(l,l.cycleKm/25*60+10);current.cost=servicePeriodModel.cost(l,l.cycleKm,fleet[l.type]);}
   let peak=0,hot=null;const hourly=Array(48).fill(0),hots=Array(48).fill(null),hourCaps=Array.from({length:48},(_,k)=>servicePeriodModel.capacity(l,k%24,(fleet[l.type]?.capacity||0)*occupancy/100,Math.floor(k/24)));
   for(const p of profiles){const {d,count,values,maxima}=p,base=(d.dir||0)*24,capacities=hourCaps.slice(base,base+24);
    for(let i=0;i<count;i++){
     const a=d.path[i],b=d.path[i+1],ak=pointKey(a),bk=pointKey(b);if(ak===bk)continue;const key=ak+'>'+bk;
     let e=edges.get(key);if(!e){e={a,b,ak,bk,km:km(a,b),loads:new Float64Array(24),capacity:0,capacityHours:new Float64Array(24),members:new Set(),incomplete:false,repeat:false};edges.set(key,e)}
     if(e.members.has(l.name))e.repeat=true;else{e.members.add(l.name);e.capacity+=current?.capacity||0;for(let h=0;h<24;h++)e.capacityHours[h]+=capacities[h]}
     if(!complete||!current)e.incomplete=true;
     if(values){for(let h=0;h<24;h++){const n=values[i*24+h];e.loads[h]+=n;if(dynamic&&n>hourly[h+base]){hourly[h+base]=n;const sa=[...d.stops].reverse().find(s=>s.i<=i)||d.stops[0],sb=d.stops.find(s=>s.i>i)||d.stops.at(-1);hots[h+base]={a:sa,b:sb,path:d.path.slice(sa.i,sb.i+1),hour:h}}}if(maxima[i]>peak){peak=maxima[i];let hour=0;for(let h=1;h<24;h++)if(values[i*24+h]>values[i*24+hour])hour=h;const sa=[...d.stops].reverse().find(s=>s.i<=i)||d.stops[0],sb=d.stops.find(s=>s.i>i)||d.stops.at(-1);hot={a:sa,b:sb,path:d.path.slice(sa.i,sb.i+1),hour}}}
    }
    if(complete&&l.boarding!=null)addLowDemand(lowDemand,l,p);
    if(complete&&current){const c=dynamic?Math.min(...capacities.filter(x=>x>0)):current.capacity;if(Number.isFinite(c)){addTail(tails,l,p,c,stopLines,true);addTail(tails,l,p,c,stopLines,false)}}
   }
   if(dynamic&&current){let worst=-1;for(let h=0;h<48;h++){const c=hourCaps[h],n=hourly[h];if(!c&&n<=EPS)continue;const u=c?n/c:Infinity;if(u>worst){worst=u;peak=n;hot=hots[h];current.capacity=c}}if(worst<0){peak=0;current.capacity=0}}
   const w=weak.get(String(l.name)),usable=complete&&current&&l.boarding!=null&&(peak>EPS||l.boarding===0),uniqueStop=l.directions.some(d=>d.stops.some(s=>(stopLines.get(pointKey(s.p))?.size||0)<2));
   const best=usable&&!dynamic?bestOption(l,peak,fleet,occupancy):null,util=usable?ratio(peak,current.capacity):null;
   let action='keep',reason=dynamic?'Plan godzinowy mieści przypisane potoki kierunkowe.':'Brak tańszego wariantu przy zachowaniu modelowanego szczytu.';
   if(!usable){action='missing';reason='Brak pełnego lub spójnego wyniku kierunkowego – najpierw przelicz sieć.'}
   else if(peak>current.capacity+EPS){action='add';reason=dynamic?'Za mało pojemności w konkretnej godzinie – przelicz model max/min.':best?'Brak '+(peak-current.capacity).toFixed(1)+' os./h/kier. Zwiększenie pojemności dla obecnego potoku.':'Brak dopuszczalnego wariantu taboru/taktu dla tego szczytu.'}
   else if(w?.status==='Chronić dostępność'||w?.candidate&&uniqueStop){action='protect';reason='Słaba linia, ale posiada przystanki lub mieszkańców bez pobliskiej alternatywy.'}
   else if(w?.candidate){action='review';reason='Mały potok i pobliskie alternatywy. Zweryfikuj relacje OD przed usunięciem.'}
   else if(best&&best.cost<current.cost-1e-4){action='reduce';reason='Tańszy wariant mieści przypisany szczyt; sprawdź czas oczekiwania i przesiadki.'}
   else if(!dynamic&&l.interval>=120&&l.boarding>0){action='schedule';reason='Rzadkie kursy: dopasuj konkretne godziny do zapotrzebowania zamiast ograniczać dalej.'}
   else if(util>=.95){action='watch';reason='Szczyt blisko docelowego limitu; rozważ wzmocnienie tylko przy wzroście popytu.'}
   decisions.push({name:l.name,action,reason,boarding:l.boarding,peak:usable?peak:null,util,current,best,delta:best&&current?best.buses-current.buses:null,saving:best&&current?current.cost-best.cost:null,hot,weak:w||null});
  }
  const order={add:0,reduce:1,review:2,protect:3,schedule:4,watch:5,missing:6,keep:7};
  decisions.sort((a,b)=>order[a.action]-order[b.action]||(a.action==='reduce'?b.saving-a.saving:(b.util??-1)-(a.util??-1)));
  tails.sort((a,b)=>(a.action==='tail'?0:1)-(b.action==='tail'?0:1)||b.km-a.km);
  lowDemand.sort((a,b)=>a.band-b.band||b.km-a.km||String(a.name).localeCompare(String(b.name),'pl',{numeric:true}));
  return {decisions,corridors:corridors(edges),tails,lowDemand};
 }
 function hotspots(snapshot){
  if(!snapshot||snapshot.stale||!Array.isArray(snapshot.flows))return null;
  const cells=new Map(),pairs=new Map();
  const cell=p=>Math.floor(p[0]*222)+','+Math.floor(p[1]*140); // ~500 m
  function group(map,k,p,n,other=null){let g=map.get(k);if(!g){g={p:[0,0],other:other?[0,0]:null,n:0};map.set(k,g)}g.n+=n;for(let i=0;i<2;i++){g.p[i]+=p[i]*n;if(other)g.other[i]+=other[i]*n}}
  for(const f of snapshot.flows){if(!(f.n>0)||!Array.isArray(f.a)||!Array.isArray(f.b))continue;
   if(f.reason==='origin'||f.reason==='both')group(cells,cell(f.a),f.a,f.n);
   if(f.reason==='destination'||f.reason==='both')group(cells,cell(f.b),f.b,f.n);
   if(f.reason==='connection')group(pairs,cell(f.a)+'>'+cell(f.b),f.a,f.n,f.b);
  }
  function finish(map){return [...map.values()].map(g=>({p:g.p.map(x=>x/g.n),other:g.other?.map(x=>x/g.n)||null,n:g.n})).sort((a,b)=>b.n-a.n)}
  return {access:finish(cells),connections:finish(pairs),partial:snapshot.accessLoss?.partial??null,noAccess:snapshot.accessLoss?.noAccess??null};
 }
 return {analyze,hotspots};
})();
