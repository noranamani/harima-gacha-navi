"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {compareFeed}=require("./cloudflare-feed-audit.cjs");
const now=Date.parse("2026-12-07T00:20:00Z");
const page={schemaVersion:1,lastCheckedAt:"2026-12-07T00:08:00Z",pages:{test:{status:"OK"}}};
const history={schemaVersion:1,lastComparedAt:page.lastCheckedAt,events:[{name:"sample"}]};
test("equal generation and content are verified, not merely equal timestamps",()=>{
 assert.deepEqual(compareFeed("page-status.json","lastCheckedAt",page,JSON.parse(JSON.stringify(page)),now),{status:"EXACT_MATCH",lagMinutes:0});
 assert.equal(compareFeed("product-links-history.json","lastComparedAt",history,{...history,events:[{name:"sample"}]},now).status,"EXACT_MATCH");
 assert.throws(()=>compareFeed("page-status.json","lastCheckedAt",page,{...page,pages:{}},now),/FEED_CONTENT_MISMATCH/);
 assert.throws(()=>compareFeed("product-links-history.json","lastComparedAt",history,{...history,events:[]},now),/FEED_CONTENT_MISMATCH/);
});
test("updates in flight require another observation; stale, future and invalid feeds fail",()=>{
 const check=live=>compareFeed("page-status.json","lastCheckedAt",page,live,now);
 assert.equal(check({...page,lastCheckedAt:"2026-12-07T00:18:00Z"}).status,"GENERATION_CHANGED_RETRY");
 assert.throws(()=>check({...page,lastCheckedAt:"2026-12-06T23:45:00Z"}),/FEED_GENERATION_LAG/);
 assert.throws(()=>check({...page,lastCheckedAt:"2026-12-06T23:00:00Z"}),/FEED_STALE/);
 assert.throws(()=>check({...page,lastCheckedAt:"2026-12-07T00:21:00Z"}),/FEED_TIMESTAMP_INVALID/);
 assert.throws(()=>check({...page,pages:[]}),/FEED_SCHEMA_INVALID/);
});
