window.GoldFitVersions={solo:"412fec862f344a7b57d850bc",team:"c6b6a4a1a2c6e63586e29a72"};
if(window.goldMarketHome){
// Cost attribution for the historical calendar only. Entries and exits stay fixed.
;(()=>{
 'use strict';
 const dollars=cents=>(cents<0?'−':'')+'$'+(Math.abs(cents)/100).toFixed(2);
 function breakdown(row){
   if(!row?.trades||row.events?.length!==row.trades)return null;
   let net=0,stops=0,beyond=0,extra=0;
   for(const e of row.events){
     if(!e.close||!Number.isFinite(e.pnl))return null;
     const c=Math.round(e.pnl*100);
     net+=c;
     if(e.reason==='Stop'){
       stops++;
       if(c< -520){beyond++;extra+=-520-c}
     }
   }
   if(Math.abs(row.gain*1000-net)>.0001)return null;
   const fee=20*row.trades;
   return {net,fee,gross:net+fee,stops,beyond,extra};
 }
 function render(root,rows,focus){
   if(!root)return;
   const group=rows.map(breakdown).filter(Boolean);
   const item=breakdown(focus);
   root.hidden=!item||!group.length;
   if(root.hidden){root.replaceChildren();return}
   const green=group.filter(r=>r.net>0).length;
   const gross=group.filter(r=>r.gross>0).length;
   const label=green+' of '+group.length+' profitable after fees';
   const add=(tag,text,cls)=>{
     const n=document.createElement(tag);n.textContent=text;
     if(cls)n.className=cls;
     root.append(n);
     return n;
   };
   root.replaceChildren();
   add('summary',label+' · See why');
   add('p','These are GoldBots opening-range presets. External MT5 advisors use their own code and do not enter these standings.');
   add('p',gross+' of '+group.length+' traded presets were positive before modeled fees. '+green+' remained positive after $0.20 per round trip. The comparison holds fills fixed.');
   add('strong',focus.name+' · '+focus.trades+' trades');
   const bridge=add('div','', 'gbBridge');
   for(const [name,value] of [['Before fees',item.gross],['Modeled fees',-item.fee],['After fees',item.net]]){
     const n=document.createElement('span');n.textContent=name;
     const b=document.createElement('b');b.textContent=dollars(value);n.append(b);bridge.append(n);
   }
   if(item.stops)add('p',item.beyond+' of '+item.stops+' stop exits lost more than $5 before fees. The excess totaled '+dollars(item.extra)+' and is already included.');
   add('p','Exits use 30-minute observations. A stop can fill beyond the planned level, while a target caps a gain. Prices between samples are unknown. Tick-by-tick testing can give different results.');
   const a=add('a','Check a report from MT5 ↗');a.href='/gold-ea-mt5/#compare';
 }
 window.GoldAttribution={breakdown,render};
})();

(() => {
  'use strict';
  const root = document.getElementById('goldChart');
  if (!root) return;

  const ranges = {'1h':3600, '6h':21600, '1d':86400, All:Infinity};
  const calendar = {'1W':604800, '1M':2592000, '3M':7776000, All:Infinity};
  const month = new Intl.DateTimeFormat('en-US', {month:'short',timeZone:'UTC'});
  let daily = false;
  const gold = '#ffcb54', entry = '#61edd7', exit = '#c5afff';
  const money = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'});
  const exact = new Intl.NumberFormat('en-US', {
    style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:20
  });
  const date = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',timeZone:'UTC'});
  const clamp = (n, min, max) => Math.max(min,Math.min(n,max));
  const price = n => money.format(n);
  const levelPrice = n => n<1e-20 ? '$'+n : exact.format(n);
  const day = t => date.format(t*1000);
  const clock = (t, seconds=false) => new Date(t*1000).toISOString().slice(11,seconds?19:16);
  const valid = (t,p) => Number.isFinite(t) && t>0 && t<8.64e12 && Number.isFinite(p) && p>0;

  function element(parent, tag, klass, text) {
    const node = document.createElement(tag);
    node.className = klass;
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  function svg(parent, tag, attrs={}, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  function label(parent,x,y,text,anchor='start',klass='') {
    return svg(parent,'text',{x,y,'text-anchor':anchor,class:klass},text);
  }
  function dot(parent,cx,cy,r,fill,attrs) {
    return svg(parent,'circle',{cx,cy,r,fill,...attrs});
  }

  const bar = element(root,'div','gc-bar');
  const tabs = element(bar,'div','gc-tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','Gold price history');
  const key = element(bar,'div','gc-key');
  const title = element(key,'b','gc-name');
  const openKey = element(key,'span','gc-in','Entry');
  const closeKey = element(key,'span','gc-out','Exit');
  const plot = element(root,'div','gc-plot');
  const paper = svg(plot,'svg',{'aria-hidden':'true'});
  const empty = element(plot,'div','gc-empty','No gold price samples available');
  const levelsKey = element(root,'div','gc-levels');
  levelsKey.id = 'gc-paper-levels';
  levelsKey.setAttribute('role','group');
  let position = null;
  let range = 'All', history = [], trades = [], rows = [], marks = [], breaks = [];
  let width, right, bottom, layer, selected = null;
  let gap = Infinity;

  for (const name of Object.keys(ranges)) {
    const button = element(tabs,'button','',name);
    button.type = 'button';
    button.onclick = () => {range=button.textContent; selected=null; draw();};
  }

  // The event ledger decides whether a position is open. An intervening spot
  // mark can pass a threshold without being an executable decision sample.
  function matchPosition(levels,events) {
    if (!levels || daily || !history.length || !Array.isArray(events) || !events.length) return null;
    const {open,side,entry,stop,target} = levels;
    const active = events.at(-1);
    if (!active || active.close!==null || active.exit!=null ||
        (active.reason!==undefined && active.reason!=='Open') ||
        active.side!==side || active.open!==open || active.entry!==entry ||
        !Number.isSafeInteger(open) || open>history.at(-1).t ||
        ![entry,stop,target].every(p=>valid(open,p) && p<=Number.MAX_SAFE_INTEGER)) return null;
    if (side==='Long' ? !(stop<entry && entry<target) :
        side==='Short' ? !(target<entry && entry<stop) : true) return null;
    for (let i=0;i<events.length-1;i++) {
      const e = events[i];
      if (!e || !Number.isSafeInteger(e.close) || !(e.open<=e.close && e.close<open) ||
          e.reason==='Open') return null;
    }
    return {open,side,entry,stop,target};
  }

  function showPosition() {
    levelsKey.replaceChildren();
    levelsKey.hidden = !position;
    root.toggleAttribute('data-paper',!!position);
    if (!position) {
      plot.removeAttribute('aria-describedby');
      levelsKey.removeAttribute('aria-label');
      return;
    }
    const header = element(levelsKey,'div','gc-level-head');
    const pair = element(levelsKey,'div','gc-level-pair');
    element(header,'span','gc-position','Paper · '+position.side);
    const summary = ['Open paper position',position.side];
    for (const [field,label] of [['entry','Entry'],['stop','Stop'],['target','Target']]) {
      const cell = element(field==='entry'?header:pair,'span','gc-amount gc-amount-'+field);
      element(cell,'span','gc-caption',label);
      const value = levelPrice(position[field]);
      element(cell,'b','',value);
      summary.push(label+' '+value);
    }
    levelsKey.setAttribute('aria-label',summary.join(', '));
    plot.setAttribute('aria-describedby',levelsKey.id);
  }

  // Pack the three labels in price order. A leader connects each displaced
  // label to its actual level. Never move a line or add a price sample.
  function tags(y,last,top) {
    const list = [{kind:'last',p:last.p}];
    if (position) list.push({kind:'stop',p:position.stop},{kind:'target',p:position.target});
    list.sort((a,b)=>b.p-a.p);
    const i = list.findIndex(v=>v.kind==='last');
    const gap = 26;
    list[i].at = clamp(y(last.p),top+i*gap,bottom-(list.length-1-i)*gap);
    for (let j=i-1;j>=0;j--) list[j].at = Math.min(y(list[j].p),list[j+1].at-gap);
    for (let j=i+1;j<list.length;j++) list[j].at = Math.max(y(list[j].p),list[j-1].at+gap);
    return list;
  }

  function update(points,events=[],name='',dailyView=false,levels=null) {
    if (daily !== dailyView) {
      daily = dailyView;
      selected = null;
      range = 'All';
      const options = Object.keys(daily?calendar:ranges);
      Array.from(tabs.children).forEach((button,i)=>{button.textContent=options[i]});
    }
    history = Array.isArray(points) ? points.filter(v=>v && valid(v.t,v.p)) : [];
    position = matchPosition(levels,events);
    showPosition();
    // A long interval between successive observations breaks both line and fill.
    const steps = [];
    for (let i=1;i<history.length;i++) {
      const dt = history[i].t-history[i-1].t;
      if (dt>0) steps.push(dt);
    }
    steps.sort((a,b)=>a-b);
    gap = steps.length ? steps[Math.floor((steps.length-1)/2)]*1.8 : Infinity;
    trades = [];
    title.textContent = name || '';
    for (const e of Array.isArray(events)?events:[]) {
      if (!e) continue;
      const side = e.side==='Long' || e.side==='Short' ? e.side+' ' : '';
      if (valid(e.open,e.entry)) trades.push({t:e.open,p:e.entry,kind:'entry',side});
      if (valid(e.close,e.exit)) trades.push({t:e.close,p:e.exit,kind:'exit',side,pnl:e.pnl,reason:e.reason});
    }
    draw();
  }

  function draw() {
    for (const b of tabs.children) b.setAttribute('aria-pressed',String(b.textContent===range));
    width = plot.clientWidth;
    const height = plot.clientHeight;
    paper.replaceChildren();
    rows = []; marks = []; breaks = [];
    empty.hidden = !!history.length;
    key.hidden = true;
    if (!history.length || !width || !height) {
      selected = null;
      for (const attr of ['role','tabindex','aria-label','aria-valuemin','aria-valuemax','aria-valuenow','aria-valuetext']) plot.removeAttribute(attr);
      return;
    }
    const compact = width<500;
    const last = history[history.length-1];
    const start = Math.max(history[0].t,last.t-(daily?calendar:ranges)[range]);
    const samples = history.filter(v=>v.t>=start);
    const events = trades.filter(v=>v.t>=start && v.t<=last.t);
    key.hidden = !events.length && !title.textContent;
    openKey.hidden = !events.some(v=>v.kind==='entry');
    closeKey.hidden = !events.some(v=>v.kind==='exit');
    const left = 10, top = 14;
    const inset = position?14:9;
    right = width-(compact?67:77)-inset;
    bottom = height-29;
    const span = last.t-start;
    const x = t => span ? left+(t-start)/span*(right-left) : right;
    let low=last.p, high=last.p;
    for (const {p} of samples.concat(events)) {low=Math.min(low,p); high=Math.max(high,p);}
    if (position) {
      low = Math.min(low,position.stop,position.target);
      high = Math.max(high,position.stop,position.target);
    }
    const delta = Math.max(high-low, .05);
    const ideal = delta/(compact?3:4);
    const unit = Math.pow(10,Math.floor(Math.log10(ideal)));
    const step = [1,2,2.5,5,10].find(v=>v*unit>=ideal)*unit;
    const mid = (low+high)/2, extent = delta+step*.8;
    const y = p => top+(mid+extent/2-p)/extent*(bottom-top);
    const latest = y(last.p);
    const axes = tags(y,last,top);
    const defs = svg(paper,'defs');
    const fill = svg(defs,'linearGradient',{id:'gc-fill',x1:0,x2:0,y1:top,y2:bottom,gradientUnits:'userSpaceOnUse'});
    for (const [offset,opacity] of [[0,.38],[.55,.14],[1,.015]]) {
      svg(fill,'stop',{offset,'stop-color':'#ffb328','stop-opacity':opacity});
    }

    // Grid lines align to round prices and UTC times, independently of observed samples.
    const first = Math.ceil((mid-extent/2)/step)*step;
    for (let i=0;i<10;i++) {
      const tick = first+i*step, at = y(tick);
      if (at<top-.01) break;
      svg(paper,'path',{d:'M'+left+' '+at+'H'+(right+6),class:'gc-grid'});
      if (axes.every(tag=>Math.abs(tag.at-at)>19)) {
        const digits = step>=1 && Number.isInteger(step)?0:step>=.1 && Number.isInteger(step*10)?1:2;
        label(paper,width-4,at+4,'$'+tick.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}),'end');
      }
    }
    const target = span/Math.max(1,Math.floor((right-left)/68));
    const timeStep = [1,5,10,15,30,60,120,300,600,900,1800,3600,7200,10800,14400,21600,43200,86400,172800,345600,604800]
      .find(s=>s>=target) || Math.ceil(target/86400)*86400;
    let previous = -60;
    if (span>0) for (let t=Math.ceil(start/timeStep)*timeStep;t<=last.t;t+=timeStep) {
      const at = x(t), pos = Math.max(timeStep<60?28:22,at);
      if (pos-previous<53) continue;
      previous = pos;
      const midnight = t%86400===0;
      const caption = daily && timeStep>=2419200 ? month.format(t*1000)+' ’'+new Date(t*1000).toISOString().slice(2,4) :
        midnight || timeStep>=86400 ? day(t) : clock(t,timeStep<60);
      label(paper,pos,height-5,caption,'middle');
      svg(paper,'path',{d:'M'+at+' '+top+'V'+bottom,class:'gc-grid gc-vertical'});
    }
    label(paper,width-4,height-5,'UTC','end');

    const runs = [];
    let gapY = bottom-10;
    while (position && gapY>top+24 && axes.some(a=>Math.abs(y(a.p)-gapY+4)<10)) gapY-=16;
    let prior;
    for (const v of samples) {
      const point = {t:v.t,p:v.p,x:x(v.t),y:y(v.p)};
      if (!prior || (!daily && v.t-prior.t>gap)) {
        runs.push([]);
        if (prior) {
          breaks.push([prior.x,point.x]);
          if (point.x-prior.x>45) label(paper,(prior.x+point.x)/2,gapY,'GAP','middle','gc-gap');
        }
      }
      runs[runs.length-1].push(point);
      rows.push(point);
      prior = point;
    }
    for (const run of runs) {
      if (run.length===1) {dot(paper,run[0].x,run[0].y,2.5,gold); continue;}
      const path = 'M'+run.map(p=>p.x.toFixed(2)+' '+p.y.toFixed(2)).join('L');
      svg(paper,'path',{d:path+'V'+bottom+'H'+run[0].x+'Z',fill:'url(#gc-fill)'});
      svg(paper,'path',{d:path,class:'gc-tape'});
    }
    svg(paper,'path',{d:'M'+left+' '+latest+'H'+(right+(position?3:inset)),class:'gc-last'});
    for (const {kind,p,at} of axes) {
      const current = kind==='last', py = y(p), start = right+inset;
      if (!current) {
        svg(paper,'line',{x1:left,x2:right+3,y1:py,y2:py,class:'gc-level gc-'+kind,'data-price':p});
      }
      if (position) {
        svg(paper,'path',{d:'M'+(right+3)+' '+py+'L'+start+' '+at,class:'gc-leader gc-leader-'+kind});
      }
      svg(paper,'rect',{x:start,y:at-11,width:width-start-(current?0:1),height:22,rx:5,
        class:current?'gc-tag':'gc-tag-'+kind});
      label(paper,(width+start)/2,at+4,current?price(last.p):kind==='stop'?'Stop':'Target',
        'middle',current?'gc-quote':'gc-label-'+kind);
    }
    dot(paper,right,latest,9,gold,{opacity:.19});
    dot(paper,right,latest,4.5,gold,{stroke:'#211909','stroke-width':1.5,class:'gc-latest'});

    for (const event of events) {
      const a = x(event.t), b = y(event.p);
      const mark = {...event,x:a,y:b};
      marks.push(mark);
      rows.push(mark);
      const isEntry = mark.kind==='entry';
      const symbol = svg(paper,'g',{class:'gc-'+mark.kind,transform:'translate('+a+' '+b+')'});
      svg(symbol,'title',{},description(mark));
      const stroke = {stroke:'#0b1019','stroke-width':2};
      if (isEntry) dot(symbol,0,0,6,entry,stroke);
      else svg(symbol,'rect',{x:-5,y:-5,width:10,height:10,rx:1.5,transform:'rotate(45)',fill:exit,...stroke});
    }
    rows.sort((a,b)=>a.t-b.t);
    layer = svg(paper,'g',{class:'gc-inspect'});
    plot.tabIndex=0;
    plot.setAttribute('role','slider');
    plot.setAttribute('aria-label','Gold in USD. Use arrow keys to inspect samples and trades.');
    plot.setAttribute('aria-valuemin','0');
    plot.setAttribute('aria-valuemax',String(rows.length-1));
    const keep = selected ? rows.find(v=>v.t===selected.t && v.kind===selected.kind) : null;
    inspect(keep || null);
  }

  function stamp(v) { return daily ? new Date(v.t*1000).toISOString().slice(0,10)+' · '+clock(v.t) : day(v.t)+' · '+clock(v.t,true)+' UTC'; }
  function info(v) {
    if (!v.kind) return '';
    const reason = typeof v.reason==='string' && v.reason.length<=8 ? ' · '+v.reason : '';
    const pnl = Number.isFinite(v.pnl)?' · '+price(v.pnl):'';
    return v.side+v.kind+(v.kind==='exit'?reason+pnl:'');
  }
  function displayPrice(v) {
    return v.kind==='entry' && v.t===position?.open ? levelPrice(v.p) : price(v.p);
  }
  function description(v) { return [info(v),displayPrice(v),stamp(v)].filter(Boolean).join(', '); }
  function inspect(point) {
    if (!rows.length) return;
    layer.replaceChildren();
    selected = point;
    const v = point || rows[rows.length-1];
    plot.setAttribute('aria-valuenow',String(rows.indexOf(v)));
    plot.setAttribute('aria-valuetext',description(v));
    if (!point) return;
    const color = v.kind==='entry'?entry:v.kind==='exit'?exit:gold;
    svg(layer,'path',{d:'M'+v.x+' 4V'+bottom+'M5 '+v.y+'H'+(right+7),class:'gc-cursor'});
    dot(layer,v.x,v.y,8,color,{opacity:.22});
    dot(layer,v.x,v.y,4.5,color,{stroke:'#fff','stroke-width':1.5});
    const w = Math.min(width-4,v.kind?192:150), h = v.kind?74:55;
    const x = clamp(v.x+w+14<width ? v.x+13 : v.x-w-13,2,width-w-2);
    const y = v.y<bottom/2 ? bottom-h : 2;
    svg(layer,'rect',{x,y,width:w,height:h,rx:9,class:'gc-card'});
    label(layer,x+11,y+21,displayPrice(v),'start','gc-price');
    label(layer,x+11,y+40,stamp(v),'start','gc-detail');
    if (v.kind) label(layer,x+11,y+60,info(v),'start','gc-detail gc-note-'+v.kind);
  }

  function pointer(e) {
    if (!rows.length) return;
    const box = plot.getBoundingClientRect();
    const x=e.clientX-box.left,y=e.clientY-box.top;
    // On a narrow chart several markers can fit within one touch target.
    let event, nearest=13;
    for (const p of marks) {
      const d = Math.hypot(p.x-x,p.y-y);
      if (d<nearest) {event=p; nearest=d;}
    }
    if (event) return inspect(event);
    if (breaks.some(([from,to])=>x>from+4 && x<to-4)) return inspect(null);
    const distance = v => v.kind?Infinity:Math.abs(v.x-x);
    inspect(rows.reduce((best,p)=>distance(p)<distance(best)?p:best));
  }
  plot.addEventListener('pointermove',pointer);
  plot.addEventListener('pointerdown',e=>{
    if (!rows.length) return;
    plot.focus({preventScroll:true});
    pointer(e);
  });
  plot.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse') inspect(null);});
  plot.addEventListener('pointercancel',()=>inspect(null));
  plot.addEventListener('focus',()=>inspect(selected || rows[rows.length-1]));
  plot.addEventListener('blur',()=>inspect(null));
  plot.addEventListener('keydown',e=>{
    if (!rows.length) return;
    const i=selected ? rows.indexOf(selected) : rows.length-1;
    const keys = {Home:0,End:rows.length-1,ArrowRight:i+1,ArrowUp:i+1,ArrowLeft:i-1,ArrowDown:i-1,PageUp:i+10,PageDown:i-10};
    if (e.key==='Escape') return inspect(null);
    if (!Object.hasOwn(keys,e.key)) return;
    e.preventDefault();
    inspect(rows[clamp(keys[e.key],0,rows.length-1)]);
  });
  if (typeof ResizeObserver==='function') new ResizeObserver(draw).observe(plot);
  else window.addEventListener('resize',draw);
  window.GoldChart = {update};
  update([]);
})();

const bots=[{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":2,"mode":"fade","name":"Reversal 2h 1R","preset":"fade:2:1","rule":"Reversal \u00b7 2h \u00b7 1R","slug":"reversal-2h-1r","target":1.0,"version":"1"},{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":2,"mode":"fade","name":"Reversal 2h 1.5R","preset":"fade:2:1.5","rule":"Reversal \u00b7 2h \u00b7 1.5R","slug":"reversal-2h-1-5r","target":1.5,"version":"1"},{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":2,"mode":"fade","name":"Reversal 2h 2R","preset":"fade:2:2","rule":"Reversal \u00b7 2h \u00b7 2R","slug":"reversal-2h-2r","target":2.0,"version":"1"},{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":2,"mode":"fade","name":"Reversal 2h 2.5R","preset":"fade:2:2.5","rule":"Reversal \u00b7 2h \u00b7 2.5R","slug":"reversal-2h-2-5r","target":2.5,"version":"1"},{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":2,"mode":"fade","name":"Reversal 2h 3R","preset":"fade:2:3","rule":"Reversal \u00b7 2h \u00b7 3R","slug":"reversal-2h-3r","target":3.0,"version":"1"},{"bot":"goldbots-reversal","face":1,"family":"opening-range-reversal","hours":3,"mode":"fade","name":"Reversal 3h 1R","preset":"fade:3:1","rule":"Reversal \u00b7 3h \u00b7 1R","slug":"reversal-3h-1r","target":1.0,"version":"1"},{"bot":"goldbots-reversal","face":1,"family":"opening-range-reversal","hours":3,"mode":"fade","name":"Reversal 3h 1.5R","preset":"fade:3:1.5","rule":"Reversal \u00b7 3h \u00b7 1.5R","slug":"reversal-3h-1-5r","target":1.5,"version":"1"},{"bot":"goldbots-reversal","face":1,"family":"opening-range-reversal","hours":3,"mode":"fade","name":"Reversal 3h 2R","preset":"fade:3:2","rule":"Reversal \u00b7 3h \u00b7 2R","slug":"reversal-3h-2r","target":2.0,"version":"1"},{"bot":"goldbots-reversal","face":0,"family":"opening-range-reversal","hours":3,"mode":"fade","name":"Midas","preset":"fade:3:2.5","rule":"Reversal \u00b7 3h \u00b7 2.5R","slug":"midas","target":2.5,"version":"1"},{"bot":"goldbots-reversal","face":1,"family":"opening-range-reversal","hours":3,"mode":"fade","name":"Reversal 3h 3R","preset":"fade:3:3","rule":"Reversal \u00b7 3h \u00b7 3R","slug":"reversal-3h-3r","target":3.0,"version":"1"},{"bot":"goldbots-reversal","face":2,"family":"opening-range-reversal","hours":4,"mode":"fade","name":"Reversal 4h 1R","preset":"fade:4:1","rule":"Reversal \u00b7 4h \u00b7 1R","slug":"reversal-4h-1r","target":1.0,"version":"1"},{"bot":"goldbots-reversal","face":3,"family":"opening-range-reversal","hours":4,"mode":"fade","name":"Aurum II","preset":"fade:4:1.5","rule":"Reversal \u00b7 4h \u00b7 1.5R","slug":"aurum-ii","target":1.5,"version":"1"},{"bot":"goldbots-reversal","face":2,"family":"opening-range-reversal","hours":4,"mode":"fade","name":"Aurum","preset":"fade:4:2","rule":"Reversal \u00b7 4h \u00b7 2R","slug":"aurum","target":2.0,"version":"1"},{"bot":"goldbots-reversal","face":2,"family":"opening-range-reversal","hours":4,"mode":"fade","name":"Reversal 4h 2.5R","preset":"fade:4:2.5","rule":"Reversal \u00b7 4h \u00b7 2.5R","slug":"reversal-4h-2-5r","target":2.5,"version":"1"},{"bot":"goldbots-reversal","face":2,"family":"opening-range-reversal","hours":4,"mode":"fade","name":"Reversal 4h 3R","preset":"fade:4:3","rule":"Reversal \u00b7 4h \u00b7 3R","slug":"reversal-4h-3r","target":3.0,"version":"1"},{"bot":"goldbots-breakout","face":3,"family":"opening-range-breakout","hours":2,"mode":"break","name":"Breakout 2h 1R","preset":"break:2:1","rule":"Breakout \u00b7 2h \u00b7 1R","slug":"breakout-2h-1r","target":1.0,"version":"1"},{"bot":"goldbots-breakout","face":1,"family":"opening-range-breakout","hours":2,"mode":"break","name":"Onyx","preset":"break:2:1.5","rule":"Breakout \u00b7 2h \u00b7 1.5R","slug":"onyx","target":1.5,"version":"1"},{"bot":"goldbots-breakout","face":3,"family":"opening-range-breakout","hours":2,"mode":"break","name":"Breakout 2h 2R","preset":"break:2:2","rule":"Breakout \u00b7 2h \u00b7 2R","slug":"breakout-2h-2r","target":2.0,"version":"1"},{"bot":"goldbots-breakout","face":3,"family":"opening-range-breakout","hours":2,"mode":"break","name":"Breakout 2h 2.5R","preset":"break:2:2.5","rule":"Breakout \u00b7 2h \u00b7 2.5R","slug":"breakout-2h-2-5r","target":2.5,"version":"1"},{"bot":"goldbots-breakout","face":3,"family":"opening-range-breakout","hours":2,"mode":"break","name":"Breakout 2h 3R","preset":"break:2:3","rule":"Breakout \u00b7 2h \u00b7 3R","slug":"breakout-2h-3r","target":3.0,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":3,"mode":"break","name":"Breakout 3h 1R","preset":"break:3:1","rule":"Breakout \u00b7 3h \u00b7 1R","slug":"breakout-3h-1r","target":1.0,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":3,"mode":"break","name":"Breakout 3h 1.5R","preset":"break:3:1.5","rule":"Breakout \u00b7 3h \u00b7 1.5R","slug":"breakout-3h-1-5r","target":1.5,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":3,"mode":"break","name":"Breakout 3h 2R","preset":"break:3:2","rule":"Breakout \u00b7 3h \u00b7 2R","slug":"breakout-3h-2r","target":2.0,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":3,"mode":"break","name":"Breakout 3h 2.5R","preset":"break:3:2.5","rule":"Breakout \u00b7 3h \u00b7 2.5R","slug":"breakout-3h-2-5r","target":2.5,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":3,"mode":"break","name":"Breakout 3h 3R","preset":"break:3:3","rule":"Breakout \u00b7 3h \u00b7 3R","slug":"breakout-3h-3r","target":3.0,"version":"1"},{"bot":"goldbots-breakout","face":5,"family":"opening-range-breakout","hours":4,"mode":"break","name":"Breakout 4h 1R","preset":"break:4:1","rule":"Breakout \u00b7 4h \u00b7 1R","slug":"breakout-4h-1r","target":1.0,"version":"1"},{"bot":"goldbots-breakout","face":5,"family":"opening-range-breakout","hours":4,"mode":"break","name":"Breakout 4h 1.5R","preset":"break:4:1.5","rule":"Breakout \u00b7 4h \u00b7 1.5R","slug":"breakout-4h-1-5r","target":1.5,"version":"1"},{"bot":"goldbots-breakout","face":4,"family":"opening-range-breakout","hours":4,"mode":"break","name":"Helios","preset":"break:4:2","rule":"Breakout \u00b7 4h \u00b7 2R","slug":"helios","target":2.0,"version":"1"},{"bot":"goldbots-breakout","face":5,"family":"opening-range-breakout","hours":4,"mode":"break","name":"Breakout 4h 2.5R","preset":"break:4:2.5","rule":"Breakout \u00b7 4h \u00b7 2.5R","slug":"breakout-4h-2-5r","target":2.5,"version":"1"},{"bot":"goldbots-breakout","face":5,"family":"opening-range-breakout","hours":4,"mode":"break","name":"Breakout 4h 3R","preset":"break:4:3","rule":"Breakout \u00b7 4h \u00b7 3R","slug":"breakout-4h-3r","target":3.0,"version":"1"}],demo=[[1797811200,3691.5],[1797811500,3688.7],[1797811800,3690],[1797812100,3691],[1797812400,3695.8],[1797812700,3699.9],[1797813000,3702.9],[1797813300,3701.9],[1797813600,3704.9],[1797813900,3702.7],[1797814200,3703.2],[1797814500,3700.4],[1797814800,3703.4],[1797815100,3696],[1797815400,3694],[1797815700,3690.2],[1797816000,3688],[1797816300,3689.9],[1797816600,3688.4],[1797816900,3693.8],[1797817200,3693.1],[1797817500,3688],[1797817800,3689.4],[1797818100,3691.4],[1797818400,3688.5],[1797818700,3682],[1797819000,3679.7],[1797819300,3681.2],[1797819600,3678.5],[1797819900,3676.9],[1797820200,3672.5],[1797820500,3668.9],[1797820800,3668.6],[1797821100,3665.2],[1797821400,3667.5],[1797821700,3667.5],[1797822000,3668.9],[1797822300,3668.8],[1797822600,3667.3],[1797822900,3665.1],[1797823200,3662],[1797823500,3665.3],[1797823800,3666.9],[1797824100,3665.9],[1797824400,3668.8],[1797824700,3669.5],[1797825000,3670],[1797825300,3672.1],[1797825600,3675.2],[1797825900,3673.6],[1797826200,3671.2],[1797826500,3672.5],[1797826800,3671.1],[1797827100,3671.9],[1797827400,3673.5],[1797827700,3678],[1797828000,3680],[1797828300,3683.6],[1797828600,3686.8],[1797828900,3685],[1797829200,3685.4],[1797829500,3682.9],[1797829800,3680.8],[1797830100,3681.4],[1797830400,3678.9],[1797830700,3677.9],[1797831000,3678],[1797831300,3672.7],[1797831600,3673.9],[1797831900,3674.7],[1797832200,3674.6],[1797832500,3676.8],[1797832800,3677.2],[1797833100,3671.9],[1797833400,3673.8],[1797833700,3676.7],[1797834000,3676.1],[1797834300,3673.4],[1797834600,3675.7],[1797834900,3673.1],[1797835200,3673.9],[1797835500,3673.3],[1797835800,3671],[1797836100,3669.9],[1797836400,3670.5],[1797836700,3667],[1797837000,3668.1],[1797837300,3665.9],[1797837600,3666.1],[1797837900,3667.2],[1797838200,3669.5],[1797838500,3671.5],[1797838800,3670],[1797839100,3669.5],[1797839400,3669.7],[1797839700,3670.6],[1797840000,3668.6],[1797840300,3664.1],[1797840600,3662.8],[1797840900,3665.5],[1797841200,3661.8],[1797841500,3661.1],[1797841800,3662.3],[1797842100,3660.9],[1797842400,3660.2],[1797842700,3659.8],[1797843000,3661],[1797843300,3662.5],[1797843600,3662.9],[1797843900,3662.5],[1797844200,3662.7],[1797844500,3663.4],[1797844800,3661],[1797845100,3662.3],[1797845400,3662.4],[1797845700,3664.2],[1797846000,3664],[1797846300,3666.3],[1797846600,3666.9],[1797846900,3667],[1797847200,3666.5],[1797847500,3663.8],[1797847800,3662.9],[1797848100,3661.3],[1797848400,3663.2],[1797848700,3662.3],[1797849000,3663.4],[1797849300,3662.6],[1797849600,3662.8],[1797849900,3661.8],[1797850200,3660],[1797850500,3661.5],[1797850800,3661.7],[1797851100,3662.6],[1797851400,3665.9],[1797851700,3663.3],[1797852000,3662.8],[1797852300,3663],[1797852600,3662.8],[1797852900,3665.3],[1797853200,3661.8],[1797853500,3659.1],[1797853800,3658.8],[1797854100,3658.3],[1797854400,3660.6],[1797854700,3657.2],[1797855000,3657],[1797855300,3659.3],[1797855600,3657.6],[1797855900,3656.9],[1797856200,3655.9],[1797856500,3654.5],[1797856800,3653.2],[1797857100,3653.1],[1797857400,3654.5],[1797857700,3651.7],[1797858000,3655.3],[1797858300,3659.3],[1797858600,3659.3],[1797858900,3663.3],[1797859200,3659.2],[1797859500,3661],[1797859800,3657.8],[1797860100,3654],[1797860400,3654],[1797860700,3651.3],[1797861000,3644.1],[1797861300,3644.8],[1797861600,3645.3],[1797861900,3644],[1797862200,3643.7],[1797862500,3640.3],[1797862800,3644],[1797863100,3638.9],[1797863400,3642.2],[1797863700,3640.8],[1797864000,3646.8],[1797864300,3645],[1797864600,3650.6],[1797864900,3642.2],[1797865200,3641.9],[1797865500,3635.4],[1797865800,3636.6],[1797866100,3638.1],[1797866400,3639],[1797866700,3635.1],[1797867000,3634.6],[1797867300,3638.2],[1797867600,3635.3],[1797867900,3641.7],[1797868200,3641.6],[1797868500,3645.1],[1797868800,3647],[1797869100,3644.3],[1797869400,3645.9],[1797869700,3647.8],[1797870000,3645.7],[1797870300,3644.7],[1797870600,3645.5],[1797870900,3645],[1797871200,3644.8],[1797871500,3644.5],[1797871800,3644],[1797872100,3644.4],[1797872400,3644.6],[1797872700,3642],[1797873000,3639.1],[1797873300,3639.2],[1797873600,3639.9],[1797873900,3638.7],[1797874200,3637.4],[1797874500,3637.8],[1797874800,3641.7],[1797875100,3641.2],[1797875400,3639.9],[1797875700,3640.1],[1797876000,3639.2],[1797876300,3636.7],[1797876600,3633.9],[1797876900,3632.2],[1797877200,3631.4],[1797877500,3635.8],[1797877800,3636],[1797878100,3638],[1797878400,3637.4],[1797878700,3642.5],[1797879000,3639.9],[1797879300,3638],[1797879600,3635.6],[1797879900,3636.1],[1797880200,3636.7],[1797880500,3637.8],[1797880800,3637.7],[1797881100,3635],[1797881400,3632.7],[1797881700,3634.2],[1797882000,3637.3],[1797882300,3634],[1797882600,3636.4],[1797882900,3636.6],[1797883200,3634.9],[1797883500,3632.9],[1797883800,3630.5],[1797884100,3630.9],[1797884400,3630.3],[1797884700,3629.7],[1797885000,3631.9],[1797885300,3631.4],[1797885600,3633.1],[1797885900,3633.5],[1797886200,3633.2],[1797886500,3634.6],[1797886800,3634.4],[1797887100,3636.4],[1797887400,3635.6],[1797887700,3636.6],[1797888000,3636.3],[1797888300,3636.3],[1797888600,3634.5],[1797888900,3633.6],[1797889200,3633],[1797889500,3633.9],[1797889800,3635],[1797890100,3635.7],[1797894000,3635.6],[1797894300,3637.9],[1797894600,3639.8],[1797894900,3640.1],[1797895200,3643.6],[1797895500,3644],[1797895800,3644],[1797896100,3639.9],[1797896400,3640],[1797896700,3638.2],[1797897000,3642.5],[1797897300,3643.7],[1797897600,3641.1],[1797897900,3643.6],[1797898200,3642.6],[1797898500,3640.3],[1797898800,3639.2],[1797899100,3640.2],[1797899400,3640],[1797899700,3635.9],[1797900000,3634.3],[1797900300,3633.8],[1797900600,3631.3],[1797900900,3631.5],[1797901200,3632.1],[1797901500,3621.6],[1797901800,3625.5],[1797902100,3623],[1797902400,3625.4],[1797902700,3625],[1797903000,3624.8],[1797903300,3627.2],[1797903600,3635.9],[1797903900,3632.6],[1797904200,3630.8],[1797904500,3631.8],[1797904800,3630.2],[1797905100,3631.2],[1797905400,3630.9],[1797905700,3630.2],[1797906000,3633.5],[1797906300,3634.7],[1797906600,3634.2],[1797906900,3633.8],[1797907200,3629],[1797907500,3629.5],[1797907800,3630.6],[1797908100,3628],[1797908400,3627],[1797908700,3629.1],[1797909000,3632.4],[1797909300,3634.1],[1797909600,3639.1],[1797909900,3642],[1797910200,3639.7],[1797910500,3636.8],[1797910800,3633.7],[1797911100,3631.1],[1797911400,3630.7],[1797911700,3627],[1797912000,3628.7],[1797912300,3626.6],[1797912600,3624],[1797912900,3620.5],[1797913200,3619.8],[1797913500,3620.7],[1797913800,3616.4],[1797914100,3611.1],[1797914400,3614.2],[1797914700,3615.6],[1797915000,3617.2],[1797915300,3613.3],[1797915600,3613.1],[1797915900,3613],[1797916200,3614],[1797916500,3619.7],[1797916800,3622.7],[1797917100,3620.6],[1797917400,3619.9],[1797917700,3615.4],[1797918000,3615.7],[1797918300,3619.3],[1797918600,3620.6],[1797918900,3618.3],[1797919200,3623.8],[1797919500,3624.7],[1797919800,3622.4],[1797920100,3620.5],[1797920400,3619.2],[1797920700,3617.1],[1797921000,3616.3],[1797921300,3617],[1797921600,3613.9],[1797921900,3613.2],[1797922200,3610.2],[1797922500,3609.5],[1797922800,3609.5],[1797923100,3610.2],[1797923400,3611.7],[1797923700,3615.7],[1797924000,3617.2],[1797924300,3614.7],[1797924600,3613.8],[1797924900,3616.5],[1797925200,3611.2],[1797925500,3609.1],[1797925800,3611.5],[1797926100,3610.1],[1797926400,3612.1],[1797926700,3607.4],[1797927000,3606.3],[1797927300,3609.8],[1797927600,3610.4],[1797927900,3615.1],[1797928200,3613.5],[1797928500,3611.3],[1797928800,3611.5],[1797929100,3611.7],[1797929400,3609.5],[1797929700,3614.1],[1797930000,3617],[1797930300,3615.4],[1797930600,3611.3],[1797930900,3611.5],[1797931200,3609],[1797931500,3610.1],[1797931800,3608.4],[1797932100,3606.5],[1797932400,3604.2],[1797932700,3607.7],[1797933000,3606.1],[1797933300,3605],[1797933600,3603.2],[1797933900,3604.7],[1797934200,3601.7],[1797934500,3601.6],[1797934800,3599.9],[1797935100,3602],[1797935400,3602.5],[1797935700,3604.2],[1797936000,3606],[1797936300,3606.9],[1797936600,3604.3],[1797936900,3606.7],[1797937200,3605.3],[1797937500,3604.7],[1797937800,3604.6],[1797938100,3607],[1797938400,3608.7],[1797938700,3607],[1797939000,3606.5],[1797939300,3605.4],[1797939600,3602.3],[1797939900,3602.2],[1797940200,3602.8],[1797940500,3605.8],[1797940800,3606.1],[1797941100,3608.6],[1797941400,3606.8],[1797941700,3606.3],[1797942000,3606.5],[1797942300,3606.7],[1797942600,3603.6],[1797942900,3603.7],[1797943200,3598.9],[1797943500,3598.6],[1797943800,3594.1],[1797944100,3591.3],[1797944400,3588.2],[1797944700,3586.9],[1797945000,3590.2],[1797945300,3590.8],[1797945600,3594.6],[1797945900,3596.2],[1797946200,3597.8],[1797946500,3594.8],[1797946800,3597.8],[1797947100,3596.6],[1797947400,3595.9],[1797947700,3598.4],[1797948000,3601.8],[1797948300,3603.9],[1797948600,3607.4],[1797948900,3607.9],[1797949200,3607.2],[1797949500,3608.3],[1797949800,3611.2],[1797950100,3611.4],[1797950400,3613.1],[1797950700,3621.9],[1797951000,3629.5],[1797951300,3622.8],[1797951600,3623.8],[1797951900,3626.1],[1797952200,3627.6],[1797952500,3622.9],[1797952800,3626.8],[1797953100,3629.9],[1797953400,3629.2],[1797953700,3626.2],[1797954000,3624.4],[1797954300,3623.5],[1797954600,3622.9],[1797954900,3618.5],[1797955200,3620.1],[1797955500,3619],[1797955800,3615.8],[1797956100,3617.4],[1797956400,3613.7],[1797956700,3612.2],[1797957000,3610.4],[1797957300,3611.1],[1797957600,3613.7],[1797957900,3611.8],[1797958200,3611.9],[1797958500,3613.8],[1797958800,3612.5],[1797959100,3613.8],[1797959400,3611.5],[1797959700,3609.9],[1797960000,3607.3],[1797960300,3606.7],[1797960600,3603.4],[1797960900,3604],[1797961200,3604.3],[1797961500,3606.7],[1797961800,3604.1],[1797962100,3605.2],[1797962400,3604.5],[1797962700,3605.2],[1797963000,3603],[1797963300,3605.3],[1797963600,3605.5],[1797963900,3606.8],[1797964200,3606.9],[1797964500,3605.8],[1797964800,3607.6],[1797965100,3609.5],[1797965400,3608.5],[1797965700,3605.1],[1797966000,3607.5],[1797966300,3608.5],[1797966600,3611.1],[1797966900,3610.2],[1797967200,3608.5],[1797967500,3610.7],[1797967800,3609.9],[1797968100,3610.5],[1797968400,3612.6],[1797968700,3613.4],[1797969000,3612.3],[1797969300,3612.2],[1797969600,3611.1],[1797969900,3609.5],[1797970200,3607.4],[1797970500,3608.2],[1797970800,3606.8],[1797971100,3605.9],[1797971400,3609.4],[1797971700,3611.9],[1797972000,3612.7],[1797972300,3613.7],[1797972600,3613],[1797972900,3615.9],[1797973200,3616.7],[1797973500,3615.3],[1797973800,3615.1],[1797974100,3616.3],[1797974400,3615.7],[1797974700,3615.2],[1797975000,3615.5],[1797975300,3612.7],[1797975600,3613.5],[1797975900,3613.8],[1797976200,3614.3],[1797976500,3615.4],[1797980400,3618.4],[1797980700,3618.4],[1797981000,3619.2],[1797981300,3622.1],[1797981600,3619.1],[1797981900,3620.2],[1797982200,3621.1],[1797982500,3619.4],[1797982800,3619.5],[1797983100,3617.4],[1797983400,3617.2],[1797983700,3620.1],[1797984000,3620],[1797984300,3619.1],[1797984600,3619.1],[1797984900,3618.7],[1797985200,3616],[1797985500,3615.1],[1797985800,3617.4],[1797986100,3617.7],[1797986400,3616.4],[1797986700,3617],[1797987000,3619.2],[1797987300,3621],[1797987600,3619.5],[1797987900,3617.5],[1797988200,3617.5],[1797988500,3613.1],[1797988800,3616.6],[1797989100,3614.2],[1797989400,3614.6],[1797989700,3612.6],[1797990000,3609],[1797990300,3610.2],[1797990600,3612.9],[1797990900,3615.3],[1797991200,3612.8],[1797991500,3612.8],[1797991800,3620.7],[1797992100,3623],[1797992400,3621.7],[1797992700,3620.1],[1797993000,3622.2],[1797993300,3625.5],[1797993600,3625.1],[1797993900,3622.4],[1797994200,3623.2],[1797994500,3620.5],[1797994800,3621.3],[1797995100,3617.6],[1797995400,3620],[1797995700,3617.8],[1797996000,3618.1],[1797996300,3617.2],[1797996600,3614.9],[1797996900,3612.4],[1797997200,3615.9],[1797997500,3612.3],[1797997800,3613.5],[1797998100,3611.4],[1797998400,3609.1],[1797998700,3609.8],[1797999000,3609.8],[1797999300,3608],[1797999600,3606.2],[1797999900,3604.9],[1798000200,3604.1],[1798000500,3604.5],[1798000800,3601.7],[1798001100,3601.3],[1798001400,3600.4],[1798001700,3598.2],[1798002000,3597.4],[1798002300,3597.7],[1798002600,3600.4],[1798002900,3603.4],[1798003200,3602.4],[1798003500,3600.4],[1798003800,3598.3],[1798004100,3607.2],[1798004400,3606.6],[1798004700,3604.1],[1798005000,3606.5],[1798005300,3611.2],[1798005600,3610.1],[1798005900,3607],[1798006200,3606.3],[1798006500,3608.3],[1798006800,3607.7],[1798007100,3604.7],[1798007400,3605],[1798007700,3605.8],[1798008000,3608.4],[1798008300,3608],[1798008600,3607.5],[1798008900,3608.6],[1798009200,3608.5],[1798009500,3608.7],[1798009800,3608],[1798010100,3607.6],[1798010400,3611.4],[1798010700,3616.8],[1798011000,3615.6],[1798011300,3615.7],[1798011600,3617.9],[1798011900,3621.9],[1798012200,3621],[1798012500,3623.6],[1798012800,3624.7],[1798013100,3622],[1798013400,3619.5],[1798013700,3621.2],[1798014000,3621.5],[1798014300,3618.1],[1798014600,3620.1],[1798014900,3619.6],[1798015200,3618.2],[1798015500,3621.6],[1798015800,3622.1],[1798016100,3621.9],[1798016400,3623.2],[1798016700,3623.7],[1798017000,3622.7],[1798017300,3624.3],[1798017600,3618.9],[1798017900,3617.7],[1798018200,3618.8],[1798018500,3620.7],[1798018800,3621.6],[1798019100,3620.6],[1798019400,3618.7],[1798019700,3619.1],[1798020000,3618.1],[1798020300,3619],[1798020600,3620.3],[1798020900,3622.4],[1798021200,3621.6],[1798021500,3620.1],[1798021800,3617.9],[1798022100,3620.8],[1798022400,3622.1],[1798022700,3622.3],[1798023000,3621.2],[1798023300,3620.3],[1798023600,3621.6],[1798023900,3622.2],[1798024200,3622],[1798024500,3623],[1798024800,3623.2],[1798025100,3623.4],[1798025400,3619.9],[1798025700,3620.4],[1798026000,3618.5],[1798026300,3617.1],[1798026600,3617.2],[1798026900,3617],[1798027200,3617.8],[1798027500,3617.9],[1798027800,3618.3],[1798028100,3617.1],[1798028400,3617.2],[1798028700,3617.5],[1798029000,3613.9],[1798029300,3610.6],[1798029600,3612.5],[1798029900,3614.6],[1798030200,3615.7],[1798030500,3612.8],[1798030800,3614.5],[1798031100,3615.7],[1798031400,3615.4],[1798031700,3612.1],[1798032000,3612.6],[1798032300,3614.5],[1798032600,3616.7],[1798032900,3611.7],[1798033200,3608.3],[1798033500,3601.9],[1798033800,3598.9],[1798034100,3597],[1798034400,3591.8],[1798034700,3594.2],[1798035000,3600.7],[1798035300,3598.2],[1798035600,3593.7],[1798035900,3596.3],[1798036200,3591.9],[1798036500,3600.6],[1798036800,3600.8],[1798037100,3604.5],[1798037400,3601.3],[1798037700,3595.1],[1798038000,3596.4],[1798038300,3588.7],[1798038600,3590.9],[1798038900,3590],[1798039200,3585.5],[1798039500,3588.8],[1798039800,3591.1],[1798040100,3591.8],[1798040400,3590.9],[1798040700,3596],[1798041000,3595.9],[1798041300,3595.8],[1798041600,3592.3],[1798041900,3591.9],[1798042200,3593.5],[1798042500,3591.1],[1798042800,3595],[1798043100,3597.2],[1798043400,3601.4],[1798043700,3602.7],[1798044000,3602.9],[1798044300,3601.8],[1798044600,3602.5],[1798044900,3603.5],[1798045200,3605.7],[1798045500,3610.6],[1798045800,3610.2],[1798046100,3613.2],[1798046400,3616.3],[1798046700,3618.3],[1798047000,3618.7],[1798047300,3616.9],[1798047600,3619.8],[1798047900,3624.4],[1798048200,3623.3],[1798048500,3622.4],[1798048800,3625.4],[1798049100,3619.6],[1798049400,3617.9],[1798049700,3618.8],[1798050000,3619.5],[1798050300,3620.1],[1798050600,3618.1],[1798050900,3618.8],[1798051200,3620.4],[1798051500,3620.3],[1798051800,3621.8],[1798052100,3621.5],[1798052400,3621.9],[1798052700,3623.4],[1798053000,3622.7],[1798053300,3622.2],[1798053600,3621.4],[1798053900,3621.1],[1798054200,3621.6],[1798054500,3622.7],[1798054800,3622],[1798055100,3622.7],[1798055400,3623.9],[1798055700,3627],[1798056000,3626.4],[1798056300,3626.1],[1798056600,3627],[1798056900,3628.8],[1798057200,3631.6],[1798057500,3630.9],[1798057800,3631.2],[1798058100,3636.3],[1798058400,3633.5],[1798058700,3630.5],[1798059000,3633],[1798059300,3636.5],[1798059600,3635.3],[1798059900,3639.4],[1798060200,3638.4],[1798060500,3638],[1798060800,3636.9],[1798061100,3638.6],[1798061400,3638.2],[1798061700,3638.3],[1798062000,3638.4],[1798062300,3639.7],[1798062600,3638.6],[1798062900,3638.8],[1798066800,3641.3],[1798067100,3637.3],[1798067400,3639.8],[1798067700,3643.4],[1798068000,3642.9],[1798068300,3644.2],[1798068600,3640.7],[1798068900,3642.4],[1798069200,3639.6],[1798069500,3638.8],[1798069800,3635],[1798070100,3633]].map(([t,p])=>({t,p})),seed=[[1798043715,3588.570068],[1798044017,3588.669922],[1798044314,3587.409912],[1798044618,3587.080078],[1798044915,3589.090088],[1798045219,3589.77002],[1798045514,3591.469971],[1798045815,3594.149902],[1798046116,3597.629883],[1798046415,3601.060059],[1798046714,3603.52002],[1798047018,3603.48999],[1798047314,3602.030029],[1798047616,3603.689941],[1798047916,3606.300049],[1798048218,3609.110107],[1798048515,3607.72998],[1798048818,3610.280029],[1798049114,3608.01001],[1798049417,3603.060059],[1798049716,3602.659912],[1798050018,3603.840088],[1798050317,3604.129883],[1798050616,3604.350098],[1798050915,3603.840088],[1798051217,3604.75],[1798051516,3604.300049],[1798051818,3606.219971],[1798052114,3606.719971],[1798052419,3606.340088],[1798052714,3607.810059],[1798053016,3606.540039],[1798053315,3607.370117],[1798053617,3605.51001],[1798053915,3606.01001],[1798054217,3605.669922],[1798054516,3608.060059],[1798054817,3607.629883],[1798055115,3607.879883],[1798055420,3608.300049],[1798055715,3610.320068],[1798056020,3611.689941],[1798056313,3611.040039],[1798056618,3611.899902],[1798056916,3613.370117],[1798057216,3615.139893],[1798057514,3616.300049],[1798057818,3615.699951],[1798058116,3621.459961],[1798058416,3621.25],[1798058714,3616.199951],[1798059015,3616.350098],[1798059315,3616.100098],[1798059618,3621.639893],[1798059915,3623.669922],[1798060217,3623.110107],[1798060515,3622.389893],[1798060816,3623.389893],[1798061117,3623.139893],[1798061416,3624.139893],[1798061715,3623.360107],[1798062016,3622.459961],[1798062315,3623.620117],[1798062618,3623.52002],[1798062913,3624.840088],[1798063221,3625.47998],[1798063515,3625.790039],[1798063818,3625.790039],[1798064113,3625.790039],[1798064416,3625.790039],[1798064714,3625.790039],[1798065016,3625.790039],[1798065315,3625.790039],[1798065617,3625.790039],[1798065915,3625.790039],[1798066217,3625.790039],[1798066513,3625.790039],[1798066817,3625.790039],[1798067117,3623.580078],[1798067417,3624.550049],[1798067714,3627.149902],[1798068015,3627.219971],[1798068313,3626.810059],[1798068615,3626.679932],[1798068915,3628.669922],[1798069216,3624.830078],[1798069516,3624.320068],[1798069817,3621.110107],[1798070114,3619.080078],[1798070417,3617.080078],[1798070714,3618.27002],[1798071016,3620.389893],[1798071315,3617.169922],[1798071617,3617.23999],[1798071913,3618.280029],[1798072216,3615.639893],[1798072514,3616.439941],[1798072816,3615.929932],[1798073116,3615.879883],[1798073417,3614.169922],[1798073715,3613.75],[1798074016,3613.080078],[1798074315,3613.379883],[1798074616,3612.620117],[1798074915,3612.209961],[1798075217,3615.22998],[1798075515,3609.47998],[1798075816,3608.570068],[1798076114,3609.620117],[1798076416,3614.23999],[1798076715,3614.409912],[1798077016,3621.030029],[1798077314,3621.360107],[1798077620,3623.080078],[1798077915,3624.060059],[1798078215,3623.100098],[1798078515,3625.070068],[1798078816,3622.850098],[1798079114,3623.790039],[1798079415,3625.929932],[1798079715,3622.860107],[1798080017,3624.620117],[1798080317,3620.97998],[1798080614,3632.870117],[1798080913,3631.97998],[1798081219,3630.340088],[1798081515,3633.679932],[1798081817,3631.669922],[1798082114,3628.439941],[1798082415,3626.629883],[1798082714,3628.73999],[1798083017,3632.419922],[1798083313,3633.47998],[1798083616,3634.050049],[1798083914,3634.050049],[1798084217,3632.52002],[1798084514,3632.689941],[1798084817,3633.919922],[1798085114,3632.76001],[1798085416,3632.719971],[1798085714,3632.800049],[1798086016,3638.449951],[1798086314,3639.459961],[1798086616,3639.73999],[1798107916,3651.100098],[1798108216,3652.810059],[1798108515,3648],[1798108816,3643.969971],[1798109116,3646.439941],[1798109416,3648.689941],[1798109714,3647.360107],[1798110019,3647.370117],[1798110315,3646.850098],[1798110615,3646.830078],[1798110915,3646.679932],[1798111216,3647.159912],[1798111515,3645.110107],[1798111818,3644.540039],[1798112114,3646.040039],[1798112415,3645.439941],[1798112714,3645.370117],[1798113015,3645.080078],[1798113314,3644.969971],[1798113618,3643.620117],[1798113915,3642.090088],[1798114215,3641.159912],[1798114514,3641.209961],[1798114818,3639.580078],[1798115114,3639.090088],[1798115416,3638.459961],[1798115713,3637.540039],[1798116017,3639.060059],[1798116316,3639.590088],[1798116616,3638.110107],[1798116914,3637.23999],[1798117219,3637.590088],[1798117514,3642.100098],[1798117815,3643.040039],[1798118115,3643.209961],[1798118418,3641.810059],[1798118717,3641.709961],[1798119015,3641.110107],[1798119315,3638.97998],[1798119616,3644.389893],[1798119914,3645.48999],[1798120214,3643.129883],[1798120513,3642.129883],[1798120820,3643.290039],[1798121117,3638.409912],[1798121416,3637.97998],[1798121713,3640.899902],[1798122016,3634.860107],[1798122316,3638.199951],[1798122616,3637],[1798122913,3632.540039],[1798123216,3632.639893],[1798123514,3634.370117],[1798123816,3633.620117],[1798124114,3634.47998],[1798124418,3641.530029],[1798124715,3640.129883],[1798125017,3647.310059],[1798125314,3646.01001],[1798125617,3647.48999],[1798125913,3647.360107],[1798126216,3642.919922],[1798126516,3639.689941],[1798126816,3639.030029],[1798127115,3639.590088],[1798127417,3639.540039],[1798127714,3635.639893],[1798128017,3635.51001],[1798128315,3632.48999],[1798128616,3635.23999],[1798128914,3634.669922],[1798129219,3635.52002],[1798129515,3635.070068],[1798129818,3633.969971],[1798130114,3633.860107],[1798130416,3632.570068],[1798130715,3632.060059],[1798131016,3629.800049],[1798131314,3630.820068],[1798131620,3630.48999],[1798131914,3632.679932],[1798132216,3632.51001],[1798132514,3631.830078],[1798132818,3634.060059],[1798133114,3634.419922],[1798133417,3633.23999],[1798133714,3630.719971],[1798134016,3632.620117],[1798134316,3632.870117],[1798134616,3632.070068],[1798134915,3628.030029],[1798135218,3630.040039],[1798135514,3632.77002],[1798135818,3632.77002],[1798136116,3632.860107],[1798136415,3633.080078],[1798136714,3636.139893],[1798137016,3638.73999],[1798137314,3640.080078],[1798137616,3638.51001],[1798137915,3636.639893],[1798138215,3636.98999],[1798138514,3636.98999],[1798138818,3636.98999],[1798139114,3636.98999],[1798139417,3636.98999],[1798139715,3636.98999],[1798140015,3636.98999],[1798140314,3636.98999],[1798140616,3636.98999],[1798140914,3636.98999],[1798141215,3636.98999],[1798141514,3636.98999],[1798141816,3636.98999],[1798142114,3636.98999],[1798142419,3636.98999],[1798142714,3636.98999],[1798143015,3636.98999],[1798143317,3636.98999],[1798143616,3636.98999],[1798143913,3636.98999],[1798144217,3636.98999],[1798144515,3636.98999],[1798144815,3636.98999],[1798145114,3636.98999],[1798145415,3636.98999],[1798145714,3636.98999],[1798146018,3636.98999],[1798146314,3636.98999],[1798146615,3636.98999],[1798146915,3636.98999],[1798147216,3636.98999],[1798147514,3636.98999],[1798147816,3636.98999],[1798148115,3636.98999],[1798148416,3636.98999],[1798148714,3636.98999],[1798149015,3636.98999],[1798149313,3636.98999],[1798149619,3636.98999],[1798149914,3636.98999],[1798150215,3636.98999],[1798150514,3636.98999],[1798150815,3636.98999],[1798151113,3636.98999],[1798151418,3636.98999],[1798151715,3636.98999],[1798152016,3636.98999],[1798152313,3636.98999],[1798152614,3636.98999],[1798152914,3636.98999],[1798153218,3636.98999],[1798153514,3636.98999],[1798153815,3636.98999],[1798154116,3636.98999],[1798154415,3636.98999],[1798154714,3636.98999],[1798155016,3636.98999],[1798155313,3636.98999],[1798155616,3636.98999],[1798155915,3636.98999],[1798156216,3636.98999],[1798156514,3636.98999],[1798156818,3636.98999],[1798157114,3636.98999],[1798157415,3636.98999],[1798157714,3636.98999],[1798158015,3636.98999],[1798158313,3636.98999],[1798158619,3636.98999],[1798158915,3636.98999],[1798159215,3636.98999],[1798159515,3636.98999],[1798159815,3636.98999],[1798160113,3636.98999],[1798160420,3636.98999],[1798160713,3636.98999],[1798161015,3636.98999],[1798161315,3636.98999],[1798161616,3636.98999],[1798161914,3636.98999],[1798162217,3636.98999],[1798162514,3636.98999],[1798162815,3636.98999],[1798163114,3636.98999],[1798163416,3636.98999],[1798163714,3636.98999],[1798164019,3636.98999],[1798164314,3636.98999],[1798164616,3636.98999],[1798164914,3636.98999],[1798165214,3636.98999],[1798165514,3636.98999],[1798165817,3636.98999],[1798166114,3636.98999],[1798166416,3636.98999],[1798166714,3636.98999],[1798167016,3636.98999],[1798167313,3636.98999],[1798167618,3636.98999],[1798167913,3636.98999],[1798168215,3636.98999],[1798168514,3636.98999],[1798168817,3636.98999],[1798169114,3636.98999],[1798169417,3636.98999],[1798169713,3636.98999],[1798170016,3636.98999],[1798170314,3636.98999],[1798170615,3636.98999],[1798170913,3636.98999],[1798171219,3636.98999],[1798171515,3636.98999],[1798171817,3636.98999],[1798172114,3636.98999],[1798172415,3636.98999],[1798172715,3636.98999],[1798173016,3636.98999],[1798173313,3636.98999],[1798173616,3636.98999],[1798173915,3636.98999],[1798174215,3636.98999],[1798174515,3636.98999],[1798174817,3636.98999],[1798175114,3636.98999],[1798175415,3636.98999],[1798175714,3636.98999],[1798176015,3636.98999],[1798176315,3636.98999],[1798176616,3636.98999],[1798176914,3636.98999],[1798177216,3636.98999],[1798177515,3636.98999],[1798177814,3636.98999],[1798178114,3636.98999],[1798178417,3636.98999],[1798178716,3636.98999],[1798179015,3636.98999],[1798179314,3636.98999],[1798179617,3636.98999],[1798179914,3636.98999],[1798180215,3636.98999],[1798180514,3636.98999],[1798180816,3636.98999],[1798181114,3636.98999],[1798181415,3636.98999],[1798181714,3636.98999],[1798182019,3636.98999],[1798182315,3636.98999],[1798182616,3636.98999],[1798182915,3636.98999],[1798183215,3636.98999],[1798183514,3636.98999],[1798183815,3636.98999],[1798184114,3636.98999],[1798184416,3636.98999],[1798184714,3636.98999],[1798185015,3636.98999],[1798185314,3636.98999],[1798185619,3636.98999],[1798185914,3636.98999],[1798186216,3636.98999],[1798186514,3636.98999],[1798186815,3636.98999],[1798187114,3636.98999],[1798187415,3636.98999],[1798187715,3638.100098],[1798188014,3638.100098],[1798188314,3638.100098],[1798188615,3636.98999],[1798188913,3636.98999],[1798189217,3636.98999],[1798189514,3636.98999],[1798189815,3636.98999],[1798190114,3636.98999],[1798190416,3636.98999],[1798190715,3636.98999],[1798191017,3636.98999],[1798191314,3636.98999],[1798191614,3636.98999],[1798191914,3636.98999],[1798192214,3636.98999],[1798192513,3636.98999],[1798192817,3636.98999],[1798193114,3638.100098],[1798193414,3636.98999],[1798193713,3636.98999],[1798194016,3638.100098],[1798194314,3636.98999],[1798194618,3636.98999],[1798194914,3636.98999],[1798195217,3636.98999],[1798195514,3636.98999],[1798195815,3636.98999],[1798196116,3636.98999],[1798196418,3636.98999],[1798196714,3636.98999],[1798197015,3636.98999],[1798197314,3636.98999],[1798197616,3636.98999],[1798197913,3636.98999],[1798198216,3636.98999],[1798198514,3636.98999],[1798198815,3636.98999],[1798199114,3636.98999],[1798199416,3636.98999],[1798199713,3636.98999],[1798200022,3638.100098],[1798200313,3638.100098],[1798200616,3638.100098],[1798200914,3638.100098],[1798201216,3638.100098],[1798201514,3638.100098],[1798201816,3636.98999],[1798202113,3636.98999],[1798202416,3636.98999],[1798202714,3636.98999],[1798203015,3636.98999],[1798203314,3636.98999],[1798203618,3636.98999],[1798203913,3636.98999],[1798204215,3636.98999],[1798204515,3636.98999],[1798204816,3636.98999],[1798205114,3636.98999],[1798205416,3636.98999],[1798205715,3636.98999],[1798206015,3636.98999],[1798206314,3636.98999],[1798206615,3636.98999],[1798206913,3636.98999],[1798207219,3636.98999],[1798207515,3636.98999],[1798207816,3636.98999],[1798208115,3636.98999],[1798208416,3636.98999],[1798208715,3636.98999],[1798209017,3636.98999],[1798209314,3636.98999],[1798209616,3636.98999],[1798209914,3636.98999],[1798210215,3636.98999],[1798210513,3636.98999],[1798210819,3636.98999],[1798211114,3636.98999],[1798211416,3636.98999],[1798211714,3636.98999],[1798212015,3636.98999],[1798212313,3636.98999],[1798212617,3636.98999],[1798212913,3636.98999],[1798213216,3636.98999],[1798213514,3636.98999],[1798213817,3636.98999],[1798214113,3636.98999],[1798214418,3636.98999],[1798214714,3636.98999],[1798215016,3636.98999],[1798215316,3636.98999],[1798215615,3636.98999],[1798215915,3636.98999],[1798216216,3636.98999]].map(([t,p])=>({t,p}));
;(() => {
  'use strict';
  const kinds = new Set(['Code', 'CodeBase', 'Free', 'Paid', 'Publisher']);
  const evidence = new Set(['Card only', 'Demo listed', 'Product page', 'Attachment listed', 'Pinned source']);
  const alphabet = new Intl.Collator('en', {numeric:true, sensitivity:'base'});
  const instances = new WeakMap();
  let nextId = 0;

  const literal = s => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
  const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\s._/‐‑–—-]+/gu, ' ').trim() || s;
  const number = n => n.toLocaleString('en-US');
  function entry(name, type, href, badge, note) {
    const key = literal(name);
    return {name, type, href, badge, note, key, folded:fold(key)};
  }
  function presets(bots) {
    return bots.filter(bot => typeof bot?.name === 'string' && bot.name.trim() &&
      typeof bot.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bot.slug))
      .map(bot => entry(bot.name, 'preset', '/bots/' + bot.slug + '/', 'Preset',
        'Historical simulation' + (typeof bot.rule === 'string' && bot.rule ? ' · ' + bot.rule : '')));
  }
  function listings(data) {
    if (!Array.isArray(data) || !data.length) throw Error('Empty directory');
    return data.map((row, i) => {
      if (!Array.isArray(row) || row.length !== 5 || !row.every(x => typeof x === 'string'))
        throw Error('Invalid directory row');
      // The detail page uses the original one-based index. Never use the publisher URL.
      const [name, platform, kind, ev] = row;
      if (!name.trim() || !['MT4','MT5'].includes(platform) || !kinds.has(kind))
        throw Error('Invalid directory entry');
      const id = i + 1;
      return entry(name, 'listing', '/experts/#id=' + id, platform,
        'Untested listing · ' + (evidence.has(ev) ? ev + ' · ' : '') + '#' + id);
    });
  }

  // The optimizer uses these exact keys. Never forward a general search term.
  const hourly = {ema:'EMA Cross', rsi:'RSI Recovery', channel:'Channel Breakout',
    bands:'Band Reentry', regime:'Regime Switch'};
  const hourlyItems = Object.entries(hourly).map(([k,name])=>
    entry(name,'research','/hourly/'+k+'/','H1 replay','Hourly simulation · 3 risks · 2 lot steps'));
  function setup(query) {
    const h=/^hourly-(ema|rsi|channel|bands|regime)-(25|50|100)-(1|10)$/.exec(query);
    if(h) return entry(hourly[h[1]],'research','/hourly/'+h[1]+'/#risk='+h[2]+'&step='+h[3],
      'H1 replay','Historical simulation · '+(+h[2]/100).toFixed(2)+'% risk · '+ (+h[3]/1000)+' lot step');
    const risk=/^spectra-(25|50|100)$/.exec(query);
    if(risk) return entry('GoldBots Spectra 1.24','research','/spectra/#risk='+risk[1],
      'Tick replay','Historical simulation · '+(+risk[1]/100).toFixed(2)+'% risk');
    const m=/^([1-9]\d{1,2})-(?:(?:8|11|14)-[2-5]-[24]-[01]|11-4-4-1-(?:larger|larger_stress|standard|strict|stress))$/.exec(query);
    if(!m || +m[1]>200 || +m[1]%5) return;
    return entry('Aurum ORB Guard', 'research', '/aurum-orb-guard/#v1='+query,
      'Tick replay', 'Setup '+query+' · '+(+m[1]/100).toFixed(2)+'% risk');
  }

  function find(items, query, selected) {
    const byId = /^#?([1-9]\d{0,6})$/.exec(query);
    const exact = byId && items.find(item=>item.href==='/experts/#id='+byId[1]);
    const term = fold(query), tokens = term.split(' ');
    const hits = [];
    for (const item of items) {
      if(item===exact){ hits.push({item, score:-1}); continue; }
      const name = item.folded;
      if (!tokens.every(token => name.includes(token))) continue;
      const score = item.key === query ? 0 : name === term ? 1 : name.startsWith(term) ? 2 :
        name.includes(' ' + term) ? 3 : name.includes(term) ? 4 : 5;
      hits.push({item, score});
    }
    hits.sort((a,b) => a.score - b.score ||
      Number(a.item.type === 'listing') - Number(b.item.type === 'listing') ||
      alphabet.compare(a.item.name, b.item.name));
    // Keep duplicate exact names reachable, including distinct MT4 and MT5 releases.
    const limit = Math.max(10, hits.filter(hit => hit.score <= 1).length);
    const rows = hits.slice(0,limit).map(hit=>hit.item);
    // Hydration may replace all ten partial matches. Retain the explicitly selected
    // preset so Enter still opens that bot, even if it is now outside the top ten.
    const extra = selected && !rows.some(item=>item.href===selected) &&
      hits.find(hit=>hit.item.href===selected);
    if(extra) rows.push(extra.item);
    return {total:hits.length, rows, extra:Boolean(extra)};
  }

  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }

  // The host supplies its own preset roster. Remounting replaces the instance.
  function mount(root, bots = []) {
    instances.get(root)?.();
    const home = root.id==='goldSearchBox';
    const id = 'gold-search-' + (++nextId);
    const box = document.createElement('div');
    box.className = 'goldSearch';
    box.setAttribute('role', 'search');
    const field = add(box, 'div', 'gs-field');
    add(field, 'i', 'gs-icon').setAttribute('aria-hidden', 'true');
    const input = add(field, 'input');
    input.type = 'text';
    input.placeholder = home ? 'Search by bot name or ID' : 'Search for a bot by name';
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.setAttribute('autocorrect', 'off');
    input.spellcheck = false;
    input.maxLength = 256;
    input.enterKeyHint = 'search';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-label', home ? 'Search by bot name, directory ID or setup code' : 'Search presets and expert advisors by name');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', id);
    input.setAttribute('aria-expanded', 'false');
    const clear = add(field, 'button', 'gs-clear', '×');
    clear.type = 'button';
    clear.setAttribute('aria-label', 'Clear search');
    clear.hidden = true;
    const popup = add(box, 'div', 'gs-popup');
    popup.hidden = true;
    const head = add(popup, 'div', 'gs-head');
    const status = add(head, 'span');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-atomic', 'true');
    const retry = add(head, 'button', 'gs-retry', 'Retry');
    retry.type = 'button';
    retry.hidden = true;
    const list = add(popup, 'div', 'gs-list');
    list.id = id;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Matching bots');
    root.replaceChildren(box);

    let items = [], presetCount = 0, state = 'idle', request;
    let open = false, active = -1, exactPreset = false;
    function select(index) {
      list.children[active]?.setAttribute('aria-selected', 'false');
      active = index;
      const option = list.children[index];
      if (!option) { input.removeAttribute('aria-activedescendant'); return; }
      option.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({block:'nearest'});
    }
    function close() {
      open = false;
      select(-1);
      input.setAttribute('aria-expanded', 'false');
      popup.hidden = true;
    }
    function reset() {
      close();
      input.value = '';
      clear.hidden = true;
      list.replaceChildren();
      status.textContent = '';
    }
    function paint(keepSelection = false) {
      if (!open) return;
      const selected = keepSelection && list.children[active]?.getAttribute('href');
      const query = literal(input.value);
      const catalog = query && home ? [entry('GoldBots Spectra 1.24','research','/spectra/','Tick replay','Historical M15 simulation · 3 risk levels'), entry('Aurum ORB Guard','research','/aurum-orb-guard/','Tick replay','Independent historical simulation · Outside rankings'), ...hourlyItems,...items] : items;
      if(home&&query.length>=3){
        if('portfolio'.startsWith(query)||'shared account'.startsWith(query)||query==='hourly portfolio')
          catalog.unshift(entry(query==='portfolio'?'Portfolio':'Hourly portfolio · Shared account','research','/hourly/portfolio/','Shared risk','Five hourly gold bots · One balance'));
        if('walk forward'.startsWith(fold(query))||'quarterly'.startsWith(query))
          catalog.unshift(entry('Walk forward · Quarterly tests','research','/hourly/walk-forward/','11 quarters','Repeat historical selection on rolling windows'));
      }
      const direct = home && setup(query);
      const invalid = home && /^(?:spectra-\d+|\d+(?:-\d+){4}(?:-[a-z_]+)?)$/.test(query) && !direct;
      const {rows, total, extra} = invalid ? {rows:[], total:0} : direct ? {rows:[direct], total:1} : query ? find(catalog, query, selected) : {rows:[], total:0};
      exactPreset = Boolean(direct) || ['preset','research'].includes(rows[0]?.type) && rows[0].key === query;
      select(-1);
      list.replaceChildren();
      for (const [i, item] of rows.entries()) {
        const link = add(list, 'a', 'gs-option');
        link.id = id + '-' + i;
        link.href = item.href;
        link.tabIndex = -1;
        link.dataset.type = item.type;
        link.setAttribute('role', 'option');
        link.setAttribute('aria-selected', 'false');
        const copy = add(link, 'span', 'gs-copy');
        add(copy, 'bdi', null, item.name);
        add(copy, 'small', null, item.note);
        add(link, 'span', 'gs-badge', item.badge);
        add(link, 'span', 'gs-go', '↗').setAttribute('aria-hidden', 'true');
      }
      popup.hidden = false;
      clear.hidden = !input.value;
      retry.hidden = state !== 'failed';
      list.hidden = !rows.length;
      list.scrollTop = 0;
      input.setAttribute('aria-expanded', String(!!rows.length));
      if (selected) select(rows.findIndex(row => row.href === selected));
      const count = extra ? 'Selection retained · '+number(total)+' matches' : total > rows.length ? 'First ' + rows.length + ' of ' + number(total) + ' matches' :
        total === 1 ? '1 match' : number(total) + ' matches';
      if (invalid) {
        status.textContent = 'Unknown setup code. Check the ID in the bot library.';
      } else if (state === 'failed') {
        const offline = navigator.onLine === false ? 'Offline · ' : '';
        status.textContent = offline + 'EA directory unavailable. ' + (home ? 'Presets and tick studies only.' : query && !total ? 'No matching presets.' : 'Presets only.');
      } else if (state === 'loading') {
        status.textContent = 'Loading EA directory…' + (total ? ' ' + count + ' in presets.' : '');
      } else if (!query) {
        status.textContent = (home ? '7 bot studies · ' : '') + presetCount + ' simulated presets · ' + number(items.length - presetCount) + ' untested listings';
      } else {
        status.textContent = total ? count + (total > rows.length ? ' · Refine the name' : '') :
          'No matches. Check the spelling or try a shorter name.';
      }
    }

    async function hydrate() {
      if (state === 'idle') {
        items = presets(bots);
        presetCount = items.length;
      }
      state = 'loading';
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('/listings.json', {
          mode:'same-origin', credentials:'omit', referrerPolicy:'no-referrer',
          redirect:'error', signal:controller.signal
        });
        if (!response.ok) throw Error('Directory unavailable');
        items = items.concat(listings(await response.json()));
        state = 'ready';
      } catch {
        state = 'failed';
      } finally {
        clearTimeout(timeout);
        request = null;
      }
      // Re-read the current input. A late response cannot reopen a dismissed list.
      paint(true);
    }
    function show() {
      open = true;
      if (state === 'idle') hydrate();
      paint();
    }
    function report(outcome) {
      // Only explicit selections or submitted misses, never keystrokes or search terms.
      root.dispatchEvent(new CustomEvent('goldsearch', {bubbles:true, detail:{outcome}}));
    }
    input.addEventListener('focus', show);
    input.addEventListener('click', () => { if (!open && document.activeElement === input) show(); });
    input.addEventListener('input', show);
    input.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229) return;
      const key = event.key;
      if (key === 'Tab') {
        if (state !== 'failed') close();
        return;
      }
      if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Enter') return;
      event.preventDefault();
      if (key === 'Enter' && event.repeat) return;
      if (!open) show();
      const n = list.children.length;
      if (key === 'Enter') {
        // An unseen exact listing can outrank a partial preset. Never redirect
        // on a delayed response or silently pick that preset while waiting.
        if (state === 'loading' && active < 0 && !exactPreset && literal(input.value)) {
          status.textContent = 'Loading EA directory… Press Enter again when results are ready.';
        } else if (n) list.children[active < 0 ? 0 : active].click();
        else if (literal(input.value) && state !== 'loading') report(state === 'failed' ? 'offline' : 'no-match');
      } else if (n) {
        select(key === 'ArrowDown' ? (active + 1) % n : active <= 0 ? n - 1 : active - 1);
      }
    });
    box.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || !open) return;
      event.preventDefault();
      input.focus({preventScroll:true});
      close();
    });
    box.addEventListener('focusout', event => {
      if (!box.contains(event.relatedTarget)) close();
    });
    // Keep typing focus on pointer clicks without cancelling touch scrolling.
    box.addEventListener('mousedown', event => {
      if (event.target.closest('button,a')) event.preventDefault();
    });
    list.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (link) report(link.dataset.type);
    });
    clear.addEventListener('click', () => { input.focus({preventScroll:true}); reset(); });
    retry.addEventListener('click', () => {
      input.focus({preventScroll:true});
      if (state === 'failed') hydrate();
      paint();
    });
    window.addEventListener('pagehide', reset);
    function dispose() {
      request?.abort();
      window.removeEventListener('pagehide', reset);
      reset();
      box.remove();
      if (instances.get(root) === dispose) instances.delete(root);
    }
    instances.set(root, dispose);
    return dispose;
  }
  window.GoldSearch = {mount};
})();

