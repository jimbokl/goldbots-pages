"use strict";
const panel=document.getElementById('pair');
const fee=document.getElementById('cost');
const money=n=>(n<0?'−$':'$')+Math.abs(n).toFixed(2);
panel.innerHTML=['A','B'].map((tag,i)=>'<article><b>Bot '+tag+'</b><label>Net profit in USD<input type="number" step=".01" value="100" max="1000000000" min="-1000000000"></label><label>Completed trades<input type="number" min="1" max="10000000" step="1" value="'+(i?200:20)+'"></label><output aria-live="polite"></output><small></small></article>').join('');
function recalc(){
 document.getElementById('charge').textContent=money(+fee.value);
 for(const a of panel.children){
  const [profit,count]=a.querySelectorAll('input'),p=profit.valueAsNumber,n=count.valueAsNumber;
  const ok=Number.isFinite(p)&&n>0&&Number.isInteger(n)&&profit.validity.valid&&count.validity.valid;
  const total=p-n*Number(fee.value),out=a.querySelector('output');
  out.textContent=ok?money(total):'Check both inputs';
  out.className=total<0?'loss':'gain';
  a.querySelector('small').textContent=ok?(p>0?'Break-even at '+money(p/n)+' extra per trade':'No positive cost buffer'):'';
 }
}
document.getElementById('reset').onclick=()=>{for(const i of panel.querySelectorAll('input'))i.value=i.defaultValue;fee.value='0.5';recalc()};
panel.oninput=fee.oninput=recalc;recalc();
