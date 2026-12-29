"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {capture}=require("./private-capture.cjs");
const {digest}=require("./source-http.cjs");
const {productIdentity,withCapture}=require("./official-product-links.cjs");
const {uniqueEvents}=require("./build-product-link-diff.cjs");
const item=n=>({name:"Product"+n,url:"https://bandainamco-am.co.jp/others/capsule-toy-store/item/item_details.html?product_code="+(1234567890123+n)});
test("keep complete private week and live tail without 30-day carryover",()=>{
 const now=Date.now();
 const events=Array.from({length:250},(_,i)=>({...item(i),store:"a",detectedAt:new Date(now-86400000).toISOString()}));
 events.push({...item(333),store:"a",detectedAt:new Date(now-9*86400000).toISOString()});
 assert.equal(uniqueEvents(events,now,true).length,250);
});
test("legacy -> private -> retry: no names or URLs in product files, holds survive storage failure",async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"hg-test-"));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=(k,d=root)=>path.join(d,"data/product-links-"+k+".json");
 const save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v));
 const read=k=>JSON.parse(fs.readFileSync(file(k)));
 for(const p of ["config","data"])fs.mkdirSync(path.join(root,p));
 save(path.join(root,"config/source-register.json"),[]);
 save(path.join(root,"data/page-status.json"),{});
 const stores=Array.from({length:8},(_,i)=>({name:"shop"+i,items:[1,2,3].map(item)}));
 fs.writeFileSync(path.join(root,"stores.js"),"window.HARIMA_STORES="+JSON.stringify(stores.map(({name})=>({name,inventory:"https://example.org/"}))));
 const checkedAt=new Date().toISOString(),verifiedStores=stores.map(x=>x.name);
 const coverage={checkedAt,verifiedStores,monitoredCount:8};
 save(file("input"),withCapture({config:{schemaVersion:1,publicationApproved:true,stores},verifiedStores},checkedAt));
 save(file("observed"),{schemaVersion:2,startedAt:new Date(Date.now()-2*86400000).toISOString(),
  stores:stores.map(({name,items})=>({name,items:items.map(x=>productIdentity(x.url))}))});
 save(file("snapshot"),{schemaVersion:1,coverage,stores,updatedAt:checkedAt});
 save(file("history"),{schemaVersion:1,coverage,lastComparedAt:checkedAt,retentionDays:30,events:[]});
 const slots=new Map(),transfer=async(k,v)=>{if(!v)return slots.get(k);slots.set(k,v);return {ref:digest(v)}};
 const regional=require("./source-counts.cjs").sources([])[0];
 const extra={store:regional.name,inventory:regional.url,detectedAt:checkedAt,regional:true,
   name:"Regional label",url:regional.url.split("/store/")[0]+"/item/item_details.html?product_code=1234567890123"};
 const inspect=d=>{
  save(path.join(d,"data/page-status.json"),{linkCounts:{policy:{allow:true},stores:{[regional.url]:{name:regional.name}}}});
  if(!slots.size)save(path.join(d,"regional-events.json"),[extra,extra,{...extra,store:"wrong"}]);
  const config=JSON.parse(fs.readFileSync(file("input",d)));
  config.stores[0].items=[2,3,4].map(item);
  save(file("input",d),withCapture({config,verifiedStores},new Date().toISOString()));
 };
 for(let i=0;i<2;i++){
  await capture(root,transfer,inspect);
  assert.equal(read("history").privateSlot,i);
  const pair=slots.get(i);
  assert.equal(pair.history.events.length,2);
  assert.deepEqual(pair.history.events.filter(e=>e.regional),[extra]);
  assert.equal(pair.snapshot.stores.length,8);
  assert.equal(pair.history.coverage.monitoredCount,8);
  assert.equal(pair.history.events.filter(e=>pair.snapshot.stores.some(s=>s.name===e.store)).length,1);
  assert.equal(read("history").publicChecks.length,2);
  for(const k of ["input","snapshot","history","diff","observed"])
    assert.doesNotMatch(JSON.stringify(read(k)),/product_code|Product[0-9]|Regional label/);
 }
 const prior=read("history");
 await assert.rejects(capture(root,(k,v)=>v?{ref:"wrong"}:slots.get(k),d=>save(path.join(d,"data/page-status.json"),{hold:true})),/STORE_MISMATCH/);
 assert.deepEqual(read("history"),prior);
 assert.ok(JSON.parse(fs.readFileSync(path.join(root,"data/page-status.json"))).hold);
 slots.get(1).history.events=[];
 await assert.rejects(capture(root,transfer,inspect),/GENERATION/);
});
