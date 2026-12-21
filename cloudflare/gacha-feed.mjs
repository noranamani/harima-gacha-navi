// No scheduled handler or calls to shop sites. Only expose a committed generation.
const manifest="https://raw.githubusercontent.com/noranamani/harima-gacha-navi/main/data/product-links-history.json";
const headers={"cache-control":"private, no-store","x-robots-tag":"noindex","content-type":"application/json"};
const deny=status=>new Response(null,{status,headers});
const bytes=text=>new TextEncoder().encode(text);
async function sha(text){
  const digest=await crypto.subtle.digest("SHA-256",bytes(text));
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
}
function allowed(header,secret){
  if(!secret||!/^[a-f0-9]{64}$/.test(secret)||!/^Bearer [a-f0-9]{64}$/.test(header||""))return false;
  const a=bytes(header.slice(7)),b=bytes(secret);
  if(crypto.subtle.timingSafeEqual)return crypto.subtle.timingSafeEqual(a,b);
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}
export function recent(history,now){
  const {lastComparedAt,coverage}=history;
  const events=history.events.filter(e=>{
    const age=now-Date.parse(e.detectedAt);
    return age>=0&&age<28800000;
  }).map(({detectedAt,store,name,url,inventory})=>({detectedAt,store,name,url,inventory}));
  return {schemaVersion:1,lastComparedAt,retentionHours:8,coverage,events};
}
export async function serve(request,env,get=fetch){
  const {pathname,search}=new URL(request.url);
  if(search)return deny(404);
  if(pathname==="/recent"&&request.method==="GET"){
    const res=await get(manifest,{redirect:"manual",headers:{"User-Agent":"HarimaGachaNavi/1.0","Accept":"application/json"}});
    if(!res.ok)return deny(502);
    let h=await res.json();
    if([0,1,2].includes(h.privateSlot)){
      const text=await env.FEED.get("v1:"+h.privateSlot);
      if(!text||await sha(text)!==h.privateRef)return deny(503);
      const data=JSON.parse(text);
      if(data.history.lastComparedAt!==h.lastComparedAt||h.events.length)return deny(503);
      h=data.history;
    }else if(h.privateRef||h.retentionDays!==30||Date.now()>Date.parse("2026-12-23T00:00:00Z")){
      return deny(409);
    }
    return Response.json(recent(h,Date.now()),{headers:{...headers,"access-control-allow-origin":"*"}});
  }
  const m=pathname.match(/^\/weekly\/([012])$/);
  if(!m)return deny(404);
  const header=request.headers.get("authorization");
  const writer=allowed(header,env.WRITER);
  if(!writer&&!(request.method==="GET"&&allowed(header,env.READER)))return deny(403);
  const key="v1:"+m[1];
  if(request.method==="GET"){
    const text=await env.FEED.get(key);
    return text?new Response(text,{headers}):deny(404);
  }
  if(request.method!=="PUT"||!writer)return deny(405);
  const length=Number(request.headers.get("content-length"));
  if(!(length>0&&length<=3000000))return deny(413);
  const text=await request.text();
  const {history:h,snapshot:s}=JSON.parse(text);
  const at=Date.parse(h.lastComparedAt);
  if(h.schemaVersion!==1||s.schemaVersion!==1||!(Math.abs(Date.now()-at)<3600000)||
    !h.coverage||h.coverage.checkedAt!==s.coverage.checkedAt||h.retentionDays!==9||
    s.stores.length>8||s.stores.some(x=>x.items.length>20)||h.events.length>20000||
    h.events.some(x=>!(at-Date.parse(x.detectedAt)>=0&&at-Date.parse(x.detectedAt)<9*86400000)))return deny(422);
  await env.FEED.put(key,text,{expirationTtl:86400});
  return Response.json({ref:await sha(text)},{headers});
}
export default {async fetch(request,env){
  try{return await serve(request,env);}catch{return deny(503);}
}};
