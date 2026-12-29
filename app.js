"use strict";
const home=window.HARIMA_HOME;
const stores=home?.stores||window.HARIMA_STORES||[];
const favoriteKey=s=>home?home.key(s):s.name;
let pageStatus={};
let newGachasByStore=new Map();
(fetch("data/page-status.json", {cache:"no-cache"}).then(r=>r.ok?r.json():null)).then(data=>{if(data?.pages&&typeof data.pages==="object"&&!Array.isArray(data.pages)){pageStatus=data.pages;render()}}).catch(()=>{});
// The list of detected product links is intentionally separate from store
// metadata, so a failed feed never hides existing store cards.
fetch("data/product-links-history.json",{cache:"no-store"})
  .then(r=>r.ok?r.json():null)
  .catch(()=>null)
  .then(history=>{
    const shops=new Map(stores.filter(s=>s.inventory).map(s=>[s.name,s.inventory]));
    window.HARIMA_REGIONAL?.include(shops);
    if(home){home.receive(history,shops,render);return;}
    if(!history||!window.HARIMA_GACHA_CARDS)return;
    newGachasByStore=window.HARIMA_GACHA_CARDS.byStore(history,Date.now(),shops);
    render();
  }).catch(()=>{});
const localFormat=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric"});
function localDate(value){
  const time=typeof value==="string"?Date.parse(value):NaN;
  return Number.isFinite(time)&&time<=Date.now()?localFormat.format(time):null;
}
const category=document.getElementById("category"),sort=document.getElementById("sort"),exchangeOnly=document.getElementById("exchange-only");
const city=document.getElementById("city"),search=document.getElementById("search"),list=document.getElementById("stores"),count=document.getElementById("count");
for(const name of [...new Set(stores.map(s=>s.category).filter(Boolean))].sort()){const o=document.createElement("option");o.value=name;o.textContent=name;category.append(o)}
const params=new URLSearchParams(location.search);
for(const name of [...new Set(stores.map(s=>s.city))].sort()){const o=document.createElement("option");o.value=name;o.textContent=name;city.append(o)}
if(params.has("city"))city.value=params.get("city");

// The official store list works independently of the optional X timelines.
const favorites=window.HARIMA_FAVORITES;
const favoriteStart=document.getElementById("favorite-start");
const toolbar=document.getElementById("store-toolbar");
const favoriteOnly=document.getElementById("store-favorites");
const showAll=document.getElementById("store-all");
const storeHeading=document.getElementById("store-heading");
const storeNote=document.getElementById("store-note");
const canFilter=!!(favorites&&toolbar&&favoriteOnly&&favoriteStart&&showAll&&storeHeading&&storeNote);
function refreshFavoriteStatus(){
  if(!canFilter)return;
  const n=favorites.count();
  favoriteStart.textContent=home?"全"+n+"店を見る →":n?"★ 下の店舗一覧で絞る（"+n+"店舗）":"店舗一覧へ ・ ☆でお気に入りを選ぶ";
  const hint=favorites.persistent?.()===false
    ?"端末に保存できません。変更はこのページを開いている間だけ有効です。"
    :"お気に入りはこのサイトの同じブラウザに保存されます。";
  storeNote.textContent=(n?"登録は"+n+"店舗。":"店舗カードの☆で登録できます。")+hint;
}
function showStores(only,store){
  home?.reset();
  favoriteOnly.checked=only;
  city.value="";category.value="";search.value="";exchangeOnly.checked=false;
  if(store){home.setPref(store.pref);city.value=store.city;search.value=store.name;}
  render();
  storeHeading.focus();
  storeHeading.scrollIntoView({block:"start"});
}
if(canFilter){
  favoriteStart.hidden=false;
  toolbar.hidden=false;
  favoriteStart.addEventListener("click",()=>showStores(favorites.count()>0));
  if(!home)favoriteOnly.addEventListener("change",render);
  showAll.addEventListener("click",()=>showStores(false));
  document.addEventListener("harima:favorites",refreshFavoriteStatus);
  document.addEventListener("harima:favorites-sync",render);
  refreshFavoriteStatus();
}
function addFavorite(article,store){
  if(!favorites)return;
  const fav=document.createElement("button");
  fav.type="button";
  fav.className="favorite-button";
  function reflect(){
    const saved=favorites.has(favoriteKey(store));
    fav.setAttribute("aria-pressed",String(saved));
    fav.textContent=saved?"★ お気に入り登録済み":"☆ お気に入りに追加";
    if(favorites.persistent?.()===false)fav.textContent+="（このページ限り）";
    fav.setAttribute("aria-label",fav.textContent+"："+store.name);
  }
  fav.addEventListener("click",()=>{
    favorites.toggle(favoriteKey(store));
    if(canFilter&&favoriteOnly.checked){
      render();
      favoriteOnly.focus();
    }else{
      reflect();
      if(favorites.persistent?.()===false){
        const warning=document.createElement("p");
        warning.className="update-status";
        warning.setAttribute("role","status");
        warning.textContent="保存できないため、再読み込みすると変更は失われます。";
        if(!article.querySelector('[role="status"]'))fav.after(warning);
      }
    }
  });
  article.append(fav);
  return reflect;
}

