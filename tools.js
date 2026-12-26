"use strict";
(function(){
  const core=window.HARIMA_TOOLS;
  if(!core)return;
  const $=id=>document.getElementById(id);
  const options=[...$("shop").options].filter(o=>o.value);
  const shops=new Map(options.map(o=>[o.value,o])),ids=new Set(shops.keys());
  const key="harima-outing-v1";
  const yen=n=>n.toLocaleString("ja-JP")+"円";
  const value=(input,min=0,max=999999)=>core.number(input.value,min,max);
  const node=(tag,label,cls="")=>{
    const el=document.createElement(tag);
    el.textContent=label;el.className=cls;
    return el;
  };
  const action=(label,fn,context)=>{
    const b=node("button",label,"light");
    b.type="button";b.setAttribute("aria-label",context+"を"+label);
    b.addEventListener("click",fn);return b;
  };
  const event=type=>{
    // Enumerated feature names only. Never pass text, amounts, store IDs or files.
    if(!["budget","plan","collection"].includes(type))return;
    try{window.gtag?.("event","gacha_tool_use",{tool_type:type});}catch{}
  };
  const stars=window.HARIMA_FAVORITES;
  stars?.register(options.map(o=>o.dataset.key));
  let state=core.initial(),saved=null,readable=false,invalid=false,dirty=false,editing=-1,pending=false;
  let saving=false,measured=false;
  function message(s,error=false){
    $("persistence").parentElement.classList.remove("pristine");
    $("persistence").textContent=s;
    $("persistence").classList.toggle("problem",error);
  }
  function change(){
    dirty=true;
    message(readable&&!invalid?"変更は未保存です":"端末保存は利用できません。JSONで保存できます。",invalid||!readable);
  }
  function balance(el,total,left){
    el.classList.toggle("problem",left<0);
    el.textContent=total+(left<0?"　上限を"+yen(-left)+"超えています。配分を減らしてください。":"　残り "+yen(left));
  }
  // Private day-of estimates. Never attach these values to the saved note.
  const timeUI=Boolean($("time-ui")&&core.timePlan&&core.alignLegs);
  let legs=[],outputs=[];
  function timeResult(){
    if(!timeUI||!legs.length)return;
    const answer=$("time-answer");
    for(const field of outputs)field.textContent="";
    let invalid=false,missing=false;
    function minutes(input,min){
      const empty=!input.value.trim();
      let n;
      try{n=value(input,min,1440);}catch{
        if(empty)missing=true;
        else invalid=true;
      }
      input.setAttribute("aria-invalid",String(!empty&&n===undefined));
      return n;
    }
    const limit=minutes($("time-limit"),1),reserve=minutes($("time-reserve"),0);
    const values=legs.map((leg,i)=>({id:leg.id,from:leg.from,
      move:minutes($("time-move-"+i),0),stay:minutes($("time-stay-"+i),1),back:minutes($("time-back-"+i),0)}));
    answer.classList.toggle("problem",invalid);
    if(invalid||missing){
      answer.textContent=invalid?"時間は0〜1440分の整数で、使える時間と滞在は1分以上で入力してください。":
        "使える時間、予備、各店の3つの時間を入力してください。空欄は0分に換算しません。";
      return;
    }
    let result;
    try{result=core.timePlan(state.stops,ids,values,limit,reserve,value($("cap")));}
    catch{
      answer.textContent="予算の上限と各店の配分、訪問順を確認してください。";
      answer.classList.add("problem");return;
    }
    result.rows.forEach((row,i)=>{
      const spare=row.spare===0?"ちょうど":row.spare<0?-row.spare+"分超過":row.spare+"分余り";
      outputs[i].textContent="出発から"+row.arrival+"分で到着、"+row.leave+"分で退店。\n"+
        "ここで帰ると "+row.need+"分（"+spare+"・予備込み）\n配分計 "+yen(row.spent)+
        (row.left<0?"（"+yen(-row.left)+"超過）":"（残り "+yen(row.left)+"）");
      outputs[i].classList.toggle("problem",row.spare<0||row.left<0);
    });
    const n=result.lastFit;
    answer.classList.toggle("problem",!n);
    answer.textContent=n?"この順で時間と予算に収まるのは最大"+n+"店。「"+shops.get(legs[n-1].id).text+
      "」から帰ると、予備を除いて残り"+result.rows[n-1].spare+"分、予算は残り"+yen(result.rows[n-1].left)+"です。":
      "この順では時間と配分の両方に収まる案がありません。行き先を減らすか、順番や配分を調整してください。";
  }
  function drawTimes(reset=false){
    if(!timeUI)return;
    if(reset){
      $("time-limit").value="";$("time-reserve").value="";
      legs=[];
    }
    const list=$("time-legs");
    list.replaceChildren();
    legs=core.alignLegs(state.stops,legs);outputs=[];
    $("time-none").hidden=!!legs.length;
    $("time-inputs").hidden=!legs.length;
    $("time-answer").textContent="";
    legs.forEach((leg,i)=>{
      const li=node("li","","time-card"),title=(i+1)+"店目　"+shops.get(leg.id).text;
      const row=node("div","","time-row");
      li.append(node("h4",title),node("p",i?"直前の店　"+shops.get(leg.from).text:"出発地から1店目へ","hint"));
      for(const [field,label] of [["move","移動"],["stay","滞在"],["back","帰路"]]){
        const wrap=node("label",label+"（分）"),input=document.createElement("input");
        input.id="time-"+field+"-"+i;input.value=leg[field];
        input.inputMode="numeric";input.autocomplete="off";
        input.setAttribute("aria-label",title+"の"+label+"（分）");
        input.addEventListener("input",()=>{leg[field]=input.value;timeResult();});
        wrap.append(input);row.append(wrap);
      }
      const out=node("p","","time-quote");
      outputs.push(out);li.append(row,out);list.append(li);
    });
    $("time-ui").hidden=false;
  }
  if(timeUI){
    for(const id of ["time-limit","time-reserve"])$(id).addEventListener("input",timeResult);
    $("time-clear").addEventListener("click",()=>{drawTimes(true);timeResult();$("time-limit").focus();});
  }
  function planTotal(){
    const target=$("plan-result");
    try{
      const sum=core.itinerary(state.stops,ids),cap=value($("cap"));
      balance(target,state.stops.length+"店に配分 "+yen(sum),cap-sum);
    }catch{
      target.classList.add("problem");
      target.textContent="上限と店ごとの配分は0〜999999円の整数で入力してください。";
    }
    timeResult();
  }
  function calculate(){
    const result=$("budget-result");
    for(let i=0;i<3;i++)$("cost"+i).textContent="—";
    try{
      const next={cap:value($("cap")),people:value($("people"),1,99),
        rates:[0,1,2].map(i=>value($("unit"+i),1,99999)),
        turns:[0,1,2].map(i=>value($("turn"+i),0,9999))};
      const r=core.budget(next);
      Object.assign(state,next);
      r.costs.forEach((n,i)=>$("cost"+i).textContent=yen(n));
      const line=node("p","");
      balance(line,"組み合わせ計 "+yen(r.total),r.balance);
      result.replaceChildren(node("strong","基準単価なら最大 "+r.count+"回　残り "+yen(r.left)),
        node("p","1人 "+yen(r.each)+"ずつで各"+r.eachCount+"回・各"+yen(r.eachLeft)+"残り。分ける前の端数 "+yen(r.shared)+"。"),line);
      result.classList.remove("problem");
      return true;
    }catch{
      result.classList.add("problem");
      result.textContent="上限は0〜999999円、人数は1〜99人、単価は1〜99999円、回数は0〜9999の整数で入力してください。";
      return false;
    }finally{planTotal();}
  }
  const external=(url,label)=>{
    const a=node("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;
  };
  function renderStops(focus,resetTimes=false){
    const list=$("trip");
    list.replaceChildren();
    if(!state.stops.length)list.append(node("li","まだお店がありません。まず候補を1店選びましょう。","hint"));
    state.stops.forEach((s,index)=>{
      const o=shops.get(s.id),d=o.dataset;
      const li=node("li","","kit-card"),title=node("h3",(index+1)+"　"+o.text);
      title.tabIndex=-1;
      const links=node("div","","kit-sources");
      if(d.official)links.append(external(d.official,"店舗・施設案内"));
      if(d.catalog)links.append(external(d.catalog,"公式商品一覧"));
      if(!d.official)links.append(node("p","店舗サイトへの案内は保留中です。館内案内でご確認ください。"));
      const label=node("label","この店の上限（円）");
      const input=document.createElement("input");
      input.inputMode="numeric";input.maxLength=6;input.autocomplete="off";input.value=s.amount??"";
      input.setAttribute("aria-label",o.text+"の上限（円）");
      input.addEventListener("input",()=>{
        try{s.amount=value(input);}catch{s.amount=null;}
        planTotal();change();
      });
      label.append(input);
      li.append(title,node("p",d.area+" · "+d.chain+"　"+d.place),
        node("p",(d.scale||"規模未掲載")+" / "+(d.watched==="yes"?"新着チェック対象":d.watched==="count"?"新規掲載の件数を確認":"新着チェック対象外"),"hint"),links,label);
      ["営業日・時間を確認","売場・交通手段を確認","商品・支払い方法を確認"].forEach((text,i)=>{
        const check=node("label","","check"),box=document.createElement("input");
        box.type="checkbox";box.checked=s.checks[i];
        box.addEventListener("change",()=>{s.checks[i]=box.checked;change();});
        check.append(box,text);li.append(check);
      });
      const actions=node("div","","kit-actions");
      const move=delta=>{
        state.stops.splice(index,1);
        state.stops.splice(index+delta,0,s);
        change();renderStops(s.id);
      };
      if(index>0)actions.append(action("前へ",()=>move(-1),o.text));
      if(index<state.stops.length-1)actions.append(action("後へ",()=>move(1),o.text));
      actions.append(action("外す",()=>{
        if(!confirm(o.text+"を訪問リストから外しますか？"))return;
        state.stops.splice(index,1);
        change();renderStops();$("shop").focus();
      },o.text));
      li.append(actions);list.append(li);
      if(s.id===focus)title.focus();
    });
    drawTimes(resetTimes);
    planTotal();
  }
  function addShops(selected){
    let added=0;
    for(const o of selected){
      if(!shops.has(o.value)||state.stops.some(s=>s.id===o.value))continue;
      state.stops.push({id:o.value,amount:0,checks:[false,false,false]});added++;
    }
    $("plan-state").textContent=added?added+"店を追加しました。":selected.length?
      "選んだお店は追加済みです。":"お店を選ぶか、店舗検索で☆を付けてください。";
    if(added){change();renderStops();event("plan");}
  }
  $("shop").addEventListener("change",()=>{
    const o=shops.get($("shop").value);
    $("shop-preview").textContent=o?o.dataset.area+"　"+o.text+" ／ "+o.dataset.place:"";
  });
  $("add-shop").addEventListener("click",()=>addShops(options.filter(o=>o.selected)));
  $("from-stars").addEventListener("click",()=>{
    if(!stars?.persistent()){
      $("plan-state").textContent="お気に入りを読み取れません。お店を直接選択してください。";return;
    }
    addShops(options.filter(o=>stars.has(o.dataset.key)));
  });
  function edit(i){
    editing=i;pending=false;
    const r=state.items[i]||{name:"",wish:true,owned:0,extra:0,yen:0};
    $("item-name").value=r.name;$("wish").checked=r.wish;
    for(const id of ["owned","extra","yen"])$(id).value=r[id];
    $("add-item").textContent=i<0?"記録に追加":"編集を反映";
    $("cancel-edit").hidden=i<0;
    $("cancel-edit").textContent="編集をやめる";
    $("item-state").textContent=i<0?"":"編集中です。編集を反映してから次の記録に移ってください。";
    if(i>=0)$("item-name").focus();
  }
  // The dimensions are a scratch calculation, separate from the saved note.
  const dimensions=$("case-fields");
  function updateWidth(sum){
    if(!dimensions||!core.displayRow)return;
    const result=$("case-result"),count=sum.owned-sum.extra;
    try{
      const row=core.displayRow(value($("case-inner"),1,9999),value($("case-piece"),1,9999),
        value($("case-gap"),0,9999),count);
      const fit=row.capacity?"横一列に"+row.capacity+"個（使用幅 "+row.used+"mm）。":"1個の幅が内幅を超えます。";
      result.textContent=fit+(count?" 重複を除く"+count+"個を同じ幅で一列に並べるには"+row.needed+"mm必要です。":"");
      result.classList.remove("problem");
    }catch{
      result.textContent="内幅と1個の幅は1〜9999、間隔は0〜9999の整数で入力してください。";
      result.classList.add("problem");
    }
  }
  if(dimensions&&core.displayRow){
    dimensions.hidden=false;
    dimensions.addEventListener("input",()=>updateWidth(core.collection(state.items)));
  }
  function renderItems(){
    const sum=core.collection(state.items),list=$("items"),show=$("show-items").value;
    updateWidth(sum);
    $("totals").textContent="全"+state.items.length+"件　欲しい "+sum.wish+"件　所有 "+sum.owned+
      "個（うち重複 "+sum.extra+"個）　支払合計 "+yen(sum.yen);
    list.replaceChildren();
    state.items.forEach((r,i)=>{
      if(show!=="all"&&!r[show])return;
      const li=node("li","","kit-card"),actions=node("div","","kit-actions");
      const blocked=()=>{
        if(editing<0&&!pending)return false;
        $("item-state").textContent="入力中の品名を確定するか、入力を取り消してください。";
        $("item-name").focus();return true;
      };
      actions.append(action("編集",()=>{if(!blocked())edit(i);},r.name),
        action("削除",()=>{
          if(blocked()||!confirm("「"+r.name+"」の記録を削除しますか？"))return;
          state.items.splice(i,1);renderItems();change();$("show-items").focus();
        },r.name));
      li.append(node("h3",r.name),node("p",(r.wish?"欲しい · ":"")+"所有 "+r.owned+"個（重複 "+r.extra+"個）"),
        node("p","支払 "+yen(r.yen)),actions);
      list.append(li);
    });
    if(!list.childElementCount)list.append(node("li","表示する記録がありません。","hint"));
  }
  $("show-items").addEventListener("change",renderItems);
  $("cancel-edit").addEventListener("click",()=>{edit(-1);$("item-name").focus();});
  for(const id of ["item-name","wish","owned","extra","yen"])$(id).addEventListener("input",()=>{
    pending=true;$("cancel-edit").hidden=false;
    $("cancel-edit").textContent=editing<0?"入力を取り消す":"編集をやめる";
    $("item-state").textContent="入力中です。追加または編集を確定してください。";
  });
  $("add-item").addEventListener("click",()=>{
    try{
      const next=state.items.slice();
      next[editing<0?next.length:editing]={name:$("item-name").value.trim(),wish:$("wish").checked,
        owned:value($("owned"),0,9999),extra:value($("extra"),0,9999),yen:value($("yen"),0,99999999)};
      core.collection(next);state.items=next;
      edit(-1);$("show-items").value="all";renderItems();change();event("collection");
      $("item-state").textContent="記録に反映しました。残す場合は端末に保存してください。";
    }catch(e){$("item-state").textContent=e.message;}
  });
  function display(){
    $("cap").value=state.cap;$("people").value=state.people;
    state.rates.forEach((n,i)=>{$("unit"+i).value=n;$("turn"+i).value=state.turns[i];});
    $("plan-state").textContent="";$("shop-preview").textContent="";$("shop").value="";$("show-items").value="all";
    edit(-1);renderItems();renderStops(null,true);calculate();
  }
  for(const f of $("budget").querySelectorAll("input"))f.addEventListener("input",()=>{
    if(calculate()&&!measured){event("budget");measured=true;}
    change();
  });
  function snapshot(){
    if(pending||editing>=0){$("item-name").focus();throw Error("品名の追加・編集を確定するか、取り消してください。");}
    if(!calculate())throw Error("予算の入力を確認してください。");
    const raw=JSON.stringify(state);
    core.parse(raw,ids);
    return raw;
  }
  async function write(erase){
    if(saving)return;
    if(!readable||invalid&&!erase){message("元の保存内容を保護しています。JSONで書き出してください。",true);return;}
    if(erase&&!confirm("端末の保存分と画面上のノートを消去します。元に戻せません。続けますか？"))return;
    saving=true;
    function commit(){
      if(localStorage.getItem(key)!==saved){
        message("他の画面で保存が変わりました。書き出してから再読み込みしてください。",true);return;
      }
      if(erase){
        localStorage.removeItem(key);
        saved=null;invalid=false;state=core.initial();dirty=false;$("upload").value="";display();
        message("ノートを消去しました。");
      }else{
        let raw;
        try{raw=snapshot();}catch(e){message(e.message,true);return;}
        localStorage.setItem(key,raw);
        saved=raw;dirty=false;message("このブラウザに保存しました。");
      }
    }
    try{
      if(navigator.locks)await navigator.locks.request(key,commit);
      else commit();
    }catch{message("保存領域が利用できません。JSONに書き出せます。",true);}
    finally{saving=false;}
  }
  for(const id of ["save","save-copy"])$(id).addEventListener("click",()=>write(false));
  $("erase").addEventListener("click",()=>write(true));
  window.addEventListener("storage",e=>{
    if(e.key===key||e.key===null)message("別の画面で保存が変わりました。未保存分を書き出して再読み込みしてください。",true);
  });
  window.addEventListener("beforeunload",e=>{
    if(!dirty&&!pending)return;
    e.preventDefault();e.returnValue=true;
  });
  $("download").addEventListener("click",()=>{
    let raw;
    try{raw=snapshot();}catch(e){message(e.message,true);return;}
    try{
      const a=document.createElement("a");
      const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      a.download="gacha-note.json";a.href=url;document.body.append(a);a.click();a.remove();
      message("JSONの保存先を確認してください。端末内の保存状態は変わりません。");
    }catch{message("書き出せませんでした。ブラウザの設定を確認してください。",true);}
  });
  $("restore").addEventListener("click",async()=>{
    const file=$("upload").files[0];
    if(!file||file.size>core.MAX_FILE){message("512 KBまでのJSONを選んでください。",true);return;}
    $("restore").disabled=true;
    try{
      let raw;
      try{raw=await file.text();}catch{throw Error("ファイルを開けませんでした。");}
      if(file!==$("upload").files[0])return;
      const next=core.parse(raw,ids);
      if(!confirm("訪問先 "+next.stops.length+"店、記録 "+next.items.length+"件、上限 "+yen(next.cap)+
        "。入力中の内容を含め、画面のノートを置き換えますか？ 端末の保存分は保存操作まで変わりません。"))return;
      state=next;display();change();$("upload").value="";
      message("読み込みました。内容を確認し、残したい場合は端末に保存してください。");
    }catch(e){message(e.message,true);}
    finally{$("restore").disabled=false;}
  });
  try{
    saved=localStorage.getItem(key);readable=true;
    if(saved!==null)state=core.parse(saved,ids);
    message(saved===null?"この画面だけで使用中":"前回の保存を読み込みました。チェック内容は出発前に再確認してください。");
    if(saved===null)$("persistence").parentElement.classList.add("pristine");
  }catch{
    invalid=readable;
    message(invalid?"保存済みノートを読み取れません。上書きはしません。":"端末保存は利用できません。JSONで保存できます。",true);
  }
  display();
  document.querySelectorAll("[data-kit]").forEach(el=>el.hidden=false);
  $("kit-fallback").hidden=true;
})();
