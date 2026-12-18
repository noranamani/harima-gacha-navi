"use strict";
(function(){
  const key="harima-gacha-favorites-v1";
  const valid=new Set((window.HARIMA_STORES||[]).map(s=>s.name));
  function read(){
    try {
      const raw=localStorage.getItem(key);
      if(raw===null)return new Set();
      const rows=JSON.parse(raw);
      if(Array.isArray(rows)&&rows.every(v=>typeof v==="string"))return new Set(rows);
    } catch(_) {}
    // Never replace an unreadable existing list with a newly created one.
    return null;
  }

  const initial=read();
  let saved=initial||new Set();
  let persistent=initial!==null;
  function toggle(name){
    if(!valid.has(name))return false;
    const desired=!saved.has(name);
    // Merge one change into the latest readable value. Keep unavailable
    // stores in storage without displaying or counting them in the UI.
    const latest=persistent?read():null;
    if(latest)saved=latest;
    else persistent=false;
    if(desired)saved.add(name);
    else saved.delete(name);
    if(persistent){
      try{localStorage.setItem(key,JSON.stringify([...saved]));}
      catch(_){persistent=false;}
    }
    document.dispatchEvent(new Event("harima:favorites"));
    return desired;
  }
  window.HARIMA_FAVORITES={
    // The finder loads one prefecture at a time. Never drop other saved keys.
    register:keys=>{for(const k of keys)if(typeof k==="string"&&k&&k.length<=250)valid.add(k);},
    has:name=>valid.has(name)&&saved.has(name),
    toggle,
    count:()=>[...valid].filter(name=>saved.has(name)).length,
    persistent:()=>persistent
  };
  window.addEventListener("storage",event=>{
    if(!persistent||(event.key!==key&&event.key!==null))return;
    try{if(event.storageArea!==localStorage)return;}catch(_){return;}
    const next=read();
    if(next)saved=next;
    else persistent=false;
    document.dispatchEvent(new Event("harima:favorites-sync"));
    document.dispatchEvent(new Event("harima:favorites"));
  });
})();
