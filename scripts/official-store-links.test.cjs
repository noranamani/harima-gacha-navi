"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

function stores() {
  const sandbox={window:{}};
  vm.runInNewContext(fs.readFileSync("stores.js","utf8"), sandbox, {timeout:1000});
  return sandbox.window.HARIMA_STORES;
}
const corrected=new Map([
 ["TOYS SPOT PALO 姫路大津店","https://www.fantasy.co.jp/shoplist/shop-5052031/"],
 ["TOYS SPOT PALO 明石店","https://www.fantasy.co.jp/shoplist/shop-5991031/"],
 ["TOYS SPOT PALO 姫路大津2号店","https://www.fantasy.co.jp/shoplist/shop-5052032/"],
 ["GiGOイオンモール姫路リバーシティー","https://www.gigo.co.jp/shops/a-himeji"],
]);
test("Four corrected entries use the matching store operator URL",()=>{
 const entries=stores();
 for(const [name,link] of corrected){
  const matches=entries.filter(s=>s.name===name);
  assert.equal(matches.length,1,"expected one store: "+name);
  assert.equal(matches[0].official,link);
  assert.equal(new URL(link).protocol,"https:");
 }
});
test("Every monitored store retains its name and a unique stable identity",()=>{
 const entries=stores();
 assert.ok(entries.length>=27);
 assert.equal(entries.length,new Set(entries.map(s=>s.name)).size);
 for(const s of entries){
  assert.ok(typeof s.name==="string" && typeof s.city==="string");
 }
});

test("Kobe Nishi has four distinct officially sourced stores",()=>{
 const rows=stores().filter(s=>s.city==="神戸市西区");
 assert.equal(rows.length,4);
 for(const s of rows){assert.ok(s.address.startsWith("兵庫県神戸市西区"));assert.equal(new URL(s.official).protocol,"https:");}
});

test("Retired Akashi 4F store is not listed; separate 3F store remains",()=>{
 const entries=stores();
 assert.ok(!entries.some(s=>s.name==="TOYS SPOT PALO 明石2号店"||s.official==="https://www.fantasy.co.jp/shoplist/shop-5991032/"));
 const active=entries.filter(s=>s.name==="TOYS SPOT PALO 明石店");
 assert.equal(active.length,1);
 assert.equal(active[0].official,"https://www.fantasy.co.jp/shoplist/shop-5991031/");
});

// This suite runs for both owner-submitted candidates and regional PRs.
const counts=require("./source-counts.cjs");
const hour=3600000;
const rows=counts.sources(stores());
const west=rows.find(s=>s.url.includes("/sc_nishikobe/"));
const html=(row,n=0,total=20)=>'<h1>'+row.name+'</h1>'+Array.from({length:total},(_,i)=>
 '<a href="'+row.url.split("/store/")[0]+'/item/item_details.html?product_code='+(1000+i+n)+'">説明文</a>').join("")+"</html>";
