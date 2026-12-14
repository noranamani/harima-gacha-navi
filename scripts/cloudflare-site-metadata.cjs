"use strict";
// Only the production Pages output uses its own site identity. Do not derive
// stock, product, shop or review claims from a store's public listing.
const origin="https://harima-gacha-navi.pages.dev/";
const site="播磨ガチャ入荷ナビ";
const decode=s=>s.replace(/&(lt|gt|quot|#39|amp);/g,(_,k)=>({lt:"<",gt:">",quot:'"',"#39":"'",amp:"&"})[k]);
const escape=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function addSiteMetadata(html,url){
 if(!url.startsWith(origin)||!/^([a-z0-9-]+|city\/[a-z0-9-]+\/)?$/.test(url.slice(origin.length))||
   !html.includes('<link rel="canonical" href="'+url+'">')||html.includes('property="og:site_name"'))return html;
 const title=/<title>([^<>]+)<\/title>/.exec(html)?.[1];
 const description=/<meta name="description" content="([^"]+)"/.exec(html)?.[1];
 const heading=/<h1>([^<>]+)<\/h1>/.exec(html)?.[1];
 if(!title||!description||!heading)return html;
 let schema=null;
 if(url===origin&&heading===site){
  schema={"@context":"https://schema.org","@type":"WebSite",name:site,url};
 }else if(url!==origin){
  const back=url.startsWith(origin+"city/")?"../../":"./";
  if(html.includes('<a href="'+back+'">')||back==="./"&&html.includes('<a href="index.html">')){
   schema={"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[
    {"@type":"ListItem",position:1,name:site,item:origin},
    {"@type":"ListItem",position:2,name:decode(heading),item:url}
   ]};
  }
 }
 const values={site_name:site,type:"website",locale:"ja_JP",title:decode(title),description:decode(description),url};
 const tags=Object.entries(values).map(([k,v])=>'<meta property="og:'+k+'" content="'+escape(v)+'">').join("");
 const ld=schema?'<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,"\\u003c")+'</script>':"";
 return html.replace("</head>",()=>tags+ld+"</head>");
}
module.exports={addSiteMetadata};
