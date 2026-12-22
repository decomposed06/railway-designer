// After verified assignment, explicitly experimental: derive a minimum number of minibus
// departures from exact daily boardings, without deleting demand or OD legs.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.lowNoiseService=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const EPS=1e-5,LOAD_THRESHOLD=.5,REFERENCE_INTERVAL=120,SEAT_SHARE=.75,MIN_PROTECTED_HOURLY=5,MIN_PRIMARY_DEMAND=1;
 const threshold=cap=>cap*LOAD_THRESHOLD*60/REFERENCE_INTERVAL;
 function peak(row){let sum=0,m=0;for(const x of row){if(!Number.isFinite(x))return null;sum+=x;if(sum<-EPS)return null;m=Math.max(m,sum);}return Math.abs(sum)<=EPS?m:null;}
 // Reserve selected school peaks and hours with sufficiently strong school/work demand. Because
 // the saved loads are aggregated by hour, retain the whole hour (not just
 // its protected fraction). Extra departure hours are added if necessary.
 function anchored(rows,boardings,capacity,anchors,count){
  if(anchors.some(h=>boardings[h]>capacity+EPS))return null;
  const departures=anchors.slice();
  while(departures.length<count){
   let best=-1,score=-1;
   for(let h=0;h<24;h++)if(!departures.includes(h)){
    const value=boardings[h]*Math.min(...departures.map(x=>Math.abs(x-h)));
    if(value>score){best=h;score=value}
   }
   if(best<0)return null;departures.push(best);
  }
  departures.sort((a,b)=>a-b);
  const batches=departures.map(h=>({hour:h,parts:[],boarding:0,load:Array(rows[0].length).fill(0)}));
  const add=(b,h,n)=>{const share=n/boardings[h];b.boarding+=n;b.parts.push({from:h,share,boarding:n});for(let k=0;k<b.load.length;k++)b.load[k]+=rows[h][k]*share};
  for(const h of anchors)add(batches.find(b=>b.hour===h),h,boardings[h]);
  for(let h=0;h<24;h++)if(boardings[h]>0&&!anchors.includes(h)){
   let remaining=boardings[h];
   for(const b of batches.slice().sort((a,b)=>Math.abs(a.hour-h)-Math.abs(b.hour-h)||a.hour-b.hour)){
    const take=Math.min(remaining,Math.max(0,capacity-b.boarding));if(take<=0)continue;
    add(b,h,take);remaining-=take;if(remaining<=0)break;
   }
   if(remaining>EPS)return null;
   // Do not discard even a floating-point residue.
   if(remaining>0)add(batches.reduce((a,b)=>a.boarding<b.boarding?a:b),h,remaining);
  }
  return {batches,departures};
 }
 // A basic course can be timed for school even below the additional-course
 // threshold. Preserve a dominant school peak per direction and half-day,
 // only when the corresponding school demand totals at least one passenger.
 function protectedSlots(protectedHours,schoolHours){
  const hours=new Set(protectedHours.flatMap((n,h)=>n>=MIN_PROTECTED_HOURLY-EPS?[h]:[]));
  const primary=[];
  const strongest=(values,start,end)=>{let h=start;for(let i=start+1;i<end;i++)if(values[i]>values[h])h=i;return h};
  // Preserve separate school return waves if each has at least one pupil.
  for(const h of [7,13,14])if(schoolHours[h]>=MIN_PRIMARY_DEMAND-EPS)hours.add(h);
  for(const [a,b] of [[0,12],[12,24]])if(schoolHours.slice(a,b).reduce((n,v)=>n+v,0)>=MIN_PRIMARY_DEMAND-EPS)primary.push(strongest(schoolHours,a,b));
  // On a line without a school peak, use the dominant work/school hour for
  // the existing basic course; sub-one total demand alone is not binding.
  if(!primary.length&&!hours.size&&protectedHours.reduce((n,v)=>n+v,0)>=MIN_PRIMARY_DEMAND-EPS)primary.push(strongest(protectedHours,0,24));
  for(const h of primary)hours.add(h);
  return {requiredHours:[...hours].sort((a,b)=>a-b),primaryHours:primary};
 }
 function bundle(rows,boardings,capacity,maxSingle=11,protectedHours=Array(24).fill(0),schoolHours=Array(24).fill(0)){
  if(rows.length!==24||boardings?.length!==24||!rows[0]?.length||rows.some(r=>r?.length!==rows[0].length)||!boardings.every(n=>Number.isFinite(n)&&n>=0)||!(capacity>0))return null;
  const peaks=rows.map(peak);if(peaks.some((p,h)=>p===null||p>boardings[h]+EPS))return null;
  if(protectedHours?.length!==24||protectedHours.some((n,h)=>!Number.isFinite(n)||n<0||n>boardings[h]+EPS))return null;
  if(schoolHours?.length!==24||schoolHours.some((n,h)=>!Number.isFinite(n)||n<0||n>protectedHours[h]+EPS))return null;
  const {requiredHours,primaryHours}=protectedSlots(protectedHours,schoolHours);
  const total=boardings.reduce((a,b)=>a+b,0),count=Math.max(Math.ceil(total/capacity),requiredHours.length);
  if(count>maxSingle)return null;
  let batches,departures;
  if(requiredHours.length){
   const fixed=anchored(rows,boardings,capacity,requiredHours,count);if(!fixed)return null;
   ({batches,departures}=fixed);
  }else{
  const target=count?total/count:0;batches=Array.from({length:count},()=>({parts:[],boarding:0,load:Array(rows[0].length).fill(0)}));
  let j=0,cumulative=0;
  // Divide chronologically into balanced, capacity-limited trips. Fractional
  // demand at a boundary can be split proportionally; no OD or leg is deleted.
  for(let h=0;h<24;h++){
   const n=boardings[h];if(!n)continue;
   let remaining=n;
   while(remaining>0){
    if(j>=count)return null;
    const b=batches[j],room=j===count-1?remaining:Math.max(0,(j+1)*target-cumulative);
    if(room<=0){j++;continue}
    const take=Math.min(remaining,room),share=take/n;
    b.parts.push({from:h,share,boarding:take});b.boarding+=take;
    for(let k=0;k<b.load.length;k++)b.load[k]+=rows[h][k]*share;
    const left=remaining-take;if(left===remaining)return null;remaining=left;cumulative+=take;
    if(j<count-1&&cumulative>=(j+1)*target-1e-12)j++;
   }
  }
  if(batches.some(b=>!(b.boarding>0)||b.boarding>capacity+EPS||peak(b.load)===null||peak(b.load)>capacity+EPS))return null;
  // Select distinct chronological departure hours minimizing total passenger-
  // hours of displacement. Earlier and later trips are explicitly proposals.
  const dp=Array.from({length:count+1},()=>Array(25).fill(null));for(let h=0;h<=24;h++)dp[count][h]={cost:0,hours:[]};
  for(let i=count-1;i>=0;i--)for(let h=23;h>=0;h--){
   let best=dp[i][h+1];const tail=dp[i+1][h+1];
   if(tail){const cost=tail.cost+batches[i].parts.reduce((n,p)=>n+p.boarding*Math.abs(p.from-h),0);if(!best||cost<=best.cost)best={cost,hours:[h,...tail.hours]};}
   dp[i][h]=best;
  }
  if(!dp[0][0])return null;
  departures=dp[0][0].hours;
  }
  if(batches.some(b=>!(b.boarding>0)||b.boarding>capacity+EPS||peak(b.load)===null||peak(b.load)>capacity+EPS))return null;
  const shifted=rows.map(r=>Array(r.length).fill(0)),mapping=Array.from({length:24},(_,h)=>[{to:h,share:1}]);
  for(let h=0;h<24;h++)if(boardings[h]>0)mapping[h]=[];
  for(let i=0;i<count;i++)for(const p of batches[i].parts)mapping[p.from].push({to:departures[i],share:p.share});
  for(let h=0;h<24;h++)for(const {to,share} of mapping[h])for(let k=0;k<rows[h].length;k++)shifted[to][k]+=rows[h][k]*share;
  if(requiredHours.some(h=>mapping[h].some(p=>p.to!==h)||Math.abs(mapping[h].reduce((n,p)=>n+p.share,0)-1)>EPS))return null;
  if(shifted.some((r,h)=>{const p=peak(r);return p===null||p>(departures.includes(h)?capacity:0)+EPS}))return null;
  for(let k=0;k<rows[0].length;k++)if(Math.abs(rows.reduce((n,r)=>n+r[k],0)-shifted.reduce((n,r)=>n+r[k],0))>EPS)return null;
  let moved=0,maxShift=0;for(let h=0;h<24;h++)if(boardings[h]>0){let changed=false;for(const {to,share} of mapping[h])if(share>0&&to!==h){changed=true;maxShift=Math.max(maxShift,Math.abs(to-h));}if(changed)moved++;}
  return {shifted,mapping,departures,originalPeaks:peaks,requiredHours,primaryHours,peaks:shifted.map(peak),moved,maxShift,total,departureBoardings:batches.map(b=>b.boarding)};
 }
 function remap(loads,dirs,maps){
  const next=loads.map(r=>Array(r.length).fill(0));
  for(let h=0;h<24;h++)for(let d=0;d<2;d++){
   for(const {to,share} of d<dirs?maps[d][h]:[{to:h,share:1}])for(let k=0;k<loads[2*h+d].length;k++)next[2*to+d][k]+=loads[2*h+d][k]*share;
  }
  return next;
 }
 function propose(line,{fleet,occupancy,cycleKm,service,directionBoardings,directionProtected,directionSchool}){
  const t=fleet.mini;if(!t||!service.valid(line.servicePlan)||!Number.isFinite(line.dailyBoardings)||!(occupancy>0&&occupancy<=1)||(!service.automaticFleet(line)&&line.vehicleMode!=='mini'))return null;
  const dirs=line.circular||line.oneWay?1:2,split=Array.isArray(line.directionVariants)&&line.directionVariants.length>0;
  if(split&&line.directionResults?.length!==dirs||line.loads?.length!==48||directionBoardings?.length!==2)return null;
  if(directionBoardings.some(row=>row?.length!==24||row.some(n=>!Number.isFinite(n)||n<0)))return null;
  if(dirs===1&&directionBoardings[1].some(n=>n>EPS))return null;
  const protectedTotal=(line.diag?.purposes?.school||0)+(line.diag?.purposes?.work||0);
  if(!directionProtected){if(protectedTotal>EPS)return null;directionProtected=[Array(24).fill(0),Array(24).fill(0)]}
  if(directionProtected.length!==2||directionProtected.some((r,d)=>r?.length!==24||r.some((n,h)=>!Number.isFinite(n)||n<0||n>directionBoardings[d][h]+EPS)))return null;
  if(Math.abs(directionProtected.flat().reduce((a,b)=>a+b,0)-protectedTotal)>Math.max(EPS,protectedTotal*1e-8))return null;
  const schoolTotal=line.diag?.purposes?.school||0;
  if(!directionSchool){if(schoolTotal>EPS)return null;directionSchool=[Array(24).fill(0),Array(24).fill(0)]}
  if(directionSchool.length!==2||directionSchool.some((r,d)=>r?.length!==24||r.some((n,h)=>!Number.isFinite(n)||n<0||n>directionProtected[d][h]+EPS)))return null;
  if(Math.abs(directionSchool.flat().reduce((a,b)=>a+b,0)-schoolTotal)>Math.max(EPS,schoolTotal*1e-8))return null;


  const cap=t.capacity*Math.min(SEAT_SHARE,occupancy),parts=[];
  const total=directionBoardings.flat().reduce((a,b)=>a+b,0);
  // A rounded displayed count is not used to compute service.
  if(!(total>0)||Math.abs(total-line.dailyBoardings)>.50001)return null;
  for(let d=0;d<dirs;d++){
   const loads=split?line.directionResults[d]?.loads:line.loads;
   if(loads?.length!==48)return null;
   const rows=Array.from({length:24},(_,h)=>loads[2*h+(split?0:d)]);
   const peaks=rows.map(peak);
   if(peaks.some(p=>p===null||p>=threshold(t.capacity)))return null;
   const b=bundle(rows,directionBoardings[d],cap,service.MAX_SINGLE,directionProtected[d],directionSchool[d]);
   if(!b)return null;parts.push(b);
  }
  const plan={version:2,mode:'sparse',departures:parts.map(p=>p.departures)};
  if(!service.sparse(plan)||!service.courses({servicePlan:plan}))return null;
  const candidate={...line,vehicleType:'mini',interval:120,servicePlan:plan};
  const oldCost=service.cost(line,cycleKm,fleet[line.vehicleType]),cost=service.cost(candidate,cycleKm,t),cycle=cycleKm/25*60+10;
  const beforeBuses=service.fleet(line,cycle),buses=service.fleet(candidate,cycle);
  if(!(cost<oldCost-EPS))return null;
  const hours=Array.from({length:24},(_,h)=>[parts[0]?.peaks[h]||0,parts[1]?.peaks[h]||0]);
  const mapping=parts.map(p=>p.mapping),loads=remap(line.loads,dirs,mapping);
  const directionResults=split?line.directionResults.map((r,d)=>({...r,loads:remap(r.loads,1,[mapping[d]])})):undefined;
  let hot=null;
  for(let d=0;d<dirs;d++)for(let h=0;h<24;h++){
   const row=parts[d].shifted[h];let n=0;for(let i=0;i<row.length-1;i++){n+=row[i];if(!hot||n>hot.n)hot={n,h,dir:d,i:split&&d?Math.round((1-i/Math.max(1,row.length-2))*(line.path.length-1)):i};}
  }
  const diagnostic={version:3,name:String(line.name),boarding:total,transfer:line.diag?.transfer??null,before:service.label(line),after:service.label(candidate),beforeBuses,buses,beforeCost:oldCost,cost,mapping,originalHours:parts.map(p=>p.originalPeaks),directionBoardings:parts.map(p=>p.total),protectedHours:parts.map(p=>p.requiredHours),primaryHours:parts.map(p=>p.primaryHours),schoolHourly:directionSchool.map(r=>r.slice()),protectedBoardings:directionProtected.map(r=>r.reduce((n,v)=>n+v,0)),protectedHourly:directionProtected.map(r=>r.slice()),minimumProtectedHourly:MIN_PROTECTED_HOURLY,departureBoardings:parts.map(p=>p.departureBoardings),movedHours:parts.reduce((n,p)=>n+p.moved,0),departures:plan.departures,maxShift:Math.max(...parts.map(p=>p.maxShift)),capacity:cap,threshold:threshold(t.capacity)};
  const update={vehicleType:'mini',interval:120,servicePlan:plan,loads,diag:{...line.diag,hours,peak:hot},peak:Math.ceil(Math.max(0,hot?.n||0)-1e-8),hourly:hours.map(x=>Math.round(Math.max(...x))),buses,noiseConsolidation:diagnostic};
  if(split)update.directionResults=directionResults;
  if(service.worst({...line,...update},cap)?.overloaded)return null;
  return {update,diagnostic};
 }
 return {bundle,propose,threshold,LOAD_THRESHOLD,REFERENCE_INTERVAL,SEAT_SHARE,MIN_PROTECTED_HOURLY};
});
