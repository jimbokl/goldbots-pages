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

;(() => {
  'use strict';
  const metrics = [
    ['balance', 'End balance'], ['gain', 'Return'], ['dd', 'Max daily drawdown'],
    ['rate', 'Win rate'], ['pf', 'Profit factor'], ['streak', 'Max losing streak'],
    ['trades', 'Closed trades'], ['skipped', 'Skipped sessions'], ['fees', 'Fees']
  ];
  const decimal = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
  const percent = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:3});
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
  function cents(value) {
    const n = Math.round(value * 100);
    return Number.isFinite(value) && Number.isSafeInteger(n) && Math.abs(value * 100 - n) < 1e-6 ? n : null;
  }

  // Calendar events are chronological, net of fees, and may span monthly resets.
  function closed(row) {
    if (!row.trades || !Array.isArray(row.events) || row.events.length !== row.trades) return {};
    let profit = 0, loss = 0, wins = 0, run = 0, streak = 0;
    for (const event of row.events) {
      const pnl = cents(event?.pnl);
      if (pnl === null || event.close === null) return {};
      if (pnl > 0) { profit += pnl; wins++; }
      if (pnl < 0) loss -= pnl;
      run = pnl < 0 ? run + 1 : 0;
      streak = Math.max(run, streak);
    }
    // On the $1,000 starting balance, one percentage point is 1,000 cents.
    if (wins !== row.wins || !Number.isFinite(row.gain) ||
        Math.abs(profit - loss - row.gain * 1000) > 1e-6) return {};
    return {pf: loss ? profit / loss : 'No loss', streak};
  }

  function results(row) {
    if (!row) return {};
    const trades = count(row.trades);
    return {
      balance: cents(row.balance), gain: row.gain, dd: row.dd >= 0 ? row.dd : null,
      rate: trades && row.rate >= 0 && row.rate <= 100 ? row.rate : null,
      trades, skipped: count(row.skipped), fees: trades === null ? null : trades * 20,
      ...closed(row)
    };
  }
  const change = (a,b) => Number.isFinite(a) && Number.isFinite(b) ? b - a : null;
  function magnitude(value) {
    const n = Math.abs(value);
    // Keep a small nonzero delta distinct from an unchanged result.
    return n > 0 && n < 0.005 ? n.toPrecision(1) : decimal.format(n);
  }
  function format(key, value, delta = false) {
    if (!Number.isFinite(value)) return value === 'No loss' ? value : '—';
    const sign = value < 0 ? '−' : value > 0 && (delta || key === 'gain') ? '+' : '';
    const n = Math.abs(value);
    if (key === 'balance' || key === 'fees') return sign + '$' + decimal.format(n / 100);
    if (['trades','skipped','streak'].includes(key)) return sign + n;
    const unit = key === 'pf' ? '' : delta ? ' pp' : '%';
    return sign + (key === 'gain' ? percent.format(n) : magnitude(n)) + unit;
  }

  function summary(a,b) {
    if (a.trades === 0 && b.trades === 0) return 'Neither preset closed a trade in this period.';
    const balance = change(a.balance,b.balance), dd = change(a.dd,b.dd);
    if (balance === null || dd === null) return 'A balance or daily drawdown is unavailable for this period.';
    const end = balance ? format('balance',Math.abs(balance)) + (balance > 0 ? ' above' : ' below') + ' Default' : 'level with Default';
    const risk = dd ? magnitude(dd) + ' pp' + (dd > 0 ? ' higher' : ' lower') : 'unchanged';
    return 'Custom finished ' + end + ' and its maximum daily drawdown was ' + risk + '.';
  }

  function render(root, baseline, chosen) {
    const panel = root.ownerDocument.createElement('section');
    panel.className = 'goldDelta';
    function add(parent,tag,text) {
      const node = root.ownerDocument.createElement(tag);
      if (text !== undefined) node.textContent = text;
      parent.append(node);
      return node;
    }
    const a = results(baseline), b = results(chosen);
    add(panel,'h2','Default vs Custom');
    const note = !baseline && !chosen ? 'No history for this period.' :
      !baseline || !chosen ? (baseline ? 'Custom' : 'Default') + ' has no history for this period. Changes are unavailable.' :
      summary(a,b);
    add(panel,'p',note).className = 'goldDeltaSummary';
    const table = add(panel,'table');
    table.setAttribute('aria-label','Default vs Custom results');
    const header = add(add(table,'thead'),'tr');
    for (const [label,row] of [['Metric'],['Default',baseline],['Custom',chosen],['Change']]) {
      const column = add(header,'th',label);
      column.scope = 'col';
      if (row === null) add(column,'span','No history');
      else if (row) add(column,'span',row.trades === 0 ? 'No trades' : row.name);
    }
    const body = add(table,'tbody');
    for (const [key,label] of metrics) {
      const tr = add(body,'tr');
      tr.dataset.metric = key;
      add(tr,'th',label).scope = 'row';
      add(tr,'td',format(key,a[key]));
      add(tr,'td',format(key,b[key]));
      const diff = change(a[key],b[key]);
      const cell = add(tr,'td',format(key,diff,true));
      if (diff && ['balance','gain','dd'].includes(key)) {
        cell.className = (key === 'dd' ? diff < 0 : diff > 0) ? 'goldDeltaUp' : 'goldDeltaDown';
      }
    }
    add(panel,'p','Change = Custom − Default. Rates use percentage points (pp). A dash means unavailable.').className = 'goldDeltaKey';
    add(panel,'p','Results include $0.20 per closed trade. Profit factor divides total gains by total losses in absolute terms, after fees. Daily drawdown can miss intraday losses.').className = 'goldDeltaNote';
    root.replaceChildren(panel);
  }
  window.GoldDelta = {render};
})();

