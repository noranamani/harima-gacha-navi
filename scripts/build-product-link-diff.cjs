"use strict";
/**
 * Only a previously UNSEEN official product URL can create a new-listing event.
 * The official store's front page shows a rotating subset, so comparing
 * adjacent 20-product samples incorrectly generates the same "new" products
 * on every check. Keep a persistent per-store SHA-256 identity set instead.
 * v1 (name + URL) ledgers migrate losslessly during the normal comparison;
 * the existing start time, warmup and event timestamps are preserved.
 *
 * Migration from legacy history: preserve all URLs as a baseline, discard
 * unreliable old "new" events and warm up for 24h; do not invent arrivals.
 */
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const {readCapture,officialProduct,MAX_SEEN_PER_STORE,productIdentity,observedIdentities}=require("./official-product-links.cjs");
const inputPath="data/product-links-input.json";
const snapshotPath="data/product-links-snapshot.json";
const diffPath="data/product-links-diff.json";
const historyPath="data/product-links-history.json";
const observedPath="data/product-links-observed.json";
const KEEP_MS=30*86400000, WARMUP_MS=24*3600000, LIVE_MS=8*3600000;
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));

function validItem(item){
  if(!item||typeof item.name!=="string"||item.name.length<2||item.name.length>180
      ||typeof item.url!=="string")return false;
  return officialProduct(item.url)&&!/[\x00-\x1f<>]/.test(item.name);
}
function uniqueEvents(events,nowMs,weekly=false){
  const filtered=events.filter(e=>e&&typeof e.store==="string"&&
    validItem(e)&&typeof e.detectedAt==="string"&&
    Number.isFinite(Date.parse(e.detectedAt))&&
    Date.parse(e.detectedAt)>=nowMs-(weekly?9*86400000-1:KEEP_MS)&&
    Date.parse(e.detectedAt)<=nowMs)
    .sort((a,b)=>Date.parse(b.detectedAt)-Date.parse(a.detectedAt));
  const seen=new Set(),out=[];
  for(const e of filtered){
    // Keep v1's compact archive, but never evict a still-visible event.
    if(!weekly&&out.length>=200 && nowMs-Date.parse(e.detectedAt)>=LIVE_MS)break;
    const key=e.store+"\u0000"+e.url;
    if(seen.has(key))continue;
    seen.add(key);out.push(e);
  }
  return out;
}
function build({input,previous=null,history={schemaVersion:1,events:[]},
  weekly=false,observed=null,storeMap,now=new Date()}){
  if(input?.schemaVersion!==1||input.publicationApproved!==true||
    !Array.isArray(input.stores)||history?.schemaVersion!==1||
    !Array.isArray(history.events)||!(storeMap instanceof Map)||
    !(now instanceof Date)||Number.isNaN(now.getTime()))
    throw Error("PRODUCT_DIFF_INPUT_INVALID");
  if(previous!==null&&(previous.schemaVersion!==1||!Array.isArray(previous.stores)))
    throw Error("PRODUCT_SNAPSHOT_INVALID");
  if(observed!==null &&
    (![1,2].includes(observed.schemaVersion)||typeof observed.startedAt!=="string"||
      !Number.isFinite(Date.parse(observed.startedAt))||
      Date.parse(observed.startedAt)>now.getTime()||
      !Array.isArray(observed.stores)))
    throw Error("PRODUCT_OBSERVED_STATE_INVALID");
  const migrating=observed===null;
  const stamp=now.toISOString();
  const coverage=readCapture(input,now);
  const beforeMap=new Map((previous?.stores||[]).map(s=>[s.name,s]));
  const observedMap=new Map((observed?.stores||[]).map(s=>[s.name,s]));
  if(observedMap.size!==(observed?.stores||[]).length)
    throw Error("PRODUCT_OBSERVED_DUPLICATE_STORE");
  const previouslyReported=new Map();
  if(migrating){
    for(const e of history.events){
      if(!e||typeof e.store!=="string"||!validItem(e))continue;
      if(!previouslyReported.has(e.store))previouslyReported.set(e.store,[]);
      previouslyReported.get(e.store).push(e);
    }
  }
  const knownStores=new Set(),snapshot=[],diff=[],newEvents=[],seenStores=[];
  let pageMovement=0,newObservations=0;
  for(const entry of input.stores){
    assert(entry&&typeof entry.name==="string"&&storeMap.has(entry.name),"Unknown store");
    assert(!knownStores.has(entry.name),"Duplicate store");knownStores.add(entry.name);
    assert(Array.isArray(entry.items)&&entry.items.length<=1000);
    const incoming=[],urls=new Set();
    for(const product of entry.items){
      assert(validItem(product),"PRODUCT_URL_OR_NAME_INVALID");
      assert(!urls.has(product.url),"Repeated product URL");
      urls.add(product.url);
      incoming.push({name:product.name,url:product.url});
    }
    const previousStore=beforeMap.get(entry.name);
    const oldUrls=new Set((previousStore?.items||[]).map(i=>i.url));
    pageMovement+=incoming.filter(i=>!oldUrls.has(i.url)).length;
    const saved=observedMap.get(entry.name);
    // Enrolment requires a verified first capture and no prior snapshot.
    // A missing ledger for an existing shop is damage, not enrolment.
    const enrolling=!migrating&&!previousStore&&!saved&&incoming.length>=3&&
      coverage?.verifiedStores.includes(entry.name)===true&&
      !history.events.some(e=>e?.store===entry.name);
    const seed=migrating?[
      ...(previousStore?.items||[]),
      ...(previouslyReported.get(entry.name)||[])
    ]:enrolling?[]:saved?.items;
    if(!migrating && !Array.isArray(seed))
      throw Error("PRODUCT_OBSERVED_STORE_MISSING");
    const unique=new Set(observedIdentities(seed||[],migrating?1:observed.schemaVersion));
    // A v2 ledger that lost an identity from its last verified sample must
    // fail closed rather than advertise the old item as newly observed.
    if(!migrating&&observed.schemaVersion===2&&
       [...oldUrls].some(url=>!unique.has(productIdentity(url))))
      throw Error("PRODUCT_OBSERVED_BASELINE_MISSING");
    const startedAt=enrolling?coverage.checkedAt:saved?.startedAt;
    const start=Date.parse(startedAt??observed?.startedAt);
    if(!migrating&&(!Number.isFinite(start)||start>now.getTime()))
      throw Error("PRODUCT_OBSERVED_START_INVALID");
    const eligible=!migrating&&!!previousStore&&Date.parse(coverage?.checkedAt||stamp)-start>=WARMUP_MS;
    const added=[];
    for(const item of incoming){
      const key=productIdentity(item.url);
      if(unique.has(key))continue;
      unique.add(key);
      newObservations++;
      if(eligible&&(!coverage||coverage.verifiedStores.includes(entry.name))){
        added.push(item);
        newEvents.push({
          detectedAt:coverage?.checkedAt||stamp,store:entry.name,name:item.name,
          url:item.url,inventory:storeMap.get(entry.name).inventory
        });
      }
    }
    if(migrating){
      // At migration include the current page, too: all prior "new" events
      // were generated by comparing rotating first-page samples.
      for(const item of incoming)unique.add(productIdentity(item.url));
    }
    if(unique.size>MAX_SEEN_PER_STORE)throw Error("PRODUCT_OBSERVED_LIMIT");
    seenStores.push({name:entry.name,...(startedAt?{startedAt}:{}),items:[...unique]});
    snapshot.push({name:entry.name,items:incoming});
    diff.push({
      name:entry.name,inventory:storeMap.get(entry.name).inventory,
      initialBaseline:migrating||!previousStore,
      added,removedCount:previousStore?
        (previousStore.items||[]).filter(i=>!urls.has(i.url)).length:0
    });
  }
  const prevObserved=(observed?.stores||[]).map(s=>s.name);
  for(const name of prevObserved)
    if(!knownStores.has(name))throw Error("PRODUCT_OBSERVED_UNKNOWN_STORE");
  const unchanged=JSON.stringify((previous?.stores||[]).map(s=>({name:s.name,items:s.items})))===
    JSON.stringify(snapshot);
  const kept=migrating?[]:uniqueEvents(history.events,now.getTime(),weekly);
  const all=uniqueEvents([...newEvents,...kept],now.getTime(),weekly);
  return {
    snapshot:unchanged&&!coverage?null:{schemaVersion:1,
      updatedAt:weekly&&coverage?.verifiedStores.length?coverage.checkedAt:unchanged?previous.updatedAt:stamp,stores:snapshot,
      ...(coverage?{coverage}:{})},
    diff:{schemaVersion:1,updatedAt:stamp,
      notice:"新規掲載は入荷・再入荷を保証しません。公式商品一覧の表示範囲だけを監視しています。",
      stores:diff},
    history:{schemaVersion:1,lastComparedAt:stamp,retentionDays:weekly?9:30,
      ...(coverage?{coverage}:{}),
      events:all},
    observed:{schemaVersion:2,startedAt:migrating?stamp:observed.startedAt,
      warmupHours:24,stores:seenStores},
    addedCount:newEvents.length,
    pageMovementCount:pageMovement,newObservations,
    migrating,changed:!unchanged
  };
}
function main(){
  const input=read(inputPath);
  if(input.privateFeed||(fs.existsSync(historyPath)&&read(historyPath).privateRef)){
    console.log("Private capture only. No comparison or timestamp change.");
    return;
  }
  if(input.publicationApproved!==true){
    console.log("Product link processing disabled until source/usage approval.");return;
  }
  const source=fs.readFileSync("stores.js","utf8"),ctx={window:{}};
  vm.runInNewContext(source,ctx,{timeout:1000});
  const catalog=Array.from(ctx.window.HARIMA_STORES||[]).filter(s=>s.inventory);
  const storeMap=new Map(catalog.map(s=>[s.name,s]));
  const previous=fs.existsSync(snapshotPath)?read(snapshotPath):null;
  const history=fs.existsSync(historyPath)?read(historyPath):{schemaVersion:1,events:[]};
  const observed=fs.existsSync(observedPath)?read(observedPath):null;
  const result=build({input,previous,history,observed,storeMap});
  if(!input.stores.length){console.log("No approved product records; no publication.");return;}
  if(result.snapshot)fs.writeFileSync(snapshotPath,JSON.stringify(result.snapshot,null,2)+"\n");
  fs.writeFileSync(diffPath,JSON.stringify(result.diff,null,2)+"\n");
  fs.writeFileSync(historyPath,JSON.stringify(result.history,null,2)+"\n");
  fs.writeFileSync(observedPath,JSON.stringify(result.observed,null,2)+"\n");
  console.log("PRODUCT_LINK_DIFF:",
    result.addedCount,"new unseen links;",
    result.newObservations,"first observations;",
    result.pageMovementCount,"front-page rotations;",
    result.migrating?"FIRST_BASELINE_NO_ALERTS":"known URL ledger active");
}
if(require.main===module){
  try{main()}catch(error){console.error(error);process.exitCode=1;}
}
module.exports={build,validItem,uniqueEvents};
