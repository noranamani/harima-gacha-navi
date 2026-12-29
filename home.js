// Loaded after the public directory, favorites, card renderer and finder core.
(function(){
  const core=window.HARIMA_FINDER,stars=window.HARIMA_FAVORITES,parts=window.HARIMA_HOME_PARTS;
  if(!core||!stars||!parts?.length)return;
  const byId=id=>document.getElementById(id);
  const originals=new Map(window.HARIMA_STORES.map(s=>[s.name,s]));
  const stores=parts.flatMap(part=>part.stores.map(s=>({
    ...originals.get(s.name),...s,city:part.areas[s.area].name,pref:part.pref.id,prefName:part.pref.name
  })));
  stars.register(stores.map(core.key));
  byId("recent-products-status").textContent="全地域の新着商品を確認しています。";
  const city=byId("city"),search=byId("search"),fresh=byId("home-fresh"),more=byId("show-more");
  const regions=[...document.querySelectorAll("[data-pref]")];
  let pref="",limit=6,groups=new Map(),entries=[],timer,loaded=false;
  const times=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",hourCycle:"h23",hour:"2-digit",minute:"2-digit"});
  const latest=s=>Date.parse(groups.get(s.name)?.[0]?.detectedAt)||0;
  function add(parent,tag,text){
    const child=document.createElement(tag);
    child.textContent=text;
    parent.append(child);
    return child;
  }
  function preview(){
    const status=byId("recent-products-status"),list=byId("recent-products-list");
    const events=stores.flatMap(s=>(groups.get(s.name)||[]).map(e=>({...e,store:s})))
      .sort((a,b)=>Date.parse(b.detectedAt)-Date.parse(a.detectedAt));
    const seen=new Set();
    list.replaceChildren();
    for(const e of events){
      if(seen.has(e.url))continue;
      seen.add(e.url);
      const li=add(list,"li","");
      const meta=add(li,"div",e.store.city);
      const time=add(meta,"time",times.format(new Date(e.detectedAt))+" 検出");
      time.dateTime=e.detectedAt;
      const link=add(li,"a",e.name);
      link.href=e.url;link.target="_blank";link.rel="noopener noreferrer";
      add(li,"small",e.store.name);
      if(seen.size===3)break;
    }
    list.hidden=!seen.size;status.hidden=!!seen.size;
    status.textContent=seen.size?"":loaded?"直近8時間に表示できる新着商品はありません。":
      "新着情報を取得できませんでした。地域や店舗名から引き続き探せます。";
  }
  function saved(){
    const panel=byId("home-saved"),box=byId("saved-stores");
    const rows=stores.filter(s=>stars.has(core.key(s))).sort((a,b)=>latest(b)-latest(a));
    panel.hidden=!rows.length;
    box.replaceChildren();
    for(const s of rows.slice(0,4)){
      const btn=add(box,"button","");
      btn.type="button";
      add(btn,"small",s.city);
      add(btn,"strong",s.name);
      const item=groups.get(s.name)?.[0];
      if(item)add(btn,"span",item.name);
      btn.addEventListener("click",()=>showStores(false,s));
    }
  }
  function setPref(code){
    pref=code;
    for(const a of regions)a.setAttribute("aria-current",String(a.dataset.pref===pref));
    city.replaceChildren(new Option("すべての市区町",""));
    const names=new Set(stores.filter(s=>!pref||s.pref===pref).map(s=>s.city));
    for(const name of names)city.add(new Option(name,name));
  }
  function reset(){
    setPref("");fresh.checked=false;byId("sort").value="fresh";limit=6;
  }
  function init(render){
    entries=parts.flatMap(p=>core.index(p));
    for(const a of regions)a.addEventListener("click",e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
      e.preventDefault();setPref(a.dataset.pref);limit=6;render();
    });
    for(const id of ["city","category","sort","exchange-only","store-favorites","home-fresh","search"]){
      byId(id).addEventListener(id==="search"?"input":"change",()=>{limit=6;render();});
    }
    byId("home-form").addEventListener("submit",e=>{
      e.preventDefault();render();byId("store-heading").focus();
      byId("store-heading").scrollIntoView({block:"start"});
    });
    more.addEventListener("click",()=>{
      const start=limit;limit+=6;render();
      const h=byId("stores").children[start]?.querySelector("h3");
      if(h){h.tabIndex=-1;h.focus();}
    });
    document.addEventListener("harima:favorites",saved);
    saved();
  }
  function receive(history,shops,render){
    let next=Infinity;
    const refresh=()=>{
      clearTimeout(timer);
      const now=Date.now();
      try{
        groups=window.HARIMA_GACHA_CARDS.byStore(history,now,shops);
        loaded=Date.parse(history.lastComparedAt)<=now;
      }catch{groups=new Map();loaded=false;}
      entries=parts.flatMap(p=>core.index(p,groups));
      preview();saved();render();
      next=Infinity;
      for(const items of groups.values())for(const item of items)
        next=Math.min(next,Date.parse(item.detectedAt)+8*3600000);
      if(Number.isFinite(next))timer=setTimeout(refresh,Math.max(1,next-Date.now()+1));
    };
    refresh();
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()>=next)refresh();});
  }
  function matches(){
    const found=core.select(entries,{q:search.value,pref});
    return new Map(found.filter(r=>!fresh.checked||r.items.length).map(r=>[r.store.name,r.items]));
  }
  function page(rows){
    const n=rows.length;
    byId("store-heading").textContent=search.value.trim()||pref||city.value||fresh.checked||
      byId("category").value||byId("exchange-only").checked||byId("store-favorites").checked?
      "検索結果":"掲載店舗";
    more.hidden=n<=limit;
    if(!more.hidden)more.textContent="さらに"+Math.min(n-limit,6)+"店を表示";
    return rows.slice(0,limit);
  }
  window.HARIMA_HOME={stores,init,receive,reset,setPref,matches,page,key:core.key};
})();
