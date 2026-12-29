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

test("legacy register: 24 requests after 5 holds, all 8 approved inventories, no expansion",async()=>{
 const pins=readRegister(),t=targets(legacy,approval);
 assert.equal(pins.length,32);
 assert.equal(t.size,24);
 assert.equal([...t.values()].filter(s=>s.captureProducts).length,8);
 assert.deepEqual([...t.keys()].sort(),pins.filter(p=>p.mode!=="link"&&!p.url.includes("fantasy.co.jp")).map(p=>p.url).sort());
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
test("link and collection holds cannot enroll sources or advance timestamps",()=>{
 const {onHold,retained,publicList,publicHTML}=require("./source-policy.cjs");
 const subset=legacy.filter(s=>onHold(s.official));
 assert.equal(subset.length,5);
 const url=subset[0].official,old={status:"OBSERVED",checkedAt:time(hour),lastAttemptAt:time(hour)};
 assert.deepEqual(retained({[url]:old,[shop.official]:old}),{[url]:{...old,status:"HELD"}});
 assert.equal(old.status,"OBSERVED");
 assert.equal(onHold("https://gashapon.jp/"),true);
 assert.equal(onHold("https://WWW.FANTASY.CO.JP./"),true);
 assert.equal(onHold("https://notfantasy.co.jp/"),false);
 assert.equal(onHold(shop.official),false);
 const html=publicHTML('<a href="'+url+'" target="_blank">店名</a><a href="'+shop.official+'">公式</a>');
 assert.equal(html,'店名<a href="'+shop.official+'">公式</a>');
 assert.throws(()=>publicHTML('<iframe src="'+url+'"></iframe>'),/HELD/);
 const ctx={window:{}};
 vm.runInNewContext(publicList(fs.readFileSync("stores.js","utf8")),ctx,{timeout:1000});
 const shown=Array.from(ctx.window.HARIMA_STORES);
 assert.deepEqual(shown.map(s=>s.name),legacy.map(s=>s.name));
 for(const [i,s] of shown.entries()){
   if(subset.includes(legacy[i]))assert.equal(s.official,"");
   else assert.equal(JSON.stringify(s),JSON.stringify(legacy[i]));
 }
});
test("offline note contract: held-only edits do not advance the baseline or suppress other changes",t=>{
 const cwd=require("./cloudflare-test-root.cjs").testRoot(t);
 const file=f=>require("node:path").join(cwd,f);
 const run=()=>{
   require("node:child_process").execFileSync(process.execPath,["scripts/build-note-weekly.cjs"],{cwd});
   return JSON.parse(fs.readFileSync(file("note/latest/manifest.json"))).status;
 };
 assert.equal(run(),"skip");
 const before=fs.readFileSync(file("note/store-snapshot.json"),"utf8");
 const rows=JSON.parse(JSON.stringify(legacy));
 const save=()=>fs.writeFileSync(file("stores.js"),"window.HARIMA_STORES="+JSON.stringify(rows)+";");
 rows.find(s=>s.official.includes("fantasy.co.jp")).facility="held";save();
 assert.equal(run(),"skip");
 assert.equal(fs.readFileSync(file("note/store-snapshot.json"),"utf8"),before);
 rows[0].facility="permitted";save();
 assert.equal(run(),"ready");
 const body=fs.readFileSync(file("note/latest/article.md"),"utf8");
 assert.ok(body.includes(rows[0].official));
 assert.doesNotMatch(body,/fantasy\.co\.jp/);
 assert.equal(run(),"skip");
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
 const ledger={schemaVersion:1,stores:[{name:"full",items:Array.from({length:4000},(_,i)=>item(i))}]};
 const result=updateApprovedProducts({schemaVersion:1,publicationApproved:true,stores},
   new Map(stores.map(s=>[s.name,[1,2,4001].map(item)])),ledger);
 assert.deepEqual(result.verifiedStores,["live"]);
 assert.equal(result.config.stores[0],stores[0]);
 assert.equal(ledger.stores[0].items.length,4000);
 const hashed={schemaVersion:2,stores:ledger.stores.map(s=>({name:s.name,items:s.items.map(i=>require("./official-product-links.cjs").productIdentity(i.url))}))};
 const again=updateApprovedProducts({schemaVersion:1,publicationApproved:true,stores},
   new Map(stores.map(s=>[s.name,[1,2,4001].map(item)])),hashed);
 assert.deepEqual(again.verifiedStores,["live"]);
 assert.equal(hashed.stores[0].items.length,4000);
});

const rights=require("./source-licenses.cjs");
const storeIndex=new Map(require("./regional-catalog.cjs").directory().map(s=>[s.id,s]));
const feed="https://gashacoco.jp";
const contract={
 id:"example-shop",state:"confirmed",method:"official-feed",scope:"store",chain:"gashacoco",
 anchor:"hg-0031",storeId:"hg-0031",url:feed+"/fixture.xml",productBase:feed+"/items/",origin:feed,
 reviewedAt:time(48*hour),reviewBy:time(-24*hour),keepHours:24,kinds:["listing"],
 allowNames:true,allowLinks:true,free:true,ownerReviewed:true,allowFetch:true,allowPublish:true,
 commercial:true,storage:true,robotsChecked:true,enabled:true,evidence:"fixture-only",interval:120,gap:2000
};
const listing={category:"capsule",kind:"listing",publishedAt:time(10*hour),detectedAt:time(hour),
 storeId:contract.storeId,chain:contract.chain,productId:"12",product:"テスト商品",url:feed+"/items/12",revision:1};
function simulated(rows=[listing],source=contract,cache=new Map()){
 return rights.preview([source],new Map([[source.id,rows]]),storeIndex,readRegister(),now,cache);
}

test("owner flags and licensed intervals never perform a request or publish",()=>{
 const good=simulated();
 assert.equal(good.requestsSent,0);assert.equal(good.publishable,false);
 assert.equal(good.slots.length,1);assert.equal(good.shops.size,1);
 assert.equal(good.shops.get(contract.storeId)[0].publicationApproved,false);
 const cache=new Map([[contract.id,{url:contract.url,next:now+2*hour}]]);
 assert.equal(simulated([listing],contract,cache).slots.length,0);
 assert.equal(simulated([listing],{...contract,method:"provided-file"}).slots.length,0);
 for(const field of Object.keys(contract).filter(k=>contract[k]===true)){
   const paused=simulated([listing],{...contract,[field]:false});
   assert.deepEqual([paused.slots.length,paused.shops.size,paused.retained.size],[0,0,0],field);
 }
});

test("automatic review stops before expiry, revocation and storage deadlines",()=>{
 for(const change of [{state:"revoked"},{state:"pending"},{reviewBy:time(0)},{reviewBy:time(-11000)},
   {reviewedAt:time(-24*hour)},{keepHours:721},{keepHours:0},{method:"web-scrape"},{anchor:"hg-0030"},
   {evidence:" "},{interval:59},{scope:"chain"},{productBase:"https://example.invalid/items/"},
   {url:"https://gashacoco.jp:443/some"},{url:"https://other.invalid/feed"},
   {url:feed+"/feed?key=secret"},{url:"https://example.invalid@gashacoco.jp/feed"},
   {chain:"palo",storeId:"hg-0011",anchor:"hg-0011",origin:"https://www.fantasy.co.jp",
    url:"https://www.fantasy.co.jp/feed",productBase:"https://www.fantasy.co.jp/prize/"}]){
    const result=simulated([listing],{...contract,...change});
    assert.deepEqual([result.blocked.length,result.slots.length,result.retained.size],[1,0,0]);
 }
 assert.equal(simulated([listing],{...contract,keepHours:1}).expired,1);
 assert.equal(simulated([listing],{...contract,reviewedAt:time(1234)}).retained.size,0);
});

test("bindings and strict article fields fail closed without storing raw bodies",()=>{
 for(const change of [{category:"crane"},{productId:""},{storeId:"hg-0001"},{storeId:null},
   {kind:"arrival"},{kind:"product"},{url:feed+"/items/13"},{url:feed+"/items/12?ref=1"},
   {url:feed+"/items/../12"},{url:feed+".example.invalid/items/12"},{product:"<img src=x>"},
   {text:"prose"},{image:"x"},{price:300},{stock:1},{detectedAt:time(-hour)}]){
    const p=simulated([{...listing,...change}]);
    assert.deepEqual([p.rejected,p.slots.length,p.shops.size,p.retained.size],[1,0,0,0]);
 }
});

test("corrections cannot restart freshness and a withdrawal hides the earlier name",()=>{
 const earlier={...listing,detectedAt:time(8*hour)};
 const corrected={...listing,product:"修正後",revision:2};
 const due=simulated([earlier,corrected]);
 assert.equal(due.shops.size,0);assert.equal(due.retained.size,1);
 const fresh=simulated([{...earlier,detectedAt:time(8*hour-1)},corrected,corrected]);
 assert.equal(fresh.shops.get(contract.storeId).length,1);
 assert.equal(fresh.shops.get(contract.storeId)[0].product,"修正後");
 assert.equal(simulated([listing,{...corrected,deleted:true}]).retained.size,0);
 assert.equal(simulated([earlier,corrected],{...contract,keepHours:8}).retained.size,0);
 assert.equal(simulated([listing,{...listing,product:"衝突"}]).rejected,1);
});

test("a conflicting or expired chain source never silences an independent shop",()=>{
 const common={...contract,id:"example-chain",url:feed+"/fixture2.xml",storeId:null,
   scope:"chain",kinds:["product"],method:"official-api"};
 const both=new Map([[contract.id,[listing]],[common.id,[{...listing,kind:"product",storeId:null}]]]);
 const run=rows=>rights.preview(rows,both,storeIndex,readRegister(),now);
 const mix=run([common,contract]);
 assert.deepEqual([mix.shops.size,mix.chains.size,mix.slots.length],[1,1,2]);
 assert.equal(mix.chains.get(common.chain)[0].storeId,null);
 assert.equal(mix.slots[1].at-mix.slots[0].at,2000);
 for(const extra of [{...common,state:"revoked"},{...common,url:feed+"/different"},{...common,id:"other"}]){
   const result=run([common,extra,contract]);
   assert.deepEqual([result.shops.size,result.chains.size,result.slots.length],[1,0,1]);
 }
 const withdrawn=run([{...common,state:"revoked"},contract]);
 assert.deepEqual([withdrawn.retained.size,withdrawn.chains.size,withdrawn.shops.size],[1,0,1]);
});

test("one suspended inventory disappears from both the request list and historical view",()=>{
 const held=readRegister().find(s=>s.mode==="bandai");
 const history=require("../data/product-links-history.json");
 const before=JSON.stringify({approval,history});
 const p=rights.guideOnly(legacy,approval,history,[held.id]);
 assert.equal(p.requests.size,23);assert.ok(!p.requests.has(held.url));
 assert.equal(p.history.coverage.monitoredCount,7);
 assert.ok(!p.history.events.some(e=>e.store===held.legacyName||e.inventory===held.url));
 assert.ok(!p.history.coverage.verifiedStores.includes(held.legacyName));
 assert.equal(p.disableHistoryRedirect,true);
 assert.equal(JSON.stringify({approval,history}),before);
 assert.throws(()=>rights.guideOnly(legacy,approval,history,["hg-0011"]),/WITHDRAW/);
 assert.throws(()=>rights.guideOnly(legacy,approval,history,[held.id,held.id]),/WITHDRAW/);
});

test("isolated guide-only rehearsal removes the raw history redirect, preserves the rest",t=>{
 const history=require("../data/product-links-history.json");
 const result=rehearse(t,legacy,approval,history),root=result.root;
 const read=name=>fs.readFileSync(require("node:path").join(root,"dist-cloudflare",name),"utf8");
 assert.deepEqual([result.links.length,result.targets,result.removed],[8,16,history.events.length]);
 assert.doesNotMatch(read("_redirects"),/product-links-history/);
 assert.match(read("_redirects"),/page-status/);
 assert.deepEqual(JSON.parse(read("data/product-links-history.json")).events,[]);
 assert.equal(JSON.parse(read("catalog/28.json")).stores.length,45);
 assert.doesNotMatch(read("catalog/28.json"),/"inventory":/);
 assert.doesNotMatch(read("stores.js"),/"inventory":/);
 for(const s of result.links)assert.ok(read("stores.js").includes(s.official));
 assert.match(read("gacha-area-guide.html"),/自動で新着を確認するのは0店/);
 assert.match(read("tools.html"),/予算/);
 assert.match(read("finder.html"),/掲載53店舗/);
 assert.equal((read("sitemap.xml").match(/<loc>/g)||[]).length,18);
});

// Provide an isolated build for a full switch to ordinary store links. Nothing here
// writes to a normal Cloudflare checkout, a public redirect or an original ledger.
function rehearse(t,stores,approval,history,register=readRegister()){
  const root=require("./cloudflare-test-root.cjs").testRoot(t);
  const check=(value,code)=>assert.ok(value,"RIGHTS_"+code);
  const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
  const base=fs.realpathSync(root),src=path.resolve(__dirname,"..");
  check(path.dirname(base)===fs.realpathSync(os.tmpdir())&&/^harima-build-[a-zA-Z0-9]+$/.test(path.basename(base))
    &&base!==src&&!fs.existsSync(path.join(base,".git"))&&!fs.existsSync(path.join(base,"dist-cloudflare")),
    "SANDBOX");
  const ids=register.filter(r=>r.mode==="bandai").map(r=>r.id);
  const staged=rights.guideOnly(stores,approval,history,ids,register);
  check(staged.history.events.length===0,"EVENTS");
  const suspended=new Map(staged.links.map(s=>[s.name,s.official]));
  const catalog=stores.map(s=>{
    if(!suspended.has(s.name))return s;
    const {inventory,...row}=s;
    return row;
  });
  const pins=register.map(r=>ids.includes(r.id)?
    {...r,mode:"link",url:suspended.get(r.legacyName)}:r);
  const file=name=>path.join(base,name);
  function put(name,value){
    const dest=file(name);
    check(fs.realpathSync(path.dirname(dest))===path.dirname(dest),"SYMLINK");
    if(fs.existsSync(dest))check(fs.realpathSync(dest)===dest&&fs.lstatSync(dest).nlink===1,"OVERWRITE");
    fs.writeFileSync(dest,value);
  }
  put("config/source-register.json",JSON.stringify(pins));
  put("stores.js",'"use strict";\nwindow.HARIMA_STORES='+JSON.stringify(catalog)+';\n');
  put("data/product-links-input.json",JSON.stringify({schemaVersion:1,publicationApproved:false,stores:[]}));
  const next=targets(catalog,approval,pins);
  check(next.size===staged.requests.size&&[...next].every(([url,s])=>
    staged.requests.has(url)&&s.monitorContent&&!s.captureProducts),"ACTIVE");
  require("node:child_process").execFileSync(process.execPath,["scripts/build-cloudflare-pages.cjs"],
    {cwd:base,timeout:60000,stdio:"pipe"});
  const out="dist-cloudflare/",redir=out+"_redirects",name="product-links-history.json";
  const before=fs.readFileSync(file(redir),"utf8").split("\n");
  const after=before.filter(row=>!row.startsWith("/data/"+name+" "));
  check(before.length===after.length+1&&!after.some(x=>x.includes(name))&&
    after.some(x=>x.startsWith("/data/page-status.json ")),"REDIRECT");
  put(redir,after.join("\n"));
  fs.mkdirSync(file(out+"data"),{recursive:true});
  put(out+"data/"+name,JSON.stringify(staged.history));
  return {root,targets:next.size,removed:history.events.length,links:staged.links};
}
test("review CLI reads an offline pending reply without printing the evidence or enabling anything",t=>{
 const root=require("./cloudflare-test-root.cjs").testRoot(t);
 const file=require("node:path").join(root,"pending.json");
 fs.writeFileSync(file,JSON.stringify({sources:[{...contract,state:"pending"}],
   batches:{[contract.id]:[listing]}}));
 const cmd=require("node:child_process").spawnSync(process.execPath,
   ["scripts/source-licenses.cjs","--review",file],{cwd:root,encoding:"utf8"});
 assert.equal(cmd.status,2);
 assert.doesNotMatch(cmd.stdout,/fixture|gashacoco|テスト商品/);
 const row=JSON.parse(cmd.stdout);
 assert.deepEqual([row.slots,row.shops,row.requestsSent,row.publishable],[0,0,0,false]);
});
