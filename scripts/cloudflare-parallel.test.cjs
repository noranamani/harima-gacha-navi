"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{execFileSync}=require("node:child_process");
const root=require("./cloudflare-test-root.cjs").testRoot(test);
const {readAnalytics,tag,addAnalytics,assertAnalytics}=require("./ga4.cjs");
const {addSiteMetadata}=require("./cloudflare-site-metadata.cjs");
const {readAffiliate,applyAffiliate,assertAffiliate}=require("./rakuten-affiliate.cjs");
test("structured navigation requires the real site and cannot inject or duplicate markup",()=>{
 const url="https://harima-gacha-navi.pages.dev/city/test/";
 const html='<head><title>A &amp; B</title><link rel="canonical" href="'+url+'"><meta name="description" content="&quot;site&quot;"></head>'+
  '<h1>&lt;/script&gt;&lt;script&gt;</h1><a href="../../">← トップへ戻る</a>';
 const out=addSiteMetadata(html,url);
 assert.equal(addSiteMetadata(out,url),out);
 assert.equal((out.match(/<\/script>/g)||[]).length,1);
 assert.equal((out.match(/<script/g)||[]).length,1);
 assert.ok(out.includes('property="og:title" content="A &amp; B"'));
 assert.ok(out.includes('property="og:description" content="&quot;site&quot;"'));
 assert.equal(addSiteMetadata(html,url+"?v=2"),html);
 assert.equal(addSiteMetadata(html,"https://other.invalid/"),html);
 assert.doesNotMatch(addSiteMetadata(html.replace("../../","./"),url),/BreadcrumbList/);
});
const gaId=readAnalytics(root);
function htmlFiles(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?htmlFiles(path.join(dir,d.name)):d.name.endsWith(".html")?[path.join(dir,d.name)]:[]);}
test("Cloudflare output includes city and product pages but not internal files or stale JSON",()=>{
 execFileSync(process.execPath,["scripts/build-cloudflare-pages.cjs","--preview"],{cwd:root});
 assert.match(fs.readFileSync(path.join(root,"dist-cloudflare/_headers"),"utf8"),/^\/\*\n/);
 assert.equal(fs.existsSync(path.join(root,"dist-cloudflare","google9f147e00b9e052c3.html")),false);
 assert.equal(fs.existsSync(path.join(root,"dist-cloudflare","finder.html")),false);
 assert.equal(fs.existsSync(path.join(root,"dist-cloudflare","404.html")),false);
 for(const f of htmlFiles(path.join(root,"dist-cloudflare")))assert.doesNotMatch(fs.readFileSync(f,"utf8"),/schema\.org\/?|property="og:site_name"/);
 for(const f of htmlFiles(path.join(root,"dist-cloudflare")))assert.doesNotMatch(fs.readFileSync(f,"utf8"),/googletagmanager\.com\/gtag\/js|G-2LVGFMJ17Z/);
 for(const f of htmlFiles(path.join(root,"dist-cloudflare")))assertAffiliate(fs.readFileSync(f,"utf8"),path.relative(path.join(root,"dist-cloudflare"),f).split(path.sep).join("/"),false);
 execFileSync(process.execPath,["scripts/build-cloudflare-pages.cjs"],{cwd:root});
 const out=path.join(root,"dist-cloudflare");
 for(const f of ["index.html","city/kobe-nishi/index.html","product-updates.html","stores.js","app.js","sitemap.xml","guide.html","about.html","privacy.html"])assert.ok(fs.existsSync(path.join(out,f)),f);
 assert.equal(fs.existsSync(path.join(out,"data")),false);
 assert.equal(fs.existsSync(path.join(out,".github")),false);
 assert.equal(fs.existsSync(path.join(out,"cloudflare")),false);
 assert.equal(fs.readFileSync(path.join(out,"_headers"),"utf8"),"/data/*\n  X-Robots-Tag: noindex\n".replace(/\n/g,"\n"));
 assert.match(fs.readFileSync(path.join(out,"index.html"),"utf8"),/rel="canonical" href="https:\/\/harima-gacha-navi\.pages\.dev\/"/);
 assert.match(fs.readFileSync(path.join(out,"city/kobe-nishi/index.html"),"utf8"),/harima-gacha-navi\.pages\.dev\/city\/kobe-nishi\//);
 assert.match(fs.readFileSync(path.join(out,"index.html"),"utf8"),/href="privacy.html"/);
 assert.ok(!fs.readFileSync(path.join(out,"index.html"),"utf8").includes("legacy-migration-start"));
 const storeHome=fs.readFileSync(path.join(out,"index.html"),"utf8");
 assert.ok(storeHome.includes('href="/finder"'));
 const homeSource=fs.readFileSync(path.join(out,"home.js"),"utf8");
 const parts=JSON.parse(homeSource.match(/window\.HARIMA_HOME_PARTS=(.+);\n/)[1]);
 for(const part of parts){
   assert.deepEqual(part,JSON.parse(fs.readFileSync(path.join(out,"catalog",part.pref.id+".json"),"utf8")));
   assert.ok(storeHome.includes('href="/finder?pref='+part.pref.id+'"'));
 }
 assert.equal(parts.flatMap(p=>p.stores).length,require("./regional-catalog.cjs").directory().length);
 assert.doesNotMatch(homeSource,/fantasy\.co\.jp|gashapon\.jp|item_details\.html|product_code=/);
 assert.ok(storeHome.indexOf('id="recent-products-list"')<storeHome.indexOf('id="home-saved"'));
 assert.ok(storeHome.indexOf('id="home-saved"')<storeHome.indexOf('id="area-directory"'));
 assert.match(storeHome,/<option value="fresh">新着商品がある店舗を優先/);
 for(const id of ["recent-products-list","home-saved","home-fresh","show-more","home-form"])
   assert.equal(storeHome.split('id="'+id+'"').length,2,id);
 const finder=fs.readFileSync(path.join(out,"finder.html"),"utf8");
 assert.ok(finder.includes('rel="canonical" href="https://harima-gacha-navi.pages.dev/finder"'));
 const catalog=JSON.parse(fs.readFileSync(path.join(out,"catalog/28.json"),"utf8"));
 assert.equal(catalog.stores.filter(s=>s.legacy).length,32);
 assert.equal(catalog.stores.filter(s=>s.inventory).length,8);
 assert.ok(finder.includes("掲載"+require("./regional-catalog.cjs").directory().length+"店舗"));
 for(const name of ["index.html","product-updates.html","city/kobe-nishi/index.html","finder.html"]){
   const html=fs.readFileSync(path.join(out,name),"utf8");
   assert.doesNotMatch(html,/listing-summary|listing-counts|商品名を確認中|新規掲載候補/);
   assert.match(html,/regional-sources\.js/);
 }
 assert.ok(!fs.existsSync(path.join(out,"config")));
 for(const id of ["favorite-start","store-favorites","store-all","store-note","store-heading"]){
  assert.equal(storeHome.split('id="'+id+'"').length,2,id);
 }
 assert.match(storeHome,/<section class="notice" hidden><h2>公式Xをまとめて確認/);
 assert.ok(storeHome.indexOf('id="favorite-start"')<storeHome.indexOf('id="city"'));
 assert.ok(storeHome.indexOf('id="store-favorites"')<storeHome.indexOf('id="stores"'));
 assert.ok(!fs.readFileSync(path.join(root,"index.html"),"utf8").includes('id="favorite-start"'));
 const sitemap=fs.readFileSync(path.join(out,"sitemap.xml"),"utf8");
 assert.equal(gaId,"G-2LVGFMJ17Z");
 const missing=path.join(out,"404.html");
 assert.equal(fs.readFileSync(missing,"utf8"),require("./cloudflare-not-found.cjs").missingHTML);
 assert.ok(!sitemap.includes("/404"));
 const pages=htmlFiles(out).filter(f=>!f.endsWith("google9f147e00b9e052c3.html")&&f!==missing);
 assert.equal(pages.length,(sitemap.match(/<loc>/g)||[]).length);
 for(const f of pages){
  const html=fs.readFileSync(f,"utf8");
  assertAnalytics(html,gaId);
  assertAffiliate(html,path.relative(out,f).split(path.sep).join("/"),readAffiliate(root));
 }
 assert.doesNotMatch(fs.readFileSync(path.join(root,"index.html"),"utf8"),/hb\.afl\.rakuten\.co\.jp/);
 assert.doesNotMatch(fs.readFileSync(path.join(root,"index.html"),"utf8"),/googletagmanager\.com\/gtag\/js/);
 assert.match(fs.readFileSync(path.join(out,"privacy.html"),"utf8"),/Google Analytics 4/);
 assert.match(fs.readFileSync(path.join(out,"privacy.html"),"utf8"),/オプトアウトアドオン/);
 assert.ok(sitemap.includes("https://harima-gacha-navi.pages.dev/guide"));
 assert.ok(!sitemap.includes("github.io"));
 assert.deepEqual(fs.readFileSync(path.join(out,"google9f147e00b9e052c3.html")),fs.readFileSync(path.join(root,"google9f147e00b9e052c3.html")));
 assert.ok(!sitemap.includes("google9f147e00b9e052c3.html"));
 for(const file of pages){
  const html=fs.readFileSync(file,"utf8");
  const canonical=/<link rel="canonical" href="([^"]+)">/.exec(html)[1];
  assert.equal((html.match(/href="#main-content"/g)||[]).length,1);
  assert.equal((html.match(/id="main-content"/g)||[]).length,1);
  assert.ok(html.indexOf('href="#main-content"')<html.indexOf("<header>"));
  assert.ok(html.includes('<main class="wrap" id="main-content" tabindex="-1">'));
  const scripts=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)];
  assert.equal(scripts.length,1);
  const data=JSON.parse(scripts[0][1]);
  assert.equal(data["@context"],"https://schema.org");
  assert.match(html,/property="og:site_name" content="播磨ガチャ入荷ナビ"/);
  assert.ok(html.includes('property="og:url" content="'+canonical+'"'));
  assert.ok(html.includes('property="og:description" content="'+/<meta name="description" content="([^"]+)"/.exec(html)[1]+'"'));
  assert.ok(html.includes('property="og:title" content="'+/<title>([^<>]+)<\/title>/.exec(html)[1]+'"'));
  assert.doesNotMatch(scripts[0][1],/"(?:Product|InStock|Offer|rating|Review|LocalBusiness)"/i);
  const origin="https://harima-gacha-navi.pages.dev/";
  if(canonical===origin){
   assert.deepEqual(data,{"@context":"https://schema.org","@type":"WebSite",url:origin,name:"播磨ガチャ入荷ナビ"});
  }else{
   assert.equal(data["@type"],"BreadcrumbList");
   assert.deepEqual(data.itemListElement.map(i=>[i["@type"],i.position,i.item]),[["ListItem",1,origin],["ListItem",2,canonical]]);
   assert.ok(html.includes("<h1>"+data.itemListElement[1].name+"</h1>"));
  }
 }
 const home=fs.readFileSync(path.join(out,"index.html"),"utf8");
 const listing=fs.readFileSync(path.join(out,"product-updates.html"),"utf8");
 const approved=JSON.parse(fs.readFileSync(path.join(root,"data/product-links-input.json"),"utf8"));
 assert.equal((listing.match(/data-product-shop=/g)||[]).length,approved.stores.length);
 assert.equal((listing.match(/data-regional-shop=/g)||[]).length,require("./regional-catalog.cjs").directory().filter(s=>s.countCheck).length);
 assert.doesNotMatch(listing,/件数のみ/);
 assert.ok(listing.indexOf('src="store-card-gachas.js"')<listing.indexOf('src="product-updates.js"'));
 assert.ok(listing.includes('id="product-coverage"')&&listing.includes('id="official-lists"'));
 for(const id of ["product-coverage","product-result-count","product-checked-at","product-diff"]){
   assert.ok(listing.indexOf('id="product-store-filter"')<listing.indexOf('id="'+id+'"'));
 }
 assert.match(listing,/<select id="product-store-filter" disabled>/);
 assert.match(storeHome,/<div class="store-shortcut"><button[^>]*id="favorite-start"/);
 for(const url of ["https://harima-yorimichi.pages.dev/","https://noranamani-gadget-deals.pages.dev/"]){
  assert.equal(home.split('href="'+url+'"').length-1,1);
  assert.ok(!sitemap.includes(url));
  assert.ok(!fs.readFileSync(path.join(out,"city/kobe-nishi/index.html"),"utf8").includes(url));
  assert.ok(!fs.readFileSync(path.join(root,"index.html"),"utf8").includes(url));
 }
 assert.ok(home.includes('aria-labelledby="related-sites-title"'));
 assert.ok(home.includes("同じ運営者"));
 const quick=home.indexOf('aria-label="ガチャ情報のショートカット"');
 assert.ok(quick>0&&quick<home.indexOf('id="city"'));
 assert.ok(home.includes('href="product-updates.html">新着一覧へ'));
 assert.ok(home.includes('href="#area-directory"')&&home.includes('id="area-directory"'));
 assert.ok(home.includes('href="gacha-new-item-guide.html">新着情報の見方'));
 assert.ok(!fs.readFileSync(path.join(root,"index.html"),"utf8").includes('class="notice quick-nav"'));
 assert.match(fs.readFileSync(path.join(out,"robots.txt"),"utf8"),/harima-gacha-navi\.pages\.dev\/sitemap\.xml/);
 assert.equal(fs.existsSync(path.join(out,"_routes.json")),false);
 assert.equal(fs.existsSync(path.join(root,"functions/data/[file].js")),false);
 const redirects=fs.readFileSync(path.join(out,"_redirects"),"utf8").trim().split("\n");
 assert.deepEqual(redirects,["/data/page-status.json https://raw.githubusercontent.com/noranamani/harima-gacha-navi/main/data/page-status.json 302",
 "/data/product-links-history.json https://harima-gacha-feed.noranamani.workers.dev/recent 302"]);

});

