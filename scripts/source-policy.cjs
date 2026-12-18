"use strict";
// Only a restriction. A URL passing this check still needs the existing
// register, store binding and publication checks. See docs/source-review-80.md.
const vm=require("node:vm");
function onHold(url){
  if(!url)return false;
  const host=new URL(url).hostname.toLowerCase().replace(/\.$/,"");
  return /(^|\.)(fantasy\.co\.jp|gashapon\.jp)$/.test(host);
}
function retained(pages){
  // Preserve previous evidence without presenting an old observation as new.
  const held={};
  for(const [url,value] of Object.entries(pages||{})){
    if(onHold(url))held[url]={...value,status:"HELD"};
  }
  return held;
}
function publicList(source){
  const ctx={window:{}};
  vm.runInNewContext(source,ctx,{timeout:1000});
  const rows=Array.from(ctx.window.HARIMA_STORES,s=>{
    if(!onHold(s.official))return s;
    return {...s,official:"",description:"施設名と売場を館内案内でご確認ください。店舗サイトへの案内は保留中です。"};
  });
  const out='"use strict";\nwindow.HARIMA_STORES='+JSON.stringify(rows)+';\n';
  if(/fantasy\.co\.jp|gashapon\.jp/i.test(out))throw Error("HELD_STORE_LINK");
  return out;
}
function publicHTML(html){
  // Generated city pages and guides use simple, escaped single-text anchors.
  const clean=html.replace(/<a href="(https:\/\/[^"]+)"[^>]*>([^<>]*)<\/a>/gi,
    (anchor,url,text)=>onHold(url)?(text==="公式サイト"?"":text):anchor);
  if(/fantasy\.co\.jp|gashapon\.jp/i.test(clean))throw Error("HELD_PAGE_LINK");
  return clean;
}
module.exports={onHold,retained,publicList,publicHTML};
