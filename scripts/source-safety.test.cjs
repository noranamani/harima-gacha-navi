"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {targets,readRegister,fromResponse}=require("./approved-sources.cjs");
const {uniqueEvents,build}=require("./build-product-link-diff.cjs");
const {withCapture,updateApprovedProducts}=require("./official-product-links.cjs");
const {collect}=require("./collect-official-product-links.cjs");
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync("stores.js","utf8"),ctx,{timeout:1000});
const legacy=Array.from(ctx.window.HARIMA_STORES);
const approval=require("../data/product-links-input.json");
const shop=legacy.find(s=>s.inventory);
const item=id=>({name:"商品"+id,url:"https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/item/item_details.html?product_code="+id});
const now=Date.parse("2026-12-18T00:00:00Z"),hour=3600000;
const time=age=>new Date(now-age).toISOString();

test("legacy register: exact 29 requests, 8 opted-in inventories, no extra source via catalog or input",async()=>{
 const pins=readRegister(),t=targets(legacy,approval);
 assert.equal(pins.length,32);
 assert.equal(t.size,29);
 assert.equal([...t.values()].filter(s=>s.captureProducts).length,8);
 assert.deepEqual([...t.keys()].sort(),pins.filter(p=>p.mode!=="link").map(p=>p.url).sort());
 for(const row of pins){
   const s=legacy.find(s=>s.name===row.legacyName);
   assert.ok(s,"pin must match a catalog entry");
   assert.equal(row.url,s.inventory||s.official);
   assert.equal(row.mode==="bandai",!!s.inventory);
 }
 const west=legacy.find(s=>s.official.endsWith("/sc_nishikobe/"));
 const unapproved={...west,inventory:west.official+"item/"};
 const forged={...approval,stores:[...approval.stores,unapproved]};
 const other={...shop,inventory:unapproved.inventory,official:west.official};
 assert.equal(targets([unapproved,other],forged).size,0);
 assert.equal(targets([shop],{...approval,publicationApproved:false}).get(shop.inventory).captureProducts,false);
 assert.throws(()=>targets(legacy,approval,[...pins,pins[0]]),/AMBIGUOUS/);
 let ua="",calls=0;
 await collect(forged,[unapproved,other,shop],async(url,opts)=>{
   calls++;ua=opts.headers["User-Agent"];return {ok:false};
 },async()=>{});
 assert.equal(calls,1);
 assert.match(ua,/harima-gacha-navi\.pages\.dev/);assert.doesNotMatch(ua,/non-commercial/i);
 assert.ok(![...t.keys()].some(u=>u.includes("x.com/")||u.includes("twitter.com/")));
});
test("single response adapter rejects redirects, oversized bodies, errors and wrong stores",()=>{
 const url=shop.inventory,response={url,ok:true},html='<a href="'+item(1).url+'">商品1</a>';
 assert.equal(fromResponse(url,response,html).length,1);
 for(const extra of [{redirected:true},{ok:false},{url:url+"x"}])
   assert.deepEqual(fromResponse(url,{...response,...extra},html),[]);
 assert.deepEqual(fromResponse(url,response,html+" ".repeat(600000)),[]);
});
test("8h window outranks 200 cap across shops, including timezone offsets and repeated records",()=>{
 const events=Array.from({length:310},(_,i)=>({store:"店"+i%8,...item(i),detectedAt:time(i*1000)}));
 const edge={store:"店X",...item(500),detectedAt:time(8*hour-1)};
 const out=uniqueEvents([...events,...events,edge,{...edge,...item(501),detectedAt:time(8*hour)},
   {...edge,...item(502),detectedAt:"2026-12-18T01:01:00+09:00"}],now);
 assert.equal(out.length,312);
 assert.deepEqual(out.at(-1),edge);
 assert.equal(uniqueEvents(out,now+8*hour).length,200);
});
test("independent verified first baseline and 24h warmup do not suppress an established shop",()=>{
 const shops=["A","B"].map(name=>({name,items:[1,2,3].map(item)}));
 const storeMap=new Map(shops.map(s=>[s.name,{inventory:shop.inventory}]));
 const previous={schemaVersion:1,stores:shops.slice(0,1)},observed={...previous,startedAt:time(50*hour)};
 function run(prior,delta,id){
   const stores=shops.map(s=>({...s,items:[...s.items,item(id)]}));
   const input=withCapture({config:{schemaVersion:1,publicationApproved:true,stores},verifiedStores:["A","B"]},time(-delta));
   return build({input,previous:prior.snapshot,observed:prior.observed,history:prior.history,storeMap,now:new Date(now+delta)});
 }
 const a=run({snapshot:previous,observed},0,4);
 assert.deepEqual(a.history.events.map(e=>e.store),["A"]);
 assert.equal(a.diff.stores[1].initialBaseline,true);
 const b=run(a,24*hour-1,5);
 assert.equal(b.diff.stores[1].added.length,0);
 const c=run(b,24*hour,6);
 assert.equal(c.diff.stores[1].added.length,1);
 assert.equal(run(c,25*hour,4).addedCount,0);
 assert.throws(()=>run({...a,observed},26*hour,7),/MISSING/);
});
test("one full ledger retains its sample and identities while another shop proceeds",()=>{
 const stores=["full","live"].map(name=>({name,items:[1,2,3].map(item)}));
 const ledger={stores:[{name:"full",items:Array.from({length:4000},(_,i)=>item(i))}]};
 const result=updateApprovedProducts({schemaVersion:1,publicationApproved:true,stores},
   new Map(stores.map(s=>[s.name,[1,2,4001].map(item)])),ledger);
 assert.deepEqual(result.verifiedStores,["live"]);
 assert.equal(result.config.stores[0],stores[0]);
 assert.equal(ledger.stores[0].items.length,4000);
});
