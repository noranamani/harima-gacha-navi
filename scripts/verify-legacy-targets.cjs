"use strict";
// Read-only, no note/ads requests. Validate every legacy page's new equivalent.
const assert=require("node:assert/strict"),path=require("node:path");
const {pages,target}=require("./build-legacy-redirects.cjs");
const root=path.resolve(__dirname,"..");
(async()=>{
 for(const name of pages(root)){
  const url=target(name);
  const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(15000),headers:{"Cache-Control":"no-cache"}});
  assert.equal(r.status,200,url);
  assert.doesNotMatch(r.headers.get("x-robots-tag")||"",/noindex/i,url);
  const html=await r.text();
  assert.ok(html.includes('rel="canonical" href="'+url+'"'),url);
  assert.doesNotMatch(html,/http-equiv=["']refresh|location\.replace\(/i,url);
  assert.match(html,/<main\b/i,url);
  console.log("TARGET_READY",url);
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
