"use strict";
(function(root){
  const MAX_ITEMS=300,MAX_FILE=524288;
  const ensure=(condition,message="このツールの保存ファイルを選んでください。")=>{
    if(!condition)throw Error(message);
  };
  function integer(v,min,max){
    ensure(Number.isSafeInteger(v)&&v>=min&&v<=max,"数値の範囲を確認してください。");
    return v;
  }
  function number(s,min=0,max=999999){
    const raw=String(s).trim().replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248));
    ensure(/^[0-9]{1,9}$/.test(raw),"空欄を埋め、整数を入力してください。");
    return integer(Number(raw),min,max);
  }
  function fields(o,...keys){
    ensure(o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&
      keys.every(k=>Object.prototype.hasOwnProperty.call(o,k)));
  }
  function initial(){
    return {version:1,cap:1500,people:1,rates:[300,400,500],turns:[0,0,0],stops:[],items:[]};
  }
  function budget(b){
    const cap=integer(b.cap,0,999999),people=integer(b.people,1,99);
    ensure(Array.isArray(b.rates)&&Array.isArray(b.turns)&&b.rates.length===3&&b.turns.length===3);
    const unit=integer(b.rates[0],1,99999);
    const costs=[0,1,2].map(i=>integer(b.rates[i],1,99999)*integer(b.turns[i],0,9999));
    const total=costs.reduce((sum,n)=>sum+n,0),each=Math.floor(cap/people);
    return {count:Math.floor(cap/unit),left:cap%unit,each,shared:cap%people,
      eachCount:Math.floor(each/unit),eachLeft:each%unit,costs,total,balance:cap-total};
  }
  function itinerary(stops,ids){
    ensure(Array.isArray(stops)&&stops.length<=ids.size);
    const seen=new Set();
    let total=0;
    for(const s of stops){
      fields(s,"id","amount","checks");
      ensure(ids.has(s.id)&&!seen.has(s.id),"店舗の重複または現在の掲載店にない店舗があります。");
      seen.add(s.id);
      total+=integer(s.amount,0,999999);
      ensure(Array.isArray(s.checks)&&s.checks.length===3&&s.checks.every(x=>typeof x==="boolean"));
    }
    return total;
  }
  // Preserve the visitor's order. Each return is a separate option, not an
  // extra leg on the way to the next shop. Never assume equal return times.
  function timePlan(stops,ids,legs,minutes,reserve,cap){
    itinerary(stops,ids);
    integer(minutes,1,1440);integer(reserve,0,1440);integer(cap,0,999999);
    ensure(Array.isArray(legs)&&legs.length===stops.length,"各店の移動と滞在を入力してください。");
    let spent=0,elapsed=0,lastFit=0;
    const rows=stops.map((stop,i)=>{
      const leg=legs[i];
      fields(leg,"id","from","move","stay","back");
      ensure(leg.id===stop.id&&leg.from===(i?stops[i-1].id:null),"順番に合わせて移動時間を確認してください。");
      const arrival=elapsed+integer(leg.move,0,1440);
      elapsed=arrival+integer(leg.stay,1,1440);
      const need=elapsed+integer(leg.back,0,1440)+reserve;
      spent+=stop.amount;
      const spare=minutes-need,left=cap-spent;
      if(spare>=0&&left>=0)lastFit=i+1;
      return {arrival,leave:elapsed,need,spare,spent,left};
    });
    return {lastFit,rows};
  }
  // Transient input only. Dropped shops never return with old values.
  function alignLegs(stops,before){
    return stops.map((stop,i)=>{
      const from=i?stops[i-1].id:null;
      const row=before.find(x=>x.id===stop.id);
      return {id:stop.id,from,move:row?.from===from?row.move:"",stay:row?.stay??"",back:row?.back??""};
    });
  }
  function collection(items){
    ensure(Array.isArray(items)&&items.length<=MAX_ITEMS,"記録できるのは300件までです。");
    const seen=new Set();
    const sum={wish:0,owned:0,extra:0,yen:0};
    for(const row of items){
      fields(row,"name","wish","owned","extra","yen");
      const {name,wish,owned,extra,yen}=row;
      ensure(typeof name==="string"&&name.length<=60&&!!name.trim()&&name.trim()===name&&
        !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/.test(name),"品名は空白だけにせず、60文字以内で入力してください。");
      const key=name.normalize("NFKC").toLowerCase();
      ensure(!seen.has(key),"同じ品名は一覧の「編集」でまとめてください。");
      seen.add(key);
      ensure(typeof wish==="boolean");
      integer(owned,0,9999);integer(extra,0,9999);integer(yen,0,99999999);
      ensure(extra<=owned,"重複の数は持っている数に含めてください。");
      ensure(wish||owned>0||yen>0,"欲しいものにチェックするか、持っている数か支払額を入力してください。");
      sum.wish+=Number(wish);sum.owned+=owned;sum.extra+=extra;sum.yen+=yen;
    }
    return sum;
  }
  // One row, with space only between adjacent pieces. Edge margins are
  // already excluded from the usable width. Dimensions are whole mm.
  function displayRow(width,piece,gap,count){
    integer(width,1,9999);integer(piece,1,9999);integer(gap,0,9999);
    integer(count,0,MAX_ITEMS*9999);
    const capacity=Math.floor((width+gap)/(piece+gap));
    const span=n=>n*piece+Math.max(0,n-1)*gap;
    return {capacity,used:span(capacity),needed:span(count)};
  }
  function parse(text,ids){
    ensure(typeof text==="string"&&text.length<=MAX_FILE);
    let v;
    try{v=JSON.parse(text);}catch{throw Error("JSONを読み取れませんでした。元のファイルを確認してください。");}
    fields(v,"version","cap","people","rates","turns","stops","items");
    ensure(v.version===1);
    budget(v);itinerary(v.stops,ids);collection(v.items);
    return v;
  }
  const api={MAX_ITEMS,MAX_FILE,initial,number,budget,itinerary,timePlan,alignLegs,collection,displayRow,parse};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.HARIMA_TOOLS=api;
})(typeof window==="undefined"?null:window);
