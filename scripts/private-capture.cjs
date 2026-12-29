"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),vm=require("node:vm");
const {execFileSync}=require("node:child_process");
const {build,uniqueEvents}=require("./build-product-link-diff.cjs");
const {digest}=require("./source-http.cjs");
const {readCapture}=require("./official-product-links.cjs");
const endpoint="https://harima-gacha-feed.noranamani.workers.dev/weekly/";
const file=k=>"data/product-links-"+k+".json";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const write=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+"\n");
function bind(input,h,s,pair){
  if(!input.privateFeed||h.privateRef!==s.privateRef||h.privateSlot!==s.privateSlot||
     h.events.length||[...input.stores,...s.stores].some(x=>x.items.length)||
     digest(pair)!==h.privateRef||pair.history.lastComparedAt!==h.lastComparedAt||
     pair.snapshot.updatedAt!==s.updatedAt||
     digest(input.stores.map(x=>x.name))!==digest(pair.snapshot.stores.map(x=>x.name)))
    throw Error("GENERATION_MISMATCH");
  const restored={...input,stores:pair.snapshot.stores};
  delete restored.privateFeed;
  readCapture(restored,new Date());
  return restored;
}
function separate(input,result,lastSlot,now){
  const {snapshot,history,diff,observed}=result;
  const pair={history,snapshot};
  const id={privateRef:digest(pair),privateSlot:lastSlot===undefined?0:(lastSlot+1)%3};
  const stores=snapshot.stores.map(({name})=>({name,items:[]}));
  const publicChecks=history.events.filter(e=>now-Date.parse(e.detectedAt)<28800000)
    .map(({detectedAt,store,name,url,inventory})=>({detectedAt,hash:digest({detectedAt,store,name,url,inventory})}));
  const {lastComparedAt,coverage}=history;
  return {pair,files:{
    input:{...input,privateFeed:true,stores},
    snapshot:{...snapshot,...id,stores},
    history:{schemaVersion:1,...id,lastComparedAt,coverage,retentionHours:8,publicChecks,events:[]},
    diff:{...diff,stores:diff.stores.map(x=>({...x,addedCount:x.added.length,added:[]}))},
    observed
  }};
}
async function request(slot,body){
  const secret=process.env.GACHA_WEEKLY_WRITER;
  if(![0,1,2].includes(slot)||!/^[0-9a-f]{64}$/.test(secret||""))throw Error("CONFIG");
  const r=await fetch(endpoint+slot,{method:body?"PUT":"GET",body:body&&JSON.stringify(body),
    redirect:"error",signal:AbortSignal.timeout(25000),
    headers:{Authorization:"Bearer "+secret,"content-type":"application/json"}});
  if(!r.ok)throw Error("STORE_"+r.status);
  return r.json();
}
async function capture(root,transfer=request,inspect){
  const source=p=>path.join(root,p),get=k=>read(source(file(k)));
  let input=get("input"),previous=get("snapshot"),history=get("history");
  const observed=get("observed"),slot=history.privateSlot;
  if(observed.schemaVersion!==2||!input.publicationApproved||input.stores.length!==8)
    throw Error("BASELINE_INVALID");
  if(input.privateFeed||previous.privateRef||history.privateRef||slot!==undefined){
    const pair=await transfer(slot);
    input=bind(input,history,previous,pair);
    ({history,snapshot:previous}=pair);
  }else if(history.retentionDays!==30||!history.coverage||
    digest(input.stores)!==digest(previous.stores))throw Error("LEGACY_MISMATCH");
  readCapture(input,new Date());
  // Keep the weekly snapshot, coverage and 9-day comparison scoped to
  // the original stores. The Worker exposes the combined 8-hour tail.
  const regional=history.events.filter(e=>e.regional===true);
  history={...history,events:history.events.filter(e=>e.regional!==true)};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"gacha-private-"));
  const temp=p=>path.join(dir,p);
  try{
    for(const sub of ["data","config"])fs.mkdirSync(temp(sub));
    for(const p of ["stores.js","config/source-register.json","data/page-status.json",file("observed")])
      fs.copyFileSync(source(p),temp(p));
    write(temp(file("input")),input);
    if(inspect)inspect(dir);
    else execFileSync(process.execPath,[path.join(__dirname,"check-page-updates.cjs"),"--private-regional"],
      {cwd:dir,stdio:"inherit",env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot||""}});
    // Retain 403/429 decisions even if the private write fails.
    fs.copyFileSync(temp("data/page-status.json"),source("data/page-status.json"));
    input=read(temp(file("input")));
    const ctx={window:{}};
    vm.runInNewContext(fs.readFileSync(temp("stores.js"),"utf8"),ctx,{timeout:1000});
    const storeMap=new Map(ctx.window.HARIMA_STORES.map(x=>[x.name,x]));
    const now=new Date();
    const result=build({input,previous,observed,history,storeMap,now,weekly:true});
    if(!result.snapshot?.coverage||result.migrating||result.snapshot.stores.some(x=>x.items.length>20))
      throw Error("INVALID_SAMPLE");
    try{
      const status=read(temp("data/page-status.json")).linkCounts;
      const labels=temp("regional-events.json");
      const latest=fs.existsSync(labels)?read(labels):[];
      const allowed=new Map(require("./source-counts.cjs").sources([...storeMap.values()]).map(s=>[s.name,s.url]));
      const recent=uniqueEvents([...regional,...latest],+now,true).filter(e=>
        e.regional===true&&+now-Date.parse(e.detectedAt)<28800000&&
        status?.policy?.allow===true&&allowed.has(e.store)&&allowed.get(e.store)===e.inventory&&
        status.stores[e.inventory]?.name===e.store&&!input.stores.some(s=>s.name===e.store));
      if(recent.length+result.history.events.length<=20000)result.history.events.push(...recent);
    }catch{console.warn("REGIONAL_LABELS_SKIPPED");}
    const {pair,files}=separate(input,result,slot,now);
    const saved=await transfer(files.history.privateSlot,pair);
    if(saved.ref!==files.history.privateRef)throw Error("STORE_MISMATCH");
    for(const [k,v] of Object.entries(files))write(source(file(k)),v);
    // This optional summary must never block publication or the next capture.
    try{
      const file=source("data/page-status.json"),status=read(file);
      const shops=require("./regional-catalog.cjs").directory();
      status.trends=require("./listing-trends.cjs").roll(status.trends||require("../config/trend-seed.json"),
        status,files.history,files.diff,shops);
      fs.writeFileSync(file+".tmp",JSON.stringify(status,null,2)+"\n");
      fs.renameSync(file+".tmp",file);
    }catch{console.warn("TREND_SUMMARY_SKIPPED");}
    console.log("PRIVATE_CAPTURE_OK",result.addedCount,"new;",files.history.publicChecks.length,"recent;");
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
if(require.main===module)capture(process.cwd()).catch(err=>{
  console.error("PRIVATE_CAPTURE_HOLD",/^STORE_\d{3}$/.test(err.message)?err.message:"CHECK_GENERATION");
  process.exitCode=1;
});
module.exports={bind,separate,capture};
