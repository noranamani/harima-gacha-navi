"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {catalog,directory,geography,route,split}=require("./regional-catalog.cjs");
const {manual,catalogItem,applyBatch,review,candidates}=require("./source-events.cjs");
const {plan,settle}=require("./source-budget.cjs");
const finder=require("../finder-core.js");
const {partition}=require("./regional-history.cjs");
const {output}=require("./regional-output.cjs");
const shops=directory(),legacy=shops.filter(s=>s.legacy),geo=geography();
const storeMap=new Map(shops.map(s=>[s.id,s]));
const now=Date.parse("2026-12-18T01:00:00Z"),hour=3600000;
const at=d=>new Date(now+d).toISOString();
test("one public catalog per populated prefecture, no withheld sources or unverified regions",()=>{
  const built=output(shops);
  assert.deepEqual([...built.files.keys()],["catalog/28.json","catalog/27.json","catalog/26.json"]);
  const part=JSON.parse(built.files.get("catalog/28.json"));
  assert.equal(part.stores.length,45);
  const all=[...built.files.values()].flatMap(raw=>finder.index(JSON.parse(raw)));
  assert.equal(all.length,shops.length);
  assert.equal(finder.select(all,{pref:"27",mode:"monitored"}).length,5);
  assert.equal(finder.select(all,{pref:"26",mode:"monitored"}).length,3);
  assert.equal(finder.select(all,{area:"27100"}).length,2);
  assert.equal(finder.select(all,{area:"26100"}).length,2);
  assert.equal(finder.select(all,{q:"福知山"}).length,1);
  assert.doesNotMatch(built.guides,/新温泉町/);
  assert.ok(built.guides.includes("/city/kobe-nishi/"));
  assert.equal(part.stores.filter(s=>s.inventory).length,8);
  assert.equal(part.stores.filter(s=>s.legacy&&s.official).length,0);
  assert.throws(()=>output([]),/EMPTY/);
});
test("existing weekly bundle never enrols the regional directory or sends posts",t=>{
  const fs=require("node:fs"),path=require("node:path");
  const root=require("./cloudflare-test-root.cjs").testRoot(t);
  const run=()=>require("node:child_process").execFileSync(process.execPath,["scripts/build-note-weekly.cjs"],{cwd:root});
  const manifest=()=>JSON.parse(fs.readFileSync(path.join(root,"note/latest/manifest.json"),"utf8"));
  run();assert.equal(manifest().status,"skip");
  run();assert.equal(manifest().status,"skip");
  const snapshot=JSON.parse(fs.readFileSync(path.join(root,"note/store-snapshot.json"),"utf8"));
  for(const s of shops.filter(s=>!s.legacy))assert.ok(!Object.values(snapshot).some(v=>v.name===s.name));
});
test("prefecture/district partition preserves seen and all fresh events without changing v1",()=>{
  const observed=require("../data/product-links-observed.json"),history=require("../data/product-links-history.json");
  const before=JSON.stringify([history,observed]);
  const parts=partition(shops,history,observed,Date.parse(history.lastComparedAt));
  assert.equal([...parts.values()].reduce((n,p)=>n+p.known.size,0),8);
  assert.equal(JSON.stringify([history,observed]),before);
  const a=legacy[1],b=legacy[3],items=Array.from({length:330},(_,i)=>({name:"商品"+i,
    url:"https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/item/item_details.html?product_code="+i}));
  const ledger={schemaVersion:1,stores:[a,b].map(s=>({name:s.name,items}))};
  const events=[a,b].flatMap(s=>items.map(i=>({...i,store:s.name,inventory:s.inventory,detectedAt:at(-1)})));
  const batch={schemaVersion:1,lastComparedAt:at(0),events:[...events,events[0],{...events[0],inventory:b.inventory}]};
  const result=partition(shops,batch,ledger,now);
  assert.equal(result.size,2);
  for(const p of result.values()){
    assert.equal(p.events.length,330);
    assert.equal(p.events[0].productId,"bandai-0");
    assert.equal(p.known.get(p.events[0].storeId).size,330);
  }
  assert.equal(partition([{...a,closed:true},b],batch,ledger,now).size,1);
  const hashed={schemaVersion:2,stores:ledger.stores.map(s=>({name:s.name,items:s.items.map(i=>require("./official-product-links.cjs").productIdentity(i.url))}))};
  assert.deepEqual(partition(shops,batch,hashed,now),result);
});
test("legacy owner-candidate additions neither block the build nor silently enrol new sources",()=>{
  const ctx={window:{}};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("stores.js","utf8"),ctx,{timeout:1000});
  const next=[...ctx.window.HARIMA_STORES,{name:"模擬の新店",official:"https://example.invalid/new/"}];
  assert.equal(catalog(next).length,shops.length);
  assert.deepEqual([...require("./approved-sources.cjs").targets(next,{}).keys()].length,24);
  assert.equal(catalog(next,[{id:"hg-7900",status:"closed"},{id:"hg-7901",status:"pending"}]).length,32);
  assert.throws(()=>catalog(next,[{id:"hg-7902",status:"open"}]),/APPROVAL/);
});
test("47 prefectures, 41 municipalities, nine Kobe wards, 10 districts and eight existing routes",()=>{
  assert.equal(geo.prefs.size,47);
  for(let i=1;i<=47;i++)assert(geo.prefs.has(String(i).padStart(2,"0")));
  const rows=[...geo.areas.values()].filter(s=>s.id.startsWith("28"));
  assert.equal(rows.filter(a=>!a.parent).length,41);
  assert.equal(rows.filter(a=>a.parent==="28100").length,9);
  assert.equal(rows.filter(a=>a.slug).length,8);
  assert.equal(new Set(rows.map(a=>a.district)).size,10);
  assert.equal(new Set(rows.map(route)).size,50);
  assert.equal(route(geo.areas.get("28111")),"/city/kobe-nishi/");
  assert.equal(route(geo.areas.get("28207")),"/finder?area=28207");
  assert.equal(geo.areas.get("28586").district,"但馬");
  assert.equal(legacy.length,32);
  for(const s of legacy)assert.equal(finder.key(s),s.name);
});
test("same city names in different prefectures stay distinct, no unpublished areas generated",()=>{
  const mock=geography({prefectures:[...geo.prefs.values()],chains:geo.chains,areas:[
    ...geo.areas.values(),{id:"27381",district:"南河内",name:"太子町"}]});
  const extra={...legacy[8],area:"27381",name:"模擬店舗",legacy:false,id:"hg-9999"};
  const parts=split([...legacy,extra],mock);
  assert.equal(parts.size,2);
  assert.equal(Object.keys(parts.get("28").areas).length,8);
  const both=[...parts.values()].flatMap(p=>finder.index(p));
  assert.equal(finder.select(both,{q:"太子町",pref:"27"})[0].store.id,extra.id);
  assert.equal(finder.select(both,{area:"28464"}).length,1);
  assert.equal(finder.key(extra),extra.id);
  assert.throws(()=>split([extra,extra],mock),/PART/);
});
test("full width, kana, product, area, X, favorite and chain filters can combine",()=>{
  const p=split(legacy).get("28");
  const a=legacy[1],b=legacy[2];
  const product={name:"カプセル ABC",detectedAt:at(-1)};
  const by=new Map([[a.name,[product,{name:"星のチャーム"}]],[b.name,[product]]]);
  const idx=finder.index(p,by),search=f=>finder.select(idx,f,k=>k===a.name);
  assert.equal(search({q:"姫路 かぷせる ＡＢＣ",favorite:true,chain:"bandai",area:"28201"})[0].items.length,1);
  assert.equal(search({mode:"product",q:"ｶﾌﾟｾﾙ"}).length,1);
  assert.equal(search({mode:"product",q:"ABC 星"}).length,0);
  assert.equal(search({mode:"social"}).length,16);
  assert.equal(search({mode:"directory"}).length,23);
  assert.equal(search({mode:"monitored"}).length,9);
  assert.equal(search({area:"28100"}).length,4);
  assert.equal(search({district:"西播磨"}).length,2);
  assert.equal(search({q:"<img src=x>"}).length,0);
});
const sample={storeId:legacy[1].id,chain:"bandai",kind:"arrival",product:"試験商品",publishedAt:at(-500),
  detectedAt:at(-100),url:legacy[1].x+"/status/123",revision:1};
