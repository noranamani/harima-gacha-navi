"use strict";
// Manual importer. Reuse the same approved-store parser and evidence rules
// as the metadata workflow. No extra sources, retries, or trusted redirects.
const fs=require("node:fs"),vm=require("node:vm");
const {extractOfficialProducts,updateApprovedProducts,withCapture}=require("./official-product-links.cjs");
const file="data/product-links-input.json";
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function collect(config,stores,request,pause){
  if(config.publicationApproved!==true)throw Error("PRODUCT_CAPTURE_NOT_APPROVED");
  const approved=new Set(config.stores.map(s=>s.name));
  const observations=new Map();
  const started=new Date().toISOString();
  for(const store of stores){
    if(!approved.has(store.name)||typeof store.inventory!=="string"||
       store.inventory!==store.official+"item/"||
       !/^https:\/\/bandainamco-am\.co\.jp\/others\/(?:gashapon-bandai-officialshop|capsule-toy-store)\/store\/[A-Za-z0-9_]+\/item\/$/.test(store.inventory))continue;
    try{
      const response=await request(store.inventory,{headers:{
        "User-Agent":"HarimaGachaNavi-LinkMonitor/1.0 (non-commercial reference links)",
        "Accept":"text/html"},redirect:"error",signal:AbortSignal.timeout(12000)});
      if(!response.ok||response.url!==store.inventory)continue;
      const items=extractOfficialProducts((await response.text()).slice(0,600000),store.inventory);
      observations.set(store.name,items);
    }catch{ /* Keep previous data. Do not print request or session details. */ }
    finally{await pause(1200);}
  }
  return withCapture(updateApprovedProducts(config,observations),started);
}
async function main(){
  const config=JSON.parse(fs.readFileSync(file,"utf8"));
  if(config.publicationApproved!==true){console.log("Product link import disabled.");return;}
  const ctx={window:{}};
  vm.runInNewContext(fs.readFileSync("stores.js","utf8"),ctx,{timeout:1000});
  const next=await collect(config,Array.from(ctx.window.HARIMA_STORES),fetch,delay);
  console.log("Approved shops checked:",next.capture.verifiedStores.length,"of",next.stores.length);
  fs.writeFileSync(file,JSON.stringify(next,null,2)+"\n");
}
if(require.main===module)main().catch(()=>{console.error("PRODUCT_CAPTURE_FAILED");process.exitCode=1;});
module.exports={collect};