const {GUIDE_FILES}=require("./cloudflare-editorial-guides.cjs");
const {validateConfig,metaTag,adsTxt,applyVerification,readConfig}=require("./adsense-preparation.cjs");
test("Disabled build has editorial pages, live links and no ad traffic or fabricated ads.txt",()=>{
 const out=path.join(root,"dist-cloudflare");
 const home=fs.readFileSync(path.join(out,"index.html"),"utf8");
 const map=fs.readFileSync(path.join(out,"sitemap.xml"),"utf8");
 for(const file of GUIDE_FILES){
  const html=fs.readFileSync(path.join(out,file),"utf8");
  assert.ok(home.includes('href="'+file+'"'));
  assert.ok(map.includes("https://harima-gacha-navi.pages.dev/"+file.replace(/\.html$/,"")));
  assert.match(html,/<h1>[^<]+<\/h1>/);assert.match(html,/掲載情報の根拠/);
  assert.ok(html.includes("privacy.html"));assert.doesNotMatch(html,/adsbygoogle|googlesyndication/);
 }
 assert.match(fs.readFileSync(path.join(out,GUIDE_FILES[0]),"utf8"),/神戸市西区/);
 assert.match(fs.readFileSync(path.join(out,GUIDE_FILES[1]),"utf8"),/CAPSULE POP 加古川店/);
 assert.match(fs.readFileSync(path.join(out,GUIDE_FILES[2]),"utf8"),/8時間/);
 assert.doesNotMatch(home,/adsbygoogle|googlesyndication/);
 const config=readConfig(root);
 if(config.mode==="disabled"){
  assert.equal(fs.existsSync(path.join(out,"ads.txt")),false);assert.doesNotMatch(home,/google-adsense-account/);
 }else{
  assert.ok(home.includes(metaTag(config)));assert.equal(fs.readFileSync(path.join(out,"ads.txt"),"utf8"),adsTxt(config));
 }
 assert.doesNotMatch(fs.readFileSync(path.join(root,"index.html"),"utf8"),/google-adsense-account|gacha-area-guide\.html/);
 assert.equal(fs.existsSync(path.join(root,"ads.txt")),false);
});
test("AdSense verification is production-only, account-bound and no ad script is emitted",()=>{
 const temp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"gacha-ad-verify-"));
 const home=path.join(temp,"index.html"),plain="<html><head></head><body>fixture</body></html>";
 const config={mode:"verification",publisherId:"pub-1234567890123456"}; // offline fixture only
 try{
  fs.writeFileSync(home,plain);
  applyVerification({out:temp,production:false,config});
  assert.equal(fs.readFileSync(home,"utf8"),plain);assert.equal(fs.existsSync(path.join(temp,"ads.txt")),false);
  applyVerification({out:temp,production:true,config});
  const html=fs.readFileSync(home,"utf8");
  assert.ok(html.includes(metaTag(config)));assert.doesNotMatch(html,/<script|googlesyndication/);
  assert.equal(fs.readFileSync(path.join(temp,"ads.txt"),"utf8"),adsTxt(config));
  for(const bad of [{mode:"live",publisherId:config.publisherId},{mode:"verification",publisherId:null},{mode:"verification",publisherId:"pub-0000000000000000"},{mode:"verification",publisherId:"pub-1234567890123456\nBAD"},{mode:"disabled",publisherId:config.publisherId},{...config,enableAds:true}])assert.throws(()=>validateConfig(bad));
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});

