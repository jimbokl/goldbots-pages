(()=>{"use strict";const Z=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}),V=new Intl.DateTimeFormat("en-US",{month:"short",timeZone:"UTC"}),m=h=>Z.format(h/100),b=h=>(h>0?"+":"")+m(h),W=h=>h>0?"ebGain":h<0?"ebLoss":"";function c(h,O,p,l){const E=document.createElement(O);return p&&(E.className=p),l!==void 0&&(E.textContent=l),h.append(E),E}function L(h,O,p){const l=document.createElementNS("http://www.w3.org/2000/svg",O);for(const[E,R]of Object.entries(p))l.setAttribute(E,R);return h.append(l),l}function N(h){const{name:O,month:p,initialCents:l,balances:E}=h||{};if(typeof O!="string"||!O.trim()||typeof p!="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p)||!Array.isArray(E)||!Number.isSafeInteger(l)||l<=0||E[0]!==l)return;const R=h.closedDays===!0,o=p.slice(0,4),a=new Date(p+"-01T00:00:00Z");if(a.setUTCMonth(a.getUTCMonth()+1,0),E.length<2||E.length>a.getUTCDate()+Number(R))return;const n=Array.from(E);if(!n.every(Number.isSafeInteger))return;const f=Math.min(...n);let u=0,S=0,A=0,t=0,i=0;for(let v=1;v<n.length;v++){n[v]>n[u]&&(u=v);const k=n[u]-n[v];k/n[u]>i&&(A=u,S=v,t=k,i=k/n[u])}if(!Number.isSafeInteger(n[u]-f))return;const T=V.format(a);return{name:O,start:l,values:n,peak:u,low:f,worst:S,priorPeak:A,drop:t,ratio:i,year:o,date:v=>R?v?T+" "+v:"Opening":T+" "+(v+1)}}function et(h,O){const{start:p,values:l,peak:E,low:R,date:o}=O,a=l[E],n=l.length-1,f=C=>100*C/n+"%",u=C=>(a===R?50:100*(a-C)/(a-R))+"%",S=c(h,"div","ebChart");S.setAttribute("aria-hidden","true");const A=c(S,"div","ebScale");c(A,"span","",m(a)),R!==a&&c(A,"span","",m(R));const t=c(S,"div","ebArea"),i=L(t,"svg",{width:"100%",height:"100%",focusable:"false"}),T=c(S,"div","ebDates");c(T,"span","",o(0)),c(T,"span","",o(n));for(const C of new Set([a,R,p]))L(i,"line",{class:C===p?"ebBase":"ebGrid",x1:0,x2:"100%",y1:u(C),y2:u(C)});const v=l.map((C,Q)=>{const z=L(i,"g",{class:W(C-p)});return L(z,"line",{x1:f(Q),x2:f(Q),y1:u(p),y2:u(C)}),L(z,"circle",{cx:f(Q),cy:u(C),r:2.5}),z}),k=L(i,"line",{class:"ebGuide",y1:0,y2:"100%"}),J=L(i,"circle",{class:"ebHead",r:6});function K(C){v.forEach((Q,z)=>Q.classList.toggle("ebFuture",z>C)),k.setAttribute("x1",f(C)),k.setAttribute("x2",f(C)),J.setAttribute("cx",f(C)),J.setAttribute("cy",u(l[C]))}return{area:t,svg:i,select:K}}function X(h,O){const p=N(O),l=document.createElement("div");if(l.className="eaBalance",h.replaceChildren(l),!p)return l.textContent="Daily balance history unavailable.",()=>l.remove();const{name:E,start:R,values:o,peak:a,worst:n,priorPeak:f,drop:u,ratio:S,date:A,year:t}=p,i=o.length-1,T=o[i]-R,v=new AbortController,k=(w,U,P)=>w.addEventListener(U,P,{signal:v.signal});l.setAttribute("role","group"),l.setAttribute("aria-label",E+" · Historical MT5 daily balance");const J=c(l,"div","ebTitle");c(J,"strong","","MT5 test · Daily balance"),c(J,"span","",E);const K=c(l,"div","ebReadout");K.setAttribute("aria-atomic","true"),K.setAttribute("aria-live","polite");const C=c(K,"strong","ebCurrent"),Q=c(K,"span","ebStamp"),z=c(K,"span"),y=et(l,p),nt=c(l,"div","ebControls");function _(w,U){const P=c(nt,"button","",w);return P.type="button",U&&P.setAttribute("aria-label",U),P}const lt=_("Play");lt.className="ebPlay";const x=c(nt,"input");x.type="range",x.setAttribute("aria-label","Daily balance by report date"),x.min=1,x.max=o.length;const M=_("First","First day · opening reference"),j=_("Worst","Worst daily balance drawdown · "+(n?A(n):"none"));j.disabled=!n;const I=_("End","End of available history"),ut=c(l,"div","ebStats");function rt(w,U,P,it){const tt=c(ut,"div");c(tt,"span","",w),c(tt,"strong",it,U),c(tt,"span","",P)}rt("Starting capital",m(R),A(0)),rt("Final net",b(T),A(i),W(T)),rt("Peak balance",m(o[a]),A(a));const ot=S*100;rt(O.closedDays?"Daily balance DD":"Max drawdown",ot>0&&ot<.01?"<0.01%":ot.toFixed(2)+"%",n?m(u)+" · "+A(n):"No decline",n?"ebLoss":"");const bt=n?"Worst shows the largest percentage drop from a daily peak ("+A(f)+" to "+A(n)+"). ":"";c(l,"div","ebNote","The dashed line marks the day 1 deposit. Days without updates carry forward the last balance. "+bt+"Intraday equity losses can be larger.");let q=i,st=null;function H(){st!==null&&(clearInterval(st),st=null,lt.textContent="Play",K.setAttribute("aria-live","polite"))}function at(w){q=Math.max(0,Math.min(w,i)),q===i&&H();const U=o[q]-o[Math.max(0,q-1)],P=A(q)+", "+t,it=m(o[q]),tt=q===0?"Opening reference":b(U)+" vs "+A(q-1);C.textContent=it,Q.textContent=P,z.textContent=tt,z.className=W(U),x.value=q+1,x.setAttribute("aria-valuetext",[P,it,tt].join(" · ")),y.select(q)}function Y(w){H(),at(w)}function dt(){if(st!==null)return H();K.setAttribute("aria-live","off"),q===i&&at(0),lt.textContent="Pause",st=setInterval(()=>{if(!l.isConnected)return H();at(q+1)},650)}k(lt,"click",dt),k(M,"click",()=>Y(0)),k(I,"click",()=>Y(i)),k(j,"click",()=>Y(n)),k(x,"input",()=>Y(x.valueAsNumber-1)),k(x,"pointerdown",H),k(x,"keydown",w=>{w.key===" "&&(w.preventDefault(),w.repeat||dt())});function pt(w){const{left:U,width:P}=y.svg.getBoundingClientRect();P>0&&Y(Math.round((w.clientX-U)/P*i))}return k(y.area,"pointerdown",w=>{!w.isPrimary||w.button!==0||(y.area.setPointerCapture(w.pointerId),pt(w))}),k(y.area,"pointermove",w=>{y.area.hasPointerCapture(w.pointerId)&&pt(w)}),k(document,"visibilitychange",()=>{document.hidden&&H()}),at(i),()=>{v.abort(),H(),l.remove()}}window.EABalance=Object.freeze({mount:X})})(),(Z=>{"use strict";const V=[100,1e4,1],m=["Gain","Equity DD","Trades"],b=["Training","Check"],W=["Oct 2025 – Mar 2026","Apr – May 2026"],c=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),L=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:4}),N=new Intl.NumberFormat("en-US"),et=o=>o?"B":"A",X=o=>o<0?"−":o>0?"+":"";function h(o,a,n=!1){const f=[c,L,N][a].format(Math.abs(o)/V[a]);return(n||!a?X(o):"")+(a===0?"$":"")+f+(a===1?n?" pp":"%":"")}function O(o,a){const n=Math.abs(o)/V[a];let f;return n>=1e3?f=Number((n/1e3).toFixed(n<1e5?1:0))+"k":n>0&&n<.01?f="<0.01":f=String(Number(n.toFixed(n<10?2:n<100?1:0))),(a===0?X(o):"")+f}function p(o){if(!o)throw Error("Invalid settings grid")}function l(o){return p(Array.isArray(o)&&o.length===3),V.map((a,n)=>{const f=o[n],u=Math.round(f*a);return p(typeof f=="number"&&Number.isSafeInteger(u)&&Math.abs(u)<=Number.MAX_SAFE_INTEGER/2&&u/a===f&&(!n||f>=0)),u})}function E(o){p(o&&o.axes&&typeof o.axes=="object"&&!Array.isArray(o.axes));const a=Object.entries(o.axes);p(a.length===1||a.length===2);for(const[u,S]of a){p(/^[A-Za-z_]\w{0,63}$/.test(u)&&Array.isArray(S)&&S.length===3);let A=0;for(const t of S)p(typeof t=="string"&&t.length<=24&&/^\d+(?:\.\d+)?$/.test(t)&&Number(t)>A),A=Number(t)}const n=3**a.length;p(Array.isArray(o.rows)&&o.rows.length===n);const f=Array(n);for(const u of o.rows){p(Array.isArray(u)&&u.length===3);const[S,A,t]=u;p(Array.isArray(S)&&S.length===a.length);let i=0;for(const T of S)p(Number.isInteger(T)&&T>=0&&T<3),i=i*3+T;p(!f[i]),f[i]={coords:[...S],values:a.map((T,v)=>T[1][S[v]]),results:[l(A),l(t)]}}return{axes:a,rows:f}}function R(o,a,{coords:n,onChange:f,comparison:u,onComparison:S}={}){const A=o.ownerDocument;function t(e,r,d,s){const g=A.createElement(r);return d&&(g.className=d),s!=null&&(g.textContent=s),e&&e.append(g),g}const i=t(null,"section","eaGrid");i.setAttribute("aria-label","Recorded settings");const T=new AbortController,v=(e,r,d)=>e.addEventListener(r,d,{signal:T.signal});function k(){T.abort(),i.remove()}function J(e,r,d){const s=t(e,"button","",r);return s.type="button",v(s,"click",d),s}function K(e,r,d){const s=t(e,"div",r);return s.setAttribute("role","group"),s.setAttribute("aria-label",d),s}const C=t(i,"div","egHead");if(t(C,o.closest(".esItem")?"h4":"h2","egTitle","Recorded settings"),o.replaceChildren(i),!a?.grid)return t(i,"p","egNote","No tested input combinations are recorded here. A single report cannot show how changing settings affected results."),k;let Q;try{Q=E(a.grid)}catch{return t(i,"p","egNote","Settings unavailable. The recorded grid is incomplete or inconsistent, so no comparison is shown."),k}const{axes:z,rows:y}=Q,nt=z.length===2,_=nt?4:1;let x=Array.isArray(n)&&n.length===z.length&&n.every(e=>Number.isInteger(e)&&e>=0&&e<=2)?n.reduce((e,r)=>e*3+r,0):_,M=_,j=1,I=0;const ut=(e,r)=>Number.isInteger(e)&&e>=0&&e<r;u&&ut(u.base,y.length)&&ut(u.period,b.length)&&ut(u.metric,m.length)&&({base:M,period:j,metric:I}=u);const rt=e=>y[e].values.map((r,d)=>et(d)+" "+r).join(" · "),ot=e=>y[e].values.map((r,d)=>z[d][0]+" "+r).join(", "),bt=(e,r)=>e.results[r].map((d,s)=>m[s]+" "+h(d,s)).join(", "),q=b.map((e,r)=>new Set(y.map(d=>d.results[r].join("/"))).size);t(C,"span","egCount",y.length+" combinations"),a.preset==="Locked"&&t(i,"p","esWarning","The OHLC grid is separate. This file does not identify which inputs were locked for the tick tests."),t(i,"p","egNote","Historical MT5 tester · XAUUSD.XB · M5 · 1-minute OHLC · $10,000 start. Choose inputs or select a cell.");const st=t(i,"div","egBody"),H=t(st,"div","egExplore"),at=K(H,"egInputs","Recorded input values"),Y=z.map(([e,r],d)=>{const s=t(at,"label"),g=t(s,"span");t(g,"b","",et(d));const B=t(g,"span");e.split(/(?<=[a-z])(?=[A-Z])|(?<=_)/).forEach(($,F)=>{F&&t(B,"wbr"),B.append($)});const D=t(s,"select");D.setAttribute("aria-label",et(d)+" "+e);for(const[$,F]of r.entries()){const G=t(D,"option","",F+($===1?" · initial":""));G.value=F}return v(D,"change",()=>{D.selectedIndex<0||At(Y.reduce(($,F)=>$*3+F.selectedIndex,0))}),D}),dt=t(H,"div","egTools"),pt=K(dt,"egTabs","Map period"),w=b.map((e,r)=>J(pt,e,()=>{j=r,ct()})),U=t(dt,"select");U.setAttribute("aria-label","Map metric");for(const e of["Gain · USD","Equity DD · %","Trades"])t(U,"option","",e);v(U,"change",()=>{U.selectedIndex>=0&&(I=U.selectedIndex,ct())});const P=t(H,"table","egMap"),it=t(P,"caption","egSr"),tt=t(t(P,"thead"),"tr");nt&&t(tt,"th","","A ↓ B →");for(const e of z.at(-1)[1])t(tt,"th","",e).scope="col";const Lt=t(P,"tbody"),ht=[];let yt;y.forEach((e,r)=>{r%3===0&&(yt=t(Lt,"tr"),nt&&(t(yt,"th","",e.values[0]).scope="row"));const d=J(t(yt,"td"),"",()=>At(r));ht.push(d),v(d,"keydown",s=>{if(s.altKey||s.ctrlKey||s.metaKey)return;const g=r%3,B=nt?3:1,D={ArrowLeft:g?r-1:r,ArrowRight:g<2?r+1:r,ArrowUp:r-B,ArrowDown:r+B,Home:0,End:y.length-1}[s.key];Number.isInteger(D)&&(s.preventDefault(),!(!y[D]||D===r)&&(At(D),ht[D].focus()))})});const vt=t(H,"div","egSnapshot"),Ct=t(vt,"div"),Nt=t(vt,"div"),St=t(Ct,"span"),kt=t(Ct,"strong"),Pt=t(Nt,"span"),Dt=t(Nt,"strong"),wt=t(H,"div","egKey"),jt=t(wt,"span","egMarker"),qt=t(wt,"span");t(wt,"span","","Rounded cells");const Bt=t(H,"p","egInsight");Bt.textContent=q.every(e=>e===1)?"Changing the inputs left gain, equity DD and trade count unchanged in both periods.":"Distinct results across these settings · "+q[0]+" in training, "+q[1]+" in the check.";const ft=t(st,"div","egCompare"),It=t(ft,"div","egPair"),Et=t(It,"div"),Mt=t(It,"div");t(Et,"span","","Selected");const Rt=t(Et,"strong"),$t=t(Mt,"span"),Gt=t(Mt,"strong"),Tt=K(ft,"egActions","Comparison baseline"),Ot=J(Tt,"Pin selection",()=>{M!==x&&(M=x,ct())}),Ut=J(Tt,"Use initial",()=>{M!==_&&(M=_,ct())});Ut.setAttribute("aria-label","Use initial inputs for comparison"),t(ft,"p","egNote","Pin a combination, then select another to compare.");const zt=b.map((e,r)=>{const d=t(ft,"table","egResults"),s=t(d,"caption");t(s,"strong","",e),t(s,"span","",W[r]);const g=t(t(d,"thead"),"tr"),B=["Metric","Selected","Initial","Change"].map(F=>t(g,"th","",F));B.forEach(F=>{F.scope="col"});const D=t(d,"tbody"),$=m.map(F=>{const G=t(D,"tr");t(G,"th","",F).scope="row";const gt=t(G,"td","egValue"),mt=t(G,"td","egBase"),Ht=t(G,"td","egDiff");return[gt,t(mt,"span"),t(Ht,"span")]});return{baseTitle:B[2],cells:$}});t(i,"p","egNote egFoot","Stronger colors show larger amounts. Change is selected minus initial or pinned. Equity drawdown (DD) changes are in percentage points (pp). These periods differ in length. No new test runs here.");const xt=t(i,"div","egSr");xt.setAttribute("role","status"),xt.setAttribute("aria-atomic","true");function At(e){y[e]&&(x=e,ct(),f?.(Y.map(r=>r.selectedIndex)))}function Ft(e,r,d,s,g){e.textContent=h(r-d,s,!0);const D=y[x].results[g][2]&&y[M].results[g][2]?s===0?r-d:s===1?d-r:0:0;e.dataset.direction=D>0?"up":D<0?"down":"flat"}function ct(){const e=M===_?"Initial":"Pinned";Y.forEach((s,g)=>{s.selectedIndex=y[x].coords[g]}),U.selectedIndex=I,w.forEach((s,g)=>s.setAttribute("aria-pressed",String(j===g)));const r=Math.max(1,...y.map(s=>Math.abs(s.results[j][I])));it.textContent=b[j]+" "+m[I]+". "+(nt?"A in rows, B in columns. ":"")+"Use arrow keys to select a combination.",ht.forEach((s,g)=>{const B=y[g],D=B.results[j],$=D[I],F=!D[2]&&I!==2;s.textContent=F?"—":O($,I),s.tabIndex=g===x?0:-1,s.setAttribute("aria-pressed",String(g===x)),s.className=(g===M?"egReference ":"")+(!$||F?"egBlank":I?"egBlue":$<0?"egLoss":"egGain"),s.style.setProperty("--egLevel",String(F?0:Math.sqrt(Math.abs($)/r)));const G=ot(g)+(g===_?", initial":"")+(g===M&&M!==_?", pinned":"")+". "+b[j]+". "+bt(B,j);s.setAttribute("aria-label",s.textContent+" · "+G),s.title=G}),jt.textContent=e,qt.textContent=I===2?"0 = no trades":"— No trades";const d=y[x].results[j];St.textContent=b[j]+" · "+m[I],kt.textContent=!d[2]&&I!==2?"No trades":h(d[I],I),Pt.textContent="vs "+e.toLowerCase(),Ft(Dt,d[I],y[M].results[j][I],I,j),Ot.setAttribute("aria-disabled",String(M===x)),Ut.setAttribute("aria-disabled",String(M===_)),Rt.textContent=rt(x),Gt.textContent=rt(M),$t.textContent=e,zt.forEach(({baseTitle:s,cells:g},B)=>{s.textContent=e,g.forEach(([D,$,F],G)=>{const gt=y[x].results[B][G],mt=y[M].results[B][G];D.textContent=h(gt,G),$.textContent=h(mt,G),$.parentElement.dataset.label=e,Ft(F,gt,mt,G,B)})}),xt.textContent="Selected "+ot(x)+". "+St.textContent+" "+kt.textContent+". Change "+Dt.textContent+" versus "+e+" "+ot(M)+".",S?.({selected:x,base:M,period:j,metric:I})}return ct(),k}Z.EAGrid=Object.freeze({mount:R})})(window),(()=>{function Z(V,m,b,W){const c=Number.isInteger(m)&&m>0&&m<=3258,L=!c&&typeof b=="string"&&/^b\d{3}$/i.test(b)&&+b.slice(1),N=document.createElement("span");N.className="giMark",N.setAttribute("aria-hidden","true");const et=String(W||"").match(/\b[a-z0-9]/gi);if(N.dataset.initials=et?et.slice(0,2).join("").toUpperCase():"EA",c||L){const X=c?m:L,h=c?X%16:(X^X>>4^8)&15;N.dataset.code=c?String(X):b.toUpperCase(),N.style.setProperty("--gi-p",(h%4*100/3).toFixed(3)+"% "+((h>>2)*32.6).toFixed(2)+"%"),N.style.setProperty("--gi-c",["#ffd477","#85e9ee","#cab6ff","#94e8c5","#ffbc98"][(X+(X>>4))%5])}return V.classList.add("giHost"),V.querySelector(":scope > .giMark")?.remove(),V.prepend(N),N}window.GoldIdentity={mark:Z}})();function sourceKey(Z){if(typeof Z!="string"||Z.length>4096||/[\\\0-\x1f\x7f]/.test(Z))return null;const V=/^https:\/\/([\w.-]+)(\/[^?#]*)?(?:\?([^#]*))?(#.*)?$/i.exec(Z.trim());if(!V)return null;let[,m,b="",W,c=""]=V;if(m=m.toLowerCase(),!"ea-bank.com eabuild.app fansdeltrading.com forexflexea.com forexstore.com gist.github.com github.com gitlab.com gogold.me goldcatalyst-ea.com goldscalpers.com goldtriengine.com hotmart.com jayucapitallabs.com trexa.id www.fxautomater.com www.gogojungle.co.jp www.happyforex.de www.metatraderkit.com www.mql5.com mql5.com www.wallstreet-forex.com xaurfor.com".split(" ").includes(m)||/%2f/i.test(b))return null;try{b=decodeURIComponent(b)}catch{return null}if(/[\\?#\0-\x1f\x7f]|\/\/|\/\.{1,2}(\/|$)/.test(b))return null;b=b.replace(/\/$/,"");const L=new URLSearchParams(W&&"?"+W);if(m==="www.mql5.com"||m==="mql5.com"){if(L.has("id"))return null;const N=/^\/(?:(?:en|ru|zh|es|pt|ja|de|ko|fr|it|tr)\/)?((?:market\/product|code)\/[1-9]\d*)$/.exec(b);return N&&N[1]}if(m==="gist.github.com"){if(!/^#file-[\w-]+$/.test(c))return null;b+=c}if(m==="www.metatraderkit.com"&&b==="/product.php"){const N=L.getAll("id");if(N.length!==1||!/^[1-9]\d*$/.test(N[0])||W.includes(";"))return null;b+="?id="+N[0],L.delete("id")}for(const N of L.keys())if(!/^(utm(_\w+)?|source|ref|src|gclid|fbclid|campaign|tracking|raw|plain)$/i.test(N))return null;return m+b}window.GoldSourceKey=sourceKey;
;
// Public code contains the same allowlisted input fingerprint as Rankings.
// Public numerical summaries have their own digest. Local reports never become public inputs.
(() => {
  'use strict';
  const usd = n => n.toLocaleString('en-US',{style:'currency',currency:'USD'});
  const el = (parent,tag,text='',cls='')=>{
    const item=document.createElement(tag);item.textContent=text;
    if(cls)item.className=cls;
    parent.append(item);return item;
  };
  async function read(file){
    if(file?.size!==128420)throw Error('Wrong file size');
    const bytes=await file.arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!=='27ac7f44c624fa9a51b14928593c6594d176ecb0aeaf26a73b96bfb2fe704bd2')throw Error('Unknown file');
    const records=JSON.parse(new TextDecoder().decode(bytes));
    function freeze(value){
      if(value&&typeof value==='object'){
        Object.values(value).forEach(freeze);
        Object.freeze(value);
      }
    }
    freeze(records);
    verified.add(records);return records;
  }
  const verified=new WeakSet(), published=new WeakSet(), pins=new WeakMap();
async function benchmark(listings){
const res=await fetch('/benchmarks.json',{credentials:'omit'});
if(!res.ok)throw Error('Missing benchmark');
const bytes=await res.arrayBuffer();
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
if(hash!=='f019795ff48aea8c0e420df3866386868b2c05ff68134620e36fd4cb09ba3aa3')throw Error('Benchmark changed');
const rows=JSON.parse(new TextDecoder().decode(bytes));
for(const r of rows)r.name=r.source?listings[r.source-1][0]:'MT5 test '+r.id;
function freeze(o){
if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o)}
}
freeze(rows);
await Promise.all(rows.filter(r=>r.grid).map(async r=>{
const bytes=new TextEncoder().encode(JSON.stringify([r.source,r.grid]));
const sha=await crypto.subtle.digest('SHA-256',bytes);
pins.set(r,btoa(String.fromCharCode(...new Uint8Array(sha))).slice(0,20));
}));
verified.add(rows);published.add(rows);return rows;
}
// Only benchmark() attaches a revision. A local file cannot make a public cell link.
function url(bot,coords){
const path='/experts/mt5/benchmarks/'+bot.id.toLowerCase()+'/';
const pin=pins.get(bot);
if(!pin||!coords)return path;
if(!Array.isArray(coords)||coords.length!==Object.keys(bot.grid.axes).length||
coords.some(i=>!Number.isInteger(i)||i<0||i>2))throw Error('Invalid public selection');
const index=coords.reduce((n,i)=>n*3+i,0);
return path+'#set='+[bot.id,index,coords.length===1?1:4,1,0,pin].join('.');
}
function comparisonLink(bot,state){
const pin=pins.get(bot);
if(!pin||state?.pin!==pin||state.id!==bot.id)return null;
const {selected,base,period,metric}=state, size=bot.grid.rows.length;
const index=(n,max)=>Number.isInteger(n)&&n>=0&&n<max;
if(!index(selected,size)||!index(base,size)||!index(period,2)||!index(metric,3))return null;
return url(bot)+'#set='+[bot.id,selected,base,period,metric,pin].join('.');
}
function terms(bot){
if(!bot?.costs)return '';
const [commission,swap]=bot.costs;
const august=bot.augustCosts?' August 3–31 · Net includes commission '+usd(bot.augustCosts[0]/100)+' and swap '+usd(bot.augustCosts[1]/100)+'.'+
(bot.augustRejected?' At least one order was rejected in August.':''):'';
return 'March 2–31 · Net includes commission '+usd(commission/100)+' and swap '+usd(swap/100)+'. Other execution costs may differ.'+
(bot.orderRejected?' At least one order was rejected.':'')+
(bot.closeUnchecked?' The advisor does not confirm that its close order succeeded.':'')+august;
}
let active;
const picked=new WeakMap();
function show(records,{id,listing,changed,month,onPublicPick,onPublicClose,restoreGrid,saveGrid}){
if(!verified.has(records))throw Error('Open the original benchmark file');
const builtIn=published.has(records);
const exact=id?records.filter(b=>b.id===id):records.filter(b=>listing&&b.source===listing);
if(exact.length>1)throw Error('Multiple identities');
active?.();
const dialog=el(document.body,'dialog','','eaStudy');
dialog.setAttribute('aria-labelledby','esTitle');
const previous=document.activeElement;
const toolbar=el(dialog,'div','','esToolbar');
const title=el(toolbar,'h2',builtIn?'MT5 backtest':'MT5 · Local benchmark');
title.id='esTitle';
const close=el(toolbar,'button','Close');
close.type='button';
const content=el(dialog,'div','','esBody');
const notice=el(content,'div','','esNotice');
const controls=el(content,'div','','esControls');
const search=el(el(controls,'label',builtIn?'Search tests':'Search this file'),'input');
search.type='search';search.placeholder='Name, #listing or build';search.autocomplete='off';
const field=el(el(controls,'label','Recorded build'),'select');
const item=el(content,'div','','esItem');
let clearChart,clearGrid,clearMonths;
let landing=builtIn&&month&&Object.hasOwn(window.GoldMonths?.labels||{},month)?month:null;
function reset(){
clearChart?.();clearGrid?.();clearMonths?.();clearChart=clearGrid=clearMonths=null;
item.replaceChildren();
}
function destroy(){
if(active!==destroy)return;
active=null;reset();
dialog.close();dialog.remove();
window.removeEventListener('pagehide',destroy);
previous?.focus({preventScroll:true});
}
active=destroy;
window.addEventListener('pagehide',destroy);
function dismiss(){
if(active!==destroy)return;
destroy();
if(builtIn)onPublicClose?.();
}
dialog.addEventListener('close',dismiss);
close.onclick=dismiss;
function summary(host,label,row,reason){
const section=el(host,'section');
el(section,'h4',label);
if(!row){
el(section,'strong',reason);
el(section,'p','No comparable result.');return;
}
const [net,dd,trades,,status]=row;
if(!trades){
el(section,'strong','No fills');el(section,'p','Profitability and risk are unknown.');return;
}
el(section,'strong',usd(net),net<0?'esNegative':'esPositive');
el(section,'p',(net/100).toFixed(4)+'% return · '+dd+'% equity DD · '+trades+' trades');
if(status==='stop_out')el(section,'b','Stop-out reported','esNegative');
}
function select(){
reset();
const bot=records.find(b=>b.id===field.value);
if(!bot){
notice.classList.add('esCaution');
notice.textContent=field.disabled?'No build matches your search. Clear the query to see all builds.':
search.value||!listing?'Choose a recorded build from this file.':
'No verified link between this listing and a build in the selected file. Browse the separate archive above.';
return;
}
if(builtIn)onPublicPick?.(bot.id);
const linked=listing&&bot.source===listing;
notice.textContent=builtIn?
(bot.source?'Listing #'+bot.source+' · tested source revision. Check the current version before comparing.':
'Anonymous build · no verified listing match. This reference identifies one tested file.') : linked?'Matched listing #'+listing+' by archived source URL. The current release may differ.':
(listing?'Separate archive · This result does not belong to the listing behind this window.':
'Private file · closing this window returns to Rankings.');
notice.classList.toggle('esCaution',!!listing&&!linked);
el(item,'h3',bot.name);
const pageLink=builtIn&&el(item,'a','Open test page →');
const entry=landing&&id===bot.id?landing:null;
landing=null;
if(pageLink)pageLink.href=entry?url(bot)+'#month='+entry:url(bot,picked.get(bot));
el(item,'p','Build '+bot.id+' · '+(bot.preset?bot.preset+' inputs':'Inventory only')+' · '+bot.status+' in March 2026');
const months=el(item,'div','','esMonths');
summary(months,'March 2026 · initial test',bot.march,bot.status);
summary(months,'August 2026 · different feed',bot.august,'No follow-up');
el(item,'p','Historical MT5 tick tests on XAUUSD.XB · M5 · separate $10,000 starts. August covered profitable March builds only. Fees and sizing vary. No live performance is established.');
if(builtIn)clearMonths=window.GoldMonths?.mount(months,bot.id,bot.name,null,entry);
if(builtIn&&bot.costs)el(item,'p',terms(bot),bot.orderRejected||bot.augustRejected?'esCaution':'');
if(bot.march?.[2]&&bot.march[3]){
const chart=el(item,'div','','esChart');
clearChart=EABalance.mount(chart,{name:bot.name,month:'2026-03',initialCents:1000000,balances:bot.march[3]});
}
if(builtIn&&bot.august?.[2]&&bot.august[3]){
const toggle=el(item,'details');
el(toggle,'summary','August balance replay');
const follow=el(toggle,'div','','esChart');
const first=clearChart;
const second=EABalance.mount(follow,{name:bot.name,month:'2026-08',initialCents:1000000,balances:bot.august[3]});
clearChart=()=>{first?.();second()};
}
const grid=el(item,'div','','esGrid');
const remember=coords=>{
picked.set(bot,coords.slice());
if(id===bot.id)changed?.(coords);
};
// A test link carries only an explicitly chosen public cell, never imported data.
const pin=pageLink&&pins.get(bot);
const previousGrid=pin&&restoreGrid?.();
const size=bot.grid?.rows.length;
const comparison=comparisonLink(bot,previousGrid)?previousGrid:null;
if(comparison){
const n=comparison.selected;
picked.set(bot,size===9?[Math.floor(n/3),n%3]:[n]);
}
let initial=!comparison;
clearGrid=EAGrid.mount(grid,bot,{coords:picked.get(bot),comparison,onChange:remember,
onComparison:pin?({selected,base,period,metric})=>{
if(initial){
initial=false;
if(selected===base&&period===1&&metric===0)return;
}
const state={id:bot.id,pin,selected,base,period,metric};
saveGrid?.(state);
pageLink.setAttribute('href',comparisonLink(bot,state));
}:null});
if(bot.grid){
const save=el(item,'button','Save this recorded test · JSON','esSave');
save.type='button';
save.onclick=()=>{
const axes=Object.entries(bot.grid.axes);
const coords=picked.get(bot)||axes.map(()=>1);
const row=bot.grid.rows.find(([point])=>point.every((x,i)=>x===coords[i]));
if(!row)return;
const inputs=Object.fromEntries(axes.map(([k,v],i)=>[k,v[coords[i]]]));
const data={study:'MT5 M1 OHLC • historical only',build:bot.id,inputs,
fields:['netUSD','equityDDPercent','trades'],training:row[1],later:row[2]};
const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
const link=document.createElement('a');
link.download='GoldBots-'+bot.id+'.json';link.href=url;link.click();
setTimeout(()=>URL.revokeObjectURL(url),2000);
};
el(item,'p','Saves the selected OHLC test and its two results. This JSON is a research record. It cannot run an EA or set up a live account.');
}
}
function filter(first){
const q=search.value.trim().toLowerCase();
const rows=records.filter(b=>/^#\d+$/.test(q)?b.source===Number(q.slice(1)):
(b.name+' '+b.id).toLowerCase().includes(q));
field.replaceChildren(new Option(rows.length?'Choose a build · '+rows.length:'No matches',''));
for(const b of rows)field.add(new Option(b.name+' · '+b.id+(builtIn?'':' · '+b.status),b.id));
field.value=first?(exact[0]?.id||''):(rows.length===1?rows[0].id:'');
field.disabled=!rows.length;
select();
}
search.oninput=()=>filter(false);
field.onchange=select;
dialog.showModal();
try{filter(true)}catch(err){destroy();throw err}
return destroy;
}
window.EAStudy=Object.freeze({read,benchmark,show,terms,url,comparisonLink,picked:bot=>picked.get(bot)?.slice(),remember:(bot,coords)=>picked.set(bot,coords.slice()),close:()=>active?.()});
})();;
window.GoldMonths=(()=>{const M="0dffdb30c79be193994ef7f2ef2c5259ada172b01067f822a1f773d9fb018937",b=Object.freeze({november:"November",december:"Dec 1–24"});let q;function R(t){return t&&typeof t=="object"&&(Object.values(t).forEach(R),Object.freeze(t)),t}async function F(){const t=await fetch("/recent.json",{credentials:"omit"});if(!t.ok)throw Error("Missing monthly evidence");const a=await t.arrayBuffer(),s=await crypto.subtle.digest("SHA-256",a);if(Array.from(new Uint8Array(s),o=>o.toString(16).padStart(2,"0")).join("")!==M)throw Error("Monthly evidence changed");return R(JSON.parse(new TextDecoder().decode(a)))}function T(){return q??=F().catch(t=>{throw q=null,t})}const N=t=>t.toLocaleString("en-US",{style:"currency",currency:"USD"});function y(t,a,s="",o=""){const u=document.createElement(a);return u.textContent=s,o&&(u.className=o),t.append(u),u}function D(t,a,s,o=null,u=null){const v=[];let d=!1;const c=document.createElement("section"),m=!o&&t.closest(".bmPage");let w;function S(){if(!m||!location.hash.startsWith("#month="))return;w?.abort();const i=w=new AbortController,k=()=>i.abort();for(const j of["pointerdown","touchstart","keydown","wheel","pagehide"])window.addEventListener(j,k,{passive:!0,signal:i.signal})}S(),v.push(()=>w?.abort()),c.className="lateResults";function O(i){if(d)return;if(!i.november["mt5-"+a]){c.remove();return}c.replaceChildren(),o||y(c,"h3","November and December 2026");const k=["B004","B028","B087","B151","B195","B213"].includes(a),j=()=>y(c,"p","Locked inputs from the March test. Changing the separate settings grid does not change these results.");k&&!o&&j();const p=y(c,"div","","lateRail");for(const r of o?["december","november"]:Object.keys(b)){const e=i[r]["mt5-"+a],n=y(p,"div","","lateTile");n.dataset.month=r;const g=b[r],x=(r==="november"?"Nov ":"Dec ")+e.curve.length;y(n,"b",g);const f=(e.net>0?"+":"")+N(e.net);y(n,"strong",e.trades?f:"No trades",e.stop||e.net<0?"lateBad":e.net>0?"lateGood":""),e.trades?(y(n,"span",(e.net>0?"+":"")+Number((e.net/100).toFixed(4))+"% return"),y(n,"span",e.dd.toFixed(2)+"% equity DD"),y(n,"span",e.trades.toLocaleString("en-US")+(e.trades===1?" trade":" trades"))):y(n,"span","Unranked"),e.stop&&y(n,"b","Stop-out · "+x,"lateBad"),e.rejected&&y(n,"span","Order rejected","lateBad");const h=y(n,"a",e.place?"EA rank "+e.place+" ↗":"Ranking ↗");if(h.href="/tier-list/#"+(o?"show=catalog&":"")+"mode="+r+"&q="+a,h.setAttribute("aria-label",g+" ranking for "+a+(e.place?" · EA rank "+e.place:"")),o){const l=y(n,"a",e.trades?"Replay balance ↗":"Test record ↗");l.href="/experts/mt5/benchmarks/"+a.toLowerCase()+"/#month="+r+(e.trades?"&replay=1":""),l.setAttribute("aria-label",g+" · "+l.textContent+" · "+a)}}k&&o&&j(),y(c,"p","Each test starts at $10,000. Three-decimal UTC ticks. December ends on the 24th at 18:44 UTC.");const E={},P=()=>/^#month=(november|december)(&replay=1)?$/.exec(location.hash),z=r=>{for(const e of p.children)e.toggleAttribute("data-period-entry",e.dataset.month===r)};if(!o)for(const r of Object.keys(b)){const e=i[r]["mt5-"+a];if(!e.trades)continue;const n=E[r]=y(c,"details"),g="#month="+r+"&replay=1";y(n,"summary",b[r]+" · Replay balance"),y(n,"p","Net includes commission "+N(e.commission)+" and swap "+N(e.swap)+". Other costs unknown."),m&&(y(n,"a","Link to "+b[r]+" replay").href=g);const x=y(n,"div");let f;n.ontoggle=()=>{if(!d){if(m&&(!location.hash||P())){const h=n.open;if(h||location.hash===g){const l=h?r:Object.keys(E).find(C=>E[C].open),L=l?"#month="+l+"&replay=1":"#month="+r;location.hash!==L&&history.replaceState(history.state,"",L),z(l||r)}}if(!n.open){f?.(),f=null;return}f||(f=EABalance.mount(x,{name:s,month:r==="november"?"2026-11":"2026-12",initialCents:1e6,closedDays:!0,balances:[1e6,...e.curve.map(h=>Math.round(h*100))]}))}},v.push(()=>{n.ontoggle=null,f?.()})}if(t.after(c),!o){const r=e=>{e&&S();const n=w,g=location.hash,x=m&&P(),f=m?x?.[1]:u,h=x?.[2]&&E[f];z(f);for(const l of p.children){if(!(l.dataset.month===f))continue;h&&(h.open=!0),l.tabIndex=-1,l.setAttribute("role","group"),l.setAttribute("aria-label",s+" · "+b[f]+" 2026");const C=h?h.querySelector("summary"):l;if(n?.signal.aborted)return;C.focus({preventScroll:!0});const $=()=>C.scrollIntoView({block:"center",behavior:"instant"});if($(),n){const H=document.readyState==="complete"||new Promise(J=>window.addEventListener("pageshow",J,{once:!0}));Promise.all([H,document.fonts?.ready]).then(()=>requestAnimationFrame(()=>{n.signal.aborted||location.hash!==g||!C.isConnected||($(),n.abort())}))}}};m&&(window.addEventListener("hashchange",r),v.push(()=>window.removeEventListener("hashchange",r))),(u||m&&location.hash.startsWith("#month="))&&r()}}function A(){T().then(O,()=>{if(d)return;c.replaceChildren(),y(c,"p","Recent coverage could not be verified.");const i=y(c,"button","Retry monthly results");i.type="button",i.onclick=()=>{i.disabled=!0,S(),A()},t.after(c)})}return o?O(o):A(),()=>{d=!0,v.forEach(i=>i()),c.remove()}}function G(t){const a=document.querySelector?.("#profile .gbBench"),s=a?.querySelector(".bcMore a")?.getAttribute("href")?.match(/^\/tier-list\/#test=(B\d{3})$/);if(!s||!Object.hasOwn(t,s[1]))return;const[o,...u]=t[s[1]];if(!location.pathname.endsWith("-"+o+"/"))return;const v={};for(const[c,m]of Object.keys(b).entries()){const[w,S,O,A,i]=u[c],k=Object.values(t).map(p=>p[c+1]).filter(p=>p[0]),j=w?"#"+(k.filter(p=>p[1]>S).length+1)+" of "+k.length:"";v[m]={["mt5-"+s[1]]:{trades:w,net:S,dd:O,stop:A>0,curve:{length:A},rejected:i,place:j}}}const d=a.querySelector("h2");d.textContent===document.getElementById("name")?.textContent&&(d.textContent="Monthly results · 2026"),D(d,s[1],d.textContent,v),window.GoldProfilePair?.(a,s[1],t)}const B=document.querySelector?.("main.bmPage[data-benchmark]");B?.querySelector(".bmTick")&&"yyyynyynnynnyyyynnnyynyyyyyyyyynynyynyynyyyyyyynyyyyyynnyyyyyyyyyynnnynyyyynyynyyyynyyyyynnyynnyynnnyyyyyynynyynnnnnyyyyynyyyyynyyynynnyynyyyyyyynnynnyyynnyyyyynnynnyyynyyynyyynyynynyyyyyyyyynnnyyyyyyynyyyyynyyyyynyyynnynnyyynyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"[Number(B.dataset.benchmark.slice(1))-1]==="y"&&D(B.querySelector(".bmTick"),B.dataset.benchmark,B.querySelector("h1").textContent);const U={"1e90b9b3357cd9a93770":[0,0,0,0,0,0,0,0,0,15043584,74,0],cddf6024823763228a3d:[0,0,0,0,0,0,0,0,0,16776192,1023,0],ee84e7f39ee9ac77a793:[0,0,0,0,0,0,0,0,0,16776192,16777215,131071],"0666f99a4a3e6fc9e166":[4096,262400,4096,1052672,449,9437224,2097160,1115144,671776,16776193,16777215,131071],"5e8a0ffd12679788f7ec":[9966159,5186877,4866,1069056,449,9437224,2097224,3212296,1720612,16776449,16777215,131071],"2d82185c29062afadb53":[9966159,5186877,62210,10080930,15754225,9766781,10803657,3474572,1720612,16776449,16777215,131071],"874056bc3b7040f406ff":[14209647,5186943,2358018,10089143,15754225,9766781,14997961,8345324,14308732,16776513,16777215,131071]};function I(t,a){return typeof t=="string"&&Object.hasOwn(U,t)&&Array.isArray(a)&&a.length===2&&a.every(s=>{if(typeof s!="string"||!/^B[0-9]{3}$/.test(s))return!1;const o=Number(s.slice(1))-1;return o>=0&&o<281&&!!(U[t][Math.floor(o/24)]&1<<o%24)})}const W=()=>q?.catch(()=>null);return Object.freeze({labels:b,revision:M.slice(0,20),load:T,mount:D,profile:G,supports:I,whenReady:W})})();
