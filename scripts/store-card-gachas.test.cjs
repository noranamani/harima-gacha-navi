"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const {byStore,attach,safeOfficialProductUrl}=require("../store-card-gachas.js");

const NOW=Date.now(); // General attachment tests must use fresh data at execution time.
const productUrl=id=>"https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/item/item_details.html?product_code="+id;
const event=(store,id,when=NOW-60000)=>({
  store,name:"ガチャ "+id,url:productUrl(id),detectedAt:new Date(when).toISOString()
});

class Node{
  constructor(tag){this.tag=tag;this.children=[];this.props={};this.textContent="";this.parentNode=null;}
  get isConnected(){return this.parentNode?this.parentNode.isConnected:this.tag==="article";}
  append(...children){for(const child of children){child.parentNode=this;this.children.push(child);}}
  replaceChildren(...children){
    for(const child of this.children)child.parentNode=null;
    this.children=[];
    this.append(...children);
  }
  remove(){
    if(!this.parentNode)return;
    const parent=this.parentNode,index=parent.children.indexOf(this);
    if(index>=0)parent.children.splice(index,1);
    this.parentNode=null;
  }
  setAttribute(name,value){this.props[name]=value;}
  querySelector(selector){
    const cls=selector.startsWith(".")?selector.slice(1):"";
    if(this.className?.split(" ").includes(cls))return this;
    for(const child of this.children){
      const found=child.querySelector?.(selector);
      if(found)return found;
    }
    return null;
  }
  insertBefore(node,before){
    const index=this.children.indexOf(before);
    if(index<0)throw Error("not a child");
    node.parentNode=this;this.children.splice(index,0,node);
  }
}
const doc={createElement:tag=>new Node(tag)};
function walk(node,fn){
  fn(node);
  for(const child of node.children)walk(child,fn);
}

test("recent history groups by exact store and ignores untrusted, old and future entries",()=>{
 const events=[
  event("未来屋書店加古川店",1,NOW-60000),
  event("未来屋書店明石店",2,NOW-120000),
  event("未来屋書店加古川店",1,NOW-240000), // identical link: once per card
  event("未来屋書店加古川店",3,NOW-31*86400000),
  event("未来屋書店加古川店",4,NOW+60000),
  {...event("未来屋書店加古川店",5),url:"javascript:alert(1)"},
  {...event("未来屋書店加古川店",6),url:"https://bandainamco-am.co.jp.evil.example/item_details.html?product_code=6"},
  {...event("未来屋書店加古川店",7),url:"https://bandainamco-am.co.jp/other/"}
 ];
 const grouped=byStore({schemaVersion:1,events},NOW);
 assert.deepEqual([...grouped.keys()],["未来屋書店加古川店","未来屋書店明石店"]);
 assert.deepEqual(grouped.get("未来屋書店加古川店").map(x=>x.name),["ガチャ 1"]);
 assert.equal(grouped.get("未来屋書店明石店")[0].name,"ガチャ 2");
 assert.equal(safeOfficialProductUrl(productUrl(10)),true);
 assert.equal(safeOfficialProductUrl("https://evil.example/item_details.html?product_code=10"),false);
});
test("invalid history does not fabricate card data",()=>{
 assert.throws(()=>byStore({schemaVersion:1},NOW),/HISTORY_INVALID/);
 assert.throws(()=>byStore({schemaVersion:2,events:[]},NOW),/HISTORY_INVALID/);
 assert.deepEqual([...byStore({schemaVersion:1,events:[]},NOW)],[]);
});
test("one to three product names appear as official links directly inside the correct card",()=>{
 const card=new Node("article");
 const heading=new Node("h3");heading.textContent="未来屋書店加古川店";
 const links=new Node("div");links.className="links";
 card.append(heading,links);
 assert.equal(attach(card,[event("未来屋書店加古川店",1),event("未来屋書店加古川店",2)],doc),true);
 const group=card.querySelector(".card-new-gachas");
 assert(group);
 assert.equal(card.children.indexOf(group)<card.children.indexOf(links),true);
 const names=[];let linksCount=0;
 walk(group,n=>{if(n.tag==="a"){names.push(n.textContent);assert.equal(n.rel,"noopener noreferrer");assert.equal(n.target,"_blank");assert.equal(n.href.startsWith("https://bandainamco-am.co.jp/"),true);linksCount++;}});
 assert.deepEqual(names,["ガチャ 1","ガチャ 2"]);
 assert.equal(linksCount,2);
 assert.equal(group.children.some(n=>n.tag==="details"),false);
 assert.equal(attach(card,[event("未来屋書店加古川店",1)],doc),false);
});
test("more than three product names are expandable within the same card",()=>{
 const card=new Node("article"),links=new Node("div");links.className="links";card.append(links);
 assert.equal(attach(card,[1,2,3,4,5].map(id=>event("同じ店舗",id)),doc),true);
 const group=card.querySelector(".card-new-gachas");
 const details=group.children.find(n=>n.tag==="details");
 assert(details);
 assert.match(details.children[0].textContent,/ほか 2件を表示/);
 let count=0;walk(group,n=>{if(n.tag==="a")count++;});
 assert.equal(count,5);
});
test("empty data never creates a fake new-products section",()=>{
 const card=new Node("article");
 assert.equal(attach(card,[],doc),false);
 assert.equal(card.querySelector(".card-new-gachas"),null);
});
test("new product cards show both date and detection time in JST including midnight rollover",()=>{
 const script=fs.readFileSync(path.resolve(__dirname,"../store-card-gachas.js"),"utf8");
 const frozen=Date.parse("2026-11-05T15:50:00Z");
 class TestClock extends Date{static now(){return frozen;}}
 const fakeWindow={setTimeout:()=>1};
 vm.runInNewContext(script,{window:fakeWindow,Date:TestClock,Intl,URL});
 const card=new Node("article"),links=new Node("div");links.className="links";card.append(links);
 const moments=[
   Date.parse("2026-11-05T14:59:00Z"), // JST 2026/11/05 23:59
   Date.parse("2026-11-05T15:02:00Z"), // JST 2026/11/06 00:02
   Date.parse("2026-11-05T15:15:00Z"),
   Date.parse("2026-11-05T15:30:00Z")
 ];
 assert.equal(fakeWindow.HARIMA_GACHA_CARDS.attach(card,moments.map((when,i)=>event("同じ店舗",i+1,when)),doc),true);
 const labels=[];
 walk(card.querySelector(".card-new-gachas"),node=>{
   if(node.tag==="small"&&node.textContent.endsWith(" 検出"))labels.push(node.textContent);
 });
 assert.deepEqual(labels,[
   "2026/11/05 23:59 検出",
   "2026/11/06 00:02 検出",
   "2026/11/06 00:15 検出",
   "2026/11/06 00:30 検出"
 ]);
});