;(() => {
  'use strict';
  const families = {fade:'Reversal',break:'Breakout'};
  const ranges = [2,3,4], targets = [1,1.5,2,2.5,3];
  const metrics = {
    gain:['Return','Return (%)','Net change relative to $1,000.'],
    dd:['Drawdown','Max DD (%)','Largest decline from a daily equity peak. Intraday losses can be larger.'],
    rate:['Win rate','Win rate (%)','Winning trades as a share of all closed trades.'],
    cost:['Costs','Costs (USD)','Total modeled cost at $0.20 per closed trade, already included in return.'],
    pf:['Profit factor','Profit factor','Total gains divided by total losses in absolute terms, after costs.']
  };
  const id = (mode,h,t) => [mode,h,t].join(':');
  function add(parent,tag,cls,text) {
    const el = document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    parent.append(el);
    return el;
  }

  // Check all closed events against the $1,000 reference return before showing PF.
  function factor(row) {
    if (!Array.isArray(row.events) || !row.trades || row.events.length!==row.trades) return null;
    let profit=0, loss=0, wins=0;
    for (const e of row.events) {
      if (!e || e.close===null || !Number.isFinite(e.pnl)) return null;
      const n = Math.round(e.pnl*100);
      if (!Number.isSafeInteger(n) || Math.abs(n-e.pnl*100)>1e-6) return null;
      if (n>0) {profit+=n; wins++;}
      else loss-=n;
    }
    if (wins!==row.wins || !Number.isFinite(row.gain) || Math.abs(profit-loss-row.gain*1000)>1e-6) return null;
    return loss ? profit/loss : 'No loss';
  }
  function value(row,key) {
    if (!row || !Number.isSafeInteger(row.trades) || row.trades<0) return null;
    if (!row.trades) return 'No trades';
    if (key==='pf') return factor(row);
    if (key==='cost') return row.trades*20/100;
    if (key==='rate') {
      if (!Number.isInteger(row.wins) || row.wins<0 || row.wins>row.trades) return null;
      return 100*row.wins/row.trades;
    }
    if (!Number.isFinite(row[key]) || (key==='dd' && row.dd<0)) return null;
    return row[key];
  }
  function format(v,key,units=true) {
    if (v===null) return '—';
    if (typeof v==='string') return v;
    const sign=v<0?'−':key==='gain' && v>0?'+':'';
    const number=Math.abs(v).toFixed(key==='rate'?1:2);
    return sign+(units && key==='cost'?'$':'')+number+(units && !['pf','cost'].includes(key)?'%':'');
  }
  function sensitivity(selected,cells,key) {
    if (!selected) return cells.some(c=>c.row)?'Choose an available preset to inspect adjacent settings.':'No observations for this period.';
    const {mode,h,t,v}=selected;
    const label=families[mode]+' · '+h+'h · '+t+'R';
    if (!Number.isFinite(v)) return label+' · '+(v==='No loss'?'No losses to divide by.':v==='No trades'?'No closed trades.':'This metric is unavailable.');
    const neighbors=cells.filter(c=>c.mode===mode && Math.abs(h-c.h)+2*Math.abs(t-c.t)===1);
    const values=neighbors.map(c=>c.v).filter(Number.isFinite);
    const head=label+' · '+format(v,key)+'. ';
    if (!values.length) return head+'No comparable adjacent settings.';
    const low=Math.min(...values), high=Math.max(...values);
    const boundary=low===high?format(low,key):format(low,key)+' to '+format(high,key);
    const flipped=key==='gain' && values.filter(n=>n*v<0).length;
    return head+'Changing the range by 1h or the target by 0.5R gave '+boundary+' ('+
      values.length+' of '+neighbors.length+' adjacent presets).'+
      (flipped?' '+flipped+' switched between profit and loss.':'');
  }

  function mount(root,onPick) {
    let metric='gain', baseline, chosen;
    const cells=[], filters=[];
    root.replaceChildren();
    root.classList.add('hm-root');
    const bar=add(root,'div','hm-bar');
    add(bar,'h2','hm-title','Settings heatmap');
    const tools=add(bar,'div','hm-filter');
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Heatmap metric');
    for (const [k,[name]] of Object.entries(metrics)) {
      const button=add(tools,'button','',name);
      button.type='button';
      button.dataset.hmMetric=k;
      button.onclick=()=>{metric=k; paint();};
      filters.push(button);
    }
    const meta=add(root,'div','hm-meta');
    const caption=add(meta,'b');
    const legend=add(meta,'div','hm-key');
    add(legend,'span','hm-default','Default');
    add(legend,'span','hm-picked','Selected');
    const panels=add(root,'div','hm-panels');
    for (const [mode,name] of Object.entries(families)) {
      const family=add(panels,'div','hm-family');
      const table=add(family,'table');
      const title=add(table,'caption');
      add(title,'strong','',name);
      add(title,'span','','Target →');
      const head=add(add(table,'thead'),'tr');
      for (const title of ['Range',...targets.map(t=>t+'R')]) add(head,'th','',title).scope='col';
      const body=add(table,'tbody');
      const group=[];
      for (const h of ranges) {
        const tr=add(body,'tr');
        add(tr,'th','',h+'h').scope='row';
        for (const t of targets) {
          const btn=add(add(tr,'td'),'button','hm-cell');
          btn.type='button';
          const cell={mode,h,t,btn,group};
          group.push(cell);
          cells.push(cell);
          btn.onclick=()=>{if(cell.row) onPick(cell.row.slug);};
          btn.onfocus=()=>{for(const other of group) other.btn.tabIndex=other===cell?0:-1;};
          btn.onkeydown=e=>{
            const offsets={ArrowLeft:-1,ArrowRight:1,ArrowDown:5,ArrowUp:-5};
            let next=group.indexOf(cell);
            if (e.key==='Home') next=group.findIndex(c=>c.row);
            else if (e.key==='End') next=group.length-1-[...group].reverse().findIndex(c=>c.row);
            else if (Object.hasOwn(offsets,e.key)) {
              do {next+=offsets[e.key];} while(group[next] && !group[next].row);
            } else return;
            e.preventDefault();
            group[next]?.btn.focus();
          };
        }
      }
    }
    const summary=add(root,'p','hm-summary');
    summary.setAttribute('role','status');
    const foot=add(root,'p','hm-foot');
    function paint() {
      caption.textContent=metrics[metric][1];
      for(const b of filters) b.setAttribute('aria-pressed',String(metric===b.dataset.hmMetric));
      const center=metric==='pf'?1:0;
      let max=0, missing=false;
      for(const c of cells) {
        c.v=value(c.row,metric);
        if(Number.isFinite(c.v)) max=Math.max(max,Math.abs(c.v-center));
        if(c.v===null) missing=true;
      }
      let selected;
      for (const c of cells) {
        const {btn,row,mode,h,t,v}=c;
        const isBase=!!row && row.slug===baseline;
        const active=!!row && row.slug===chosen;
        if(active)selected=c;
        btn.dataset.baseline=String(isBase);
        btn.setAttribute('aria-pressed',String(active));
        if (row) btn.dataset.slug=row.slug;
        else delete btn.dataset.slug;
        btn.disabled=!row;
        const distance=Number.isFinite(v)?v-center:0;
        btn.dataset.level=distance?Math.ceil(4*Math.abs(distance)/max):0;
        btn.dataset.tone=metric==='dd'?'loss':metric==='cost'?'cost':metric==='rate'?'rate':distance<0?'loss':'gain';
        const number=format(v,metric,false);
        btn.textContent=number;
        btn.classList.toggle('hm-small',number.length>6);
        btn.classList.toggle('hm-na',!Number.isFinite(v));
        const title=[families[mode],h+'h',t+'R',metrics[metric][0],v===null?'Unavailable':format(v,metric),
          row && row.trades>0?row.trades+' closed trades':'',isBase?'Default':'',active?'Selected':''].filter(Boolean).join(' · ');
        btn.title=title;
        btn.setAttribute('aria-label',title);
      }
      for(const first of cells.filter(c=>c===c.group[0])) {
        const group=first.group;
        const tab=group.find(c=>c.row && document.activeElement===c.btn) ||
          group.find(c=>c.row && c.row.slug===chosen) || group.find(c=>c.row);
        for (const cell of group) cell.btn.tabIndex=cell===tab?0:-1;
      }
      summary.textContent=sensitivity(selected,cells,metric);
      foot.textContent=metrics[metric][2]+(missing?' A dash means unavailable.':'');
    }
    function update(rows,baselineSlug,chosenSlug) {
      const lookup=new Map();
      for (const row of rows || []) {
        if (!row || !/^[a-z0-9-]+$/.test(row.slug || '')) continue;
        const key=id(row.mode,row.hours,row.target);
        lookup.set(key,lookup.has(key)?null:row);
      }
      baseline=baselineSlug;
      chosen=chosenSlug;
      for (const c of cells) c.row=lookup.get(id(c.mode,c.h,c.t));
      paint();
    }
    update([]);
    return update;
  }
  window.GoldHeatmap={mount};
})();

