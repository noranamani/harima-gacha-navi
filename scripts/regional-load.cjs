"use strict";
// Offline only. This is a CPU / serialized-size measurement and a scheduling
// model, not an HTTP benchmark. No account, API, database or production data.
const assert=require("node:assert/strict");
const {geography}=require("./regional-catalog.cjs");
const {plan,settle}=require("./source-budget.cjs");
const {output}=require("./regional-output.cjs");
const {index,select}=require("../finder-core.js");
const median=items=>items.slice().sort((a,b)=>a-b)[Math.floor(items.length/2)];
const ms=x=>Math.round(x*100)/100;
function simulateDay(feeds,start,budget){
  // Static synthetic feeds, cold cache. First success is 200, subsequent
  // conditional requests are 304. Both consume a request slot.
  const cache=new Map(),unique=[...new Map(feeds.map(s=>[s.id,s])).values()];
  let calls=0,reused=0,lastFirst=0,worstGap=0;
  for(let i=0;i<96;i++){
    const time=start+i*15*60000;
    const {slots,blocked,disabled,invalid}=plan(unique,cache,time,budget);
    assert.equal(blocked.length+disabled.length+invalid,0);
    assert.ok(slots.length<=budget.requests);
    const last=new Map(),counts=new Map();
    for(const slot of slots){
      const {source:{origin,id,url},at}=slot,prior=cache.get(id);
      if(last.has(origin))assert.ok(at-last.get(origin)>=slot.source.gap);
      last.set(origin,at);
      counts.set(origin,(counts.get(origin)||0)+1);
      assert.ok(counts.get(origin)<=budget.perOrigin);
      if(prior){
        assert.equal(slot.headers["If-None-Match"],"sample");
        worstGap=Math.max(worstGap,at-prior.success);
        reused++;
      }else lastFirst=Math.max(lastFirst,at-start);
      const reply={url,status:prior?304:200,etag:"sample",body:[id]};
      const result=settle(slot,prior,reply,body=>body);
      assert.equal(result.changed,!prior);
      assert.equal(result.success,at);
      cache.set(id,result);
      calls++;
    }
  }
  assert.equal(cache.size,unique.length);
  assert.equal(calls-reused,cache.size);
  return {calls24h:calls,reused304:reused,lastFirstMin:ms(lastFirst/60000),maxGapMin:ms(worstGap/60000)};
}
function run(n){
  const geo=geography(),prefs=[...geo.prefs.keys()].sort(),stores=[],feeds=[],products=new Map();
  const ticks=Date.parse("2026-12-18T00:00:00Z"); // 96 slots entirely inside the simulated day
  const chains=Object.keys(geo.chains);
  for(let i=0;i<n;i++){
    const pref=prefs[i%47],area=pref+String(Math.floor(i/47)%10+800),group=Math.floor(i/10);
    geo.areas.set(area,{id:area,name:"模擬地域"+area,district:"試験"+pref});
    const id="hg-"+String(i+1).padStart(5,"0"),chain=chains[group%chains.length];
    const name=geo.chains[chain]+" 模擬店"+i;
    stores.push({id,name,area,chain,address:geo.prefs.get(pref).name+"模擬地域"+area+"一丁目 模擬商業施設2階",
      category:"カプセルトイ専門店",facility:"テストモール"+i,sourceId:"sim-"+group,
      inventory:"https://shop.invalid/store/"+i+"/item/",x:"https://x.invalid/fixture"+i});
    products.set(name,[{name:"カプセル商品"+i,detectedAt:new Date(ticks-1).toISOString()}]);
    const origin="https://chain"+group%14+".invalid";
    feeds.push({id:"mock-"+group,origin,url:origin+"/feed/"+group,interval:60,gap:1500,scope:"chain",
      enabled:true,allowFetch:true,allowPublish:true,commercial:true,storage:true,robotsChecked:true,
      evidence:"offline only",reviewedAt:"2026-12-17T00:00:00Z",reviewBy:"2026-12-19T00:00:00Z"});
  }
  const budget={requests:20,perOrigin:3,windowMs:60000};
  const {slots,deferred}=plan(feeds,new Map(),ticks,budget);
  assert.equal(deferred+slots.length,n/10);
  const build=[],search=[];
  let result;
  for(let k=0;k<6;k++){
    const t=performance.now();
    result=output(stores,geo);
    if(k)build.push(performance.now()-t);
  }
  const parts=[...result.files.values()];
  assert.equal(parts.length,47);
  const t=performance.now();
  const all=parts.flatMap(p=>index(JSON.parse(p),products));
  const indexed=performance.now()-t;
  assert.equal(all.length,n);
  for(let q=0;q<40;q++){
    const t=performance.now();
    const found=select(all,{q:"商品"+(n-1),mode:"product"});
    if(q>=5)search.push(performance.now()-t);
    assert.equal(found.length,1);
  }
  assert.equal(select(all,{pref:"28"}).length,JSON.parse(result.files.get("catalog/28.json")).stores.length);
  const sizes=parts.map(p=>Buffer.byteLength(p));
  return {n,all15m:n*96,sharedHourly:n/10*24,slots:slots.length,deferred,
    jsonBytes:sizes.reduce((s,v)=>s+v,0),maxPrefBytes:Math.max(...sizes),
    directoryHtml:Buffer.byteLength(result.guides+result.options),generationMs:ms(median(build)),
    indexMs:ms(indexed),searchMs:ms(median(search)),p95Ms:ms(search.sort((a,b)=>a-b)[Math.ceil(search.length*.95)-1]),
    ...simulateDay(feeds,ticks,budget)};
}
if(require.main===module)console.table([100,500,1000,3000,10000].map(run));
module.exports={run,simulateDay};
