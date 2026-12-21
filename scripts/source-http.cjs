"use strict";
// Only for URLs selected by the pinned register. Never follow a redirect.
const {createHash}=require("node:crypto");
const {onHold}=require("./source-policy.cjs");
const GAP=1500, HOUR=3600000, MAX=600000;
const digest=items=>createHash("sha256").update(JSON.stringify(items)).digest("hex");
const iso=ms=>new Date(ms).toISOString();
function blocked(pages,url,now){
  const host=new URL(url).hostname;
  return Object.entries(pages).some(([key,v])=>new URL(key).hostname===host&&
    (v.accessHold===true || Date.parse(v.retryAfter)>now));
}
function penalty(status,header,now,failures){
  if([401,403,451].includes(status))return {accessHold:true};
  if(status!==429 && status<500)return {};
  const retry=header?.trim()||"";
  const until=/^\d+$/.test(retry)?now+Number(retry)*1000:Date.parse(retry);
  const floor=(status===429?HOUR:15*60000)*2**Math.min(5,failures||0);
  if(retry&&(!Number.isFinite(until)||until>8640000000000000))return {accessHold:true};
  return {retryAfter:iso(Math.max(now+floor,until||0))};
}
function validators(old,sample){
  const headers={},m=old.metadata;
  if(old.status!=="OBSERVED" || !m || !old.lastSuccessAt)return headers;
  if(sample!==null&&(!sample?.length||old.sampleHash!==digest(sample)))return headers;
  if(/^(?:W\/)?"[\x21\x23-\x7e]{0,180}"$/.test(m.etag))headers["If-None-Match"]=m.etag;
  if(m.lastModified&&Number.isFinite(Date.parse(m.lastModified))&&
      new Date(m.lastModified).toUTCString()===m.lastModified)headers["If-Modified-Since"]=m.lastModified;
  return headers;
}
async function limited(response){
  if(!response.body){const s=await response.text();if(s.length>MAX)throw Error("LIMIT");return s;}
  const chunks=[];let size=0;
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>MAX*2)throw Error("LIMIT");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function transport({request=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),clock=Date.now}={}){
  const last=new Map();
  return async function get(url,old={},sample=null){
    const u=new URL(url);
    if(u.protocol!=="https:"||onHold(url)||u.username||u.password||u.port||u.hash)throw Error("SOURCE_BLOCKED");
    if(last.has(u.host))await sleep(Math.max(0,GAP-(clock()-last.get(u.host))));
    const cond=validators(old,sample);
    let response;
    try{
      response=await request(url,{method:"GET",redirect:"error",signal:AbortSignal.timeout(12000),
        headers:{"User-Agent":"HarimaGachaNavi-MetadataCheck/1.0 (+https://harima-gacha-navi.pages.dev/about)",
          Accept:"text/html",...cond}});
      if(response.redirected||response.url&&response.url!==u.href)return {errorCode:"REDIRECT"};
      if(response.status===304){
        const tag=response.headers.get("etag");
        if(!Object.keys(cond).length||tag&&cond["If-None-Match"]&&tag!==cond["If-None-Match"])
          return {errorCode:"UNBOUND_304"};
        return {unchanged:true};
      }
      if(!response.ok||response.status&&response.status!==200){
        const status=response.status||400;
        return {errorCode:"HTTP_"+status,...penalty(status,response.headers?.get("retry-after"),clock(),old.consecutiveUnavailable)};
      }
      return {response,body:await limited(response)};
    }catch(e){
      return {errorCode:e.message==="LIMIT"?"BODY_LIMIT":/Timeout|Abort/.test(e.name)?"TIMEOUT":"NETWORK_ERROR"};
    }finally{
      last.set(u.host,clock());
      if(response?.body&&!response.bodyUsed)await response.body.cancel().catch(()=>{});
    }
  };
}
module.exports={transport,digest,blocked,penalty,validators,GAP};