test("addition review: each new shop needs verified detection or a recorded hold",()=>{
 const register=require("../config/source-register.json");
 const oldNames=new Set(register.filter(r=>Number(r.id.slice(3))<=32).map(r=>r.legacyName));
 for(const row of stores()){
   if(!oldNames.has(row.name)&&!row.inventory){
     const type=counts.reviewCandidate(row);
     if(type==="count")assert.ok(rows.some(r=>r.name===row.name&&r.url===row.official+"item/"));
   }
 }
 for(const store of require("../config/regional-links.json").filter(s=>s.status==="open")){
   const type=counts.reviewCandidate(store);
   if(type==="count")assert.ok(rows.some(r=>r.name===store.name&&r.url===store.official+"item/"),store.name);
   else assert.ok(!store.countCheck);
 }
 assert.ok(west);
 assert.ok(rows.length>=12);
 const extra={name:"新店舗",official:west.url.replace("sc_nishikobe/item/","example/")};
 assert.ok(counts.sources([extra]).some(r=>r.name===extra.name));
 assert.throws(()=>counts.reviewCandidate({...extra,official:"https://example.org/"}),/detectionHold/);
 assert.throws(()=>counts.sources([{...extra,official:west.url.slice(0,-5)}]),/BINDING/);
});
test("bind each list to its heading and chain without retaining product content",()=>{
 for(const r of rows){
   const ids=counts.sample(r,html(r));
   assert.equal(ids.length,20);
   assert.doesNotMatch(JSON.stringify(ids),/http|説明文|product_code/);
   assert.equal(counts.sample(r,html({...r,name:"別支店"})).length,0);
   assert.equal(counts.sample(r,html(r,0,4)).length,0);
   assert.equal(counts.sample(r,html(r).replaceAll("bandainamco-am.co.jp","example.org")).length,0);
 }
});
test("first day, restocks, short reads and outages cannot create a burst of false listings",()=>{
 const at=Date.UTC(2026,11,26);
 const read=(old,n,h)=>counts.compare(old,counts.sample(west,html(west,n)),at+h*hour);
 const a=read({},0,0),b=read(a,1,23),c=read(b,2,24);
 assert.deepEqual(b.events,[]);
 assert.deepEqual(c.events,[{at:at+24*hour,count:1,ids:c.seen.slice(-1)}]);
 assert.equal(counts.compare(c,[],at+25*hour),null);
 assert.deepEqual(read(c,0,25).events,c.events);
 assert.deepEqual(read(c,2,32).events,[]);
 assert.deepEqual(read(c,20,60).events,[]);
 const finder=require("../finder-core.js");
 const catalog=require("./regional-catalog.cjs");
 const entries=finder.index(catalog.split(catalog.directory()).get("28"),new Map(),
   name=>name===west.name?{count:1}:null);
 assert.equal(finder.select(entries,{q:"西神戸",mode:"product"}).length,0);
 assert.equal(finder.select(entries,{q:"未知の商品",mode:"product"}).length,0);
});
test("respect robots changes, rotation, access holds, and per-shop intervals",async()=>{
 const at=Date.UTC(2026,11,26),calls=[];
 const batch=rows.slice(0,12);
 const get=async url=>{
   calls.push(url);
   if(url.endsWith("robots.txt"))return {body:"User-agent: *\nSitemap: https://example.org/map"};
   return {body:html(rows.find(r=>r.url===url)),response:{headers:new Headers()}};
 };
 let state;
 for(let i=0;i<4;i++)state=await counts.check(batch,state,{},get,at+hour*i/4);
 assert.equal(new Set(calls).size,13);
 assert.equal(calls.length,13);
 assert.equal(state.stores[west.url].size,20);
 assert.doesNotMatch(JSON.stringify(state),/item_details|product_code|説明文/);
 await counts.check(batch,state,{[west.url]:{accessHold:true}},get,at+2*hour);
 assert.equal(calls.length,13);
 const deny=await counts.check(batch,undefined,{},async()=>({body:"User-agent: *\nDisallow: /others/"}),at);
 assert.equal(deny.policy.allow,false);
 const hold=await counts.check(batch,state,{},async()=>({errorCode:"HTTP_403",accessHold:true}),at+2*hour);
 assert.equal(Object.values(hold.stores).filter(r=>r.accessHold).length,1);
});
test("regional names use the original branch and timestamp, remain private and are searchable",async()=>{
 const at=Date.UTC(2026,11,29);
 for(const row of rows){
  const before=counts.compare({},counts.sample(row,html(row)),at-25*hour);
  const state={policy:{at,allow:true},stores:{[row.url]:{...before,name:row.name,attempt:at-2*hour,success:at-hour}}};
  const get=async url=>({body:html(row,1).replaceAll("説明文","<p>在庫：〇</p>試験用チャーム<p>300円(税込)</p>"),
   response:{ok:true,url,headers:new Headers()}});
  const items=[];
  const data=await counts.check([row],state,{},get,at,items);
  assert.doesNotMatch(JSON.stringify(data),/試験用|product_code/);
  assert.equal(items.length,1);
  const [event]=items;
  assert.equal(event.name,"試験用チャーム");
  assert.equal(event.store,row.name);
  assert.equal(event.inventory,row.url);
  assert.ok(event.url.endsWith("product_code=1020"));
  const later=[];
  await counts.check([row],data,{},get,at+hour,later);
  assert.deepEqual(later,items);
  const cards=require("../store-card-gachas.js"),feed={schemaVersion:1,lastComparedAt:event.detectedAt,events:items};
  const shops=new Map([[row.name,row.url]]);
  const grouped=cards.byStore(feed,at,shops);
  assert.equal(grouped.get(row.name)[0].name,event.name);
  assert.equal(cards.byStore(feed,at+8*hour,shops).size,0);
  assert.equal(cards.byStore(feed,at,new Map([[row.name,row.url+"other"]])).size,0);
  const f=require("../finder-core.js"),c=require("./regional-catalog.cjs");
  const part=[...c.split(c.directory()).values()].find(p=>p.stores.some(s=>s.name===row.name));
  if(part){
    const entries=f.index(part,grouped,()=>({count:1}));
    assert.equal(f.select(entries,{mode:"product",q:"ちゃーむ"})[0].store.name,row.name);
  }
 }
});

test("new prefectures use separate slots, with identical hour and host holds",async()=>{
 const at=Date.UTC(2026,11,29),seen=new Set();
 let state;
 for(let i=0;i<4;i++){
   const cycle=[];
   state=await counts.check(rows,state,{},async url=>{
     if(url.endsWith("/robots.txt"))return {body:"User-agent: *"};
     const row=rows.find(r=>r.url===url);
     assert.ok(!seen.has(url));seen.add(url);cycle.push(row);
     return {body:html(row),response:{headers:new Headers()}};
   },at+i*hour/4);
   assert.equal(cycle.filter(s=>s.expansion).length,2);
   assert.equal(cycle.filter(s=>!s.expansion).length,3);
 }
 assert.equal(seen.size,20);
 assert.ok(Object.values(state.stores).every(s=>!s.events.length));
 const denied=async()=>{throw Error("unexpected fetch");};
 await counts.check(rows,state,{},denied,at+hour-1);
 await counts.check(rows,state,{[west.url]:{accessHold:true}},denied,at+hour);
});