const parse=r=>manual(r,storeMap,now);
test("Hyogo covers ten districts and keeps local guides out of automatic checks",()=>{
  const part=split(shops).get("28"),all=finder.index(part);
  const areas=Object.values(part.areas);
  assert.equal(shops.length,53);
  assert.equal(areas.length,21);
  assert.equal(new Set(areas.map(a=>a.parent||a.id)).size,18);
  assert.equal(new Set(areas.map(a=>a.district)).size,10);
  assert.equal(part.parents["28100"].name,"神戸市");
  assert.equal(finder.select(all,{area:"28100"}).length,7);
  assert.equal(finder.select(all,{area:"28110"}).length,1);
  assert.equal(finder.select(all,{mode:"monitored"}).length,20);
  assert.equal(finder.select(all,{mode:"social"}).length,26);
  assert.equal(finder.select(all,{mode:"catalog"}).length,20);
  assert.equal(shops.filter(s=>s.instagram).length,4);
  assert.equal(shops.filter(s=>s.x).length,31);
  assert.equal(shops.filter(s=>s.sharedX).length,2);
  assert.equal(shops.filter(s=>s.brandX).length,1);
  for(const s of shops.filter(s=>!s.legacy)){
    assert.ok(s.sourceId==="link-"+s.id&&!s.inventory&&s.checked&&s.official);
    if(s.chain==="local"){
      assert.ok(!s.itemGuide&&!s.countCheck&&s.area.startsWith("28"));
      continue;
    }
    assert.equal(s.itemGuide,s.official+"item/");
    assert.equal(require("../store-card-gachas.js").safeInventoryUrl(s.itemGuide),true);
    assert.equal(finder.key(s),s.id);
  }
  for(const s of shops.filter(s=>s.sharedX||s.brandX)){
    assert.throws(()=>parse({...sample,storeId:s.id,chain:s.chain,url:(s.sharedX||s.brandX)+"/status/123"}),/ACCOUNT/);
  }
  const west=storeMap.get("hg-0029");
  assert.ok(!west.inventory&&west.itemGuide.endsWith("/sc_nishikobe/item/")&&west.x);
  assert.equal(finder.select(all,{mode:"monitored",q:"西神戸"}).length,1);
  const ctx={window:{}};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("stores.js","utf8"),ctx,{timeout:1000});
  const current=ctx.window.HARIMA_STORES;
  const t=require("./approved-sources.cjs").targets([...current,...shops.filter(s=>!s.legacy)],
    {publicationApproved:true,stores:shops});
  assert.equal(t.size,24);
  assert.equal([...t.values()].filter(s=>s.captureProducts).length,8);
  assert.ok(!t.has(west.itemGuide));
});
test("no directory entry can confer product approval or overwrite a verified account",()=>{
  const ctx={window:{}};
  require("node:vm").runInNewContext(require("node:fs").readFileSync("stores.js","utf8"),ctx,{timeout:1000});
  const list=ctx.window.HARIMA_STORES,links=require("../config/regional-links.json");
  const profiles=require("../config/official-profiles.json"),first=links[0];
  for(const change of [{id:"hg-0002"},{area:"28201"},{automatic:true},{inventory:first.official+"item/"},
    {mode:"bandai"},{official:first.official+"?x=1"},{x:sample.url},{review:"pending"},
    {itemGuide:links[1].itemGuide},{checked:"2026-02-31"},{checked:"2026-12-19"},{evidence:first.official},{x:profiles[0].x}]){
    assert.throws(()=>catalog(list,[{...first,...change}],now),/CATALOG/);
  }
  const mutate=(id,change)=>catalog(list,[],now,profiles.map(p=>p.id===id?{...p,...change}:p));
  for(const change of [{x:profiles[0].x},{itemGuide:first.official+"item/"},{source:first.official}])
    assert.throws(()=>mutate("hg-0029",change),/PROFILE_BINDING|ITEM_GUIDE/);
  assert.throws(()=>mutate("hg-0021",{sharedX:"https://x.com/other"}),/SHARED_ACCOUNT/);
  assert.throws(()=>mutate("hg-0006",{instagram:"https://www.instagram.com.evil.invalid/example/"}),/INSTAGRAM/);
  assert.throws(()=>catalog(list,[first,{...first,id:"hg-6001",name:first.name+"別名"}],now),/SOURCE/);
  assert.equal(catalog(list,[{...first,status:"closed"}],now).length,32);
});
test("manual review is offline and rejects account confusion, future evidence and copied fields",()=>{
  const e=parse(sample);
  assert.equal(e.publicationApproved,false);
  assert.equal(e.scope,"store");
  assert.equal(parse({...sample,url:sample.url.replace("x.com","twitter.com")}).id,e.id);
  for(const changes of [{storeId:legacy[0].id},{chain:"palo"},{kind:"product"},{kind:"listing"},
    {url:sample.url+"?s=1"},{url:sample.url.replace("x.com","x.com.example.org")},
    {url:sample.url.replace("https:","http:")},{detectedAt:at(1)},{publishedAt:at(1)},
    {postText:"原文"},{image:"画像"},{product:"<script>"},{kind:"event"},{kind:"unknown"}])
    assert.throws(()=>parse({...sample,...changes}));
});
test("revision, duplicate, tombstone, closure, restock and sold-out are not new listings",()=>{
  const first=applyBatch(new Map(),[sample,sample],parse);
  assert.equal(first.size,1);
  const corrected=applyBatch(first,[{...sample,kind:"restock",revision:2}],parse);
  assert.equal(review(corrected,storeMap,now).stores.get(sample.storeId)[0].kind,"restock");
  assert.throws(()=>applyBatch(first,[{...sample,product:"訂正"}],parse),/CONFLICT/);
  const second=applyBatch(corrected,[{...sample,url:sample.url+"4",publishedAt:at(-50),detectedAt:at(-10),kind:"soldout"}],parse);
  assert.deepEqual(review(second,storeMap,now).stores.get(sample.storeId).map(e=>e.kind),["soldout"]);
  assert.equal(review(first,storeMap,now+8*hour-100).stores.size,0);
  const closed=new Map([[sample.storeId,{...legacy[1],closed:true}]]);
  assert.equal(review(first,closed,now).stores.size,0);
  const removed=applyBatch(corrected,[{...sample,deleted:true,revision:3},sample],parse);
  assert.equal(review(removed,storeMap,now).stores.size,0);
  assert.equal(review(first,storeMap,now).stores.size,1);
});
test("PALO and gashacoco chain facts stay out of store arrivals; scheduled notices expire separately",()=>{
  const {storeId,...base}=sample;
  const palo={...base,category:"capsule",kind:"product",chain:"palo",url:"https://www.fantasy.co.jp/prize/123/"};
  const coco={...palo,chain:"gashacoco",url:"https://gashacoco.jp/items/123",kind:"release",startsAt:at(48*hour)};
  const rows=applyBatch(new Map(),[palo,coco],r=>catalogItem(r,now));
  assert.equal(review(rows,storeMap,now).stores.size,0);
  assert.equal(review(rows,storeMap,now).chains.size,1);
  assert.equal(review(rows,storeMap,now+9*hour).schedule.length,1);
  assert.equal(review(rows,storeMap,now+48*hour).schedule.length,0);
  for(const change of [{category:"crane"},{category:null},{storeId:"hg-0023"},{kind:"arrival"},
     {url:coco.url},{url:palo.url+"?type=all"}])assert.throws(()=>catalogItem({...palo,...change},now));
  for(const kind of ["opening","event","notice"]){
    const e=parse({...sample,kind,product:undefined,...(kind!=="notice"?{startsAt:at(hour)}:{})});
    assert.equal(e.kind,kind);
  }
});
const source={id:"mock",url:"https://shop.invalid/a",origin:"https://shop.invalid",enabled:true,
  commercial:true,storage:true,robotsChecked:true,allowFetch:true,allowPublish:true,scope:"chain",
  evidence:"simulation only",reviewedAt:at(-1),reviewBy:at(24*hour),interval:60,gap:1500};
