"use strict";
// Read-only migration path. Do not replace the v1 input/seen/weekly feeds or
// bundle yesterday's product history into the public Pages build.
const {officialProduct,productIdentity,observedIdentities}=require("./official-product-links.cjs");
const {geography}=require("./regional-catalog.cjs");
const {uniqueEvents}=require("./build-product-link-diff.cjs");
function partition(shops,history,observed,now=Date.now(),geo=geography()){
  const compared=Date.parse(history.lastComparedAt);
  if(!Number.isFinite(now)||!Number.isFinite(compared)||compared>now||
    history.schemaVersion!==1||![1,2].includes(observed.schemaVersion)||
    !Array.isArray(observed.stores)||!Array.isArray(history.events))throw Error("REGIONAL_INPUT");
  const map=new Map(),byShop=new Map(),parts=new Map(),ids=new Set();
  for(const s of shops){
    if(!s.inventory||s.closed)continue;
    if(ids.has(s.id)||map.has(s.name))throw Error("REGIONAL_DUPLICATE");
    ids.add(s.id);
    map.set(s.name,s);
  }
  for(const record of observed.stores){
    const s=map.get(record.name);
    if(!s)continue; // retired store: leave its ledger in v1, issue no events
    if(byShop.has(s.id))throw Error("REGIONAL_LEDGER");
    let known;
    try{known=new Set(observedIdentities(record.items,observed.schemaVersion));}
    catch{throw Error("REGIONAL_LEDGER");}
    const pref=s.area.slice(0,2),district=geo.areas.get(s.area)?.district;
    if(!district)throw Error("REGIONAL_AREA");
    const key=pref+"/"+district;
    if(!parts.has(key))parts.set(key,{pref,district,known:new Map(),events:[]});
    const p=parts.get(key);
    p.known.set(s.id,known);
    byShop.set(s.id,p);
  }
  for(const e of history.events){
    const s=map.get(e?.store),p=byShop.get(s?.id);
    if(!p||s.inventory!==e.inventory||Date.parse(e.detectedAt)>compared||!officialProduct(e.url)||!p.known.get(s.id).has(productIdentity(e.url)))continue;
    p.events.push({...e,sourceId:s.sourceId,storeId:s.id,scope:"store",kind:"listing",
      productId:"bandai-"+new URL(e.url).searchParams.get("product_code")});
  }
  for(const p of parts.values())p.events=uniqueEvents(p.events,now);
  return parts;
}
module.exports={partition};
