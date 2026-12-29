"use strict";
// Separate build output: GitHub Pages and its existing URLs remain untouched.
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),out=path.join(root,"dist-cloudflare");
const {execFileSync}=require("node:child_process");
const {writeGuides,nav}=require("./cloudflare-editorial-guides.cjs");
const {readCityCatalog,regionalPage,inventoryDirectory}=require("./cloudflare-city-seo.cjs");
const {addSiteMetadata}=require("./cloudflare-site-metadata.cjs");
const {publicList,publicHTML}=require("./source-policy.cjs");
const {readConfig,applyVerification}=require("./adsense-preparation.cjs");
const adConfig=readConfig(root);
const {readAffiliate,applyAffiliate,css:affiliateCss}=require("./rakuten-affiliate.cjs");
const affiliateEnabled=readAffiliate(root);
const {readAnalytics,addAnalytics,privacy:analyticsPrivacy}=require("./ga4.cjs");
execFileSync(process.execPath,[path.join(root,"scripts/generate-city-pages.cjs")],{cwd:root,stdio:"inherit"});
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const files=["index.html","product-updates.html","guide.html","about.html","privacy.html","style.css","stores.js","app.js","favorites.js","store-card-gachas.js","city-gacha-cards.js","product-updates.js","recent-products.js","x-embed.js","timeline-board.js","robots.txt","sitemap.xml"];
for(const file of files)fs.copyFileSync(path.join(root,file),path.join(out,file));
fs.writeFileSync(path.join(out,"stores.js"),publicList(fs.readFileSync(path.join(root,"stores.js"),"utf8")));
fs.cpSync(path.join(root,"city"),path.join(out,"city"),{recursive:true});
// Production Pages URLs are self-canonical; GitHub Pages stays available.
const production=!process.argv.includes("--preview");
const measurementId=production?readAnalytics(root):null;
const cityCatalog=production?readCityCatalog(root):null;
// Carry over the existing owner-issued Search Console file, unchanged.
// Keep it out of preview builds and the list of canonical content pages.
if(production)fs.copyFileSync(path.join(root,"google9f147e00b9e052c3.html"),path.join(out,"google9f147e00b9e052c3.html"));
const oldBase="https://noranamani.github.io/harima-gacha-navi/",base=production?"https://harima-gacha-navi.pages.dev/":oldBase;
const cityDirs=fs.readdirSync(path.join(out,"city"),{withFileTypes:true}).filter(d=>d.isDirectory()&&fs.existsSync(path.join(out,"city",d.name,"index.html"))).map(d=>d.name);
const countRows=production&&JSON.parse(fs.readFileSync(path.join(root,"data/product-links-input.json"),"utf8")).publicationApproved===true?
  require("./source-counts.cjs").sources([...cityCatalog.values()].flat()):[];
