"use strict";
const {directory,geography}=require("./regional-catalog.cjs");
const {readCityCatalog}=require("./cloudflare-city-seo.cjs");
const {onHold}=require("./source-policy.cjs");
const {key}=require("../finder-core.js");
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const verified="2026-12-18";
// Displayed as dated examples only. Bind the size and unit to the reviewed
// location URL. Suppress examples for moved/unlisted stores, never extrapolate.
const reviewed=new Map([
  ["https://toshin.jpn.com/shop/ピオレ姫路店/","443種類"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/t_hiromine/","300面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/m_kakogawa/","300面"],
  ["https://toshin.jpn.com/shop/姫路駅前みゆき通り店/","629種類"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/akashi/","300面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/t_shikama/","300面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/t_taishi/","230面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/miki_sa/","160面"],
  ["https://bandainamco-am.co.jp/others/capsule-toy-store/store/iyakashi/","600面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/m_yamazaki/","300面"],
  ["https://capil21.com/floorguide/2Ffloorguide/shop113-2","500種類以上（2フロア計）"],
  ["https://www.himeji-festa.com/shop/detail/34","150種類以上"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/sc_nishikobe/","390面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/oscinemas/","390面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/m_jamesyama/","300面"],
  ["https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/ougo_pa/","280面"]
]);
function visitors(root){
  const originals=new Map([...readCityCatalog(root).values()].flat().map(s=>[s.name,s]));
  const {areas,chains}=geography();
  const rows=directory(root).map(s=>{
    const official=s.legacy?originals.get(s.name)?.official:s.official;
    const held=onHold(official);
    const area=areas.get(s.area);
    return {id:s.id,name:s.name,key:key(s),area,chain:chains[s.chain],facility:s.facility||s.address,
      official:held?"":official,scale:held?"":reviewed.get(official)||"",
      catalog:held?"":s.inventory||s.itemGuide||"",watched:!!s.inventory,countCheck:!!s.countCheck};
  });
  const groups=new Map();
  for(const row of rows){
    if(!groups.has(row.area))groups.set(row.area,[]);
    groups.get(row.area).push(row);
  }
  return {rows,groups};
}
function officialLink(s,label=s.name){
  return s.official?'<a href="'+esc(s.official)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':esc(label);
}
module.exports={visitors,verified,esc,officialLink};
