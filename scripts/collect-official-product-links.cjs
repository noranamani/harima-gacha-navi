"use strict";
// Manual importer. Reuse the same approved-store parser and evidence rules
// as the metadata workflow. No extra sources, retries, or trusted redirects.
const {updateApprovedProducts,withCapture}=require("./official-product-links.cjs");
const {targets,fromResponse,observedLedger}=require("./approved-sources.cjs");
async function collect(config,stores,request,pause,register,observed=null){
  if(request===global.fetch)throw Error("USE_SCHEDULED_MONITOR");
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
// Only injected requests in offline fixtures. No second production GET path.
if(require.main===module){
  console.error("Use the main page-updates workflow to preserve holds and validators.");
  process.exitCode=1;
}
module.exports={collect};
