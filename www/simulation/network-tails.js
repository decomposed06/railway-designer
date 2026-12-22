/* Weak terminal sections: use assigned directional load deltas, not boardings
   on the entire line. Produce geometry proposals only; the caller must reassign
   the complete unchanged OD matrix and validate service/cost before saving. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.networkTailModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const EPS=1e-5,DEFAULTS={minCoreKm:3,minTailKm:2,minTailShare:.15,maxTailPeak:15,maxTailDaily:150,maxTailPeakShare:.25,minCorePeak:35,terminalRadius:.25,maxConnectorKm:.6,maxPlatformGap:.15};
 const keyDefault=p=>p.map(x=>Number(x).toFixed(5)).join(',');
 const distanceDefault=(a,b)=>Math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*70.3);
 const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 function layout(v,key=keyDefault,dist=distanceDefault){
  const path=v?.path,positions=v?.stopPositions||v?.stops;
  if(!Array.isArray(path)||path.length<2||!path.every(validPoint)||!Array.isArray(positions)||positions.length<2||!positions.every(validPoint))return null;
  const km=[0];for(let i=1;i<path.length;i++)km.push(km.at(-1)+dist(path[i-1],path[i]));
  const indices=[];let from=0;
  for(const p of positions){
   const i=path.findIndex((q,j)=>j>=from&&key(q)===key(p));
   if(i<0)return null;indices.push(i);from=i;
  }
  if(indices[0]!==0||indices.at(-1)!==path.length-1||!(km.at(-1)>0))return null;
  return {path,positions,indices,km};
 }
 function directionalProfile(v,r,key=keyDefault,dist=distanceDefault){
  const g=layout(v,key,dist),loads=r?.loads;if(!g||!Array.isArray(loads)||loads.length!==48)return null;
  const n=g.path.length,peak=new Float64Array(n-1),daily=new Float64Array(n-1);
  // A virtual one-way direction is always stored in even rows. Odd rows
  // must be empty; otherwise the saved assignment cannot be interpreted.
  for(let h=0;h<24;h++){
   const row=loads[2*h],odd=loads[2*h+1];
   if(!row||![n,n+1].includes(row.length)||!odd||odd.length!==row.length||Array.from(odd).some(x=>!Number.isFinite(x)||Math.abs(x)>EPS))return null;
   let load=0;for(let i=0;i<row.length;i++){
    const delta=row[i];if(!Number.isFinite(delta))return null;load+=delta;if(load < -EPS)return null;
    if(i<n-1){const p=Math.max(0,load);peak[i]=Math.max(peak[i],p);daily[i]+=p}
    else if(Math.abs(load)>EPS)return null;
   }
   if(Math.abs(load)>EPS)return null;
  }
  const maxima=(a,back)=>{const arr=new Float64Array(n);for(let i=0;i<n-1;i++){const j=back?n-2-i:i;if(back)arr[j]=Math.max(arr[j+1],a[j]);else arr[j+1]=Math.max(arr[j],a[j])}return arr};
  return {...g,peak,daily,prefixPeak:maxima(peak,false),suffixPeak:maxima(peak,true),prefixDaily:maxima(daily,false),suffixDaily:maxima(daily,true)};
 }
 // Only matched physical platforms in the two independently routed directions
 // can divide a line. Nearby opposite platforms are allowed, never arbitrary
 // path-index proportions (the return path may be significantly longer).
 function inspect(line,variants,{pointKey=keyDefault,distance=distanceDefault,...options}={}){
  const cfg={...DEFAULTS,...options};
  if(!line||line.oneWay||line.circular||!Array.isArray(variants)||variants.length!==2||!variants.every(Boolean)||line.directionResults?.length!==2)return [];
  const f=directionalProfile(variants[0],line.directionResults[0],pointKey,distance),r=directionalProfile(variants[1],line.directionResults[1],pointKey,distance);
  if(!f||!r)return [];
  const maxPeak=Math.max(f.prefixPeak.at(-1),r.prefixPeak.at(-1));
  if(maxPeak<cfg.minCorePeak)return [];
  const out=[],kmTotal=f.km.at(-1)+r.km.at(-1);
  for(let fi=1;fi<f.indices.length-1;fi++){
   const i=f.indices[fi];if(i<=0||i>=f.path.length-1)continue;
   const near=[];
   for(let ri=1;ri<r.indices.length-1;ri++){
    const j=r.indices[ri];if(j<=0||j>=r.path.length-1)continue;
    const d=distance(f.positions[fi],r.positions[ri]);if(d<=cfg.maxPlatformGap)near.push({ri,j,d});
   }
   // Do not infer a split from an ambiguous repeated visit to the same stop.
   const exact=near.filter(x=>pointKey(f.positions[fi])===pointKey(r.positions[x.ri]));
   const matching=exact.length?exact:near;
   if(!matching.length)continue;
   matching.sort((a,b)=>a.d-b.d||Math.abs(f.km[i]/f.km.at(-1)+r.km[a.j]/r.km.at(-1)-1)-Math.abs(f.km[i]/f.km.at(-1)+r.km[b.j]/r.km.at(-1)-1));
   const {ri,j}=matching[0];
   if(matching.slice(1).some(x=>Math.abs(r.km[x.j]-r.km[j])>.35&&x.d<matching[0].d+.025))continue;
   for(const side of ['start','end']){
    const end=side==='end',tailKmForward=end?f.km.at(-1)-f.km[i]:f.km[i],tailKmReverse=end?r.km[j]:r.km.at(-1)-r.km[j];
    const coreKmForward=f.km.at(-1)-tailKmForward,coreKmReverse=r.km.at(-1)-tailKmReverse,tailCycleKm=tailKmForward+tailKmReverse;
    if(Math.min(tailKmForward,tailKmReverse)<cfg.minTailKm||Math.min(coreKmForward,coreKmReverse)<cfg.minCoreKm||tailCycleKm<kmTotal*cfg.minTailShare)continue;
    const tailPeak=[end?f.suffixPeak[i]:f.prefixPeak[i],end?r.prefixPeak[j]:r.suffixPeak[j]],tailDaily=[end?f.suffixDaily[i]:f.prefixDaily[i],end?r.prefixDaily[j]:r.suffixDaily[j]];
    const corePeak=Math.max(end?f.prefixPeak[i]:f.suffixPeak[i],end?r.suffixPeak[j]:r.prefixPeak[j]);
    if(corePeak<cfg.minCorePeak||Math.max(...tailPeak)>Math.min(cfg.maxTailPeak,corePeak*cfg.maxTailPeakShare)+EPS||Math.max(...tailDaily)>cfg.maxTailDaily+EPS)continue;
    out.push({side,fi,ri,i,j,cut:[f.positions[fi],r.positions[ri]],tailKm:[tailKmForward,tailKmReverse],coreKm:[coreKmForward,coreKmReverse],tailCycleKm,tailPeak,tailDaily,corePeak,ratio:Math.max(...tailPeak)/corePeak,score:tailCycleKm*(1-Math.max(...tailPeak)/corePeak)});
   }
  }
  return out.sort((a,b)=>b.score-a.score||a.fi-b.fi);
 }
 function slice(g,a,b){
  const first=g.indices[a],last=g.indices[b];if(last<=first)return null;
  return {path:g.path.slice(first,last+1),positions:g.positions.slice(a,b+1)};
 }
 function finalize(segment,key,dist){
  if(!segment)return null;const p=segment.path,positions=segment.positions,indices=[],km=[0];let from=0;
  for(let i=1;i<p.length;i++)km.push(km.at(-1)+dist(p[i-1],p[i]));
  for(const pos of positions){const i=p.findIndex((q,j)=>j>=from&&key(q)===key(pos));if(i<0)return null;indices.push(i);from=i}
  if(indices[0]!==0||indices.at(-1)!==p.length-1||!(km.at(-1)>0))return null;
  return {path:p,km:km.at(-1),stops:positions,stopPositions:positions,stopKm:indices.map(i=>km[i]),indices};
 }
 function attach(segment,connector,terminal,atStart,key){
  if(!segment||!connector?.path?.length)return null;
  const q=connector.path,p=segment.path,positions=segment.positions;
  if(atStart){
   if(key(q[0])!==key(terminal)||key(q.at(-1))!==key(p[0]))return null;
   return {path:q.concat(p.slice(1)),positions:key(terminal)===key(positions[0])?positions:[terminal,...positions]};
  }
  if(key(q[0])!==key(p.at(-1))||key(q.at(-1))!==key(terminal))return null;
  return {path:p.concat(q.slice(1)),positions:key(terminal)===key(positions.at(-1))?positions:[...positions,terminal]};
 }
 // Both pieces end at a known terminal (existing terminal or OSM turnback).
 // No fabricated reversing of a one-way street: a connector is routed in
 // each direction, and both original direction-specific stop sequences survive.
 async function splitAt(line,variants,candidate,terminal,{pointKey=keyDefault,distance=distanceDefault,route,maxConnectorKm=DEFAULTS.maxConnectorKm}={}){
  if(!terminal?.p||!validPoint(terminal.p)||typeof route!=='function')return null;
  const f=layout(variants[0],pointKey,distance),r=layout(variants[1],pointKey,distance);if(!f||!r)return null;
  const {fi,ri,side}=candidate,A=terminal.p,F=f.positions[fi],R=r.positions[ri];
  if(!F||!R)return null;
  const link=async(a,b)=>{
   if(pointKey(a)===pointKey(b))return {path:[a],km:0};
   const v=await route(a,b);if(!v?.path?.length||!Number.isFinite(v.km)||v.km>maxConnectorKm||pointKey(v.path[0])!==pointKey(a)||pointKey(v.path.at(-1))!==pointKey(b))return null;return v;
  };
  const fa=await link(F,A),af=await link(A,F),ra=await link(R,A),ar=await link(A,R);
  if(!fa||!af||!ra||!ar)return null;
  const left=[attach(slice(f,0,fi),fa,A,false,pointKey),attach(slice(r,ri,r.indices.length-1),ar,A,true,pointKey)];
  const right=[attach(slice(f,fi,f.indices.length-1),af,A,true,pointKey),attach(slice(r,0,ri),ra,A,false,pointKey)];
  const core=(side==='end'?left:right).map(s=>finalize(s,pointKey,distance));
  const tail=(side==='end'?right:left).map(s=>finalize(s,pointKey,distance));
  if([...core,...tail].some(x=>!x))return null;
  return {core,tail,terminal:{p:A,name:terminal.name||null,source:terminal.source},addedKm:fa.km+af.km+ra.km+ar.km};
 }
 function coveredSequence(outer,inner){return inner.every(seq=>outer.some(row=>{let i=0;for(const k of row)if(k===seq[i])i++;return i===seq.length}))}
 function missingProtected(before,after,key=keyDefault){
  const protectedKinds=new Set(['school','work','hospital','clinic','rail','kindergarten']),totals=rows=>{const out=new Map();for(const f of rows||[]){if(!protectedKinds.has(f.kind)||!validPoint(f.a)||!validPoint(f.b)||!Number.isFinite(f.n)||f.n<=0)continue;const k=[f.kind,f.hour,key(f.a),key(f.b)].join('|');out.set(k,(out.get(k)||0)+f.n)}return out};
  const old=totals(before),next=totals(after);let increase=0,relations=0;for(const [k,n] of next){const delta=n-(old.get(k)||0);if(delta>EPS){increase+=delta;relations++}}return {increase,relations};
 }
 function checkTrial(base,trial,{loss=.005,missingStops=0,missingSchool=0,protectedIncrease=0,feederInvalid=0}={}){
  const reasons=[];
  if(!base?.weightedId||base.weightedId!==trial?.weightedId||!base?.valid||!trial?.valid)reasons.push('niepotwierdzony bilans, identyczność popytu lub pojemność');
  if(!Number.isFinite(base?.served)||!(base.served>0)||!Number.isFinite(trial?.served)||trial.served<base.served*(1-loss)-EPS)reasons.push('utrata podróży');
  if(!Number.isFinite(trial?.unservedAccess)||!Number.isFinite(base?.unservedAccess)||trial.unservedAccess>base.unservedAccess+.5)reasons.push('pogorszenie dojścia');
  if(missingStops||missingSchool||protectedIncrease>.5||feederInvalid)reasons.push('utrata czynnych przystanków, dowozów, chronionych OD lub zbyt intensywny dowóz');
  if(![trial?.cost,base?.cost,trial?.km,base?.km,trial?.buses,base?.buses].every(Number.isFinite)||trial.cost>=base.cost-EPS||trial.buses>base.buses||trial.km>=base.km-EPS)reasons.push('brak oszczędności taboru/kosztu lub wozokilometrów');
  return {ok:!reasons.length,reasons};
 }
 return {DEFAULTS,directionalProfile,inspect,splitAt,coveredSequence,missingProtected,checkTrial};
});
