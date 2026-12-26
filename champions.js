;(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const periods = window.GoldPeriods;
  const note = byId('hallState'), year = byId('hallYear'), month = byId('hallMonth');
  const reports = document.querySelectorAll('a[href="/tier-list/"],a[href="/stress/"],a[href="/seasons/"]');
  const memo = new Map();
  function node(parent, tag, text='', cls='') {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.textContent = text;
    parent.append(n);
    return n;
  }
  function link(parent, text, href, cls) {
    const n = node(parent,'a',text,cls);
    n.href = href;
    return n;
  }
  const score = (a,b) => b.gain-a.gain || a.dd-b.dd || b.trades-a.trades || a.name.localeCompare(b.name,'en');
  const pct = n => (n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(2)+'%';
  const tone = n => n>0?'up':n<0?'down':'';
  const url = (bot,key) => '/bots/'+bot.slug+'/#period='+key;
  const rankUrl = key => '/tier-list/#'+(key==='all'?'range&':'')+'period='+key;
  const id = (y,m) => y+'-'+String(m).padStart(2,'0');
  function portrait(parent,bot) {
    node(parent,'span','','avatar face'+(Number.isInteger(bot.face)&&bot.face>=0&&bot.face<=5?bot.face:0)).setAttribute('aria-hidden','true');
  }
  function results(key) {
    if (!memo.has(key)) {
      const data = periods.get(key);
      const rows = data.days.length ? data.rows.filter(b=>Number.isFinite(b.gain)&&
        Number.isFinite(b.dd)&&Number.isInteger(b.trades)&&b.trades>0&&/^[a-z0-9-]+$/.test(b.slug)).sort(score) : [];
      memo.set(key,{...data, rows, first:rows[0]});
    }
    return memo.get(key);
  }
  function award(title, key, provisional) {
    const {first:bot,days,through} = results(key);
    const card = node(byId('leaders'),'article','','podium');
    const bar = node(card,'div','','podHead');
    node(bar,'span',title);
    node(bar,'span',!bot?'Unranked':provisional?'Provisional':'Finished','status');
    if (!bot) {
      node(card,'p',days.length?'No closed trades':'No coverage yet','blank');
      return;
    }
    const main = link(card,'',url(bot,key),'champ');
    const scene = node(main,'div','','scene');
    portrait(scene,bot);
    node(scene,'strong','#1','number');
    const stats = node(main,'div','','podStats');
    node(stats,'h3',bot.name);
    node(stats,'strong',pct(bot.gain),'bigGain '+tone(bot.gain));
    node(stats,'span',bot.dd.toFixed(2)+'% DD · '+bot.trades.toLocaleString('en-US')+(bot.trades===1?' trade':' trades'));
    const footer = node(card,'div','','podFoot');
    node(footer,'span','Through '+(through||days[days.length-1]));
    link(footer,'Rankings ↗',rankUrl(key));
  }
  function calendarCell(stamp, selected, titles) {
    const future = stamp>periods.month, pending = stamp===periods.month;
    const data = future ? null : results(stamp);
    const bot = data && data.first;
    const cell = node(byId('calendar'),'article','','tile'+(stamp===selected?' selected':'')+(bot?'':' absent'));
    const heading = node(cell,'div','','tileHead');
    const label = names[+stamp.slice(-2)-1];
    if (bot) {
      const compare = node(heading,'button',label);
      compare.setAttribute('aria-pressed',String(stamp===selected));
      compare.setAttribute('aria-label','Compare '+label+' '+stamp.slice(0,4));
      compare.onclick = () => {
        month.value = stamp.slice(-2);
        choose();
        month.focus({preventScroll:true});
        byId('leaders').scrollIntoView({block:'start'});
      };
    } else node(heading,'span',label);
    node(heading,'span',future?'Upcoming':pending?'Provisional':bot?'#1':'Unranked','status');
    if (!bot) {
      node(cell,'p',future?'Season ahead':data.days.length?'No closed trades':'No coverage','quiet');
      return;
    }
    const a = link(cell,'',url(bot,stamp),'winner');
    portrait(a,bot);
    const detail = node(a,'div');
    node(detail,'strong',bot.name);
    node(detail,'b',pct(bot.gain),tone(bot.gain));
    if (!pending) {
      if (!titles.has(bot.slug)) titles.set(bot.slug,{bot,stamps:[]});
      titles.get(bot.slug).stamps.push(stamp);
    }
  }
  function table(titles, yearly) {
    const board = byId('trophies');
    board.replaceChildren();
    const winners = [...titles.values()].sort((a,b)=>b.stamps.length-a.stamps.length || a.bot.name.localeCompare(b.bot.name,'en'));
    const total = winners.reduce((sum,r)=>sum+r.stamps.length,0);
    byId('trophyCount').textContent = total+' of 12 awarded';
    if (!total) {
      node(board,'p','No completed seasons with ranked bots yet.','quiet');
      return;
    }
    const table = node(board,'table');
    table.setAttribute('aria-labelledby','trophyTitle');
    const row = node(node(table,'thead'),'tr');
    for (const title of ['Bot','Titles','Winning months']) node(row,'th',title).scope = 'col';
    const body = node(table,'tbody');
    for (const {bot,stamps} of winners) {
      const tr = node(body,'tr');
      const name = link(node(tr,'td'),'',url(bot,yearly),'titleBot');
      portrait(name,bot);
      node(name,'strong',bot.name);
      node(tr,'td',String(stamps.length),'titleCount');
      const list = node(node(tr,'td'),'div','','months');
      for (const stamp of stamps) link(list,names[+stamp.slice(-2)-1].slice(0,3),url(bot,stamp));
    }
  }
  function draw(scope) {
    const y = year.value;
    const currentYear = y===periods.month.slice(0,4);
    const annual = currentYear?'ytd':y;
    const selected = id(y,+month.value);
    for (const link of reports) if(!link.closest('.gbBar')) link.href=link.pathname==='/tier-list/'?rankUrl(scope||selected):link.pathname+'#period='+(scope||selected);
    const pending = selected===periods.month;
    const key = pending?'mtd':selected;
    const label = names[+month.value-1]+' '+y;
    const selectedData = results(key);
    byId('leaders').replaceChildren();
    award(label,key,pending);
    award(y+(currentYear?' YTD':''),annual,currentYear);
    award('All time','all',true);
    byId('hallSource').textContent = ['DD = maximum drawdown',selectedData.source,selectedData.coverage].filter(Boolean).join(' · ');
    byId('calendarTitle').textContent = y+' seasons';
    byId('annualRanks').href = rankUrl(annual);
    byId('trophyTitle').textContent = y+' title count';
    byId('calendar').replaceChildren();
    const titles = new Map();
    for(let i=1;i<=12;i++) calendarCell(id(y,i),selected,titles);
    table(titles,annual);
    byId('hallData').hidden=false;
    document.querySelector('.dates').hidden=false;
    note.className='screenReader';
    note.textContent='Comparing '+label+', '+y+' and all time.';
  }
  function options(desired) {
    month.replaceChildren();
    for (let i=1; i<=12; i++) {
      const option = node(month,'option',names[i-1]);
      option.value=String(i).padStart(2,'0');
      option.disabled=id(year.value,i)>periods.month;
    }
    const latest = year.value===periods.month.slice(0,4)?periods.month.slice(-2):'12';
    month.value = desired && desired<=latest ? desired : latest;
  }
  function restore() {
    const p = new URLSearchParams(location.hash.slice(1)).get('period') ||
      new URLSearchParams(location.search).get('period') || '';
    const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(p)&&p<=periods.month&&periods.years.includes(+p.slice(0,4));
    const annual = /^\d{4}$/.test(p)&&periods.years.includes(+p);
    year.value = annual?p:(valid?p:periods.month).slice(0,4);
    options(valid?p.slice(-2):null);
    draw(annual||['mtd','ytd','all'].includes(p)?p:null);
  }
  function choose() {
    const url=new URL(location.href);
    url.searchParams.delete('period');
    url.hash='period='+id(year.value,+month.value);
    history.replaceState(null,'',url);
    draw();
  }
  try {
    if (!periods || !periods.years.length || !periods.years.includes(+periods.month.slice(0,4))) throw Error();
    const years=()=>{
      year.replaceChildren();
      for (const y of [...periods.years].sort((a,b)=>b-a)) node(year,'option',String(y)).value=String(y);
    };
    years();
    year.onchange=()=>{options(month.value);choose();};
    month.onchange=choose;
    addEventListener('goldcalendar',()=>{memo.clear();years();restore()});
    addEventListener('hashchange',restore);
    restore();
  } catch {
    note.className='';
    note.textContent='Season results are unavailable. Reload the page to try again.';
    byId('hallData').hidden=true;
  }
})();
