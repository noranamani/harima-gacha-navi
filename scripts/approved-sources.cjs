"use strict";
// Legacy scope only. A directory entry, an X link or a publication flag alone
// never enrolls a new endpoint. New adapters have a separate rights review.
const fs=require("node:fs");
const {onHold}=require("./source-policy.cjs");
const {extractOfficialProducts}=require("./official-product-links.cjs");
const BAND="/others/(?:gashapon-bandai-officialshop|capsule-toy-store)/store/";
const bandai=new RegExp("^https://bandainamco-am\\.co\\.jp"+BAND+"[A-Za-z0-9_-]+/item/$");
function readRegister(){
  return JSON.parse(fs.readFileSync("config/source-register.json","utf8"));
}
function targets(stores,approval,register=readRegister()){
  const index=new Map(),ids=new Set(),result=new Map();
  for(const row of register){
    if(!/^hg-\d{4,}$/.test(row.id)||ids.has(row.id)||!row.legacyName||index.has(row.legacyName))
      throw Error("SOURCE_REGISTER_AMBIGUOUS");
    ids.add(row.id);
    index.set(row.legacyName,row);
  }
  const approved=new Set(approval?.publicationApproved===true?approval.stores.map(s=>s.name):[]);
  for(const s of stores){
    const row=index.get(s.name),url=s.inventory||s.official;
    if(!row||!["bandai","metadata"].includes(row.mode)||row.url!==url||!/^https:\/\//.test(url))continue;
    if(onHold(url))continue;
    const u=new URL(url);
    if(u.username||u.password||u.port||u.hash||/(^|\.)(x|twitter)\.com$/.test(u.hostname))continue;
    const inventory=row.mode==="bandai";
    if(inventory?(!bandai.test(url)||s.inventory!==s.official+"item/"):!!s.inventory)continue;
    if(result.has(url)){
      // A shared feed must never be copied to another shop's card.
      if(inventory||!result.get(url).monitorContent)throw Error("SHARED_STORE_INVENTORY");
      result.get(url).names.push(s.name);
      continue;
    }
    result.set(url,{names:[s.name],sourceId:row.mode+"-"+row.id,monitorContent:!inventory,
      captureProducts:inventory&&approved.has(s.name)});
  }
  return result;
}
function fromResponse(url,response,html){
  if(!bandai.test(url)||response.url!==url||response.redirected||!response.ok||
     typeof html!=="string"||html.length>600000)return [];
  return extractOfficialProducts(html,url).slice(0,20).filter(x=>x.name.length<=64);
}
function observedLedger(){
  const file="data/product-links-observed.json";
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):null;
}
module.exports={readRegister,targets,fromResponse,observedLedger};
