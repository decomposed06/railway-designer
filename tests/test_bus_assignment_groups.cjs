const fs=require('fs'),vm=require('vm'),assert=require('assert');
let done;
const context={console,performance,setTimeout,Float64Array,Map,Set,WeakMap,self:{postMessage(o){if(o.error)throw Error(o.error);if(o.done)done=o}}};
vm.createContext(context);context.importScripts=(...paths)=>paths.forEach(path=>vm.runInContext(fs.readFileSync('www'+path.split('?')[0],'utf8'),context));vm.runInContext(fs.readFileSync('www/simulation/assignment-worker.js','utf8'),context);
const a=[50.8,16.3],b=[50.81,16.3],c=[50.82,16.3],key=p=>[Math.floor(p[0]*1110),Math.floor(p[1]*700)].join(',');
const plans=[{l:{name:"20",path:[a,b,c],interval:30,oneWay:true},stops:[0,1,2],cells:[[key(a),0,0,1],[key(b),1,0,1],[key(c),2,0,1]]},{l:{name:"147",path:[a,b],interval:30,oneWay:true},stops:[0,1],cells:[[key(a),0,0,1],[key(b),1,0,1]]}];
(async()=>{await context.self.onmessage({data:{plans,flows:[{a,b,n:100,kind:'work',hour:8},{a:b,b:c,n:20,kind:'work',hour:8}],share:1,geometry:[[],[]],collectGroups:true}});assert(done);console.log([...done.demandGroups]);const groups=[...done.demandGroups];assert(groups.some(([k,n])=>k==='8|0,0,1;1,0,1'&&Math.abs(n-100)<1e-8));assert(groups.some(([k,n])=>k==='8|0,1,2'&&Math.abs(n-20)<1e-8));assert(Math.abs(done.direct-120)<1e-8);console.log('worker test OK')})().catch(err=>{console.error(err);process.exit(1)});
