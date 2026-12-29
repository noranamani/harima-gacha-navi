"use strict";
/* Region pages contain pre-generated cards; attach the same store-specific
 * factual product names when the approved link history has additions.
 */
(async()=>{
  if(!window.HARIMA_GACHA_CARDS)return;
  try{
    const response=await fetch("../../data/product-links-history.json",{cache:"no-store"});
    if(!response.ok)return;
    const history=await response.json();
    const api=window.HARIMA_GACHA_CARDS;
    const cards=document.querySelectorAll(".card[data-store-name]");
    const shops=new Map();
    for(const card of cards){
      const links=[...card.querySelectorAll(".links a[href]")].filter(a=>api.safeInventoryUrl(a.href));
      if(links.length===1)shops.set(card.dataset.storeName,links[0].href);
    }
    window.HARIMA_COUNTS?.include(shops);
    const entries=api.byStore(history,Date.now(),shops);
    window.HARIMA_COUNTS?.labels(entries);
    for(const card of cards){
      const name=card.dataset.storeName;
      api.attach(card,entries.get(name)||[],document);
    }
  }catch{
    // A missing history must not prevent a city page from displaying stores.
  }
})();