;(() => {
 'use strict';
 const prefix='goldbots:experiment:v1:';
 const timestamp=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'medium'});
 const validText=(s,max)=>typeof s==='string' && s.length<=max && !!s.trim() && !/[\x00-\x1f\x7f]/.test(s);

 // The profile owns version resolution. Only accept its root-relative, hash-only links.
 function validSnapshot(value){
  if(!validText(value?.title,200) || !validText(value.href,2048))return false;
  const match=/^\/bots\/[a-z0-9]+(?:-[a-z0-9]+)*\/#([\w.=%&~:+-]+)$/.exec(value.href);
  if(!match || !/^https?:/.test(document.baseURI) || new URL(value.href,document.baseURI).origin!==location.origin)return false;
  const params=new URLSearchParams(match[1]);
  const seen=new Set();
  for(const [key,val] of params){
   if(seen.has(key) || !/^[a-zA-Z][\w.-]*$/.test(key) || !/^[\w.:~+-]+$/.test(val))return false;
   seen.add(key);
  }
  return !/(^&|&&|&$)/.test(match[1]) && params.get('settings')==='1' &&
   /^(?:mtd|ytd|all|\d{4}(?:-(?:0[1-9]|1[0-2]))?)$/.test(params.get('period'));
 }
 function readRecord(raw){
  if(!raw || raw.length>4096)return null;
  let record;
  try{record=JSON.parse(raw)}catch{return null}
  return validSnapshot(record) && validText(record.name,80) && Number.isSafeInteger(record.savedAt) &&
   record.savedAt>0 && record.savedAt<=8640000000000000 ? record : null;
 }
 function element(tag,cls,text){
  const el=document.createElement(tag);
  el.className='exp-'+cls;
  el.textContent=text;
  return el;
 }
 let active;
 function mount(root,snapshot){
  if(active?.root===root && root.contains(active.input)){
   active.snapshot=snapshot;
   return;
  }
  active?.controller.abort();
  root.innerHTML=`
   <section class="exp-panel" aria-labelledby="expHeading">
    <div class="exp-heading">
     <h3 id="expHeading">Saved experiments</h3>
     <span class="exp-count" aria-hidden="true"></span>
    </div>
    <p class="exp-note" id="expNote">Saved only in this browser. Clearing site data removes your experiments.</p>
    <form class="exp-form" autocomplete="off">
     <label for="experimentName">Experiment name</label>
     <div class="exp-controls">
      <input id="experimentName" type="text" maxlength="80" required placeholder="e.g. Shorter range" aria-describedby="expNote">
      <button id="saveExperiment" type="submit">Save experiment</button>
     </div>
    </form>
    <div class="exp-status" role="status" aria-atomic="true"></div>
    <ul class="exp-list" aria-label="Saved experiments"></ul>
    <p class="exp-empty">No experiments yet. Saved comparisons appear on every bot profile.</p>
   </section>`;
  const input=root.querySelector('#experimentName'),list=root.querySelector('.exp-list');
  const status=root.querySelector('.exp-status'),empty=root.querySelector('.exp-empty');
  const controller=new AbortController();
  const panel=active={root,input,controller,snapshot};
  function report(message,error=false){
   status.classList.toggle('exp-error',error);
   status.textContent=message;
  }
  function row({key,name,title,href,savedAt}){
   const item=element('li','item','');
   item.dataset.key=key;
   const info=element('div','info','');
   const date=element('time','date',timestamp.format(savedAt));
   date.dateTime=new Date(savedAt).toISOString();
   info.append(element('bdi','name',name),element('span','title',title),date);
   const description=name+' · '+title+' · '+date.textContent;
   const open=element('a','open','Reopen');
   open.href=href;
   open.referrerPolicy='no-referrer';
   open.setAttribute('aria-label','Reopen '+description);
   open.addEventListener('click',event=>{
    // An identical fragment won't trigger the profile's hashchange handler.
    if(open.href===location.href && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey){
     event.preventDefault();
     location.reload();
    }
   });
   const remove=element('button','delete','Delete');
   remove.type='button';
   remove.setAttribute('aria-label','Delete '+description);
   remove.addEventListener('click',()=>{
    try{localStorage.removeItem(key)}catch{return report('Could not delete this experiment. Check browser storage.',true)}
    refresh('Experiment deleted.');
   });
   item.append(info,open,remove);
   return item;
  }
  function refresh(message=''){
   const entries=[];
   let skipped=false;
   try{
    const store=window.localStorage;
    for(let i=0;i<store.length;i++){
     const key=store.key(i);
     if(!key?.startsWith(prefix))continue;
     const record=readRecord(store.getItem(key));
     if(record)entries.push({...record,key});
     else skipped=true;
    }
   }catch{
    empty.hidden=true;
    report('Browser storage is unavailable. Allow site data to use saved experiments.',true);
    return;
   }
   entries.sort((a,b)=>b.savedAt-a.savedAt || a.key.localeCompare(b.key));
   const focused=document.activeElement,previous=focused?.closest('.exp-item');
   const index=Array.from(list.children).indexOf(previous);
   list.replaceChildren(...entries.map(row));
   root.querySelector('.exp-count').textContent=entries.length;
   empty.hidden=entries.length>0;
   if(index>=0){
    const same=entries.findIndex(entry=>entry.key===previous.dataset.key);
    const next=list.children[same<0?Math.min(index,entries.length-1):same];
    (next?.querySelector(focused.tagName)||input).focus();
   }
   report([message,skipped?'Some saved experiments could not be read.':''].filter(Boolean).join(' '),skipped);
  }
  root.querySelector('form').addEventListener('submit',event=>{
   event.preventDefault();
   const name=input.value.trim();
   if(!validText(name,80)){
    input.focus();
    return report('Enter an experiment name.',true);
   }
   let current;
   try{current=panel.snapshot()}catch{current=null}
   if(!validSnapshot(current))return report('This comparison is unavailable. Choose a valid preset and period to save.',true);
   try{
    const id=crypto.getRandomValues(new Uint32Array(4)).join('-');
    const record={name,title:current.title,href:current.href,savedAt:Date.now()};
    localStorage.setItem(prefix+id,JSON.stringify(record));
   }catch{return report('Could not save. Browser storage may be full or blocked.',true)}
   input.value='';
   refresh('Experiment saved.');
  });
  window.addEventListener('storage',event=>{
   if(event.key===null || event.key.startsWith(prefix))refresh('Saved experiments updated.');
  },{signal:controller.signal});
  window.addEventListener('pageshow',event=>{if(event.persisted)refresh()},{signal:controller.signal});
  refresh();
 }
 window.GoldExperiments={mount};
})();

