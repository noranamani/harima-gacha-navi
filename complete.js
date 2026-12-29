"use strict";
(function(){
 function estimate(n,owned,unit,budget){
   if(![n,owned,unit,budget].every(Number.isSafeInteger)||n<1||n>100||owned<0||owned>n||
     unit<1||unit>99999||budget<0||budget>999999)return null;
   const draws=Math.floor(budget/unit),missing=n-owned;
   let mean=0,left=0;
   for(let m=1;m<=n;m++){mean+=n/m;if(m<=missing)left+=n/m;}
   const one=draws?1-(1-1/n)**draws:0;
   let all=0;
   if(!missing)all=1;
   else if(draws>=missing){
     // p[m] = completion from m missing types in the available draws.
     // Beyond 40*n the union bound on failure is <= 100*exp(-40).
     const p=new Float64Array(missing+1);
     p[0]=1;
     for(let i=1;i<=Math.min(draws,40*n);i++)
       for(let m=Math.min(i,missing);m>0;m--)p[m]+=(p[m-1]-p[m])*m/n;
     all=p[missing];
   }
   return {draws,one,all,mean,left,missing};
 }
 if(typeof module==="object"&&module.exports){module.exports={estimate};return;}
 const get=id=>document.getElementById(id),root=get("complete-fields");
 if(!root)return;
 const read=id=>{
   const v=get(id).value.normalize("NFKC").trim();
   return /^\d+$/.test(v)?Number(v):NaN;
 };
 const pct=(p,certain)=>certain?"100%":p>.99995?"99.99%超":p>0&&p<.0001?"0.01%未満":(100*p).toFixed(2)+"%";
 const yen=x=>Math.round(x).toLocaleString("ja-JP")+"円";
 function update(){
   const n=read("types"),cost=read("price"),a=estimate(n,read("owned"),cost,read("limit")),out=get("odds");
   if(!a){out.textContent="全1〜100種、所持は0〜全種類数、単価は1円以上、予算は0円以上の整数で入力してください。";return;}
   const {draws,one,all,mean,left,missing}=a;
   const lines=["予算内で最大"+draws.toLocaleString("ja-JP")+"回 ・ 残り"+missing+"種類",
     missing?"全種そろう確率　"+pct(all,n===1&&draws>0):"すでに全種そろっています。",
     "指定の1種類が1回以上出る確率　"+pct(one,n===1&&draws>0),
     "今から全種そろうまでの平均　約"+left.toFixed(1)+"回（約"+yen(left*cost)+"）",
     "ゼロからの平均　約"+mean.toFixed(1)+"回（約"+yen(mean*cost)+"）"];
   if(draws<missing)lines.push("回せる回数が残りの種類数を下回ります。今回は欲しい1種類に絞る方法もあります。");
   out.replaceChildren(...lines.map((t,i)=>{const p=document.createElement(i===1?"strong":"p");p.textContent=t;return p;}));
 }
 root.hidden=false;
 root.addEventListener("input",update);
 get("use-budget").addEventListener("click",()=>{
   get("limit").value=get("cap").value;get("price").value=get("unit0").value;update();
 });
 update();
})();
