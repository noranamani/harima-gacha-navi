"use strict";
// The builder regenerates city pages and replaces dist-cloudflare. A test
// worker must never mutate another worker's output or the source checkout.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");

function testRoot(test){
 const src=path.resolve(__dirname,"..");
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"harima-build-"));
 test.after(()=>{
  if(path.dirname(root)!==path.resolve(os.tmpdir())||!path.basename(root).startsWith("harima-build-"))
   throw Error("INVALID_TEST_ROOT");
  fs.rmSync(root,{recursive:true,force:true});
 });
 for(const e of fs.readdirSync(src,{withFileTypes:true})){
  if(e.isSymbolicLink())continue;
  if(e.isDirectory()&&!["scripts","config","city","functions"].includes(e.name))continue;
  if(!e.isDirectory()&&!/\.(?:js|html|css|txt|xml|toml)$/.test(e.name))continue;
  fs.cpSync(path.join(src,e.name),path.join(root,e.name),{recursive:true,filter:p=>!fs.lstatSync(p).isSymbolicLink()});
 }
 fs.mkdirSync(path.join(root,"data"));
 const input="data/product-links-input.json";
 fs.copyFileSync(path.join(src,input),path.join(root,input));
 return root;
}
module.exports={testRoot};
