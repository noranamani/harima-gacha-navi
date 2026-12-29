"use strict";
(function(){
 // Input is already validated and expired by product-updates.js. A product
 // may have two brand-specific URLs, so join on the complete product code.
 function index(events){
   const codes=new Map();
   for(const e of events){
     const code=new URL(e.url).searchParams.get("product_code");
     if(!/^\d{1,18}$/.test(code))continue;
     if(!codes.has(code))codes.set(code,{code,name:e.name,shops:new Map()});
     const shops=codes.get(code).shops;
     if(!shops.has(e.store))shops.set(e.store,e);
   }
   return new Map([...codes].sort((a,b)=>b[1].shops.size-a[1].shops.size));
 }
 function match(items){
   const byShop=new Map();
   for(const item of items)for(const [name,e] of item.shops){
     if(!byShop.has(name))byShop.set(name,[]);
     byShop.get(name).push(e);
   }
   return [...byShop].sort((a,b)=>b[1].length-a[1].length);
 }
 if(typeof module==="object"&&module.exports){module.exports={index,match};return;}
 const get=id=>document.getElementById(id),box=get("match-list"),search=get("match-query");
 if(!box)return;
 const node=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;return e;};
 const key=t=>t.normalize("NFKC").toLowerCase().trim();
 const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",hour:"2-digit",minute:"2-digit",hourCycle:"h23",month:"numeric",day:"numeric"});
 const selected=new Set();
 let products=new Map(),targets,prior;
 function results(){
   const items=[...selected].map(c=>products.get(c)),list=get("match-results"),chips=get("match-picked");
   chips.replaceChildren();list.replaceChildren();
   get("match-clear").disabled=!items.length;
   for(const item of items){
     const b=node("button","× "+item.name);
     b.onclick=()=>{selected.delete(item.code);draw();search.focus();};
     chips.append(b);
   }
   const hits=match(items),common=hits.filter(([,events])=>events.length===items.length);
   get("match-answer").textContent=!items.length?"商品を選ぶと共通の店舗がここに出ます。":
     items.length+"商品すべての新着を確認できた店舗　"+common.length+"店"+
     (!common.length?"。一部が一致した店舗を多い順に表示します。":"");
   for(const [name,events] of common.length?common:hits){
     const li=node("li",""),a=node("a",name+" ↓"),id=targets.get(name);
     if(!id)continue;
     a.href="#"+id;
     li.append(node("strong",(get(id).querySelector("span")?.textContent||"")+" ・ "+events.length+"/"+items.length+"商品"),a);
     for(const event of events)li.append(node("small",fmt.format(new Date(event.detectedAt))+" 検出　"+event.name));
     list.append(li);
   }
 }
 function draw(){
   const tokens=key(search.value).split(/\s+/);
   box.replaceChildren();
   for(const {name,code,shops} of products.values()){
     if(!tokens.every(t=>key(name).includes(t)))continue;
     const label=node("label",""),check=node("input","");
     check.type="checkbox";check.checked=selected.has(code);
     check.onchange=()=>{if(check.checked)selected.add(code);else selected.delete(code);results();};
     label.append(check,node("span",name),node("strong",shops.size+"店"));box.append(label);
   }
   if(!box.childElementCount)box.append(node("p","一致する商品がありません。短い語で探してください。"));
   results();
 }
 search.oninput=draw;
 get("match-clear").onclick=()=>{selected.clear();search.value="";draw();search.focus();};
 window.HARIMA_MATCH=(fresh,links)=>{
   if(prior===fresh.length)return;
   prior=fresh.length;targets=links;products=index(fresh);
   const size=selected.size;
   for(const code of selected)if(!products.has(code))selected.delete(code);
   get("match-expired").textContent=selected.size<size?"表示期限を過ぎた商品を選択から外しました。":"";
   get("match-ui").hidden=!products.size;
   const multi=[...products.values()].filter(p=>p.shops.size>1).length;
   get("match-status").textContent=products.size?
    "新着"+products.size+"商品中、複数店で見つかったのは"+multi+"商品。掲載店舗数の多い順です。":
    "直近8時間の対象商品はありません。下の公式一覧から探せます。";
   draw();
 };
})();
