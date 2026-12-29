#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const crypto = require("node:crypto");
const {updateApprovedProducts,withCapture} = require("./official-product-links.cjs");
const {targets: approvedTargets,fromResponse,observedLedger}=require("./approved-sources.cjs");
const source = fs.readFileSync("stores.js", "utf8");
const sandbox = {window: {}};
vm.runInNewContext(source, sandbox, {timeout: 1000});
const stores = sandbox.window.HARIMA_STORES;
const file = "data/page-status.json";
let previous = {pages: {}};
try { previous = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const pages = require("./source-policy.cjs").retained(previous.pages);
const approvedPath = "data/product-links-input.json";
const approved = JSON.parse(fs.readFileSync(approvedPath, "utf8"));
if(approved.privateFeed)throw Error("USE_PRIVATE_CAPTURE");
const approvedNames = new Set(approved.publicationApproved === true ?
  approved.stores.map(s => s.name) : []);
const productObservations = new Map();
const now = new Date().toISOString();
const {transport,blocked,digest}=require("./source-http.cjs");
const get=transport();
const counters={requests:0,notModified:0,held:0};
const existing={...previous.pages};
function extractText(html) {
  // Strip volatile scripts, styles, comments and markup. Avoid tracking counters, tokens and query strings.
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
    html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
    html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
  return main.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|form)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 150000);
}
async function inspect(url, monitorContent, captureProducts, old, sample) {
    counters.requests++;
    const hit=await get(url,old,sample);
    if(hit.errorCode||hit.unchanged)return hit;
    const {response,body}=hit;
    const html = body.slice(0, 600000);
    const match = html.match(/最終更新日[：:\s\u00a0]*(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})\s+(\d{1,2}):(\d{2})/);
    const publishedUpdate = match ? [match[1], match[2].padStart(2,"0"), match[3].padStart(2,"0")].join("-") + " " + match[4].padStart(2,"0") + ":" + match[5] : null;
    const lastModified = response.headers.get("last-modified");
    const etag = response.headers.get("etag");
    const content = monitorContent ? extractText(html) : "";
    const contentHash = content.length >= 80 ? crypto.createHash("sha256").update(content).digest("hex") : null;
    return {etag: etag || null, lastModified: lastModified && !Number.isNaN(Date.parse(lastModified)) ? lastModified : null, publishedUpdate, contentHash,
      // A redirected catalogue is not evidence for the original store.
      products: captureProducts ? fromResponse(url,response,body) : null};

}
(async () => {
  const targets = approvedTargets(stores,approved);
  if(!targets.size)throw Error("NO_REGISTERED_TARGETS");
  for (const [url, target] of targets) {
    const old = previous.pages?.[url] || {};
    if(blocked(existing,url,Date.now())){
      counters.held++;
      pages[url]={...old,name:target.names.join(" / "),status:old.accessHold||old.retryAfter?"UNAVAILABLE":"HELD"};
      continue;
    }
    const sample=target.captureProducts?approved.stores.find(s=>s.name===target.names[0]).items:null;
    const metadata = await inspect(url,target.monitorContent,target.captureProducts,old,sample);
    if(metadata.unchanged){
      counters.notModified++;
      if(sample)productObservations.set(target.names[0],sample);
      existing[url]=pages[url]={...old,lastSuccessAt:now,lastAttemptAt:now};
      continue;
    }
    if (metadata && !metadata.errorCode && Array.isArray(metadata.products) && metadata.products.length) {
      for (const name of target.names) if (approvedNames.has(name)) productObservations.set(name, metadata.products);
    }
    const entry = {...old, name: target.names.join(" / "), lastAttemptAt: now};
    delete entry.retryAfter;
    delete entry.sampleHash;
    if(metadata.accessHold)entry.accessHold=true;
    if(metadata.retryAfter)entry.retryAfter=metadata.retryAfter;
    if (metadata && !metadata.errorCode && (metadata.publishedUpdate || metadata.etag || metadata.lastModified || metadata.contentHash || metadata.products?.length)) {
      entry.lastSuccessAt = now;
      entry.firstUnavailableAt = null;
      entry.consecutiveUnavailable = 0;
      entry.lastErrorCode = null;
      const nextPublished = metadata.publishedUpdate || null;
      const {contentHash, products, ...headers} = metadata;
      const changed = !!(target.monitorContent && old.contentHash && contentHash && old.contentHash !== contentHash);
      const newObservation = old.status !== "OBSERVED" || old.publishedUpdate !== nextPublished ||
        ["etag", "lastModified"].some(key => (old.metadata?.[key] || null) !== (headers[key] || null)) ||
        (!!target.monitorContent && old.contentHash !== contentHash);
      if (newObservation) {
        entry.checkedAt = now;
        entry.metadata = headers;
        entry.publishedUpdate = nextPublished;
        if (target.monitorContent) {
          entry.contentHash = contentHash;
          if (changed) entry.contentChangedAt = now;
        }
      }
      if (!target.monitorContent && old.metadata && ["etag", "lastModified"].some(key => old.metadata[key] && headers[key] && old.metadata[key] !== headers[key])) {
        entry.metadataChangedAt = now;
      }
      entry.status = "OBSERVED";
    } else {
      entry.status = "UNAVAILABLE";
      entry.firstUnavailableAt = old.status === "UNAVAILABLE" && old.firstUnavailableAt || now;
      entry.consecutiveUnavailable = old.status === "UNAVAILABLE" ? Math.min(100000, (Number(old.consecutiveUnavailable) || 0) + 1) : 1;
      entry.lastErrorCode = metadata?.errorCode || "UNVERIFIABLE_PAGE";
    }
    existing[url]=pages[url] = entry;
    console.log(entry.status + " " + url);

  }
  fs.mkdirSync("data", {recursive: true});

  if (approved.publicationApproved === true) {
    const next=updateApprovedProducts(approved,productObservations,observedLedger());
    for(const [url,t] of targets){
      if(t.captureProducts&&next.verifiedStores.includes(t.names[0]))
        pages[url].sampleHash=digest(productObservations.get(t.names[0]));
    }
    // A successful metadata request can still contain a truncated product list.
    // Record the shops that passed product validation, including unchanged lists.
    fs.writeFileSync(approvedPath,JSON.stringify(withCapture(next,now),null,2)+"\n");
    console.log("PRODUCT_CAPTURE: sampled "+productObservations.size+" approved stores, updated "+next.updated+", partial skipped "+next.skipped);
  }
  // Pass labels only inside the isolated temporary directory of private-capture.
  const regionalEvents=[];
  let linkCounts=previous.linkCounts;
  if(approved.publicationApproved===true){
    try{
      const counts=require("./source-counts.cjs");
      linkCounts=await counts.check(counts.sources(stores),linkCounts,existing,(...args)=>{counters.requests++;return get(...args);},Date.now(),regionalEvents);
    }catch(error){console.warn("LISTING_CHECK_SKIPPED",error.message);}
  }else linkCounts=undefined;
  fs.writeFileSync(file, JSON.stringify({schemaVersion: 1, lastCheckedAt: now, pages,linkCounts,trends:previous.trends}, null, 2) + "\n");
  if(process.argv.includes("--private-regional")&&regionalEvents.length)
    fs.writeFileSync("regional-events.json",JSON.stringify(regionalEvents),{mode:0o600,flag:"wx"});
  console.log("HTTP_SUMMARY",counters);
})().catch(error => {console.error(error); process.exitCode = 1;});
