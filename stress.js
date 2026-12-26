;(() => {
  'use strict';
  const base = 20;
  const presets = [0,base,50,100,200];
  const cents = n => Math.round(n*100);
  const closed = b => cents(b.balance)-100000;
  const net = (b,fee) => closed(b)+(base-fee)*b.trades;
  const cutoff = b => b.trades && net(b,0)>0 ? Math.ceil(net(b,0)/b.trades) : null;
  const usd = n => (n<0?'−':'')+'$'+(Math.abs(n)/100).toFixed(2);
  const signed = n => (n>0?'+':'')+usd(n);
  const tone = n => n>0?'up':n<0?'down':'';
  const date = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
  const nameOrder = (a,b) => a.name.localeCompare(b.name);
  const benchmark = ['fade','break'].flatMap(mode=>[2,3,4].map(hours=>({mode,hours})));

  function pairs(rows) {
    return benchmark.map(({mode,hours})=>{
      const bots = rows.filter(b=>b.mode===mode && b.hours===hours).sort((a,b)=>a.target-b.target);
      if (bots.map(b=>b.target).join()!=='1,1.5,2,2.5,3') throw Error('Incomplete target set');
      return {title:(mode==='fade'?'Reversal':'Breakout')+' · '+hours+'h opening range',
        steps:bots.slice(1).map((b,i)=>({before:bots[i],after:b,change:closed(b)-closed(bots[i])}))};
    });
  }

  function weeks(days,rows) {
    // ISO strings already identify session dates. UTC arithmetic avoids browser-zone shifts.
    const groups = new Map();
    const oneDay = 86400000;
    let previous = -Infinity;
    days.forEach((day,i)=>{
      const t = Date.parse(day+'T00:00:00Z');
      if (!(t>previous)) throw Error('Invalid day sequence');
      previous = t;
      const offset = (new Date(t).getUTCDay()+6)%7;
      const monday = t-offset*oneDay;
      if (!groups.has(monday)) groups.set(monday,{first:i,start:t,count:0});
      const group = groups.get(monday);
      if (offset<5) {
        if (!group.count) group.start=t;
        group.end=t;
        group.count++;
      }
      group.last=i+1;
    });
    return Array.from(groups.values()).filter(g=>g.count).reverse().map(g=>{
      const ranked = g.count===5;
      const label = date.format(g.start)+(g.start===g.end?'':' – '+date.format(g.end))+
        ', '+new Date(g.end).getUTCFullYear();
      const entries = rows.map(b=>{
        if (b.line.length!==days.length+1) throw Error('Missing daily balances');
        // Only the latest session can carry open P&L. Use closed balance at that boundary.
        const end = g.last===days.length?b.balance:b.line[g.last];
        const value = cents(end)-cents(b.line[g.first]);
        if (!Number.isSafeInteger(value)) throw Error('Invalid daily balance');
        return {b,value};
      }).sort((a,b)=>(ranked?b.value-a.value:0)||nameOrder(a.b,b.b));
      if (ranked) entries.forEach((e,i)=>{
        e.rank=i && e.value===entries[i-1].value?entries[i-1].rank:i+1;
      });
      return {label,entries,ranked,count:g.count};
    });
  }

  if (typeof module!=='undefined' && module.exports) {
    module.exports = {base,closed,net,cutoff,pairs,weeks};
    return;
  }
  const $ = id=>document.getElementById(id);
  const tabs = document.querySelectorAll('.periods [data-period]');
  const reports = document.querySelectorAll('a[href="/tier-list/"],a[href="/seasons/"],a[href="/stress/"]');
  const methods = document.querySelectorAll('a[href="/tier-list/#methodology"]');
  const sections = document.querySelectorAll('.jump a[href^="#"]');
  // Let the browser scroll to the fragment without reloading and resetting the fee.
  for (const link of sections) link.addEventListener('click', event=>{
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (location.search !== link.search) history.replaceState(history.state,'',link.search);
  });
  let rows = [], active = 'mtd';
  const names = {mtd:'Month to date',ytd:'Year to date',all:'All time'};
  function node(parent,tag,text,cls) {
    const el = document.createElement(tag);
    if (text!==undefined) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  function bot(tr,b) {
    const th = node(tr,'th');
    th.scope = 'row';
    node(th,'a',b.name).href='/bots/'+encodeURIComponent(b.slug)+'/#period='+active;
  }
  function cash(tr,value,caption) {
    const cell = node(tr,'td',signed(value),tone(value));
    if (caption) cell.dataset.label=caption;
  }
  function table(parent,headers,label) {
    const region = node(parent,'div',undefined,'scroll');
    region.tabIndex=0;
    region.setAttribute('role','region');
    region.setAttribute('aria-label',label);
    const tbl = node(region,'table');
    const head = node(node(tbl,'thead'),'tr');
    for (const column of headers) node(head,'th',column).scope='col';
    return node(tbl,'tbody');
  }
  function costs() {
    if (!rows.length) return;
    const fee = cents(Number($('fee').value));
    $('charge').textContent=usd(fee);
    $('fee').setAttribute('aria-valuetext',usd(fee)+' per completed trade');
    $('adjusted').textContent='At '+usd(fee);
    const count = charge=>rows.filter(b=>net(b,charge)>0).length;
    $('profitable').replaceChildren();
    node($('profitable'),'b',count(fee)+' of '+rows.length+' setups');
    $('profitable').append('finish above zero at '+usd(fee)+' per trade.');
    for (const button of $('feeBars').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(Number(button.value)===fee));
    }
    const body = document.createDocumentFragment();
    for (const b of [...rows].sort((a,b)=>net(b,fee)-net(a,fee)||nameOrder(a,b))) {
      const tr = node(body,'tr');
      bot(tr,b);
      node(tr,'td',b.trades).dataset.label='Trades';
      cash(tr,closed(b),'At $0.20');
      cash(tr,net(b,fee),'At '+usd(fee));
      cash(tr,net(b,fee)-closed(b),'Change');
      const limit=cutoff(b);
      node(tr,'td',limit===null?'—':usd(limit)).dataset.label='Cutoff';
    }
    $('costRows').replaceChildren(body);
  }
  function setFee(fee) {
    $('fee').value=String(fee/100);
    costs();
  }
  function bars() {
    $('feeBars').replaceChildren();
    for (const fee of presets) {
      const count = rows.filter(b=>net(b,fee)>0).length;
      const button = node(node($('feeBars'),'li'),'button');
      button.value=fee;
      button.setAttribute('aria-label',usd(fee)+' per trade, '+count+' profitable setups');
      button.onclick=()=>setFee(fee);
      node(button,'span',usd(fee));
      const meter=node(button,'meter');
      meter.max=rows.length;
      meter.value=count;
      meter.setAttribute('aria-hidden','true');
      node(node(button,'b',count),'small',' / '+rows.length);
    }
  }
  function weekly(groups) {
    const weekRows=$('weekRows');
    weekRows.replaceChildren();
    for (const {label,entries,ranked,count} of groups) {
      const box = node(weekRows,'details',undefined,'week');
      const heading = node(box,'summary');
      node(heading,'b',label);
      const leader=entries[0];
      const ties=entries.filter(e=>e.rank===1).length;
      const winner=ties>1 ? ties+' tied' : leader.b.name;
      node(heading,'span',ranked?winner:'Partial week');
      node(heading,'strong',ranked?signed(leader.value):'Unranked',ranked?tone(leader.value):'');
      node(box,'p',count+' weekday'+(count===1?'':'s')+' · '+entries.filter(e=>e.value>0).length+' of '+entries.length+' setups finished above zero.');
      function populate() {
        const tbody=table(box,ranked?['#','Bot','Net USD']:['Bot','Net USD'],label+' closed results');
        for (const e of entries) {
          const tr=node(tbody,'tr');
          if (ranked) node(tr,'td',e.rank);
          bot(tr,e.b);
          cash(tr,e.value);
        }
      }
      if (groups.length>52) box.addEventListener('toggle',populate,{once:true});
      else populate();
    }
    if (!groups.length) node(weekRows,'p','No weekday sessions in this period.');
  }
  function targets(groups) {
    $('pairs').replaceChildren();
    let improved=0, changed=0, total=0;
    for (const {title,steps} of groups) {
      const box=node($('pairs'),'details');
      node(box,'summary',title);
      const body=table(box,['Target','Before','After','Change'],title);
      for (const {before,after,change} of steps) {
        const tr=node(body,'tr');
        const cell=node(tr,'th');
        cell.scope='row';
        const link=node(cell,'a',before.target+'R → '+after.target+'R ↗');
        link.href='/bots/'+encodeURIComponent(after.slug)+'/#period='+active+'&vs='+encodeURIComponent(before.slug)+'&metric=balance';
        link.setAttribute('aria-label','Compare '+before.name+' and '+after.name+' equity');
        cash(tr,closed(before));
        cash(tr,closed(after));
        cash(tr,change);
        total++;
        if (change>0) improved++;
        if ((closed(before)>0)!==(closed(after)>0)) changed++;
      }
    }
    $('sensitivity').textContent='A higher target improved net profit in '+improved+' of '+total+
      ' comparisons. It changed whether the bot finished above zero in '+changed+' of '+total+'.';
  }

  function render(period) {
    active=period;
    for (const link of reports) if(!link.closest('.gbBar')) link.href=link.pathname+(active==='all'&&link.pathname==='/tier-list/'?'#range&period=':'#period=')+active;
    for (const link of methods) link.href='/tier-list/?period='+active+'#methodology';
    const query=new URLSearchParams(location.search);
    query.set('period',active);
    for (const link of sections) link.href='?'+query+link.hash;
    for (const button of tabs) button.setAttribute('aria-pressed',String(button.dataset.period===period));
    $('periodTitle').textContent=names[period]||(period.length===4?'Year ':'Season ')+period;
    $('stressReport').hidden=true;
    $('noCoverage').hidden=false;
    rows=[];
    for (const id of ['source','through','coverage','weekRows','pairs','costRows','feeBars','profitable','sensitivity']) $(id).replaceChildren();
    try {
      const data=window.GoldPeriods.get(period);
      for (const id of ['source','through','coverage']) $(id).textContent=data[id]||'';
      if (!data.rows.length || !data.days.length) {
        $('noCoverage').textContent='No sessions are available for this period. Try a different period or ';
        node($('noCoverage'),'a','see monthly rankings ↗').href='/seasons/';
        return;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(data.through)) {
        const dates = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
        $('through').textContent=dates.format(Date.parse(data.days[0]))+' – '+dates.format(Date.parse(data.through));
      }
      if (data.rows.length!==30) throw Error('Incomplete benchmark');
      const groups=weeks(data.days,data.rows);
      const comparisons=pairs(data.rows);
      rows=data.rows;
      bars();
      costs();
      weekly(groups);
      targets(comparisons);
      $('noCoverage').hidden=true;
      $('stressReport').hidden=false;
    } catch {
      $('noCoverage').textContent='The benchmark could not load all 30 rules for this period. Try the other period or reload this page.';
    }
  }
  for (const button of tabs) button.onclick=()=>{
    const period=button.dataset.period;
    const url=new URL(location.href);
    url.searchParams.delete('period');
    url.hash='period='+period;
    history.replaceState(null,'',url);
    render(period);
  };
  function route(initial=false) {
    const period=new URLSearchParams(location.hash.slice(1)).get('period') ||
      new URLSearchParams(location.search).get('period');
    const key=Object.hasOwn(names,period) || /^\d{4}(?:-(0[1-9]|1[0-2]))?$/.test(period) ? period : 'mtd';
    if (initial || key!==active) render(key);
  }
  window.addEventListener('goldcalendar',()=>route(true));
  window.addEventListener('hashchange',()=>route());
  $('fee').oninput=costs;
  $('resetFee').onclick=()=>setFee(base);
  route(true);
})();
