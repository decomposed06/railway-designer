const {test}=require('node:test');
const assert=require('node:assert/strict');
const {gunzipSync}=require('node:zlib');
const {prepare,post}=require('../www/simulation/network-save.js');
test('small JSON still uses the original wire format',async()=>{
 const json=JSON.stringify({revision:1,lines:[]});
 const r=await prepare(json);
 assert.equal(r.type,'application/json');
 assert.equal(r.body,json);
});
test('network above the historic 32 MB limit round-trips exactly',async()=>{
 const json='{"revision":2,"lines":[{"name":"17","path":[[50,16],[50.1,16.1]],"loads":['+
   '0,'.repeat(18000000)+'0]}]}';
 assert.ok(Buffer.byteLength(json)>32000000);
 const r=await prepare(json);
 assert.equal(r.type,'application/gzip');
 assert.ok(r.bytes<32000000);
 assert.equal(gunzipSync(Buffer.from(await r.body.arrayBuffer())).toString(),json);
});
test('compressed POST preserves CSRF and patch/revision data',async()=>{
 const json=JSON.stringify({revision:3,patch:{'2':{name:'12',path:[[1,2],[3,4]],loads:'0'.repeat(2*1024*1024)}}});
 const r=await post('/api/bus-network.php',json,'token',async(url,request)=>{
  assert.equal(url,'/api/bus-network.php');
  assert.equal(request.headers['X-CSRF-Token'],'token');
  assert.equal(request.headers['Content-Type'],'application/gzip');
  assert.equal(gunzipSync(Buffer.from(await request.body.arrayBuffer())).toString(),json);
  return {status:200};
 });
 assert.equal(r.response.status,200);
 assert.ok(r.bytes<r.rawBytes);
});
test('retry plain JSON only on explicit unsupported media type',async()=>{
 const json=JSON.stringify({revision:0,lines:[{name:'a',path:[[1,2],[3,4]],loads:'0'.repeat(2*1024*1024)}]});
 const seen=[];
 const r=await post('/api/bus-network.php',json,'token',async(_,req)=>{
  seen.push(req.headers['Content-Type']);
  if(seen.length===1)return {status:415};
  assert.equal(req.body,json);
  return {status:200};
 });
 assert.deepEqual(seen,['application/gzip','application/json']);
 assert.equal(r.bytes,r.rawBytes);
 let calls=0;
 const err=await post('/api/bus-network.php',json,'token',async()=>{calls++;return {status:409}});
 assert.equal(err.response.status,409);
 assert.equal(calls,1);
});
