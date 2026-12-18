"use strict";
const {split,route}=require("./regional-catalog.cjs");
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function output(shops,geo){
  const parts=split(shops,geo),files=new Map(),options=[],guides=[],fallback=[];
  for(const [code,part] of [...parts].sort(([a],[b])=>a.localeCompare(b))){
    const counts=new Map();
    for(const store of part.stores)counts.set(store.area,(counts.get(store.area)||0)+1);
    const areaRows=Object.values(part.areas).map(area=>
      '<li><a href="'+route(area)+'">'+esc(area.name)+'（'+counts.get(area.id)+'店）</a></li>');
    options.push('<option value="'+code+'">'+esc(part.pref.name)+'</option>');
    guides.push('<details><summary>'+esc(part.pref.name)+'の掲載地域（'+counts.size+'市区町）</summary><ul>'+
      areaRows.join("")+'</ul></details>');
    // Keep usable exits for locations without a legacy city page, even if JSON is unavailable.
    for(const store of part.stores){
      if(fallback.length>=12)break;
      if(!store.legacy&&store.official&&store.sourceId==="link-"+store.id){
        fallback.push('<li><a href="'+esc(store.official)+'" target="_blank" rel="noopener noreferrer">'+
          esc(part.areas[store.area].name)+'　'+esc(store.name)+'</a></li>');
      }
    }
    files.set("catalog/"+code+".json",JSON.stringify(part)+"\n");
  }
  if(!files.size)throw Error("EMPTY_DIRECTORY");
  if(fallback.length)guides.push('<details id="shop-links"><summary>店舗公式サイトを直接開く（'+fallback.length+
    '店）</summary><ul>'+fallback.join("")+'</ul></details>');
  return {files,options:options.join(""),guides:guides.join(""),total:shops.length};
}
module.exports={output};
