#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const crypto = require("node:crypto");
const {extractOfficialProducts,updateApprovedProducts,withCapture} = require("./official-product-links.cjs");
const source = fs.readFileSync("stores.js", "utf8");
const sandbox = {window: {}};
vm.runInNewContext(source, sandbox, {timeout: 1000});
const stores = sandbox.window.HARIMA_STORES;
const file = "data/page-status.json";
let previous = {pages: {}};
try { previous = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const pages = {};
const approvedPath = "data/product-links-input.json";
const approved = JSON.parse(fs.readFileSync(approvedPath, "utf8"));
const approvedNames = new Set(approved.publicationApproved === true ?
  approved.stores.map(s => s.name) : []);
const productObservations = new Map();
const now = new Date().toISOString();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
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
async function inspect(url, monitorContent, captureProducts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, {method: "GET", redirect: "follow", signal: controller.signal,
      headers: {"User-Agent": "HarimaGachaNavi-MetadataCheck/1.0"}});
    if (!response.ok) return {errorCode: "HTTP_" + response.status};
    const html = (await response.text()).slice(0, 600000);
    const match = html.match(/最終更新日[：:\s\u00a0]*(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})\s+(\d{1,2}):(\d{2})/);
    const publishedUpdate = match ? [match[1], match[2].padStart(2,"0"), match[3].padStart(2,"0")].join("-") + " " + match[4].padStart(2,"0") + ":" + match[5] : null;
    const lastModified = response.headers.get("last-modified");
    const etag = response.headers.get("etag");
    const content = monitorContent ? extractText(html) : "";
    const contentHash = content.length >= 80 ? crypto.createHash("sha256").update(content).digest("hex") : null;
    return {etag: etag || null, lastModified: lastModified && !Number.isNaN(Date.parse(lastModified)) ? lastModified : null, publishedUpdate, contentHash,
      // A redirected catalogue is not evidence for the original store.
      products: captureProducts && response.url===new URL(url).href ?
        extractOfficialProducts(html,url) : null};
  } catch (error) {
    return {errorCode: error?.name === "AbortError" || error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR"};
  } finally { clearTimeout(timer); }
}
(async () => {
  const targets = new Map();
  for (const store of stores) {
    const url = store.inventory || store.official;
    if (!url || !/^https:\/\//.test(url)) continue;
    // Shared chain directory pages are not store-specific: their changes cannot be attributed to a store.
    if (!store.inventory && /\/shoplist\/?(?:\?.*)?$/.test(url)) continue;
    if (!targets.has(url)) targets.set(url, {names: [], monitorContent: !store.inventory, captureProducts: false});
    if (store.inventory && approvedNames.has(store.name)) targets.get(url).captureProducts = true;
    targets.get(url).names.push(store.name);
  }
  for (const [url, target] of targets) {
    const old = previous.pages?.[url] || {};
    const metadata = await inspect(url, target.monitorContent, target.captureProducts);
    if (metadata && !metadata.errorCode && Array.isArray(metadata.products) && metadata.products.length) {
      for (const name of target.names) if (approvedNames.has(name)) productObservations.set(name, metadata.products);
    }
    const entry = {...old, name: target.names.join(" / "), lastAttemptAt: now};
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
    pages[url] = entry;
    console.log(entry.status + " " + url);
    await pause(400);
  }
  fs.mkdirSync("data", {recursive: true});
  fs.writeFileSync(file, JSON.stringify({schemaVersion: 1, lastCheckedAt: now, pages}, null, 2) + "\n");
  if (approved.publicationApproved === true) {
    const next=updateApprovedProducts(approved,productObservations);
    // A successful metadata request can still contain a truncated product list.
    // Record the shops that passed product validation, including unchanged lists.
    fs.writeFileSync(approvedPath,JSON.stringify(withCapture(next,now),null,2)+"\n");
    console.log("PRODUCT_CAPTURE: sampled "+productObservations.size+" approved stores, updated "+next.updated+", partial skipped "+next.skipped);
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
