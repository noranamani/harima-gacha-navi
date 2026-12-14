"use strict";
const stores=window.HARIMA_STORES||[];
let pageStatus={};
let newGachasByStore=new Map();
fetch("data/page-status.json", {cache:"no-cache"}).then(r=>r.ok?r.json():null).then(data=>{if(data?.pages){pageStatus=data.pages;render()}}).catch(()=>{});
// The list of detected product links is intentionally separate from store
// metadata, so a failed feed never hides existing store cards.
fetch("data/product-links-history.json",{cache:"no-store"})
  .then(r=>r.ok?r.json():null)
  .then(history=>{
    if(!history||!window.HARIMA_GACHA_CARDS)return;
    newGachasByStore=window.HARIMA_GACHA_CARDS.byStore(history);
    render();
  }).catch(()=>{});
function localDate(value){if(!value||Number.isNaN(Date.parse(value)))return null;return new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric"}).format(new Date(value))}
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
  favoriteStart.textContent=n?"★ お気に入りを見る（"+n+"店舗）":"店舗一覧へ ・ ☆でお気に入りを選ぶ";
  const hint=favorites.persistent?.()===false
    ?"端末に保存できません。変更はこのページを開いている間だけ有効です。"
    :"お気に入りはこのサイトの同じブラウザに保存されます。";
  storeNote.textContent=(n?"登録は"+n+"店舗。":"店舗カードの☆で登録できます。")+hint;
}
function showStores(only){
  favoriteOnly.checked=only;
  city.value="";category.value="";search.value="";exchangeOnly.checked=false;
  render();
  storeHeading.focus();
  storeHeading.scrollIntoView({block:"start"});
}
if(canFilter){
  favoriteStart.hidden=false;
  toolbar.hidden=false;
  favoriteStart.addEventListener("click",()=>showStores(favorites.count()>0));
  favoriteOnly.addEventListener("change",render);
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
    const saved=favorites.has(store.name);
    fav.setAttribute("aria-pressed",String(saved));
    fav.textContent=saved?"★ お気に入り登録済み":"☆ お気に入りに追加";
    if(favorites.persistent?.()===false)fav.textContent+="（このページ限り）";
    fav.setAttribute("aria-label",fav.textContent+"："+store.name);
  }
  reflect();
  fav.addEventListener("click",()=>{
    favorites.toggle(store.name);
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
}
function render(){
  const expanded=new Set([...list.querySelectorAll('.embed-toggle[aria-expanded="true"]')].map(b=>b.dataset.url));
  list.replaceChildren();
  const q=search.value.trim().toLocaleLowerCase("ja");
  const only=canFilter&&favoriteOnly.checked;
  const filtered=stores.filter(s=>
    (!only||favorites.has(s.name))&&
    (!city.value||s.city===city.value)&&(!category.value||s.category===category.value)&&
    (s.name+" "+(s.facility||"")+" "+(s.address||"")).toLocaleLowerCase("ja").includes(q)&&
    (!exchangeOnly.checked||!!s.exchange));
  if(sort.value==="updated"){const updateTime=store=>{const value=store.inventory?pageStatus[store.inventory]?.publishedUpdate:null;if(!value||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value))return 0;const time=Date.parse(value.replace(" ","T")+"+09:00");return Number.isFinite(time)?time:0};filtered.sort((a,b)=>updateTime(b)-updateTime(a))}else if(sort.value==="capacity"){filtered.sort((a,b)=>(b.capacity||0)-(a.capacity||0))}else if(sort.value==="name"){filtered.sort((a,b)=>a.name.localeCompare(b.name,"ja"))}
  count.textContent=filtered.length+"店舗";
  if(!filtered.length){
    const p=document.createElement("p");p.className="empty";
    p.textContent=only&&!favorites.count()
      ?"お気に入りはまだありません。絞り込みを解除し、店舗カードの☆で選んでください。"
      :"条件に合う店舗が見つかりません。絞り込み条件を変更してください。";
    list.append(p);
    return;
  }
  for(const s of filtered){const article=document.createElement("article");article.className="card";const badge=document.createElement("span");badge.className="city";badge.textContent=s.city;const title=document.createElement("h3");title.textContent=s.name;const desc=document.createElement("p");desc.textContent=s.description;const links=document.createElement("div");links.className="links";for(const [label,url] of [["公式Xを見る",s.x],["公式サイト",s.official],["公式の商品・在庫情報",s.inventory]]){if(!url)continue;const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;links.append(a)}article.append(badge,title,desc);if(s.category||s.address||s.facility||s.hours){const details=document.createElement("div");details.className="store-details";for(const value of [s.category,s.capacity?"設置規模: "+s.capacity.toLocaleString("ja-JP")+s.capacityUnit:null,s.exchange?"両替機: "+s.exchange:null,s.access?"アクセス: "+s.access:null,s.facility,s.address,s.hours?"営業時間目安: "+s.hours:null]){if(!value)continue;const line=document.createElement("p");line.textContent=value;details.append(line)}article.append(details)}if(s.address){const a=document.createElement("a");a.className="map-link";a.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(s.address+" "+s.name);a.target="_blank";a.rel="noopener noreferrer";a.textContent="地図で場所を見る";links.append(a)}article.append(links);if(s.inventory||s.x){const info=s.inventory?pageStatus[s.inventory]:null;const published=info?.publishedUpdate;const changed=localDate(info?.metadataChangedAt);if(s.inventory){const line=document.createElement("p");line.className="update-status";line.textContent="商品ページ: "+(published?"公式最終更新 "+published:changed?"HTTP情報の変化 "+changed:info?.status==="OBSERVED"?"更新日時未掲載":"更新日時未確認");article.append(line)}else if(s.official){const info=pageStatus[s.official];const line=document.createElement("p");line.className="update-status";const changed=localDate(info?.contentChangedAt);line.textContent="店舗公式ページ: "+(changed?"ページ変更検知 "+changed:info?.status==="OBSERVED"?"監視中（変更未検知）":"更新日時未確認");article.append(line)}if(s.x){const line=document.createElement("p");line.className="update-status";line.textContent="公式X: 投稿日時未取得";article.append(line)}}
  addFavorite(article,s);
if(window.HARIMA_GACHA_CARDS){
  window.HARIMA_GACHA_CARDS.attach(article,newGachasByStore.get(s.name)||[],document);
}
if(false&&s.x){const b=document.createElement("button");b.className="embed-toggle";b.type="button";b.textContent="公式Xの投稿を表示";b.dataset.url=s.x;b.setAttribute("aria-expanded","false");const holder=document.createElement("div");holder.className="embed-holder";holder.hidden=true;article.append(b,holder);if(expanded.has(s.x)){b.setAttribute("aria-expanded","true");b.textContent="投稿表示を閉じる";holder.hidden=false;window.HARIMA_X_EMBED?.mount(holder,s.x,420)}}list.append(article)}}
city.addEventListener("change",render);category.addEventListener("change",render);sort.addEventListener("change",render);exchangeOnly.addEventListener("change",render);search.addEventListener("input",render);render();
