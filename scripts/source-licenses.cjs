"use strict";
// Offline preflight only. No network, publication, persisted product or change to a live grant.
const {plan}=require("./source-budget.cjs");
const {normalize,applyBatch,review}=require("./source-events.cjs");
const {onHold}=require("./source-policy.cjs");
const {targets,readRegister}=require("./approved-sources.cjs");
const HOUR=3600000;
const required=["allowFetch","allowPublish","commercial","storage","allowNames","allowLinks",
  "robotsChecked","ownerReviewed","free","enabled"];
const check=(value,code)=>{if(!value)throw Error("RIGHTS_"+code);};
function exactUrl(value) {
  const url=new URL(value);
  check(url.protocol==="https:"&&url.href===value&&!url.username&&!url.password&&
    !url.port&&!value.includes("?")&&!value.includes("#")&&!/%(?:2e|2f|5c)|\\/i.test(value)&&
    !onHold(value)&&!/(^|\.)(x\.com|twitter\.com|instagram\.com)$/i.test(url.hostname),"URL");
  return url;
}
function pin(source,stores,register,now){
  check(source&&source.state==="confirmed"&&required.every(k=>source[k]===true),"PERMISSION");
  check(["official-feed","official-api","provided-file"].includes(source.method),"METHOD");
  check(Number.isSafeInteger(source.keepHours)&&source.keepHours>0&&source.keepHours<=720,"RETENTION");
  check(typeof source.evidence==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,79}$/.test(source.evidence),"REFERENCE");
  check(Array.isArray(source.kinds)&&source.kinds.length&&
    source.kinds.every(k=>source.scope==="store"?["listing","restock","arrival"].includes(k):k==="product"),"KIND");
  const store=stores.get(source.anchor);
  check(store&&!store.closed&&source.chain===store.chain&&
    (source.scope==="store"?source.storeId===store.id:source.scope==="chain"&&source.storeId===null),"BINDING");
  const base=store.legacy?register.find(r=>r.id===store.id&&r.chain===store.chain)?.url:store.official;
  const origin=exactUrl(base).origin,feed=exactUrl(source.url),links=exactUrl(source.productBase);
  check(origin===source.origin&&origin===feed.origin&&origin===links.origin&&links.pathname!=="/"&&
        links.pathname.endsWith("/")&&feed.href!==links.href,"ORIGIN");
  // Reuse all existing budget and deadline checks, including the response-time margin.
  const probe=plan([source],new Map(),now,{requests:1,perOrigin:1,windowMs:12000});
  check(probe.slots.length===1,"INACTIVE");
  return source;
}

function prepare(sources,stores,register,cache,now,budget) {
  check(Array.isArray(sources)&&Number.isSafeInteger(now),"INPUT");
  const counts=new Map(),urls=new Map(),blocked=[],ready=new Map();
  for(const row of sources){
    counts.set(row?.id,1+(counts.get(row?.id)||0));
    urls.set(row?.url,1+(urls.get(row?.url)||0));
  }
  for(const [index,s] of sources.entries()){
    try {
      check(counts.get(s?.id)===1&&urls.get(s?.url)===1,"CONFLICT");
      const checked=pin(s,stores,register,now);
      ready.set(s.id,checked);
    }catch(e){
      blocked.push({index,reason:/^RIGHTS_[A-Z_]+$/.test(e.message)?e.message:"RIGHTS_INVALID"});
    }
  }
  const inputs=[...ready.values()].filter(s=>s.method!=="provided-file");
  const planning=plan(inputs,cache,now,budget);
  return {ready,blocked,slots:planning.slots};
}

function item(row,source,stores,now){
  check(row&&source&&row.chain===source.chain&&row.storeId===source.storeId&&
    source.kinds.includes(row.kind)&&row.category==="capsule","ITEM_SCOPE");
  check(typeof row.productId==="string"&&/^[a-zA-Z0-9_-]{1,60}$/.test(row.productId)&&
    exactUrl(row.url).href===source.productBase+row.productId,"ITEM_LINK");
  const {category,...facts}=row;
  const record=normalize(facts,source,stores.get(source.storeId),now);
  check(Date.parse(record.detectedAt)>=Date.parse(source.reviewedAt),"BEFORE_APPROVAL");
  return record;
}