const budget={requests:4,perOrigin:2,windowMs:120000};
test("corrections preserve first detection, support reversed inputs and never replay removed posts",()=>{
  const old={...sample,publishedAt:at(-10*hour),detectedAt:at(-8*hour)};
  const fix={...old,revision:2,product:"訂正版",detectedAt:at(-1)};
  const first=applyBatch(new Map(),[old],parse);
  const revised=applyBatch(first,[fix],parse);
  assert.equal(review(revised,storeMap,now).stores.size,0);
  assert.equal([...revised.values()][0].detectedAt,old.detectedAt);
  assert.equal([...revised.values()][0].revisedAt,fix.detectedAt);
  assert.deepEqual(applyBatch(new Map(),[fix,old,fix],parse),revised);
  assert.deepEqual(applyBatch(revised,[old,fix],parse),revised);
  assert.throws(()=>applyBatch(new Map(),[fix],parse),/BASELINE/);
  assert.throws(()=>applyBatch(revised,[{...fix,revision:3,detectedAt:at(-2)}],parse),/ORDER/);
  const removed=applyBatch(revised,[{...fix,revision:3,deleted:true}],parse);
  assert.throws(()=>applyBatch(removed,[{...fix,revision:4}],parse),/DELETED/);
});
test("one offline review file separates official profile facts, two chains and schedules",()=>{
  const {storeId,chain,...auto}=sample;
  const item={...auto,kind:"product",category:"capsule",url:"https://www.fantasy.co.jp/prize/123/",chain:"palo"};
  const coco={...item,chain:"gashacoco",url:"https://gashacoco.jp/items/123"};
  const event={...coco,url:coco.url+"1",kind:"release",startsAt:at(hour)};
  const result=candidates([auto,auto,item,coco,event],storeMap,now);
  assert.deepEqual(result.counts,{inputs:5,unique:4});
  assert.equal(result.reviewOnly,true);
  assert.equal(result.stores[storeId][0].chain,chain);
  assert.equal(result.stores[storeId].length,1);
  assert.equal(result.chains.palo[0].storeId,null);
  assert.equal(result.chains.gashacoco.length,1);
  assert.equal(result.scheduled.length,1);
  for(const entry of [...Object.values(result.chains).flat(),...result.stores[storeId],...result.scheduled])
    assert.equal(entry.publicationApproved,false);
  assert.throws(()=>candidates([{...item,storeId}],storeMap,now));
  assert.throws(()=>candidates([{...auto,url:storeMap.get("hg-0021").sharedX+"/status/123"}],storeMap,now),/ACCOUNT/);
  assert.throws(()=>candidates([auto,{...auto,url:legacy[0].x+"/status/123"}],storeMap,now),/ACCOUNT/);
  assert.throws(()=>candidates([{...auto,storeId:legacy[0].id}],storeMap,now),/ACCOUNT/);
  assert.throws(()=>candidates([{...auto,storeId,chain:"palo"}],storeMap,now),/BINDING/);
});
test("malformed sources and incomplete approval windows cannot break or replace healthy slots",()=>{
  const bad={...source,url:"https://x.com./profile",origin:"https://x.com.",id:"alias"};
  const short={...source,id:"short",url:source.url+"1",reviewBy:at(11000)};
  const result=plan([null,{},42,source,bad,short],new Map(),now,budget);
  assert.deepEqual(result.slots.map(v=>v.source.id),["mock"]);
  assert.equal(result.invalid,3);
  assert.equal(result.deferred,0);
  const duplicate={...source,id:"unapproved",commercial:false};
  assert.equal(plan([source,duplicate],new Map(),now,budget).slots.length,0);
  assert.equal(plan([duplicate,source],new Map(),now,budget).slots.length,0);
  for(const change of [{reviewBy:"2027-02-31T00:00:00Z"},{reviewedAt:"2026-12-10"},
    {reviewBy:at(12000)},{url:source.url+"#"}]){
    assert.equal(plan([{...source,...change}],new Map(),now,budget).slots.length,0);
  }
});
test("unknown rights, expiry and duplicate feed conflicts fail closed",()=>{
  for(const change of [{enabled:false},{evidence:""},{allowFetch:false},{allowPublish:false},
    {robotsChecked:false},{reviewBy:at(0)},{storage:false},{commercial:false},{interval:15},
    {url:"https://x.com/account",origin:"https://x.com"}])
    assert.equal(plan([{...source,...change}],new Map(),now,budget).slots.length,0);
  assert.equal(plan([source,{...source,id:"other"}],new Map(),now,budget).slots.length,0);
  assert.equal(plan([source,{...source,url:source.url+"2"}],new Map(),now,budget).slots.length,0);
});
test("a day of duplicate subscribers consumes one request per unique feed each hour including 304",()=>{
  const {simulateDay}=require("./regional-load.cjs");
  const day=simulateDay([source,source],now,budget);
  assert.deepEqual(day,{calls24h:24,reused304:23,lastFirstMin:0,maxGapMin:60});
});
test("shared lists, budget and pacing, ETag/Last-Modified reuse and isolated backoff",()=>{
  const peers=[1,2,3].map(n=>({...source,id:"s"+n,url:source.url+n}));
  const other={...source,id:"z",origin:"https://other.invalid",url:"https://other.invalid/x"};
  const {slots,deferred}=plan([source,source,...peers,other],new Map(),now,budget);
  assert.equal(slots.length,3);assert.equal(deferred,2);
  assert.equal(slots[1].at-slots[0].at,1500);
  assert.equal(slots[2].at,now);
  const slot=slots[0],id=slot.source.id,url=slot.source.url;
  const ok=settle(slot,null,{url,status:200,etag:"v1",modified:"d",body:["A"]},v=>v);
  const cache=new Map([[id,ok]]);
  assert.equal(plan([slot.source],cache,now+hour-budget.windowMs,budget).slots.length,0);
  assert.equal(plan([slot.source],cache,now+hour-1,budget).slots[0].at,now+hour);
  const next=plan([slot.source],cache,now+hour,budget).slots[0];
  assert.deepEqual(next.headers,{"If-None-Match":"v1","If-Modified-Since":"d"});
  assert.equal(settle(next,ok,{url,status:304}).changed,false);
  for(const bad of [{url,status:429},{url,status:200,body:[]},{url,status:200,redirected:true},{url,status:503},{}]){
    const failed=settle(next,ok,bad,v=>v);
    assert.deepEqual(failed.value,["A"]);assert.equal(failed.success,now);
    assert.equal(failed.next,now+3*hour);
    const recovered=settle({...next,at:failed.next},failed,{url,status:200,body:["B"]},v=>v);
    assert.equal(recovered.changed,true);assert.equal(recovered.failures,0);
  }
});
test("staggered peers keep a full hour between requests without missing the next tick",()=>{
  const {simulateDay}=require("./regional-load.cjs");
  const peer={...source,id:"peer",url:source.url+"2"};
  const day=simulateDay([source,peer],now,budget);
  assert.equal(day.calls24h,48);
  assert.equal(day.maxGapMin,60);
  const timeOffset=budget.windowMs-12000;
  const cache=new Map([[source.id,{url:source.url,value:["x"],next:now+timeOffset}]]);
  const requests=plan([source,peer],cache,now,budget).slots;
  assert.deepEqual(requests.map(r=>r.at),[now,now+timeOffset]);
  assert.equal(plan([{...source,reviewBy:at(timeOffset+12000)}],cache,now,budget).slots.length,0);
  const strict=plan([source,{...peer,gap:5250}],new Map(),now,budget).slots;
  assert.equal(strict[1].at-strict[0].at,5250);
});
