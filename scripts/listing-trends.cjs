"use strict";
// One bucket per four hours, local midnight in Japan. Only successful,
// comparable samples enter the denominator. No product data is retained.
const hour=3600000,slot=t=>Math.floor((t+9*hour)/(4*hour));
function roll(previous,status,history,diff,shops){
  const checked=Date.parse(history.coverage?.checkedAt);
  if(!Number.isFinite(checked)||history.lastComparedAt!==diff.updatedAt)throw Error("TREND_SAMPLE");
  const before=previous?.through||0;
  if(checked<=before)return previous;
  const through=Math.max(checked,...shops.map(s=>s.countCheck?status.linkCounts?.stores?.[s.itemGuide]?.success||0:0));
  const start=Math.floor(slot(through)/6)*6-36;
  const rows={};
  const verified=new Set(history.coverage.verifiedStores);
  for(const s of shops){
    if(!s.inventory&&!s.countCheck)continue;
    const row=rows[s.id]=Object.fromEntries(Object.entries(previous?.rows?.[s.id]||{}).filter(([i])=>+i>=start));
    function record(time,count){
      if(time<=before||slot(time)<start||!Number.isSafeInteger(count)||count<0)return;
      const [checks,added]=row[slot(time)]||[0,0];
      row[slot(time)]=[checks+1,added+count];
    }
    if(s.inventory){
      const r=diff.stores.find(x=>x.name===s.name&&x.inventory===s.inventory);
      if(verified.has(s.name)&&r&&!r.initialBaseline)record(checked,r.addedCount);
    }else{
      const r=status.linkCounts?.stores?.[s.itemGuide];
      if(!status.linkCounts?.policy?.allow||r?.name!==s.name||r.status!=="OBSERVED"||
        r.success!==r.attempt||!(r.success-r.start>=24*hour))continue;
      const added=r.events.filter(e=>e.at===r.success).reduce((n,e)=>n+e.count,0);
      record(r.success,added);
    }
  }
  return {version:1,through,rows};
}
module.exports={roll};
