/* Two service levels per line, with hours selected from the single baseline
   assignment. -1 = no candidate demand; 0 = base; 1 = peak. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.servicePeriodModel=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const EPS=1e-5;
 function masks(input,routes){
  const active=routes.map(()=>Array(24).fill(false));
  for(const [h,n,alts] of input.groups)if(n>0)for(const [p] of alts)active[input.plans[p].line][h]=true;
  return routes.map((l,i)=>{
   const peaks=Array.from({length:24},(_,h)=>Math.max(0,...(l.diag?.hours?.[h]||[]))),max=Math.max(...peaks);
   return peaks.map((n,h)=>!active[i][h]?-1:max>EPS&&n>=max*.6?1:0);
  });
 }
 function valid(plan){return !!plan&&plan.version===1&&Array.isArray(plan.intervals)&&plan.intervals.length===2&&plan.intervals.every(v=>Number.isFinite(v)&&v>=0&&v<=640)&&Array.isArray(plan.hours)&&plan.hours.length===24&&plan.hours.every(v=>[-1,0,1].includes(v))}
 function at(l,h){const p=l.servicePlan;if(!valid(p))return Number(l.interval)||0;const b=p.hours[h];return b<0?0:p.intervals[b]}
 function limits(l){const p=l.servicePlan;if(!valid(p)){const n=Number(l.interval)||0;return {max:n,min:n,off:false}}
  const hours=Array.from({length:24},(_,h)=>at(l,h)),active=hours.filter(v=>v>0);return {max:active.length?Math.max(...active):0,min:active.length?Math.min(...active):0,off:hours.some(v=>!v)};
 }
 function label(l){const p=l.servicePlan;if(!valid(p))return (Number(l.interval)||0)+' min';const {max,min}=limits(l);return !min?'bez kursów':(max===min?String(min):max+'/'+min)+' min'}
 function peakHours(l){const p=l.servicePlan;if(!valid(p)||p.intervals[0]===p.intervals[1]||!p.intervals[1])return [];return p.hours.flatMap((b,h)=>b===1?[h]:[])}
 function hourRanges(list){const result=[];for(const h of list){const last=result.at(-1);if(last&&last[1]===h)last[1]=h+1;else result.push([h,h+1])}return result.map(([a,b])=>String(a).padStart(2,'0')+'–'+String(b).padStart(2,'0')).join(', ')}
 // The shortest active headway determines the automatic vehicle size.
 // Off-peak may remain arbitrarily sparse; an explicit vehicle override
 // is deliberately respected, as is a line with no service at all.
 function automaticFleet(l){return !l.vehicleMode||l.vehicleMode==='auto'}
 function fleetAllowed(type,interval,auto=true){return !auto||!(interval>0)||interval<=({articulated:30,solo:60}[type]??Infinity)}
 function capacity(l,h,cap){const interval=at(l,h);return interval>0?60/interval*cap:0}
 function worst(l,cap){let out={util:0,peak:0,capacity:0,hour:0,overloaded:false};if(!Array.isArray(l.diag?.hours))return null;
  let found=false;for(let h=0;h<24;h++){const n=Math.max(0,...(l.diag.hours[h]||[])),c=capacity(l,h,cap),util=c>0?n/c:n>EPS?Infinity:0;if(c===0&&n<=EPS)continue;
   if(!found||util>out.util){out={util,peak:n,capacity:c,hour:h,overloaded:n>c+EPS};found=true}
  }return out;
 }
 function fleet(l,cycle){const n=limits(l).min;return n>0?Math.ceil(cycle/n):0}
 function vehicleKm(l,cycleKm,legacyHours=18){if(!valid(l.servicePlan))return l.interval>0?cycleKm*legacyHours*60/l.interval:0;return Array.from({length:24},(_,h)=>at(l,h)).reduce((n,i)=>n+(i>0?cycleKm*60/i:0),0)}
 function cost(l,cycleKm,t,hours=null){if(!t)return 0;let v=0;for(let h=0;h<24;h++){if(!valid(l.servicePlan)&&hours&&hours[h]<0)continue;const i=at(l,h);if(i>0)v+=Math.ceil((cycleKm/25*60+10)/i)*(1+.25*t.cost)+cycleKm*60/i*t.cost/25}return v}
 return {masks,valid,at,limits,label,peakHours,hourRanges,automaticFleet,fleetAllowed,capacity,worst,fleet,vehicleKm,cost};
});
