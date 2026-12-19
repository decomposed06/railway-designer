// Post-MILP, explicitly experimental: bundle tiny hourly leg demand into
// nearby departures on very weak lines, without deleting demand or OD legs.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.lowNoiseService=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const EPS=1e-5,MAX_DAILY=100,MAX_PEAK=10,NOISE=1,MAX_SHIFT=1;
 function peak(row){let sum=0,m=0;for(const x of row){if(!Number.isFinite(x))return null;sum+=x;if(sum<-EPS)return null;m=Math.max(m,sum);}return Math.abs(sum)<=EPS?m:null;}
 function bundle(rows,capacity){
  if(rows.length!==24||!rows[0]?.length||rows.some(r=>r?.length!==rows[0].length))return null;
  const peaks=rows.map(peak);if(peaks.some(p=>p===null||p>MAX_PEAK+EPS))return null;
  const active=peaks.flatMap((p,h)=>p>EPS?[h]:[]),dp=Array(active.length+1);dp[active.length]={batches:[],penalty:0};
  for(let i=active.length-1;i>=0;i--){
   let best=null,aggregate=Array(rows[0].length).fill(0);
   for(let j=i;j<active.length;j++){
    const h=active[j];if(h-active[i]>MAX_SHIFT*2)break;for(let k=0;k<aggregate.length;k++)aggregate[k]+=rows[h][k];
    const m=peak(aggregate);if(m===null||m>capacity+EPS)break;
    const tail=dp[j+1];if(!tail)continue;
    const hours=active.slice(i,j+1);
    // Keep every hour of more than one passenger/hour at its original time.
    // Other hours may shift by one hour either way; prefer the least movement.
    for(let to=hours[0];to<=hours.at(-1);to++){
     if(hours.some(from=>Math.abs(from-to)>MAX_SHIFT||from!==to&&peaks[from]>NOISE+EPS))continue;
     const penalty=tail.penalty+hours.reduce((n,from)=>n+Math.abs(from-to)*peaks[from],0);
     const batches=[{to,hours,load:aggregate.slice(),peak:m},...tail.batches];
     if(!best||batches.length<best.batches.length||batches.length===best.batches.length&&penalty<best.penalty-EPS)best={batches,penalty};
    }
   }
   dp[i]=best;
  }
  const b=dp[0];if(!b)return null;
  const shifted=rows.map(r=>Array(r.length).fill(0)),mapping=Array.from({length:24},(_,h)=>h),departures=[];
  for(const r of b.batches){shifted[r.to]=r.load;departures.push(r.to);for(const h of r.hours)mapping[h]=r.to;}
  // Preserve even tiny numerical residuals in otherwise empty hours.
  for(let h=0;h<24;h++)if(peaks[h]<=EPS)for(let k=0;k<rows[h].length;k++)shifted[h][k]+=rows[h][k];
  if(shifted.some(r=>{const p=peak(r);return p===null||p>capacity+EPS}))return null;
  for(let k=0;k<rows[0].length;k++){const a=rows.reduce((n,r)=>n+r[k],0),v=shifted.reduce((n,r)=>n+r[k],0);if(Math.abs(a-v)>EPS)return null;}
  return {shifted,mapping,departures,originalPeaks:peaks,peaks:shifted.map(peak),moved:active.filter(h=>mapping[h]!==h).length};
 }
 function remap(loads,dirs,maps){
  const next=loads.map(r=>Array(r.length).fill(0));
  for(let h=0;h<24;h++)for(let d=0;d<2;d++){
   const to=d<dirs?maps[d][h]:h;for(let k=0;k<loads[2*h+d].length;k++)next[2*to+d][k]+=loads[2*h+d][k];
  }
  return next;
 }
 function propose(line,{fleet,occupancy,cycleKm,service}){
  // Short urban lines and stronger lines are intentionally excluded.
  if(!(line.km>4)||!(line.dailyBoardings>0&&line.dailyBoardings<=MAX_DAILY)||!(line.peak<=MAX_PEAK)||!service.valid(line.servicePlan)||service.sparse(line.servicePlan))return null;
  const dirs=line.circular||line.oneWay?1:2,split=Array.isArray(line.directionVariants)&&line.directionVariants.length>0;
  if(split&&line.directionResults?.length!==dirs)return null;
  if(line.loads?.length!==48)return null;
  const type=service.automaticFleet(line)?'mini':line.vehicleType,t=fleet[type];if(!t||!(occupancy>0&&occupancy<=1))return null;
  const cap=t.capacity*occupancy,parts=[];
  for(let d=0;d<dirs;d++){
   const loads=split?line.directionResults[d]?.loads:line.loads;
   if(loads?.length!==48)return null;
   const b=bundle(Array.from({length:24},(_,h)=>loads[2*h+(split?0:d)]),cap);
   if(!b||b.departures.length>service.MAX_SINGLE)return null;parts.push(b);
  }
  if(!parts.some(p=>p.moved))return null;
  const plan={version:2,mode:'sparse',departures:parts.map(p=>p.departures)};
  if(!service.sparse(plan)||!service.courses({servicePlan:plan}))return null;
  const candidate={...line,vehicleType:type,interval:120,servicePlan:plan};
  const oldCost=service.cost(line,cycleKm,fleet[line.vehicleType]),cost=service.cost(candidate,cycleKm,t),cycle=cycleKm/25*60+10;
  const beforeBuses=service.fleet(line,cycle),buses=service.fleet(candidate,cycle);
  if(!(cost<oldCost-EPS)||buses>beforeBuses)return null;
  const hours=Array.from({length:24},(_,h)=>[parts[0]?.peaks[h]||0,parts[1]?.peaks[h]||0]);
  const mapping=parts.map(p=>p.mapping),loads=remap(line.loads,dirs,mapping);
  const directionResults=split?line.directionResults.map((r,d)=>({...r,loads:remap(r.loads,1,[mapping[d]])})):undefined;
  let hot=null;
  for(let d=0;d<dirs;d++)for(let h=0;h<24;h++){
   const row=parts[d].shifted[h];let n=0;for(let i=0;i<row.length-1;i++){n+=row[i];if(!hot||n>hot.n)hot={n,h,dir:d,i:split&&d?Math.round((1-i/Math.max(1,row.length-2))*(line.path.length-1)):i};}
  }
  const diagnostic={name:String(line.name),boarding:line.dailyBoardings,transfer:line.diag?.transfer??null,before:service.label(line),after:service.label(candidate),beforeBuses,buses,beforeCost:oldCost,cost,mapping,originalHours:parts.map(p=>p.originalPeaks),movedHours:parts.reduce((n,p)=>n+p.moved,0),departures:plan.departures,maxShift:MAX_SHIFT,noisePeak:NOISE};
  const update={vehicleType:type,interval:120,servicePlan:plan,loads,diag:{...line.diag,hours,peak:hot},peak:Math.ceil(Math.max(0,hot?.n||0)-1e-8),hourly:hours.map(x=>Math.round(Math.max(...x))),buses,noiseConsolidation:diagnostic};
  if(split)update.directionResults=directionResults;
  if(service.worst({...line,...update},cap)?.overloaded)return null;
  return {update,diagnostic};
 }
 return {bundle,propose,MAX_DAILY,MAX_PEAK,NOISE,MAX_SHIFT};
});