test("exact eight-hour visibility boundary, future stamps, and store-specific links",()=>{
 const h=3600000;
 const group=byStore({schemaVersion:1,events:[
   event("店舗A",1,NOW-8*h+1),
   event("店舗A",2,NOW-8*h),
   event("店舗A",3,NOW-8*h-1),
   event("店舗B",4,NOW-1),
   event("店舗B",5,NOW+1),
   event("店舗B",4,NOW-9*h) // older duplicate must not extend visibility
 ]},NOW);
 assert.deepEqual(group.get("店舗A").map(e=>e.name),["ガチャ 1"]);
 assert.deepEqual(group.get("店舗B").map(e=>e.name),["ガチャ 4"]);
 assert.equal(byStore({schemaVersion:1,events:[event("店舗A",1,NOW-8*h)]},NOW).size,0);
 const card=new Node("article");card.append(new Node("div"));
 assert.equal(attach(card,[event("店舗A",1,NOW-8*h)],doc),false);
 assert.equal(card.querySelector(".card-new-gachas"),null);
});

test("a card left open expires item by item, updates its count and eventually disappears",()=>{
 const script=fs.readFileSync(path.resolve(__dirname,"../store-card-gachas.js"),"utf8");
 const base=Date.parse("2026-11-07T00:00:00Z"),h=3600000;
 let now=base;
 class TestClock extends Date{static now(){return now;}}
 const timers=[],fakeWindow={setTimeout: (fn,delay)=>{timers.push({fn,delay});return timers.length;}};
 vm.runInNewContext(script,{window:fakeWindow,Date:TestClock,Intl,URL});
 const api=fakeWindow.HARIMA_GACHA_CARDS;
 const card=new Node("article"),links=new Node("div");links.className="links";card.append(links);
 const entries=[event("店舗A",1,base-7*h),event("店舗A",2,base-5.5*h)];
 assert.equal(api.attach(card,entries,doc),true);
 let group=card.querySelector(".card-new-gachas");
 assert.equal(group.children[0].textContent,"新規掲載のガチャ（2件）");
 assert.equal(timers.length,1);
 assert.equal(timers[0].delay,h+1);
 now=base+h+1;
 timers.shift().fn();
 assert.equal(group.children[0].textContent,"新規掲載のガチャ（1件）");
 const itemNames=[];walk(group,n=>{if(n.tag==="a")itemNames.push(n.textContent);});
 assert.deepEqual(itemNames,["ガチャ 2"]);
 assert.equal(timers.length,1);
 now=base+3*h;
 timers.shift().fn();
 assert.equal(card.querySelector(".card-new-gachas"),null);
 assert.equal(timers.length,0);
 assert.equal(api.attach(card,entries,doc),false); // older data cannot reappear
});

