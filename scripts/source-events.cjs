"use strict";
// Offline contracts for owner-supplied facts and future licensed feeds.
// Nothing here can fetch, grant rights, publish, or touch the legacy ledger.
const {createHash}=require("node:crypto");
const {directory}=require("./regional-catalog.cjs");
const types=Object.freeze({
  listing:"店舗別の新規掲載",arrival:"店舗の入荷告知",product:"チェーンの新商品",
  release:"発売予定",restock:"再入荷",soldout:"売り切れ",opening:"開店",
  event:"イベント・キャンペーン",notice:"公式のお知らせ"
});
const storeOnly=new Set(["listing","arrival","restock","soldout","opening"]);
const goods=new Set(["listing","arrival","restock","soldout","product","release"]);
function check(ok,reason){if(!ok)throw Error("EVENT_"+reason);}
function instant(value){
  check(typeof value==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?(?:Z|[+-]\d\d:\d\d)$/.test(value),"DATE");
  const n=Date.parse(value);
  check(Number.isFinite(n)&&new Date(value.slice(0,10)+"T00:00:00Z").toISOString().slice(0,10)===value.slice(0,10),"DATE");
  return n;
}
const key=(...parts)=>createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0,32);
function normalize(row,source,store,now){
  check(Number.isFinite(now)&&source&&Object.hasOwn(types,row.kind),"KIND");
  const scope=store?"store":"chain";
  check(source.chain===row.chain&&source.scope===scope&&
    (store?store.chain===row.chain&&store.id===row.storeId&&!store.closed:row.storeId==null),"BINDING");
  check(!(storeOnly.has(row.kind)&&!store)&&!(row.kind==="product"&&store),"SCOPE");
  const time=instant(row.publishedAt),seen=instant(row.detectedAt);
  check(time<=seen&&seen<=now,"TIME");
  if(row.kind==="release"||row.kind==="event"||row.kind==="opening"){
    check(row.startsAt&&instant(row.startsAt)>=time,"SCHEDULE");
    if(row.endsAt)check(instant(row.endsAt)>instant(row.startsAt),"SCHEDULE");
  }else check(!row.startsAt&&!row.endsAt,"SCHEDULE");
  const fields=["kind","publishedAt","detectedAt","startsAt","endsAt","chain","storeId","product","productId","url","revision","deleted"];
  check(Object.keys(row).every(k=>fields.includes(k)),"EXTRA"); // no post text, images, stock or prices
  const product=row.product?.normalize("NFKC").replace(/\s+/g," ").trim();
  check(!goods.has(row.kind)||!!product,"PRODUCT");
  if(product!==undefined)check(product.length>0&&product.length<=120&&!/[<>\x00-\x1f]|https?:/i.test(product),"PRODUCT");
  check(row.productId===undefined||product&&typeof row.productId==="string"&&/^[a-zA-Z0-9_-]{1,60}$/.test(row.productId),"PRODUCT_ID");
  check(Number.isSafeInteger(row.revision)&&row.revision>=1&&
    (row.deleted===undefined||typeof row.deleted==="boolean"),"REVISION");
  const productId=product?key(row.chain,row.productId||product):null;
  const id=key(source.id,store?.id||row.chain,row.url);
  return {id,sourceId:source.id,scope,chain:row.chain,storeId:store?.id||null,productId,
    revision:row.revision,deleted:row.deleted===true,kind:row.kind,
    publishedAt:row.publishedAt,detectedAt:row.detectedAt,product:product||null,
    startsAt:row.startsAt||null,endsAt:row.endsAt||null,url:row.url,publicationApproved:false};
}
function manual(row,stores,now){
  const match=typeof row.url==="string"&&/^https:\/\/(?:x|twitter)\.com\/([a-zA-Z0-9_]{1,15})\/status\/([1-9]\d{0,19})$/.exec(row.url);
  check(match,"ACCOUNT");
  // Resolve only a unique shop profile. Shared or brand links are not sources.
  const url="https://x.com/"+match[1].toLowerCase();
  const matched=[...stores.values()].filter(s=>s.x?.toLowerCase()===url);
  const s=matched[0];
  check(matched.length===1&&(row.storeId===undefined||row.storeId===s.id),"ACCOUNT");
  check(row.kind!=="listing","NOT_LISTING");
  return normalize({storeId:s.id,chain:s.chain,...row,url:s.x+"/status/"+match[2]},
    {id:"manual-x-"+s.id,scope:"store",chain:s.chain},s,now);
}
function catalogItem(row,now){
  const rules={
    palo:/^https:\/\/www\.fantasy\.co\.jp\/prize\/[1-9]\d*\/$/,
    gashacoco:/^https:\/\/gashacoco\.jp\/items\/[1-9]\d*$/
  };
  check(Object.hasOwn(rules,row.chain)&&typeof row.url==="string"&&rules[row.chain].test(row.url)&&
    row.category==="capsule"&&["product","release"].includes(row.kind),"CHAIN_ITEM");
  const {category,...facts}=row;
  return normalize({...facts,productId:row.url.match(/\d+/)[0]},
    {id:"catalog-"+row.chain,chain:row.chain,scope:"chain"},null,now);
}
function applyBatch(ledger,rows,parse){
  const next=new Map(ledger);
  const owners=new Map();
  function bind(e){
    if(!e.sourceId.startsWith("manual-x-"))return;
    const post=e.url.split("/").pop();
    check(!owners.has(post)||owners.get(post)===e.storeId,"ACCOUNT");
    owners.set(post,e.storeId);
  }
  for(const e of ledger.values())bind(e);
  for(let e of rows.map(row=>parse(row)).sort((a,b)=>a.revision-b.revision)){
    bind(e);
    const prior=next.get(e.id);
    if(prior&&prior.revision>e.revision)continue;
    if(!prior)check(e.revision===1,"BASELINE");
    else if(e.revision>1){
      // A corrected version has its own review time but cannot reset the 8h clock.
      check(instant(e.detectedAt)>=instant(prior.revisedAt||prior.detectedAt)&&
        e.publishedAt===prior.publishedAt&&e.revision<=prior.revision+1,"ORDER");
      check(!prior.deleted||e.deleted,"DELETED");
      e={...e,revisedAt:e.detectedAt,detectedAt:prior.detectedAt};
    }
    if(prior&&prior.revision===e.revision){
      check(JSON.stringify(prior)===JSON.stringify(e),"CONFLICT");
      continue;
    }
    next.set(e.id,e);
  }
  return next;
}
function review(ledger,stores,now){
  const buckets={stores:new Map(),chains:new Map(),schedule:[],announcements:[]};
  const seen=new Set();
  const sorted=[...ledger.values()].sort((a,b)=>instant(b.publishedAt)-instant(a.publishedAt));
  for(const e of sorted){
    if(e.deleted||instant(e.detectedAt)>now)continue;
    const s=stores.get(e.storeId);
    if(e.scope==="store"&&(!s||s.closed||s.chain!==e.chain))continue;
    if(e.startsAt){
      if(instant(e.endsAt||e.startsAt)>now)buckets.schedule.push(e);
      continue;
    }
    if(now-instant(e.detectedAt)>=8*3600000)continue;
    if(!e.productId){buckets.announcements.push(e);continue;}
    const id=e.storeId||e.chain,slot=key(id,e.productId);
    if(seen.has(slot))continue;
    seen.add(slot);
    const by=e.scope==="store"?buckets.stores:buckets.chains;
    if(!by.has(id))by.set(id,[]);
    by.get(id).push(e);
  }
  return buckets;
}
function candidates(rows,stores,now){
  check(Array.isArray(rows)&&rows.length<=100,"BATCH");
  const ledger=applyBatch(new Map(),rows,row=>{
    check(row&&typeof row==="object"&&!Array.isArray(row),"ROW");
    return Object.hasOwn(row,"category")?catalogItem(row,now):manual(row,stores,now);
  });
  const result=review(ledger,stores,now);
  return {reviewOnly:true,counts:{inputs:rows.length,unique:ledger.size},
    stores:Object.fromEntries(result.stores),chains:Object.fromEntries(result.chains),
    scheduled:result.schedule,other:result.announcements};
}
if(require.main===module){
  try{
    const fs=require("node:fs"),file=process.argv[2];
    check(file&&fs.statSync(file).isFile()&&fs.statSync(file).size<=150000,"FILE");
    const rows=JSON.parse(fs.readFileSync(file,"utf8"));
    const stores=new Map(directory().map(s=>[s.id,s])),now=Date.now();
    console.log(JSON.stringify(candidates(rows,stores,now),null,2));
  }catch(e){console.error(/^EVENT_[A-Z_]+$/.test(e.message)?e.message:"EVENT_INVALID_INPUT");process.exitCode=1;}
}
module.exports={types,manual,catalogItem,applyBatch,review,candidates,normalize};