// The landing view shares market observations with the desk, never a simulated fill.
const GoldHome = (() => {
  const get=id=>document.getElementById(id);
  const scope=get('home'), toggle=get('homeToggle');
  if(!scope || !toggle) return {show(){},quote(){}};
  const narrow=matchMedia('(max-width:780px)');
  const menuOpen=()=>toggle.getAttribute('aria-expanded')==='true';
  function menu(visible) {
    toggle.setAttribute('aria-expanded',String(visible));
    toggle.setAttribute('aria-label',visible?'Close navigation':'Open navigation');
  }
  scope.classList.add('enhanced');
  get('marketLink').href='/#book=live&bot=midas';
  const midas=scope.querySelector('.midasSpot');
  midas.href='/bots/midas/#settings';
  midas.querySelector('.homeTask').firstChild.nodeValue='Test settings ';
  menu(false);
  toggle.hidden=false;
  toggle.addEventListener('click',()=>menu(!menuOpen()));
  document.addEventListener('click',e=>{
    if(!menuOpen() || toggle.contains(e.target)) return;
    if(!get('homeNav').contains(e.target) || e.target.closest('a')) menu(false);
  });
  document.addEventListener('focusin',e=>{
    if(menuOpen() && !scope.querySelector('nav').contains(e.target)) menu(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented || scope.hidden || !window.goldMarketHome || e.isComposing) return;
    if(e.key==='Escape' && menuOpen()) {
      menu(false);
      toggle.focus();
    }
  });
  narrow.addEventListener?.('change',()=>menu(false));
  const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const time=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',
    minute:'2-digit',timeZone:'UTC'});
  const format=t=>time.format(t*1000).replace(',','')+' UTC';
  function quote(observations,status,live){
    const last=observations.at(-1), link=get('marketLink');
    get('homePrice').textContent=last?price.format(last.p):'Unavailable';
    get('homeTime').textContent=last?status+' · '+format(last.t):'Open dashboard';
    get('homeTime').dataset.live=String(Boolean(live && last));
    link.setAttribute('aria-label','Open paper dashboard. Indicative gold '+get('homePrice').textContent+
      (last?' per ounce. '+status+' at '+format(last.t):''));
    const points=observations.filter(q=>q.t>=last.t-48*3600);
    const line=get('homeLine');
    line.removeAttribute('d');
    if(points.length<2) return;
    const values=points.map(q=>q.p);
    const low=Math.min(...values),range=Math.max(...values)-low;
    const span=last.t-points[0].t;
    if(!span) return;
    // Keep actual observation times. Gaps are breaks, not straight-line moves.
    const path=points.map(({t,p},i)=>{
      const x=1+(t-points[0].t)/span*86,y=range?29-26*(p-low)/range:16;
      return (i===0||t-points[i-1].t>900?'M':'L')+x.toFixed(2)+' '+y.toFixed(2);
    }).join('');
    line.setAttribute('d',path);
  }
  function show(desk){
    menu(false);
    if(scope.hidden===desk) return;
    const hadFocus=(!desk?get('marketDesk'):scope).contains(document.activeElement);
    scope.hidden=desk;
    get('marketDesk').hidden=!desk;
    if(desk || hadFocus) {
      const title=desk?get('marketTable'):get('finder');
      title.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  return {quote,show};
})();