test("detaching a filtered card frees the expiry callback and does not renew stale links",()=>{
  const script=fs.readFileSync(path.join(__dirname,"..","store-card-gachas.js"),"utf8");
  const timers=new Set();
  const window={setTimeout:fn=>{timers.add(fn);return fn;},clearTimeout:fn=>timers.delete(fn)};
  vm.runInNewContext(script,{window,Date,Intl,URL});
  const api=window.HARIMA_GACHA_CARDS, card=new Node("article");
  const rows=[event("A",1)];
  for(let i=0;i<5;i++){
    assert.equal(api.attach(card,rows,doc),true);
    assert.equal(timers.size,1);
    api.detach(card);
    api.detach(card);
    assert.equal(timers.size,0);
    assert.equal(card.querySelector(".card-new-gachas"),null);
  }
  assert.equal(api.attach(card,[event("A",1,NOW-8*3600000-1)],doc),false);
});

const storeUrl="https://bandainamco-am.co.jp/others/gashapon-bandai-officialshop/store/fixture/item/";
function openList(){
  const document={activeElement:null};
  class Element extends Node{
    value="";listeners={};
    addEventListener(name,fn){this.listeners[name]=fn;}
    contains(node){return !!node&&(node===this||this.children.some(c=>c.contains(node)));}
    insertBefore(el,before){
      if(el.contains(document.activeElement))document.activeElement=null;
      el.remove();
      if(before)super.insertBefore(el,before);else this.append(el);
    }
    get isConnected(){return fields.stores.contains(this);}
    getBoundingClientRect(){return {top:20,bottom:85};}
    focus(){document.activeElement=this;}
    scrollIntoView(){this.scrolled=true;}
  }
  const nodes=["category","sort","exchange-only","city","search","stores","count"];
  const fields=Object.fromEntries(nodes.map(id=>[id,new Element(id)]));
  fields.sort.value="updated";
  document.createElement=tag=>new Element(tag);
  document.getElementById=id=>fields[id]||null;
  const catalog=[
    {name:"公式のみ",city:"A",official:"https://example.org/a"},
    {name:"在庫あり店",city:"B",inventory:storeUrl},
  ];
  const waiting=new Map();
  const window={HARIMA_STORES:catalog,HARIMA_GACHA_CARDS:{byStore,attach,detach:require("../store-card-gachas.js").detach}};
  const fetch=url=>new Promise(resolve=>waiting.set(url,resolve));
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8"),
      {window,document,fetch,Intl,Date,URLSearchParams,location:{search:""},innerHeight:640});
  const supply=async (name,data)=>{
    waiting.get("data/"+name+".json")({ok:data!==null,json:async()=>data});
    await new Promise(ok=>setImmediate(ok));
  };
  return {fields,document,cards:fields.stores.children,supply};
}

test("late metadata reorders existing cards without losing focus, open products or official-only checks",async()=>{
  const {cards,document,supply}=openList();
  const [official,inventory]=cards;
  assert.equal(cards.length,2);
  await supply("product-links-history",{schemaVersion:1,lastComparedAt:new Date(NOW).toISOString(),
    events:[1,2,3,4].map(i=>({...event("在庫あり店",i),inventory:storeUrl}))});
  const details=inventory.querySelector(".card-gacha-extra");
  details.open=true;
  const active=details.children[0];
  active.focus();
  await supply("page-status",{pages:{
    "https://example.org/a":{status:"OBSERVED",contentChangedAt:"2026-01-01T00:00:00Z"},
    [storeUrl]:{status:"OBSERVED",publishedUpdate:"2026-01-01 09:00"},
  }});
  assert.equal(cards[0],inventory);
  assert.equal(cards[1],official);
  assert.equal(document.activeElement,active);
  assert.equal(active.scrolled,true);
  assert.equal(inventory.querySelector(".card-gacha-extra"),details);
  assert.equal(details.open,true);
  assert.match(official.querySelector(".update-status").textContent,/ページ変更検知.*入荷は未確認/);
});

