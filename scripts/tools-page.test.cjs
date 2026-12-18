"use strict";
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict");
const {initial,budget,number,collection,parse,itinerary}=require("../tools-core.js");
const {toolsPage}=require("./tools-page.cjs");
const {visitors}=require("./visitor-catalog.cjs");
const view=visitors(path.resolve(__dirname,".."));
const ids=new Set(view.rows.map(s=>s.id));
const item={name:"喫茶店・青",wish:true,owned:3,extra:2,yen:1200};
const stop={id:view.rows[0].id,checks:[true,false,false],amount:500};
const roundTrip=value=>parse(JSON.stringify(value),ids);
test("yen, mixed prices and equal shares are integer amounts with independent remainders",()=>{
  const x=budget({...initial(),cap:1501,people:2,turns:[2,2,0]});
  assert.deepEqual(x,{each:750,shared:1,eachCount:2,eachLeft:150,count:5,left:1,costs:[600,800,0],total:1400,balance:101});
  assert.equal(budget({...initial(),cap:0}).count,0);
  assert.equal(budget({...initial(),turns:[0,0,4]}).balance,-500);
  for(const cap of [0,1,299,300,399,400,1500,999999]){
    for(const people of [1,2,3,99])for(const price of [1,200,300,400,99999]){
      const r=budget({...initial(),cap,people,rates:[price,300,500]});
      assert.equal(r.count*price+r.left,cap);
      assert.equal((r.eachCount*price+r.eachLeft)*people+r.shared,cap);
      assert.ok(r.left>=0&&r.left<price&&r.shared<people);
    }
  }
});
test("no negatives, exponent notation, unsafe integers, partial numbers or zero divisors",()=>{
  assert.equal(number(" ３５０ "),350);
  for(const s of ["","1,500","-1","2e3","12yen","1.2","  ","1000000"])assert.throws(()=>number(s));
  for(const patch of [{cap:-1},{people:100},{people:0},{rates:[0,1,2]},{rates:[300]},{turns:[1,2,-3]},{cap:1.1},{cap:"100"}]){
    assert.throws(()=>budget({...initial(),...patch}));
  }
});
test("collection accounting counts duplicates once and keeps wish list independent",()=>{
  assert.deepEqual(collection([item,{...item,name:"クリーム",owned:0,extra:0,yen:0}]),{wish:2,owned:3,extra:2,yen:1200});
  assert.throws(()=>collection([{...item,name:"Ａ"},{...item,name:"a"}]));
  for(const patch of [{name:""},{name:"  "},{name:"a".repeat(61)},{name:"a\nb"},{extra:4},{owned:-1},{yen:0.1},{wish:"yes"},{extra:0,owned:0,wish:false,yen:0}]){
    assert.throws(()=>collection([{...item,...patch}]));
  }
  assert.throws(()=>collection(Array(301).fill(item)));
});
test("trip budget counts just the selected stores, valid checklist and no duplicated stops",()=>{
  assert.equal(itinerary([stop,{...stop,id:view.rows.at(-1).id}],ids),1000);
  for(const s of [[stop,stop],[{...stop,id:"hg-9999"}],[{...stop,amount:null}],[{...stop,checks:["1",0,0]}],[{...stop,checks:[]}]]){
    assert.throws(()=>itinerary(s,ids));
  }
});
test("versioned, bounded browser backup rejects foreign keys, stale IDs, malicious links and damaged files",()=>{
  const example={...initial(),stops:[stop],items:[item]};
  assert.deepEqual(roundTrip(example),example);
  for(const x of [null,[],{}, {...example,version:2},{...example,url:"https://example.invalid"},
    {...example,items:[{...item,html:"<b>"}]},{...example,stops:[{...stop,id:"javascript:void(0)"}]}])assert.throws(()=>roundTrip(x));
  for(const bad of ['{"__proto__":{}}',"{"," ".repeat(524289)])assert.throws(()=>parse(bad,ids));
});
test("every reviewed shop maps to the same favorite and a non-promotional, local-only tool",()=>{
  const html=toolsPage(view,"https://harima-gacha-navi.pages.dev/");
  assert.equal(ids.size,43);assert.equal(view.groups.size,19);
  assert.equal(view.rows.filter(s=>s.catalog).length,20);
  assert.equal(view.rows.filter(s=>s.watched).length,8);
  assert.equal(view.rows.filter(s=>s.scale).length,16);
  assert.equal(view.rows.filter(s=>!s.official).length,5);
  assert.equal(new Set(view.rows.map(s=>s.key)).size,view.rows.length);
  for(const s of view.rows)assert.equal(html.split('value="'+s.id+'"').length,2);
  for(const id of ["budget","plan","collection","backup"])assert.ok(html.includes('id="'+id+'"'));
  assert.doesNotMatch(html,/fantasy\.co\.jp|\.afl\.rakuten|adsbygoogle|<form|item_details/);
  const code=fs.readFileSync(path.resolve(__dirname,"../tools.js"),"utf8");
  assert.doesNotMatch(code,/innerHTML|insertAdjacentHTML|fetch\(|XMLHttpRequest|sendBeacon|location\.|document\.cookie|localStorage\.clear/);
  assert.equal((code.match(/gtag\?/g)||[]).length,1);
  assert.match(code,/gacha_tool_use",\{tool_type:type\}/);
});