/* Read-only chart projection. Keep the sealed paper execution model unchanged.
   Only first observations in each NY slot up to this verified entry can contribute. */
function paperBracket(bot, data) {
  const pos = bot.events.at(-1);
  if (!pos || pos.close !== null || pos.side !== bot.side || bot.entry !== pos.entry) return null;
  const {open, side, entry} = pos;
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    hour:'2-digit', hourCycle:'h23', timeZone:'America/New_York'
  }).format(open * 1000));
  const start = open - open % 3600 - hour * 3600;
  const samples = [];
  for (const q of data) {
    if (q.t < start) continue;
    if (q.t > open) break;
    const slot = Math.floor((q.t-start)/300);
    if (slot > samples.length) return null;
    if (slot === samples.length) samples.push(q);
  }
  const count = bot.hours * 12;
  if (samples.length < count+2 || samples.at(-1).t !== open || samples.at(-1).p !== entry) return null;
  const prices = samples.slice(0,count).map(q=>q.p);
  const low = Math.min(...prices), high = Math.max(...prices);
  let stop, direction = 0, extreme;
  for (let i=count;i<samples.length-1;i++) {
    const price = samples[i].p;
    const outside = Number(price>high) - Number(price<low);
    if (outside && bot.mode === 'break') {
      direction = outside;
      stop = outside>0 ? low : high;
    } else if (outside && bot.mode === 'fade') {
      if (direction!==outside || (price-extreme)*outside>0) extreme=price;
      direction = outside;
    } else if (direction && price>low && price<high) {
      direction *= -1;
      stop = extreme;
    }
    if (stop !== undefined && i !== samples.length-2) return null;
  }
  if (!(stop>0 && (entry-stop)*direction >= .001-1e-9) ||
      (direction===1 ? 'Long':'Short')!==side) return null;
  const target = Number((entry + (entry-stop)*bot.target).toFixed(9));
  return target>0 ? {open,side,entry,stop,target} : null;
}
if (typeof module !== 'undefined' && module.exports) module.exports=paperBracket;

