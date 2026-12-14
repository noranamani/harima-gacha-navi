"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {target,redirect,build,pages}=require("./build-legacy-redirects.cjs");
test("strict fixed-host page mapping and safe static redirect",()=>{
 for(const [name,url] of [["index.html","https://harima-gacha-navi.pages.dev/"],["guide.html","https://harima-gacha-navi.pages.dev/guide"],["city/kobe-nishi/index.html","https://harima-gacha-navi.pages.dev/city/kobe-nishi/"]]){
  assert.equal(target(name),url);
  const html=redirect(name);
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.ok(html.includes('content="0; url='+url+'"'));
  assert.ok(html.includes('location.search+location.hash'));
  assert.doesNotMatch(html,/googlesyndication|adsbygoogle|google-analytics|noindex/);
 }
 for(const bad of ["../index.html","//evil.example/index.html","data/page-status.json","city/../index.html","unknown.html"])assert.throws(()=>target(bad));
});
test("independent artifact requires every target canonical, preserves feeds and ownership, never rewrites source",()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"gacha-legacy-"));
 try{
  const root=path.join(temp,"source"),cloud=path.join(temp,"cloud"),out=path.join(temp,"out");
  fs.mkdirSync(path.join(root,"city","kobe-nishi"),{recursive:true});
  fs.writeFileSync(path.join(root,"city","kobe-nishi","index.html"),"source");
  fs.mkdirSync(path.join(root,"data"));
  for(const n of ["page-status.json","product-links-history.json"])fs.writeFileSync(path.join(root,"data",n),'{"schemaVersion":1}');
  fs.writeFileSync(path.join(root,"googleabcdef.html"),"ownership");
  for(const n of pages(root)){
   const p=path.join(cloud,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'<link rel="canonical" href="'+target(n)+'">');
  }
  fs.writeFileSync(path.join(cloud,"guide.html"),"wrong");
  assert.throws(()=>build(root,out,cloud),/New canonical missing/);
  assert.ok(!fs.existsSync(out));
  fs.writeFileSync(path.join(cloud,"guide.html"),'<link rel="canonical" href="'+target("guide.html")+'">');
  assert.equal(build(root,out,cloud).length,6);
  assert.equal(fs.readFileSync(path.join(root,"city/kobe-nishi/index.html"),"utf8"),"source");
  assert.equal(fs.readFileSync(path.join(out,"data/page-status.json"),"utf8"),'{"schemaVersion":1}');
  assert.equal(fs.readFileSync(path.join(out,"googleabcdef.html"),"utf8"),"ownership");
  assert.ok(!fs.existsSync(path.join(out,"app.js")));
  assert.throws(()=>build(root,out,cloud),/Output must not exist/);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});

test("legacy source redirects and Cloudflare build strips redirects on every mapped page",t=>{
 const root=require("./cloudflare-test-root.cjs").testRoot(t);
 const {execFileSync}=require("node:child_process");
 execFileSync(process.execPath,[path.join(root,"scripts/build-cloudflare-pages.cjs")],{cwd:root});
 for(const name of pages(root)){
  const old=fs.readFileSync(path.join(root,name),"utf8");
  const next=fs.readFileSync(path.join(root,"dist-cloudflare",name),"utf8");
  assert.ok(old.includes('content="0; url='+target(name)+'"'),name);
  assert.ok(old.includes('location.search+location.hash'),name);
  assert.ok(next.includes('rel="canonical" href="'+target(name)+'"'),name);
  assert.doesNotMatch(next,/http-equiv="refresh"|location\.replace\(|legacy-migration-start/i,name);
 }
});
