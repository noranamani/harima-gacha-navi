"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {select,evidence}=require("../product-updates.js");
const {inventoryDirectory}=require("./cloudflare-city-seo.cjs");
const {collect}=require("./collect-official-product-links.cjs");
const cards=require("../store-card-gachas.js");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {execFileSync}=require("node:child_process");
const now=Date.parse("2026-12-14T01:00:00.000Z"),hour=3600000;
const at=ms=>new Date(now+ms).toISOString();
const base="https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/";
const stores=["店A","店B","非対象店"].map((name,i)=>({name,official:base+"store/s"+i+"/",inventory:base+"store/s"+i+"/item/"}));
const shops=new Map(stores.slice(0,2).map(s=>[s.name,s.inventory]));
const registry=stores.map((s,i)=>({id:"hg-000"+i,legacyName:s.name,mode:"bandai",url:s.inventory}));
const url=id=>base+"item/item_details.html?product_code="+id;
const item=n=>({name:"商品"+n,url:url(n)});
const config={schemaVersion:1,publicationApproved:true,stores:stores.slice(0,2).map(s=>({
 name:s.name,items:[1,2,3,4,5].map(item)
}))};
const data={schemaVersion:1,lastComparedAt:at(0),coverage:{checkedAt:at(-1000),
 monitoredCount:2,verifiedStores:[...shops.keys()]}};

test("a stale, partial or legacy feed cannot mean no verified new links",()=>{
 assert.equal(evidence(data,shops,now).limited,false);
 assert.equal(evidence(data,shops,now+hour-1001).limited,false);
 assert.match(evidence(data,shops,now+hour-1000).message,/遅れ/);
 for(const change of [{verifiedStores:["店A"]},{verifiedStores:[]},
  {verifiedStores:["店A","店A"]},{checkedAt:at(1)},{monitoredCount:1}]){
  assert.ok(evidence({...data,coverage:{...data.coverage,...change}},shops,now).limited);
 }
 assert.ok(evidence({lastComparedAt:at(0)},shops,now).limited);
 assert.ok(evidence({...data,lastComparedAt:at(1)},shops,now).limited);
});
test("history is deduplicated and bound to the correct shop and the last eight hours",()=>{
 const e={store:"店A",inventory:shops.get("店A"),...item(11),detectedAt:at(-1)};
 const events=[e,e,{...e,...item(12),detectedAt:at(-8*hour)},
  {...e,...item(13),detectedAt:at(1)},{...e,...item(14),inventory:shops.get("店B")},
  {...e,...item(15),store:"非対象店"},{...e,url:url(16)+"&redirect=1"},
  {...e,url:url(17).replace("https://","https://bad@")},
  {...e,...item(18),name:"<b>商品</b>"},{...e,...item(19),detectedAt:at(-8*hour+1)}];
 const input={...data,events};
 assert.deepEqual(select(input,shops,cards,now).map(p=>p.name),["商品11","商品19"]);
 assert.deepEqual(select(input,shops,cards,now+8*hour),[]);
});
test("directory only shows approved name/official-store pairs even without a feed",()=>{
 const groups=new Map([["姫路市",stores]]);
 const html=inventoryDirectory(groups,config);
 assert.equal((html.match(/data-product-shop=/g)||[]).length,2);
 assert.deepEqual([...html.matchAll(/id="(shop-\d+)"/g)].map(m=>m[1]),["shop-1","shop-2"]);
 assert.equal(html.split('href="index.html?city='+encodeURIComponent("姫路市")+'#store-heading"').length-1,2);
 const escaped=inventoryDirectory(new Map([['A&B" #',stores]]),config);
 assert.ok(escaped.includes('city=A%26B%22%20%23#store-heading'));
 assert.ok(!escaped.includes('A&B" #'));
 assert.ok(!html.includes("非対象店")&&!html.includes("商品1"));
 assert.equal(inventoryDirectory(groups,{...config,publicationApproved:false}),"");
 const bad=new Map([["姫路市",[{...stores[0],inventory:stores[1].inventory},stores[1]]]]);
 assert.throws(()=>inventoryDirectory(bad,config),/MISMATCH/);
});
test("manual capture is approval-limited and isolates failures without skipping the pause",async()=>{
 const calls=[],delays=[];
 const req=async(u,options)=>{
  calls.push(u);assert.equal(options.redirect,"error");
  if(u===shops.get("店A"))throw Error("timeout");
  return {ok:true,url:u,text:async()=>[1,2,6].map(n=>'<a href="'+url(n)+'">商品'+n+'</a>').join("")};
 };
 const next=await collect(config,stores,req,async ms=>delays.push(ms),registry);
 assert.deepEqual(calls,[...shops.values()]);
 assert.deepEqual(delays,[1200,1200]);
 assert.deepEqual(next.capture.verifiedStores,["店B"]);
 assert.deepEqual(next.stores[0].items,config.stores[0].items);
 assert.deepEqual(next.stores[1].items,[1,2,6].map(item));
 await assert.rejects(collect({...config,publicationApproved:false},stores,req,async()=>{}),/NOT_APPROVED/);
 assert.equal(calls.length,2);
});

