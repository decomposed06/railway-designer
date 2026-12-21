/* Exact memoization and sparse indexes for the network generator. Caches are
   bounded and scoped to their immutable inputs; no candidate or OD is removed. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkPerformance=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function boundedMemo(maxEntries,maxWeight){
  const map=new Map();let weight=0,hits=0,misses=0;
  return {get(key,compute,size){
   if(map.has(key)){const item=map.get(key);map.delete(key);map.set(key,item);hits++;return item.value}
   misses++;const value=compute(),n=Math.max(1,size(value));
   if(n<=maxWeight&&maxEntries>0){while(map.size&&(map.size>=maxEntries||weight+n>maxWeight)){const k=map.keys().next().value;weight-=map.get(k).n;map.delete(k)}map.set(key,{value,n});weight+=n}
   return value;
  },stats:()=>({hits,misses,entries:map.size,weight})};
 }
 function routeMemo(compute,{maxEntries=12000,maxVertices=600000}={}){
  const cache=boundedMemo(maxEntries,maxVertices);
  return {route(start,end,manual=false){const value=cache.get(start+'>'+end+'|'+Number(!!manual),()=>compute(start,end,manual),r=>r?.path.length||1);
   // The original graph shares vertices, but callers may edit a path array.
   return value?{...value,path:value.path.slice()}:null;
  },stats:cache.stats};
 }
 function planningIndex(od,points,{distance,cell,reach,range,maxEntries=30000,maxRecords=500000}){
  const rows=new Map(),origins=new Map(),memo=boundedMemo(maxEntries,maxRecords);
  for(const [key,p] of points){const [x,y]=key.split(',').map(Number);if(!rows.has(x))rows.set(x,[]);rows.get(x).push({y,key,p,radius:undefined})}
  for(const row of rows.values())row.sort((a,b)=>a.y-b.y);
  od.forEach((f,i)=>{if(!origins.has(f.ak))origins.set(f.ak,[]);origins.get(f.ak).push(i)});
  function lower(row,y){let a=0,b=row.length;while(a<b){const m=(a+b)>>1;if(row[m].y<y)a=m+1;else b=m}return a}
  function at(p){return memo.get(p.join(','),()=>{
   const [x,y]=cell(p),found=[];
   // Iterate only occupied grid cells, in the same x/y order as the old loop.
   for(let dx=-range;dx<=range;dx++){const row=rows.get(x+dx);if(!row)continue;for(let i=lower(row,y-range);i<row.length&&row[i].y<=y+range;i++){
    const v=row[i];v.radius??=reach(v.p);if(distance(v.p,p)<=v.radius)found.push(v.key);
   }}return found;
  },v=>v.length)}
  function cells(path,stops=null){const out=new Set(),add=p=>{for(const k of at(p))out.add(k)};
   if(stops){for(const i of stops)add(path[i]);return out}
   for(let i=0;i<path.length;i++){const p=path[i],q=path[Math.min(i+1,path.length-1)],steps=Math.max(1,Math.ceil(distance(p,q)/.1));for(let j=0;j<=steps;j++){const t=j/steps;add([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}}
   return out;
  }
  function matches(cells){const out=[];for(const k of cells)for(const i of origins.get(k)||[])if(cells.has(od[i].bk))out.push(i);return out.sort((a,b)=>a-b)}
  return {cells,matches,stats:memo.stats};
 }
 function createYielder({now=()=>performance.now(),budget=32,yieldTask=null}={}){
  const run=yieldTask||(()=>{
   if(typeof globalThis.scheduler?.yield==='function')return globalThis.scheduler.yield();
   if(typeof MessageChannel==='function')return new Promise(resolve=>{const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();c.port2.close();resolve()};c.port2.postMessage(null)});
   return new Promise(resolve=>setTimeout(resolve,0));
  });let last=now(),pending=null;
  // Coalesce simultaneous worker progress notifications into the same yield.
  return async(force=false)=>{if(pending)return pending;if(!force&&now()-last<budget)return;pending=Promise.resolve().then(run).finally(()=>{last=now();pending=null});return pending};
 }
 function stageName(label){
  const s=String(label);
  for(const prefix of ['Kontrola spójności sieci','Obsługa miejscowości','Obsługa zakładu','Obsługa celów podróży','Linie peryferyjne','Wyznaczanie kierunków jazdy','MILP · próba przedłużenia linii','MILP · przedłużono linię','MILP · przywrócono linię','MILP · dodano dowóz','MILP · łączenie odcinków','MILP · wydłużanie krótkich kandydatów','MILP · zasięgi wszystkich kandydatów','MILP · zasięgi planowanych przystanków'])if(s.startsWith(prefix))return prefix;
  if(/^(Sieć robocza|Aktualna sieć|MILP zintegrowany · weryfikacja|Popyt bazowy|Weryfikacja końcowa)/.test(s))return s.split(' · ').slice(0,s.startsWith('MILP zintegrowany')?2:1).join(' · ');
  if(s.startsWith('MILP · wybór linii'))return 'MILP · wybór sieci roboczej';
  if(s.startsWith('MILP · wspólny wybór'))return 'MILP · wybór sieci docelowej';
  return s.length>110?s.slice(0,110)+'…':s;
 }
 function profiler(now=()=>performance.now()){
  const start=now(),times=new Map();let previous=null,last=start,finished=null;
  const account=t=>{if(previous!==null)times.set(previous,(times.get(previous)||0)+Math.max(0,t-last));last=t};
  return {stage(label){if(finished)return;const t=now();account(t);previous=stageName(label)},elapsed:()=>Math.max(0,(now()-start)/1000),finish(){if(!finished){const t=now();account(t);finished={seconds:Math.round((t-start)/100)/10,stages:[...times].map(([stage,ms])=>({stage,seconds:Math.round(ms/100)/10})).sort((a,b)=>b.seconds-a.seconds)}}return finished}};
 }
 return {boundedMemo,routeMemo,planningIndex,createYielder,profiler};
});
