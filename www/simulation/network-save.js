/* Bounded network uploads; keep uncompressed JSON as the retry/download copy. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.networkSaveTransport=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const COMPRESS_AT=1024*1024;
 const JSON_LIMIT=128*1024*1024;
 const GZIP_LIMIT=96*1024*1024;
 async function prepare(json){
  const source=new Blob([json],{type:'application/json'});
  const raw={body:json,type:'application/json',bytes:source.size,rawBytes:source.size};
  if(source.size>JSON_LIMIT)throw Error('Sieć przekracza limit zapisu 128 MiB JSON ('+(source.size/1048576).toFixed(1)+' MiB). Zachowaj kopię JSON.');
  if(source.size<COMPRESS_AT||typeof CompressionStream!=='function')return raw;
  try{
   const blob=await new Response(source.stream().pipeThrough(new CompressionStream('gzip'))).blob();
   if(blob.size<source.size&&blob.size<=GZIP_LIMIT)return {body:blob,type:'application/gzip',bytes:blob.size,rawBytes:source.size};
  }catch(e){console.warn('Kompresja sieci nieudana, wysyłanie JSON',e)}
  return raw;
 }
 async function post(url,json,csrf,fetchImpl=fetch){
  const upload=await prepare(json);
  const send=(type,body)=>fetchImpl(url,{method:'POST',headers:{'Content-Type':type,'X-CSRF-Token':csrf},body});
  let response=await send(upload.type,upload.body);
  // Only retry a response that explicitly rejected the representation; do not
  // retry ambiguous failures, which could have created a server revision.
  if(upload.type==='application/gzip'&&response.status===415){
   response=await send('application/json',json);
   return {response,rawBytes:upload.rawBytes,bytes:upload.rawBytes};
  }
  return {response,rawBytes:upload.rawBytes,bytes:upload.bytes};
 }
 return {prepare,post};
});
