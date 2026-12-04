"use strict";
// Build an independent legacy Pages artifact, never overwrite the Cloudflare source.
const fs=require("node:fs"),path=require("node:path");
const {execFileSync}=require("node:child_process");
const BASE="https://harima-gacha-navi.pages.dev/";
const ROOT=path.resolve(__dirname,"..");
function target(name){
 if(name==="index.html")return BASE;
 if(/^city\/[a-z0-9-]+\/index\.html$/.test(name))return BASE+name.slice(0,-10);
 if(["product-updates.html","guide.html","about.html","privacy.html"].includes(name))return BASE+name.slice(0,-5);
 throw Error("Unknown legacy page: "+name);
}
function redirect(name){
 const url=target(name);
 // Static meta refresh for crawlers and browsers without JS. Fixed destination,
 // with query/hash preservation for existing filter links in JS browsers.
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>播磨ガチャ入荷ナビは移転しました</title><link rel="canonical" href="'+url+'"><script>location.replace('+JSON.stringify(url)+'+location.search+location.hash);</script><meta http-equiv="refresh" content="0; url='+url+'"></head><body><h1>サイトは移転しました</h1><p><a href="'+url+'">新しいページはこちら</a></p></body></html>\n';
}
function pages(root){
 const cities=fs.readdirSync(path.join(root,"city"),{withFileTypes:true}).filter(d=>d.isDirectory()&&fs.existsSync(path.join(root,"city",d.name,"index.html"))).map(d=>"city/"+d.name+"/index.html");
 return ["index.html","product-updates.html","guide.html","about.html","privacy.html",...cities].sort();
}
function build(root,out,cloud){
 if(fs.existsSync(out))throw Error("Output must not exist");
 const names=pages(root);
 for(const name of names){
  const html=fs.readFileSync(path.join(cloud,name),"utf8");
  if(!html.includes('rel="canonical" href="'+target(name)+'"'))throw Error("New canonical missing: "+name);
 }
 fs.mkdirSync(out,{recursive:true});
 for(const name of names){
  const dest=path.join(out,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,redirect(name));
 }
 // Retain existing public machine-readable feeds and ownership file until
 // consumers/verification are migrated. No ad, analytics or full HTML.
 fs.mkdirSync(path.join(out,"data"));
 for(const name of ["page-status.json","product-links-history.json"]){
  const src=path.join(root,"data",name);JSON.parse(fs.readFileSync(src,"utf8"));fs.copyFileSync(src,path.join(out,"data",name));
 }
 for(const name of fs.readdirSync(root).filter(n=>/^google[a-f0-9]+\.html$/.test(n)))fs.copyFileSync(path.join(root,name),path.join(out,name));
 fs.writeFileSync(path.join(out,".nojekyll"),"");
 fs.writeFileSync(path.join(out,"robots.txt"),"User-agent: *\nAllow: /\nSitemap: "+BASE+"sitemap.xml\n");
 return names;
}
if(require.main===module){
 if(process.argv.length!==3)throw Error("Usage: node scripts/build-legacy-redirects.cjs /absolute/output");
 const out=path.resolve(process.argv[2]);
 if(out===ROOT||out.startsWith(ROOT+path.sep)||ROOT.startsWith(out+path.sep))throw Error("Output must be outside repository");
 execFileSync(process.execPath,[path.join(ROOT,"scripts/build-cloudflare-pages.cjs")],{cwd:ROOT,stdio:"inherit"});
 console.log("Prepared "+build(ROOT,out,path.join(ROOT,"dist-cloudflare")).length+" legacy redirects; NOT deployed");
}
module.exports={target,redirect,build,pages};
