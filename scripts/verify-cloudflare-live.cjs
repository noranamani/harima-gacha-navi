"use strict";
// Read-only public endpoint verification. No Cloudflare credentials.
const assert=require("node:assert/strict");
const path=require("node:path");
const {GUIDE_FILES}=require("./cloudflare-editorial-guides.cjs");
const {readConfig,metaTag,adsTxt}=require("./adsense-preparation.cjs");
const {readAnalytics,assertAnalytics}=require("./ga4.cjs");
const {readAffiliate,assertAffiliate}=require("./rakuten-affiliate.cjs");
const {compareFeed}=require("./cloudflare-feed-audit.cjs");
const base="https://harima-gacha-navi.pages.dev/";
const raw="https://raw.githubusercontent.com/noranamani/harima-gacha-navi/main/data/";
function audit(name,key,source,live,at){
 if(name==="page-status.json")return compareFeed(name,key,source,live);
 const {lastComparedAt,coverage}=source;
 const {digest}=require("./source-http.cjs");
 const sourceChecks=source.privateRef?source.publicChecks:source.events.map(e=>({detectedAt:e.detectedAt,hash:digest(e)}));
 if(source.privateRef)assert.equal(source.events.length,0);
 const expected={schemaVersion:1,lastComparedAt,retentionHours:8,coverage,
  events:sourceChecks.filter(e=>at-Date.parse(e.detectedAt)>=0&&at-Date.parse(e.detectedAt)<28800000)};
 for(const e of live.events)assert.ok(at-Date.parse(e.detectedAt)>=0&&at-Date.parse(e.detectedAt)<28800000);
 return compareFeed(name,key,expected,{...live,events:live.events.map(e=>({detectedAt:e.detectedAt,hash:digest(e)}))});
}
const get=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{"Cache-Control":"no-cache"}});
 assert.equal(r.status,200,url);return r;
};
(async()=>{
 const production=process.argv.includes("--production");
 const main=await get(base);
 const html=await main.text();
 assert.match(html,/播磨ガチャ入荷ナビ/);
 const city=await get(base+"city/kobe-nishi/");
 assert.match(await city.text(),/神戸市西区/);
 for(const [name,key] of [["page-status.json","lastCheckedAt"],["product-links-history.json","lastComparedAt"]]){
  let source=await (await get(raw+name)).json();
  const redirect=await fetch(base+"data/"+name,{redirect:"manual",signal:AbortSignal.timeout(20000)});
  assert.equal(redirect.status,302,name+" not served by static redirect");
  const target=name==="page-status.json"?raw+name:"https://harima-gacha-feed.noranamani.workers.dev/recent";
  const legacyPR=process.env.GITHUB_EVENT_NAME==="pull_request"&&process.argv.includes("--skip-ga4")&&
    name==="product-links-history.json"&&source.retentionDays===30&&redirect.headers.get("location")===raw+name;
  if(legacyPR){
   const current=await (await get(base+"data/"+name)).json();
   assert.equal(compareFeed(name,key,source,current).status,"EXACT_MATCH");
   console.log("PRE_CUTOVER: legacy redirect verified, checking candidate endpoint separately");
  }else assert.equal(redirect.headers.get("location"),target,name+" unexpected destination");
  const response=await fetch(legacyPR?target:base+"data/"+name,{headers:{Origin:base.slice(0,-1)},signal:AbortSignal.timeout(20000)});
  assert.equal(response.status,200,name+" live fetch");
  assert.ok(["*",base.slice(0,-1)].includes(response.headers.get("access-control-allow-origin")),name+" CORS is not available to site browsers");
  const live=await response.json();
  assert.equal(live.schemaVersion,1);
  assert.ok(name==="page-status.json"?live.pages&&typeof live.pages==="object":Array.isArray(live.events),name+" invalid structure");

  const at=Date.parse(response.headers.get("date"));
  if(name==="product-links-history.json")assert.match(response.headers.get("cache-control")||"",/no-store/);
  let result=audit(name,key,source,live,at);
  // If a normal commit lands during the observation, re-read the source once.
  // Never mistake a merely close timestamp for a verified generation.
  if(result.status==="GENERATION_CHANGED_RETRY"){
   source=await (await get(raw+name)).json();
   result=audit(name,key,source,live,at);
  }
  console.log(JSON.stringify({file:name,github:source[key],cloudflare:live[key],...result}));
  assert.equal(result.status,"EXACT_MATCH",name+" generation changed; retry verification");
 }
 if(production){
  assert.ok(!/noindex/i.test(main.headers.get("x-robots-tag")||""),"Production noindex still enabled");
  assert.ok(html.includes('rel="canonical" href="'+base+'"'),"Production canonical not deployed");
  assert.match(html,/privacy\.html/);
  for(const p of ["guide","about","privacy"])await get(base+p);
  for(const file of GUIDE_FILES){
   const slug=file.replace(/\.html$/,"");
   assert.ok(html.includes('href="'+file+'"'),file+" missing from home");
   const guide=await (await get(base+slug)).text();
   assert.ok(guide.includes('rel="canonical" href="'+base+slug+'"'),file+" canonical mismatch");
   assert.match(guide,/掲載情報の根拠/);
  }
  const config=readConfig(path.resolve(__dirname,".."));
  if(config.mode==="verification"){
   assert.ok(html.includes(metaTag(config)),"AdSense ownership meta not published");
   const ads=await get(base+"ads.txt");
   assert.match(ads.headers.get("content-type")||"",/^text\/plain/i);
   assert.equal((await ads.text()).trim(),adsTxt(config).trim());
  }else assert.doesNotMatch(html,/name="google-adsense-account"/);
  assert.doesNotMatch(html,/adsbygoogle|googlesyndication/);
  const ownershipFile="google9f147e00b9e052c3.html";
  const ownership=await get(base+ownershipFile);
  assert.equal(new URL(ownership.url).origin,new URL(base).origin,"Search Console verification redirected outside production");
  assert.equal((await ownership.text()).trim(),require("node:fs").readFileSync(path.join(__dirname,"..",ownershipFile),"utf8").trim(),"Search Console file not yet deployed");
  console.log("SEARCH_CONSOLE_FILE_READY",ownership.status,ownership.url);
  const map=await (await get(base+"sitemap.xml")).text();
  assert.ok(map.includes(base+"city/kobe-nishi/")&&!map.includes("github.io"),"Production sitemap not deployed");
  for(const file of GUIDE_FILES)assert.ok(map.includes(base+file.replace(/\.html$/,"")),file+" missing from sitemap");
  // A PR verifies the existing production deployment, not its unpublished tag.
  // Read HTML only: never execute Google tags or send synthetic analytics events.
  if(!process.argv.includes("--skip-ga4")){
   await require("./cloudflare-not-found.cjs").verifyMissingPage();
   console.log("MISSING_ROUTE_VERIFIED");
   const id=readAnalytics(path.resolve(__dirname,".."));
   const urls=Array.from(map.matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1]);
   assert.ok(urls.length>=1&&urls.every(u=>u.startsWith(base)));
   assert.ok(urls.includes(base+"product-updates"),"Missing product update URL");
    assert.ok(urls.includes(base+"finder")&&html.includes('href="/finder"'),"Finder not yet linked");
    assert.ok(urls.includes(base+"tools")&&html.includes('href="/tools"'),"Outing tools not yet linked");
   for(const url of urls){
    const page=url===base?html:await (await get(url)).text();
    assertAnalytics(page,id);
    assert.doesNotMatch(page,/fantasy\.co\.jp|gashapon\.jp/i);
    if(url===base+"tools"){
      const count=require("./regional-catalog.cjs").directory().length;
      assert.equal((page.match(/data-watched=/g)||[]).length,count);
      for(const f of ["tools.css","tools-core.js","tools.js"]){
        assert.ok(page.includes('"'+f+'"'));
        assert.ok((await (await get(base+f)).text())===require("node:fs").readFileSync(path.resolve(__dirname,"..",f),"utf8"),f+" deployment mismatch");
      }
      console.log("OUTING_TOOLS_VERIFIED",count);
    }
    const relative=url===base?"index.html":url.slice(base.length);
    const filename=relative.endsWith("/")?relative+"index.html":relative.endsWith(".html")?relative:relative+".html";
    assertAffiliate(page,filename,readAffiliate(path.resolve(__dirname,"..")));
    if(url===base+"finder"){
      const catalog=await (await get(base+"catalog/28.json")).json();
      const expected=require("./regional-catalog.cjs").directory().filter(s=>s.area.startsWith("28"));
      assert.deepEqual(catalog.stores,expected,"Public directory differs from reviewed stores");
      assert.ok(page.includes('rel="canonical" href="'+base+'finder"')&&page.includes('id="query"'));
      for(const f of ["finder.css","finder-core.js","finder.js"]){
        assert.ok(page.includes('"'+f+'"'));
        const body=await (await get(base+f)).text();
        assert.ok(body===require("node:fs").readFileSync(path.resolve(__dirname,"..",f),"utf8"),f+" deployment mismatch");
      }
      console.log("FINDER_DIRECTORY_VERIFIED",catalog.stores.length);
    }
    if(url===base+"product-updates"){
     const approved=require("../data/product-links-input.json");
     const count=approved.publicationApproved===true?approved.stores.length:0;
     assert.equal((page.match(/data-product-shop=/g)||[]).length,count,"Published shop count mismatch");
     assert.equal((page.match(/class="area-return" href="index\.html\?city=[^"&]+#store-heading"/g)||[]).length,count,"Missing city return links");
     if(count)assert.ok(html.includes('id="store-heading"'),"Missing filtered store target");
     console.log("PRODUCT_AREA_LINKS_VERIFIED",count);
    }
    if(/^https:\/\/harima-gacha-navi\.pages\.dev\/city\/[a-z0-9-]+\/$/.test(url)){
     assert.match(page,/id="regional-check-title"/,url+" regional guide missing");
     assert.match(page,/id="area-stores"/,url+" regional store list missing");
     assert.ok(page.includes('href="../../gacha-new-item-guide.html"'),url+" guide link missing");
    }
   }
   console.log("GA4_PUBLIC_TAG_VERIFIED",id,urls.length,"pages");
  }else console.log("GA4_PR_CHECK: unpublished tags verified by build tests");
 }
 console.log("Cloudflare public read-only verification passed");
})().catch(e=>{console.error(e.message);process.exitCode=1;});
