const assert=require('node:assert/strict'),m=require('../www/simulation/traveller-share.js'),audit=require('../www/simulation/demand-audit.js');
const key=p=>String(p[0]),a=[0,0],b=[1,0],c=[2,0];
const records=[
 {a,b,n:200,kind:'work',poiId:'factory'},
 {a:b,b:a,n:200,kind:'work',poiId:'factory'},
 {a,b,n:100,kind:'school',poiId:'primary'},
 {a,b,n:100,kind:'school',poiId:'secondary'},
 {a,b,n:100,kind:'kindergarten'},
 {a,b,n:100,kind:'clinic'},
 {a,b,n:100,kind:'shop'},
 {a,b:a,n:1000,kind:'shop'}
];
const diagnostics={factory:{transitShare:12},primary:{schoolType:'primary'},secondary:{schoolType:'secondary'}};
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' != '+y);
for(const target of [.1,.2,.4,.6]){
 const share=m.create(records,{target,key,diagnostics,density:f=>f.kind==='school'?2:.5});
 const capture=audit.capture(records,share,key,diagnostics);
 near(capture.audit.potential,900*target);
 near(share.summary.actual,target*100);
 near(share(records[0]),.12);near(share(records[1]),.12);
 assert(share(records[3])>=share(records[2]));assert(share(records[2])>=share(records[4]));
 assert(share(records[5])>=share(records[6]));
 assert(share.summary.groups.every(g=>g.potential<=g.raw+1e-7));
 const reverse=m.create([...records].reverse(),{target,key,diagnostics,density:f=>f.kind==='school'?2:.5});
 for(const f of records)near(reverse(f),share(f));
}
assert.throws(()=>m.create(records,{target:.01,key,diagnostics}),/niemożliwy/);
assert.throws(()=>m.create(records,{target:.99,key,diagnostics}),/niemożliwy/);
assert.throws(()=>m.create(records,{target:.2,key,diagnostics,composition:{medicalSenior:.9,medicalInactive:.4}}),/100%/);
assert.equal(m.schoolType('Szkoła Podstawowa nr 5'),'primary');
assert.equal(m.schoolType('II Liceum Ogólnokształcące'),'secondary');
assert.deepEqual(m.mix({kind:'school'},{}),[['unknown',1]]);
const only=[{a,b,n:1,kind:'school',schoolType:'primary'},{a,b,n:1,kind:'school',schoolType:'secondary'}];
near(m.create(only,{target:1,key}).summary.actual,100);
console.log('traveller share: exact weighted shares excluding local cells, density, fixed workplace quotas, group mix, bounds, impossible targets and order invariance OK');
const overrides={[m.generatorKey('school','primary')]:'secondaryMix',[m.generatorKey('clinic','clinic1')]:'senior',[m.generatorKey('school','secondary')]:'primary1',[m.generatorKey('work','factory')]:'senior'};
const modified=records.map(f=>f.kind==='clinic'?{...f,poiId:'clinic1'}:f);
const overrideShare=m.create(modified,{target:.2,key,diagnostics,overrides});
near(overrideShare.summary.actual,20);near(overrideShare(modified[0]),.12);
assert(overrideShare(modified[2])>overrideShare(modified[3]));
assert.deepEqual(m.mix(modified[3],diagnostics,m.DEFAULT_MIX,overrides),[['primary1',1]]);
assert.deepEqual(m.mix(modified[5],diagnostics,m.DEFAULT_MIX,overrides),[['senior',1]]);
assert.deepEqual(m.mix({...modified[5],kind:'work'},diagnostics,m.DEFAULT_MIX,overrides),[['work',1]]);
assert.deepEqual(m.normalizeOverrides({'bad':'senior',[m.generatorKey('school','a')]:'bad',[m.generatorKey('school','b')]:'primary'}),{[m.generatorKey('school','b')]:'primary'});
console.log('generator overrides: separate purposes, manual classification, fixed quotas and target preserved');

assert.equal(m.schoolType('PSP nr 26'),'primary');assert.equal(m.schoolType('SP 21'),'primary');assert.equal(m.schoolType('III LO'),'secondary');assert.equal(m.schoolType('ZSP nr 6'),'unknown');
