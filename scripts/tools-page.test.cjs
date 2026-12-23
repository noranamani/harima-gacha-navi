"use strict";
const fs=require("node:fs"),path=require("node:path"),test=require("node:test"),assert=require("node:assert/strict");
const {initial,budget,number,collection,parse,itinerary,timePlan,alignLegs}=require("../tools-core.js");
const {toolsPage}=require("./tools-page.cjs");
const {visitors}=require("./visitor-catalog.cjs");
const view=visitors(path.resolve(__dirname,".."));
const ids=new Set(view.rows.map(s=>s.id));
const item={name:"喫茶店・青",wish:true,owned:3,extra:2,yen:1200};
const stop={id:view.rows[0].id,checks:[true,false,false],amount:500};
const roundTrip=value=>parse(JSON.stringify(value),ids);
const [one,two,three,four]=view.rows.slice(0,4).map((row,i)=>({...stop,id:row.id,amount:[600,800,0,0][i]}));
const times=[{id:one.id,from:null,move:10,stay:15,back:10},{id:two.id,from:one.id,move:8,stay:12,back:15}];
test("try each possible last stop with one return and one reserve, and keep all v1 records",()=>{
  const note={...initial(),stops:[one,two],items:[item]};
  const before=JSON.stringify(note);
  assert.deepEqual(timePlan(note.stops,ids,times,60,5,1500),{lastFit:1,rows:[
    {arrival:10,leave:25,need:40,spare:20,spent:600,left:900},
    {arrival:33,leave:45,need:65,spare:-5,spent:1400,left:100}]});
  for(const [minutes,cap,count] of [[40,600,1],[39,1500,0],[65,1400,2],[65,1399,1],[90,599,0]]){
    assert.equal(timePlan(note.stops,ids,times,minutes,5,cap).lastFit,count);
  }
  assert.deepEqual(timePlan([],ids,[],45,0,0),{lastFit:0,rows:[]});
  assert.equal(JSON.stringify(roundTrip(note)),before);
  assert.throws(()=>roundTrip({...note,times}));
  assert.throws(()=>roundTrip({...note,stops:[{...one,back:5}]}));
});
test("a later shop can be closer to the station so an early time overrun is not final",()=>{
  const result=timePlan([one,two],ids,[{...times[0],back:70},{...times[1],back:0}],45,0,1400);
  assert.equal(result.rows[0].spare,-50);
  assert.equal(result.lastFit,2);
  assert.equal(result.rows[1].spare,0);
});
test("time input follows the shop, but a changed predecessor clears only its travel leg",()=>{
  const before=[...times,{id:three.id,from:two.id,move:4,stay:15,back:30},
    {id:four.id,from:three.id,move:0,stay:8,back:0}];
  const moved=alignLegs([two,one,three,four],before);
  assert.deepEqual(moved.map(x=>x.move),["","","",0]);
  assert.deepEqual(moved.map(x=>x.stay),[12,15,15,8]);
  assert.deepEqual(moved.map(x=>x.back),[15,10,30,0]);
  assert.deepEqual(alignLegs([one,two],before),times);
  assert.deepEqual(alignLegs([two],[]),[{id:two.id,from:null,move:"",stay:"",back:""}]);
  assert.equal(before[0].move,10);
});
test("time plans reject gaps, negative or partial numbers, unknown ids and misaligned order",()=>{
  for(const bad of [{move:""},{move:-1},{move:1441},{move:NaN},{stay:0},{back:0.5},{back:null},
    {id:two.id},{from:"stale"},{unrelated:1}]){
    assert.throws(()=>timePlan([one],ids,[{...times[0],...bad}],90,0,1500));
  }
  assert.throws(()=>timePlan([one,two],ids,[times[0]],90,0,1500));
  assert.throws(()=>timePlan([two,one],ids,times,90,0,1500));
  for(const args of [[0,0,1500],[41,-1,1],[1441,5,0],[20,0,1000000]]){
    assert.throws(()=>timePlan([one,two],ids,times,...args));
  }
  const html=toolsPage(view,"https://example.invalid/");
  assert.match(html,/id="return-plan"/);
  assert.match(html,/時間は端末保存・JSONの対象外/);
  assert.match(html,/予備5＝65分/);
  assert.doesNotMatch(html,/geolocation|href="geo:|<form/);
});
test("return-trip and cap results match independent prefix sums for varied routes",()=>{
  for(let k=1;k<=500;k++){
    const stops=view.rows.slice(0,1+k%view.rows.length).map((r,i)=>({...one,id:r.id,amount:(i+17*k)%350}));
    const legs=alignLegs(stops,[]).map((row,i)=>({...row,move:(13*k+5*i)%32,stay:1+(i*k)%16,back:(15*i+k)%100}));
    const limit=1+7*k%480,reserve=k%23,cap=53*k%2100;
    const result=timePlan(stops,ids,legs,limit,reserve,cap);
    let lastFit=0;
    result.rows.forEach((r,i)=>{
      const need=legs.slice(0,i+1).reduce((n,t)=>n+t.move+t.stay,0)+legs[i].back+reserve;
      const spent=stops.slice(0,i+1).reduce((n,s)=>n+s.amount,0);
      assert.equal(r.spare,limit-need);assert.equal(r.left,cap-spent);
      if(need<=limit&&spent<=cap)lastFit=i+1;
    });
    assert.equal(result.lastFit,lastFit);
  }
});
test("case width includes gaps between pieces only, even at the boundaries",()=>{
  const {displayRow}=require("../tools-core.js");
  assert.deepEqual(displayRow(300,50,10,6),{capacity:5,used:290,needed:350});
  assert.deepEqual(displayRow(50,50,9999,1),{capacity:1,used:50,needed:50});
  assert.deepEqual(displayRow(49,50,1,0),{capacity:0,used:0,needed:0});
  for(const w of [1,49,50,290,300,9999])for(const p of [1,50,62,9999])for(const g of [0,10,9999]){
    const {capacity,used,needed}=displayRow(w,p,g,2999700);
    assert.ok(used<=w&&w<(capacity+1)*p+capacity*g);
    assert.ok(Number.isSafeInteger(needed));
  }
  for(const bad of [[1,0,1,1],[0,1,1,1],[20,3,-1,1],[1,1,0,1.5],[10000,1,1,1]]){
    assert.throws(()=>displayRow(...bad));
  }
});
test("a non-persistent case estimate uses the full note without changing v1",()=>{
  const note={...initial(),items:[item,{...item,name:"緑",owned:2,extra:0}]};
  const before=JSON.stringify(note);
  const sum=collection(note.items);
  assert.equal(require("../tools-core.js").displayRow(300,50,10,sum.owned-sum.extra).needed,170);
  assert.equal(JSON.stringify(roundTrip(note)),before);
  assert.throws(()=>roundTrip({...note,width:300}));
  const html=toolsPage(view,"https://example.invalid/");
  assert.match(html,/id="case-width"/);
  assert.match(html,/href="\/guide#storage"/);
  assert.match(html,/寸法は保存されません/);
});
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