const countNames=new Set(countRows.map(s=>s.name));
if(countRows.length){
 const code=fs.readFileSync(path.join(root,"listing-counts.js"),"utf8");
 fs.writeFileSync(path.join(out,"listing-counts.js"),"window.HARIMA_COUNT_ROWS="+JSON.stringify(countRows)+";\n"+code);
}
const paths=["index.html","product-updates.html","guide.html","about.html","privacy.html",...cityDirs.map(d=>"city/"+d+"/index.html")];
const urls=[];
const view=production?require("./visitor-catalog.cjs").visitors(root):null;
if(view)for(const s of view.rows)s.countCheck=countNames.has(s.name);
paths.push(...writeGuides(root,out,base,view));
if(production){
 paths.push(require("./finder-page.cjs").writeFinder(root,out,base));
 paths.push(require("./tools-page.cjs").writeTools(root,out,base));
}
for(const file of paths){
 const suffix=file==="index.html"?"":file.endsWith("/index.html")?file.slice(0,-"index.html".length):file.replace(/\.html$/,"");
 const url=base+(production?suffix:(file.endsWith(".html")&&!file.endsWith("index.html")?file:suffix));urls.push(url);
 const p=path.join(out,file);let html=fs.readFileSync(p,"utf8");
 html=publicHTML(html);
 html=html.replace(/<!-- legacy-migration-start -->[\s\S]*?<!-- legacy-migration-end -->/g,"");
 if(!/<link rel="canonical" href="[^"]+">/.test(html))throw Error("Missing canonical: "+file);
 html=html.replace(/<link rel="canonical" href="[^"]+">/,'<link rel="canonical" href="'+url+'">');
 if(production&&file.startsWith("city/"))html=regionalPage(html,cityCatalog,countNames);
 if(countRows.length&&(["index.html","finder.html","product-updates.html"].includes(file)||file.startsWith("city/"))){
  html=html.replace("</head>",'<script src="/listing-counts.js"></script></head>');
  if(file==="index.html")html=html.replace("対応は現在、確認済みのバンダイ公式8店舗です。","新着の対象は計"+(8+countRows.length)+"店舗です。新着一覧と店舗検索で商品名を確認できます。");
  if(file==="product-updates.html")html=html.replace("直近8時間の新着</h2>","直近8時間の新着（商品名）</h2>")
    .replace('<section class="notice" id="recent-list">','<section class="notice" id="listing-summary"><h2>店舗別の確認状況</h2><p>約15分ごとに8店舗を確認し、さらに'+countRows.length+'店舗を順番に確認します。商品名は下の新着一覧にまとめて表示します。</p><div id="listing-counts" aria-live="polite"></div></section><section class="notice" id="recent-list">');
 }
 if(file==="product-updates.html"){
  const approved=JSON.parse(fs.readFileSync(path.join(root,"data/product-links-input.json"),"utf8"));
  const directory=inventoryDirectory(cityCatalog||readCityCatalog(root),approved,view?.rows.filter(s=>countNames.has(s.name)));
  html=html.replace("</main>",directory+"</main>");
  if(!directory)html=html.replace('<a href="#official-lists">地域別の公式一覧 ↓</a>',"");
 }
 // Add editorial navigation without changing the old GitHub Pages source.
 if(file==="index.html"||file==="guide.html")html=html.replace("</main>",nav()+"</main>");
 // Put the primary destination above the filters, not below the store cards.
 if(file==="index.html"&&production){
  const quick='<nav class="notice quick-nav" aria-label="ガチャ情報のショートカット"><h2>ガチャ情報を探す</h2>'+
   '<div class="links"><a href="/finder">地域・チェーンで探す（'+view.rows.length+'店）</a><a href="product-updates.html">新着ガチャ一覧（直近8時間）</a>'+
   '<a href="#category">店舗タイプ・両替機で探す</a><a href="/finder?view=favorites">お気に入りから探す</a>'+
   '<a href="/gacha-shopping-route">ガチャ巡りガイド</a><a class="outing-cta" href="/tools">無料ツール｜予算・訪問・持ち物</a>'+
   '<a href="#area-directory">市町村別の店舗一覧</a><a href="gacha-new-item-guide.html">新着情報の見方</a></div>'+
   '<p>公式商品ページで検出した新規掲載を表示します。店舗の入荷・在庫の確定情報ではありません。</p>'+
   '<div class="store-shortcut"><button type="button" class="store-action" id="favorite-start" aria-controls="stores" hidden>店舗一覧へ</button>'+
   '<noscript>店舗は市町村別の一覧から探せます。</noscript></div></nav>';
  const start='<main class="wrap">';
  if(!html.includes(start)||!html.includes('<section class="notice"><h2>市町村別の店舗一覧</h2>'))throw Error("Home navigation anchor missing");
  html=html.replace(start,start+quick).replace('<section class="notice"><h2>市町村別の店舗一覧</h2>','<section class="notice" id="area-directory"><h2>市町村別の店舗一覧</h2>');
  const results='<section aria-live="polite"><div class="section-head"><h2>公式情報へのリンク</h2><span id="count"></span></div>';
  if(html.split(results).length!==2)throw Error("Store result anchor missing");
  html=html.replace(results,
   '<section aria-labelledby="store-heading"><div class="section-head">'+
   '<h2 id="store-heading" tabindex="-1">公式情報へのリンク</h2><span id="count" role="status"></span></div>'+
   '<div class="store-toolbar" id="store-toolbar" hidden>'+
   '<label class="favorite-filter"><input id="store-favorites" type="checkbox" aria-controls="stores">お気に入りのみ</label>'+
   '<button type="button" class="store-action" id="store-all">絞り込みを解除</button>'+
   '<p id="store-note" role="status"></p></div>');
 }
 // Contextual navigation for visitors, not a sitewide link network.
 if(production&&(file==="guide.html"||file==="product-updates.html")){
  html=html.replace("</main>",'<p class="notice"><a href="/finder">兵庫の店舗を地域・チェーン・新着商品で絞り込む</a></p></main>');
 }
 if(file==="index.html"&&production){
  const related='<section class="notice" aria-labelledby="related-sites-title"><h2 id="related-sites-title">ガチャ探しと一緒に、おでかけの準備</h2>'+
   '<p>同じ運営者の無料情報サイトです。</p><ul>'+
   '<li><a href="https://harima-yorimichi.pages.dev/">はりまよりみち</a>：播磨の公園や立ち寄り先、家族旅行の情報。</li>'+
   '<li><a href="https://noranamani-gadget-deals.pages.dev/">ガジェット比較サイト</a>：外出・車移動に便利な充電器や車載用品の比較。</li></ul></section>';
  html=html.replace("</main>",related+"</main>");
 }
 if(file==="privacy.html")html=html.replace("<h2>外部リンク</h2>",'<h2>アクセス解析</h2><p>Cloudflare版では、サイト改善のためCloudflare Web Analyticsを有効にする場合があります。ページ閲覧数や表示性能等の統計を把握するもので、広告配信を開始するものではありません。詳細は<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflareのプライバシーポリシー</a>をご覧ください。</p><h2>外部リンク</h2>');
 // Leave all existing relative paths working; append visible navigation.
 const prefix=file.startsWith("city/")?"../../":"";
 if(!html.includes('href="'+prefix+'privacy.html"'))html=html.replace("</footer>",'<div class="wrap"><a href="'+prefix+'guide.html">使い方</a> · <a href="'+prefix+'about.html">運営・お問い合わせ</a> · <a href="'+prefix+'privacy.html">プライバシーポリシー</a></div></footer>');
 if(production){
  html=require("./visitor-guidance.cjs").enhance(html,file,view);
  if(file==="privacy.html")html=html.replace("<h2>外部リンク</h2>",analyticsPrivacy+"<h2>外部リンク</h2>");
  if(html.includes("<body>")&&html.includes('<main class="wrap">')&&!html.includes('id="main-content"')){
   html=html.replace("<body>",'<body><a class="skip-link" href="#main-content">本文へ移動</a>')
    .replace('<main class="wrap">','<main class="wrap" id="main-content" tabindex="-1">');
  }
  html=applyAffiliate(html,file,affiliateEnabled);
  html=addAnalytics(addSiteMetadata(html,url),measurementId);
 }
 fs.writeFileSync(p,html);
}
applyVerification({out,production,config:adConfig});
if(production)fs.appendFileSync(path.join(out,"style.css"),`
.skip-link{position:fixed;z-index:100;top:8px;left:8px;transform:translateY(-160%);color:#fff;background:#174a75;padding:12px 18px;border-radius:6px}
.skip-link:focus{transform:none}
.skip-link:focus-visible,main:focus-visible,.links a:focus-visible{outline:3px solid #1761ba;outline-offset:3px}
nav.links a,nav .links a{display:inline-flex;align-items:center;min-height:44px}
.quick-nav .links a.outing-cta{background:#096456;color:#fff}
.outing{overflow-wrap:anywhere;line-height:1.75}
.outing summary,.outing .links a{min-height:44px;padding-block:11px;cursor:pointer;font-weight:700}
.outing summary{color:#174a75;border-bottom:1px solid #d5e3f0}
.outing :is(ol,ul){padding-inline-start:1.4em}
.outing dt{font-weight:700;color:#174a75}
.outing dd{margin:4px 0 15px}
.outing details>ul{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));padding:0;gap:8px}
.outing details li{border:1px solid #d5e3f0;border-radius:12px;padding:14px;margin:0}
.outing details li small{color:#435976;font-size:.91rem}
.outing details li strong a{display:inline-block;min-height:44px;padding-block:7px}
@media(max-width:560px){.quick-nav .links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.quick-nav .links a{font-size:.88rem;padding:9px 10px}.notice.outing{padding:17px}}
`);
if(production&&affiliateEnabled)fs.appendFileSync(path.join(out,"style.css"),affiliateCss);
fs.appendFileSync(path.join(out,"style.css"),"\n.editorial-table-wrap{overflow-x:auto}.editorial-table{border-collapse:collapse;width:100%;font-size:.95rem}.editorial-table th,.editorial-table td{padding:10px 12px;border-bottom:1px solid #dce5f1;text-align:left;vertical-align:top}.editorial-table thead{background:#eef3fa}.editorial-guides li,.notice li{line-height:1.8;margin-bottom:6px}\n");
fs.writeFileSync(path.join(out,"sitemap.xml"),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>'<url><loc>'+u+'</loc></url>').join("\n")+'\n</urlset>\n');
// Redirect only the two public JSON endpoints. No server-side fetch or Functions.
const raw="https://raw.githubusercontent.com/noranamani/harima-gacha-navi/main/data/";
const feeds=["page-status.json","product-links-history.json"];
fs.writeFileSync(path.join(out,"_redirects"),feeds.map(f=>"/data/"+f+" "+(f==="page-status.json"?raw+f:"https://harima-gacha-feed.noranamani.workers.dev/recent")+" 302").join("\n")+"\n");
// Production is indexable; immutable deployment URLs are handled by Pages.
// Stop Pages from serving index.html for arbitrary unknown URLs. No ads or tags.
if(production)fs.writeFileSync(path.join(out,"404.html"),require("./cloudflare-not-found.cjs").missingHTML);
fs.writeFileSync(path.join(out,"_headers"),(production?"/data/*":"/*")+"\n  X-Robots-Tag: noindex\n");
fs.writeFileSync(path.join(out,"robots.txt"),"User-agent: *\nAllow: /\nSitemap: "+base+"sitemap.xml\n");
console.log("Cloudflare "+(production?"production":"preview")+" build: "+urls.length+" canonical URLs.");
