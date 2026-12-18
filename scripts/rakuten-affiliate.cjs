"use strict";
// Only the owner-provided official Rakuten text links in issue #78 are used.
// No generated affiliate URLs, external ad script, impression pixel or API.
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const links=Object.freeze([
 "<a href=\"https://hb.afl.rakuten.co.jp/hgc/136c7f68.518a01ff.136c7f69.fe5bb248/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%E3%83%95%E3%82%A3%E3%82%AE%E3%83%A5%E3%82%A2%2B%E3%82%B3%E3%83%AC%E3%82%AF%E3%82%B7%E3%83%A7%E3%83%B3%E3%82%B1%E3%83%BC%E3%82%B9%2F&link_type=text&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6InRleHQiLCJjb2wiOjF9\" target=\"_blank\" rel=\"nofollow sponsored noopener\" style=\"word-wrap:break-word;\">https://search.rakuten.co.jp/search/mall/フィギュア+コレクションケース/</a>",
 "<a href=\"https://hb.afl.rakuten.co.jp/hgc/136c7f68.518a01ff.136c7f69.fe5bb248/?pc=https%3A%2F%2Fsearch.rakuten.co.jp%2Fsearch%2Fmall%2F%E3%82%AC%E3%83%81%E3%83%A3%E3%82%AC%E3%83%81%E3%83%A3%2F&link_type=text&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6InRleHQiLCJjb2wiOjF9\" target=\"_blank\" rel=\"nofollow sponsored noopener\" style=\"word-wrap:break-word;\">https://search.rakuten.co.jp/search/mall/ガチャガチャ/</a>"
]);
const targetPages=new Set(["index.html","guide.html"]);
const title="PR：ガチャ関連商品（楽天市場）";
const disclosure="当サイトは楽天アフィリエイトに参加しており、対象リンク経由の購入等により報酬を受け取る場合があります。";
const section='<section class="notice rakuten-affiliate" aria-labelledby="rakuten-affiliate-title"><h2 id="rakuten-affiliate-title">'+title+'</h2><p>'+disclosure+' 以下は通販の商品一覧で、店舗の入荷・在庫情報ではありません。</p><ul><li><strong>フィギュア・コレクションケース</strong><p>'+links[0]+'</p></li><li><strong>ガチャガチャ関連商品</strong><p>'+links[1]+'</p></li></ul></section>';
const privacy='<p class="rakuten-affiliate-policy">'+disclosure+' 広告リンクを開くと楽天市場等へ移動し、リンク先では成果計測にCookie等が利用される場合があります。楽天のデータの取扱いは<a href="https://privacy.rakuten.co.jp/" rel="noopener noreferrer">楽天の個人情報保護方針</a>をご確認ください。当サイトは楽天の広告配信用スクリプトを設置していません。</p>';
const css="\n.rakuten-affiliate{min-width:0;overflow-wrap:anywhere}.rakuten-affiliate li p{margin:.25rem 0 .75rem}.rakuten-affiliate a{overflow-wrap:anywhere}\n";
function readAffiliate(root){
 const config=JSON.parse(fs.readFileSync(path.join(root,"config/rakuten-affiliate.json"),"utf8"));
 if(!config||Object.keys(config).join(",")!=="enabled"||typeof config.enabled!=="boolean")throw Error("Invalid Rakuten affiliate config");
 return config.enabled;
}
function assertAffiliate(html,file,enabled){
 const expected=enabled&&targetPages.has(file);
 const expectedPrivacy=enabled&&file==="privacy.html";
 assert.equal(html.split('id="rakuten-affiliate-title"').length-1,expected?1:0,file+" affiliate section count");
 assert.equal(html.split('class="rakuten-affiliate-policy"').length-1,expectedPrivacy?1:0,file+" affiliate policy count");
 assert.equal(html.split("https://hb.afl.rakuten.co.jp/hgc/").length-1,expected?links.length:0,file+" affiliate link count");
 if(expected){
  assert.ok(html.includes(section),file+" approved ad source or disclosure mismatch");
  for(const link of links)assert.equal(html.split(link).length-1,1,file+" approved link count");
  assert.ok(html.indexOf(section)>html.indexOf("<main")&&html.indexOf(section)<html.indexOf("</main>"),file+" ad outside main");
 }
 if(expectedPrivacy)assert.ok(html.includes(privacy),file+" privacy text missing");
}
function applyAffiliate(html,file,enabled){
 assertAffiliate(html,file,false);
 if(!enabled)return html;
 if(targetPages.has(file)){
  if(html.split("</main>").length!==2)throw Error("Affiliate insertion anchor missing: "+file);
  html=html.replace("</main>",()=>section+"</main>");
 }else if(file==="privacy.html"){
  const anchor="<h2>広告について</h2>";
  if(html.split(anchor).length!==2)throw Error("Affiliate policy insertion anchor missing");
  html=html.replace(anchor,()=>anchor+privacy);
 }
 assertAffiliate(html,file,true);
 return html;
}
module.exports={readAffiliate,applyAffiliate,assertAffiliate,css};
