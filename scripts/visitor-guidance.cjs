"use strict";
const {esc,verified,officialLink}=require("./visitor-catalog.cjs");
const part=(title,text,id="")=>'<section class="notice outing"'+(id?' id="'+id+'"':'')+'><h2>'+title+'</h2>'+text+'</section>';
const finder=code=>"/finder?area="+code;
const tools='<div class="links"><a href="/tools#budget">予算と残金を計算</a><a href="/tools#plan">行きたいお店を比較</a><a href="/tools#collection">欲しいものを記録</a></div>';
function areaGuide(view){
  const {groups,rows}=view;
  const lists=rows.filter(s=>s.catalog).length,watched=rows.filter(s=>s.watched).length;
  const regions=[...groups].map(([a,stores])=>{
    const entries=stores.map(s=>{
      const links=s.catalog?(s.watched?"一覧あり・新着を確認":"一覧あり・自動確認なし"):"店舗情報のみ";
      return '<li><strong>'+officialLink(s)+'</strong><br>'+esc(s.facility)+
        (s.scale?" · "+esc(s.scale):"")+'<br><small>'+links+(s.official?"":" · 直接リンク保留中")+'</small></li>';
    }).join("");
    return '<details id="place-'+a.id+'"><summary>'+esc(a.name)+'　'+stores.length+'店</summary>'+
      '<p><a href="'+finder(a.id)+'">'+esc(a.name)+'で検索</a>'+
      (a.slug?' ・ <a href="/city/'+esc(a.slug)+'/">地図と店舗カード</a>':"")+'</p><ul>'+entries+'</ul></details>';
  }).join("");
  return part("兵庫でお店を選ぶときの三つの目安",`
<p>好きなシリーズを探す日は、店の大きさよりも商品名を確認できるかが先です。知らない商品と出会いたい日は、同じ建物に複数の売場があるか、帰りに無理なく立ち寄れるかを比べてみましょう。</p>
<h3>駅で用事を済ませるなら</h3>
<p>姫路では、ピオレ2で買い物のついでに寄るか、みゆき通りで専門店を見比べるかを先に決めます。ピオレ姫路店は443種類、姫路駅前みゆき通り店は629種類の案内です。「2号店」「3号店」とは別の売場なので、SNSの写真だけで判断せず店名まで照合しましょう。</p>
<h3>家族で違うものを探すなら</h3>
<p>加古川のカピル21では1階と2階を合わせた種類数が案内されています。先に全員で片方の売場を見てから、もう片方へ移るかを相談。明石で商品名を照合するなら、大久保の未来屋書店と西二見のイトーヨーカドーにはそれぞれ別の公式一覧があります。</p>
<h3>短時間だけ立ち寄るなら</h3>
<p>神戸で映画の予定があるならハーバーランド、垂水区で買い物するならジェームス山の候補を確認。高速道路の下り線にある淡河は、市街地の買い回りに含めず、走行予定と方向が合うときだけ候補にします。</p>
<div class="links"><a href="/finder">地域・チェーンで検索</a><a href="/gacha-shopping-route">予算別の回り方</a><a href="/tools#plan">候補を並べて比較</a></div>`)+
  part("地域別に見る全"+rows.length+"店の売場と規模",`
<p>掲載は${groups.size}市区町。公式商品一覧を開けるのは${lists}店、そのうち自動で新着を確認するのは${watched}店です。掲載外の店舗もあります。地域名を開くとJavaScriptなしで店名、施設や所在地、公式案内を確認できます。</p>
<p>「面」は設置面数、「種類」は品ぞろえの表記です。同じ商品が複数面に並ぶ場合があるため、違う単位を足したり、大小を比べたりしません。規模は${verified}に各リンク先で確認した例です。数値のない店も候補に入れましょう。</p>
${regions}`,"places");
}
function shoppingGuide(view){
  const kobe=view.rows.filter(s=>s.area.parent==="28100"&&!s.area.slug);
  const other=kobe.map(s=>'<li>'+esc(s.area.name)+' · '+officialLink(s)+'<br>'+esc(s.facility)+
    (s.scale?' · '+esc(s.scale):"")+'</li>').join("");
  return part("1,500円で家族2人が立ち寄る例",`
<p>交通費などを先に除き、遊びに使える分が合計1,500円なら、1人750円。300円の台を2回選ぶと残り150円で、400円の台は追加できません。先に両方の台を見てから1回ずつ選ぶと、残り50円で2種類のシリーズを楽しめます。</p>
<p>お店をまたいで使うときは、1店目に600円、2店目に800円までと決めて、100円は残す方法もあります。欲しいものがなければ見送ります。休憩場所や帰りの時刻も先に決め、移動を増やす前にいったん区切りましょう。</p>${tools}`)+
  part("神戸の行き先を区で選ぶ",`<p>西区以外にも候補があります。中央区は商業施設のフロア、垂水区は書店の場所を確認。北区の高速道路の店舗は進行方向に注意してください。設置面数は${verified}の各店案内です。</p><ul>${other}</ul><p><a href="/finder?area=28100">神戸の掲載全区から絞り込む</a></p>`);
}
function itemGuide(view){
  const listed=view.rows.filter(s=>s.catalog).length;
  return part("発売日、入荷日、新着の時刻を分けて読む",`
<dl><dt>発売日</dt><dd>メーカーが案内する販売開始の目安です。「第3週」と書かれていても最寄りの店に並ぶ日は決まりません。</dd>
<dt>入荷日・販売開始日</dt><dd>お店に商品が届いた日と、実際に台で回せる日は違うことがあります。公式SNSでは店舗名・投稿日・販売開始や完売の続報を確認します。</dd>
<dt>新着の検出時刻</dt><dd>当サイトが対象の公式一覧で新しいリンクを見つけた時刻です。例えば10時に検出すれば18時になると表示から外れます。18時に売り切れたという意味ではありません。</dd></dl>`)+
  part("名前は分かるのに見つからないとき",`
<ol><li>長いタイトルから「ミニチュア」など特徴のある短い語を選び、新着を検索します。第2弾・再販・色違いは商品名の末尾も照合します。</li>
<li>出ない場合は検索語を消して「公式商品一覧あり」を選びます。掲載${view.rows.length}店中${listed}店に一覧への入口があり、自動確認の対象外や表示期間を過ぎた商品も自分で探せます。</li>
<li>同じ施設でも、支店・売場・フロアを確認。SNSが複数店舗共通なら、支店名のない投稿だけで行き先を決めないでください。店舗が在庫問い合わせを受け付けていないときは案内に従いましょう。</li></ol>
<p>見つからない日は品名と欲しい色だけメモして、次の買い物のときに照合できます。</p><div class="links"><a href="/finder?view=catalog">一覧のあるお店</a><a href="/finder?view=social">公式Xがあるお店</a><a href="/tools#collection">欲しいものをメモ</a></div>`);
}
const storage=part("ガチャの収納と、ケース選びの手順",`
<h3>買う前に、手持ちの箱で並べる</h3>
<p>まず「飾る」「入れ替え用」「重複」に分けます。小さな付属品は本体と同じ袋に入れて品名を添えると、次に開いたときに組み合わせが分かります。重複は別の箱に入れて、飾る数と持っている数を分けておきましょう。</p>
<h3>外寸で置き場所を、内寸で飾れる数を決める</h3>
<ol><li>棚の幅、奥行き、高さを測り、扉やふたを開けるための空きも取ります。</li><li>一番高いものは台座と突起を含めて測ります。奥行きは、正面を向いたときに最も張り出す部分で測ります。</li><li>例えば内幅30cmに、台座幅5cmのものを1cmずつ離して並べると、5個で29cm、6個では35cmです。端の余白や柱、内側の段差がある場合はその分も引きます。</li></ol>
<h3>飾り方から選ぶ</h3>
<p>後ろの列が隠れるなら、紙でひな段を仮組みして目の高さから確認します。段を上げた分だけ天井までの余裕が減ります。入れ替えが多ければ前から開くタイプ、ほこりを防ぎたいならふたの隙間も比較。重ねる場合は製品ごとの対応と耐荷重を確認しましょう。</p>
<p><a href="/tools#collection">持ち物と重複を数える</a>と、<a href="/tools#case-width">ケースの横一列に並ぶ数と必要な内幅</a>を試算できます。手持ちの箱で足りる場合は買い足す必要はありません。</p>`,"storage");
const cityTips={
  himeji:["駅周辺で似た名前の店を取り違えないために","ピオレ2、グランフェスタ4番街、みゆき通りのどこに用事があるかで候補を分けます。グランフェスタのminiは1号店と2号店があるため、共通の発信なら両方の店名を確認しましょう。姫路大津やリバーシティーの売場は駅前の予定と分けて考えます。"],
  kakogawa:["同じ加古川でも買い物先は三つ","駅前のカピル21はSide-Aが1階、Side-Bが2階です。東加古川で本を探すならイオン加古川店3階の未来屋書店、別府での買い物ならアリオ加古川3階を候補に。新着で調べられるお店と、館内で探すお店を分けておくと迷いません。"],
  akashi:["大久保と西二見のどちらで探すか","大久保のイオン明石店では2番街2階の未来屋書店と、別の売場にあるPALOを取り違えないようにします。西二見のイトーヨーカドーは3階です。公式の商品一覧を開くときはページ上部の店舗名を確認しましょう。"],
  "kobe-nishi":["西神中央駅周辺と西神戸の違い","エキソアレ西神中央の2階と、プレンティ専門店二番館の1階は別の売場です。イズミヤSC西神戸店は公式商品一覧を直接調べられます。自動の新着には含まれないので、表示が空でも候補から外す必要はありません。"],
  miki:["三木サービスエリアは下り線","目的地までの経路に下り線の休憩予定があるときの候補です。上り線の施設や一般道から同じ売場へ行けるとは限りません。出発前に休憩する側を確かめ、運転中は操作しないでください。"],
  taishi:["書店で探すときは支店名を照合","TSUTAYA太子店と姫路市の広峰店・飾磨店では、公式商品一覧が別です。太子店の一覧を開き、シリーズ名の後ろの弾数まで照合してから出かけましょう。見つからなくても、ほかの支店の表示は太子店の在庫を示しません。"],
  shiso:["山崎で本と一緒に探すなら","イオン山崎店では3階の未来屋書店が目印です。施設の開店時刻だけで決めず、書店の営業案内を先に確認。公式一覧はほかの未来屋書店の売場と共通ではないので、山崎店の表示であることを確かめます。"],
  takasago:["新着一覧に頼らず高砂で探す方法","イオン高砂店2階のTOYS SPOT PALOは、新着の自動確認に含まれません。施設のフロア案内で売場と営業日を確認し、普段の買い物に合わせて探す候補です。同じチェーンの別店舗の入荷案内とは分けて考えましょう。"]
};
function enhance(html,file,view){
  const total=view.rows.length,original=view.rows.filter(s=>s.area.slug).length;
  if(file==="index.html"){
    return html.replace("播磨地域・神戸市西区のガチャガチャ店舗公式情報を地域別に探せる案内サイト。","兵庫の掲載"+total+"店を地域・チェーンから検索。新着の確認、予算計算、ガチャ巡りの計画、コレクション整理に使える無料の案内サイトです。")
      .replace("播磨・神戸市西区のガチャガチャ店舗・公式X情報","兵庫のガチャガチャ店舗・新着情報とお店巡り")
      .replace("公式情報を、近くの街から見つけよう。","播磨から神戸・阪神・但馬まで。お店探しと、出かける準備を一緒に。")
      .replace("店舗の公式情報をまとめてチェック","播磨・神戸市西区の"+original+"店を詳しく探す")
      .replace('<div id="stores" class="grid"></div>','<div id="stores" class="grid"><p id="store-fallback">店舗カードが表示されないときは<a href="/gacha-area-guide#places">地域別の店舗表</a>を開いてください。</p></div>');
  }
  if(file==="product-updates.html"){
    return html.replace("最終比較日時を確認しています。","最終比較日時は未確認です。")
      .replace("情報を確認しています。店舗別の公式一覧は下からご覧いただけます。","新着を表示できない場合も、下の店舗別の公式一覧から直接探せます。")
      .replace('</main>',part("新着がない日のお店探し",'<p>新着が0件でも、すでに掲載された商品や自動確認の対象外のお店を探せます。<a href="/finder?view=catalog">公式商品一覧のある店に絞る</a>か、<a href="/gacha-area-guide#places">全店の売場を地域別に確認</a>してください。</p>'+tools)+'</main>');
  }
  if(file==="guide.html")return html.replace("</main>",storage+"</main>");
  if(file==="about.html")return html.replace("兵庫県播磨地域と神戸市西区","播磨を中心に兵庫県内")
    .replace("</main>",part("店舗表とガイドの編集方法",'<p>検索は'+total+'店、トップの詳細カードと地域ページは従来の'+original+'店が対象です。公式案内と施設名や所在地を照らし合わせ、同じチェーンでも支店を区別します。直接リンクや自動取得の条件を確認中の店もあります。掲載リストは県内の全店舗を網羅していません。</p><p>ガイドの立ち寄り方や計算例は編集上の提案です。店舗での体験談や在庫の保証は掲載していません。<a href="/gacha-area-guide#places">店別の根拠と掲載範囲</a>を確認できます。</p>')+"</main>");
  if(file==="privacy.html")return html.replace("<h2>アクセス解析</h2>",'<h2>お出かけノートと端末内の保存</h2><p>予算、訪問計画、欲しいものや支払額はブラウザ内で処理します。保存するとこのサイトのローカルストレージに残り、再訪時に読み込まれます。お気に入りからの追加は端末内で行います。ツールの機能別の利用は集計しますが、入力した数値・品名・リストや読み込んだファイルをサーバーや解析イベントに送りません。</p><p>ツールの「ノートを消去」で保存分を削除できます。書き出したファイルは別途ご自身で管理してください。</p><h2>アクセス解析</h2>');
  const tip=cityTips[file.split("/")[1]];
  if(file.startsWith("city/")&&tip){
    const region=[...view.groups.keys()].find(a=>a.slug===file.split("/")[1]);
    return html.replace('<section class="grid" id="area-stores"',part(tip[0],'<p>'+tip[1]+'</p><div class="links"><a href="'+finder(region.id)+'">この地域で絞り込む</a><a href="/tools#plan">訪問先と上限を決める</a></div>')+'<section class="grid" id="area-stores"');
  }
  return html;
}
module.exports={areaGuide,shoppingGuide,itemGuide,enhance,tools};
