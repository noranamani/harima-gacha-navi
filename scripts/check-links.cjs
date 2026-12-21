#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const {onHold}=require("./source-policy.cjs");

const source = fs.readFileSync("stores.js", "utf8");
const sandbox = {window: {}};
vm.runInNewContext(source, sandbox, {timeout: 1000});
const stores = sandbox.window.HARIMA_STORES;
if (!Array.isArray(stores)) throw new Error("stores.js did not define HARIMA_STORES");
const urls = new Map();
for (const store of stores) {
  for (const field of ["x", "official", "inventory"]) {
    if (!store[field]) continue;
    const url = new URL(store[field]);
    if (url.protocol !== "https:") throw new Error("Non-HTTPS link: " + url.href);
    const refs = urls.get(url.href) || [];
    refs.push(store.name + " (" + field + ")");
    urls.set(url.href, refs);
  }
}

// A weekly report must never retry a denied source or add new hosts.
const previous=JSON.parse(fs.readFileSync("data/page-status.json","utf8"));
function probe(url){
  const item=previous.pages[url]||previous.pages[decodeURI(url)];
  if(!item)return {status:"SKIPPED",detail:"Not monitored; HTTPS format only"};
  const age=Date.now()-Date.parse(item.lastSuccessAt);
  if(item.status!=="OBSERVED"||!(age>=0&&age<3*3600000))
    return {status:"REVIEW",detail:"Monitor held, unavailable or stale"};
  return {status:"OK",detail:"Verified by scheduled monitor"};
}
function escapeCell(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
(async () => {
  const results = [];
  for (const [url, refs] of urls) {
    const parsed = new URL(url);
    const isX = ["x.com", "www.x.com", "twitter.com", "www.twitter.com"].includes(parsed.hostname);
    const skip=isX||onHold(url);
    const result = skip
      ? {status: "SKIPPED", detail: (isX?"X":"Source policy hold")+": HTTPS format only, HTTP check omitted"}
      : await probe(url);
    results.push({url, refs, ...result});
    console.log(result.status + " " + result.detail + " " + url);

  }
  const counts = Object.fromEntries(["OK", "REVIEW", "BROKEN_CANDIDATE", "SKIPPED"].map(s => [s, results.filter(r => r.status === s).length]));
  const date = new Date().toISOString().slice(0, 10);
  const lines = [
    "# Weekly official link check — " + date,
    "",
    "Checks " + stores.length + " stores / " + results.length + " unique URLs. HTTP results are **not proof of closure or inventory**.",
    "",
    "- OK: " + counts.OK,
    "- Needs manual review (bot blocking, network issues, etc.): " + counts.REVIEW,
    "- Repeated 404/410 (candidate for manual review): " + counts.BROKEN_CANDIDATE,
    "- X and policy holds skipped (HTTPS format only): " + counts.SKIPPED,
    "",
    "| Status | Link | Used by | Detail |",
    "|---|---|---|---|"
  ];
  for (const r of results) {
    lines.push("| " + r.status + " | " + escapeCell(r.url) + " | " + escapeCell(r.refs.join(", ")) + " | " + escapeCell(r.detail) + " |");
  }
  fs.mkdirSync("reports", {recursive: true});
  fs.writeFileSync("reports/link-check-latest.md", lines.join("\n") + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  console.log(JSON.stringify(counts));
})().catch(error => {console.error(error); process.exitCode = 1;});
