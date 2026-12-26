"use strict";
(function(){
  const rows=window.HARIMA_COUNT_ROWS;
  const hour=3600000;
  const time=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",month:"numeric",day:"numeric",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const status=fetch("/data/page-status.json",{cache:"no-cache",credentials:"omit"})
    .then(r=>r.ok?r.json():null).catch(()=>null);
  const data=new Map();
  let feed,timer;
  function get(name){return data.get(name);}
  function paint(box,name,showLink=true){
    const entry=get(name);
    if(!entry)return;
    let p=box.querySelector(".listing-status");
    if(!p){
      p=document.createElement("p");p.className="listing-status";
      box.append(p);
    }
    p.replaceChildren(entry.text);
    p.classList.toggle("listing-new",!!entry.count);
    if(showLink){
      const a=document.createElement("a");
      a.href=entry.url;a.textContent="公式商品一覧を見る";a.target="_blank";a.rel="noopener noreferrer";
      p.append(document.createElement("br"),a);
    }
  }
  function refresh(){
    clearTimeout(timer);
    const now=Date.now();
    let next=Infinity,ready=0;
    for(const {url,name} of rows){
      const state=feed?.stores?.[url];
      let text="新規掲載の件数は未確認です。",count=0,latest=0;
      if(state?.name===name&&feed.policy?.allow===true&&state.status==="OBSERVED"&&
         state.start<=state.success&&state.success<=now&&now-state.success<3*hour){
        next=Math.min(next,state.success+3*hour);
        if(state.success-state.start<24*hour)text="初回の比較データを収集中です。";
        else{
          ready++;
          for(const e of Array.isArray(state.events)?state.events:[]){
            if(!Number.isSafeInteger(e.at)||e.at<state.start+24*hour||e.at>state.success||
               now-e.at>=8*hour||!Number.isInteger(e.count)||e.count<1||e.count>60)continue;
            count+=e.count;latest=Math.max(latest,e.at);next=Math.min(next,e.at+8*hour);
          }
          text=count?"新規掲載候補 "+count+"件（直近8時間）・最終検出 "+time.format(latest):
            "新規掲載候補なし（直近8時間）・確認 "+time.format(state.success);
        }
      }
      data.set(name,{url,text,count,latest});
    }
    for(const box of document.querySelectorAll(".card[data-store-name]"))paint(box,box.dataset.storeName);
    const summary=document.getElementById("listing-counts");
    if(summary){
      summary.replaceChildren();
      const recent=rows.filter(s=>get(s.name).count).sort((a,b)=>get(b.name).latest-get(a.name).latest);
      for(const {name} of recent){
        const box=document.createElement("div"),label=document.createElement("strong");
        label.textContent=name;box.append(label);paint(box,name);summary.append(box);
      }
      const note=document.createElement("p");
      note.textContent=(ready&&!recent.length?"確認済みの店舗では新規掲載候補はありません。":"")+
        "比較済み "+ready+"店、準備中・未確認 "+(rows.length-ready)+"店。";
      summary.append(note);
    }
    document.dispatchEvent(new Event("harima:counts"));
    if(Number.isFinite(next))timer=setTimeout(refresh,next-now+1);
  }
  window.HARIMA_COUNTS={get,paint,status};
  document.addEventListener("DOMContentLoaded",async()=>{
    feed=(await status)?.linkCounts;refresh();
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  });
})();
