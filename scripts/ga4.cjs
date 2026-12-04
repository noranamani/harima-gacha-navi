"use strict";
// A dedicated GA4 web stream for the current production site. No ad serving.
const fs=require("node:fs"),path=require("node:path");
function readAnalytics(root){
 const cfg=JSON.parse(fs.readFileSync(path.join(root,"config/analytics.json"),"utf8"));
 if(Object.keys(cfg).join(",")!=="ga4_measurement_id"||typeof cfg.ga4_measurement_id!=="string"||!/^G-[A-Z0-9]{10}$/.test(cfg.ga4_measurement_id))throw Error("Invalid GA4 measurement ID");
 return cfg.ga4_measurement_id;
}
function tag(id){
 if(typeof id!=="string"||!/^G-[A-Z0-9]{10}$/.test(id))throw Error("Invalid GA4 measurement ID");
 return '<!-- Google tag (gtag.js) -->\n<script async src="https://www.googletagmanager.com/gtag/js?id='+id+'"></script>\n<script>\nwindow.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag("js", new Date());\ngtag("config", "'+id+'", {allow_google_signals:false,allow_ad_personalization_signals:false});\n</script>\n';
}
function addAnalytics(html,id){
 if(!/<head>/i.test(html)||/googletagmanager\.com\/(?:gtag\/js|gtm\.js)|gtag\s*\(/.test(html))throw Error("Missing head or duplicate Google tag");
 return html.replace(/<head>/i,m=>m+tag(id));
}
function assertAnalytics(html,id){
 if(!html.includes(tag(id))||html.split("googletagmanager.com/gtag/js?").length!==2||html.split('gtag("config",').length!==2)throw Error("GA4 tag missing or duplicated");
}
const privacy='<h2>Google Analytics</h2><p>本サイトでは閲覧状況・流入元・ページ内の利用状況・外部リンクのクリック等を把握し、サイト改善に役立てるためGoogle Analytics 4を使用します。Google AnalyticsはCookie等を使用し、ページURL、閲覧情報、端末・ブラウザ情報等をGoogleに送信します。広告向けGoogleシグナルと広告のパーソナライズは無効に設定しています。Googleによるデータの取扱いは<a href="https://policies.google.com/technologies/partner-sites?hl=ja" rel="noopener noreferrer">Googleのサービスを使用するサイトから収集した情報の使用方法</a>をご確認ください。ブラウザのCookie設定や<a href="https://tools.google.com/dlpage/gaoptout?hl=ja" rel="noopener noreferrer">Google Analyticsオプトアウトアドオン</a>を利用して計測を制限できます。</p>';
module.exports={readAnalytics,tag,addAnalytics,assertAnalytics,privacy};