(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 window.GoldSearch.mount($('goldSearchBox'),bots);
 const fitForm=$('fitForm');
 fitForm.hidden=false;
 const amount=(id,field,places,min,max)=>{
  const el=$(id),v=el.value.trim().replace(',','.');
  if(!/^(?:\d+|\d*\.\d+)$/.test(v)||(v.split('.')[1]?.length||0)>places||+v<min||+v>max){
   el.setAttribute('aria-invalid','true');
   throw Error(field+' must be '+min+' to '+max+', up to '+places+' decimal places.');
  }
  return v;
 };
 function assess(){
  for(const id of ['fitCash','fitRisk'])$(id).removeAttribute('aria-invalid');
  const period=$('fitPeriod').value,shared=period==='team',hourly=shared||period==='h1';
  $('fitScope').textContent=hourly?
    (shared?'Five bots share one balance with a 1% risk cap.':'Five bots start with separate balances.')+
    ' Jan–Nov 2026 · 0.001 lot minimum · $7 per lot.':'Test 30 range presets on the same virtual account.';
  try{
   if(hourly){
    const value=(id,field,places,min,max,message)=>{
     const input=$(id);
     const raw=input.value.trim().replace(',','.');
     if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)||/[1-9]/.test((raw.split('.')[1]||'').slice(places))||+raw<min||+raw>max){
      input.setAttribute('aria-invalid','true');throw Error(field+' '+message);
     }
     return Math.round(Number(raw)*10**places);
    };
    const deposit=value('fitCash','Deposit',0,100,100000,'must be $100 to $100,000 in whole dollars.');
    const risk=value('fitRisk','Risk',2,.1,2,'must be 0.10% to 2.00% in steps of 0.01%.');
    const versions=window.GoldFitVersions;
    const valueLabel=(deposit*risk/10000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4});
    $('fitEstimate').textContent='$'+valueLabel+' per trade · Fixed on initial deposit · Virtual funds only';
    return shared?'/hourly/portfolio/#'+new URLSearchParams({team:versions.team,deposit,risk,mode:'fixed',cap:100,fee:70,step:1,bots:'ema.rsi.channel.bands.regime'}):
     '/hourly/lab/#'+new URLSearchParams({h1:versions.solo,bot:'channel',deposit,mode:'fixed',risk,step:1,fee:70,sort:'net'});
   }
   const deposit=amount('fitCash','Deposit',2,.01,1000000),risk=amount('fitRisk','Risk',4,.0001,100);
   const budget=Number((deposit*risk/100).toFixed(8));
   const label=budget===0?'Under $0.01':'$'+budget.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:8});
   $('fitEstimate').textContent=label+' planned risk per trade · Virtual funds only';
   return '/lab/#'+new URLSearchParams({fit:1,deposit,risk,period});
  }catch(e){$('fitEstimate').textContent=e.message;return null}
 }
 fitForm.oninput=assess;
 addEventListener('pageshow',assess);
 fitForm.onsubmit=e=>{
  e.preventDefault();
  const terms=assess();
  if(terms)location.assign(terms);
  else fitForm.querySelector('[aria-invalid=true]')?.focus();
 };
 assess();
 const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
 const usd=n=>money.format(n);
 const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%';
 const color=n=>n>0?'plus':n<0?'minus':'';
 const duration=s=>s?Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m':'—';
 const stamp=t=>historical?fullStamp(t):t?new Date(t*1000).toISOString().slice(5,16).replace('T',' '):'—';
 const now=()=>Math.floor(Date.now()/1000);
 const start=Date.UTC(2026,11,26)/1000;
 const monthStart=()=>{
  const current=window.GoldPeriods?.month||new Date().toISOString().slice(0,7);
  return Math.max(start,Date.parse(current+'-01T00:00:00Z')/1000);
 };
 const periods={mtd:'Month to date',ytd:'Year to date',all:'All time'};
 let book='live',historical=false;
 const profile=slug=>'/bots/'+slug+'/'+(historical?'#period='+book:'');
 const fullStamp=t=>t?new Date(t*1000).toISOString().slice(0,16).replace('T',' '):'—';
 const sampleUrl='https://xaus.com/api/v1/intraday?symbol=xau&hours=48';
 const archiveUrl='https://raw.githubusercontent.com/jimbokl/goldbots-pages/paper-v1/data.json';
 const quoteUrl='https://xaus.com/api/v1/spot?compact=1';
 const fields=[['gain','Return'],['dd','Max DD'],['seconds','Time in trades'],['equity','Equity'],['balance','Balance'],['trades','Trades'],['rate','Win rate'],['last','Last action'],['name','Bot name']];
 let sort='gain',dir=-1,all=[],archive=[],recent=seed,spot=null,quotes=[],selected='midas',replay=false;
 let ingested=null;
 let archiveOK=false,samplesOK=false,providerOK=false,nextArchive=0,nextSamples=0,nextQuote=0,refreshing=false;
 const favorites=new Set();
 try{for(const slug of JSON.parse(localStorage.getItem('goldbots.watch')||'[]'))if(bots.some(b=>b.slug===slug))favorites.add(slug)}catch{}
 const buttons={live:$('forward'),replay:$('prior')};
 for(const el of document.querySelectorAll('#floor [data-book]'))buttons[el.dataset.book]=el;
 const selectOptions=fields.map(([id,n])=>'<option value="'+id+'">'+n+'</option>').join('');
 $('deskSort').innerHTML=selectOptions;
 $('deskModel').textContent='Each strategy records the first two, three or four hours from midnight in New York. A breakout follows a move outside this range. A reversal waits for a return inside. One attempt per session, on the next sample. The stop is the opposite edge or the excursion extreme, respectively. Winners are capped at the target. Losses can exceed $5. The five-minute books close remaining trades at 16:00 New York (13:00 on Dec 24). Historical seasons use half-hour samples and close at 15:30 (12:30 on Dec 24). Each trade includes $0.20 of illustrative round-trip friction. Fractional sizing, no margin or funding model. Missing observations can cancel an unresolved trade.';
 function changeHeading(node,tag){
  const heading=document.createElement(tag);
  for(const attr of node.attributes)heading.setAttribute(attr.name,attr.value);
  heading.append(...node.childNodes);
  node.replaceWith(heading);
 }
 // The landing document also contains an inactive game. Its own routes skip desk.js.
 const gameTitle=document.querySelector('#gameShell[hidden] h1');
 if(gameTitle)changeHeading(gameTitle,'h2');
 function route(){
  const q=new URLSearchParams(location.hash.slice(1));
  const dashboardOnly=q.has('book')||q.has('bot')||['#marketTable','#rankings','#focusBot','#deskHelp','#goldChart'].includes(location.hash);
  if($('home')&&$('home').hidden!==dashboardOnly){
   const intro=$('finderTitle'),dashboard=$('marketTable').querySelector('h1,h2');
   // Demote first so the market has a single page title even on hash changes.
   changeHeading(dashboardOnly?intro:dashboard,'h2');
   changeHeading(dashboardOnly?dashboard:intro,'h1');
   GoldHome.show(dashboardOnly);
  }
  book=Object.hasOwn(buttons,q.get('book'))?q.get('book'):'live';
  replay=book==='replay';historical=Object.hasOwn(periods,book);
  const id=q.get('bot');
  selected=bots.some(b=>b.slug===id)?id:'midas';
  for(const [id,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(id===book));
  display();
 }
 function navigate(id,kind){
  history.replaceState(null,'','#book='+kind+'&bot='+id);
  route();refresh();
 }
 for(const [kind,b] of Object.entries(buttons))b.onclick=()=>navigate(selected,kind);
 window.addEventListener('hashchange',route);
 window.addEventListener('goldcalendar',display);
 function sortBy(field,order){
  dir=order??(sort===field?-dir:['name','dd'].includes(field)?1:-1);
  sort=field;$('deskSort').value=field;table();
  rankings.scrollTop=0;
  rankings.scrollLeft=0;
  const col=document.querySelector('#deskColumns th[data-sort="'+field+'"]');
  rankings.scrollLeft=Math.max(0,col.offsetLeft+col.offsetWidth-rankings.clientWidth);
 }
 $('deskSort').onchange=e=>sortBy(e.target.value);
 $('sortDir').onclick=()=>sortBy(sort,-dir);
 $('deskFilter').onchange=$('findBot').oninput=()=>{rankings.scrollTop=0;table()};
 $('resetFind').onclick=()=>{$('findBot').value=$('deskFilter').value='';table()};
 const rankings=document.querySelector('#floor .tableShell');
 $('moreDesk').onclick=()=>{$('deskHelp').open=true;$('deskHelp').querySelector('summary').focus();$('deskHelp').scrollIntoView()};
 $('switchHistory').onclick=()=>{navigate(selected,'mtd');buttons.mtd.focus()};
 $('backRanks').onclick=()=>{(document.querySelector('#deskRows .picked .rowbot')||rankings).focus({preventScroll:true});$('rankings').scrollIntoView()};
 const cap=(key,title)=>'<th data-sort="'+key+'"><button>'+title+' <span></span></button></th>';
 $('deskColumns').innerHTML='<th aria-label="Watch"></th>'+cap('name','Bot')+'<th>Position</th><th>Equity curve</th>'+
   ['equity','gain','dd','seconds','trades','rate','balance','last'].map(k=>cap(k,fields.find(([id])=>id===k)[1])).join('')+'<th>Profile</th>';
 $('deskColumns').onclick=e=>{const th=e.target.closest('th[data-sort]');if(th)sortBy(th.dataset.sort)};
 function spark(values){
  if(values.length<2)return '—';
  const lo=Math.min(...values),range=Math.max(...values)-lo;
  const ps=values.map((p,i)=>(i*88/(values.length-1)).toFixed(1)+','+(range?29-26*(p-lo)/range:16).toFixed(1)).join(' ');
  return '<svg viewBox="0 0 88 32" width="88" height="32" aria-hidden="true"><polyline points="'+ps+'" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';
 }
 function active(b){return b.trades>0||b.side!=='Flat'}
 function table(){
  const term=$('findBot').value.trim().toLowerCase(),filter=$('deskFilter').value;
  const list=all.filter(b=>(b.name+' '+b.rule).toLowerCase().includes(term)&&
    (!filter||filter===b.mode||(filter==='open'&&b.side!=='Flat')||(filter==='star'&&favorites.has(b.slug))));
  list.sort((a,b)=>{
   const name=a.name.localeCompare(b.name,'en');
   if(sort==='name')return dir*name;
   if(sort==='gain'&&active(a)!==active(b))return active(a)?-1:1;
   if((a[sort]==null)!==(b[sort]==null))return a[sort]==null?1:-1;
   return dir*(a[sort]-b[sort])||a.dd-b.dd||b.trades-a.trades||name;
  });
  $('sortDir').textContent=dir>0?'↑':'↓';
  for(const th of document.querySelectorAll('#deskColumns th[data-sort]')){
   const active=th.dataset.sort===sort;
   th.setAttribute('aria-sort',active?(dir===1?'ascending':'descending'):'none');
   th.querySelector('span').textContent=active?$('sortDir').textContent:'';
  }
  $('totalBots').textContent=list.length;
  $('findEA').href='/experts/'+(term?'#q='+encodeURIComponent(term.slice(0,120)):'');
  $('noRows').hidden=!!list.length||!all.length;
  $('emptyPeriod').hidden=!!all.length;
  $('waitingDesk').hidden=book!=='live'||all.some(active);
  const ranks=new Map(all.filter(active).sort(byReturn).map((b,i)=>[b.slug,i+1]));
  const focus=document.activeElement?.dataset.focusbot;
  $('deskRows').innerHTML=list.map(b=>{
   const star=favorites.has(b.slug),rank=ranks.get(b.slug);
   return '<tr data-bot="'+b.slug+'" class="'+(selected===b.slug?'picked':'')+'">'+
    '<td><button class="star" data-focusbot="s'+b.slug+'" aria-label="Watch '+b.name+'" aria-pressed="'+star+'">'+(star?'★':'☆')+'</button></td>'+
    '<td><button class="rowbot" data-focusbot="b'+b.slug+'"><small class="rowRank" title="Overall return rank">'+(rank||'–')+'</small><i class="botImage face'+b.face+'"></i><span>'+b.name+'<small>'+b.rule+'</small></span></button></td>'+
    '<td class="position '+b.side+'">'+b.side+'</td><td class="'+color(b.gain)+'">'+spark(b.line)+'</td><td>'+usd(b.equity)+'</td>'+
    '<td class="'+color(b.gain)+'">'+(rank?pct(b.gain):'—')+'</td><td>'+(rank?b.dd.toFixed(2)+'%':'—')+'</td><td>'+duration(b.seconds)+'</td><td>'+b.trades+'</td><td>'+(b.rate===null?'—':b.rate.toFixed(1)+'%')+'</td><td>'+usd(b.balance)+'</td><td title="UTC">'+stamp(b.last)+'</td>'+
    '<td><a href="'+profile(b.slug)+'">Profile ↗</a></td></tr>';
  }).join('');
  if(focus)document.querySelector('[data-focusbot="'+focus+'"]')?.focus({preventScroll:true});
 }
 $('deskRows').onclick=e=>{
  const tr=e.target.closest('tr');if(!tr||e.target.closest('a'))return;
  const id=tr.dataset.bot;
  if(e.target.closest('.star')){
   if(favorites.has(id))favorites.delete(id);else favorites.add(id);
   try{localStorage.setItem('goldbots.watch',JSON.stringify([...favorites]))}catch{$('sortNote').textContent='Storage unavailable. Stars will last for this visit.'}
   table();return;
  }
  navigate(id,book);
  const target=$('focusBot');
  target.querySelector('a')?.focus({preventScroll:true});
  if(matchMedia('(max-width: 930px)').matches||target.getBoundingClientRect().top<0)target.scrollIntoView({block:'start'});
 };
 function panel(b){
  const target=$('focusBot');
  if(!b){target._key=null;target.innerHTML='<p class="awaiting">No completed sessions here yet. <a href="/seasons/">See earlier seasons ↗</a></p>';return}
  const actionTime=stamp;
  const log=b.events.slice(-20).reverse().map(e=>'<li><span>'+actionTime(e.open)+' · '+e.side+' '+usd(e.entry)+'</span><b class="'+color(e.pnl)+'">'+usd(e.pnl)+'</b><small>'+e.reason+(e.close?' · '+actionTime(e.close)+' · '+usd(e.exit):'')+'</small></li>').join('');
  const key=[b.slug,book,b.equity,b.dd,b.seconds,b.side,b.skipped,log].join();
  if(target._key===key)return;
  const wasOpen=target.querySelector('details')?.open&&target.dataset.slug===b.slug;
  target.dataset.slug=b.slug;target._key=key;
  target.innerHTML='<div class="botHero"><div class="botImage face'+b.face+'"></div><span class="symbol">'+(historical?periods[book]:replay?'Dec 21–23':'Paper account')+'</span><h2>'+b.name+'</h2><p>'+b.rule+'</p></div>'+
   '<div class="botStats"><div>Equity<b>'+usd(b.equity)+'</b></div><div>Return<b class="'+color(b.gain)+'">'+pct(b.gain)+'</b></div><div>Position<b class="'+b.side+'">'+b.side+'</b></div><div>Max DD<b>'+b.dd.toFixed(2)+'%</b></div></div>'+
   '<div class="botActions"><a href="'+profile(b.slug)+'">Profile ↗</a><a class="testSettings" href="/bots/'+b.slug+'/#period='+(historical?book:'mtd')+'&settings=1">Test settings ↗</a><button id="deskRun" title="Replay a historical backtest">▶ Backtest</button></div>'+
   (log?'<details '+(wasOpen?'open':'')+'><summary>Trade log · '+(b.events.length>20?'Last 20 of ':'')+b.events.length+' · UTC</summary><ol>'+log+'</ol></details>':
    '<button id="reviewLast">'+(replay?'Back to live market':'See 3-day replay →')+'</button>')+
   (b.skipped?'<small>'+b.skipped+' skipped · gaps or invalid entry</small>':'');
  $('deskRun').hidden=!window.GoldPlayback;
  if(!historical&&!replay)$('deskRun').textContent='▶ MTD backtest';
  $('deskRun').onclick=()=>replay?GoldPlayback.replay(b,demo):GoldPlayback.ranking(b.slug,GoldPeriods.get(historical?book:'mtd'));
  if($('reviewLast'))$('reviewLast').onclick=()=>navigate(b.slug,replay?'live':'replay');
 }
 function merge(...sets){
  const m=new Map();
  for(const group of sets)for(const x of group){
   const k=Math.floor(x.t/300);
   if(!m.has(k))m.set(k,x);
  }
  return [...m.values()].sort((a,b)=>a.t-b.t);
 }
 function byReturn(a,b){
  return b.gain-a.gain||a.dd-b.dd||b.trades-a.trades||a.name.localeCompare(b.name,'en');
 }
 function leader(month){
  const first=month&&month.rows.filter(b=>b.trades).sort(byReturn)[0];
  $('seasonTitle').textContent=first?'MTD leader':'Monthly season';
  $('seasonLeader').textContent=first?first.name:'Awaiting results';
  $('seasonGain').textContent=first?pct(first.gain):'';
  $('seasonGain').className=first?color(first.gain):'';
 }
 function showHistory(data){
  const daily=new Map();
  if(Array.isArray(data?.points))for(const q of data.points)if(q&&Number.isFinite(q.t)&&Number.isFinite(q.p))daily.set(Math.floor(q.t/86400),q);
  const view=[...daily.values()],end=view.at(-1);
  all=end?data.rows:[];
  const bot=all.find(b=>b.slug===selected);
  const move=end?end.p-view[0].p:0;
  $('fresh').textContent='Historical';
  $('fresh').className='';
  $('spot').textContent=end?usd(end.p):'—';
  $('spotChange').className=color(move);
  $('spotChange').textContent=view.length>1?(move>0?'+':'')+usd(move)+' · '+book.toUpperCase():'';
  $('asof').textContent=end?fullStamp(end.t)+' UTC':'Awaiting data';
  $('deskStatus').textContent=(data&&data.coverage||'No historical coverage yet.')+(end?' · '+data.source:'');
  GoldAttribution.render($('whyDesk'),all,all.filter(b=>b.trades).sort(byReturn)[0]);
  $('watchCaption').textContent=periods[book]+' · Historical · $1,000 per month · $5 risk';
  $('sortNote').textContent='Select a preset for its last 20 trades. Ranks follow overall return.';
  GoldChart.update(view,[],'Daily gold',true);
  panel(bot);table();
 }
 function quoteState(){
  const feed=merge(archive,recent),saved=feed.at(-1),at=now();
  const price=spot&&(!saved||spot.t>=saved.t)?spot:saved;
  const lastChange=price&&feed.slice().reverse().find(x=>x.p!==price.p);
  const idle=!lastChange||price.t-lastChange.t>1200;
  const connected=navigator.onLine!==false;
  const fresh=connected&&providerOK&&price===spot&&spot&&at-spot.t<180;
  const ticking=samplesOK&&saved&&at-saved.t<750;
  const closed=marketClosed();
  const current=Boolean(fresh&&ticking&&!idle&&!closed);
  const status=!connected?'Offline':closed?'Paused':current?'Live':!spot?'Cached':idle?'Unchanged':!fresh?'Delayed':'Sample lag';
  const view=feed.filter(q=>price&&q.t>=price.t-172800);
  for(const q of quotes)if(!view.length||q.t>view.at(-1).t)view.push(q);
  // Sampling drives paper decisions. Spot supersedes the last chart point
  // on a timestamp tie, without rewriting the archived decision input.
  if(price && view.at(-1)?.t===price.t)view[view.length-1]=price;
  else if(price&&(!view.length||price.t>view.at(-1).t))view.push(price);
  return {feed,view,current,ticking,closed,status};
 }
 function marketClosed(){
  const day=new Date(),u=day.getUTCDay(),md=day.toISOString().slice(5,10);
  return md==='12-25'||md==='01-01'||u===6||(u===0&&day.getUTCHours()<22)||(u===5&&day.getUTCHours()>=22);
 }
 function display(){
  if($('home')&&!$('home').hidden){
   const {view,current,status}=quoteState();
   GoldHome.quote(view,status,current);
   return;
  }
  if(!historical)$('whyDesk').hidden=true;
  $('deskFeed').hidden=historical;
  $('dailyQuote').hidden=!historical;
  let month,period;
  try{
   if(archive.length&&archive!==ingested){window.GoldPeriods.ingest(archive);ingested=archive}
   month=window.GoldPeriods.get('mtd');
   if(historical)period=window.GoldPeriods.get(book);
  }catch{ /* Keep the live book independent of historical coverage. */ }
  leader(month);
  if(historical){showHistory(period);return}
  $('sortNote').textContent='Select a preset to inspect trades. Stars save it to this browser.';
  const {feed,view:recentView,current,ticking,closed,status}=quoteState();
  const after=monthStart();
  const data=replay?demo:feed.filter(x=>x.t>=after);
  all=GoldEngine.run(bots,data,!replay&&current?spot:null).map(b=>({...b,rate:b.trades?100*b.wins/b.trades:null}));
  const bot=all.find(b=>b.slug===selected);
  const view=replay?demo:recentView;
  const end=view.at(-1);
  if(!end){
   $('spot').textContent=$('asof').textContent='—';
   $('fresh').textContent='Offline';$('spotChange').textContent='';
   $('deskStatus').textContent='Waiting for prices.';
   GoldChart.update([]);panel(bot);table();return;
  }
  const move=end.p-view[0].p;
  $('fresh').textContent=replay?'Replay':status==='Paused'?'Session paused':status;
  $('fresh').className=!replay&&current?'live':'';
  $('spot').textContent=usd(end.p);
  $('spotChange').className=color(move);
  $('spotChange').textContent=(move>0?'+':'')+usd(move)+' · '+(replay?'3d':Math.round((end.t-view[0].t)/3600)+'h');
  $('asof').textContent=stamp(end.t)+' UTC';
  $('deskStatus').textContent=replay?'Dec 21–23, 2026 · Five-minute gold bar opens · Separate replay':
   (closed?'Holiday or weekend · Paper entries paused. ':!current?'Last available prices. ':'Indicative spot · 30s refresh · 5m decisions. ')+
   (!archiveOK?'Archive pending. ':!ticking?'Waiting for fresh samples. ':'')+
   (now()<Date.UTC(2026,11,28,5)/1000?'First paper window opens Dec 28, New York.':
    !archiveOK?'Recent samples only. Results may be incomplete.':'Since '+new Date(after*1000).toISOString().slice(0,10)+' UTC.');
  $('watchCaption').textContent=(replay?'3-day replay':'Paper simulation')+' · $1,000 each · $5 risk · '+all.filter(b=>b.side!=='Flat').length+' open';
  const position=bot.events.at(-1);
  const levels=!replay&&position?.close===null&&bot.side!=='Flat'?paperBracket(bot,data):null;
  GoldChart.update(view,bot.events,bot.name,false,levels);
  panel(bot);table();
 }
 function validPrice(q){return q&&Number.isSafeInteger(q.t)&&q.t>=1797984000&&q.t<=now()+45&&Number.isFinite(q.p)&&q.p>=500&&q.p<=50000}
 function validate(body,stored){
  if(body.source!=='xaus.com'||(stored?body.version!==1:body.symbol!=='xau'||body.unit!=='troy_oz'||body.currency!=='USD'||body.interval_seconds!==300||body.data_state?.status!=='fresh'||!(Math.abs(Date.parse(body.updated_at)/1000-now())<=240)))throw Error();
  const data=body.points;
  if(!Array.isArray(data)||!data.length||data.length>(stored?74000:600)||!data.every((q,i)=>validPrice(q)&&(!i||q.t>data[i-1].t)))throw Error();
  return data.map(({t,p})=>({t,p}));
 }
 async function request(url){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),9000);
  try{
   const r=await fetch(url,{signal:abort.signal,referrerPolicy:'no-referrer',credentials:'omit'});
   if(!r.ok)throw Error();
   return await r.json();
  }finally{clearTimeout(timer)}
 }
 async function refresh(){
  if(document.hidden||refreshing||replay)return;
  refreshing=true;
  const work=[];
  if(now()>=nextArchive){
   nextArchive=now()+1800;
   work.push(request(archiveUrl).then(j=>{archive=validate(j,true);archiveOK=true}).catch(()=>{archiveOK=false;nextArchive=now()+300}));
  }
  if(!historical&&now()>=nextSamples){
   nextSamples=now()+300;samplesOK=false;
   work.push(request(sampleUrl).then(j=>{recent=validate(j,false);samplesOK=true}).catch(()=>{nextSamples=now()+90}));
  }
  if(!historical&&now()>=nextQuote){
   nextQuote=now()+30;providerOK=false;
   work.push(request(quoteUrl).then(j=>{
    const row={p:j.spot_usd_oz,t:Date.parse(j.price_as_of)/1000};
    if(!validPrice(row)||j.xau?.currency!=='USD'||j.xau.unit!=='troy_oz'||j.source!=='xaus.com'||(spot&&spot.t>row.t))throw Error();
    spot=row;providerOK=!j.stale&&j.data_state?.status==='fresh'&&Math.abs(Date.parse(j.updated_at)/1000-now())<180;
    if(quotes.at(-1)?.t===row.t)quotes[quotes.length-1]=row;
    else if(!quotes.length||row.t>quotes.at(-1).t)quotes=[...quotes.slice(-239),row];
   }).catch(()=>{nextQuote=now()+90}));
  }
  try{await Promise.all(work);if(work.length&&!document.hidden)display()}finally{refreshing=false}
 }
 window.addEventListener('offline',()=>{providerOK=false;display()});
 window.addEventListener('online',()=>{nextSamples=nextQuote=nextArchive=0;refresh()});
 route();refresh();setInterval(refresh,10000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){display();refresh()}});
})();

window.goldReady();
}