// Pass all retained revisions in capture order. Filtering follows validation of the
// *first* detection so a rename cannot grant a fresh 8 hours or extend retention.
function preview(sources,batches,stores,register,now,cache=new Map(),
                 budget={requests:12,perOrigin:2,windowMs:30000}){
  const {ready,blocked,slots}=prepare(sources,stores,register,cache,now,budget);
  check(batches instanceof Map,"BATCH");
  const ledger=new Map(),rejected=new Set();
  let expired=0;
  for(const [id,rows] of batches){
    const s=ready.get(id);
    if(!s){rejected.add(id);continue;}
    try{
      check(Array.isArray(rows)&&rows.length<=1000,"LIMIT");
      const group=applyBatch(new Map(),rows,row=>item(row,s,stores,now));
      for(const [key,event] of group){
        if(event.deleted||now-Date.parse(event.detectedAt)>=s.keepHours*HOUR){expired++;continue;}
        ledger.set(key,event);
      }
    }catch{rejected.add(id);}
  }
  const visible=review(ledger,stores,now);
  return {publishable:false,requestsSent:0,blocked,rejected:rejected.size,expired,
    slots:slots.filter(slot=>!rejected.has(slot.source.id)).map(slot=>({id:slot.source.id,at:slot.at})),
    retained:ledger,shops:visible.stores,chains:visible.chains};
}

// Preview only. A data redirect to the raw history must not survive a real withdrawal.
function guideOnly(stores,approval,history,withdraw,register=readRegister()){
  const map=new Map(register.filter(r=>r.mode==="bandai").map(r=>[r.id,r]));
  check(Array.isArray(withdraw)&&withdraw.length>0&&new Set(withdraw).size===withdraw.length&&
    withdraw.every(id=>map.has(id)),"WITHDRAW");
  const suspended=new Set(withdraw.map(id=>map.get(id).legacyName));
  const requests=targets(stores,approval,register.filter(r=>!withdraw.includes(r.id)));
  const active=new Map([...requests].filter(([,v])=>v.captureProducts).map(([url,v])=>[v.names[0],url]));
  const links=stores.filter(s=>suspended.has(s.name)).map(s=>{
    const ref=[...map.values()].find(r=>r.legacyName===s.name);
    check(ref&&ref.url===s.inventory&&s.inventory===s.official+"item/"&&!onHold(s.official)&&
      !requests.has(ref.url),"WITHDRAW_BINDING");
    return {name:s.name,official:s.official};
  });
  check(links.length===suspended.size&&new Set(links.map(s=>s.name)).size===links.length,"MISSING_STORE");
  const events=history.events.filter(e=>active.has(e.store)&&active.get(e.store)===e.inventory&&
    require("./official-product-links.cjs").officialProduct(e.url));
  const coverage=history.coverage;
  const filtered={schemaVersion:1,lastComparedAt:history.lastComparedAt,retentionDays:history.retentionDays,
    events,...(coverage&&active.size?{coverage:{checkedAt:coverage.checkedAt,
      verifiedStores:coverage.verifiedStores.filter(name=>active.has(name)),monitoredCount:active.size}}:{})};
  return {publishable:false,requestsSent:0,requests,links,history:filtered,disableHistoryRedirect:true};
}


function inspect(file,now){
  const fs=require("node:fs");
  const stat=fs.lstatSync(file);
  check(stat.isFile()&&stat.size<=256000,"INPUT");
  const data=JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,""));
  check(Array.isArray(data.sources)&&data.sources.length<=64&&data.batches&&
    !Array.isArray(data.batches)&&typeof data.batches==="object","INPUT");
  const stores=new Map(require("./regional-catalog.cjs").directory().map(s=>[s.id,s]));
  const result=preview(data.sources,new Map(Object.entries(data.batches)),stores,readRegister(),now);
  return {publishable:false,requestsSent:0,mode:"offline",blocked:result.blocked,rejected:result.rejected,
    slots:result.slots.length,retained:result.retained.size,expired:result.expired,
    shops:result.shops.size,chains:result.chains.size};
}
module.exports={preview,guideOnly};
if(require.main===module){
  try{
    if(process.argv.length>2){
      check(process.argv.length===4&&process.argv[2]==="--review","ARGUMENTS");
      const result=inspect(process.argv[3],Date.now());
      console.log(JSON.stringify(result));
      if(result.blocked.length||result.rejected)process.exitCode=2;
      return;
    }
    const fs=require("node:fs"),vm=require("node:vm");
    const ctx={window:{}};
    vm.runInNewContext(fs.readFileSync("stores.js","utf8"),ctx,{timeout:1000});
    const stores=Array.from(ctx.window.HARIMA_STORES),register=readRegister();
    const ids=register.filter(r=>r.mode==="bandai").map(r=>r.id);
    const approval=require("../data/product-links-input.json"),history=require("../data/product-links-history.json");
    const staged=guideOnly(stores,approval,history,ids,register);
    const current=targets(stores,approval,register);
    check(!staged.history.events.length&&![...staged.requests.values()].some(v=>v.captureProducts),"UNFILTERED");
    console.log(JSON.stringify({publishable:false,requestsSent:0,mode:"offline",
      targetsBefore:current.size,targetsAfter:staged.requests.size,guideOnly:staged.links.length,
      eventsBefore:history.events.length,eventsAfter:staged.history.events.length,
      mustReplaceRedirect:staged.disableHistoryRedirect}));
  }catch{console.error("RIGHTS_CHECK_STOP");process.exitCode=1;}
}
