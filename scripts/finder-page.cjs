"use strict";
const fs=require("node:fs"),path=require("node:path");
const {directory}=require("./regional-catalog.cjs");
const {output}=require("./regional-output.cjs");

function page(view,base){
  return `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>兵庫・大阪・京都のガチャガチャ店舗検索｜地域・チェーン・新着商品から探す | 播磨ガチャ入荷ナビ</title>
<meta name="description" content="兵庫県・大阪府・京都府でガチャガチャを探すときに、地域・チェーン・店名で店舗を絞り込み。直近8時間に公式一覧で初めて検出した商品の検索、店舗公式Xや施設案内の確認ができます。">
<link rel="canonical" href="${base}finder"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="finder.css">
</head><body>
<header><div class="wrap finder-hero">
<a href="./">‹ 播磨ガチャ入荷ナビ</a>
<h1>兵庫・大阪・京都のガチャを探す</h1>
<p>掲載${view.total}店舗からお店や新着商品を検索。</p>
<svg class="capsules" viewBox="0 0 180 120" fill="none" aria-hidden="true">
<g transform="translate(64 66) rotate(28)"><circle r="43" fill="#def6ff"/><path d="M-43 0a43 43 0 0 0 86 0" fill="#ffbd54"/>
<path d="M-43 0h86 M-30 -12q4-11 13-15" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>
<g transform="translate(135 32) rotate(-32)"><circle r="28" fill="#def6ff"/><path d="M-28 0a28 28 0 0 0 56 0" fill="#6bdac8"/>
<path d="M-28 0h56 M-18 -9l6 -7" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g>
<path d="M143 82v22m-11-11h22M16 15v14m-7-7h14" stroke="#ffda8c" stroke-width="4" stroke-linecap="round"/></svg>
</div></header>
<main class="wrap">
<section class="finder-box" aria-label="検索条件">
<div id="controls" hidden>
<div class="finder-top"><label for="query">キーワード</label><button id="clear" type="button">条件をクリア</button></div>
<input type="search" id="query" maxlength="100" placeholder="例　明石、ミニチュア" autocomplete="off" aria-controls="found">
<div class="finder-selects">
<label${view.files.size===1?' hidden':''}>都道府県<select id="pref"><option value="">すべての府県</option>${view.options}</select></label>
<label>地域<select id="district"></select></label>
<label>市区町<select id="area"></select></label>
<label>チェーン<select id="chain"></select></label>
</div>
<div class="finder-switches" role="group" aria-label="表示する情報">
<button type="button" data-mode="" aria-pressed="true">すべて</button>
<button type="button" data-mode="product" aria-pressed="false">新着 8時間</button>
<button type="button" data-mode="social" aria-pressed="false">公式Xあり</button>
<button type="button" data-mode="catalog" aria-pressed="false">公式商品一覧あり</button>
<button type="button" data-mode="monitored" aria-pressed="false">新着チェック対象</button>
<label><input type="checkbox" id="favorite">お気に入り</label>
</div></div>
<div id="catalog-warning" role="status"></div>
<p id="source-state" role="status">検索条件が表示されない場合は、下の地域一覧からも探せます。</p>
<div class="links"><a href="/gacha-area-guide#places">全店の売場・規模を比べる</a><a href="/tools#plan">☆のお店を時間と予算で比べる</a></div>
<p class="finder-note">直近8時間の新着を商品名で検索できます。入荷や在庫は未確認です。<a href="/gacha-new-item-guide">新着の見方</a></p>
<noscript><p>検索にはJavaScriptが必要です。下の地域一覧をご利用ください。</p></noscript>
</section>
<div class="finder-result"><h2 tabindex="-1" id="results-title">検索結果</h2><span id="summary" role="status"></span></div>
<p id="favorite-state" role="status"></p>
<section id="found" aria-labelledby="results-title" class="grid"></section>
<button type="button" class="store-action" id="more" hidden>続きを表示</button>
<section class="notice finder-help" id="area-links"><h2>お出かけ前の確認</h2>
<p>目的の商品があるときは、まず「新着 8時間」で商品名を検索。見つからないときはキーワードを消して「公式商品一覧あり」を選ぶと、新着チェックの対象外を含む各店の一覧を開けます。商品の掲載順と入荷順は異なる場合があります。</p>
<p>取り扱いは支店やフロアごとに異なります。「新着チェック対象」以外のお店は、公式サイトから商品や営業状況をご確認ください。共通の公式Xを見るときは、投稿にある店名も確認しましょう。</p>
${view.guides}
<p><a href="/product-updates">新着ガチャ一覧</a> ・ <a href="/gacha-shopping-route">お店を巡る前に</a> ・ <a href="./">従来の店舗一覧</a></p>
</section></main>
<footer><div class="wrap">播磨ガチャ入荷ナビ</div></footer>
<script src="favorites.js"></script><script src="store-card-gachas.js"></script><script src="product-updates.js"></script><script src="finder-core.js"></script><script src="finder.js"></script></body></html>`;
}
function writeFinder(root,out,base){
  const view=output(directory(root));
  fs.mkdirSync(path.join(out,"catalog"),{recursive:true});
  for(const [file,contents] of view.files)fs.writeFileSync(path.join(out,file),contents);
  for(const file of ["finder.js","finder-core.js","finder.css"])fs.copyFileSync(path.join(root,file),path.join(out,file));
  fs.writeFileSync(path.join(out,"finder.html"),page(view,base));
  return "finder.html";
}
module.exports={page,writeFinder};
