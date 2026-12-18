"use strict";
// Pure scheduling model. The existing 15-minute workflow does not invoke this.
// A request slot is shared by all subscribers to the SAME approved source.
const minute=60000;
function eligible(s,now){
  try{
    const u=new URL(s.url);
    return s.enabled===true&&s.allowFetch===true&&s.allowPublish===true&&
      s.commercial===true&&s.storage===true&&s.robotsChecked===true&&
      typeof s.evidence==="string"&&s.evidence.trim().length>0&&
      Date.parse(s.reviewedAt)<=now&&now<Date.parse(s.reviewBy)&&
      u.protocol==="https:"&&u.origin===s.origin&&!u.username&&!u.password&&!u.hash&&
      !/(^|\.)(?:x|twitter|gashapon)\.(?:com|jp)$/.test(u.hostname)&&
      ["store","chain"].includes(s.scope)&&Number.isSafeInteger(s.interval)&&s.interval>=60&&
      Number.isSafeInteger(s.gap)&&s.gap>=1000&&/^[a-z][a-z0-9-]{0,80}$/.test(s.id);
  }catch{return false;}
}
function plan(sources,cache,now,{requests,perOrigin,windowMs}){
  if(!Number.isFinite(now)||![requests,perOrigin,windowMs].every(v=>Number.isSafeInteger(v)&&v>=0))
    throw Error("BUDGET_INVALID");
  const unique=new Map(),urls=new Map(),off=new Set(),blocked=new Set();
  for(const s of sources){
    if(!eligible(s,now)){off.add(s.id);continue;}
    const prior=unique.get(s.id),same=urls.get(s.url);
    if(prior&&JSON.stringify(prior)!==JSON.stringify(s))blocked.add(s.id);
    if(same&&same!==s.id){blocked.add(same);blocked.add(s.id);}
    unique.set(s.id,s);
    urls.set(s.url,s.id);
  }
  const due=[];
  for(const s of unique.values()){
    if(blocked.has(s.id)||off.has(s.id))continue;
    const last=cache.get(s.id);
    const next=last?.url===s.url?last.next:0;
    if(next<=now)due.push({s,next});
  }
  // Oldest deadline first. Per-origin pacing is independent of other domains.
  due.sort((a,b)=>a.next-b.next||a.s.id.localeCompare(b.s.id));
  const count=new Map(),ready=new Map(),slots=[];
  for(const {s} of due){
    if(slots.length>=requests)break;
    const n=count.get(s.origin)||0,at=ready.get(s.origin)||now;
    if(n>=perOrigin||at+12000>now+windowMs||at>=Date.parse(s.reviewBy))continue;
    const old=cache.get(s.id),headers={};
    if(old?.url===s.url&&old.value!==undefined){
      if(old.etag)headers["If-None-Match"]=old.etag;
      if(old.modified)headers["If-Modified-Since"]=old.modified;
    }
    slots.push({source:s,at,headers});
    ready.set(s.origin,at+s.gap);
    count.set(s.origin,n+1);
  }
  return {slots,blocked:[...blocked],disabled:[...off],deferred:due.length-slots.length};
}
function settle(slot,prior,reply,parse){
  const {source:s,at}=slot;
  const old=prior?.url===s.url?prior:{url:s.url};
  const interval=s.interval*minute;
  try{
    if(reply.url!==s.url||reply.redirected||!eligible(s,at))throw Error();
    if(reply.status===304&&Object.keys(slot.headers).length&&old.value!==undefined)
      return {...old,success:at,next:at+interval,failures:0,changed:false};
    if(reply.status!==200)throw Error();
    const value=parse(reply.body);
    if(!Array.isArray(value)||!value.length)throw Error();
    return {url:s.url,success:at,next:at+interval,value,etag:reply.etag,modified:reply.modified,
      failures:0,changed:JSON.stringify(old.value)!==JSON.stringify(value)};
  }catch{
    const failures=Math.min(10,(old.failures||0)+1);
    const delay=Math.max(interval,Math.min(24*60*minute,interval*2**failures));
    return {...old,next:at+delay,failures,changed:false};
  }
}
module.exports={plan,settle};
