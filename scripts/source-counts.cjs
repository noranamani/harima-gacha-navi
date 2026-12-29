"use strict";
// Public state contains store-scoped identifiers only. The short product
// labels travel separately through the existing private capture process.
const {fromResponse}=require("./approved-sources.cjs");
const {digest,blocked}=require("./source-http.cjs");
const {onHold}=require("./source-policy.cjs");
const {directory}=require("./regional-catalog.cjs");
const register=require("../config/source-register.json");
const origin="https://bandainamco-am.co.jp";
const robots=origin+"/robots.txt";
const official=/^https:\/\/bandainamco-am\.co\.jp\/others\/(gashapon-bandai-officialshop|capsule-toy-store)\/store\/[a-z0-9_-]+\/$/;
const HOUR=3600000;
const norm=s=>s.normalize("NFKC").replace(/\s/g,"");
function candidate(s){
  if(s.inventory||s.detectionHold||!official.test(s.official)||onHold(s.official))return null;
  return {name:s.name,url:s.official+"item/"};
}
function reviewCandidate(store){
  if(candidate(store))return "count";
  if(typeof store.detectionHold!=="string"||store.detectionHold.trim().length<12||
    store.detectionHold.length>180||/[<>\x00-\x1f]/.test(store.detectionHold))
    throw Error("店舗別商品一覧・情報源の条件を確認し、対象外なら detectionHold に根拠を記録してください");
  return "hold";
}
function sources(stores,shops=directory()){
  const registered=new Set(register.map(r=>r.legacyName));
  const results=shops.filter(s=>s.countCheck).map(s=>({name:s.name,url:s.itemGuide,...(/^(26|27)/.test(s.area)?{expansion:true}:{})}));
  // Owner-submitted stores.js entries outside the original regional directory.
  for(const store of stores){
    if(registered.has(store.name))continue;
    const row=candidate(store);
    if(row)results.push(row);
  }
  const used=new Set(shops.filter(s=>s.inventory).map(s=>s.inventory));
  const names=new Set();
  for(const r of results){
    if(!r.url?.endsWith("/item/")||!official.test(r.url.slice(0,-5))||
        used.has(r.url)||names.has(r.name)||onHold(r.url))throw Error("COUNT_SOURCE_BINDING");
    used.add(r.url);names.add(r.name);
  }
  return results;
}
const identity=(url,code)=>digest([url,code]).slice(0,24);
function visible(html){
  return html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"");
}
function sample({url,name},html){
  if(!html||html.length>600000||!/<\/html>/i.test(html))return [];
  const body=visible(html);
  const title=body.match(/<h1\b[^>]*>([^<]+)<\/h1>/i)?.[1];
  if(!title||norm(title)!==norm(name))return [];
  const prefix=url.split("/store/")[0]+"/item/item_details.html";
  const ids=new Set();
  for(const match of body.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi)){
    let target;
    try{target=new URL(match[1],url);}catch{continue;}
    const code=target.searchParams.get("product_code");
    if(target.username||target.password||target.origin+target.pathname!==prefix||
       target.searchParams.getAll("product_code").length!==1||!/^\d{1,18}$/.test(code))continue;
    ids.add(identity(url,code));
  }
  return ids.size>=8&&ids.size<=60?[...ids]:[];
}
function compare(old,ids,now){
  const prior=old.seen||[];
  if(!ids.length||ids.length<old.size*.5||!Array.isArray(prior)||
    prior.some(id=>!/^([a-f0-9]{24})$/.test(id)))return null;
  const known=new Set(prior);
  const added=ids.filter(id=>!known.has(id));
  const events=(old.events||[]).filter(e=>e.at<=now&&now-e.at<8*HOUR);
  // Bootstrap for a full day, including rotations. Rebaseline after long gaps.
  const start=prior.length&&now-old.success<24*HOUR?old.start:now;
  if(now-start>=24*HOUR&&added.length&&added.length<ids.length)
    events.push({at:now,count:added.length,ids:added});
  return {start,size:ids.length,success:now,events,seen:prior.concat(added).slice(-4000)};
}
function resolve(row,hit,next,now){
  // A count alone never identifies a product. Match the exact store and
  // canonical product code, preserving first detection on a later match.
  const times=new Map();
  for(const e of next.events){
    if(e.at>now||now-e.at>=8*HOUR||!Array.isArray(e.ids)||e.ids.length!==e.count)continue;
    for(const id of e.ids)times.set(id,e.at);
  }
  if(!times.size)return [];
  const out=[];
  for(const {name,url} of fromResponse(row.url,hit.response,visible(hit.body))){
    const code=new URL(url).searchParams.get("product_code");
    const at=times.get(identity(row.url,code));
    if(!at||!url.startsWith(row.url.split("/store/")[0]+"/item/")||
       /[<>\x00-\x1f]|在庫[：:]|円\s*[(（]税込/.test(name))continue;
    out.push({store:row.name,inventory:row.url,name,url,detectedAt:new Date(at).toISOString(),regional:true});
  }
  return out;
}
async function check(rows,prev={},pages,get,now,products=[]){
  const state={policy:prev.policy||{},stores:{}};
  for(const {url,name} of rows){
    const r=prev.stores?.[url];
    state.stores[url]=r?.name===name?r:{name};
  }
  const eligible=rows.filter(({url})=>now-(state.stores[url].attempt||0)>=HOUR)
    .sort((a,b)=>(state.stores[a.url].attempt||0)-(state.stores[b.url].attempt||0));
  // Preserve the existing Hyogo rotation and the shared host backoff.
  const due=[...eligible.filter(r=>!r.expansion).slice(0,3),
    ...eligible.filter(r=>r.expansion).slice(0,2)];
  const held=()=>blocked(pages,robots,now)||blocked({...state.stores,[robots]:state.policy},robots,now);
  if(!due.length||held())return state;
  if(!state.policy.at||now-state.policy.at>=(state.policy.allow?24:1)*HOUR){
    const hit=await get(robots);
    // A changed policy needs review. Do not infer permission from a failed read.
    const lines=hit.body?.split(/\r?\n/).map(l=>l.split("#")[0].trim()).filter(Boolean);
    const allow=lines?.some(l=>/^user-agent:\s*\*$/i.test(l))&&
      lines.every(l=>/^(?:user-agent:\s*\*|sitemap:\s*https:\/\/\S+)$/i.test(l));
    state.policy={at:now,allow:!!allow,accessHold:hit.accessHold,retryAfter:hit.retryAfter};
  }
  if(!state.policy.allow)return state;
  for(const row of due){
    if(held())break;
    const old=state.stores[row.url];
    const hit=await get(row.url,old);
    const next=hit.unchanged&&old.success?{...old,success:now}:compare(old,sample(row,hit.body),now);
    state.stores[row.url]=next?{...next,name:row.name,attempt:now,
      metadata:hit.unchanged?old.metadata:{etag:hit.response.headers.get("etag"),lastModified:hit.response.headers.get("last-modified")},
      lastSuccessAt:new Date(now).toISOString(),status:"OBSERVED"}:
      {...old,attempt:now,status:"UNAVAILABLE",error:hit.errorCode||"CHECK_LIST",
        accessHold:hit.accessHold,retryAfter:hit.retryAfter};
    if(next&&!hit.unchanged&&next.events.length){
      try{products.push(...resolve(row,hit,next,now));}
      catch{console.warn("REGIONAL_LABEL_UNAVAILABLE",row.name);}
    }
    console.log("LISTING_COUNT",row.name,next?next.size:state.stores[row.url].error);
  }
  return state;
}
module.exports={sources,sample,compare,check,candidate,reviewCandidate};