// Preserve the actual controls and open product lists as the two optional
// data files arrive independently. Store objects come from the static catalog.
const cards=new Map();
function publishedTime(info){
  const value=info?.publishedUpdate;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value))return 0;
  const stamp=Date.parse(value.replace(" ","T")+"+09:00");
  if(!Number.isFinite(stamp)||stamp>Date.now())return 0;
  const local=new Date(stamp+9*3600000).toISOString().slice(0,16).replace("T"," ");
  return local===value?stamp:0;
}
function updateTime(store){
  if(!store.inventory)return 0;
  const info=pageStatus[store.inventory];
  return info?.status==="OBSERVED"?publishedTime(info):0;
}
function pageLabel(store){
  const info=pageStatus[store.inventory||store.official];
  const prefix=store.inventory?"商品ページ: ":"店舗公式ページ: ";
  if(!info)return prefix+"更新日時未確認";
  if(info.status==="UNAVAILABLE"){
    return prefix+"今回の取得に失敗"+(store.inventory&&publishedTime(info)?"（前回の公式最終更新 "+info.publishedUpdate+"）":"");
  }
  if(info.status!=="OBSERVED")return prefix+"更新日時未確認";
  if(store.inventory&&publishedTime(info))return prefix+"公式最終更新 "+info.publishedUpdate;
  const changed=localDate(store.inventory?info.metadataChangedAt:info.contentChangedAt);
  if(changed)return prefix+(store.inventory?"HTTP情報の変化 ":"ページ変更検知 ")+changed+"（入荷は未確認）";
  return prefix+(store.inventory?"更新日時未掲載":"前回の確認時点で変更未検知");
}
function cell(parent,tag,text,cls){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  parent.append(el);
  return el;
}
function createCard(s){
  const article=document.createElement("article");
  article.className="card";
  if(window.HARIMA_REGIONAL)article.dataset.storeName=s.name;
  cell(article,"span",s.prefName?s.prefName+"　"+s.city:s.city,"city");
  cell(article,"h3",s.name);
  if(s.description)cell(article,"p",s.description);
  if(s.category||s.address||s.facility||s.hours){
    const details=cell(article,"div","","store-details");
    const fields=[s.category,s.capacity?"設置規模: "+s.capacity.toLocaleString("ja-JP")+s.capacityUnit:null,
      s.exchange?"両替機: "+s.exchange:null,s.access?"アクセス: "+s.access:null,
      s.facility,s.address,s.hours?"営業時間目安: "+s.hours:null];
    for(const value of fields)if(value)cell(details,"p",value);
  }
  const links=cell(article,"div","","links");
  function link(label,url,cls){
    if(!url)return;
    const a=cell(links,"a",label,cls);
    a.href=url;a.target="_blank";a.rel="noopener noreferrer";
  }
  link("公式Xを見る",s.x);
  link("公式X（共通）",s.sharedX||s.brandX);
  link("公式Instagram",s.instagram);
  link(s.chain==="local"?"公式施設案内":"公式サイト",s.official);
  link("公式の商品・在庫情報",s.inventory||s.itemGuide||window.HARIMA_REGIONAL?.url(s.name));
  if(s.address)link("地図で場所を見る","https://www.google.com/maps/search/?api=1&query="+
                    encodeURIComponent(s.address+" "+s.name),"map-link");
  const status=(!home||s.legacy)&&(s.inventory||s.official)?cell(article,"p","","update-status"):null;
  if(s.x)cell(article,"p","公式X: 投稿日時未取得","update-status");
  const sync=addFavorite(article,s);
  let metadata,products;
  return {article,refresh(items){
    if(status&&metadata!==pageStatus){
      metadata=pageStatus;
      status.textContent=pageLabel(s);
    }
    if(!products||products.length!==items.length||items.some((e,i)=>e!==products[i])){
      if(products)window.HARIMA_GACHA_CARDS?.detach(article);
      products=items;
      window.HARIMA_GACHA_CARDS?.attach(article,items,document);
    }
    sync?.();
  }};
}
function render(){
  if(!stores.length&&document.getElementById("store-fallback"))return;
  document.getElementById("store-fallback")?.remove();
  const q=search.value.trim().toLocaleLowerCase("ja");
  const only=canFilter&&favoriteOnly.checked;
  const matched=home?.matches();
  const items=s=>(matched||newGachasByStore).get(s.name)||[];
  const latest=s=>Date.parse(items(s)[0]?.detectedAt)||0;
  let filtered=stores.filter(s=>
    (!only||favorites.has(favoriteKey(s)))&&
    (!city.value||s.city===city.value)&&(!category.value||s.category===category.value)&&
    (matched?matched.has(s.name):(s.name+" "+(s.facility||"")+" "+(s.address||"")).toLocaleLowerCase("ja").includes(q))&&
    (!exchangeOnly.checked||!!s.exchange));
  if(sort.value==="fresh")filtered.sort((a,b)=>latest(b)-latest(a));
  else if(sort.value==="updated")filtered.sort((a,b)=>updateTime(b)-updateTime(a));
  else if(sort.value==="capacity")filtered.sort((a,b)=>(b.capacity||0)-(a.capacity||0));
  else if(sort.value==="name")filtered.sort((a,b)=>a.name.localeCompare(b.name,"ja"));
  const total=filtered.length;
  if(home)filtered=home.page(filtered);
  const label=filtered.length<total?total+"店中 "+filtered.length+"店を表示":total+"店舗";
  if(count.textContent!==label)count.textContent=label;
  const active=list.contains(document.activeElement)?document.activeElement:null;
  const rect=active?.getBoundingClientRect();
  const wasVisible=rect&&rect.bottom>0&&rect.top<innerHeight;
  const keep=new Set(filtered);
  for(const [store,card] of cards){
    if(keep.has(store))continue;
    window.HARIMA_GACHA_CARDS?.detach?.(card.article);
    card.article.remove();
    cards.delete(store);
  }
  list.querySelector(".empty")?.remove();
  if(!filtered.length){
    cell(list,"p",only&&!favorites.count()
      ?"お気に入りはまだありません。絞り込みを解除し、店舗カードの☆で選んでください。"
      :"条件に合う店舗が見つかりません。絞り込み条件を変更してください。","empty");
  }
  let index=0;
  for(const store of filtered){
    if(!cards.has(store))cards.set(store,createCard(store));
    const card=cards.get(store);
    card.refresh(items(store));
    const before=list.children[index++]||null;
    if(before!==card.article)list.insertBefore(card.article,before);
  }
  // insertBefore can lose focus on a move. Do not scroll away from a
  // search field, or back to a control the visitor has already scrolled past.
  if(active?.isConnected){
    if(document.activeElement!==active)active.focus({preventScroll:true});
    if(wasVisible)active.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  }else if(active&&canFilter){
    favoriteOnly.focus();
  }
}
if(home)home.init(render);
else{
  for(const select of [city,category,sort,exchangeOnly])select.addEventListener("change",render);
  search.addEventListener("input",render);
}
render();
