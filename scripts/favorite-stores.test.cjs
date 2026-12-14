"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");
const source=readFileSync(join(__dirname,"..","favorites.js"),"utf8");
const key="harima-gacha-favorites-v1";

function open(initial=null,{noRead=false,noWrite=false}={}){
  const events=[],listeners={};
  const state={value:initial,writes:0};
  const localStorage={
    getItem(k){
      assert.equal(k,key);
      if(noRead)throw Error("denied");
      return state.value;
    },
    setItem(k,v){
      assert.equal(k,key);
      if(noWrite)throw Error("quota");
      state.writes++;
      state.value=v;
    }
  };
  const window={
    HARIMA_STORES:[{name:"A"},{name:"B"},{name:"C"}],
    addEventListener:(name,fn)=>{listeners[name]=fn;}
  };
  const document={dispatchEvent:e=>events.push(e.type)};
  vm.runInNewContext(source,{window,localStorage,document,Event});
  return {favorites:window.HARIMA_FAVORITES,state,events,
    sync:(k=key,area=localStorage)=>listeners.storage({key:k,storageArea:area})};
}

test("The existing list is readable without writing or showing unavailable entries",()=>{
  const {favorites:f,state,events}=open('["A","A","old"]');
  assert.equal(f.count(),1);
  assert.equal(f.has("old"),false);
  assert.equal(f.toggle("unknown"),false);
  assert.equal(state.writes,0);
  assert.equal(f.toggle("B"),true);
  assert.deepEqual(JSON.parse(state.value),["A","old","B"]);
  assert.equal(open(state.value).favorites.count(),2);
  assert.equal(f.toggle("A"),false);
  assert.deepEqual(JSON.parse(state.value),["old","B"]);
  assert.deepEqual(events,["harima:favorites","harima:favorites"]);
});

test("Damaged or unexpected existing data is preserved and toggles work in memory",()=>{
  for(const bad of ["", "null", "{}", '["A",42]', '["A"']){
    const {favorites:f,state}=open(bad);
    assert.equal(f.persistent(),false);
    assert.equal(f.toggle("B"),true);
    assert.equal(f.count(),1);
    assert.equal(f.toggle("B"),false);
    assert.equal(state.writes,0);
    assert.equal(state.value,bad);
  }
});

test("Storage denial and quota errors never break store rendering or claim durable updates",()=>{
  for(const options of [{noRead:true},{noWrite:true}]){
    const {favorites:f,state,sync}=open('["C"]',options);
    assert.equal(f.toggle("A"),true);
    assert.equal(f.persistent(),false);
    sync();
    assert.equal(f.has("A"),true);
    assert.equal(state.value,'["C"]');
    assert.equal(state.writes,0);
  }
});

test("Another tab's changes are merged or refreshed without echoing a write",()=>{
  const {favorites:f,state,sync,events}=open('["C"]');
  state.value='["B","C"]';
  f.toggle("A");
  assert.deepEqual(JSON.parse(state.value),["B","C","A"]);
  state.value='["A"]';
  sync("different");
  sync(key,{});
  assert.equal(f.count(),3);
  sync();
  assert.equal(f.count(),1);
  assert.ok(events.includes("harima:favorites-sync"));
  state.value=null;
  sync(null);
  assert.equal(f.count(),0);
  assert.equal(state.writes,1);
});
