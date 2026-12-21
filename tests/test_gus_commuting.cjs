const assert=require('node:assert/strict'),m=require('../www/simulation/gus-commuting.js');
const a='0265011',b='0221012',c='0219011',d='0201011';
const data={version:1,year:2025,matrixYear:2021,units:{[a]:{population:100,residentsWorking:50,workplaceWorkers:40},[b]:{population:200,residentsWorking:60,workplaceWorkers:200}},flows:[[a,b,22],[b,a,15],[a,d,5],[d,b,12]]};
const locate=p=>({municipality:p[0]});
const origins=[{p:[a],n:80},{p:[b],n:100},{p:[c],n:20}],jobs=[{p:[a],n:50},{p:[a],n:30},{p:[b],n:180},{p:[c],n:10}];
const result=m.margins({origins,jobs,locate,rate:.45,data});
assert.deepEqual(result.rows,[40,30,9]);assert.deepEqual(result.cols,[25,15,180,10]);
assert.equal(result.summary.populationCovered,180);assert.equal(result.summary.externalIn,12);assert.equal(result.summary.externalOut,5);
const kernel=origins.map(()=>Float64Array.from([1,1,1,1])),rows=result.rows,cols=result.cols.map(n=>n*79/230);
m.calibrateKernel(kernel,rows,cols,result);
assert(kernel.every(r=>r.every(n=>n>0&&Number.isFinite(n))));assert(result.summary.odTargets.length);
const total=result.summary.odTargets.reduce((s,r)=>s+r.target,0);assert(Math.abs(total-79)<1e-6);
assert.deepEqual(m.margins({origins,jobs,locate,rate:.45,data:null}).cols,[50,30,180,10]);
assert.throws(()=>m.margins({origins,jobs,locate,rate:.45,data:{version:1}}),/Nieprawidłowe/);
console.log('GUS: margins by actual coverage, job caps, matrix calibration, external diagnostics, fallback OK');
(async()=>{
 const row=[23,19,9],col=[8,13,22,8],kernel=[
  Float64Array.from([1,1,1e-40,1e-25]),
  Float64Array.from([1e-40,1e-30,1,1e-20]),
  Float64Array.from([1e-35,1e-20,1e-10,1])
 ];
 const r=m.margins({origins,jobs,locate,rate:.45,data});
 const allocated=new Map(),home=[0,0,0],work=[0,0,0,0];
 await m.allocateCalibrated(kernel,row,col,r,(i,j,n)=>{
  assert(Number.isInteger(n)&&n>0);home[i]+=n;work[j]+=n;
  const key=r.originCodes[i]+'|'+r.jobCodes[j];allocated.set(key,(allocated.get(key)||0)+n);
 });
 assert.deepEqual(home,row);assert.deepEqual(work,col);
 for(const t of r.summary.odTargets)assert.equal(allocated.get(t.from+'|'+t.to)||0,t.quota);
 assert(r.summary.odTargets.some(t=>t.from===a&&t.to===b&&t.quota>0));
 console.log('GUS: exact integer municipal quotas even with severe distance penalty');
})().catch(e=>{console.error(e);process.exitCode=1});
