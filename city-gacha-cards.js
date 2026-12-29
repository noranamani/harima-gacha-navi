"use strict";
/* Region pages contain pre-generated cards; attach the same store-specific
 * factual product names when the approved link history has additions.
 */
(async()=>{
  if(!window.HARIMA_GACHA_CARDS)return;
  const cards=document.querySelectorAll(".card[data-store-name]");
  for(const card of cards){
    const url=window.HARIMA_REGIONAL?.url(card.dataset.storeName),links=card.querySelector(".links");
    if(!links||!url||!window.HARIMA_GACHA_CARDS.safeInventoryUrl(url)||
       [...links.querySelectorAll("a")].some(a=>a.href===url))continue;
    const a=document.createElement("a");
    a.href=url;a.textContent="公式商品一覧を見る";a.target="_blank";a.rel="noopener noreferrer";
    links.append(a);
  }
  try{
    const response=await fetch("../../data/product-links-history.json",{cache:"no-store"});
    if(!response.ok)return;
    const history=await response.json();
    const api=window.HARIMA_GACHA_CARDS;
    const shops=new Map();
    for(const card of cards){
      const links=[...card.querySelectorAll(".links a[href]")].filter(a=>api.safeInventoryUrl(a.href));
      if(links.length===1)shops.set(card.dataset.storeName,links[0].href);
    }
    window.HARIMA_REGIONAL?.include(shops);
    const entries=api.byStore(history,Date.now(),shops);
    for(const card of cards){
      const name=card.dataset.storeName;
      api.attach(card,entries.get(name)||[],document);
    }
  }catch{
    // A missing history must not prevent a city page from displaying stores.
  }
})();
