"use strict";
const fs=require("node:fs"),path=require("node:path");
const {esc,verified,visitors}=require("./visitor-catalog.cjs");
const field=(label,id,value,maxLength=6)=>'<label>'+esc(label)+'<input type="text" autocomplete="off" inputmode="numeric" maxlength="'+maxLength+'" id="'+id+'" value="'+value+'"></label>';
function option(s){
  const data={key:s.key,area:s.area.name,chain:s.chain,place:s.facility,scale:s.scale,official:s.official,
    catalog:s.catalog,watched:s.watched?"yes":s.countCheck?"count":"no"};
  return '<option value="'+esc(s.id)+'" '+Object.entries(data).map(([k,v])=>'data-'+k+'="'+esc(v)+'"').join(" ")+'>'+esc(s.name)+'</option>';
}
function toolsPage(view,base){
  const options=[...view.groups].map(([area,rows])=>'<optgroup label="'+esc(area.name)+'">'+rows.map(option).join("")+'</optgroup>').join("");
  const amounts=[300,400,500].map((rate,i)=>'<div class="rate">'+field((i?"単価 "+(i+1):"基準単価")+"（円）","unit"+i,rate,5)+
    field("回数 "+(i+1),"turn"+i,0,4)+'<output id="cost'+i+'" for="unit'+i+' turn'+i+'">0円</output></div>').join("");
  return `<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ガチャ予算計算・お店巡りの計画とコレクション管理 | 播磨ガチャ入荷ナビ</title>
<meta name="description" content="ガチャの予算と回数を計算。兵庫・大阪・京都のお気に入り店舗を並べ、移動・滞在・帰りの時間と予算から何店まで回れるか試せます。欲しいもの、重複や支払額も端末内で整理できます。">
<link rel="canonical" href="${base}tools"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="tools.css">
</head><body>
<header><div class="wrap toolkit-hero"><a href="./">‹ 播磨ガチャ入荷ナビ</a>
<h1>ガチャのお出かけノート</h1><p>使う上限を決める日も、増えたミニチュアを整理する日も。</p>
</div></header>
<main class="wrap">
<nav class="kit-nav" aria-label="無料ツール">
<a href="#budget">予算を計算</a><a href="#complete">コンプ確率</a><a href="#plan">お店を比較</a><a href="#collection">持ち物を整理</a><a href="#backup">保存と引き継ぎ</a>
</nav>
<p class="kit-note">登録不要・無料。予算・訪問先・持ち物は「端末に保存」を選んだときにこのブラウザに残ります。時間とケース寸法の試算は保存されません。共有端末では保存や個人情報の入力を避けましょう。</p>
<p id="kit-fallback" class="notice">入力欄が出ないときはJavaScriptを有効にして再読み込みしてください。下の計算例・訪問前の手順と<a href="/gacha-area-guide#places">地域別の店舗表</a>はそのまま読めます。</p>
<section class="kit" id="budget" aria-labelledby="budget-heading">
<h2 id="budget-heading"><span>01</span> 予算を決める</h2>
<p>交通費や食事代を引いてから、ガチャに使ってもよい上限を決めます。全部使い切る必要はありません。</p>
<div data-kit hidden>
<div class="money-row">${field("上限（円）","cap",1500)}${field("人数","people",1,2)}</div>
<h3>価格ごとの回数</h3>
<p class="hint">基準単価だけで回す上限を表示します。組み合わせたいときは各行に予定回数を入れてください。</p>
${amounts}
<div class="receipt" role="status" id="budget-result"></div>
</div>
<details class="kit-detail"><summary>例　1,500円を2人で分けるには</summary>
<p>1人750円ずつです。300円だけなら1人2回で150円ずつ残ります。300円と400円を1回ずつなら1人700円、2人の残金は計100円。回数欄には全員分の「2、2、0」を入れます。</p>
<p>合計の残金と、1人ずつの残金は分けて考えましょう。目当ての品が出る確率はここでは分かりません。</p></details>
</section>
<section class="kit" id="complete">
<h2>予算内でコンプリートできる確率</h2>
<p>同じ種類を複数持っている場合は1種類と数えます。ここでの試算は保存されません。</p>
<div id="complete-fields" hidden>
<div class="money-row">${field("全種類数（1〜100）","types",5,3)}${field("すでに持っている種類数","owned",0,3)}</div>
<div class="money-row">${field("1回の金額（円）","price",300,5)}${field("これから使える上限（円）","limit",1500)}</div>
<button type="button" class="light" id="use-budget">上の予算総額と基準単価を使う</button>
<div id="odds" class="receipt" role="status" aria-atomic="true"></div></div>
<h3>5種類を5回で集めるとき</h3>
<p>1回300円で1,500円なら5回。全種そろうには一度も重複できず、確率は 1 × 4/5 × 3/5 × 2/5 × 1/5 で3.84%です。一方、決めた1種類が出る確率は約67.23%。目的によって同じ予算でも見通しが変わります。</p>
<p>各種類が毎回同じ確率で独立に出ると仮定します。残りが2種類なら新しいものを引く確率は2/5、最後の1種類では1/5。各段階の平均回数を足して費用を試算します。実際は残数や封入比率で変わり、平均額でそろう保証はありません。先に決めた上限を守りましょう。</p>
</section>
<section class="kit" id="plan" aria-labelledby="plan-heading">
<h2 id="plan-heading"><span>02</span> 行きたいお店を比べる</h2>
<p><a href="/finder">店舗検索の☆</a>を付けたお店を取り込むか、掲載${view.rows.length}店から選びます。順番は自由です。行く前に売場、営業日、取り扱いを確認しましょう。</p>
<div data-kit hidden>
<label for="shop">地域・店名</label>
<select id="shop"><option value="">お店を選択</option>${options}</select>
<p class="hint" id="shop-preview" role="status"></p>
<div class="kit-actions"><button id="add-shop">リストに追加</button><button id="from-stars" class="light">お気に入りを追加</button></div>
<p role="status" id="plan-state"></p>
<p class="hint">店舗ごとの上限も決められます。価格別の試算と同じ予算を店別に分けるため、両方の金額は合算しません。</p>
<p id="plan-result" role="status" class="receipt"></p>
<a href="#return-plan" class="time-jump">何店目で切り上げるか試す ↓</a>
<ol id="trip" class="kit-grid"></ol>
</div>
<div class="time-plan" id="return-plan">
<h3>帰りの時間を残して、何店目まで回れる？</h3>
<p>訪問リストの順番で、各店からそのまま帰る場合を比べます。移動時間はご自身の見積もりです。地図や位置情報は使いません。</p>
<details class="kit-detail"><summary>例　駅に戻るまで60分なら</summary>
<p>架空の時間で計算します。駅から1店目へ10分、店内15分、駅へ10分、予備5分で計40分。20分残ります。</p>
<p>1店目から駅に戻らず、2店目へ8分、店内12分、駅へ15分なら、10＋15＋8＋12＋15＋予備5＝65分。予算が足りても5分超えるので、1店目で切り上げる案が残ります。</p></details>
<div id="time-ui" hidden>
<p id="time-none">上の訪問リストにお店を追加すると、試算できます。</p>
<div id="time-inputs" hidden>
<div class="money-row">${field("出発から帰着まで（分）","time-limit","",5)}${field("最後に残す予備（分）","time-reserve","",5)}</div>
<p class="hint">移動は前の店から、帰路はその店から駅や約束の場所までの時間です。予備は最後に一度だけ足します。不要なら0を入力してください。</p>
<ol id="time-legs"></ol>
<div id="time-answer" class="receipt" role="status" aria-atomic="true"></div>
<button type="button" class="light" id="time-clear">時間だけ消す</button>
<p class="hint">試算の時間は端末保存・JSONの対象外です。順番を変えると、出発元が変わった移動欄だけ空になります。営業時間や在庫は各店で確認してください。</p>
</div>
<div class="links"><a href="#plan">訪問先と配分を調整する</a><a href="#collection">欲しいものと重複を確認</a></div>
</div>
</div>
<details class="kit-detail"><summary>店選びと比較のコツ</summary><p>「面」は設置面数で、「種類」とは単位が違います。規模は${verified}の公式案内を確認した一部のお店の目安です。掲載がなくても品数が少ないとは限りません。</p><p>立ち寄る順に候補を並べ、移動が必要になったら、残り時間と交通費を再確認。営業時間や駐車料金は当日の施設案内へ。<a href="/gacha-shopping-route">家族で回る例を見る</a></p></details>
</section>
<section class="kit" id="collection" aria-labelledby="collection-heading">
<h2 id="collection-heading"><span>03</span> コレクションを整理</h2>
<p>欲しいもの、手元にある数、重複と支払額をまとめます。例として同じものが3個あって1個だけ残すなら「持っている数」は3、「うち重複」は2です。</p>
<div data-kit hidden>
<label>品名・見分け方<input id="item-name" maxlength="60" autocomplete="off" spellcheck="false" placeholder="例　喫茶店シリーズ・青いカップ"></label>
<label class="check"><input type="checkbox" id="wish" checked>欲しいもの</label>
<div class="money-row">${field("持っている数","owned",0,4)}${field("うち重複","extra",0,4)}${field("支払合計（円）","yen",0,8)}</div>
<p class="hint">支払合計には重複分も含めてください。過去の支払額は今日の上限から自動で引かれません。</p>
<div class="kit-actions"><button id="add-item">記録に追加</button><button id="cancel-edit" class="light" hidden>編集をやめる</button></div>
<p role="status" id="item-state"></p>
<div class="receipt" id="totals" role="status"></div>
<label>表示を絞る<select id="show-items"><option value="all">すべて</option><option value="wish">欲しいもの</option><option value="owned">持っているもの</option><option value="extra">重複あり</option></select></label>
<ul id="items" class="kit-grid"></ul>
</div>
<h3 id="case-width">ケースの横一列に何個飾れる？</h3>
<p>内幅300mmに幅50mmのミニチュアを10mmずつ離すと、5個で290mmです。両端の余白や柱の分は先に内幅から引き、台座や突起を含む一番広い幅で試してください。</p>
<div id="case-fields" hidden>
<div class="money-row">${field("使える内幅（mm）","case-inner",300,4)}${field("1個の幅（mm）","case-piece",50,4)}${field("間隔（mm）","case-gap",10,4)}</div>
<p id="case-result" role="status" class="receipt"></p>
<p class="hint">一覧の絞り込みにかかわらず、全記録の所有数から重複を引いて試算します。寸法は保存されません。高さと奥行きも別に確認しましょう。</p>
</div>
<p><a href="/guide#storage">重複を分けて飾る方法とケースの測り方</a></p>
</section>
<section class="kit" id="backup" aria-labelledby="backup-heading">
<h2 id="backup-heading"><span>04</span> 保存と引き継ぎ</h2>
<p>この端末・ブラウザで予算、訪問先、チェックと記録をまとめて保存できます。別の端末と自動同期しません。サイトデータの消去やプライベートモードの終了で失われることがあります。</p>
<div data-kit hidden>
<p class="hint">保存前に品名の追加・編集を確定してください。書き出したJSONには予算・訪問先・持ち物が含まれ、時間とケース寸法は含まれません。自分で書き出したファイルだけを読み込み、他人に渡さず保管してください。</p>
<div class="kit-actions"><button id="save-copy">端末に保存</button><button id="download" class="light">JSONを書き出す</button></div>
<label>引き継ぐファイル（512 KBまで）<input id="upload" type="file" accept=".json,application/json"></label>
<div class="kit-actions"><button id="restore" class="light">内容を確認して読み込む</button><button id="erase" class="light danger">ノートを消去</button></div>
<p class="hint">消去の対象はこのノートだけです。店舗のお気に入りとダウンロードしたファイルは残ります。</p>
</div>
<p><a href="/privacy">アクセス解析と端末保存について</a></p>
</section>
<div class="save-strip" data-kit hidden><p id="persistence" role="status"></p><button id="save">端末に保存</button></div>
</main>
<footer><div class="wrap">播磨ガチャ入荷ナビ · <a href="./">トップ</a> · <a href="/finder">店舗検索</a></div></footer>
<script src="favorites.js"></script><script src="tools-core.js"></script><script src="tools.js"></script><script src="complete.js"></script></body></html>`;
}
function writeTools(root,out,base,view=visitors(root)){
  for(const file of ["tools-core.js","tools.css","tools.js"])fs.copyFileSync(path.join(root,file),path.join(out,file));
  fs.writeFileSync(path.join(out,"tools.html"),toolsPage(view,base));
  return "tools.html";
}
module.exports={toolsPage,writeTools};
