// Merge existing directed road geometries without discarding either line's stops.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.lineMergeModel=api})(typeof globalThis==='object'?globalThis:this,()=>{
 'use strict';
 const key=p=>p.map(x=>x.toFixed(5)).join(','),vertex=p=>p.join(',');
 const same=(a,b)=>vertex(a)===vertex(b);
 function indicesFor(path,points){
  if(path.length<2||!points?.length)throw Error('Niepełny przebieg kierunku');
  const indices=[];let from=0;
  for(let n=0;n<points.length;n++){
   const k=key(points[n]);
   // A closed circuit must retain its last occurrence of the terminal.
   const i=n===points.length-1&&key(path.at(-1))===k?path.length-1:path.findIndex((p,j)=>j>=from&&key(p)===k);
   if(i<from||i<0)throw Error('Przystanek nie leży na zapisanym przebiegu');
   indices.push(i);from=i;
  }
  if(indices[0]!==0||indices.at(-1)!==path.length-1)throw Error('Brak przystanku krańcowego w kierunku');
  return indices;
 }
 function prepare(v,source,names){
  const path=v.path,points=v.stopPositions||v.stops,indices=indicesFor(path,points);
  const stops=indices.map((i,n)=>{
   const p=path[i],original=v.stops?.[n];
   return {i,name:source.directionStopNames?.[key(p)]||names.get(key(p))||(original&&names.get(key(original)))||null};
  });
  return {path,stops};
 }
 // Longest exact directed suffix/prefix, in linear time (KMP).
 function overlap(a,b){
  const p=b.map(vertex),failure=new Array(p.length).fill(0);
  for(let i=1,j=0;i<p.length;i++){while(j&&p[i]!==p[j])j=failure[j-1];if(p[i]===p[j])j++;failure[i]=j}
  let j=0;
  for(const point of a){const k=vertex(point);while(j&&(j===p.length||k!==p[j]))j=failure[j-1];if(k===p[j])j++}
  return j;
 }
 function combined(a,b,route,distance){
  const shared=overlap(a.path,b.path);let path,offset,connectorKm=0;
  if(shared){path=[...a.path,...b.path.slice(shared)];offset=a.path.length-shared}
  else{
   const r=route(a.path.at(-1),b.path[0]);
   // Do not silently snap a terminal to a different road or draw a straight gap.
   if(!r?.path?.length||!same(r.path[0],a.path.at(-1))||!same(r.path.at(-1),b.path[0]))return null;
   path=[...a.path,...r.path.slice(1),...b.path.slice(1)];
   offset=a.path.length+r.path.length-2;
   connectorKm=r.path.slice(1).reduce((n,p,i)=>n+distance(r.path[i],p),0);
  }
  const byIndex=new Map();
  for(const s of [...a.stops,...b.stops.map(s=>({...s,i:s.i+offset}))]){
   if(!byIndex.has(s.i)||!byIndex.get(s.i))byIndex.set(s.i,s.name);
  }
  return {path,stops:[...byIndex].sort((a,b)=>a[0]-b[0]).map(([i,name])=>({i,name})),connectorKm};
 }
 function reverseRoute(v,route){
  if(same(v.path[0],v.path.at(-1)))return v; // Retain a legal circular direction.
  const path=[],stops=[],reversed=[...v.stops].reverse();
  for(let i=1;i<reversed.length;i++){
   const a=v.path[reversed[i-1].i],b=v.path[reversed[i].i],r=route(a,b);
   if(!r?.path?.length||!same(r.path[0],a)||!same(r.path.at(-1),b))return null;
   if(!path.length){path.push(...r.path);stops.push({i:0,name:reversed[0].name})}
   else path.push(...r.path.slice(1));
   stops.push({i:path.length-1,name:reversed[i].name});
  }
  return path.length>=2?{path,stops}:null;
 }
 function modelDirection(v,distance){
  const cumulative=[0];for(let i=1;i<v.path.length;i++)cumulative.push(cumulative[i-1]+distance(v.path[i-1],v.path[i]));
  const positions=v.stops.map(s=>v.path[s.i]);
  return {path:v.path,km:cumulative.at(-1),stops:positions,stopPositions:positions,stopKm:v.stops.map(s=>cumulative[s.i])};
 }
 function merge(a,b,{route,distance}){
  const name=String(a.line.name)+'-'+String(b.line.name);
  if(a.line===b.line)throw Error('Wybierz inną linię');
  const names=new Map();
  for(const {line} of [b,a]){
   for(const [i,n] of Object.entries(line.stopNames||{}))if(n&&line.path[i])names.set(key(line.path[i]),n);
   for(const [k,n] of Object.entries(line.directionStopNames||{}))if(n)names.set(k,n);
  }
  const av=a.variants.map(v=>prepare(v,a.line,names)),bv=b.variants.map(v=>prepare(v,b.line,names));
  if(![1,2].includes(av.length)||![1,2].includes(bv.length))throw Error('Niepełny zapis kierunków');
  const twoWay=av.length===2||bv.length===2,mixed=av.length!==bv.length;
  const newReverse=mixed?(av.length===1?a.line:b.line):null;
  if(twoWay){for(const v of [av,bv])if(v.length===1){const back=reverseRoute(v[0],route);if(!back)throw Error('Nie można wyznaczyć legalnego kierunku powrotnego z zachowaniem wszystkich przystanków');v.push(back)}}
  // The result's forward direction serves A then B; the return serves B then A.
  // Choose the shortest complete pair, not independently optimal directions.
  let best=null;
  for(let i=0;i<av.length;i++)for(let j=0;j<bv.length;j++){
   const forward=combined(av[i],bv[j],route,distance);if(!forward)continue;
   const reverse=twoWay?combined(bv[1-j],av[1-i],route,distance):null;
   if(twoWay&&!reverse)continue;
   const directions=reverse?[forward,reverse]:[forward],variants=directions.map(v=>modelDirection(v,distance));
   const score=variants.reduce((n,v)=>n+v.km,0);
   if(!best||score<best.score-1e-8)best={score,directions,variants,connectorKm:directions.reduce((n,v)=>n+v.connectorKm,0)};
  }
  if(!best)throw Error('Brak legalnego połączenia obu tras we wszystkich wymaganych kierunkach');
  const forward=best.variants[0],f=best.directions[0];
  const directionStopNames={},stopNames={};
  for(const [d,v] of best.directions.entries())for(const {i,name:n} of v.stops)if(n){directionStopNames[key(v.path[i])]=n;if(d===0)stopNames[i]=n}
  const intervals=[a.line.interval,b.line.interval].map(Number).filter(x=>Number.isFinite(x)&&x>0);
  const circular=!twoWay&&same(forward.path[0],forward.path.at(-1));
  const line={name,color:a.line.color,tier:a.line.tier||'secondary',interval:intervals.length?Math.min(...intervals):30,vehicleMode:'auto',path:forward.path,km:forward.km,stops:f.stops.map(s=>s.i),stopNames,directionStopNames,waypoints:forward.stopPositions,manualDirections:true,directionVariants:best.variants,directionSource:JSON.stringify(forward.path),circular,oneWay:!twoWay&&!circular,demand:null};
  return {line,connectorKm:best.connectorKm,stopCounts:best.variants.map(v=>v.stopPositions.length),newReverse:newReverse?.name||null};
 }
 return {merge,overlap,indicesFor};
});
