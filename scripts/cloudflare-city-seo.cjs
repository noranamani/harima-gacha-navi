"use strict";
// Production-only regional navigation from the same maintained store catalogue.
// No external requests, invented stock, copied store descriptions or new URLs.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function readCityCatalog(root){
 const ctx={window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,"stores.js"),"utf8"),ctx,{timeout:1000});
 const groups=new Map();
 for(const row of Array.from(ctx.window.HARIMA_STORES||[])){
  if(!groups.has(row.city))groups.set(row.city,[]);
  groups.get(row.city).push(row);
 }
 if(!groups.size)throw Error("Empty regional catalog");
 return groups;
}
function regionalPage(html,groups,countNames=new Set()){
 const matches=[...groups.keys()].filter(city=>html.includes("<h1>"+esc(city)+"のガチャガチャ店舗</h1>"));
 if(matches.length!==1)throw Error("Regional page/catalog mismatch");
 const city=matches[0],items=groups.get(city);
 const count=items.length,inventory=items.filter(s=>s.inventory||countNames.has(s.name)).length,x=items.filter(s=>s.x).length;
 const facilities=[...new Set(items.map(s=>s.facility).filter(s=>typeof s==="string"&&s.trim()))];
 const title=city+"のガチャガチャ店舗一覧・新着情報の探し方 | 播磨ガチャ入荷ナビ";
 const description=city+"のガチャガチャ・カプセルトイ掲載店舗"+count+"件を比較。"+(facilities.length?facilities.slice(0,2).join("、")+"などの施設情報、":"")+"公式店舗・商品一覧・Xへの確認先を案内。入荷・在庫は公式情報で確認してください。";
 const section='<section class="notice" aria-labelledby="regional-check-title"><h2 id="regional-check-title">'+esc(city)+'でガチャガチャを探すとき</h2>'+
  '<p>掲載店舗は'+count+'件。そのうち公式商品一覧へのリンクがある店舗は'+inventory+'件、公式Xへのリンクがある店舗は'+x+'件です。地域内の全店舗数や、現在の在庫を示す数字ではありません。</p>'+
  (facilities.length?'<h3>台帳に記載のある施設・建物</h3><ul>'+facilities.map(f=>'<li>'+esc(f)+'</li>').join("")+'</ul><p>施設名・フロアの記載は掲載台帳に基づきます。営業日や駐車条件は施設公式案内をご確認ください。</p>':'')+
  '<div class="links"><a href="#area-stores">この地域の店舗一覧</a><a href="../../product-updates.html">全地域の新着ガチャ一覧（直近8時間）</a><a href="../../gacha-new-item-guide.html">新着情報の見方</a><a href="../../gacha-area-guide.html">地域・目的別の選び方</a></div>'+
  '<p>新着は公式商品ページで初めて観測した掲載リンクです。実際の入荷時刻や在庫ではありません。</p></section>';
 const marker='<section class="grid">';
 if(!html.includes(marker)||!/<title>[^<]+<\/title>/.test(html)||!/<meta name="description" content="[^"]+">/.test(html)||html.includes('id="regional-check-title"'))throw Error("Regional SEO insertion point missing or duplicated");
 return html.replace(/<title>[^<]+<\/title>/,"<title>"+esc(title)+"</title>")
  .replace(/<meta name="description" content="[^"]+">/,'<meta name="description" content="'+esc(description)+'">')
  .replace(marker,section+'<section class="grid" id="area-stores" aria-label="'+esc(city)+'の店舗一覧">');
}
function inventoryDirectory(groups,approved,regional=[]){
 if(approved?.publicationApproved!==true||approved?.schemaVersion!==1||
   !Array.isArray(approved.stores)||!approved.stores.length)return "";
 const names=new Set(approved.stores.map(s=>s.name));
 if(names.size!==approved.stores.length)throw Error("DUPLICATE_PRODUCT_STORE");
 const rows=[],seen=new Set();
 for(const [city,stores] of groups){
  for(const s of stores){
   if(!names.has(s.name))continue;
   if(seen.has(s.name)||s.inventory!==s.official+"item/"||
      !/^https:\/\/bandainamco-am\.co\.jp\/others\/(?:gashapon-bandai-officialshop|capsule-toy-store)\/store\/[A-Za-z0-9_]+\/item\/$/.test(s.inventory))
    throw Error("PRODUCT_STORE_MISMATCH");
   seen.add(s.name);
   const area="index.html?city="+encodeURIComponent(city)+"#store-heading";
   rows.push('<li id="shop-'+seen.size+'" tabindex="-1"><span>'+esc(city)+'</span><a data-product-shop="'+esc(s.name)+'" href="'+esc(s.inventory)+
    '" target="_blank" rel="noopener noreferrer">'+esc(s.name)+' ↗</a>'+
    '<a class="area-return" href="'+area+'">'+esc(city)+'の店舗・地図を見る →</a></li>');
  }
 }
 if(seen.size!==names.size)throw Error("MISSING_PRODUCT_STORE");
 for(const s of regional){
   if(seen.has(s.name)||!s.catalog||s.catalog!==s.official+"item/")throw Error("REGIONAL_STORE_MISMATCH");
   seen.add(s.name);
   rows.push('<li id="shop-'+seen.size+'" tabindex="-1"><span>'+esc(s.area.name)+'</span><a data-regional-shop="'+esc(s.name)+'" href="'+esc(s.catalog)+
    '" target="_blank" rel="noopener noreferrer">'+esc(s.name)+' ↗</a>'+
    '<a class="area-return" href="/finder?area='+esc(s.area.id)+'">'+esc(s.area.name)+'の店舗を見る →</a></li>');
 }
 return '<section class="notice" id="official-lists" aria-labelledby="lists-title">'+
  '<h2 id="lists-title">地域から公式の商品一覧を開く</h2>'+
  '<p>新着の表示がないときも、対象の'+rows.length+'店舗から探せます。店舗名を選ぶと公式サイトが別タブで開きます。出発前に最新の案内をご確認ください。</p>'+
  '<ul class="inventory-directory">'+rows.join("")+'</ul>'+
  '<div class="links"><a href="index.html#area-directory">ほかの店舗を市町村から探す</a>'+
  '<a href="gacha-new-item-guide.html">新着の見方と注意点</a></div></section>';
}
module.exports={readCityCatalog,regionalPage,inventoryDirectory};
