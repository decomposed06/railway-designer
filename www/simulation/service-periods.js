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
 const TACTS=[10,20,30,60,120],MAX_SINGLE=11;
 function sparse(p){return p?.version===2&&p.mode==='sparse'&&Array.isArray(p.departures)&&[1,2].includes(p.departures.length)&&p.departures.every(ds=>Array.isArray(ds)&&ds.length<=MAX_SINGLE&&ds.every((h,i)=>Number.isInteger(h)&&h>=0&&h<24&&(!i||h>ds[i-1])))}
 function valid(plan){return sparse(plan)||!!plan&&plan.version===1&&Array.isArray(plan.intervals)&&plan.intervals.length===2&&plan.intervals.every(v=>Number.isFinite(v)&&v>=0&&v<=640)&&Array.isArray(plan.hours)&&plan.hours.length===24&&plan.hours.every(v=>[-1,0,1].includes(v))}
 function at(l,h,dir=null){const p=l.servicePlan;if(sparse(p))return (dir==null?p.departures.some(ds=>ds.includes(h)):p.departures[dir]?.includes(h))?60:0;if(!valid(p))return Number(l.interval)||0;const b=p.hours[h];return b<0?0:p.intervals[b]}
 function limits(l){const p=l.servicePlan;if(sparse(p))return {max:0,min:0,off:true};if(!valid(p)){const n=Number(l.interval)||0;return {max:n,min:n,off:false}}
  const hours=Array.from({length:24},(_,h)=>at(l,h)),active=hours.filter(v=>v>0);return {max:active.length?Math.max(...active):0,min:active.length?Math.min(...active):0,off:hours.some(v=>!v)};
 }
 // Social frequencies are descriptive on longer lines, not a reconstruction warning.
 function matomiStatus(l,walk){
  const p=l.servicePlan;let interval=limits(l).min;
  if(sparse(p)){
   const gaps=p.departures.flatMap(ds=>ds.slice(1).map((h,i)=>(h-ds[i])*60));
   interval=gaps.length?Math.min(...gaps):courses(l)>0?Infinity:0;
  }
  const violation=Number.isFinite(walk)&&walk>=0&&interval>walk;
  return {violation,social:violation&&Number(l.km)>4,warning:violation&&!(Number(l.km)>4),walk:Number.isFinite(walk)?walk:null,interval:Number.isFinite(interval)?interval:null};
 }
 function courses(l){return sparse(l.servicePlan)?l.servicePlan.departures.reduce((n,ds)=>n+ds.length,0):null}
 function label(l){const p=l.servicePlan;if(sparse(p))return courses(l)?p.departures.map(ds=>ds.length).join('/')+' kursy/dobę':'bez kursów';if(!valid(p))return (Number(l.interval)||0)+' min';const {max,min}=limits(l);return !min?'bez kursów':(max===min?String(min):max+'/'+min)+' min'}
 function departureLabel(l){const p=l.servicePlan;return sparse(p)?p.departures.map((ds,d)=>(d?'B → A: ':'A → B: ')+(ds.map(h=>String(h).padStart(2,'0')+':00').join(', ')||'—')).join(' · '):''}
 function hourLabel(l,h){if(sparse(l.servicePlan))return l.servicePlan.departures.map((ds,d)=>ds.includes(h)?(d?'BA':'AB'):'').filter(Boolean).join('/')||'—';return at(l,h)>0?String(at(l,h))+' min':'—'}
 function peakHours(l){const p=l.servicePlan;if(sparse(p)||!valid(p)||p.intervals[0]===p.intervals[1]||!p.intervals[1])return [];return p.hours.flatMap((b,h)=>b===1?[h]:[])}
 function hourRanges(list){const result=[];for(const h of list){const last=result.at(-1);if(last&&last[1]===h)last[1]=h+1;else result.push([h,h+1])}return result.map(([a,b])=>String(a).padStart(2,'0')+'–'+String(b).padStart(2,'0')).join(', ')}
 // The shortest active headway determines the automatic vehicle size.
 // Off-peak may remain arbitrarily sparse; an explicit vehicle override
 // is deliberately respected, as is a line with no service at all.
 function automaticFleet(l){return !l.vehicleMode||l.vehicleMode==='auto'}
 function fleetAllowed(type,interval,auto=true){return !auto||!(interval>0)||interval<=({articulated:30,solo:60}[type]??Infinity)}
 function capacity(l,h,cap,dir=null){const interval=at(l,h,dir);return interval>0?60/interval*cap:0}
 function worst(l,cap){let out={util:0,peak:0,capacity:0,hour:0,direction:0,overloaded:false};if(!Array.isArray(l.diag?.hours))return null;
  let found=false;for(let h=0;h<24;h++)for(let d=0;d<2;d++){const n=Math.max(0,l.diag.hours[h]?.[d]||0),c=capacity(l,h,cap,d),util=c>0?n/c:n>EPS?Infinity:0;if(c===0&&n<=EPS)continue;
   if(!found||util>out.util){out={util,peak:n,capacity:c,hour:h,direction:d,overloaded:n>c+EPS};found=true}
  }return out;
 }
 function fleetAt(l,cycle,h){const p=l.servicePlan;if(!sparse(p)){const i=at(l,h);return i>0?Math.ceil(cycle/i):0}const span=cycle/p.departures.length;return p.departures.flat().filter(t=>t<=h&&t*60+span>h*60).length}
 function fleet(l,cycle){if(sparse(l.servicePlan))return Math.max(0,...Array.from({length:24},(_,h)=>fleetAt(l,cycle,h)));const n=limits(l).min;return n>0?Math.ceil(cycle/n):0}
 function vehicleKm(l,cycleKm,legacyHours=18,lengths=null){if(sparse(l.servicePlan)){const ds=l.servicePlan.departures;return ds.reduce((n,h,d)=>n+h.length*(Number.isFinite(lengths?.[d])?lengths[d]:cycleKm/ds.length),0)}if(!valid(l.servicePlan))return l.interval>0?cycleKm*legacyHours*60/l.interval:0;return Array.from({length:24},(_,h)=>at(l,h)).reduce((n,i)=>n+(i>0?cycleKm*60/i:0),0)}
 function cost(l,cycleKm,t,hours=null){if(!t)return 0;if(sparse(l.servicePlan))return courses(l)/l.servicePlan.departures.length*(Math.ceil((cycleKm/25*60+10)/60)*(1+.25*t.cost)+cycleKm*t.cost/25);let v=0;for(let h=0;h<24;h++){if(!valid(l.servicePlan)&&hours&&hours[h]<0)continue;const i=at(l,h);if(i>0)v+=Math.ceil((cycleKm/25*60+10)/i)*(1+.25*t.cost)+cycleKm*60/i*t.cost/25}return v}
 return {TACTS,MAX_SINGLE,masks,sparse,valid,at,limits,matomiStatus,label,departureLabel,hourLabel,courses,peakHours,hourRanges,automaticFleet,fleetAllowed,capacity,worst,fleetAt,fleet,vehicleKm,cost};
});
