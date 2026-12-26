// A local view of the verified daily ledger. Index zero is the day-one opening reference.
(() => {
  'use strict';

  const usd = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
  const monthName = new Intl.DateTimeFormat('en-US', {month: 'short', timeZone: 'UTC'});
  const cash = cents => usd.format(cents / 100);
  const signed = cents => (cents > 0 ? '+' : '') + cash(cents);
  const tone = cents => cents > 0 ? 'ebGain' : cents < 0 ? 'ebLoss' : '';

  function add(parent, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function shape(parent, tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
    parent.append(node);
    return node;
  }

  function read(series) {
    const {name, month, initialCents: start, balances} = series || {};
    if (typeof name !== 'string' || !name.trim() || typeof month !== 'string' ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(balances) ||
        !Number.isSafeInteger(start) || start <= 0 || balances[0] !== start) return;
    const year = month.slice(0, 4);
    const end = new Date(month + '-01T00:00:00Z');
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    if (balances.length < 2 || balances.length > end.getUTCDate()) return;
    const values = Array.from(balances);
    if (!values.every(Number.isSafeInteger)) return;
    const low = Math.min(...values);
    let peak = 0, worst = 0, priorPeak = 0, drop = 0, ratio = 0;
    for (let i = 1; i < values.length; i++) {
      if (values[i] > values[peak]) peak = i;
      const loss = values[peak] - values[i];
      if (loss / values[peak] > ratio) {
        priorPeak = peak;
        worst = i;
        drop = loss;
        ratio = loss / values[peak];
      }
    }
    if (!Number.isSafeInteger(values[peak] - low)) return;
    const label = monthName.format(end);
    return {name, start, values, peak, low, worst, priorPeak, drop, ratio, year, date: i => label + ' ' + (i + 1)};
  }

  function plot(card, data) {
    const {start, values, peak, low, date} = data;
    const high = values[peak], last = values.length - 1;
    const x = i => (100 * i / last) + '%';
    const y = value => (high === low ? 50 : 100 * (high - value) / (high - low)) + '%';
    const chart = add(card, 'div', 'ebChart');
    chart.setAttribute('aria-hidden', 'true');
    const scale = add(chart, 'div', 'ebScale');
    add(scale, 'span', '', cash(high));
    if (low !== high) add(scale, 'span', '', cash(low));
    const area = add(chart, 'div', 'ebArea');
    const svg = shape(area, 'svg', {width: '100%', height: '100%', focusable: 'false'});
    const dates = add(chart, 'div', 'ebDates');
    add(dates, 'span', '', date(0));
    add(dates, 'span', '', date(last));
    for (const level of new Set([high, low, start])) {
      shape(svg, 'line', {class: level === start ? 'ebBase' : 'ebGrid',
        x1: 0, x2: '100%', y1: y(level), y2: y(level)});
    }
    const dots = values.map((value, i) => {
      const dot = shape(svg, 'g', {class: tone(value - start)});
      shape(dot, 'line', {x1: x(i), x2: x(i), y1: y(start), y2: y(value)});
      shape(dot, 'circle', {cx: x(i), cy: y(value), r: 2.5});
      return dot;
    });
    const guide = shape(svg, 'line', {class: 'ebGuide', y1: 0, y2: '100%'});
    const head = shape(svg, 'circle', {class: 'ebHead', r: 6});
    function select(i) {
      dots.forEach((g, j) => g.classList.toggle('ebFuture', j > i));
      guide.setAttribute('x1', x(i));
      guide.setAttribute('x2', x(i));
      head.setAttribute('cx', x(i));
      head.setAttribute('cy', y(values[i]));
    }
    return {area, svg, select};
  }

  function mount(root, series) {
    const data = read(series);
    const card = document.createElement('div');
    card.className = 'eaBalance';
    root.replaceChildren(card);
    if (!data) {
      card.textContent = 'Daily balance history unavailable.';
      return () => card.remove();
    }
    const {name, start, values, peak, worst, priorPeak, drop, ratio, date, year} = data;
    const last = values.length - 1;
    const net = values[last] - start;
    const events = new AbortController();
    const listen = (node, type, fn) => node.addEventListener(type, fn, {signal: events.signal});
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', name + ' · Historical MT5 daily balance');
    const title = add(card, 'div', 'ebTitle');
    add(title, 'strong', '', 'MT5 test · Daily balance');
    add(title, 'span', '', name);
    const readout = add(card, 'div', 'ebReadout');
    readout.setAttribute('aria-atomic', 'true');
    readout.setAttribute('aria-live', 'polite');
    const current = add(readout, 'strong', 'ebCurrent');
    const stamp = add(readout, 'span', 'ebStamp');
    const move = add(readout, 'span');
    const chart = plot(card, data);
    const controls = add(card, 'div', 'ebControls');
    function button(text, title) {
      const btn = add(controls, 'button', '', text);
      btn.type = 'button';
      if (title) btn.setAttribute('aria-label', title);
      return btn;
    }
    const play = button('Play');
    play.className = 'ebPlay';
    const range = add(controls, 'input');
    range.type = 'range';
    range.setAttribute('aria-label', 'Daily balance by report date');
    range.min = 1;
    range.max = values.length;
    const first = button('First', 'First day · opening reference');
    const jump = button('Worst', 'Worst daily balance drawdown · ' + (worst ? date(worst) : 'none'));
    jump.disabled = !worst;
    const end = button('End', 'End of available history');
    const stats = add(card, 'div', 'ebStats');
    function metric(label, amount, detail, cls) {
      const row = add(stats, 'div');
      add(row, 'span', '', label);
      add(row, 'strong', cls, amount);
      add(row, 'span', '', detail);
    }
    metric('Starting capital', cash(start), date(0));
    metric('Final net', signed(net), date(last), tone(net));
    metric('Peak balance', cash(values[peak]), date(peak));
    const percent = ratio * 100;
    metric('Max drawdown', percent > 0 && percent < 0.01 ? '<0.01%' : percent.toFixed(2) + '%',
      worst ? cash(drop) + ' · ' + date(worst) : 'No decline', worst ? 'ebLoss' : '');
    const decline = worst ? 'Worst shows the largest percentage drop from a daily peak (' +
      date(priorPeak) + ' to ' + date(worst) + '). ' : '';
    add(card, 'div', 'ebNote', 'The dashed line marks the day 1 deposit. Days without updates carry forward the last balance. ' +
      decline + 'Intraday equity losses can be larger.');

    let index = last, timer = null;
    function pause() {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
      play.textContent = 'Play';
      readout.setAttribute('aria-live', 'polite');
    }
    function show(i) {
      index = Math.max(0, Math.min(i, last));
      if (index === last) pause();
      const change = values[index] - values[Math.max(0, index - 1)];
      const day = date(index) + ', ' + year;
      const balance = cash(values[index]);
      const delta = index === 0 ? 'Opening reference' : signed(change) + ' vs ' + date(index - 1);
      current.textContent = balance;
      stamp.textContent = day;
      move.textContent = delta;
      move.className = tone(change);
      range.value = index + 1;
      range.setAttribute('aria-valuetext', [day, balance, delta].join(' · '));
      chart.select(index);
    }
    function seek(i) {
      pause();
      show(i);
    }
    function toggle() {
      if (timer !== null) return pause();
      readout.setAttribute('aria-live', 'off');
      if (index === last) show(0);
      play.textContent = 'Pause';
      timer = setInterval(() => {
        if (!card.isConnected) return pause();
        show(index + 1);
      }, 650);
    }
    listen(play, 'click', toggle);
    listen(first, 'click', () => seek(0));
    listen(end, 'click', () => seek(last));
    listen(jump, 'click', () => seek(worst));
    listen(range, 'input', () => seek(range.valueAsNumber - 1));
    listen(range, 'pointerdown', pause);
    listen(range, 'keydown', event => {
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) toggle();
      }
    });
    function scrub(event) {
      const {left, width} = chart.svg.getBoundingClientRect();
      if (width > 0) seek(Math.round((event.clientX - left) / width * last));
    }
    listen(chart.area, 'pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      chart.area.setPointerCapture(event.pointerId);
      scrub(event);
    });
    listen(chart.area, 'pointermove', event => {
      if (chart.area.hasPointerCapture(event.pointerId)) scrub(event);
    });
    listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
    show(last);
    return () => {
      events.abort();
      pause();
      card.remove();
    };
  }
  window.EABalance = Object.freeze({mount});
})();
;
(U=>{"use strict";const E=[100,1e4,1],d=["Gain","Equity DD","Trades"],i=["Training","Check"],T=["Oct 2025 – Mar 2026","Apr – May 2026"],I=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),M=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:4}),g=new Intl.NumberFormat("en-US"),q=o=>o?"B":"A",D=o=>o<0?"−":o>0?"+":"";function j(o,c,l=!1){const h=[I,M,g][c].format(Math.abs(o)/E[c]);return(l||!c?D(o):"")+(c===0?"$":"")+h+(c===1?l?" pp":"%":"")}function St(o,c){const l=Math.abs(o)/E[c];let h;return l>=1e3?h=Number((l/1e3).toFixed(l<1e5?1:0))+"k":l>0&&l<.01?h="<0.01":h=String(Number(l.toFixed(l<10?2:l<100?1:0))),(c===0?D(o):"")+h}function S(o){if(!o)throw Error("Invalid settings grid")}function at(o){return S(Array.isArray(o)&&o.length===3),E.map((c,l)=>{const h=o[l],w=Math.round(h*c);return S(typeof h=="number"&&Number.isSafeInteger(w)&&Math.abs(w)<=Number.MAX_SAFE_INTEGER/2&&w/c===h&&(!l||h>=0)),w})}function kt(o){S(o&&o.axes&&typeof o.axes=="object"&&!Array.isArray(o.axes));const c=Object.entries(o.axes);S(c.length===1||c.length===2);for(const[w,k]of c){S(/^[A-Za-z_]\w{0,63}$/.test(w)&&Array.isArray(k)&&k.length===3);let $=0;for(const t of k)S(typeof t=="string"&&t.length<=24&&/^\d+(?:\.\d+)?$/.test(t)&&Number(t)>$),$=Number(t)}const l=3**c.length;S(Array.isArray(o.rows)&&o.rows.length===l);const h=Array(l);for(const w of o.rows){S(Array.isArray(w)&&w.length===3);const[k,$,t]=w;S(Array.isArray(k)&&k.length===c.length);let x=0;for(const L of k)S(Number.isInteger(L)&&L>=0&&L<3),x=x*3+L;S(!h[x]),h[x]={coords:[...k],values:c.map((L,R)=>L[1][k[R]]),results:[at($),at(t)]}}return{axes:c,rows:h}}function Et(o,c,{coords:l,onChange:h,comparison:w,onComparison:k}={}){const $=o.ownerDocument;function t(e,s,r,n){const a=$.createElement(s);return r&&(a.className=r),n!=null&&(a.textContent=n),e&&e.append(a),a}const x=t(null,"section","eaGrid");x.setAttribute("aria-label","Recorded settings");const L=new AbortController,R=(e,s,r)=>e.addEventListener(s,r,{signal:L.signal});function X(){L.abort(),x.remove()}function K(e,s,r){const n=t(e,"button","",s);return n.type="button",R(n,"click",r),n}function Z(e,s,r){const n=t(e,"div",s);return n.setAttribute("role","group"),n.setAttribute("aria-label",r),n}const it=t(x,"div","egHead");if(t(it,o.closest(".esItem")?"h4":"h2","egTitle","Recorded settings"),o.replaceChildren(x),!c?.grid)return t(x,"p","egNote","No tested input combinations are recorded here. A single report cannot show how changing settings affected results."),X;let ct;try{ct=kt(c.grid)}catch{return t(x,"p","egNote","Settings unavailable. The recorded grid is incomplete or inconsistent, so no comparison is shown."),X}const{axes:z,rows:p}=ct,H=z.length===2,F=H?4:1;let v=Array.isArray(l)&&l.length===z.length&&l.every(e=>Number.isInteger(e)&&e>=0&&e<=2)?l.reduce((e,s)=>e*3+s,0):F,b=F,N=1,f=0;const W=(e,s)=>Number.isInteger(e)&&e>=0&&e<s;w&&W(w.base,p.length)&&W(w.period,i.length)&&W(w.metric,d.length)&&({base:b,period:N,metric:f}=w);const lt=e=>p[e].values.map((s,r)=>q(r)+" "+s).join(" · "),J=e=>p[e].values.map((s,r)=>z[r][0]+" "+s).join(", "),It=(e,s)=>e.results[s].map((r,n)=>d[n]+" "+j(r,n)).join(", "),Q=i.map((e,s)=>new Set(p.map(r=>r.results[s].join("/"))).size);t(it,"span","egCount",p.length+" combinations"),c.preset==="Locked"&&t(x,"p","esWarning","The OHLC grid starts at its center. This file does not identify which inputs were locked for the separate tick tests."),t(x,"p","egNote","Historical MT5 tester · XAUUSD.XB · M5 · 1-minute OHLC · $10,000 start. Choose inputs or select a cell.");const ut=t(x,"div","egBody"),B=t(ut,"div","egExplore"),Mt=Z(B,"egInputs","Recorded input values"),Y=z.map(([e,s],r)=>{const n=t(Mt,"label"),a=t(n,"span");t(a,"b","",q(r));const y=t(a,"span");e.split(/(?<=[a-z])(?=[A-Z])|(?<=_)/).forEach((A,m)=>{m&&t(y,"wbr"),y.append(A)});const u=t(n,"select");u.setAttribute("aria-label",q(r)+" "+e);for(const[A,m]of s.entries()){const C=t(u,"option","",m+(A===1?" · initial":""));C.value=m}return R(u,"change",()=>{u.selectedIndex<0||ot(Y.reduce((A,m)=>A*3+m.selectedIndex,0))}),u}),dt=t(B,"div","egTools"),Dt=Z(dt,"egTabs","Map period"),Lt=i.map((e,s)=>K(Dt,e,()=>{N=s,P()})),G=t(dt,"select");G.setAttribute("aria-label","Map metric");for(const e of["Gain · USD","Equity DD · %","Trades"])t(G,"option","",e);R(G,"change",()=>{G.selectedIndex>=0&&(f=G.selectedIndex,P())});const tt=t(B,"table","egMap"),Ut=t(tt,"caption","egSr"),gt=t(t(tt,"thead"),"tr");H&&t(gt,"th","","A ↓ B →");for(const e of z.at(-1)[1])t(gt,"th","",e).scope="col";const jt=t(tt,"tbody"),et=[];let nt;p.forEach((e,s)=>{s%3===0&&(nt=t(jt,"tr"),H&&(t(nt,"th","",e.values[0]).scope="row"));const r=K(t(nt,"td"),"",()=>ot(s));et.push(r),R(r,"keydown",n=>{if(n.altKey||n.ctrlKey||n.metaKey)return;const a=s%3,y=H?3:1,u={ArrowLeft:a?s-1:s,ArrowRight:a<2?s+1:s,ArrowUp:s-y,ArrowDown:s+y,Home:0,End:p.length-1}[n.key];Number.isInteger(u)&&(n.preventDefault(),!(!p[u]||u===s)&&(ot(u),et[u].focus()))})});const pt=t(B,"div","egSnapshot"),ft=t(pt,"div"),mt=t(pt,"div"),ht=t(ft,"span"),bt=t(ft,"strong"),Ft=t(mt,"span"),wt=t(mt,"strong"),st=t(B,"div","egKey"),Tt=t(st,"span","egMarker"),qt=t(st,"span");t(st,"span","","Rounded cells");const $t=t(B,"p","egInsight");$t.textContent=Q.every(e=>e===1)?"Changing the inputs left gain, equity DD and trade count unchanged in both periods.":"Distinct results across these settings · "+Q[0]+" in training, "+Q[1]+" in the check.";const _=t(ut,"div","egCompare"),xt=t(_,"div","egPair"),yt=t(xt,"div"),At=t(xt,"div");t(yt,"span","","Selected");const Rt=t(yt,"strong"),Bt=t(At,"span"),Gt=t(At,"strong"),Ct=Z(_,"egActions","Comparison baseline"),Pt=K(Ct,"Pin selection",()=>{b!==v&&(b=v,P())}),vt=K(Ct,"Use initial",()=>{b!==F&&(b=F,P())});vt.setAttribute("aria-label","Use initial inputs for comparison"),t(_,"p","egNote","Pin a combination, then select another to compare.");const zt=i.map((e,s)=>{const r=t(_,"table","egResults"),n=t(r,"caption");t(n,"strong","",e),t(n,"span","",T[s]);const a=t(t(r,"thead"),"tr"),y=["Metric","Selected","Initial","Change"].map(m=>t(a,"th","",m));y.forEach(m=>{m.scope="col"});const u=t(r,"tbody"),A=d.map(m=>{const C=t(u,"tr");t(C,"th","",m).scope="row";const O=t(C,"td","egValue"),V=t(C,"td","egBase"),Ht=t(C,"td","egDiff");return[O,t(V,"span"),t(Ht,"span")]});return{baseTitle:y[2],cells:A}});t(x,"p","egNote egFoot","Stronger colors show larger amounts. Change is selected minus initial or pinned. Equity drawdown (DD) changes are in percentage points (pp). These periods differ in length. No new test runs here.");const rt=t(x,"div","egSr");rt.setAttribute("role","status"),rt.setAttribute("aria-atomic","true");function ot(e){p[e]&&(v=e,P(),h?.(Y.map(s=>s.selectedIndex)))}function Nt(e,s,r,n,a){e.textContent=j(s-r,n,!0);const u=p[v].results[a][2]&&p[b].results[a][2]?n===0?s-r:n===1?r-s:0:0;e.dataset.direction=u>0?"up":u<0?"down":"flat"}function P(){const e=b===F?"Initial":"Pinned";Y.forEach((n,a)=>{n.selectedIndex=p[v].coords[a]}),G.selectedIndex=f,Lt.forEach((n,a)=>n.setAttribute("aria-pressed",String(N===a)));const s=Math.max(1,...p.map(n=>Math.abs(n.results[N][f])));Ut.textContent=i[N]+" "+d[f]+". "+(H?"A in rows, B in columns. ":"")+"Use arrow keys to select a combination.",et.forEach((n,a)=>{const y=p[a],u=y.results[N],A=u[f],m=!u[2]&&f!==2;n.textContent=m?"—":St(A,f),n.tabIndex=a===v?0:-1,n.setAttribute("aria-pressed",String(a===v)),n.className=(a===b?"egReference ":"")+(!A||m?"egBlank":f?"egBlue":A<0?"egLoss":"egGain"),n.style.setProperty("--egLevel",String(m?0:Math.sqrt(Math.abs(A)/s)));const C=J(a)+(a===F?", initial":"")+(a===b&&b!==F?", pinned":"")+". "+i[N]+". "+It(y,N);n.setAttribute("aria-label",n.textContent+" · "+C),n.title=C}),Tt.textContent=e,qt.textContent=f===2?"0 = no trades":"— No trades";const r=p[v].results[N];ht.textContent=i[N]+" · "+d[f],bt.textContent=!r[2]&&f!==2?"No trades":j(r[f],f),Ft.textContent="vs "+e.toLowerCase(),Nt(wt,r[f],p[b].results[N][f],f,N),Pt.setAttribute("aria-disabled",String(b===v)),vt.setAttribute("aria-disabled",String(b===F)),Rt.textContent=lt(v),Gt.textContent=lt(b),Bt.textContent=e,zt.forEach(({baseTitle:n,cells:a},y)=>{n.textContent=e,a.forEach(([u,A,m],C)=>{const O=p[v].results[y][C],V=p[b].results[y][C];u.textContent=j(O,C),A.textContent=j(V,C),A.parentElement.dataset.label=e,Nt(m,O,V,C,y)})}),rt.textContent="Selected "+J(v)+". "+ht.textContent+" "+bt.textContent+". Change "+wt.textContent+" versus "+e+" "+J(b)+".",k?.({selected:v,base:b,period:N,metric:f})}return P(),X}U.EAGrid=Object.freeze({mount:Et})})(window),(()=>{function U(E,d,i,T){const I=Number.isInteger(d)&&d>0&&d<=3258,M=!I&&typeof i=="string"&&/^b\d{3}$/i.test(i)&&+i.slice(1),g=document.createElement("span");g.className="giMark",g.setAttribute("aria-hidden","true");const q=String(T||"").match(/\b[a-z0-9]/gi);if(g.dataset.initials=q?q.slice(0,2).join("").toUpperCase():"EA",I||M){const D=I?d:M,j=I?D%16:(D^D>>4^8)&15;g.dataset.code=I?String(D):i.toUpperCase(),g.style.setProperty("--gi-p",(j%4*100/3).toFixed(3)+"% "+((j>>2)*32.6).toFixed(2)+"%"),g.style.setProperty("--gi-c",["#ffd477","#85e9ee","#cab6ff","#94e8c5","#ffbc98"][(D+(D>>4))%5])}return E.classList.add("giHost"),E.querySelector(":scope > .giMark")?.remove(),E.prepend(g),g}window.GoldIdentity={mark:U}})();function sourceKey(U){if(typeof U!="string"||U.length>4096||/[\\\0-\x1f\x7f]/.test(U))return null;const E=/^https:\/\/([\w.-]+)(\/[^?#]*)?(?:\?([^#]*))?(#.*)?$/i.exec(U.trim());if(!E)return null;let[,d,i="",T,I=""]=E;if(d=d.toLowerCase(),!"ea-bank.com eabuild.app fansdeltrading.com forexflexea.com forexstore.com gist.github.com github.com gitlab.com gogold.me goldcatalyst-ea.com goldscalpers.com goldtriengine.com hotmart.com jayucapitallabs.com trexa.id www.fxautomater.com www.gogojungle.co.jp www.happyforex.de www.metatraderkit.com www.mql5.com mql5.com www.wallstreet-forex.com xaurfor.com".split(" ").includes(d)||/%2f/i.test(i))return null;try{i=decodeURIComponent(i)}catch{return null}if(/[\\?#\0-\x1f\x7f]|\/\/|\/\.{1,2}(\/|$)/.test(i))return null;i=i.replace(/\/$/,"");const M=new URLSearchParams(T&&"?"+T);if(d==="www.mql5.com"||d==="mql5.com"){if(M.has("id"))return null;const g=/^\/(?:(?:en|ru|zh|es|pt|ja|de|ko|fr|it|tr)\/)?((?:market\/product|code)\/[1-9]\d*)$/.exec(i);return g&&g[1]}if(d==="gist.github.com"){if(!/^#file-[\w-]+$/.test(I))return null;i+=I}if(d==="www.metatraderkit.com"&&i==="/product.php"){const g=M.getAll("id");if(g.length!==1||!/^[1-9]\d*$/.test(g[0])||T.includes(";"))return null;i+="?id="+g[0],M.delete("id")}for(const g of M.keys())if(!/^(utm(_\w+)?|source|ref|src|gclid|fbclid|campaign|tracking|raw|plain)$/i.test(g))return null;return d+i}window.GoldSourceKey=sourceKey;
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
  function show(records,{id,listing,changed,onPublicPick,onPublicClose,restoreGrid,saveGrid}){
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
    let clearChart,clearGrid;
    function reset(){
      clearChart?.();clearGrid?.();clearChart=clearGrid=null;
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
      if(pageLink)pageLink.href=url(bot,picked.get(bot));
      el(item,'p','Build '+bot.id+' · '+(bot.preset?bot.preset+' inputs':'Inventory only')+' · '+bot.status+' in this benchmark');
      const months=el(item,'div','','esMonths');
      summary(months,'March 2026 · initial test',bot.march,bot.status);
      summary(months,'August 2026 · different feed',bot.august,'No follow-up');
      el(item,'p','Historical MT5 tick tests on XAUUSD.XB · M5 · separate $10,000 starts. August covered profitable March builds only. Fees and sizing vary. No live performance is established.');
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
      const valid=(n,size)=>Number.isInteger(n)&&n>=0&&n<size;
      const size=bot.grid?.rows.length;
      const comparison=previousGrid&&previousGrid.id===bot.id&&previousGrid.pin===pin&&
        valid(previousGrid.selected,size)&&valid(previousGrid.base,size)&&
        valid(previousGrid.period,2)&&valid(previousGrid.metric,3)?previousGrid:null;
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
          saveGrid?.({id:bot.id,pin,selected,base,period,metric});
          pageLink.setAttribute('href',pageLink.pathname+'#set='+[bot.id,selected,base,period,metric,pin].join('.'));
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
      for(const b of rows)field.add(new Option(b.name+' · '+b.id+' · '+b.status,b.id));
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
  window.EAStudy=Object.freeze({read,benchmark,show,terms,url,picked:bot=>picked.get(bot)?.slice(),remember:(bot,coords)=>picked.set(bot,coords.slice()),close:()=>active?.()});
})();