;(() => {
  'use strict';
  const months = 'January February March April May June July August September October November December'.split(' ');
  const empty = {missing:'Missing', inactive:'Inactive', future:'Upcoming'};
  const direction = gain => gain > 0 ? 'positive' : gain < 0 ? 'negative' : 'flat';

  function add(parent, tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function percent(gain) {
    const n = Math.abs(gain);
    const digits = n && n < 0.005 ? Number(n.toPrecision(2)) : n.toFixed(2);
    return (gain > 0 ? '+' : gain < 0 ? '−' : '') + digits + '%';
  }

  function observation(periods, slug, key, current) {
    if (key > current) return {state:'future'};
    const batch = periods.get(key);
    const row = batch?.rows?.find(r => r?.slug === slug);
    if (!row || batch.days?.length === 0 || !Number.isSafeInteger(row.trades) || row.trades < 0)
      return {state:'missing'};
    if (!row.trades) return {state:'inactive'};
    if (!Number.isFinite(row.gain)) return {state:'missing'};
    return {state:direction(row.gain), gain:row.gain, trades:row.trades};
  }

  function cell(parent, slug, key, name, result, provisional, selected) {
    const {state, gain, trades} = result;
    const link = add(parent, 'a');
    link.href = '/bots/' + encodeURIComponent(slug) + '/#period=' + key;
    link.dataset.month = key;
    link.dataset.state = state;
    if (provisional) link.dataset.provisional = 'true';
    if (selected) link.setAttribute('aria-current', 'true');
    const value = empty[state] || percent(gain);
    const count = trades ? trades + (trades === 1 ? ' trade' : ' trades') : '—';
    const desc = state === 'inactive' ? 'Inactive, no trades' : empty[state] || value + ', ' + count;
    link.title = name + ' ' + key.slice(0,4) + ', ' + desc + (provisional ? ', provisional' : '');
    link.setAttribute('aria-label', link.title);
    add(link, 'time', name.slice(0,3)).dateTime = key;
    add(link, 'strong', value);
    add(link, 'small', provisional ? 'Provisional' : count);
    if (Math.abs(gain) >= 1) link.classList.add('mg-strong');
  }

  function summary(parent, results) {
    // Sort only our local observations. GoldPeriods caches and shares its rows.
    results.sort((a,b) => a.gain - b.gain);
    const n = results.length;
    const counts = add(parent, 'div', undefined, 'mg-counts');
    add(counts, 'b', n + ' completed ' + (n === 1 ? 'month' : 'months') + ' with trades');
    for (const state of ['positive','negative','flat']) {
      const count = results.filter(r => r.state === state).length;
      const label = add(counts, 'span');
      add(label, 'b', count).dataset.metric = state;
      label.append(' ' + state);
    }
    const stats = add(parent, 'dl');
    function metric(key, label, gain, showDates = false) {
      const pair = add(stats, 'div');
      add(pair, 'dt', label);
      const value = add(pair, 'dd', n ? percent(gain) : '—');
      value.dataset.metric = key;
      if (n) value.dataset.state = direction(gain);
      if (showDates && n) {
        const ties = results.filter(r => r.gain === gain).map(r => r.label);
        const detail = add(value, 'small', ties[0] + (ties.length > 1 ? ' +' + (ties.length - 1) + ' more' : ''));
        if (ties.length > 1) {
          detail.title = ties.join(', ');
          detail.setAttribute('aria-label', detail.title);
        }
      }
    }
    // The calendar reports 0.001 percentage points per cent of P&L.
    const total = results.reduce((sum,r) => sum + Math.round(r.gain * 1000), 0);
    const median = n && (results[Math.floor((n-1)/2)].gain + results[Math.floor(n/2)].gain) / 2;
    metric('best', 'Best month', results.at(-1)?.gain, true);
    metric('worst', 'Worst month', results[0]?.gain, true);
    metric('mean', 'Mean month', n && total / (1000 * n));
    metric('median', 'Median month', median);
  }

  function render(root, slug) {
    if (!root) return;
    const periods = window.GoldPeriods;
    const {years, month:current} = periods || {};
    if (!slug || !Array.isArray(years) || !current || typeof periods.get !== 'function') {
      root.replaceChildren();
      return;
    }
    const requested = new URLSearchParams(location.hash.slice(1)).get('period') ||
      new URLSearchParams(location.search).get('period') || 'mtd';
    const selected = requested === 'mtd' ? current : requested;
    const focused = root.contains(document.activeElement) && document.activeElement.dataset.month;
    const panel = document.createElement('section');
    panel.className = 'monthgrid';
    panel.setAttribute('aria-label', 'Monthly performance');
    add(panel, 'h2', 'Monthly performance');
    add(panel, 'p', 'Historical simulation · $1,000 reset each month · No compounding');
    const overview = add(panel, 'div', undefined, 'mg-overview');
    const table = add(panel, 'table');
    table.setAttribute('aria-label', 'Monthly returns by year');
    const body = add(table, 'tbody');
    const completed = [];
    for (const year of [...years].sort((a,b) => b - a)) {
      const tr = add(body, 'tr');
      add(tr, 'th', year).scope = 'row';
      months.forEach((name, i) => {
        const key = year + '-' + String(i + 1).padStart(2, '0');
        const result = observation(periods, slug, key, current);
        cell(add(tr, 'td'), slug, key, name, result, key === current, key === selected);
        if (key < current && result.trades) completed.push({...result, label:name.slice(0,3) + ' ' + year});
      });
    }
    summary(overview, completed);
    add(panel, 'p', 'Open a month to inspect its sessions. Missing sessions are excluded.');
    root.replaceChildren(panel);
    if (focused) panel.querySelector('[data-month="' + focused + '"]')?.focus({preventScroll:true});
  }

  window.GoldMonths = {render};
})();

// A snapshot is an input consistency check. It conveys no ownership or trading authority.
;(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const periodKey=period=>period==='mtd'?GoldPeriods.month:period==='ytd'?GoldPeriods.month.slice(0,4):period;
 const signs=new WeakMap();
 function stamp(data,period,base,pick){
  // Include all observed times and prices, even when a changed observation has no trade.
  let input=signs.get(data);
  const sum=(str,h=2166136261)=>{
   for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
   return h>>>0;
  };
  if(input==null){
   input=sum(JSON.stringify(data.points.map(q=>[q.t,q.p])));
   signs.set(data,input);
  }
  return sum([period,base,pick,GoldPeriods.revision,data.through].join('/'),input).toString(36);
 }
 function resolve(q,period,slug){
  const settings=q.has('settings')||q.has('rev')||q.has('through')||q.has('check');
  const months=!settings&&q.get('view')==='months';
  if(!settings)return {months,editing:false,data:GoldPeriods.get(period)};
  const stale='This comparison can’t be reproduced. Its model version or recorded prices are unavailable.';
  const invalid='This settings link is incomplete or contains an unsupported value.';
  const problem=message=>({problem:message,data:{days:[],rows:[]}});
  const locked=q.has('rev')||q.has('through')||q.has('check');
  const fields=['period','vs','settings','metric','rev','through','check'];
  if([...q.keys()].some(k=>!fields.includes(k)||q.getAll(k).length!==1)||
    !['','1'].includes(q.get('settings'))||
    (q.has('metric')&&!['balance','gain','dd'].includes(q.get('metric')))||
    (q.has('period')&&q.get('period')!==period)||
    (q.has('vs')&&!/^[a-z0-9-]+$/.test(q.get('vs'))))return problem(invalid);
  const cutoff=q.get('through'),chosen=q.get('vs')||slug;
  if(locked){
   if(q.get('rev')!==GoldPeriods.revision)return problem(stale);
   if(!fields.every(k=>q.get(k))||!/^(\d{4}(-\d{2})?|all)$/.test(period)||!/^\d{4}-\d\d-\d\d$/.test(cutoff))return problem(invalid);
  }
  let data=GoldPeriods.get(period,cutoff);
  const matches=d=>d?.through===cutoff&&stamp(d,period,slug,chosen)===q.get('check');
  if(locked&&!matches(data)){
   if(!data.corrected)return problem(stale);
   const archive=GoldPeriods.original(period,cutoff);
   if(!matches(archive))return problem(stale);
   data=archive;
  }
  if(data.rows.length&&!data.rows.some(b=>b.slug===chosen))return problem(invalid);
  return {editing:true,locked,chosen,data};
 }
 function mount(slug,{load,draw,chartMode}){
  let base,pick,current,period,heat,initialized=false;
  const snapshot=()=>{
   if(!current?.editing||!pick||!base)return null;
   const data=current.data,key=periodKey(period);
   const params=new URLSearchParams({period:key,settings:1,rev:GoldPeriods.revision,through:data.through,
    vs:pick.slug,metric:chartMode(),check:stamp(data,key,slug,pick.slug)});
   return {href:'/bots/'+slug+'/#'+params,title:base.name+' vs '+pick.name+' · '+key+' · through '+data.through};
  };
  function route(params){
   history.replaceState(null,'','#'+params);
   load();
  }
  function change(field,value){
   if(!pick)return;
   const find={mode:pick.mode,hours:pick.hours,target:pick.target,[field]:value};
   const row=current.data.rows.find(b=>b.mode===find.mode&&b.hours===find.hours&&b.target===find.target);
   if(row)choose(row.slug);
  }
  function choose(candidate){
   const b=current.data.rows.find(r=>r.slug===candidate);
   if(!b)return;
   pick=b;
   const params=new URLSearchParams({period,settings:1,vs:b.slug,metric:chartMode()});
   if(current.locked){
    params.set('rev',GoldPeriods.revision);
    params.set('through',current.data.through);
    params.set('check',stamp(current.data,period,slug,b.slug));
   }
   history.replaceState(null,'','#'+params);
   paint();
   draw();
  }
  function paint(){
   const same=pick.slug===base.slug;
   const lab=new URLSearchParams({period:current.locked?periodKey(period):period,bots:same?slug:slug+','+pick.slug});
   if(current.locked)lab.set('until',current.data.through);
   $('labLink').href='/lab/#'+lab;
   for(const [field,key] of [['mode','rule'],['hours','hours'],['target','target']]){
    for(const option of document.querySelectorAll('#presetMaker [data-'+key+']'))
      option.setAttribute('aria-pressed',String(option.dataset[key]===String(pick[field])));
   }
   $('stopExplain').textContent=pick.mode==='fade'?'Enter on a return inside the range. Stop at the excursion extreme.':'Follow a break outside the range. Stop at the opposite edge.';
   $('targetExplain').textContent='1R = $5 planned risk. Target $'+(pick.target*5).toFixed(2)+' before costs.';
   $('candidateTitle').hidden=same;
   $('baselineTitle').textContent=same?'Default = Custom · '+base.name:'Default · '+base.name;
   $('customName').textContent='Custom · '+pick.name;
   $('viewSelection').textContent='View '+pick.name+' on the chart ↑';
   $('sharePreset').textContent='Copy comparison link ↗';
   const format=r=>r.trades?(r.gain>0?'+':'')+r.gain.toFixed(2)+'%':'No trades';
   $('quickDelta').textContent=same?'Select a setting to compare with this default.':'Return '+format(base)+' → '+format(pick)+'  ·  Trades '+base.trades+' → '+pick.trades;
   $('phoneDelta').textContent='Default '+format(base)+' → Custom '+format(pick);
   GoldDelta.render($('deltaPanel'),base,pick);
   heat(current.data.rows,slug,pick.slug);
  }
  function openSettings(){
   route(new URLSearchParams({period,settings:1,vs:slug}));
  }
  $('showOverview').onclick=()=>route(new URLSearchParams({period}));
  $('editPreset').onclick=openSettings;
  $('startOver').onclick=()=>route(new URLSearchParams({period:'mtd',settings:1}));
  $('latestData').onclick=()=>route(new URLSearchParams({period,settings:1,vs:pick.slug,metric:chartMode()}));
  $('showMonths').onclick=()=>route(new URLSearchParams({period,view:'months'}));
  $('resetPreset').onclick=()=>choose(slug);
  $('presetMaker').onclick=e=>{
   const d=e.target.closest('button')?.dataset;
   if(d?.rule)change('mode',d.rule);
   if(d?.hours)change('hours',Number(d.hours));
   if(d?.target)change('target',Number(d.target));
  };
  $('goMap').onclick=()=>{
   const cell=$('heatPanel').querySelector('[aria-pressed=true][data-slug]');
   $('heatPanel').scrollIntoView({block:'start'});
   cell?.focus({preventScroll:true});
  };
  $('viewSelection').onclick=()=>{$('workbench').scrollIntoView({block:'start'});$('cursor').focus({preventScroll:true})};
  $('goSave').onclick=()=>{$('experiments').scrollIntoView({block:'center'});$('experimentName').focus({preventScroll:true})};
  $('sharePreset').onclick=async()=>{
   const saved=snapshot();
   if(!saved)return;
   const url='https://goldbots.online'+saved.href;
   try{await navigator.clipboard.writeText(url);$('sharePreset').textContent='Comparison link copied ✓'}
   catch{window.prompt('Copy this comparison link',url)}
  };
  function show(state,key,active){
   current=state;period=key;base=active;
   const editing=!!state.editing,invalid=!!state.problem,months=!!state.months;
   const enabled=editing&&!!active;
   document.body.classList.toggle('editing',editing);
   document.body.classList.toggle('monthly',months);
   document.body.classList.toggle('badSettings',invalid);
   $('settingsProblem').hidden=!invalid;
   $('settingsProblem').querySelector('span').textContent=state.problem||'';
   for(const [id,on] of [['showOverview',!editing&&!months&&!invalid],['editPreset',editing],['showMonths',months]])
    $(id).setAttribute('aria-pressed',String(on));
   $('monthPanel').hidden=!months;
   if(months)GoldMonths.render($('monthPanel'),slug);
   $('experiments').hidden=!editing;
   $('lockedNote').hidden=!state.locked;
   $('lockedNote').querySelector('span').textContent=!state.locked?'':state.data.legacy?
     'Original prices through '+state.data.through+' · Some sessions were sampled one hour late.':
     'Saved window · Prices through '+state.data.through;
   $('labLink').textContent=state.data.legacy?'Lab with corrected data ↗':'Account lab ↗';
   $('latestData').textContent=state.data.legacy?'Use corrected data':'Use latest data';
   $('compareBox').hidden=editing;
   $('candidateTitle').hidden=true;
   $('baselineTitle').textContent=base?.name||'';
   for(const id of ['presetMaker','settingsResults','quickDelta'])$(id).hidden=!enabled;
   pick=enabled?state.data.rows.find(b=>b.slug===state.chosen):null;
   if(editing&&!initialized){
    GoldExperiments.mount($('experiments'),snapshot);
    heat=GoldHeatmap.mount($('heatPanel'),choose);initialized=true;
   }
   if(enabled)paint();
  }
  return {show, snapshot, get editing(){return current?.editing},get comparison(){return pick&&pick.slug!==slug?pick:null},get choice(){return pick?.slug}};
 }
 window.GoldSettings={resolve,mount};
})();

