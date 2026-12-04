"use strict";
// Verify the old HTML after deployment, not only the GitHub source.
const assert=require("node:assert/strict"),path=require("node:path");
const {pages,target}=require("./build-legacy-redirects.cjs");
const root=path.resolve(__dirname,"..");
const base="https://noranamani.github.io/harima-gacha-navi/";
(async()=>{
 for(const name of pages(root)){
  const url=base+(name==="index.html"?"":name.endsWith("/index.html")?name.slice(0,-10):name);
  const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(15000),headers:{"Cache-Control":"no-cache"}});
  assert.equal(r.status,200,url);
  const html=await r.text(),dest=target(name);
  assert.ok(html.includes('content="0; url='+dest+'"'),url+" legacy meta refresh missing");
  assert.ok(html.includes('rel="canonical" href="'+dest+'"'),url+" canonical mismatch");
  assert.ok(html.includes('location.search+location.hash'),url+" query/hash preservation missing");
  console.log("LEGACY_READY",url);
 }
 for(const [name,key] of [["page-status.json","lastCheckedAt"],["product-links-history.json","lastComparedAt"]]){
  const r=await fetch(base+"data/"+name,{signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200,name);const d=await r.json();
  assert.equal(d.schemaVersion,1);assert.ok(Number.isFinite(Date.parse(d[key])),name);
  console.log("LEGACY_JSON_READY",name,d[key]);
 }
 console.log("LEGACY_GACHA_REDIRECTS_VERIFIED",pages(root).length);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
