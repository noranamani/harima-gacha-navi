"use strict";
// Verification only. This module never emits an ad script, impression request,
// consent stub, fake publisher ID, or an ad slot. Live serving requires another
// reviewed change after the owner confirms AdSense Ready and consent settings.
const fs=require("node:fs"),path=require("node:path");
function validateConfig(c){
 if(!c||Object.keys(c).sort().join(",")!=="mode,publisherId"||!["disabled","verification"].includes(c.mode))throw Error("Invalid AdSense preparation config");
 if(c.mode==="disabled"){if(c.publisherId!==null)throw Error("Disabled mode requires null publisherId");return c;}
 if(typeof c.publisherId!=="string"||!/^pub-\d{16}$/.test(c.publisherId)||/^pub-0{16}$/.test(c.publisherId))throw Error("Real owner-confirmed AdSense publisher ID required");
 return c;
}
function readConfig(root){return validateConfig(JSON.parse(fs.readFileSync(path.join(root,"config/adsense.json"),"utf8")));}
function metaTag(c){validateConfig(c);return c.mode==="verification"?'<meta name="google-adsense-account" content="ca-'+c.publisherId+'">':"";}
function adsTxt(c){validateConfig(c);return c.mode==="verification"?"google.com, "+c.publisherId+", DIRECT, f08c47fec0942fa0\n":"";}
function applyVerification({out,production,config}){
 validateConfig(config);
 if(!production||config.mode==="disabled")return;
 const home=path.join(out,"index.html"),html=fs.readFileSync(home,"utf8");
 if(!html.includes("</head>")||html.includes('name="google-adsense-account"'))throw Error("AdSense verification head conflict");
 fs.writeFileSync(home,html.replace("</head>",metaTag(config)+"</head>"));
 fs.writeFileSync(path.join(out,"ads.txt"),adsTxt(config));
}
module.exports={validateConfig,readConfig,metaTag,adsTxt,applyVerification};
