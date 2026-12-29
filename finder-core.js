"use strict";
(function(root){
  const fold=text=>String(text||"").normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
    .replace(/\s+/g,"");
  const key=store=>store.legacy?store.name:store.id;
  function index(part,byStore=new Map(),counts){
    if(part.version!==1||!part.stores?.length)throw Error("FINDER_PART");
    return part.stores.map(store=>{
      const area=part.areas[store.area],chain=part.chains[store.chain];
      if(!area||!chain||store.area.slice(0,2)!==part.pref.id)throw Error("FINDER_REGION");
      const terms=[part.pref.name,part.pref.region,area.name,area.district,chain,store.name,
        store.address,store.facility,store.category].map(fold);
      const products=store.inventory||store.countCheck?(byStore.get(store.name)||[]).map(item=>({item,term:fold(item.name)})):[];
      return {store,area,chain,terms,products,pref:part.pref.id,hasCount:!!(store.countCheck&&counts?.(store.name)?.count)};
    });
  }
  function select(entries,filters,isSaved=()=>false){
    const q=String(filters.q||"").slice(0,100).split(/[\s　]+/).filter(Boolean).map(fold);
    const found=[];
    for(const row of entries){
      const {store,area,pref,products}=row;
      if(filters.pref&&pref!==filters.pref||
         filters.area&&filters.area!==store.area&&filters.area!==area.parent||
         filters.district&&filters.district!==area.district||
         filters.chain&&filters.chain!==store.chain||
         filters.favorite&&!isSaved(key(store))||
         filters.mode==="social"&&!store.x&&!store.sharedX&&!store.brandX||
         filters.mode==="catalog"&&!store.inventory&&!store.itemGuide||
         filters.mode==="monitored"&&!store.inventory&&!store.countCheck||
         filters.mode==="directory"&&(store.inventory||store.countCheck))continue;
      const rest=filters.mode==="product"&&(!row.hasCount||products.length)?q:q.filter(word=>!row.terms.some(t=>t.includes(word)));
      const matched=rest.length?products.filter(p=>rest.every(w=>p.term.includes(w))):products;
      if((rest.length||filters.mode==="product"&&(!row.hasCount||products.length))&&!matched.length)continue;
      found.push({store,area,chain:row.chain,items:matched.map(m=>m.item)});
    }
    return found;
  }
  const api={fold,key,index,select};
  if(typeof module==="object"&&module.exports)module.exports=api;
  if(root)root.HARIMA_FINDER=api;
})(typeof window!=="undefined"?window:null);
