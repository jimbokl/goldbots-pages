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
(At=>{"use strict";const z=[100,1e4,1],F=["Gain","Equity DD","Trades"],S=["Training","Check"],wt=["Oct 2025 – Mar 2026","Apr – May 2026"],vt=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),Ct=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:4}),Nt=new Intl.NumberFormat("en-US"),H=r=>r?"B":"A",tt=r=>r<0?"−":r>0?"+":"";function L(r,i,c=!1){const p=[vt,Ct,Nt][i].format(Math.abs(r)/z[i]);return(c||!i?tt(r):"")+(i===0?"$":"")+p+(i===1?c?" pp":"%":"")}function It(r,i){const c=Math.abs(r)/z[i];let p;return c>=1e3?p=Number((c/1e3).toFixed(c<1e5?1:0))+"k":c>0&&c<.01?p="<0.01":p=String(Number(c.toFixed(c<10?2:c<100?1:0))),(i===0?tt(r):"")+p}function v(r){if(!r)throw Error("Invalid settings grid")}function et(r){return v(Array.isArray(r)&&r.length===3),z.map((i,c)=>{const p=r[c],f=Math.round(p*i);return v(typeof p=="number"&&Number.isSafeInteger(f)&&Math.abs(f)<=Number.MAX_SAFE_INTEGER/2&&f/i===p&&(!c||p>=0)),f})}function St(r){v(r&&r.axes&&typeof r.axes=="object"&&!Array.isArray(r.axes));const i=Object.entries(r.axes);v(i.length===1||i.length===2);for(const[f,C]of i){v(/^[A-Za-z_]\w{0,63}$/.test(f)&&Array.isArray(C)&&C.length===3);let E=0;for(const t of C)v(typeof t=="string"&&t.length<=24&&/^\d+(?:\.\d+)?$/.test(t)&&Number(t)>E),E=Number(t)}const c=3**i.length;v(Array.isArray(r.rows)&&r.rows.length===c);const p=Array(c);for(const f of r.rows){v(Array.isArray(f)&&f.length===3);const[C,E,t]=f;v(Array.isArray(C)&&C.length===i.length);let b=0;for(const N of C)v(Number.isInteger(N)&&N>=0&&N<3),b=b*3+N;v(!p[b]),p[b]={coords:[...C],values:i.map((N,D)=>N[1][C[D]]),results:[et(E),et(t)]}}return{axes:i,rows:p}}function Et(r,i,{coords:c,onChange:p,comparison:f,onComparison:C}={}){const E=r.ownerDocument;function t(e,s,o,n){const a=E.createElement(s);return o&&(a.className=o),n!=null&&(a.textContent=n),e&&e.append(a),a}const b=t(null,"section","eaGrid");b.setAttribute("aria-label","Recorded settings");const N=new AbortController,D=(e,s,o)=>e.addEventListener(s,o,{signal:N.signal});function O(){N.abort(),b.remove()}function R(e,s,o){const n=t(e,"button","",s);return n.type="button",D(n,"click",o),n}function P(e,s,o){const n=t(e,"div",s);return n.setAttribute("role","group"),n.setAttribute("aria-label",o),n}const nt=t(b,"div","egHead");if(t(nt,r.closest(".esItem")?"h4":"h2","egTitle","Recorded settings"),r.replaceChildren(b),!i?.grid)return t(b,"p","egNote","No tested input combinations are recorded here. A single report cannot show how changing settings affected results."),O;let st;try{st=St(i.grid)}catch{return t(b,"p","egNote","Settings unavailable. The recorded grid is incomplete or inconsistent, so no comparison is shown."),O}const{axes:U,rows:u}=st,B=U.length===2,I=B?4:1;let A=Array.isArray(c)&&c.length===U.length&&c.every(e=>Number.isInteger(e)&&e>=0&&e<=2)?c.reduce((e,s)=>e*3+s,0):I,h=I,w=1,d=0;const V=(e,s)=>Number.isInteger(e)&&e>=0&&e<s;f&&V(f.base,u.length)&&V(f.period,S.length)&&V(f.metric,F.length)&&({base:h,period:w,metric:d}=f);const ot=e=>u[e].values.map((s,o)=>H(o)+" "+s).join(" · "),_=e=>u[e].values.map((s,o)=>U[o][0]+" "+s).join(", "),Dt=(e,s)=>e.results[s].map((o,n)=>F[n]+" "+L(o,n)).join(", "),K=S.map((e,s)=>new Set(u.map(o=>o.results[s].join("/"))).size);t(nt,"span","egCount",u.length+" combinations"),i.preset==="Locked"&&t(b,"p","esWarning","The OHLC grid starts at its center. This file does not identify which inputs were locked for the separate tick tests."),t(b,"p","egNote","Historical MT5 tester · XAUUSD.XB · M5 · 1-minute OHLC · $10,000 start. Choose inputs or select a cell.");const rt=t(b,"div","egBody"),M=t(rt,"div","egExplore"),Mt=P(M,"egInputs","Recorded input values"),$=U.map(([e,s],o)=>{const n=t(Mt,"label"),a=t(n,"span");t(a,"b","",H(o));const m=t(a,"span");e.split(/(?<=[a-z])(?=[A-Z])|(?<=_)/).forEach((x,g)=>{g&&t(m,"wbr"),m.append(x)});const l=t(n,"select");l.setAttribute("aria-label",H(o)+" "+e);for(const[x,g]of s.entries()){const y=t(l,"option","",g+(x===1?" · initial":""));y.value=g}return D(l,"change",()=>{l.selectedIndex<0||Y($.reduce((x,g)=>x*3+g.selectedIndex,0))}),l}),at=t(M,"div","egTools"),Tt=P(at,"egTabs","Map period"),kt=S.map((e,s)=>R(Tt,e,()=>{w=s,k()})),T=t(at,"select");T.setAttribute("aria-label","Map metric");for(const e of["Gain · USD","Equity DD · %","Trades"])t(T,"option","",e);D(T,"change",()=>{T.selectedIndex>=0&&(d=T.selectedIndex,k())});const X=t(M,"table","egMap"),Ft=t(X,"caption","egSr"),it=t(t(X,"thead"),"tr");B&&t(it,"th","","A ↓ B →");for(const e of U.at(-1)[1])t(it,"th","",e).scope="col";const Lt=t(X,"tbody"),Z=[];let W;u.forEach((e,s)=>{s%3===0&&(W=t(Lt,"tr"),B&&(t(W,"th","",e.values[0]).scope="row"));const o=R(t(W,"td"),"",()=>Y(s));Z.push(o),D(o,"keydown",n=>{if(n.altKey||n.ctrlKey||n.metaKey)return;const a=s%3,m=B?3:1,l={ArrowLeft:a?s-1:s,ArrowRight:a<2?s+1:s,ArrowUp:s-m,ArrowDown:s+m,Home:0,End:u.length-1}[n.key];Number.isInteger(l)&&(n.preventDefault(),!(!u[l]||l===s)&&(Y(l),Z[l].focus()))})});const ct=t(M,"div","egSnapshot"),lt=t(ct,"div"),ut=t(ct,"div"),dt=t(lt,"span"),gt=t(lt,"strong"),Ut=t(ut,"span"),pt=t(ut,"strong"),J=t(M,"div","egKey"),Bt=t(J,"span","egMarker"),Rt=t(J,"span");t(J,"span","","Rounded cells");const jt=t(M,"p","egInsight");jt.textContent=K.every(e=>e===1)?"Changing the inputs left gain, equity DD and trade count unchanged in both periods.":"Distinct results across these settings · "+K[0]+" in training, "+K[1]+" in the check.";const j=t(rt,"div","egCompare"),ht=t(j,"div","egPair"),ft=t(ht,"div"),bt=t(ht,"div");t(ft,"span","","Selected");const qt=t(ft,"strong"),Gt=t(bt,"span"),zt=t(bt,"strong"),mt=P(j,"egActions","Comparison baseline"),Ht=R(mt,"Pin selection",()=>{h!==A&&(h=A,k())}),xt=R(mt,"Use initial",()=>{h!==I&&(h=I,k())});xt.setAttribute("aria-label","Use initial inputs for comparison"),t(j,"p","egNote","Pin a combination, then select another to compare.");const Ot=S.map((e,s)=>{const o=t(j,"table","egResults"),n=t(o,"caption");t(n,"strong","",e),t(n,"span","",wt[s]);const a=t(t(o,"thead"),"tr"),m=["Metric","Selected","Initial","Change"].map(g=>t(a,"th","",g));m.forEach(g=>{g.scope="col"});const l=t(o,"tbody"),x=F.map(g=>{const y=t(l,"tr");t(y,"th","",g).scope="row";const q=t(y,"td","egValue"),G=t(y,"td","egBase"),Pt=t(y,"td","egDiff");return[q,t(G,"span"),t(Pt,"span")]});return{baseTitle:m[2],cells:x}});t(b,"p","egNote egFoot","Stronger colors show larger amounts. Change is selected minus initial or pinned. Equity drawdown (DD) changes are in percentage points (pp). These periods differ in length. No new test runs here.");const Q=t(b,"div","egSr");Q.setAttribute("role","status"),Q.setAttribute("aria-atomic","true");function Y(e){u[e]&&(A=e,k(),p?.($.map(s=>s.selectedIndex)))}function yt(e,s,o,n,a){e.textContent=L(s-o,n,!0);const l=u[A].results[a][2]&&u[h].results[a][2]?n===0?s-o:n===1?o-s:0:0;e.dataset.direction=l>0?"up":l<0?"down":"flat"}function k(){const e=h===I?"Initial":"Pinned";$.forEach((n,a)=>{n.selectedIndex=u[A].coords[a]}),T.selectedIndex=d,kt.forEach((n,a)=>n.setAttribute("aria-pressed",String(w===a)));const s=Math.max(1,...u.map(n=>Math.abs(n.results[w][d])));Ft.textContent=S[w]+" "+F[d]+". "+(B?"A in rows, B in columns. ":"")+"Use arrow keys to select a combination.",Z.forEach((n,a)=>{const m=u[a],l=m.results[w],x=l[d],g=!l[2]&&d!==2;n.textContent=g?"—":It(x,d),n.tabIndex=a===A?0:-1,n.setAttribute("aria-pressed",String(a===A)),n.className=(a===h?"egReference ":"")+(!x||g?"egBlank":d?"egBlue":x<0?"egLoss":"egGain"),n.style.setProperty("--egLevel",String(g?0:Math.sqrt(Math.abs(x)/s)));const y=_(a)+(a===I?", initial":"")+(a===h&&h!==I?", pinned":"")+". "+S[w]+". "+Dt(m,w);n.setAttribute("aria-label",n.textContent+" · "+y),n.title=y}),Bt.textContent=e,Rt.textContent=d===2?"0 = no trades":"— No trades";const o=u[A].results[w];dt.textContent=S[w]+" · "+F[d],gt.textContent=!o[2]&&d!==2?"No trades":L(o[d],d),Ut.textContent="vs "+e.toLowerCase(),yt(pt,o[d],u[h].results[w][d],d,w),Ht.setAttribute("aria-disabled",String(h===A)),xt.setAttribute("aria-disabled",String(h===I)),qt.textContent=ot(A),zt.textContent=ot(h),Gt.textContent=e,Ot.forEach(({baseTitle:n,cells:a},m)=>{n.textContent=e,a.forEach(([l,x,g],y)=>{const q=u[A].results[m][y],G=u[h].results[m][y];l.textContent=L(q,y),x.textContent=L(G,y),x.parentElement.dataset.label=e,yt(g,q,G,y,m)})}),Q.textContent="Selected "+_(A)+". "+dt.textContent+" "+gt.textContent+". Change "+pt.textContent+" versus "+e+" "+_(h)+".",C?.({selected:A,base:h,period:w,metric:d})}return k(),O}At.EAGrid=Object.freeze({mount:Et})})(window);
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
    if(hash!=='e142a110ef4577eea430e2a810a949b399385b520b88e437f506e749c2e6f683')throw Error('Benchmark changed');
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
  function terms(bot){
    if(!bot?.costs)return '';
    const [commission,swap]=bot.costs;
    return 'March 2–31 · Net includes commission '+usd(commission/100)+' and swap '+usd(swap/100)+'. Other execution costs may differ.'+
      (bot.orderRejected?' At least one order was rejected.':'')+
      (bot.closeUnchecked?' The advisor does not confirm that its close order succeeded.':'');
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
      if(pageLink)pageLink.href='/experts/mt5/benchmarks/'+bot.id.toLowerCase()+'/';
      el(item,'p','Build '+bot.id+' · '+(bot.preset?bot.preset+' inputs':'Inventory only')+' · '+bot.status+' in this benchmark');
      const months=el(item,'div','','esMonths');
      summary(months,'March 2026 · initial test',bot.march,bot.status);
      summary(months,'August 2026 · different feed',bot.august,'No follow-up');
      el(item,'p','Historical MT5 tick tests on XAUUSD.XB · M5 · separate $10,000 starts. August covered profitable March builds only. Fees and sizing vary. No live performance is established.');
      if(builtIn&&bot.costs)el(item,'p',terms(bot),bot.orderRejected?'esCaution':'');
      if(bot.march?.[2]&&bot.march[3]){
        const chart=el(item,'div','','esChart');
        clearChart=EABalance.mount(chart,{name:bot.name,month:'2026-03',initialCents:1000000,balances:bot.march[3]});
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
  window.EAStudy=Object.freeze({read,benchmark,show,terms,picked:bot=>picked.get(bot)?.slice(),remember:(bot,coords)=>picked.set(bot,coords.slice()),close:()=>active?.()});
})();
