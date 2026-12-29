"use strict";
// Original editorial guidance. Location facts come only from the maintained
// store catalog; no manufacturer descriptions, images, live stock or invented
// opening hours, parking fees, walking times, or firsthand experience.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const GUIDE_FILES=["gacha-area-guide.html","gacha-shopping-route.html","gacha-new-item-guide.html"];
const AREAS=[["姫路市","himeji"],["加古川市","kakogawa"],["明石市","akashi"],["高砂市","takasago"],["太子町","taishi"],["三木市","miki"],["宍粟市","shiso"],["神戸市西区","kobe-nishi"]];
const TITLES=["地域・目的別 ガチャ店舗の選び方","買い物ついでのガチャ巡り計画","新着ガチャ情報の見方・確認手順"];
const section=(title,body)=>'<section class="notice"><h2>'+esc(title)+'</h2>'+body+'</section>';
const p=s=>'<p>'+esc(s)+'</p>';
const nav=()=>'<section class="notice editorial-guides"><h2>ガチャ探しに役立つガイド</h2><ul>'+GUIDE_FILES.map((file,i)=>'<li><a href="'+file+'">'+TITLES[i]+'</a></li>').join("")+'</ul></section>';
function catalog(root){
 const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,"stores.js"),"utf8"),ctx,{timeout:1000});
 const rows=Array.from(ctx.window.HARIMA_STORES||[]);
 if(!rows.length)throw Error("Editorial catalog empty");return rows;
}
function storeLink(s){return /^https:\/\/[^\s]+$/.test(String(s.official||""))?'<a href="'+esc(s.official)+'" target="_blank" rel="noopener noreferrer">'+esc(s.name)+'</a>':esc(s.name);}
function namedList(rows,names){
 const selected=names.map(n=>rows.find(s=>s.name===n)).filter(Boolean);
 if(!selected.length)return p("掲載店舗の最新情報は地域別ページで確認してください。");
 return '<ul>'+selected.map(s=>'<li>'+storeLink(s)+(s.facility?' — '+esc(s.facility):'')+'</li>').join("")+'</ul>';
}
function page(file,title,description,body,base){
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' | 播磨ガチャ入荷ナビ</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+base+file.replace(/\.html$/,"")+'"><link rel="stylesheet" href="style.css"></head><body><header><div class="wrap"><p class="eyebrow">HARIMA GACHA NAVI</p><h1>'+esc(title)+'</h1></div></header><main class="wrap"><p><a href="./">← 店舗検索へ戻る</a></p>'+body+section("掲載情報の根拠",p("本記事は運営者が編集した利用ガイドです。店舗名・所在地・施設名・規模は本サイトの公式案内に基づく掲載台帳を参照しています。実際の訪問記録や入荷・在庫を保証する情報ではありません。営業・交通・駐車条件は出発前に各公式案内をご確認ください。"))+nav()+'</main><footer><div class="wrap">播磨ガチャ入荷ナビ · <a href="guide.html">使い方</a> · <a href="about.html">運営・お問い合わせ</a> · <a href="privacy.html">プライバシーポリシー</a></div></footer></body></html>\n';
}
function writeGuides(root,out,base,view){
 const rows=catalog(root);
 const counts=AREAS.map(([city,slug])=>({city,slug,stores:rows.filter(s=>s.city===city)})).filter(x=>x.stores.length);
 const areaTable='<div class="editorial-table-wrap"><table class="editorial-table"><thead><tr><th scope="col">地域</th><th scope="col">掲載店舗</th><th scope="col">公式商品一覧リンク</th></tr></thead><tbody>'+counts.map(x=>'<tr><th scope="row"><a href="city/'+x.slug+'/">'+esc(x.city)+'</a></th><td>'+x.stores.length+'件</td><td>'+x.stores.filter(s=>s.inventory).length+'件</td></tr>').join("")+'</tbody></table></div>'+p("掲載店舗数は本サイトの台帳の件数であり、地域内の全店舗数ではありません。公式商品一覧リンク数はリンクの有無を示し、差分監視の成功数ではありません。");
 const capacityRows=rows.filter(s=>Number.isFinite(s.capacity)&&["面","種類"].includes(s.capacityUnit));
 const scale=["面","種類"].map(unit=>'<h3>'+unit+'表記のある店舗</h3><ul>'+capacityRows.filter(s=>s.capacityUnit===unit).sort((a,b)=>b.capacity-a.capacity).map(s=>'<li>'+storeLink(s)+' — '+esc(s.capacity)+' '+unit+'</li>').join("")+'</ul>').join("");
 const area=section("地域を先に決めるか、商品を先に決めるか",p("特定の商品が目的なら、最初に公式商品一覧や店舗の告知を確認し、該当する地域へ絞ります。まだ欲しい商品が決まっていない場合は、普段の買い物先や移動経路から地域を選ぶ方が無駄な移動を減らせます。設置規模が大きくても目当ての商品があるとは限りません。"))+
 section("地域別の掲載状況",areaTable)+
 section("規模を比較するときの注意",p("面は機械の設置面数、種類は取り扱い種類の表記です。同じ商品が複数面に並ぶこともあり、異なる単位を足したり順位付けしたりしません。以下は台帳の数値を単位ごとに並べた目安です。数値のない店舗は小規模という意味ではありません。")+scale)+
 section("家族・短時間・特定商品で選ぶ",'<ul><li>家族で寄る場合：商業施設内の候補を選び、トイレ・休憩場所・駐車条件を施設案内で確認する。</li><li>短時間の場合：駅やいつもの買い物先など、目的地と同じ施設の店舗を優先する。</li><li>特定商品を探す場合：公式商品ページと店舗公式発信を確認し、対象店舗に問い合わせる。未確認の在庫を前提に遠出しない。</li><li>予算重視の場合：商品代だけでなく交通費・駐車費用も含めて比較する。</li></ul>');
 const shopping=section("まず予算と移動範囲を決める",p("ガチャ巡りの目的を、特定のシリーズを探す日と、いろいろ見て楽しむ日で分けます。前者は目的の公式商品情報を先に確認し、後者は複数店舗が同じ駅周辺・施設にある候補を選びます。以下は掲載台帳に基づく立ち寄り候補で、時刻表・移動時間を含む確定旅程ではありません。"))+
 section("姫路：駅前で候補をまとめる",p("駅前町の掲載店を起点に、同じ住所の施設と商店街の店舗を候補にします。すべてを回る必要はなく、時間と予算に応じて候補を絞ってください。")+namedList(rows,["#C-pla ピオレ姫路店","CAPSULEPOP mini 1号店","CAPSULEPOP mini 2号店","#C-pla 姫路みゆき通り店"])+p("別の買い物予定があるなら、駅前ルートと商業施設ルートを分けると無理のない計画になります。")+'<p><a href="city/himeji/">姫路市の全掲載店</a></p>')+
 section("加古川：駅前・東加古川・別府を使い分ける",p("加古川駅近くの掲載店、東加古川の施設内店舗、別府の商業施設内店舗を、それぞれの目的地に合わせて選びます。三つを一度に回る前提ではなく、当日の移動経路に合う候補を選ぶのがポイントです。")+namedList(rows,["CAPSULE POP 加古川店","ガシャポンバンダイオフィシャルショップ 未来屋書店加古川店","ガチャマンボウ アリオ加古川店"])+'<p><a href="city/kakogawa/">加古川市の全掲載店</a></p>')+
 section("明石：同じ買い物先の複数フロアを確認する",p("明石駅周辺、大久保、西二見の候補を別々に考えます。大久保の商業施設には複数の掲載店があるため、館内フロア案内を確認してから立ち寄り順を決めると探しやすくなります。")+namedList(rows,["Pon! アスピア明石店","ガシャポンバンダイオフィシャルショップ 未来屋書店明石店","TOYS SPOT PALO 明石店","ガシャポンのデパート イトーヨーカドー明石店"])+'<p><a href="city/akashi/">明石市の全掲載店</a></p>')+
 section("神戸市西区：西神中央と別の買い物先を分ける",p("西神中央の施設内にある掲載店を同じ日の候補にし、竜が岡・学園西町の店舗は別の移動目的がある日に検討する方法があります。施設間の経路、営業時間、駐車条件は最新の案内で確認してください。")+namedList(rows,["ドリームカプセル エキソアレ西神中央","gashacoco ビッグエコー西神中央プレンティ","ガシャポンバンダイオフィシャルショップ イズミヤSC西神戸店","ガチャガチャの森神戸学園店"])+'<p><a href="city/kobe-nishi/">神戸市西区の全掲載店</a></p>')+
 section("出発前チェック",'<ul><li>店舗の公式サイトで営業日とフロアを確認したか。</li><li>目当ての商品がある場合は、掲載と実在庫を混同していないか。</li><li>予算・移動・休憩の予定に無理がないか。</li><li>現金が必要か、両替機の有無を確認したか。台帳に記載がない場合は未確認として扱う。</li></ul>');
 const newItem=section("新着情報をどう読むか",p("このサイトの新着は、承認済み店舗の公式商品一覧で初めて観測したリンクです。表示は初回検出後8時間までです。新着マークが付いた時刻は本サイトの検出時刻であり、発売時刻や店頭への搬入時刻ではありません。過去に見た商品が再び先頭ページに現れても新着として数えません。"))+
 section("表示状況別の次の行動",'<div class="editorial-table-wrap"><table class="editorial-table"><thead><tr><th scope="col">表示</th><th scope="col">意味</th><th scope="col">次にすること</th></tr></thead><tbody><tr><th scope="row">新着あり</th><td>初めて確認した公式商品リンク</td><td>リンク先で商品名・店舗を照合</td></tr><tr><th scope="row">新着なし</th><td>表示期間内の新規検出なし</td><td>公式X・公式一覧を確認。商品がないとは断定しない</td></tr><tr><th scope="row">未取得・更新不明</th><td>更新情報が確認できていない</td><td>最新状態を公式ページで直接確認</td></tr><tr><th scope="row">公式商品一覧なし</th><td>差分検出の対象外の場合がある</td><td>公式店舗案内や公式Xから確認</td></tr></tbody></table></div>')+
 section("目当ての商品を探す手順",'<ol><li><a href="product-updates.html">新しく掲載されたガチャ</a>で対象店舗を絞り込みます。</li><li>商品名リンクを開いて正式な商品名・シリーズを確かめます。</li><li>店舗カードの公式情報で店舗を確認し、販売状況や営業日を確認します。</li><li>候補が複数なら移動しやすい順に選びます。遠方の場合は来店前に在庫確認を優先します。</li><li>よく利用する店舗はお気に入りに登録します。端末やサイトを変更した場合は登録が引き継がれないことがあります。</li></ol>')+
 section("確認頻度と注意点",p("巡回は最短15分間隔ですが、公式側の更新・アクセス制限、処理の遅延、キャッシュにより反映が遅れることがあります。対象一覧の先頭範囲だけを確認するため、全商品や全店舗の入荷は把握できません。初回観測時には比較の基準を作るため新着判定を抑制します。商品画像や在庫を独自に再掲載せず、公式の確認先へ案内します。"));
 const bodies=[area,shopping,newItem],descs=["掲載台帳の地域別件数と設置規模、目的に合わせた店舗選びを解説します。","姫路・加古川・明石・神戸市西区の買い物ついでの立ち寄り候補を整理します。","15分巡回と8時間の新着表示を正しく読み、公式情報で確認する手順を案内します。"];
 if(view){
  const guidance=require("./visitor-guidance.cjs");
  bodies[0]=guidance.areaGuide(view);
  bodies[1]=guidance.shoppingGuide(view)+shopping;
  bodies[2]=guidance.itemGuide(view)+newItem;
  descs[0]="兵庫・大阪・京都の掲載"+view.rows.length+"店舗を市区町別に比較。施設や売場、設置面数と種類の違い、目的別の選び方をまとめます。";
  descs[1]="姫路・加古川・明石・神戸市西区・大阪・京都のガチャ巡り6案。駅やフロアを目印に、予算や帰りの時間で行き先を選べます。";
  descs[2]="直近7日間の店舗別・地域別・時間帯別の新着傾向。発売日・入荷日・新着時刻の違いとSNS、公式一覧の使い分けを解説します。";
 }
 GUIDE_FILES.forEach((file,i)=>fs.writeFileSync(path.join(out,file),page(file,TITLES[i],descs[i],bodies[i],base)));
 return GUIDE_FILES;
}
module.exports={GUIDE_FILES,writeGuides,nav};