test("a failed fetch or invalid timestamp cannot present a last-known official update as fresh",async()=>{
  for(const [status,publishedUpdate,pattern] of [
    ["UNAVAILABLE","2026-01-01 09:00",/今回の取得に失敗.*前回/],
    ["OBSERVED","2026-02-30 09:00",/更新日時未掲載/],
    ["OBSERVED","9999-01-01 09:00",/更新日時未掲載/],
    ["OBSERVED",{},/更新日時未掲載/],
  ]){
    const {cards,supply,fields}=openList();
    const original=cards[1];
    await supply("page-status",{pages:{[storeUrl]:{status,publishedUpdate}}});
    await supply("product-links-history",null);
    assert.equal(cards[1],original);
    assert.match(original.querySelector(".update-status").textContent,pattern);
    fields.search.value="公式";fields.search.listeners.input();
    assert.equal(cards.length,1);
    fields.search.value="";fields.search.listeners.input();
    assert.equal(cards.length,2);
    assert.match(cards[1].querySelector(".update-status").textContent,pattern);
  }
});

test("home, regional and listing views reject mismatched inventory or impossible comparison times",()=>{
  const other=storeUrl.replace("fixture","other");
  const shops=new Map([["A",storeUrl],["B",other]]);
  const fresh=(id,n="A")=>({...event(n,id),inventory:storeUrl});
  const input={schemaVersion:1,lastComparedAt:new Date(NOW-1000).toISOString(),events:[
    fresh(1),fresh(1),fresh(2,"B"),fresh(3,"C"),{...fresh(4),inventory:other},
    {...fresh(5),name:"<b>bad</b>"},{...fresh(6),detectedAt:new Date(NOW-500).toISOString()},
    {...fresh(7),inventory:undefined},{...fresh(8),url:productUrl(8)+"&test=true"},
  ]};
  const groups=byStore(input,NOW,shops);
  assert.equal(groups.size,1);
  assert.deepEqual(groups.get("A").map(e=>e.url),[productUrl(1)]);
  for(const lastComparedAt of [undefined,null,"bad",new Date(NOW+1).toISOString()]){
    assert.equal(byStore({...input,lastComparedAt},NOW,shops).size,0);
  }
  assert.equal(byStore(input,NOW,new Map()).size,0);
});

test("home shares finder keys, supports combined search and expires results without a reload",()=>{
  const finder=require("../finder-core.js");
  const {directory,split}=require("./regional-catalog.cjs");
  const parts=[...split(directory()).values()];
  const shops=parts.flatMap(p=>p.stores);
  const osaka=shops.find(s=>s.id==="hg-0046"),west=shops.find(s=>s.id==="hg-0029");
  const controls=new Map();
  function element(){
    return {value:"",children:[],append(n){this.children.push(n);},replaceChildren(){this.children=[];},
      addEventListener(){},setAttribute(){},add(n){this.append(n);}};
  }
  const document={createElement:element,addEventListener(){},querySelectorAll:()=>[],
    getElementById:id=>{if(!controls.has(id))controls.set(id,element());return controls.get(id);}};
  let now=Date.parse("2026-12-29T05:00:00Z"),expire;
  const window={HARIMA_HOME_PARTS:parts,HARIMA_STORES:[],HARIMA_FINDER:finder,
    HARIMA_GACHA_CARDS:{byStore},HARIMA_FAVORITES:{
      register:keys=>assert.deepEqual(Array.from(keys),shops.map(finder.key)),
      has:k=>k===osaka.id||k===west.name}};
  const js=fs.readFileSync(path.join(__dirname,"..","home.js"),"utf8");
  vm.runInNewContext(js,{window,document,Intl,Date:class extends Date{static now(){return now;}},
    setTimeout:fn=>{expire=fn;},clearTimeout(){},Option:class{}});
  const home=window.HARIMA_HOME;
  home.init(()=>{});
  assert.equal(controls.get("saved-stores").children.length,2);
  const listing={name:"テスト商品",store:osaka.name,url:productUrl(1),inventory:osaka.itemGuide,
    detectedAt:new Date(now).toISOString()};
  home.receive({schemaVersion:1,events:[listing,{...listing,store:west.name}],lastComparedAt:listing.detectedAt},
    new Map([[osaka.name,osaka.itemGuide],[west.name,west.itemGuide]]),()=>{});
  assert.equal(controls.get("recent-products-list").children.length,1);
  controls.get("search").value="大阪 てすと";
  assert.deepEqual([...home.matches().keys()],[osaka.name]);
  now+=8*3600000;
  expire();
  assert.equal(home.matches().size,0);
  assert.equal(controls.get("recent-products-list").children.length,0);
  controls.get("search").value="";
  home.setPref("26");
  assert.equal(home.matches().size,parts.find(p=>p.pref.id==="26").stores.length);
});
