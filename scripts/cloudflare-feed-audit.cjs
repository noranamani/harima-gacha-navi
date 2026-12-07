"use strict";
// Compare actual public JSON generations, without disclosing product data.
const {isDeepStrictEqual}=require("node:util");
function compareFeed(name,key,source,live,now=Date.now()){
 const valid=x=>x&&x.schemaVersion===1&&(name==="page-status.json"?x.pages&&typeof x.pages==="object"&&!Array.isArray(x.pages):name==="product-links-history.json"&&Array.isArray(x.events));
 if(!valid(source)||!valid(live))throw Error("FEED_SCHEMA_INVALID");
 const a=Date.parse(source[key]),b=Date.parse(live[key]);
 if(!Number.isFinite(a)||!Number.isFinite(b)||!Number.isFinite(now)||a>now||b>now)throw Error("FEED_TIMESTAMP_INVALID");
 if(now-b>=60*60000||now-a>=60*60000)throw Error("FEED_STALE");
 if(Math.abs(a-b)>20*60000)throw Error("FEED_GENERATION_LAG");
 if(a!==b) return {status:"GENERATION_CHANGED_RETRY",lagMinutes:(a-b)/60000};
 if(!isDeepStrictEqual(source,live))throw Error("FEED_CONTENT_MISMATCH");
 return {status:"EXACT_MATCH",lagMinutes:0};
}
module.exports={compareFeed};
