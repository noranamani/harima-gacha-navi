"use strict";
const fs=require("node:fs"),path=require("node:path");
const {directory,split}=require("./regional-catalog.cjs");
const {esc}=require("./visitor-catalog.cjs");

// The finder and the homepage use the same reviewed public records. Ship them
// with the home script so adding a prefecture never adds a request per visitor.
function homePage(html,root,out){
  const parts=[...split(directory(root)).values()];
  const total=parts.reduce((n,p)=>n+p.stores.length,0);
  const links=parts.map(({pref,stores})=>
    `<a href="/finder?pref=${pref.id}" data-pref="${pref.id}">${esc(pref.name)} <small>${stores.length}</small></a>`).join("");
  fs.writeFileSync(path.join(out,"home.js"),'"use strict";\nwindow.HARIMA_HOME_PARTS='+JSON.stringify(parts)+';\n'+
    fs.readFileSync(path.join(root,"home.js"),"utf8"));
  fs.copyFileSync(path.join(root,"home.css"),path.join(out,"home.css"));
  const start=html.indexOf('<section class="intro">');
  const city=html.indexOf('<section class="notice"><h2>市町村別の店舗一覧</h2>');
  const board=html.indexOf('<section class="notice" hidden><h2>公式X');
  const oldList=html.indexOf('<section aria-live="polite">');
  const info=html.indexOf('<section class="notice"><h2>新着情報の確認方法</h2>');
  if(!(start>0&&start<city&&city<board&&board<oldList&&oldList<info))throw Error("HOME_TEMPLATE");
  const shortcuts=`<nav aria-label="ガチャ情報のショートカット"><a href="#area-directory">地域から探す</a><a href="#search">商品・店舗検索</a><a href="/tools">おでかけツール</a></nav>`;
  const art=`<svg class="home-art" viewBox="0 0 200 120" aria-hidden="true" fill="none">
    <g transform="translate(68 61) rotate(-26)"><circle r="48" fill="#dbf5ff"/><path d="M-48 0a48 48 0 0 0 96 0" fill="#ffb33e"/>
    <path d="M-48 0H48 M-31 -14Q-27 -26 -15 -31" stroke="#fff" stroke-width="7" stroke-linecap="round"/></g>
    <g transform="translate(147 73) rotate(24)"><circle r="34" fill="#effaff"/><path d="M-34 0a34 34 0 0 0 68 0" fill="#36c8b6"/>
    <path d="M-34 0H34 M-20 -12L-12 -20" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>
    <path d="M147 8v21m-10-10h20M10 78v16m-8-8h16M181 33v12m-6-6h12" stroke="#ffcf77" stroke-width="4" stroke-linecap="round"/></svg>`;
  const top=`<section class="notice home-recent" aria-labelledby="recent-heading">
    <div class="home-row"><h2 id="recent-heading">最新のガチャ <small>直近8時間</small></h2><a href="product-updates.html">新着一覧へ →</a></div>
    <p id="recent-products-status" role="status">新着を読み込めないときは新着一覧をご利用ください。</p>
    <ul id="recent-products-list" hidden></ul>
    <p class="home-hint">時刻は公式一覧での検出時刻です。入荷・在庫は各店舗でご確認ください。</p>
  </section>
  <section class="notice home-saved" id="home-saved" hidden>
    <div class="home-row"><h2>★ お気に入り店舗</h2><div class="store-shortcut"><button id="favorite-start" type="button" aria-controls="stores">すべて見る</button></div></div>
    <div id="saved-stores"></div>
  </section>
  <nav class="outing-menu" aria-label="ガチャ探しに役立つ機能">
    <a href="/product-updates#match">欲しい商品をまとめて探す →<small>新着から共通のお店を検索</small></a>
    <a href="/gacha-new-item-guide#trends">7日間の新着傾向 →<small>店舗・地域・時間帯を比較</small></a>
    <a href="/tools#complete">コンプリート確率を計算 →<small>予算内でそろう見込みは？</small></a>
    <a href="/gacha-shopping-route#routes">地域別の回り方 →<small>姫路から大阪・京都までの6案</small></a>
  </nav>
  <section class="notice home-search" id="area-directory" aria-labelledby="area-heading">
    <div class="home-row"><h2 id="area-heading">地域から探す</h2><a href="/finder">全${total}店の一覧へ →</a></div>
    <div class="home-regions"><a href="/finder" data-pref="" aria-current="true">すべて</a>${links}</div>
    <form role="search" id="home-form">
      <div><label for="city">市区町</label><select id="city"><option value="">すべての市区町</option></select></div>
      <div><label for="search">商品名・店舗名・施設名</label><input type="search" id="search" maxlength="100" autocomplete="off" placeholder="例　ミニチュア、梅田" aria-controls="stores"></div>
      <button type="submit" class="store-action">検索</button>
    </form>
    <div class="home-options">
      <label class="favorite-filter"><input id="home-fresh" type="checkbox">新着あり</label>
      <label class="favorite-filter"><input id="store-favorites" type="checkbox" aria-controls="stores">お気に入りのみ</label>
      <button type="button" id="store-all">条件をクリア</button>
    </div>
    <details id="home-details"><summary>店舗タイプ・両替機・並び替え</summary>
      <div class="home-advanced"><label>店舗タイプ<select id="category"><option value="">すべてのタイプ</option></select></label>
      <label>並び替え<select id="sort"><option value="fresh">新着商品がある店舗を優先</option><option value="updated">公式商品ページの更新順</option><option value="capacity">設置規模順（面・種類混在）</option><option value="name">店舗名順</option><option value="default">掲載順</option></select></label>
      <label class="favorite-filter"><input id="exchange-only" type="checkbox">両替機情報あり</label></div>
    </details>
    <p class="home-hint">商品名は直近8時間の新着が対象です。複数の語はスペースで区切れます。</p>
  </section>
  <section aria-labelledby="store-heading">
    <div class="home-row"><h2 id="store-heading" tabindex="-1">掲載店舗</h2><span id="count" role="status"></span></div>
    <div id="store-toolbar" hidden><p id="store-note" role="status"></p></div>
    <div id="stores" class="grid"></div>
    <div class="home-more"><button id="show-more" type="button" class="store-action" hidden>さらに表示</button><a href="/finder">全店舗一覧・チェーン検索へ →</a></div>
  </section>`;
  const areas=html.slice(city,board).replace("市町村別の店舗一覧","播磨・神戸市西区の地域ガイド");
  return (html.slice(0,start)+top+areas+html.slice(board,oldList)+html.slice(info))
    .replace('<link rel="stylesheet" href="style.css">','<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="home.css">')
    .replace('<p>公式情報を、近くの街から見つけよう。</p>',shortcuts+art)
    .replace('<script src="app.js" defer>', '<script src="finder-core.js" defer></script><script src="home.js" defer></script><script src="app.js" defer>')
    .replace("更新順は公式商品ページに記載された最終更新日時だけを使用し、未取得の店舗は後ろに表示します。","初期表示では新着商品の検出が新しい店舗を優先します。公式商品ページの更新順を選ぶと、更新日時のない店舗は後ろに表示します。")
    .replace("新着情報の確認方法</h2>","新着情報の確認方法</h2><p><a href=\"gacha-new-item-guide.html\">新着情報の見方</a> ・ <a href=\"/gacha-shopping-route\">ガチャ巡りガイド</a></p>");
}
module.exports={homePage};