test("scheduled capture through diff: one shop fails, rerun is a duplicate, recovery is not",()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"gacha-capture-"));
 const run=(script,prelude="")=>execFileSync(process.execPath,["-e",
   prelude+"require("+JSON.stringify(path.join(__dirname,script))+")"],{cwd:temp,timeout:10000});
 const file=key=>path.join(temp,"data","product-links-"+key+".json");
 const read=key=>JSON.parse(fs.readFileSync(file(key),"utf8"));
 try{
  fs.mkdirSync(path.join(temp,"data"));
  fs.mkdirSync(path.join(temp,"config"));
  fs.writeFileSync(path.join(temp,"config","source-register.json"),JSON.stringify(registry));
  fs.writeFileSync(path.join(temp,"stores.js"),"window.HARIMA_STORES="+JSON.stringify(stores.slice(0,2))+";");
  fs.writeFileSync(file("input"),JSON.stringify(config));
  const previous={schemaVersion:1,updatedAt:at(-hour),stores:config.stores};
  fs.writeFileSync(file("snapshot"),JSON.stringify(previous));
  fs.writeFileSync(file("observed"),JSON.stringify({...previous,startedAt:"2020-01-01T00:00:00.000Z"}));
  const capture=recovered=>{
   const mock='const timer=setTimeout;global.setTimeout=(fn,ms)=>timer(fn,ms===400?0:ms);'+
    'global.fetch=async u=>{const first=u.includes("/s0/");if(first&&!'+recovered+')throw Error("timeout");'+
    'return {ok:true,url:u,headers:{get:()=>null},text:async()=>[1,2,3,4,first?101:202].map(n=>'+
    "'<a href=\""+url("")+"'+n+'\">商品'+n+'</a>').join('')}};";
   run("check-page-updates.cjs",mock);
   execFileSync(process.execPath,[path.join(__dirname,"build-product-link-diff.cjs")],{cwd:temp,timeout:10000});
   return read("history");
  };
  const partial=capture(false);
  assert.deepEqual(partial.coverage.verifiedStores,["店B"]);
  assert.equal(partial.events.length,1);
  assert.equal(partial.events[0].store,"店B");
  assert.deepEqual(read("snapshot").stores[0],previous.stores[0]);
  assert.deepEqual(capture(false).events,partial.events);
  const healthy=capture(true);
  assert.deepEqual(healthy.coverage.verifiedStores,["店A","店B"]);
  assert.equal(healthy.events.length,2);
  assert.deepEqual(capture(true).events,healthy.events);
 }finally{
  if(path.dirname(temp)===path.resolve(os.tmpdir())&&path.basename(temp).startsWith("gacha-capture-"))
   fs.rmSync(temp,{recursive:true,force:true});
 }
});
