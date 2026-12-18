"use strict";
// Manual importer. Reuse the same approved-store parser and evidence rules
// as the metadata workflow. No extra sources, retries, or trusted redirects.
const fs=require("node:fs"),vm=require("node:vm");
const {updateApprovedProducts,withCapture}=require("./official-product-links.cjs");
const {targets,fromResponse,observedLedger}=require("./approved-sources.cjs");
const file="data/product-links-input.json";
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function collect(config,stores,request,pause,register,observed=null){
  if(config.publicationApproved!==true)throw Error("PRODUCT_CAPTURE_NOT_APPROVED");
  const observations=new Map();
  const started=new Date().toISOString();
  for(const [url,source] of targets(stores,config,register)){
    if(!source.captureProducts)continue;
    try{
      const response=await request(url,{headers:{
        "User-Agent":"HarimaGachaNavi-LinkMonitor/1.1 (+https://harima-gacha-navi.pages.dev/about)",
        "Accept":"text/html"},redirect:"error",signal:AbortSignal.timeout(12000)});
      if(!response.ok||response.url!==url)continue;
      const items=fromResponse(url,response,await response.text());
      observations.set(source.names[0],items);
    }catch{ /* Keep previous data. Do not print request or session details. */ }
    finally{await pause(1200);}
  }
  return withCapture(updateApprovedProducts(config,observations,observed),started);
}
async function main(){
  const config=JSON.parse(fs.readFileSync(file,"utf8"));
  if(config.publicationApproved!==true){console.log("Product link import disabled.");return;}
  const ctx={window:{}};
  vm.runInNewContext(fs.readFileSync("stores.js","utf8"),ctx,{timeout:1000});
  const next=await collect(config,Array.from(ctx.window.HARIMA_STORES),fetch,delay,undefined,observedLedger());
  console.log("Approved shops checked:",next.capture.verifiedStores.length,"of",next.stores.length);
  fs.writeFileSync(file,JSON.stringify(next,null,2)+"\n");
}
if(require.main===module)main().catch(()=>{console.error("PRODUCT_CAPTURE_FAILED");process.exitCode=1;});
module.exports={collect};
