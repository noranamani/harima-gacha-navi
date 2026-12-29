"use strict";
(function(){
 const HOUR=3600000,LIMIT=8*HOUR;
 const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",
   month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const dateTime=value=>fmt.format(new Date(value));

 function evidence(data,shops,now){
  const compared=Date.parse(data?.lastComparedAt);
  if(!Number.isFinite(compared)||compared>now)
   return {limited:true,message:"最新の比較時刻を確認できません。各店の公式一覧でご確認ください。"};
  const c=data.coverage,at=Date.parse(c?.checkedAt);
  if(!c||!Number.isFinite(at)||at>compared||!shops.size||c.monitoredCount!==shops.size||
    !Array.isArray(c.verifiedStores)||new Set(c.verifiedStores).size!==c.verifiedStores.length||
    !c.verifiedStores.every(n=>shops.has(n)))
   return {limited:true,message:"店舗別の確認状況は不明です。新着がなくても、下の公式一覧から探せます。"};
  const count=c.verifiedStores.length;
  const text=dateTime(at)+"（日本時間）の確認　"+shops.size+"店舗中"+count+"店舗の一覧を取得。";
  if(now-at>=HOUR)return {limited:true,message:text+"更新が遅れています。最新の掲載は各店でご確認ください。"};
  return {limited:count<shops.size,until:at+HOUR,checkedLabel:dateTime(at),message:text+(count<shops.size?
   "残り"+(shops.size-count)+"店舗は確認できていません。":"掲載の変化を調べています。入荷・在庫の確認ではありません。")};
 }

 function select(data,shops,cards,now){
  if(!data||data.schemaVersion!==1||!Array.isArray(data.events))throw Error("LISTING_INPUT_INVALID");
  const byStore=cards.byStore(data,now,shops);
  const out=[];
  for(const [store,items] of byStore)for(const item of items)out.push({...item,store});
  return out.sort((a,b)=>Date.parse(b.detectedAt)-Date.parse(a.detectedAt));
 }
 if(typeof module==="object"&&module.exports){module.exports={evidence,select};return;}
 if(typeof window!=="undefined")window.HARIMA_PRODUCT_EVIDENCE=evidence;

 async function start(){
  const get=id=>document.getElementById(id);
  const target=get("product-diff"),filter=get("product-store-filter"),counter=get("product-result-count");
  const checked=get("product-checked-at"),notice=get("product-coverage");
  if(!target||!filter||!counter||!checked||!notice)return;
  const nodes=[...document.querySelectorAll("a[data-product-shop]")];
  const shops=new Map(nodes.map(a=>[a.dataset.productShop,a.href]));
  // Jump only to an existing, approved directory card. Never copy URLs
  // or arbitrary fragments from the changing product feed.
  const targets=new Map(nodes.map(a=>[a.dataset.productShop,a.closest("li")?.id]));
  // Count intent without sending the shop, destination, or filter value.
  let measured=false;
  for(const a of nodes)a.addEventListener("click",()=>{
   if(!measured&&typeof window.gtag==="function"){
    measured=true;
    try{window.gtag("event","official_inventory_open");}catch{}
   }
  });
  try{
   if(!shops.size||shops.size!==nodes.length)throw Error("SHOP_DIRECTORY_MISSING");
   const result=await fetch("data/product-links-history.json",{cache:"no-store"});
   if(!result.ok)throw Error("LISTING_UNAVAILABLE");
   const data=await result.json();
   const now=Date.now(),sources=new Map(shops);
   window.HARIMA_COUNTS?.include(sources);
   const events=select(data,sources,window.HARIMA_GACHA_CARDS,now);
   if(window.HARIMA_COUNTS){
    const named=new Map();
    for(const e of events){
     if(!named.has(e.store))named.set(e.store,[]);
     named.get(e.store).push(e);
    }
    window.HARIMA_COUNTS.labels(named);
   }
   for(const a of document.querySelectorAll("a[data-regional-shop]"))
    targets.set(a.dataset.regionalShop,a.closest("li")?.id);
   const compared=Date.parse(data.lastComparedAt);
   checked.textContent=Number.isFinite(compared)&&compared<=now?
    "最終比較　"+dateTime(compared)+"（日本時間）":"比較時刻は未確認です。";
   for(const name of [...new Set(events.map(x=>x.store))].sort((a,b)=>a.localeCompare(b,"ja"))){
    const option=document.createElement("option");
    option.value=name;option.textContent=name;filter.append(option);
   }
   let timer=null,previous=null;
   const render=()=>{
    if(timer!==null)clearTimeout(timer);
    const current=Date.now(),state=evidence(data,shops,current);
    const message=(sources.size>shops.size?"定期巡回の"+shops.size+"店舗　":"")+state.message;
    if(notice.textContent!==message)notice.textContent=message;
    notice.dataset.state=state.limited?"limited":"complete";
    const fresh=events.filter(e=>current>=Date.parse(e.detectedAt)&&current-Date.parse(e.detectedAt)<LIMIT);
    const deadlines=fresh.map(e=>Date.parse(e.detectedAt)+LIMIT);
    if(state.until)deadlines.push(state.until);
    if(deadlines.length)timer=setTimeout(render,Math.max(1,Math.min(...deadlines)-Date.now()+1));
    const visible=fresh.filter(e=>!filter.value||e.store===filter.value);
    filter.disabled=!fresh.length;
    const activeStores=new Set(fresh.map(e=>e.store));
    for(const option of filter.options){
     option.disabled=!!option.value&&!activeStores.has(option.value);
    }
    // Returning from an official page must not replace a still-focused link.
    if(visible.length&&previous?.length===visible.length&&visible.every((e,i)=>previous[i]===e))return;
    previous=visible;
    counter.textContent=!visible.length&&state.limited?"確認範囲に制限あり":visible.length+"件";
    target.replaceChildren();
    if(!visible.length){
     const p=document.createElement("p");
     p.textContent=state.limited?"現在表示できる新着記録はありません。下の公式一覧でもご確認ください。":
      "直近8時間に"+(filter.value?"選択した店舗":"対象の店舗")+"で表示できる新着商品名はありません。";
     target.append(p);return;
    }
    const list=document.createElement("ul");list.className="product-event-list";
    for(const event of visible){
     const li=document.createElement("li");li.className="product-event";
     const info=document.createElement("p");info.className="product-event-meta";
     info.textContent=dateTime(event.detectedAt)+" 検出 ・ "+event.store;
     const a=document.createElement("a");a.href=event.url;a.textContent=event.name;
     a.target="_blank";a.rel="noopener noreferrer";
     li.append(info,a);
     const id=targets.get(event.store);
     if(/^shop-[1-9]\d*$/.test(id)){
      const more=document.createElement("a");more.href="#"+id;more.className="shop-jump";
      more.textContent="この店の公式一覧・地域を見る ↓";
      more.setAttribute("aria-label",event.store+"の公式一覧・地域を見る");
      li.append(more);
     }
     list.append(li);
    }
    target.append(list);
   };
   filter.addEventListener("change",render);
   document.addEventListener("visibilitychange",()=>{if(!document.hidden)render();});
   render();
  }catch{
   filter.disabled=true;
   notice.textContent="店舗別の確認状況は不明です。下の公式商品一覧は引き続き使えます。";
   notice.dataset.state="limited";
   checked.textContent="確認日時を取得できません。";
   counter.textContent="—";
   target.textContent="現在、新規掲載情報を読み込めません。店舗ごとの公式商品一覧をご確認ください。";
  }
 }
 start();
})();