// The range simulator uses a six-way rule/window choice, then up to five targets.
// Identity still travels through the original slug, including for the named examples.
window.GoldRangePicker=(group,choice,rows,selected,onPick,{exclude='',label}={})=>{
 const key=r=>r.mode+':'+r.hours;
 function caption(r){
   return (['midas','onyx','helios','aurum','aurum-ii'].includes(r.slug)?r.name+' · ':'')+r.target+'R';
 }
 const pool=rows.filter(r=>r.slug!==exclude);
 const selectedRow=rows.find(r=>r.slug===selected);
 const byKey=new Map();
 for(const r of pool){
   if(!byKey.has(key(r)))byKey.set(key(r),[]);
   byKey.get(key(r)).push(r);
 }
 group.replaceChildren();
 for(const id of [...byKey.keys()].sort()){
   const variants=byKey.get(id).sort((a,b)=>a.target-b.target);
   const r=variants[0];
   group.add(new Option((r.mode==='fade'?'Reversal':'Breakout')+' · '+r.hours+'h',id));
 }
 group.value=key(selectedRow||rows.find(r=>r.slug===exclude)||pool[0]||{});
 function options(id){
   const menu=byKey.get(group.value)||[];
   choice.replaceChildren();
   if(exclude)choice.add(new Option('No comparison',''));
   for(const r of menu)choice.add(new Option(label?label(r,caption):caption(r),r.slug));
   choice.value=id;
 }
 options(selectedRow?.slug||'');
 group.disabled=choice.disabled=!pool.length;
 group.onchange=()=>{
   const before=pool.find(r=>r.slug===choice.value)||rows.find(r=>r.slug===exclude);
   const menu=byKey.get(group.value);
   const next=menu.find(r=>r.target===before?.target)||menu[0];
   options(next.slug);
   onPick();
 };
 choice.onchange=onPick;
};