test("GA4 config is evaluated once and does not enable advertising features",()=>{
 const vm=require("node:vm"),ctx={window:{}};ctx.window=ctx;vm.createContext(ctx);
 const inline=tag(gaId).match(/<script>\n([\s\S]*?)<\/script>/)[1];vm.runInContext(inline,ctx);
 const calls=Array.from(ctx.dataLayer,x=>Array.from(x));
 assert.equal(calls.length,2);assert.equal(calls[1][0],"config");assert.equal(calls[1][1],gaId);
 assert.equal(calls[1][2].allow_google_signals,false);assert.equal(calls[1][2].allow_ad_personalization_signals,false);
 assert.throws(()=>tag("G-<script>"));assert.throws(()=>addAnalytics("<head>"+tag(gaId)+"</head>",gaId));
});

test("Missing routes require the error status, exact static bytes and known absolute paths",async()=>{
 const {missingHTML,verifyMissingPage}=require("./cloudflare-not-found.cjs");
 assert.ok(missingHTML.includes('name="robots" content="noindex,follow"'));
 assert.doesNotMatch(missingHTML,/<script|<img|<iframe|<form|canonical|http-equiv|google|rakuten/);
 assert.deepEqual(Array.from(missingHTML.matchAll(/href="([^"]+)"/g),m=>m[1]),["/finder","/tools","/"]);
 const get=(status,body=missingHTML,mime="text/html; charset=utf-8")=>async(url,opts)=>{
  assert.equal(opts.redirect,"error");
  assert.equal(url,"https://harima-gacha-navi.pages.dev/site-check/missing-page");
  return new Response(body,{status,headers:{"content-type":mime}});
 };
 await verifyMissingPage(get(404));
 for(const reply of [get(200),get(308),get(500),get(404,"different"),get(404,missingHTML,"text/plain")])
  await assert.rejects(verifyMissingPage(reply));
});

// All current (and future) cities are generated from the same source catalogue.
test("Production regional pages expose catalogue-based counts and editorial navigation",()=>{
 const {readCityCatalog,regionalPage}=require("./cloudflare-city-seo.cjs");
 const groups=readCityCatalog(root),out=path.join(root,"dist-cloudflare","city");
 const files=htmlFiles(out);
 const counts=new Set(require("./source-counts.cjs").sources([...groups.values()].flat()).map(s=>s.name));
 assert.equal(files.length,groups.size);
 for(const f of files){
  const html=fs.readFileSync(f,"utf8");
  const matches=[...groups.keys()].filter(c=>html.includes("<h1>"+c+"のガチャガチャ店舗</h1>"));
  assert.equal(matches.length,1);
  const city=matches[0],rows=groups.get(city);
  assert.ok(html.includes("<title>"+city+"のガチャガチャ店舗一覧・新着情報の探し方"));
  assert.ok(html.includes('id="regional-check-title"'));
  assert.ok(html.includes('id="area-stores"'));
  assert.ok(html.includes("掲載店舗は"+rows.length+"件"));
  assert.ok(html.includes("公式商品一覧へのリンクがある店舗は"+rows.filter(s=>s.inventory||counts.has(s.name)).length+"件"));
  assert.ok(html.includes("公式Xへのリンクがある店舗は"+rows.filter(s=>s.x).length+"件"));
  assert.equal((html.match(/data-store-name=/g)||[]).length,rows.length);
  for(const u of ["../../product-updates.html","../../gacha-new-item-guide.html","../../gacha-area-guide.html"]){
   assert.ok(html.includes('href="'+u+'"'));
  }
  assert.match(html,/実際の入荷時刻や在庫ではありません/);
  const legacy=fs.readFileSync(path.join(root,"city",path.basename(path.dirname(f)),"index.html"),"utf8");
  assert.ok(!legacy.includes('id="regional-check-title"'));
  assert.ok(legacy.includes("legacy-migration-start"));
  assert.throws(()=>regionalPage(html,groups));
 }
 const blank=new Map([["テスト市",[{city:"テスト市",name:"<test>",facility:'<unsafe&"x">'}]]]);
 const sample='<head><title>original</title><meta name="description" content="original"></head><body><h1>テスト市のガチャガチャ店舗</h1><section class="grid"></section></body>';
 const result=regionalPage(sample,blank);
 assert.ok(result.includes("&lt;unsafe&amp;&quot;x&quot;&gt;"));
 assert.ok(!result.includes("<unsafe"));
 assert.ok(result.includes("公式商品一覧へのリンクがある店舗は0件"));
 assert.throws(()=>regionalPage(sample,new Map()));
});


test("Rakuten affiliate rollback, exact owner links, placement and malformed anchors",()=>{
 const plain='<html><main>店舗一覧</main></html>';
 const policy='<main><h2>広告について</h2></main>';
 for(const file of ["index.html","guide.html","city/akashi/index.html","product-updates.html","about.html","privacy.html"]){
  const source=file==="privacy.html"?policy:plain;
  const enabled=applyAffiliate(source,file,true);
  assertAffiliate(enabled,file,true);
  assert.equal(applyAffiliate(source,file,false),source);
  if(file==="index.html"||file==="guide.html"){
   assert.ok(enabled.indexOf('店舗一覧')<enabled.indexOf('rakuten-affiliate-title'));
   assert.throws(()=>applyAffiliate(enabled,file,true));
   assert.throws(()=>applyAffiliate('<main>missing close',file,true));
  }
 }
 assert.throws(()=>applyAffiliate('<main>missing policy heading</main>',"privacy.html",true));
 assert.throws(()=>assertAffiliate(applyAffiliate(plain,"index.html",true).replace('rel="nofollow sponsored noopener"','rel="nofollow"'),"index.html",true));
});
