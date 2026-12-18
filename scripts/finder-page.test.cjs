"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {page}=require("./finder-page.cjs");
const {directory}=require("./regional-catalog.cjs");
const {output}=require("./regional-output.cjs");
const fs=require("node:fs"),path=require("node:path");
test("directory has static orientation and legacy exits but no injected products or advertiser links",()=>{
  const view=output(directory()),html=page(view,"https://harima-gacha-navi.pages.dev/");
  assert.match(html,/href="https:\/\/harima-gacha-navi\.pages\.dev\/finder"/);
  assert.ok(html.includes("掲載"+view.total+"店舗"));
  assert.ok(html.includes("/city/kobe-nishi/"));
  assert.ok(html.includes('id="shop-links"'));
  const extra=directory().filter(s=>!s.legacy);
  assert.equal(extra.length,11);
  for(const s of extra)assert.ok(html.includes('href="'+s.official+'" target="_blank" rel="noopener noreferrer"'));
  assert.doesNotMatch(html,/https:\/\/x\.com\/|https:\/\/www\.instagram\.com\//);
  assert.ok(html.includes("商品の掲載順と入荷順"));
  assert.doesNotMatch(html,/stores\.js|\.afl\.rakuten|adsbygoogle|item_details|<form/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const f of ["finder.js","finder.css","finder-core.js"]){
    assert.ok(html.includes('"'+f+'"'));
    assert.ok(fs.existsSync(path.join(__dirname,"..",f)));
  }
});
test("favorite IDs stay compatible with saved and unavailable names, independent of order",()=>{
  const vm=require("node:vm"),finder=require("../finder-core.js");
  const shop=directory()[0],next={id:"hg-5555",name:"new"};
  let saved=JSON.stringify([shop.name,"unknown"]),events=[];
  const env={window:{addEventListener(){}},localStorage:{getItem:()=>saved,setItem:(_,value)=>saved=value},
    Event:class{constructor(name){this.type=name;}},document:{dispatchEvent:e=>events.push(e.type)}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..","favorites.js"),"utf8"),env,{timeout:1000});
  const stars=env.window.HARIMA_FAVORITES;
  stars.register([next,shop].map(finder.key));
  assert.ok(stars.has(shop.name));
  assert.equal(stars.count(),1);
  assert.equal(stars.toggle(next.id),true);
  assert.equal(stars.count(),2);
  assert.deepEqual(JSON.parse(saved),[shop.name,"unknown",next.id]);
  assert.equal(stars.toggle("not-registered"),false);
  assert.deepEqual(events,["harima:favorites"]);
});
