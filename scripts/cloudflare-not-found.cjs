"use strict";
const {strict:assert}=require("node:assert");
// Do not put this standalone error document into the content/analytics loop.
const missingHTML=`<!doctype html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">
<meta name="description" content="お探しのページが見つかりません。播磨ガチャ入荷ナビの案内から探し直してください。">
<title>ページが見つかりません｜播磨ガチャ入荷ナビ</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f6f8f9;color:#243949;font:1rem/1.75 system-ui,sans-serif;overflow-wrap:anywhere}
main{max-width:38rem;margin:clamp(1rem,10vh,6rem) auto;padding:clamp(1.2rem,5vw,2.5rem);background:white;border-top:5px solid #25476e;border-radius:12px}
p{margin:.8rem 0}strong{color:#23517c}small{display:inline-block;background:#e1effd;color:#23517c;padding:.14em .75em;border-radius:1.2em;font-weight:700;letter-spacing:.06em}
h1{line-height:1.5;font-size:clamp(1.28rem,4.8vw,1.85rem);margin:1rem 0}
nav{display:grid;gap:.65rem;margin-top:1.4rem}
a{display:block;padding:.7rem .9rem;color:#23517c;font-weight:700;border:1px solid #23517c;text-decoration:none;border-radius:.7rem}a:first-child{background:#25476e;color:white}
a:focus-visible{outline:3px solid #aa4d12;outline-offset:3px}a:hover{text-decoration:underline;text-underline-offset:.2em}
</style></head>
<body><main><p><strong>播磨ガチャ入荷ナビ</strong></p><small>404</small>
<h1>ページが見つかりません</h1>
<p>URLが違うか、ページが移動した可能性があります。地域からお店を探すか、お出かけの計画に戻れます。</p>
<nav aria-label="探し直す"><a href="/finder">店舗を探す</a><a href="/tools">お出かけノートを開く</a><a href="/">トップに戻る</a></nav>
</main></body></html>
`;
async function verifyMissingPage(fetcher=fetch){
 const response=await fetcher("https://harima-gacha-navi.pages.dev/site-check/missing-page",{
  redirect:"error",signal:AbortSignal.timeout(20000),headers:{"Cache-Control":"no-cache"}
 });
 assert.equal(response.status,404,"Missing path must serve a direct 404");
 assert.equal((response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase(),"text/html");
 assert.ok(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(missingHTML)),"Wrong missing page body");
}
module.exports={missingHTML,verifyMissingPage};
