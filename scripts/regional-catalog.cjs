"use strict";
// Compile verified public directory records; never used as a crawler input.
// ID, legacy key, local administrative code and public route are independent.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const territories=require("../config/territories.json");
const register=require("../config/source-register.json");
const links=require("../config/regional-links.json");
const profiles=require("../config/official-profiles.json");
const idPattern=/^hg-\d{4,8}$/;
const text=value=>typeof value==="string"&&!!value.trim()&&!/[\x00-\x1f<>]/.test(value)&&value.length<=200;
function requireThat(value,reason){if(!value)throw Error("CATALOG_"+reason);}
function keyed(rows,key,pattern){
  const by=new Map();
  for(const row of rows){
    requireThat(typeof row[key]==="string"&&pattern.test(row[key])&&!by.has(row[key]),"ID");
    by.set(row[key],row);
  }
  return by;
}
function geography(input=territories){
  const prefs=keyed(input.prefectures,"id",/^\d{2}$/),areas=keyed(input.areas,"id",/^\d{5}$/);
  const slugs=new Set();
  for(const p of prefs.values())requireThat(text(p.name)&&text(p.region),"PREFECTURE");
  for(const a of areas.values()){
    const p=areas.get(a.parent);
    requireThat(prefs.has(a.id.slice(0,2))&&text(a.name)&&text(a.district),"AREA");
    if(a.parent)requireThat(p&&!p.parent&&p.district===a.district&&p.id.slice(0,2)===a.id.slice(0,2),"PARENT");
    if(a.slug){
      requireThat(/^[a-z0-9-]+$/.test(a.slug)&&!slugs.has(a.slug),"SLUG");
      slugs.add(a.slug);
    }
  }
  return {prefs,areas,chains:input.chains};
}
function validDay(day,now){
  const time=Date.parse(day+"T00:00:00+09:00");
  return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(time)&&time<=now&&
    new Date(time+9*3600000).toISOString().slice(0,10)===day;
}
function catalog(legacy,additional=links,now=Date.now(),profileRows=profiles){
  const {prefs,areas,chains}=geography(),byName=new Map(legacy.map(s=>[s.name,s]));
  const shops=[],names=new Set(),officials=new Set(),units=new Set(),social=new Set();
  const profileById=keyed(profileRows,"id",idPattern);
  const shared=new Map(),instagram=new Set();
  // Pre-existing owner candidate PRs can append a store to stores.js. It is
  // not enrolled in this directory or the monitor by that operation alone.
  requireThat(byName.size===legacy.length&&byName.size>=register.length,"REGISTER");
  function add(s){
    requireThat(areas.has(s.area)&&Object.hasOwn(chains,s.chain)&&text(s.name)&&text(s.address),"STORE");
    const key=s.name.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
    requireThat(!names.has(key),"DUPLICATE");
    names.add(key);
    if(s.x||s.brandX){
      const profile=s.x||s.brandX;
      requireThat(!(s.x&&s.brandX)&&/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/.test(profile)&&!social.has(profile.toLowerCase()),"SOCIAL");
      social.add(profile.toLowerCase());
    }
    if(s.sharedX){
      requireThat(!s.x&&!s.brandX&&/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/.test(s.sharedX),"SHARED_ACCOUNT");
      const k=s.sharedX.toLowerCase();
      if(!shared.has(k))shared.set(k,[]);
      shared.get(k).push(s);
    }
    if(s.instagram){
      requireThat(/^https:\/\/www\.instagram\.com\/[a-z0-9._]{1,30}\/$/i.test(s.instagram)&&
        !instagram.has(s.instagram.toLowerCase()),"INSTAGRAM");
      instagram.add(s.instagram.toLowerCase());
    }
    shops.push(s);
  }
  for(const row of register){
    const s=byName.get(row.legacyName),a=areas.get(row.area);
    requireThat(a?.slug&&s&&s.city===a.name&&(s.inventory||s.official)===row.url,"BINDING");
    requireThat((row.mode==="bandai")===!!s.inventory,"INVENTORY");
    officials.add(s.official);
    const profile=profileById.get(row.id);
    if(profile){
      requireThat(profile.source===s.official&&validDay(profile.checked,now)&&
        !(s.x&&(profile.x||profile.sharedX||profile.brandX)),"PROFILE_BINDING");
      requireThat(!profile.itemGuide||row.chain==="bandai"&&!s.inventory&&
        profile.itemGuide===s.official+"item/"&&/^https:\/\/bandainamco-am\.co\.jp\/others\/gashapon-bandai-officialshop\/store\/[a-z0-9_-]+\/item\/$/.test(profile.itemGuide),"ITEM_GUIDE");
      profileById.delete(row.id);
    }
    add({id:row.id,area:row.area,chain:row.chain,name:s.name,address:s.address,
      facility:s.facility||"",category:s.category,legacy:true,
      ...(s.x||profile?.x?{x:s.x||profile.x}:{}),...(s.inventory?{inventory:s.inventory}:{}),
      ...(profile?.sharedX?{sharedX:profile.sharedX}:{}),
      ...(profile?.brandX?{brandX:profile.brandX}:{}),
      ...(profile?.instagram?{instagram:profile.instagram}:{}),
      ...(profile?.itemGuide?{itemGuide:profile.itemGuide,countCheck:profile.countCheck===true}:{}),
      sourceId:row.mode+"-"+row.id});
  }
  requireThat(!profileById.size,"UNBOUND_PROFILE");
  for(const [account,group] of shared)requireThat(!social.has(account)&&group.length===2&&
    group.every(s=>s.chain===group[0].chain&&s.area===group[0].area),"SHARED_ACCOUNT");
  keyed([...register,...additional],"id",idPattern);
  for(const s of additional){
    if(s.status==="closed"||s.status==="pending")continue;
    requireThat(!byName.has(s.name)&&!legacy.some(row=>row.official===s.official),"DUPLICATE");
    requireThat(s.status==="open"&&s.mode==="link-only"&&s.review==="ordinary-link"&&
      !s.inventory&&!s.automatic&&s.category===(s.chain==="local"?"ご当地ガチャ":"専門店")&&text(s.facility)&&text(s.unit),"APPROVAL");
    requireThat(validDay(s.checked,now),"DATE");
    requireThat(/^https:\/\/[A-Za-z0-9.-]+\//.test(s.evidence)&&s.evidence!==s.official,"EVIDENCE");
    requireThat(!s.x||!shared.has(s.x.toLowerCase()),"SHARED_ACCOUNT");
    const segment={bandai:"gashapon-bandai-officialshop",department:"capsule-toy-store"}[s.chain];
    const local={28221:"https://yume-konda.com/guide/",28224:"https://www.awaji-taiken.com/"};
    if(s.chain==="local")requireThat(!!local[s.area]&&s.official===local[s.area]&&!s.itemGuide&&
      !s.countCheck&&text(s.detectionHold)&&!officials.has(s.official),"LOCAL_SOURCE");
    else requireThat(segment&&s.name.includes(chains[s.chain])&&
      s.official.startsWith("https://bandainamco-am.co.jp/others/"+segment+"/store/")&&
      /^https:\/\/bandainamco-am\.co\.jp\/others\/[a-z-]+\/store\/[a-z0-9_-]+\/$/.test(s.official)&&
      !officials.has(s.official),"SOURCE");
    requireThat(!s.itemGuide||s.itemGuide===s.official+"item/","ITEM_GUIDE");
    const area=areas.get(s.area);
    requireThat(area&&s.address.startsWith(prefs.get(s.area.slice(0,2)).name+area.name),"ADDRESS");
    const unit=[s.area,s.address,s.chain,s.unit].join("/").normalize("NFKC").replace(/\s/g,"");
    requireThat(!units.has(unit),"UNIT");
    units.add(unit);
    officials.add(s.official);
    add({id:s.id,area:s.area,chain:s.chain,name:s.name,address:s.address,facility:s.facility,
      category:s.category,checked:s.checked,official:s.official,sourceId:"link-"+s.id,
      ...(s.itemGuide?{itemGuide:s.itemGuide,countCheck:s.countCheck===true}:{}),...(s.x?{x:s.x}:{})});
  }
  return shops;
}
function directory(root=path.resolve(__dirname,"..")){
  const sandbox={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(root,"stores.js"),"utf8"),sandbox,{timeout:1000});
  return catalog(Array.from(sandbox.window.HARIMA_STORES));
}
function split(shops,geo=geography()){
  const parts=new Map(),seen=new Set();
  for(const shop of shops){
    const area=geo.areas.get(shop.area),pref=shop.area.slice(0,2);
    requireThat(area&&idPattern.test(shop.id)&&!seen.has(shop.id)&&Object.hasOwn(geo.chains,shop.chain),"PART");
    seen.add(shop.id);
    if(!parts.has(pref))parts.set(pref,{version:1,pref:geo.prefs.get(pref),areas:{},chains:{},stores:[]});
    const part=parts.get(pref);
    part.areas[shop.area]=area;
    if(area.parent){
      part.parents??={};
      part.parents[area.parent]=geo.areas.get(area.parent);
    }
    part.chains[shop.chain]=geo.chains[shop.chain];
    part.stores.push(shop);
  }
  return parts;
}
function route(area){
  return area.slug?"/city/"+area.slug+"/":"/finder?area="+area.id;
}
module.exports={catalog,directory,split,geography,route};
