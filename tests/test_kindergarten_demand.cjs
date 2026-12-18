const assert=require('node:assert/strict');
const model=require('../www/simulation/kindergarten-demand.js');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const center=f=>f.p;
(async()=>{
 assert(model.isKindergarten({properties:{kind:'kindergarten'}}));
 assert(model.isKindergarten({properties:{name:'Przedszkole nr 14'}}));
 assert(!model.isKindergarten({properties:{name:'Zespół Szkolno-Przedszkolny nr 2',kind:'school'}}));
 const osm=[{id:'node/1',p:[0,0],properties:{categories:['kindergarten'],tags:{name:'Przedszkole nr 14'}}},
            {id:'way/2',p:[.02,0],properties:{categories:['kindergarten'],tags:{name:'Przedszkole nr 14'}}}];
 const work=[{id:'node/1',p:[0,0],properties:{kind:'kindergarten',name:'Przedszkole nr 14',employees:11,children:100,estimated:false}},
             {id:'way/2',p:[.02,0],properties:{kind:'kindergarten',name:'Przedszkole nr 14',employees:15,estimated:true}}];
 const group=model.targets(osm,work,[],center,dist);
 assert.equal(group.targets.length,1);assert.equal(group.targets[0].children,100);
 assert(group.skipWork.has('way/2'));assert.equal(group.aliases.get('way/2'),'node/1');
 const flows=[],ds={};
 const homes=[{p:[.3,0],remaining:100},{p:[2,0],remaining:100},{p:[4,0],remaining:100},{p:[.1,-.01],remaining:100}];
 const result=await model.assign({homes,targets:group.targets,city:p=>p[1]<0?'other':'city',distance:dist,range:10,halfDistance:1.5,random:()=>.1,emit:(a,b,n,kind,h,poiId,assignment)=>flows.push({a,b,n,kind,hour:h,poiId,assignment}),diagnostic:(t,d)=>ds[t.id]=d});
 assert.equal(result.assigned,100);assert.equal(result.declaredMissing,0);assert.equal(ds['node/1'].childrenAssigned,100);
 const morning=flows.filter(f=>f.hour===7);
 assert.equal(morning.reduce((n,f)=>n+f.n,0),200);
 assert.equal(flows.reduce((n,f)=>n+f.n,0),400);
 assert(morning[0].n>morning[1].n&&morning[1].n>morning[2].n);
 assert(!morning.some(f=>f.a[1]<0));
 assert.deepEqual(ds['node/1'].pickup,[34,33,33]);
 assert(flows.every(f=>[7,14,15,16].includes(f.hour)));
 const stats=model.stats(flows,()=>.12);
 assert.equal(stats.trips,400);assert(Math.abs(stats.potential-48)<1e-8);
 assert.deepEqual(stats.hours.map(x=>[x.hour,x.in,x.out]),[[7,200,0],[14,0,68],[15,0,66],[16,0,66]]);
 const same=model.targets(osm,work,[{id:'m',name:'Nowe przedszkole',kind:'kindergarten',lat:5,lon:0,children:10,employees:2}],center,dist);
 assert.equal(same.targets.length,2);
 const zero=model.targets([], [{id:'node/4',p:[0,0],properties:{kind:'kindergarten',name:'P',children:0}}],[],center,dist);
 assert.equal(zero.targets[0].children,0);
 const d2={};const q=await model.assign({homes:[{p:[1,0],remaining:3},{p:[5,0],remaining:20}],targets:[{p:[0,0],id:'r',children:10,regions:[{lat:1,lon:0,radius:.1,count:5}]},{p:[5,0],id:'u',children:null,regions:[]}],city:()=>null,distance:dist,range:10,random:()=>0,emit:()=>{},diagnostic:(t,d)=>d2[t.id]=d});
 assert.equal(d2.r.childrenManual,3);assert.equal(d2.r.childrenAutomatic,5);assert.equal(d2.r.childRegions[0].unassigned,2);assert.equal(q.declaredMissing,2);assert.equal(q.assigned,23);
 console.log('kindergarten: exact declared count, weighting, municipal scope, independent work, balanced pickup, escort and residual budget OK');
})().catch(e=>{console.error(e);process.exit(1)});
