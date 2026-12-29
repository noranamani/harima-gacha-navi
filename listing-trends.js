"use strict";
(function(){
 const day=t=>Math.floor((t+32400000)/86400000);
 const label=d=>{
   const dt=new Date(d*86400000);
   return (dt.getUTCMonth()+1)+"/"+dt.getUTCDate()+"（"+"日月火水木金土"[dt.getUTCDay()]+"）";
 };
 const unit=()=>({checks:0,items:0,days:new Set(),stores:new Set()});
 function summarize(stats,shops,today){
   const areas=new Map(),dates=Array.from({length:7},unit),times=Array.from({length:6},unit),rows=[];
   for(const s of shops){
     const total=unit();
     for(const [key,counts] of Object.entries(stats.rows[s.id]||{})){
       const i=Number(key),d=Math.floor(i/6),index=d-today+6;
       if(index<0||index>6||!Number.isSafeInteger(i)||!Array.isArray(counts))continue;
       const [n,c]=counts;
       if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(c)||c<0)continue;
       if(!areas.has(s.area))areas.set(s.area,unit());
       for(const a of [total,areas.get(s.area),dates[index],times[i%6]]){
         a.checks+=n;a.items+=c;a.days.add(d);a.stores.add(s.id);
       }
     }
     if(total.checks)rows.push({...s,...total});
   }
   rows.sort((a,b)=>b.items-a.items||b.checks-a.checks);
   return {rows,dates,times,areas};
 }
 const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
 function table(label,entries){
   const max=Math.max(1,...entries.map(([,a])=>a.items));
   return '<table><thead><tr><th>'+label+'</th><th>新着</th><th>確認回数</th></tr></thead><tbody>'+
     entries.map(([name,a])=>'<tr><th scope="row">'+esc(name)+'</th>'+(a.checks?
      '<td>'+a.items+'件<meter aria-hidden="true" max="'+max+'" value="'+a.items+'"></meter></td><td>'+a.checks+'回</td>':
      '<td colspan="2">記録なし</td>')+'</tr>').join("")+'</tbody></table>';
 }
 function render(stats,shops,now){
   if(stats?.version!==1||!stats.rows||!Number.isSafeInteger(stats.through))throw Error("TREND_INVALID");
   const today=day(now),stamp=new Date(stats.through+32400000).toISOString();
   let html='<p>対象期間　'+label(today-6)+' 〜 '+label(today)+'<br>最終集計　'+stamp.slice(0,10)+' '+stamp.slice(11,16)+'（日本時間）</p>';
   if(day(stats.through)<today-6||stats.through>now)return '<p>対象期間の集計を確認できません。最新の公式一覧をご覧ください。</p>';
   for(const fast of [true,false]){
     const group=shops.filter(s=>s.fast===fast);
     if(!group.length)continue;
     const {rows,areas,dates,times}=summarize(stats,group,today);
     html+='<h3>'+(fast?'最短15分ごとに確認':'1時間以上あけて順番に確認')+' ・ '+rows.length+'店を集計</h3>';
     if(rows.length<group.length)html+='<p>初日の準備期間や比較記録がない店舗は集計外です（'+(group.length-rows.length)+'店）。</p>';
     if(!rows.length)continue;
     html+=table("店舗（確認日数）",rows.slice(0,3).map(r=>[r.name+"（"+r.days.size+"日）",r]));
     if(rows.length>3)html+='<details><summary>ほかの'+(rows.length-3)+'店も見る</summary>'+
       table("店舗（確認日数）",rows.slice(3).map(r=>[r.name+"（"+r.days.size+"日）",r]))+'</details>';
     html+='<details><summary>日ごと・時間帯別に比べる</summary>'+
       table("日付",dates.map((a,i)=>[label(today-6+i),a]))+
       table("検出時間帯",times.map((a,i)=>[i*4+"時〜"+(i*4+4)+"時前",a]))+'</details>'+
       '<details><summary>市区町別の内訳</summary>'+table("地域（店舗数）",
        [...areas].map(([area,a])=>[area+"（"+a.stores.size+"店）",a]))+'</details>';
   }
   return html;
 }
 if(typeof module==="object"&&module.exports){module.exports={render,summarize,day};return;}
 const dir=document.getElementById("trend-dir"),out=document.getElementById("trend-result");
 if(!dir||!out)return;
 const shops=JSON.parse(dir.textContent),snapshot=Number(out.dataset.through);
 if(day(snapshot)!==day(Date.now()))out.textContent="最新の集計を確認中です。";
 fetch("/data/page-status.json",{cache:"no-store"}).then(r=>r.json()).then(({trends})=>{
   if(trends&&trends.through>=snapshot)out.innerHTML=render(trends,shops,Date.now());
   else if(day(snapshot)!==day(Date.now()))throw Error("OLD");
 }).catch(()=>{
   if(day(snapshot)!==day(Date.now()))out.textContent="最新集計を取得できません。新着一覧から商品を探せます。";
 });
})();
