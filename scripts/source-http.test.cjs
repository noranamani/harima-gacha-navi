"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {transport,validators,digest,blocked,penalty,GAP}=require("./source-http.cjs");
const u="https://example.org/list",sample=[{name:"test"}],stamp=Date.parse("2026-12-20T00:00:00Z");
const old={lastSuccessAt:new Date(stamp).toISOString(),status:"OBSERVED",sampleHash:digest(sample),
 metadata:{etag:'W/"current"',lastModified:new Date(stamp).toUTCString()}};
test("both validators require an exact prior accepted inventory",async()=>{
 const sent=[];
 const read=transport({request:async(url,opts)=>{sent.push(opts);return new Response(null,{status:304})},sleep:async()=>{}});
 assert.deepEqual(await read(u,old,sample),{unchanged:true});
 assert.equal(sent[0].headers["If-None-Match"],old.metadata.etag);
 assert.equal(sent[0].headers["If-Modified-Since"],old.metadata.lastModified);
 assert.equal(sent[0].redirect,"error");
 for(const changed of [[],[{name:"changed"}]]){
   assert.deepEqual(validators(old,changed),{});
   assert.equal((await read(u,old,changed)).errorCode,"UNBOUND_304");
 }
 assert.deepEqual(validators({...old,status:"UNAVAILABLE"},null),{});
 assert.deepEqual(validators({...old,metadata:{etag:'"a"\n',lastModified:"bogus"}},null),{});
});
test("denials stop siblings, not other hosts, until explicit review",async()=>{
 for(const status of [401,403,451]){
  const read=transport({request:async()=>new Response("",{status})});
  const denied=await read(u);
  assert.equal(denied.accessHold,true);
  assert.ok(blocked({[u]:denied},u+"2",stamp+99999999));
  assert.ok(!blocked({[u]:denied},"https://example.net/store",stamp));
 }
});
test("429 and overload respect Retry-After seconds, date, floor, exponential and malformed values",()=>{
 const until=(v,n=0)=>Date.parse(penalty(429,v,stamp,n).retryAfter)-stamp;
 assert.equal(until("7200"),7200000);
 assert.equal(until(null,3),8*3600000);
 assert.equal(until(new Date(stamp+86400000).toUTCString()),86400000);
 assert.equal(until("0"),3600000);
 assert.equal(penalty(429,"invalid",stamp,0).accessHold,true);
 const p=penalty(503,null,stamp,0);
 assert.ok(blocked({[u]:p},u,stamp+899999));
 assert.ok(!blocked({[u]:p},u,stamp+900000));
});
test("separate host intervals, response cap, holds before GET, no redirect",async()=>{
 let waits=[],calls=0;
 const read=transport({request:async()=>{calls++;return new Response("OK")},sleep:async ms=>waits.push(ms),clock:()=>stamp});
 await read(u); await read("https://example.net/list");await read(u+"2");
 assert.deepEqual(waits,[GAP]);
 await assert.rejects(read("https://gashapon.jp/"),/BLOCKED/);
 assert.equal(calls,3);
 assert.equal((await transport({request:async()=>new Response("a".repeat(1200001))})(u)).errorCode,"BODY_LIMIT");
 assert.equal((await transport({request:async()=>({url:u+"2",ok:true})})(u)).errorCode,"REDIRECT");
});
test("canonical percent-encoding is not a redirect, actual changes still fail closed",async()=>{
 const src="https://example.org/shop/店/";
 const run=url=>transport({request:async()=>({url,ok:true,text:async()=>"ok"})})(src);
 assert.equal((await run(new URL(src).href)).body,"ok");
 assert.equal((await run(new URL(src+"other").href)).errorCode,"REDIRECT");
});
