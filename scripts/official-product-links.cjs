"use strict";
/** Text+official-link extraction from ALREADY FETCHED approved Bandai store pages.
 * Never collect or republish official images, prices, stock or descriptions.
 * The first page is not a complete store inventory.
 */
const HOST = "bandainamco-am.co.jp";
const MAX_SEEN_PER_STORE=4000;
const {createHash}=require("node:crypto");
const sampleHash=stores=>createHash("sha256").update(JSON.stringify(stores)).digest("hex");

function officialProduct(raw){
  if(typeof raw!=="string"||!/^https:\/\/bandainamco-am\.co\.jp\/others\/(?:gashapon-bandai-officialshop|capsule-toy-store)\/item\/item_details\.html\?product_code=\d{1,18}$/.test(raw))return false;
  return new URL(raw).href===raw;
}

// A stable comparison key, not a claim of anonymity or usage permission.
// The full canonical URL is used to preserve the v1 product identity.
function productIdentity(url){
  if(!officialProduct(url))throw Error("PRODUCT_IDENTITY_INVALID");
  return createHash("sha256").update(url,"utf8").digest("hex");
}
function observedIdentity(item,version){
  if(version===2){
    if(typeof item!=="string"||! /^[0-9a-f]{64}$/.test(item))
      throw Error("PRODUCT_OBSERVED_ITEM_INVALID");
    return item;
  }
  if(version!==1||!item||typeof item.name!=="string"||
     item.name.length<2||item.name.length>180||/[\x00-\x1f<>]/.test(item.name)||
     !officialProduct(item.url))throw Error("PRODUCT_OBSERVED_ITEM_INVALID");
  return productIdentity(item.url);
}
function observedIdentities(items,version){
  if(!Array.isArray(items))throw Error("PRODUCT_OBSERVED_ITEMS_INVALID");
  const keys=items.map(item=>observedIdentity(item,version));
  if(version===2&&new Set(keys).size!==keys.length)throw Error("PRODUCT_OBSERVED_DUPLICATE_ID");
  return keys;
}

function cleanText(html) {
  return String(html).replace(/<[^>]*>/g," ")
    .replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,hex,dec)=>{
      const cp=parseInt(hex||dec,hex?16:10);
      return cp>0x10ffff||cp<32||(cp>=0xd800&&cp<=0xdfff)?"\uFFFD":String.fromCodePoint(cp);
    })
    .replace(/&nbsp;/gi," ").replace(/\s+/g," ").trim();
}

function extractOfficialProducts(html, inventoryUrl) {
  if(typeof html!=="string" || html.length>1000000) return [];
  let base;
  try{base=new URL(inventoryUrl);}catch{return [];}
  if(base.protocol!=="https:" || base.hostname!==HOST)return [];
  const matches=html.matchAll(/<a\b([^>]*?)href\s*=\s*["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi);
  const out=[],seen=new Set();
  for(const [,before,href,after,inner] of matches){
    let url;try{url=new URL(href,base);}catch{continue;}
    if(url.protocol!=="https:"||url.hostname!==HOST||url.username||url.password||url.port||
        url.searchParams.getAll("product_code").length!==1||
        !url.pathname.endsWith("/item_details.html")||
        !url.searchParams.get("product_code"))continue;
    // Strip tracking parameters to keep the same official product identity stable.
    url.search = "?product_code=" + encodeURIComponent(url.searchParams.get("product_code"));
    url.hash = "";
    const title=cleanText(inner).replace(/^在庫\s*[：:]?\s*[〇○△×✕]\s*/,"")
      .replace(/\s*\d{3,4}\s*円\s*\(?税込\)?\s*$/,"").trim();
    if(title.length<2||title.length>180||title.includes("\uFFFD")||
       !officialProduct(url.href)||seen.has(url.href))continue;
    seen.add(url.href);
    out.push({name:title,url:url.href});
    if(out.length>=1000)break;
  }
  return out;
}

function updateApprovedProducts(config, observations, observed=null) {
  if(config?.schemaVersion!==1 || config?.publicationApproved!==true||
      !Array.isArray(config.stores) || !(observations instanceof Map))
    throw Error("PRODUCT_CAPTURE_CONFIG_INVALID");
  let updated=0, skipped=0;
  if(observed!==null&&(![1,2].includes(observed.schemaVersion)||!Array.isArray(observed.stores)))
    throw Error("PRODUCT_OBSERVED_STATE_INVALID");
  const seenByName=new Map((observed?.stores||[]).map(row=>[
    row.name,observedIdentities(row.items,observed.schemaVersion)
  ]));
  if(seenByName.size!==(observed?.stores||[]).length)throw Error("PRODUCT_OBSERVED_DUPLICATE_STORE");
  const verifiedStores=[];
  const result=config.stores.map(s=>{
    const latest=observations.get(s.name);
    if(!latest)return s; // Failed fetch: keep last verified snapshot.
    if(!Array.isArray(latest)||!Array.isArray(s.items))
      throw Error("PRODUCT_CAPTURE_OBSERVATION_INVALID");
    // Short/truncated pages are not evidence that old products disappeared.
    const minSize=Math.max(3, Math.ceil(s.items.length*0.4));
    if(latest.length<minSize||latest.length>1000){
      skipped++; return s;
    }
    if(latest.some(x=>!officialProduct(x?.url)||typeof x.name!=="string"||
        x.name.length<2||x.name.length>180||/[\x00-\x1f<>]/.test(x.name))||
        new Set(latest.map(x=>x.url)).size!==latest.length){
      skipped++;return s;
    }
    const ledger=seenByName.get(s.name);
    if(ledger&&ledger.length+latest.length>MAX_SEEN_PER_STORE&&
       new Set([...ledger,...latest.map(i=>productIdentity(i.url))]).size>MAX_SEEN_PER_STORE){
      // A full shop must not erase identities or block its peers.
      skipped++;return s;
    }
    verifiedStores.push(s.name);
    const next=latest.map(x=>({name:x.name,url:x.url}));
    if(JSON.stringify(next)===JSON.stringify(s.items))return s;
    updated++;return {...s,items:next};
  });
  return {config:{...config,stores:result},updated,skipped,verifiedStores};
}
function withCapture(result,checkedAt){
  const {config,verifiedStores}=result;
  return {...config,capture:{checkedAt,verifiedStores,sampleSha256:sampleHash(config.stores)}};
}
function readCapture(input,now){
  if(!Object.hasOwn(input,"capture"))return null; // pre-upgrade snapshot
  const c=input.capture,at=Date.parse(c?.checkedAt);
  const names=new Set(input.stores.map(s=>s.name));
  if(!Number.isFinite(at)||at>now.getTime()||new Date(at).toISOString()!==c.checkedAt||
     !Array.isArray(c.verifiedStores)||new Set(c.verifiedStores).size!==c.verifiedStores.length||
     c.verifiedStores.some(n=>!names.has(n))||c.sampleSha256!==sampleHash(input.stores))
    throw Error("PRODUCT_CAPTURE_EVIDENCE_INVALID");
  return {checkedAt:c.checkedAt,verifiedStores:c.verifiedStores,monitoredCount:names.size};
}
module.exports={HOST,extractOfficialProducts,updateApprovedProducts,officialProduct,withCapture,readCapture,MAX_SEEN_PER_STORE,productIdentity,observedIdentity,observedIdentities};
