"use strict";
(function(){
  const byId=id=>document.getElementById(id);
  const core=window.HARIMA_FINDER,stars=window.HARIMA_FAVORITES,cards=window.HARIMA_GACHA_CARDS;
  const pref=byId("pref"),district=byId("district"),area=byId("area"),chain=byId("chain"),
    query=byId("query"),favorite=byId("favorite"),found=byId("found"),more=byId("more"),
    info=byId("source-state"),summary=byId("summary");
  const modes=Array.from(document.querySelectorAll("[data-mode]")),step=12;
  let catalogs=[],entries=[],part=null,feed=null,mode="",limit=step,generation=0,expiry,metric;
  const local=new URLSearchParams(location.search);
  const requested=local.get("area");
  const view=local.get("view");
  if(!core||!stars||!cards)return;
  const el=(tag,cls,label)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!==undefined)node.textContent=label;
    return node;
  };
  async function json(file){
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
    try{
      const res=await fetch(file,{cache:"no-cache",credentials:"omit",signal:abort.signal});
      if(!res.ok)throw Error("UNAVAILABLE");
      return await res.json();
    }finally{clearTimeout(timer);}
  }
  function options(select,name,items){
    select.replaceChildren(new Option(name,""));
    for(const [value,label] of items)select.add(new Option(label,value));
  }
  function areas(){
    const choices=Object.values(part.areas).filter(a=>!district.value||a.district===district.value);
    const parents=Object.values(part.parents||{}).filter(p=>choices.some(a=>a.parent===p.id));
    options(area,"すべての市区町",[...parents.map(p=>[p.id,p.name+"（掲載全区）"]),...choices.map(a=>[a.id,a.name])]);
  }
  function choose(value){
    mode=value;
    for(const b of modes)b.setAttribute("aria-pressed",String(mode===b.dataset.mode));
  }
  function reflect(fav,s){
    const saved=stars.has(core.key(s));
    fav.textContent=saved?"★":"☆";
    fav.setAttribute("aria-pressed",String(saved));
    fav.setAttribute("aria-label",s.name+(saved?"をお気に入りから外す":"をお気に入りに追加"));
    fav.title=saved?"お気に入りから外す":"お気に入りに追加";
  }
  function link(label,url,external=false){
    const a=el("a","",label);
    a.href=url;
    if(external){a.target="_blank";a.rel="noopener noreferrer";}
    return a;
  }
  found.addEventListener("click",event=>{
    const a=event.target.closest("a[href]");
    if(!a||a.protocol!=="https:")return;
    const type=a.hostname==="x.com"?"x":a.hostname==="www.instagram.com"?"instagram":
      a.hostname==="bandainamco-am.co.jp"?(a.pathname.endsWith("/item/")?"catalog":
        a.pathname.endsWith("item_details.html")?"product":"shop"):null;
    if(!type)return;
    const code=a.closest(".finder-card")?.dataset.area;
    if(!/^\d{5}$/.test(code))return;
    try{window.gtag?.("event","gacha_finder_source",{area_code:code,source_type:type});}catch{}
  });
  function card({store:s,area:a,items}){
    const box=el("article","card finder-card"),head=el("div","finder-card-top");
    box.dataset.area=s.area;
    const fav=el("button","finder-star");
    fav.type="button";fav.dataset.key=s.id;
    reflect(fav,s);
    fav.addEventListener("click",()=>{
      const prior=[...found.querySelectorAll(".finder-star")].indexOf(fav);
      const saved=stars.toggle(core.key(s));
      const message=stars.persistent()?(saved?"追加しました。":"解除しました。"):"端末に保存できないため変更はこのページ内だけで有効です。";
      byId("favorite-state").textContent=message;
      if(favorite.checked){
        render();
        const buttons=found.querySelectorAll(".finder-star");
        (buttons[Math.min(prior,buttons.length-1)]||favorite).focus();
      }else reflect(fav,s);
    });
    head.append(el("span","city",a.name),fav);
    const badge=s.inventory||s.countCheck?"新着チェック対象":s.itemGuide?"公式一覧あり・自動検出なし":"店舗案内のみ";
    box.append(head,el("h3","",s.name),el("p","finder-address",s.address+(s.facility?"　"+s.facility:"")),
      el("p","finder-type",badge+(s.checked?" ・ "+s.checked+" 確認":"")));
    const links=el("div","links");
    if(s.inventory&&cards.safeInventoryUrl(s.inventory))links.append(link("公式商品一覧",s.inventory,true));
    if(s.itemGuide&&!s.inventory&&cards.safeInventoryUrl(s.itemGuide))links.append(link("公式商品一覧を見る",s.itemGuide,true));
    if(!s.legacy&&/^https:\/\/bandainamco-am\.co\.jp\/others\/(?:gashapon-bandai-officialshop|capsule-toy-store)\/store\/[a-z0-9_-]+\/$/.test(s.official))
      links.append(link("公式店舗案内",s.official,true));
    if(s.chain==="local"&&["https://yume-konda.com/guide/","https://www.awaji-taiken.com/"].includes(s.official))
      links.append(link("公式施設案内",s.official,true));
    if(s.x&&/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/.test(s.x))links.append(link("公式X",s.x,true));
    if(s.sharedX&&/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/.test(s.sharedX))links.append(link("公式X（2店共通）",s.sharedX,true));
    if(s.brandX&&/^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/.test(s.brandX))links.append(link("公式X（ブランド）",s.brandX,true));
    if(s.instagram&&/^https:\/\/www\.instagram\.com\/[a-z0-9._]{1,30}\/$/i.test(s.instagram))
      links.append(link("公式Instagram",s.instagram,true));
    if(a.slug&&/^[a-z0-9-]+$/.test(a.slug))links.append(link("地域の店舗・地図","/city/"+a.slug+"/"));
    box.append(links);
    if(items.length)cards.attach(box,items,document);
    return box;
  }
  function render(){
    if(!part)return;
    const results=core.select(entries,{q:query.value,district:district.value,area:area.value,
      chain:chain.value,favorite:favorite.checked,mode},stars.has);
    const latest=r=>Date.parse(r.items[0]?.detectedAt)||0;
    results.sort((a,b)=>latest(b)-latest(a)||
      a.store.area.localeCompare(b.store.area)||a.store.id.localeCompare(b.store.id));
    const size=Math.min(limit,results.length);
    for(const c of found.querySelectorAll(".card"))cards.detach(c);
    found.replaceChildren(...results.slice(0,size).map(card));
    summary.textContent=results.length+"店舗"+(size<results.length?"（"+size+"件表示）":"");
    more.hidden=size===results.length;
    if(!more.hidden)more.textContent="さらに"+Math.min(step,results.length-size)+"店舗を表示";
    if(!results.length){
      let message="条件に合う店舗がありません。キーワードや地域を変えてみてください。";
      if(favorite.checked)message="該当するお気に入りがありません。条件を解除して☆を選んでください。";
      else if(mode==="product"||query.value.trim())message="一致する情報を表示できません。商品検索は直近8時間の新規掲載に限られます。店頭の在庫は公式情報をご確認ください。";
      found.append(el("p","empty",message));
    }
  }
  function update(){
    if(!part)return;
    clearTimeout(expiry);
    const watched=new Map(part.stores.filter(s=>s.inventory).map(s=>[s.name,s.inventory]));
    let items=new Map(),next=Infinity;
    const now=Date.now();
    try{
      if(!feed)throw Error();
      const sources=new Map(watched);
      for(const s of part.stores)if(s.countCheck&&window.HARIMA_REGIONAL?.url(s.name)===s.itemGuide&&cards.safeInventoryUrl(s.itemGuide))sources.set(s.name,s.itemGuide);
      items=cards.byStore(feed,now,sources);
      const proof=watched.size?window.HARIMA_PRODUCT_EVIDENCE(feed,watched,now):
        {limited:false,message:"店舗別の公式一覧を順番に確認しています。初回の比較には24時間以上かかります。"};
      if(!watched.size||proof.limited)info.textContent=proof.message.replace("下の公式一覧","店舗の公式一覧");
      else info.replaceChildren("新着チェック "+sources.size+"店舗 ・ うち"+watched.size+"店舗の確認時刻　",el("span","checked-time",proof.checkedLabel+"（日本時間）"));
      info.dataset.state=proof.limited?"limited":"ok";
      if(proof.until>now)next=proof.until;
      for(const list of items.values())for(const i of list)next=Math.min(next,Date.parse(i.detectedAt)+8*3600000);
    }catch{
      items=new Map();
      info.textContent="現在、新着の確認ができません。店舗検索と公式リンクはご利用いただけます。";
      info.dataset.state="limited";
    }
    if(Number.isFinite(next))expiry=setTimeout(update,Math.max(1,next-now+1));
    entries=catalogs.flatMap(c=>core.index(c,items));
    render();
  }
  function change(){
    limit=step;
    render();
    clearTimeout(metric);
    metric=setTimeout(()=>{
      // No raw search text, store, account, product, or saved keys.
      try{window.gtag?.("event","gacha_finder_use",{area_code:area.value||pref.value,
        filter_type:mode||"all",has_keyword:query.value.trim()?"yes":"no"});}catch{}
    },700);
  }
  async function load(code,wanted){
    if(code&&!/^\d{2}$/.test(code))return;
    const token=++generation;
    clearTimeout(expiry);
    part=null;feed=null;entries=[];limit=step;
    found.replaceChildren();summary.textContent="";more.hidden=true;
    info.textContent="店舗情報を読み込んでいます。";
    try{
      const codes=code?[code]:[...pref.options].map(o=>o.value).filter(v=>/^\d{2}$/.test(v));
      const parts=await Promise.allSettled(codes.map(async id=>{
        const c=await json("/catalog/"+id+".json");
        if(c.pref.id!==id)throw Error();
        core.index(c);
        return c;
      }));
      if(token!==generation)return;
      catalogs=parts.filter(r=>r.status==="fulfilled").map(r=>r.value);
      byId("catalog-warning").textContent=parts.flatMap((r,i)=>r.status==="rejected"?
        [[...pref.options].find(o=>o.value===codes[i]).text+"の一覧を読み込めませんでした。"]:[]).join(" ");
      if(!catalogs.length)throw Error();
      entries=catalogs.flatMap(c=>core.index(c));
      part={stores:catalogs.flatMap(c=>c.stores)};
      for(const k of ["areas","chains","parents"])part[k]=Object.assign({},...catalogs.map(c=>c[k]));
      stars.register(part.stores.map(core.key));
      const districts=[...new Set(Object.values(part.areas).map(a=>a.district))];
      options(district,"すべての地域",districts.map(d=>[d,d]));
      const target=wanted&&/^\d{5}$/.test(wanted)&&(part.areas[wanted]||part.parents?.[wanted]);
      if(target)district.value=target.district;
      areas();
      if(target)area.value=wanted;
      options(chain,"全チェーン",Object.entries(part.chains).sort((a,b)=>a[1].localeCompare(b[1],"ja")));
      byId("controls").hidden=false;
      info.textContent="新着商品を確認しています。";
      render();
    }catch{
      part=null;
      info.textContent="店舗一覧を取得できませんでした。下の地域一覧からお探しください。";
      info.dataset.state="limited";
      return;
    }
    const result=await json("/data/product-links-history.json").catch(()=>null);
    if(token!==generation)return;
    feed=result;update();
  }
  pref.addEventListener("change",()=>load(pref.value));
  district.addEventListener("change",()=>{areas();change();});
  for(const input of [area,chain,favorite])input.addEventListener("change",change);
  query.addEventListener("input",change);
  for(const b of modes)b.addEventListener("click",()=>{choose(b.dataset.mode);change();});
  byId("clear").addEventListener("click",()=>{
    choose("");district.value="";areas();chain.value="";query.value="";favorite.checked=false;
    byId("favorite-state").textContent="";
    if(pref.value){pref.value="";load("");}else change();
    query.focus();
  });
  more.addEventListener("click",()=>{
    const start=limit;limit+=step;render();
    const heading=found.children[start]?.querySelector("h3");
    if(heading){heading.tabIndex=-1;heading.focus();}
  });
  document.addEventListener("harima:favorites-sync",render);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&part)update();});
  if(view==="favorites")favorite.checked=true;
  else if(["product","social","catalog","monitored"].includes(view))choose(view);
  if([...pref.options].some(o=>o.value===local.get("pref")))pref.value=local.get("pref");
  if(requested&&/^\d{5}$/.test(requested)&&[...pref.options].some(o=>o.value===requested.slice(0,2)))pref.value=requested.slice(0,2);
  load(pref.value,requested);
})();