;(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const listing=$('results');
 const graph=$('graph'), select=$('compare'), cursor=$('cursor');
 const entries=listing?Array.from(listing.querySelectorAll('a.entry')):[];
 const formatDay=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
 const labelDay=iso=>formatDay.format(new Date(iso+'T00:00:00Z'));
 const cash=v=>(v<-.004?'−':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const pct=v=>(v>0?'+':'')+v.toFixed(2).replace('-','−')+'%';
 const tint=v=>v<0?'down':v>0?'up':'';
 const tier=b=>!b.trades?'U':b.gain>=1?'A':b.gain>0?'B':b.gain>-1?'C':'D';
 const order=(a,b)=>Number(!a.trades)-Number(!b.trades)||b.gain-a.gain||a.dd-b.dd||b.trades-a.trades||a.name.localeCompare(b.name,'en');
 const group=(selector,key,selected)=>{
  for(const button of document.querySelectorAll(selector))button.setAttribute('aria-pressed',String(button.dataset[key]===selected));
 };
 const labels={mtd:'Month to date',ytd:'Year to date',all:'All time'};
 const stamp=()=>period==='mtd'?'':'#period='+period;
 const methodology=$('methodology');
 // Only page actions carry the selected period. Global destinations are stable.
 const reportHref=a=>a.pathname+(a.pathname==='/tier-list/'?(period==='all'?'#range&period=all':'#period='+period):stamp());
 const reports=[...document.querySelectorAll('a[href="/tier-list/"]:not([data-keep]),a[href="/seasons/"],a[href="/stress/"]')].filter(a=>!a.closest('.gbBar'));
 const weeks=document.querySelectorAll('a[href="/stress/#weeks"]');
 const method=document.querySelector('#tiers a[href="#methodology"]');
 function reportLinks(){
  for(const a of reports)a.href=reportHref(a);
  for(const a of weeks)a.href='/stress/?period='+period+'#weeks';
  if(method){
   const query=new URLSearchParams(location.search);
   query.set('period',period);
   method.href='?'+query+'#methodology';
  }
 }
 // Keep filters and sorting in this document when the fragment becomes an anchor.
 method?.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(location.search!==method.search)history.replaceState(history.state,'',method.search);
 });
 const bySlug=new Map();
 const slug=document.querySelector('[data-profile]')?.dataset.profile;
 const editor=slug?GoldSettings.mount(slug,{load,draw,chartMode:()=>mode}):null;
 let period='mtd',days=[],active,mode='gain',pinned=0,grade='',measure,peer,x,y,right;
 const setGrade=(element,value)=>{
  element.textContent=value;
  element.className='grade '+value;
  element.title=value==='U'?'Unranked':'Tier '+value;
 };
 function boards(data){
  for(const entry of entries){
   const b=bySlug.get(entry.dataset.bot);
   const play=entry.parentElement.querySelector('.miniRun');
   play.hidden=!b||!window.GoldPlayback;
   play.onclick=()=>GoldPlayback.ranking(b.slug,data);
   const get=cls=>entry.querySelector('.'+cls);
   Object.assign(entry.dataset,{rank:b?b.rank:0,tier:b?b.tier:'U',trades:b?b.trades:0,dd:b?b.dd:0});
   get('rank').textContent=b&&b.trades?String(b.rank).padStart(2,'0'):'—';
   setGrade(get('grade'),entry.dataset.tier);
   get('net').className='net'+(b?' '+tint(b.gain):'');
   get('net').textContent=b?pct(b.gain):'—';
   get('dip').textContent=b?b.dd.toFixed(2)+'%':'—';
   get('trades').textContent=b?b.trades:'—';
   const svg=get('spark');
   svg.setAttribute('class','spark '+(b?tint(b.gain):''));
   svg.textContent='';
   if(!b)continue;
   const lo=Math.min(...b.line),hi=Math.max(...b.line);
   const path=document.createElementNS('http://www.w3.org/2000/svg','polyline');
   path.setAttribute('points',b.line.map((v,i)=>(110*i/days.length).toFixed(2)+','+(lo===hi?14:29*(hi-v)/(hi-lo)).toFixed(2)).join(' '));
   svg.appendChild(path);
  }
  filter();
  $('listing').hidden=false;
 }
 function filter(){
  const search=$('search').value.toLowerCase().trim().split(/\s+/);
  const sort=$('order').value;
  entries.sort((a,b)=>(a.dataset[sort]-b.dataset[sort])*(sort==='trades'?-1:1)||a.dataset.rank-b.dataset.rank);
  let count=0;
  for(const item of entries){
   const text=item.querySelector('.identity').textContent.toLowerCase();
   item.hidden=(grade && grade!==item.dataset.tier)||!search.every(t=>text.includes(t));
   item.parentElement.hidden=item.hidden;
   listing.appendChild(item.parentElement);
   if(!item.hidden)count++;
  }
  $('count').textContent=count+(count===1?' range setup':' range setups');
  $('empty').hidden=count>0;
  $('findEA').href='/experts/#q='+encodeURIComponent($('search').value.trim().slice(0,120));
 }
 function details(rows){
  const b=active;
  for(const id of ['copyProfile','performance','breakdown','history','position','next'])$(id).hidden=!b;
  if(!b)return;
  $('copyProfile').hidden=!!editor.editing;
  const multi=days[0].slice(0,4)!==days[days.length-1].slice(0,4);
  setGrade(document.querySelector('#position .grade'),b.tier);
  $('place').textContent=b.trades?'Rank '+b.rank+' of '+rows.length+' · '+labels[period]:'Unranked · Awaiting a closed trade';
  $('gain').textContent=pct(b.gain);
  $('gain').className=tint(b.gain);
  $('drawdown').textContent=b.dd.toFixed(2)+'%';
  $('trades').textContent=b.trades;
  $('wins').textContent=b.trades?(b.wins*100/b.trades).toFixed(1)+'%':'—';
  $('summary').textContent=b.wins+' wins across '+b.trades+' closed trades · '+b.skipped+' skipped sessions';
  $('balance').textContent=cash(b.balance);
  const end=b.line[b.line.length-1];
  $('equity').textContent=cash(end);
  $('net').textContent=cash(end-b.line[0]);
  $('net').className=tint(end-b.line[0]);
  $('historyTitle').textContent='Daily equity · '+days.length+(days.length===1?' session':' sessions');
  $('historyRows').innerHTML=days.map((iso,i)=>{
   const net=Math.round(b.line[i+1]*100)-Math.round(b.line[i]*100);
   return '<tr><td>'+(multi?iso:labelDay(iso))+'</td><td class="'+tint(net)+'">'+cash(net/100)+'</td><td>'+cash(b.line[i+1])+'</td></tr>';
  }).join('');
  const other=rows[b.rank%rows.length];
  $('next').href='/bots/'+other.slug+'/'+stamp();
  $('next').textContent='Next · '+other.name+' ›';
  for(const o of select.options)o.disabled=!!o.value&&!bySlug.has(o.value);
  if(!bySlug.has(select.value))select.value='';
  cursor.max=days.length;
  cursor.value=pinned;
  draw();
 }
 const fmt=v=>mode==='balance'?cash(v):pct(v);
 function values(line){
  let peak=line[0];
  return line.map(v=>{
   peak=Math.max(peak,v);
   return mode==='balance'?v:mode==='dd'?100*(v-peak)/peak:100*(v-line[0])/line[0];
  });
 }
 function inspect(){
  const i=+cursor.value;
  $('copyProfile').textContent='Copy chart link ↗';
  $('date').textContent=i?(days.length>250?days[i-1]:labelDay(days[i-1])):'Start';
  $('today').textContent=i?'Day '+cash(active.line[i]-active.line[i-1]):'Opening';
  $('mineValue').textContent=fmt(measure[i]);
  $('peerValue').textContent=peer.length?fmt(peer[i]):'';
  cursor.setAttribute('aria-valuetext',$('date').textContent+' · '+fmt(measure[i])+(peer.length?' vs '+fmt(peer[i]):''));
  const dot=(a,c)=>'<circle cx="'+x(i)+'" cy="'+y(a[i])+'" r="4" fill="'+c+'" stroke="#080b10"/>';
  $('pointer').innerHTML='<path d="M'+x(i)+' 6V201" stroke="#8995a8" stroke-dasharray="3 4"/>'+dot(measure,'#ffca53')+(peer.length?dot(peer,'#53e4fa'):'');
 }
 function draw(){
  if(!active)return;
  measure=values(active.line);
  const opponent=editor.editing?editor.comparison:bySlug.get(select.value);
  peer=opponent?values(opponent.line):[];
  group('[data-mode]','mode',mode);
  $('openPeer').hidden=!peer.length;
  if(peer.length)$('openPeer').href='/bots/'+opponent.slug+'/'+stamp();
  const w=Math.max(graph.clientWidth,195);
  right=w-(mode==='balance'?68:55);
  const all=measure.concat(peer);
  const top=Math.max(...all),bottom=Math.min(...all);
  const step=Math.max((top-bottom)/4,.01);
  const base=10**Math.floor(Math.log10(step));
  const unit=Math.ceil(step/base)*base;
  const hi=top===bottom?top+2*unit:Math.ceil(top/unit)*unit;
  const lo=top===bottom?top-2*unit:Math.floor(bottom/unit)*unit;
  x=i=>6+(right-6)*i/days.length;
  y=v=>14+180*(hi-v)/(hi-lo);
  const points=a=>a.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  let svg='<svg viewBox="0 0 '+w+' 228" role="img" aria-label="Daily '+({balance:'equity',gain:'return',dd:'drawdown'})[mode]+'"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffca53" stop-opacity=".21"/><stop offset="1" stop-color="#ffca53" stop-opacity="0"/></linearGradient></defs>';
  for(let n=0;n<=4;n++){
   const v=lo+(hi-lo)*n/4;
   const label=mode==='balance'?'$'+Number(v.toFixed(2)).toLocaleString('en-US'):Number(v.toFixed(2))+'%';
   svg+='<path d="M6 '+y(v)+'H'+right+'" stroke="#303b4b"/><text x="'+(w-1)+'" y="'+(y(v)+4)+'" text-anchor="end">'+label+'</text>';
  }
  const slots=Math.min(days.length,Math.max(1,Math.min(6,Math.floor(right/58))));
  for(let n=0;n<=slots;n++){
   const i=Math.round(n*days.length/slots);
   const label=!i?'Start':days.length>250?days[i-1].slice(0,7):labelDay(days[i-1]);
   svg+='<text x="'+x(i)+'" y="221" text-anchor="'+(n===0?'start':'middle')+'">'+label+'</text>';
  }
  svg+='<polygon points="6,198 '+points(measure)+' '+right+',198" fill="url(#wash)"/>';
  if(peer.length)svg+='<polyline class="peer" points="'+points(peer)+'"/>';
  graph.innerHTML=svg+'<polyline points="'+points(measure)+'"/><g id="pointer"></g></svg>';
  inspect();
 }
 function hrefState(){
  const params=new URLSearchParams({period});
  if(active){
   params.set('vs',select.value);
   params.set('metric',mode);
   params.set('day',pinned);
   if(pinned)params.set('date',days[pinned-1]);
  }
  return '#'+params;
 }
 function syncLabPeer(){
  if(editor.editing||!active)return;
  const peer=select.value;
  const bots=peer&&peer!==slug&&bySlug.has(peer)?slug+','+peer:slug;
  $('labLink').href='/lab/#'+new URLSearchParams({period,bots});
 }
 function restore(){
  const hash=new URLSearchParams(location.hash.slice(1));
  const get=k=>hash.getAll(k).length===1?hash.get(k):null;
  const requested=get('period')||new URLSearchParams(location.search).get('period');
  period=/^\d{4}(?:-(0[1-9]|1[0-2]))?$/.test(requested)||['ytd','all'].includes(requested)?requested:'mtd';
  if(!labels[period])labels[period]=(period.length===4?'Year ':'Season ')+period;
  group('[data-period]','period',period);
  for(const a of document.querySelectorAll('[data-keep]'))a.href=reportHref(a);
  reportLinks();
  bySlug.clear();
  active=null;
  days=[];
  let rows=[];
  const view=listing?null:GoldSettings.resolve(hash,period,slug);
  const data=listing?window.GoldPeriods.get(period):view.data;
  if(data.days.length && data.rows.length){
   days=data.days;
   rows=data.rows.map(b=>{
    if(!/^[a-z0-9-]+$/.test(b.slug)||b.line.length!==days.length+1||!b.line.every(Number.isFinite))throw Error('Invalid period');
    return {...b,tier:tier(b)};
   }).sort(order);
   rows.forEach((b,index)=>{b.rank=index+1;bySlug.set(b.slug,b)});
  }
  const startYear=days.length&&days[0].slice(0,4), endYear=days.length&&data.through.slice(0,4);
  $('range').textContent=labels[period]+(days.length?' · '+labelDay(days[0])+(startYear===endYear?'':', '+startYear)+' – '+labelDay(data.through)+', '+endYear:' · No coverage yet');
  $('source').textContent=data.source||'';
  $('notes').textContent=data.coverage||'';
  const labQuery=new URLSearchParams({period});
  if(slug)labQuery.set('bots',slug);
  $('labLink').href='/lab/#'+labQuery;
  $('labLink').hidden=!!view?.problem;
  GoldAttribution.render($('whyRanking'),rows,listing?rows[0]:bySlug.get(slug));
  if(listing){boards(data);return}
  active=bySlug.get(slug);
  const candidate=get('vs'),metric=get('metric');
  const other=candidate===''||candidate!==slug&&bySlug.has(candidate)?candidate:select.dataset.default;
  GoldRangePicker($('peerGroup'),select,rows,other,()=>{
    syncLabPeer();draw();
    if(!editor.editing)history.replaceState(history.state,'',hrefState());
  },{exclude:slug});
  mode=['balance','dd'].includes(metric)?metric:'gain';
  pinned=/^\d{1,3}$/.test(get('day')) && +get('day')<=days.length?+get('day'):days.length;
  $('expired').hidden=true;
  if(get('date')!==null){
   const index=days.indexOf(get('date'));
   pinned=index<0?days.length:index+1;
   $('expired').hidden=index>=0;
  }
  $('profileRun').hidden=!active||view.months||!window.GoldPlayback;
  $('profileRun').onclick=()=>GoldPlayback.ranking(editor.choice||slug,data);
  editor.show(view,period,active);
  details(rows);
  syncLabPeer();
 }
 function load(){
  try{restore()}
  catch(error){
   $('whyRanking').hidden=true;
   if(!listing)$('profileRun').hidden=true;
   console.error(error);
   active=null;
   $('range').textContent='Current results unavailable';
   $('source').textContent='';
   $('notes').textContent='Refresh the page to try again.';
   if(listing){bySlug.clear();boards()}else details([]);
  }
 }
 for(const button of document.querySelectorAll('[data-period]'))button.onclick=()=>{
  period=button.dataset.period;
  pinned=0;
  const state=new URLSearchParams({period});
  if(editor?.editing){
   state.set('settings','1');
   state.set('metric',mode);
   if(editor.choice)state.set('vs',editor.choice);
  }else if(listing&&period==='all'){state.set('view','range')}else if(graph){state.set('metric',mode);state.set('vs',select.value)}
  const url=new URL(location.href);
  url.searchParams.delete('period');
  url.hash=state;
  history.replaceState(null,'',url);
  load();
 };
 $('periods').hidden=false;
 if(listing){
  $('search').oninput=$('order').onchange=filter;
  $('clear').onclick=()=>{
   $('search').value='';
   $('order').value='rank';
   $('filters').querySelector('button').click();
   $('search').focus();
  };
  for(const button of document.querySelectorAll('#filters button'))button.onclick=()=>{
   grade=button.dataset.tier;
   group('#filters button','tier',grade);
   filter();
  };
 }else{
  for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{mode=button.dataset.mode;draw()};
  cursor.oninput=()=>{pinned=+cursor.value;inspect()};
  graph.onpointerdown=graph.onpointermove=e=>{
   cursor.value=Math.round((e.clientX-graph.getBoundingClientRect().left-6)*days.length/(right-6));
   if(e.type==='pointerdown'||e.buttons)pinned=+cursor.value;
   inspect();
  };
  graph.onpointerleave=()=>{cursor.value=pinned;inspect()};
  window.addEventListener('resize',draw);
  $('copyProfile').onclick=async()=>{
   const url=document.querySelector('[rel=canonical]').href+hrefState();
   try{await navigator.clipboard.writeText(url);$('copyProfile').textContent='Link copied ✓'}
   catch{window.prompt('Copy this chart link',url)}
  };
 }
 window.addEventListener('goldcalendar',load);
 window.addEventListener('hashchange',()=>{
  if(location.hash==='#methodology')methodology.open=true;
  load();
 });
 if(location.hash==='#methodology')methodology.open=true;
 load();
})();

;(()=>{const s=document.querySelector(".studyLinks.snapshot");if(s&&!document.getElementById("listing").hidden)s.hidden=true;})();