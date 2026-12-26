// Loaded by the early menu script and the profile fallback. Install once.
;(() => {
  const page = document.querySelector('#profile .eaCrumbs');
  if (!page || page.hasAttribute('data-routed')) return;
  const byId = id => document.getElementById(id);
  const back = byId('back');
  // Carry only validated directory filters. Never treat a fragment as a destination.
  function restoreFilters() {
    back.hash = byId('earlier').hash = byId('later').hash = '';
    const from = new URLSearchParams(location.hash.slice(1)).get('from');
    if (!from || from.length > 2000) return;
    const accepted = {
      q: /^[^\u0000-\u001f\u007f]{1,120}$/,
      platform: /^MT[45]$/,
      kind: /^(Code|CodeBase|Free|Paid|Publisher)$/,
      evidence: /^(Pinned source|Card only|Demo listed|Attachment listed|Product page|rated|report|active|empty)$/,
      favorites: /^1$/,
      page: /^[1-9]\d{0,2}$/
    };
    const filters = new URLSearchParams();
    for (const [k, v] of new URLSearchParams(from)) {
      if (Object.hasOwn(accepted, k) && accepted[k].test(v)) filters.set(k, v);
    }
    const query = filters.toString();
    if (!query) return;
    back.hash = query;
    const fragment = 'from=' + encodeURIComponent(query);
    byId('earlier').hash = fragment;
    byId('later').hash = fragment;
  }
  restoreFilters();

  addEventListener('hashchange',restoreFilters);
  addEventListener('pageshow',restoreFilters);
  page.setAttribute('data-routed','');
})();
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const image = document.querySelector('.profileArt img');
  if (image) {
    const showArt = () => {
      image.closest('figure').querySelector('figcaption').textContent = 'Store logo';
      image.classList.add('loaded');
    };
    image.addEventListener('load', showArt, {once: true});
    if (image.complete && image.naturalWidth) showArt();
  }

  const yearLink = document.createElement('a');
  yearLink.id='yearLink';
  const tested = byId('eaStarter').hasAttribute('data-tested');
  yearLink.href = tested ? '/seasons/#ea=' + byId('detailFavorite').dataset.favorite : '/seasons/';
  yearLink.textContent = tested ? 'Monthly results →' : 'Monthly leaders →';
  document.querySelector('#eaStarter .eaPrompt').append(yearLink);
  const copy = byId('copy');
  const manual = byId('manualCopy');
  const link = manual.querySelector('input');
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    byId('copyStatus').textContent = '';
    try {
      await navigator.clipboard.writeText(link.value);
      manual.hidden = true;
      byId('copyStatus').textContent = 'Listing link copied.';
    } catch {
      manual.hidden = false;
      link.focus();
      link.select();
    }
  });

  // Keep the numeric IDs and storage key in sync with directory/directory.js.
  const key = 'goldbots.directory.favorites.v1';
  const favorite = byId('detailFavorite');
  const id = Number(favorite.dataset.favorite);
  const status = byId('favoriteStatus');
  function sync(toggle = false) {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(stored)) throw Error('Invalid favorites');
      const ids = new Set(stored.filter(n => Number.isInteger(n) && n > 0));
      if (toggle) {
        if (ids.has(id)) ids.delete(id);
        else ids.add(id);
        localStorage.setItem(key, JSON.stringify([...ids]));
      }
      const saved = ids.has(id);
      favorite.hidden = false;
      favorite.setAttribute('aria-pressed', String(saved));
      favorite.title = saved ? 'Remove from favorites' : 'Save to favorites in this browser';
      status.textContent = toggle ? (saved ? 'Saved in this browser.' : 'Removed from favorites.') : '';
    } catch {
      if (!toggle) favorite.hidden = true;
      status.textContent = 'Favorites are unavailable in this browser. Copy the link to keep this listing.';
    }
  }
  favorite.addEventListener('click', () => sync(true));
  window.addEventListener('pageshow', () => sync());
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  sync();
})();

// Called synchronously after the two monthly tiles have been matched to this listing.
// The public summary already contains the named universe. Personal files never enter it.
window.GoldProfilePair = (profile, id, rows) => {
  const {revision, labels} = window.GoldMonths;
  for (const [k, month] of Object.keys(labels).entries()) {
    const tile = profile.querySelector('.lateTile[data-month="' + month + '"]');
    if (!tile || !rows[id][k+1][0]) continue;
    const active = Object.keys(rows).filter(key => rows[key][k+1][0] > 0);
    const net = key => rows[key][k+1][1];
    const peer = active.filter(key => key !== id)
      .sort((a,b) => net(b) - net(a) || a.localeCompare(b))[0];
    if (!peer) continue;
    const rank = 1 + active.filter(key => net(key) > net(peer)).length;
    const link = document.createElement('a');
    link.href = '/compare/#pair=' + revision + '&kind=' + month + '&ids=' + id + ',' + peer;
    link.textContent = 'Compare with #' + rank + ' ↗';
    link.setAttribute('aria-label', link.textContent + ' among named EAs · ' + labels[month] + ' · ' + id + ' and ' + peer);
    link.className = 'comparePeer';
    tile.append(link);
  }
};

;(() => {
  'use strict';
  const selector = document.getElementById('layer');
  const output = document.getElementById('lots');
  if (!selector || !output) return;

  function render() {
    if (!['0','115','150','200','300','400'].includes(selector.value)) selector.value = '0';
    const multiplier = Number(selector.value) || 100;
    // Work in hundredths of a lot. Each order starts from the previous rounded size.
    let size = 1, total = 0;
    const steps = [];
    for (let i=0; i<5; i++) {
      if (i) size = Math.min(10, Math.floor(size*multiplier/100));
      if (size+total>25) {
        steps.push('Cap reached');
        break;
      }
      total += size;
      steps.push((size/100).toFixed(2));
    }
    const text = steps.join(' → ')+' · '+(total/100).toFixed(2)+' lots in this basket';
    if (output.textContent!==text) output.textContent = text;
  }

  // A restored control may already be available or change silently after
  // pageshow or popstate. Check again before paint without capturing a value.
  function restore() {
    render();
    requestAnimationFrame(render);
  }
  selector.addEventListener('input',render);
  selector.addEventListener('change',render);
  window.addEventListener('pageshow',restore);
  window.addEventListener('popstate',restore);
  render();
})();
;
// Extra round-trip costs on a fixed sequence of closed positions.
;(function () {
  'use strict';
  const scale = 100000000n, half = scale/2n;
  const installed = new WeakMap();
  const digits = new Intl.NumberFormat('en-US').format;
  const usd = cents => {
    const n = cents<0n ? -cents : cents;
    return (cents<0n?'−$':'$')+digits(n/100n)+'.'+String(n%100n).padStart(2,'0');
  };
  const charge = (units,rate)=>(units*rate+half)/scale;

  function prepare(rows) {
    let previous = -1, total = 0n, net = 0n;
    const sizes = new Map(), trades = [];
    for (const {closed,side,lots,netCents} of rows) {
      if (!Number.isSafeInteger(closed) || closed<0 || closed<previous || closed>=253402300800000 ||
          typeof side!=='string' || !/^(buy|sell)$/i.test(side) || !Number.isSafeInteger(netCents) ||
          !Number.isFinite(lots) || lots<=0 || lots>=10000000) {
        throw new RangeError('Invalid close.');
      }
      const fixed = lots.toFixed(8);
      if (Number(fixed)!==lots) throw new RangeError('Invalid lots.');
      const units = BigInt(fixed.replace('.',''));
      previous = closed;
      total += units;
      net += BigInt(netCents);
      sizes.set(units,(sizes.get(units) || 0n)+1n);
      // The readers encode the file's own calendar fields as epoch ms.
      trades.push({day:Math.floor(closed/86400000),units,cents:BigInt(netCents)});
    }
    return {trades,sizes,total,net};
  }

  function replay(trades,start,rate) {
    let balance = start, low = start, paid = 0n, hit = 0;
    let day, daily = 0n, bestDay = null, best = null, days = 0;
    for (let i=0;i<trades.length;i++) {
      const row = trades[i], cost = charge(row.units,rate), amount = row.cents-cost;
      paid += cost;
      balance += amount;
      if (balance<low) low = balance;
      if (!hit && balance<=0n) hit = i+1;
      if (day!==row.day) {
        if (days && (bestDay===null || daily>bestDay)) bestDay = daily;
        day = row.day;
        days++;
        daily = 0n;
      }
      daily += amount;
      if (best===null || amount>best) best = amount;
    }
    if (bestDay===null || daily>bestDay) bestDay = daily;
    const net = balance-start;
    return {rate,net,paid,low,balance,hit,days,
      withoutClose:trades.length>1 ? net-best : null,
      withoutDay:days>1 ? net-bestDay : null};
  }

  // The per-close cent steps can skip zero or leave many fees exactly flat.
  function breakEven({trades,sizes,total,net}) {
    if (net<0n) return 'File net is already below zero. No added fee can bring it to zero.';
    function paid(rate) {
      let sum = 0n;
      for (const [units,count] of sizes) sum += charge(units,rate)*count;
      return sum;
    }
    function firstAtLeast(target) {
      // The rounded total differs from the unrounded total by at most
      // half a cent per close. Search whole cents per lot inside this bound.
      const error = BigInt(trades.length)*half, value = target*scale;
      let lo = value>error ? (value-error)/total : 0n;
      let hi = (value+error+total-1n)/total;
      while (lo<hi) {
        const mid = (lo+hi)/2n;
        if (paid(mid)>=target) hi = mid;
        else lo = mid+1n;
      }
      return lo;
    }
    const first = firstAtLeast(net);
    if (paid(first)>net) {
      const prev = first-1n;
      return 'No exact cent rate. '+usd(prev)+' per lot leaves '+usd(net-paid(prev))+
        '. At '+usd(first)+' per lot, net falls to '+usd(net-paid(first))+'.';
    }
    const loss = firstAtLeast(net+1n), last = loss-1n;
    const flat = first===last ? 'at '+usd(first) : 'from '+usd(first)+' through '+usd(last);
    return 'Net is zero '+flat+' per lot. At '+usd(loss)+' per lot, net falls to '+usd(net-paid(loss))+'.';
  }

  function add(parent,tag,text,cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!=null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function table(parent,cls,name,labels) {
    const el = add(parent,'table',null,cls);
    el.setAttribute('aria-label',name);
    const headings = add(add(el,'thead'),'tr');
    for (const label of labels) add(headings,'th',label).scope='col';
    return add(el,'tbody');
  }
  function money(cell,cents) {
    const value = add(cell,'span',cents===null?'No closes left':usd(cents),'ecValue');
    if (cents!==null && cents<0n) value.classList.add('ecLoss');
  }

  function render(box,data,start,fee) {
    const rates = [...new Set([0n,100n,500n,1000n,fee,fee*2n])].sort((a,b)=>a<b?-1:a>b?1:0);
    const runs = rates.map(rate=>replay(data.trades,start,rate));
    const columns = runs.filter(r=>!r.rate || r.rate===fee);
    const head = add(box,'div',null,'ecHead');
    add(head,'h2','Extra cost check');
    const count = data.trades.length, days = runs[0].days;
    add(head,'span',digits(count)+(count===1?' close':' closes')+' · '+digits(days)+
      (days===1?' closing day':' closing days'));
    if (fee) {
      const pair = add(box,'div',null,'ecPair');
      for (const run of columns) {
        const side = add(pair,'div');
        add(side,'span',run.rate?'Net at '+usd(run.rate)+' / lot':'File net');
        money(side,run.net);
      }
    }
    add(box,'p','We subtract an extra round-trip fee from each close using the original lots. Each USD charge rounds to cents.');
    const point = add(box,'div',null,'ecBreak');
    add(point,'strong','Break-even extra fee');
    add(point,'span',breakEven(data));
    const labels = ['Extra / lot','Extra paid','Net','Low balance','End balance'];
    const body = table(box,'ecLevels','Extra fees on the same recorded lots',labels);
    for (const run of runs) {
      const tr = add(body,'tr',null,run.rate===fee?'ecCurrent':'');
      const th = add(tr,'th');
      th.scope = 'row';
      money(th,run.rate);
      add(th,'span',' / lot','ecMobile').setAttribute('aria-hidden','true');
      if (run.rate===fee || !run.rate) {
        add(th,'span',!fee?'File · applied':!run.rate?'File':'Applied','ecFlag');
      }
      for (const [i,key] of ['paid','net','low','balance'].entries()) {
        const td = add(tr,'td');
        add(td,'span',labels[i+1],'ecMobile').setAttribute('aria-hidden','true');
        money(td,run[key]);
        if (key==='low' && run.hit) add(td,'span','First ≤ $0 at close #'+run.hit,'ecHit');
      }
    }
    add(box,'p','Low balance includes the start and every close. The calculation keeps all later trades even if cash reaches zero or below.');
    add(box,'h3','How much depends on one result?');
    const removal = table(box,'ecRemove','Net after separate omissions',
      ['Net remaining',...columns.map(r=>r.rate?usd(r.rate)+' / lot':'File')]);
    for (const [key,label] of [['withoutClose','Without best trade'],['withoutDay','Without best day']]) {
      const tr = add(removal,'tr');
      add(tr,'th',label).scope = 'row';
      for (const run of columns) money(add(tr,'td'),run[key]);
    }
    add(box,'p','Each column drops its highest-net close or closing day separately. The best can change with fees and can be a loss. Days follow the file’s clock.');
    add(box,'p','Illustrative costs only. Fixed lots and recorded closes cannot show changes in execution, margin calls or future returns.','ecLimit');
    const more = add(box,'details');
    add(more,'summary','How the calculation works');
    add(more,'p','The file row adds nothing. Examples use $1, $5 and $10 per lot, plus the applied fee and twice that amount. Each distinct rate appears once.');
    add(more,'p','Every fee is extra to costs already recorded. We use up to eight decimal places for lots and round a half-cent up.');
    add(more,'p','Break-even uses the full file and whole cents per lot. Rounding can leave a range of flat rates or move net straight from positive to negative. Only closed results count. Open losses are unknown.');
  }

  function mount(root,rows,start,fee) {
    installed.get(root)?.();
    const box = document.createElement('section');
    box.className = 'eaCostStudy';
    box.setAttribute('aria-label','Extra cost comparison');
    const status = text=>add(box,'p',text).setAttribute('role','status');
    if (!Array.isArray(rows) || !Number.isSafeInteger(start) || start<=0 ||
        !Number.isSafeInteger(fee) || fee<0) {
      status('Cost check unavailable. Use closed positions, a positive start and a nonnegative extra fee.');
    } else if (!rows.length) {
      status('No closed positions to compare.');
    } else {
      let data;
      try { data = prepare(rows); }
      catch { status('Cost check unavailable. Check close order, lot sizes and net amounts.'); }
      if (data) render(box,data,BigInt(start),BigInt(fee));
    }
    return install(root,box);
  }

  // Keep the cleanup handle independent of the file and computed rows.
  function install(root,box) {
    function cleanup() {
      if (installed.get(root)!==cleanup) return;
      installed.delete(root);
      box.replaceChildren();
      box.remove();
    }
    root.replaceChildren(box);
    installed.set(root,cleanup);
    return cleanup;
  }
  window.EACosts = Object.freeze({mount});
})();
;
// The importer supplies close-ordered rows with the selected costs already applied.
;(() => {
  'use strict';
  const active = new WeakMap();
  const names = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const number = n => n.toLocaleString('en-US');
  const pad = n => String(n).padStart(2,'0');
  const count = n => number(n)+(n===1?' close':' closes');
  const tone = n => n>0?'emUp':n<0?'emDown':'emFlat';
  function cash(cents,signed=true) {
    const n = Math.abs(cents);
    return (cents<0?'−':signed && cents?'+':'')+'$'+number(Math.floor(n/100))+'.'+pad(n%100);
  }
  function add(parent,tag,cls,text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!=null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function checked(n) {
    if (!Number.isSafeInteger(n)) throw new RangeError();
    return n;
  }
  function bucket() {
    return {net:0,n:0,worst:Infinity};
  }
  function include(group,value,index) {
    group.n++;
    group.net = checked(group.net+value);
    if (value<group.worst) {
      group.worst = value;
      group.index = index;
    }
  }
  function summarize(rows,start) {
    if (!Array.isArray(rows) || checked(start)<=0) throw new RangeError();
    const years = new Map(), clock = new Date(0);
    let year, month, day, last = -Infinity, balance = start, scale = 0;
    for (let i=0;i<rows.length;i++) {
      const {closed,netCents} = rows[i];
      if (checked(closed)<last || !Number.isFinite(clock.setTime(closed))) throw new RangeError();
      last = closed;
      balance = checked(balance+checked(netCents));
      // UTC fields encode the source clock. Never convert to the visitor's time zone.
      const y = clock.getUTCFullYear(), m = clock.getUTCMonth(), d = clock.getUTCDate();
      if (year?.y!==y) {
        year = {...bucket(),y,months:[]};
        years.set(y,year);
        month = null;
      }
      if (month?.m!==m) {
        month = {...bucket(),m,days:[]};
        year.months[m] = month;
        day = null;
      }
      if (day?.d!==d) {
        day = {...bucket(),d};
        month.days.push(day);
      }
      include(year,netCents,i+1);
      include(month,netCents,i+1);
      include(day,netCents,i+1);
      year.balance = balance;
    }
    for (const y of years.values()) {
      for (const m of y.months) if (m) scale = Math.max(scale,Math.abs(m.net));
    }
    return {years,scale};
  }

  // Both signs start at the midpoint. Figures remain readable without color.
  function bar(parent,value,limit) {
    const track = add(parent,'span','emTrack');
    track.setAttribute('aria-hidden','true');
    if (!value) return;
    const fill = add(track,'span',tone(value));
    fill.style.width = Math.abs(value)/limit*50+'%';
  }

  function display(root,{years,scale},pick,signal) {
    const header = add(root,'div','emHead');
    const select = add(add(header,'label','', 'Year '),'select');
    for (const y of Array.from(years.keys()).reverse()) select.add(new Option(String(y),String(y)));
    const total = add(header,'div','emTotal');
    total.setAttribute('aria-live','polite');
    add(root,'p','emNote','Net after selected costs by close date on the report clock. Balance carries across years. A dash means no recorded closes. All months share one bar scale.');
    const grid = add(root,'div','emGrid');
    const drill = add(root,'div','emDrill');
    const listen = (element,fn) => element.addEventListener('click',fn,{signal});
    function worst(parent,group,period) {
      const label = 'Worst close #'+group.index+' · '+cash(group.worst);
      const node = add(parent,pick?'button':'span','emWorst',label);
      if (pick) {
        node.type = 'button';
        node.setAttribute('aria-label',label+' for '+period);
        listen(node,()=>pick(group.index));
      }
    }
    function choose(year,month,button,move) {
      for (const b of grid.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===button));
      drill.replaceChildren();
      const period = names[month.m]+' '+year.y;
      const title = add(drill,'div','emHead');
      const heading = add(title,'h3','',period+' · '+cash(month.net));
      heading.tabIndex = -1;
      worst(title,month,period);
      add(drill,'p','emNote',count(month.n)+' across '+month.days.length+
        (month.days.length===1?' day':' days')+' with closes. Ties use the first close. Day bars compare days within this month.');
      const days = add(drill,'ul','emDays');
      const limit = Math.max(...month.days.map(day=>Math.abs(day.net)));
      for (const day of month.days) {
        const row = add(days,'li','');
        const date = pad(day.d)+' '+names[month.m];
        const info = add(row,'div','emDay');
        add(info,'b','',date);
        add(info,'span','',count(day.n));
        add(info,'b',tone(day.net),cash(day.net));
        bar(info,day.net,limit);
        worst(row,day,date+' '+year.y);
      }
      const back = add(drill,'button','emBack','Back to months');
      back.type = 'button';
      listen(back,()=>button.focus());
      if (move) heading.focus();
    }
    function render() {
      const year = years.get(Number(select.value));
      total.replaceChildren();
      add(total,'strong',tone(year.net),year.y+' net '+cash(year.net));
      add(total,'span','',count(year.n)+' · Balance after last close '+cash(year.balance,false));
      grid.replaceChildren();
      names.forEach((name,m)=>{
        const month = year.months[m];
        if (!month) {
          const gap = add(grid,'div','emGap',name+' —');
          gap.title = 'No recorded closes';
          return;
        }
        const button = add(grid,'button','emMonth');
        button.type = 'button';
        add(button,'span','',name);
        add(button,'b',tone(month.net),cash(month.net));
        bar(button,month.net,scale);
        add(button,'small','',count(month.n));
        button.setAttribute('aria-label',name+' '+year.y+', net '+cash(month.net)+', '+count(month.n)+'. Show days');
        listen(button,()=>choose(year,month,button,true));
        if (m===year.months.length-1) choose(year,month,button,false);
      });
    }
    select.addEventListener('change',render,{signal});
    render();
  }

  function mount(root,rows,start,onPick) {
    active.get(root)?.();
    const controller = new AbortController();
    const box = document.createElement('details');
    box.className = 'eaMonthly';
    add(box,'summary','','Monthly results');
    root.replaceChildren(box);
    function open() {
      if (!box.open) return;
      box.removeEventListener('toggle',open);
      let data;
      try {
        data = summarize(rows,start);
      } catch {
        add(box,'p','emNote','Monthly results unavailable. Check close order, dates and amounts.');
        return;
      } finally {
        rows = null;
      }
      if (!data.years.size) add(box,'p','emNote','No closed trades in this report.');
      else display(box,data,typeof onPick==='function'?onPick:null,controller.signal);
    }
    box.addEventListener('toggle',open,{signal:controller.signal});
    function cleanup() {
      if (controller.signal.aborted) return;
      controller.abort();
      rows = null;
      box.remove();
      active.delete(root);
    }
    active.set(root,cleanup);
    return cleanup;
  }
  window.EAMonthly = {mount};
})();
;

(() => {
const marks=[[1735849800,265983],[1735936200,263929],[1736195400,263416],[1736368200,265976],[1736454600,267032],[1736541000,268973],[1736800200,265964],[1736886600,267449],[1736973000,269546],[1737059400,271565],[1737145800,270256],[1737491400,274125],[1737577800,275579],[1737664200,275373],[1737750600,277339],[1738009800,273937],[1738096200,276291],[1738182600,275710],[1738269000,279482],[1738355400,279694],[1738614600,281646],[1738701000,284136],[1738787400,286493],[1738873800,285443],[1738960200,286005],[1739219400,290325],[1739305800,289541],[1739392200,289983],[1739478600,292592],[1739565000,288223],[1739910600,293479],[1739997000,293449],[1740083400,293627],[1740169800,293420],[1740429000,294771],[1740515400,291291],[1740601800,291583],[1740688200,287387],[1740774600,285050],[1741033800,288324],[1741120200,291862],[1741206600,292209],[1741293000,291463],[1741379400,290740],[1741635000,288818],[1741721400,292018],[1741807800,293446],[1741894200,298317],[1741980600,298446],[1742239800,299926],[1742326200,303712],[1742412600,304220],[1742499000,304512],[1742585400,302063],[1742844600,300536],[1742931000,301883],[1743017400,301729],[1743103800,305699],[1743190200,308079],[1743449400,312200],[1743535800,311720],[1743622200,312584],[1743708600,310702],[1743795000,302823],[1744054200,297422],[1744140600,298114],[1744227000,309121],[1744313400,317159],[1744399800,323139],[1744659000,321125],[1744745400,322683],[1744831800,333955],[1744918200,331275],[1745263800,342217],[1745350200,337529],[1745436600,329575],[1745523000,333693],[1745609400,329471],[1745868600,334975],[1745955000,332220],[1746041400,329923],[1746127800,322582],[1746214200,322840],[1746473400,333637],[1746559800,341563],[1746646200,337355],[1746732600,329196],[1746819000,332993],[1747078200,323795],[1747164600,324931],[1747251000,317394],[1747337400,323000],[1747423800,319352],[1747683000,323425],[1747769400,328976],[1747855800,332462],[1747942200,329002],[1748028600,336429],[1748374200,330481],[1748460600,329410],[1748547000,331917],[1748633400,329326],[1748892600,337892],[1748979000,335313],[1749065400,337320],[1749151800,335782],[1749238200,331509],[1749497400,333136],[1749583800,333126],[1749670200,334497],[1749756600,338685],[1749843000,343524],[1750102200,338463],[1750188600,338449],[1750275000,336543],[1750447800,336936],[1750707000,338064],[1750793400,331867],[1750879800,333402],[1750966200,333100],[1751052600,327147],[1751311800,330614],[1751398200,333839],[1751484600,335609],[1751916600,333853],[1752003000,330339],[1752089400,331445],[1752175800,332436],[1752262200,335834],[1752521400,334824],[1752607800,332702],[1752694200,334739],[1752780600,333975],[1752867000,335072],[1753126200,339826],[1753212600,343160],[1753299000,339120],[1753385400,337233],[1753471800,333963],[1753731000,331411],[1753817400,332710],[1753903800,327318],[1753990200,329110],[1754076600,335100],[1754335800,337652],[1754422200,337962],[1754508600,337169],[1754595000,338987],[1754681400,339433],[1754940600,335289],[1755027000,334817],[1755113400,335555],[1755199800,334050],[1755286200,333727],[1755545400,333181],[1755631800,331708],[1755718200,334857],[1755804600,334154],[1755891000,337000],[1756150200,336835],[1756236600,338847],[1756323000,339547],[1756409400,341949],[1756495800,344425],[1756841400,353651],[1756927800,356385],[1757014200,354926],[1757100600,359366],[1757359800,363342],[1757446200,363559],[1757532600,363954],[1757619000,363473],[1757705400,364611],[1757964600,367941],[1758051000,368876],[1758137400,366300],[1758223800,364255],[1758310200,368369],[1758655800,375870],[1758742200,371849],[1758828600,375166],[1758915000,377283],[1759174200,382586],[1759260600,385323],[1759347000,386472],[1759433400,385710],[1759519800,388676],[1759779000,396405],[1759865400,398006],[1759951800,404451],[1760038200,397807],[1760383800,410473],[1760470200,414961],[1760556600,421081],[1760643000,429502],[1760729400,421644],[1760988600,436705],[1761075000,410402],[1761161400,410550],[1761334200,411305],[1761593400,398936],[1761679800,395555],[1761766200,395348],[1761852600,402008],[1761939000,400168],[1762201800,401141],[1762288200,393757],[1762374600,398566],[1762461000,398267],[1762547400,399838],[1762806600,411106],[1762893000,412569],[1762979400,419549],[1763065800,416951],[1763152200,408360],[1763411400,402752],[1763497800,407227],[1763584200,407930],[1763670600,407733],[1763757000,406867],[1764016200,412487],[1764102600,413233],[1764189000,416514],[1764275400,415626],[1764621000,423762],[1764707400,419862],[1764793800,421016],[1764880200,420750],[1764966600,420284],[1765225800,418930],[1765312200,421067],[1765398600,423275],[1765485000,426866],[1765571400,429349],[1765830600,430508],[1765917000,431087],[1766003400,434142],[1766089800,433239],[1766176200,434532],[1766435400,443240],[1766521800,449205],[1766597400,447783],[1766781000,452354],[1767040200,434071],[1767126600,435046],[1767213000,431493],[1767385800,432852],[1767645000,444553],[1767731400,448552],[1767817800,445809],[1767904200,446997],[1767990600,450536],[1768249800,460255],[1768336200,458885],[1768422600,463420],[1768595400,458825],[1768941000,475040],[1769027400,479726],[1769113800,492571],[1769200200,498091],[1769459400,505636],[1769545800,514159],[1769632200,535462],[1769718600,531829],[1769805000,489057],[1770064200,467050],[1770150600,493920],[1770237000,492262],[1770323400,482563],[1770409800,495496],[1770669000,508038],[1770755400,502829],[1770841800,508497],[1770928200,492268],[1771014600,502883],[1771360200,487782],[1771446600,497756],[1771533000,499567],[1771619400,508491],[1771878600,522520],[1771965000,516839],[1772051400,518643],[1772224200,525696],[1772483400,533358],[1772569800,512270],[1772656200,513729],[1772742600,508068],[1772829000,515378],[1773084600,513989],[1773171000,520092],[1773257400,517714],[1773343800,509358],[1773430200,503506],[1773689400,501044],[1773775800,499980],[1773862200,484890],[1773948600,464437],[1774035000,449853],[1774294200,441066],[1774380600,440744],[1774467000,451297],[1774553400,438088],[1774639800,452310],[1774899000,450173],[1774985400,467276],[1775071800,476565],[1775158200,466522],[1775503800,465015],[1775590200,468761],[1775676600,470864],[1775763000,477368],[1775849400,476358],[1776108600,474322],[1776195000,484074],[1776281400,480298],[1776367800,479083],[1776454200,485686],[1776713400,481726],[1776799800,471390],[1776886200,474439],[1776972600,470023],[1777059000,471896],[1777318200,468225],[1777404600,459626],[1777491000,454289],[1777577400,461775],[1777663800,462434],[1777923000,452240],[1778009400,455621],[1778095800,469842],[1778182200,470519],[1778268600,472382],[1778527800,472428],[1778614200,470360],[1778700600,468716],[1778787000,466330],[1778873400,455024],[1779132600,455160],[1779219000,448697],[1779305400,454504],[1779391800,453890],[1779478200,450711],[1779823800,450212],[1779910200,445106],[1779996600,449979],[1780083000,455532],[1780342200,448473],[1780428600,448959],[1780515000,444802],[1780601400,448015],[1780687800,432388],[1780947000,432775],[1781033400,425737],[1781119800,408496],[1781206200,419565],[1781292600,420856],[1781551800,432145],[1781638200,433957],[1781724600,422711],[1781811000,420509],[1782156600,418742],[1782243000,412180],[1782329400,398404],[1782415800,403605],[1782502200,406643],[1782761400,401721],[1782847800,402123],[1782934200,405891],[1783020600,411267],[1783366200,416290],[1783452600,410352],[1783539000,408829],[1783625400,412097],[1783711800,410181],[1783971000,399822],[1784057400,405160],[1784143800,405603],[1784230200,397874],[1784316600,400532],[1784575800,401297],[1784662200,408411],[1784748600,413436],[1784835000,404824],[1784921400,405146],[1785180600,408576],[1785267000,402337],[1785353400,408404],[1785439800,411288],[1785526200,405051],[1785785400,405296],[1785871800,408012],[1785958200,425287],[1786044600,423727],[1786131000,434841],[1786390200,439059],[1786476600,437034],[1786563000,441668],[1786649400,435151],[1786735800,437718],[1786995000,441447],[1787081400,435485],[1787167800,450701],[1787254200,452278],[1787340600,461812],[1787599800,464145],[1787686200,466092],[1787772600,459846],[1787859000,460571],[1787945400,446206],[1788204600,444047],[1788291000,433430],[1788377400,438136],[1788463800,447574],[1788550200,443557],[1788895800,436863],[1788982200,439959],[1789068600,432727],[1789155000,434746],[1789414200,429630],[1789500600,430113],[1789587000,425353],[1789673400,434324],[1789759800,438050],[1790019000,434875],[1790105400,435990],[1790191800,428658],[1790278200,427214],[1790364600,428872],[1790623800,413349],[1790710200,417127],[1790796600,415411],[1790883000,417666],[1790969400,414833],[1791228600,414210],[1791315000,417182],[1791401400,410661],[1791487800,413012],[1791574200,419455],[1791833400,416663],[1791919800,416504],[1792006200,410194],[1792092600,415915],[1792179000,416848],[1792438200,414314],[1792524600,412240],[1792611000,412646],[1792697400,403092],[1792783800,399836],[1793043000,401176],[1793129400,406090],[1793215800,405480],[1793302200,401663],[1793388600,387568],[1793651400,394181],[1793737800,392250],[1793824200,406259],[1793910600,410428],[1793997000,406380],[1794256200,414478],[1794342600,403528],[1794429000,398600],[1794515400,388421],[1794601800,387817],[1794861000,385841],[1794947400,384900],[1795033800,372518],[1795120200,366831],[1795206600,351505],[1795465800,364499],[1795552200,355136],[1795638600,358449],[1796070600,362648],[1796157000,364160],[1796243400,369150],[1796329800,377330],[1796416200,380590],[1796675400,380030],[1796761800,379040],[1796848200,379390],[1796934600,371890],[1797021000,374250],[1797280200,368830],[1797366600,373240],[1797453000,367050],[1797539400,372830],[1797625800,367240],[1797885000,363190],[1797971400,360940],[1798057800,363120]];
const parsePositions=(()=>{
// One closed XAUUSD position per record. The caller must confirm a USD account.
const errors = {
  input: 'Choose a UTF-8 or BOM-marked UTF-16 CSV file up to 16 MiB.',
  limit: 'Use at most 100,000 positions and 4,096 characters per record.',
  csv: 'Check the delimiter, quotes and number of fields on each line.',
  header: 'Use the closed positions template or a supported English MT5 Positions header.',
  costs: 'Include profit, commission, swap and fee in signed USD. Enter 0 only for known zero amounts.',
  empty: 'Include at least one fully closed position.',
  time: 'Check opening and closing times. Use complete dates and times in one clock.',
  position: 'Use only closed XAUUSD buys or sells in USD with positive lot sizes.',
  native: 'Check the MT5 position number, opening price, closing price and protective levels.',
  stop: 'Use true, false, 1, 0, yes, no or an empty field for stop_out.',
  duplicate: 'Duplicate positions found. Supply one row per fully closed position.'
};

function check(test, code) {
  if (test) return;
  const error = new Error(errors[code]);
  error.name = 'PositionCSVError';
  error.code = code;
  throw error;
}

function decode(bytes) {
  check((bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) &&
    bytes.byteLength > 0 && bytes.byteLength <= 16 * 1024 * 1024, 'input');
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const encoding = view[0] === 255 && view[1] === 254 ? 'utf-16le'
    : view[0] === 254 && view[1] === 255 ? 'utf-16be' : 'utf-8';
  let text;
  try {
    text = new TextDecoder(encoding, {fatal: true}).decode(view);
  } catch {
    check(false, 'input');
  }
  check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029\ufeff]/.test(text), 'input');
  return text;
}

// Bound work before tokenizing. Positions tables do not need multiline cells.
function* lines(text) {
  const newline = /\r\n?|\n/g;
  let at = 0;
  while (at < text.length) {
    const end = newline.exec(text);
    const length = (end ? end.index : text.length) - at;
    check(length <= 4096, 'limit');
    yield text.slice(at, at + length);
    at = end ? newline.lastIndex : text.length;
  }
}

function fields(line, delimiter) {
  const row = [];
  let start = 0, quoted = false;
  for (let i = 0; i <= line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (i < line.length && (quoted || line[i] !== delimiter)) continue;
    let field = line.slice(start, i).trim();
    check(!quoted && row.length < 20, 'csv');
    if (field.includes('"')) {
      check(/^"(?:[^"]|"")*"$/.test(field), 'csv');
      field = field.slice(1, -1).replaceAll('""', '"').trim();
    }
    row.push(field);
    start = i + 1;
  }
  return row;
}

const money = ['profit', 'commission', 'swap', 'fee'];
const portable = ['opened', 'closed', 'symbol', 'side', 'lots', ...money];

function header(line) {
  const separators = [',', ';', '\t'].filter(s => line.includes(s));
  check(separators.length === 1, 'header');
  const delimiter = separators[0];
  const keys = fields(line, delimiter).map(v => v.toLowerCase().replace(/ +/g, ' '));
  check(money.every(k => keys.includes(k)), 'costs');
  const native = keys.includes('time');
  if (native) {
    // Infer which Time and Price belong to the exit only for this known layout.
    const prefix = ['time', 'position', 'symbol', 'type', 'volume', 'price',
      's / l', 't / p', 'time', 'price'];
    if (keys[1] === 'ticket') keys[1] = 'position';
    if (keys[6] === 's/l') keys[6] = 's / l';
    if (keys[7] === 't/p') keys[7] = 't / p';
    check(prefix.every((key, i) => keys[i] === key), 'header');
    keys.splice(0, prefix.length, 'opened', 'position', 'symbol', 'side', 'lots',
      'entry', 'sl', 'tp', 'closed', 'exit');
  }
  const allowed = [...portable, 'currency', 'stop_out'];
  if (native) allowed.push('position', 'entry', 'sl', 'tp', 'exit', 'comment');
  check(new Set(keys).size === keys.length && keys.every(k => allowed.includes(k)) &&
    portable.every(k => keys.includes(k)), 'header');
  return {keys, delimiter, native};
}

function time(value) {
  const m = /^(\d{4})([.-])(\d\d)\2(\d\d)[ T](\d\d):(\d\d):(\d\d)(?:\.(\d{1,3}))?$/.exec(value);
  check(m, 'time');
  const [, y, , month, day, h, min, s, fraction = ''] = m;
  check(+y >= 1970 && +h < 24 && +min < 60 && +s < 60, 'time');
  // Calendar arithmetic only. Never apply the host timezone or infer a broker offset.
  const t = Date.UTC(+y, +month - 1, +day, +h, +min, +s, +fraction.padEnd(3, '0'));
  const d = new Date(t);
  check(d.getUTCFullYear() === +y && d.getUTCMonth() === +month - 1 && d.getUTCDate() === +day, 'time');
  return t;
}

function cents(value) {
  const normal = value.replace(/^([+-]?)\./, (_, sign) => sign + '0.');
  const match = /^([+-]?)(\d{1,9}|\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2})(?:\.(\d{1,2}))?$/.exec(normal);
  check(match, 'costs');
  const amount = Number(match[2].replace(/\s/g, '')) * 100 + Number((match[3] || '').padEnd(2, '0'));
  // Even the absolute sum of four components across 100,000 rows stays exact.
  check(amount <= 10_000_000_000, 'costs');
  return match[1] === '-' && amount ? -amount : amount;
}

function validDecimal(value) {
  return /^(?:\d{1,9}(?:\.\d{1,8})?|\.\d{1,8})$/.test(value);
}

function stopFlag(value = '') {
  if (!value) return null;
  if (/^(true|yes|1)$/i.test(value)) return true;
  if (/^(false|no|0)$/i.test(value)) return false;
  check(false, 'stop');
}

function parsePositions(bytes) {
  const records = lines(decode(bytes));
  let first = records.next().value;
  const titled = /^(?:Positions|"Positions")$/i.test(first?.trim());
  if (titled) first = records.next().value;
  check(first, 'header');
  const {keys, delimiter, native} = header(first);
  check(!titled || native, 'header');
  const result = [], seen = new Set();
  for (const line of records) {
    check(result.length < 100_000, 'limit');
    const cells = fields(line, delimiter);
    check(cells.length === keys.length, 'csv');
    const row = {};
    for (let i = 0; i < keys.length; i++) row[keys[i]] = cells[i];
    const opened = time(row.opened), closed = time(row.closed);
    check(closed >= opened, 'time');
    const side = row.side.toLowerCase(), lots = Number(row.lots);
    check(row.symbol.toUpperCase() === 'XAUUSD' && (row.currency ?? 'USD').toUpperCase() === 'USD' &&
      (side === 'buy' || side === 'sell') && validDecimal(row.lots) && lots > 0 && lots <= 1_000_000, 'position');
    if (native) {
      check(/^[1-9]\d{0,19}$/.test(row.position) &&
        [row.entry, row.exit].every(p => validDecimal(p) && Number(p) > 0) &&
        [row.sl, row.tp].every(p => p === '' || validDecimal(p)), 'native');
    }
    const netCents = money.reduce((net, key) => net + cents(row[key]), 0);
    const stopOut = stopFlag(row.stop_out);
    const id = native ? row.position : [opened, closed, side, lots, netCents].join('|');
    check(!seen.has(id), 'duplicate');
    seen.add(id);
    result.push({opened, closed, side, lots, netCents, stopOut});
  }
  check(result.length, 'empty');
  return result.sort((a, b) => a.opened - b.opened || a.closed - b.closed);
}

return parsePositions;
})();
const parseDeals=(()=>{
// A deliberately narrow reader for the 13-column MT5 tester deal ledger.
// Input, including markup and diagnostics, stays outside the returned object.
const LIMIT = 32 * 1024 * 1024;
const MAX_FILLS = 100_000;
const errors = {
  input: 'Choose a UTF-8 or UTF-16LE HTML report of up to 32 MiB.',
  structure: 'Expected one complete supported HTML document.',
  summary: 'Expected one English or Russian XAUUSD Strategy Tester report in USD.',
  schema: 'Expected a 13-column Deals section with an opening deposit.',
  number: 'An amount, price or volume is missing, invalid or out of range.',
  time: 'Check the report period and chronological deal times.',
  fills: 'Expected complete entry and exit fills with matching side and size.',
  complexity: 'Too many overlapping fills to validate safely.',
  reconciliation: 'The reported totals or running balances do not reconcile.'
};

function check(ok, code = 'structure') {
  if (ok) return;
  const error = new Error(errors[code]);
  error.name = 'MT5ReportError';
  error.code = code;
  throw error;
}

function decode(bytes) {
  check((bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) &&
    bytes.byteLength > 0 && bytes.byteLength <= LIMIT, 'input');
  const raw = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const wide = (raw[0] === 255 && raw[1] === 254) || (raw[1] === 0 && raw[3] === 0);
  let html;
  try {
    html = new TextDecoder(wide ? 'utf-16le' : 'utf-8', { fatal: true }).decode(raw);
  } catch {
    check(false, 'input');
  }
  check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufeff]/.test(html), 'input');
  return html;
}

const voidTags = new Set(['meta', 'br', 'img', 'hr', 'col']);
const formatting = new Set(['div', 'center', 'p', 'b', 'strong', 'i', 'u', 'font', 'small', 'span', 'nobr', 'a']);
const groups = new Set(['thead', 'tbody', 'tfoot']);
const space = /&(?:nbsp|#160|#x0*a0);|[\u00a0\u202f]/gi;
const clean = value => value.replace(space, ' ').trim();

// Keep the title, summary labels, section heading and header in one language.
const english = {
  title: 'strategy tester report', heading: 'deals',
  labels: ['expert', 'symbol', 'period', 'currency', 'initial deposit', 'symbols',
    'total trades', 'total deals', 'total net profit', 'final balance', 'ending balance'],
  columns: ['time', 'deal', 'symbol', 'type', 'direction', 'volume', 'price', 'order',
    'commission', 'swap', 'profit', 'balance', 'comment']
};
const russian = {
  title: 'отчет тестера стратегий', heading: 'сделки', requireTotals: true,
  labels: ['советник', 'символ', 'период', 'валюта', 'начальный депозит', 'символы',
    'всего трейдов', 'всего сделок', 'чистая прибыль', 'конечный баланс', 'итоговый баланс'],
  columns: ['время', 'сделка', 'символ', 'тип', 'направление', 'объем', 'цена', 'ордер',
    'комиссия', 'своп', 'прибыль', 'баланс', 'комментарий']
};
const formats = [english, russian];
const labels = new Map(formats.flatMap(format => format.labels.map((label, i) =>
  [label, { format, key: english.labels[i] }])));

// Strict subset, no browser HTML parser. Scan each tag once and skip quoted
// attribute values as data. Never interpret CSS, links, event handlers or images.
function* rows(html) {
  const tag = /<(\/?)([a-z][a-z0-9]*)\b/iy;
  const attribute = /\s+([a-z_:][a-z0-9_:.-]*)(?:\s*=\s*(?:"([^"<]*)"|'([^'<]*)'|([^\s"'=<>`]+)))?/iy;
  const end = /\s*(\/?)>/y;
  const stack = [];
  let pos = 0, doc = false, head = false, body = false, doctype = false;
  let title = null, format, table = 0, inTable = false, cells = null, cell = null, count = 0;
  while (pos < html.length) {
    const parent = stack.at(-1);
    if (html[pos] !== '<') {
      const next = html.indexOf('<', pos);
      const text = html.slice(pos, next < 0 ? html.length : next);
      pos += text.length;
      if (cell) {
        check(cell.text.length + text.length + Number(!!cell.text) <= 8192);
        // Keep separate chunks separate, even when markup sits between two digits.
        cell.text += (cell.text ? '\n' : '') + text;
      } else if (parent === 'title') {
        check(title.length + text.length <= 256);
        title += text;
      } else if (parent !== 'style' && !(stack[1] === 'body' && !inTable)) {
        check(!text.trim());
      }
      continue;
    }
    if (html.startsWith('<!--', pos)) {
      const close = html.indexOf('-->', pos + 4);
      check(close !== -1 && parent !== 'title' && !cell);
      pos = close + 3;
      continue;
    }
    if (!doc && html.startsWith('<!', pos)) {
      const close = html.indexOf('>', pos + 2);
      check(!doctype && close > pos && close - pos <= 512 &&
        /^<!doctype\s+html(?:\s+[^<>]*)?>$/i.test(html.slice(pos, close + 1)));
      doctype = true;
      pos = close + 1;
      continue;
    }
    const start = pos;
    tag.lastIndex = pos;
    const token = tag.exec(html);
    check(token && ++count <= 4_000_000);
    const closing = Boolean(token[1]), name = token[2].toLowerCase();
    pos = tag.lastIndex;
    let span = 1, self = false;
    const seen = new Set();
    while (true) {
      check(pos - start <= 8192);
      end.lastIndex = pos;
      const done = end.exec(html);
      if (done) {
        check(end.lastIndex - start <= 8192);
        self = Boolean(done[1]);
        pos = end.lastIndex;
        break;
      }
      attribute.lastIndex = pos;
      const attr = attribute.exec(html);
      check(attr && !closing && seen.size < 48);
      pos = attribute.lastIndex;
      const key = attr[1].toLowerCase();
      check(!seen.has(key) && key !== 'rowspan');
      seen.add(key);
      if (key === 'colspan') {
        const value = attr[2] ?? attr[3] ?? attr[4];
        check((name === 'td' || name === 'th') && /^[1-9]\d?$/.test(value));
        span = Number(value);
      }
    }
    if (closing) {
      check(!self && parent === name);
      stack.pop();
      if (name === 'td' || name === 'th') {
        cell.text = clean(cell.text);
        cells.push(cell);
        cell = null;
      } else if (name === 'tr') {
        check(cells.length > 0);
        yield { table, cells, format };
        cells = null;
      } else if (name === 'table') inTable = false;
      continue;
    }
    check(!self || voidTags.has(name));
    check(stack.length < 32 && !['title', 'style'].includes(parent));
    if (name === 'html') {
      check(!doc && !parent);
      doc = true;
    } else if (name === 'head') {
      check(parent === 'html' && !head && !body);
      head = true;
    } else if (name === 'title') {
      check(parent === 'head' && title === null);
      title = '';
    } else if (name === 'style' || name === 'meta') {
      check(parent === 'head');
    } else if (name === 'body') {
      check(parent === 'html' && head && !body);
      format = formats.find(f => f.title === title?.trim().toLowerCase());
      check(format, 'summary');
      body = true;
    } else {
      check(body && stack.length >= 2 && stack[1] === 'body');
      if (name === 'table') {
        check(!inTable);
        inTable = true;
        table++;
      } else if (groups.has(name) || name === 'colgroup') {
        check(parent === 'table');
      } else if (name === 'col') {
        check(parent === 'colgroup' || parent === 'table');
      } else if (name === 'tr') {
        check(parent === 'table' || groups.has(parent));
        cells = [];
      } else if (name === 'td' || name === 'th') {
        check(parent === 'tr' && cells.length < 32);
        cell = { text: '', span, formatted: false };
      } else {
        check((formatting.has(name) || voidTags.has(name)) && (!inTable || cell));
        if (cell) cell.formatted = true;
        if (cell && voidTags.has(name)) {
          check(cell.text.length < 8192);
          cell.text += '\n';
        }
      }
    }
    if (!voidTags.has(name)) stack.push(name);
  }
  check(stack.length === 0 && body && table);
}

function safe(n) {
  check(Number.isSafeInteger(n), 'number');
  return n || 0;
}

// Parse fixed-point amounts directly, without multiplying a floating-point USD value.
function cents(value) {
  const m = /^([+−-]?)(\d{1,16}|\d{1,3}(?: \d{3}){1,5})(?:[.,](\d{1,2}))?$/.exec(value);
  check(m, 'number');
  const units = Number(m[2].replaceAll(' ', '') + (m[3] ?? '').padEnd(2, '0'));
  return safe(m[1] === '-' || m[1] === '−' ? -units : units);
}

function count(value) {
  check(/^(?:\d{1,6}|\d{1,3} \d{3})$/.test(value), 'summary');
  return Number(value.replace(' ', ''));
}

function date(value) {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(value);
  check(m && +m[1] >= 1900, 'time');
  const year = +m[1], month = +m[2], day = +m[3];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  check(day > 0 && day <= days[month], 'time');
  return value.replaceAll('.', '-');
}

function time(value, run) {
  const m = /^(\d{4}\.\d\d\.\d\d) ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d)$/.exec(value);
  check(m, 'time');
  const day = date(m[1]);
  const current = day + ' ' + m[2];
  check(day >= run.from && day <= run.to && current >= run.lastTime, 'time');
  run.lastTime = current;
  return current;
}

function summary(fields, values, format) {
  for (let i = 0; i < values.length; i++) {
    if (!values[i].endsWith(':')) continue;
    const label = labels.get(values[i].slice(0, -1).trim().toLowerCase());
    if (!label) continue;
    const { key } = label;
    check(label.format === format, 'summary');
    const value = values[++i];
    check(!fields.has(key) && value && !value.endsWith(':'), 'summary');
    fields.set(key, key === 'expert' ? true : value);
  }
}

function start(fields) {
  const symbol = fields.get('symbol');
  check(fields.has('expert') && /^XAUUSD[A-Z0-9._+#-]{0,25}$/i.test(symbol) &&
    fields.get('currency') === 'USD' && fields.get('symbols') === '1', 'summary');
  const period = /^(?:M(?:[1-6]|10|12|15|20|30)|H(?:[1-4]|6|8|12)|D1|W1|MN1) \((\d{4}\.\d\d\.\d\d) - (\d{4}\.\d\d\.\d\d)\)$/.exec(fields.get('period'));
  check(period, 'summary');
  const from = date(period[1]), to = date(period[2]);
  check(from <= to, 'time');
  const initial = cents(fields.get('initial deposit')), net = cents(fields.get('total net profit'));
  const trades = count(fields.get('total trades')), deals = count(fields.get('total deals'));
  check(initial > 0 && trades > 0 && deals <= MAX_FILLS && deals === trades * 2, 'summary');
  const closing = safe(initial + net);
  for (const key of ['final balance', 'ending balance']) {
    if (fields.has(key)) check(cents(fields.get(key)) === closing, 'reconciliation');
  }
  return { symbol, from, to, lastTime: '', ids: new Set(), orders: new Set(),
    open: new Map(), side: null, comparisons: 0, cash: initial,
    result: { schema: 'mt5-deals-v1', symbol: 'XAUUSD', currency: 'USD', timeZone: 'unknown',
      startTime: null, startingBalanceCents: initial, endingBalanceCents: closing,
      netCents: net, commissionCents: 0, swapCents: 0, profitCents: 0,
      tradeCount: trades, dealCount: deals, fills: [] } };
}

// A deal ticket or order number does not identify a position. Keep all feasible
// remaining entry prices for each exact lot size. Never report an inferred link.
function exposure(run, type, direction, units, price, profit, swap) {
  const states = run.open.get(units);
  if (direction === 'in') {
    check(!profit && !swap && (!run.open.size || run.side === type), 'fills');
    if (run.open.size) {
      run.result.schema = 'mt5-deals-v2';
      run.result.pairing = 'unknown';
    }
    run.side = type;
    if (!states) run.open.set(units, [[price]]);
    else {
      check(states[0].length < 8, 'complexity');
      for (const entries of states) entries.push(price);
    }
    return;
  }
  check(states && run.side !== type, 'fills');
  const remaining = new Map();
  for (const entries of states) {
    for (let i = 0; i < entries.length; i++) {
      check(++run.comparisons <= 1_000_000, 'complexity');
      const move = run.side === 'buy' ? price - entries[i] : entries[i] - price;
      if (profit && Math.sign(move) !== Math.sign(profit)) continue;
      const rest = entries.slice();
      rest.splice(i, 1);
      // Input order is fixed. Equivalent sets of remaining prices only need one path.
      rest.sort((a, b) => a - b);
      remaining.set(rest.join(','), rest);
      check(remaining.size <= 64, 'complexity');
    }
  }
  check(remaining.size > 0, 'reconciliation');
  if (states[0].length === 1) run.open.delete(units);
  else run.open.set(units, [...remaining.values()]);
}

function accept(run, values) {
  const r = run.result;
  const [stamp, ticket, symbol, type, direction, volume, quote, order, cost, carry, pnl, cash] = values;
  const at = time(stamp, run);
  check(/^[1-9]\d{0,19}$/.test(ticket) && !run.ids.has(ticket), 'fills');
  run.ids.add(ticket);
  const commissionCents = cents(cost), swapCents = cents(carry);
  const profitCents = cents(pnl), balanceCents = cents(cash);
  if (!r.startTime) {
    check(type === 'balance' && !symbol && !direction && !volume && !quote && !order, 'schema');
    check(!commissionCents && !swapCents && profitCents === run.cash &&
      balanceCents === run.cash, 'reconciliation');
    r.startTime = at;
    return;
  }

  check(r.fills.length < r.dealCount && symbol === run.symbol && /^[1-9]\d{0,19}$/.test(order) && !run.orders.has(order) &&
    (type === 'buy' || type === 'sell') && (direction === 'in' || direction === 'out'), 'fills');
  run.orders.add(order);
  check(/^\d{1,7}(?:[.,]\d{1,2})?$/.test(volume) && /^\d{1,7}(?:[.,]\d{1,8})?$/.test(quote), 'number');
  const units = cents(volume), price = Number(quote.replace(',', '.'));
  check(units > 0 && price > 0, 'number');
  exposure(run, type, direction, units, price, profitCents, swapCents);

  const netCents = safe(safe(commissionCents + swapCents) + profitCents);
  check(safe(run.cash + netCents) === balanceCents, 'reconciliation');
  run.cash = balanceCents;
  r.commissionCents = safe(r.commissionCents + commissionCents);
  r.swapCents = safe(r.swapCents + swapCents);
  r.profitCents = safe(r.profitCents + profitCents);
  r.fills.push({ time: at, side: type, direction, lots: units / 100, price,
    commissionCents, swapCents, profitCents, netCents, balanceCents });
}

function totals(r, cells) {
  const leading = cells.slice(0, -5), columns = cells.slice(-5);
  const merged = leading.length === 1 && leading[0].span === 8;
  const expanded = leading.length === 8 && leading.every(c => c.span === 1);
  check((merged || expanded) && leading.every(c => !c.text) &&
    columns.every(c => c.span === 1) && !columns[4].text, 'schema');
  const expected = [r.commissionCents, r.swapCents, r.profitCents, r.endingBalanceCents];
  check(expected.every((n, i) => cents(columns[i].text) === n), 'reconciliation');
}

/** Read one complete Strategy Tester report in memory. All returned money is signed USD cents. */
function parseDeals(bytes) {
  const fields = new Map();
  let run, summaryTable, tableId, requireTotals, header = false, footer = false, trailing = false;
  for (const { table, cells, format } of rows(decode(bytes))) {
    const values = cells.map(c => c.text);
    const plain = cells.length === 13 && cells.every(c => c.span === 1);
    const heading = cells.length === 1 && formats.find(f => values[0].toLowerCase() === f.heading);
    if (!run) {
      if (heading) {
        check(heading === format && cells[0].span === 13, 'schema');
        run = start(fields);
        tableId = table;
        requireTotals = format.requireTotals;
      } else {
        // Never skip a misplaced deal, even when its row has an unexpected width.
        check(!formats.some(f => f.columns[1] === values[1]?.toLowerCase()) && !/^(?:balance|credit)$/i.test(values[3]) &&
          !values.some((v, i) => /^(?:in|out|in\/out|out by)$/i.test(v) &&
            /^(?:buy|sell)$/i.test(values[i-1])), 'schema');
        const size = fields.size;
        summary(fields, values, format);
        if (fields.size !== size) {
          summaryTable ??= table;
          check(table === summaryTable, 'summary');
        }
      }
      continue;
    }
    check(table === tableId && !heading && !trailing, 'schema');
    if (cells.length === 1 && !values[0]) {
      check(!cells[0].formatted && (cells[0].span === 13 || (footer && cells[0].span === 1)), 'schema');
      check(run.result.fills.length === run.result.dealCount, 'fills');
      trailing = true;
      continue;
    }
    if (!header) {
      check(plain && format.columns.every((name, i) => values[i].toLowerCase() === name), 'schema');
      header = true;
    } else if (run.result.fills.length === run.result.dealCount) {
      check(!footer, 'schema');
      totals(run.result, cells);
      footer = true;
    } else {
      check(plain, 'schema');
      accept(run, values);
    }
  }
  check(header && run.result.startTime && (!requireTotals || footer), 'schema');
  const r = run.result;
  check(!run.open.size && r.fills.length === r.dealCount, 'fills');
  check(run.cash === r.endingBalanceCents &&
    safe(safe(r.profitCents + r.commissionCents) + r.swapCents) === r.netCents, 'reconciliation');
  return r;
}

return parseDeals;
})();
// Aurum closed-balance resampling. All cash arithmetic stays in integer cents.
(function () {
  'use strict';
  const levels = [5, 25, 50, 75, 95];
  const mounted = new WeakMap();
  const usd = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
  const money = cents => usd.format(cents / 100);
  const percent = value => {
    const rounded = value.toLocaleString('en-US', {maximumFractionDigits: 2});
    return value > 0 && rounded === '0' ? '<0.01%' : rounded + '%';
  };
  const frequency = (hits, total) => {
    const pct = 100 * hits / total;
    if (hits && pct < 0.1) return '<0.1%';
    if (hits < total && pct > 99.9) return '>99.9%';
    return pct.toFixed(1) + '%';
  };

  // Mulberry32. An instance belongs to a single calculation, including seed 0.
  function generator(seed) {
    return length => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let x = Math.imul(seed ^ seed >>> 15, seed | 1);
      x ^= x + Math.imul(x ^ x >>> 7, x | 61);
      return Math.floor(((x ^ x >>> 14) >>> 0) / 4294967296 * length);
    };
  }

  function read(run) {
    if (run?.blocked || run?.status === 'blocked') return {empty: 'This run is blocked. No outcomes were simulated.'};
    const initial = run?.initial_cents, trades = run?.trades;
    const invalid = {empty: 'Simulation unavailable. Check the starting balance and net trade amounts.'};
    if (!Number.isSafeInteger(initial) || initial < 1 || !Array.isArray(trades)) return invalid;
    if (!trades.length) return {empty: 'No closed trades in this run. Loss and drawdown probabilities are unknown.'};
    const amounts = [];
    for (const trade of trades) {
      const amount = trade?.pnl_cents;
      if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(initial + Math.abs(amount) * trades.length)) return invalid;
      amounts.push(amount);
    }
    return {initial, amounts};
  }

  function simulate(input, mode, runs, seed) {
    const {initial, amounts} = input;
    const n = amounts.length;
    if (!['bootstrap', 'shuffle'].includes(mode) || !Number.isInteger(runs) || runs < 100 || runs > 5000 ||
        !Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new RangeError('Invalid simulation settings');
    const pick = generator(seed);
    const actual = [initial], samples = [], depths = new Float64Array(runs);
    const columns = Array.from({length: n}, () => new Float64Array(runs));
    let high = initial, actualDepth = 0, losses = 0;
    for (const amount of amounts) {
      const cash = actual[actual.length - 1] + amount;
      actual.push(cash);
      high = Math.max(high, cash);
      actualDepth = Math.max(actualDepth, (high - cash) * 100 / high);
    }
    for (let r = 0; r < runs; r++) {
      let cash = initial, peak = initial;
      const order = mode === 'shuffle' ? amounts.slice() : null;
      if (order) {
        for (let i = n - 1; i > 0; i--) {
          const j = pick(i + 1);
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
      const sample = r < 5 ? [initial] : null;
      for (let i = 0; i < n; i++) {
        cash += order ? order[i] : amounts[pick(n)];
        peak = Math.max(peak, cash);
        depths[r] = Math.max(depths[r], (peak - cash) * 100 / peak);
        columns[i][r] = cash;
        if (sample) sample.push(cash);
      }
      if (sample) samples.push(sample);
      if (cash < initial) losses++;
    }
    const bands = levels.map(() => [initial]);
    for (const column of columns) {
      column.sort();
      levels.forEach((p, i) => bands[i].push(column[Math.ceil(runs * p / 100) - 1]));
    }
    return {mode, runs, seed, actual, actualDepth, samples, depths, losses, bands};
  }

  function plot(canvas, result, cursor, showPaths) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * scale), h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const c = canvas.getContext('2d');
    c.setTransform(w / width, 0, 0, h / height, 0, 0);
    c.clearRect(0, 0, width, height);
    const {actual, bands, samples} = result;
    const n = actual.length - 1;
    const paths = showPaths ? samples : [];
    let lo = actual[0], hi = actual[0];
    for (const line of [actual, bands[0], bands[4], ...paths]) {
      for (const v of line) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    const pad = Math.max(2, (hi - lo) * 0.09);
    lo -= pad;
    hi += pad;
    const ticks = Array.from({length: 5}, (_, i) => hi - i * (hi - lo) / 4);
    const labels = ticks.map(v => hi - lo < 500 ? money(Math.round(v)) :
      (Math.round(v / 100)).toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}));
    c.font = '12px system-ui, sans-serif';
    const left = Math.min(width * 0.39, Math.ceil(Math.max(...labels.map(t => c.measureText(t).width))) + 11);
    const right = width - 18, top = 14, bottom = height - 27;
    const x = i => left + (right - left) * i / n;
    const y = v => bottom - (v - lo) * (bottom - top) / (hi - lo);
    function stroke(color, weight = 1, dash = []) {
      c.strokeStyle = color;
      c.lineWidth = weight;
      c.setLineDash(dash);
      c.stroke();
    }
    function rule(x1, y1, x2, y2, color, dash) {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      stroke(color, 1, dash);
    }
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    c.fillStyle = '#aec0d6';
    ticks.forEach((v, i) => {
      rule(left, y(v), right, y(v), '#253449');
      c.fillText(labels[i], left - 8, y(v), left - 9);
    });
    c.textAlign = 'center';
    const steps = Math.min(n, Math.max(2, Math.floor((right - left) / 70)));
    for (let i = 0; i <= steps; i++) {
      const index = Math.round(n * i / steps);
      rule(x(index), top, x(index), bottom, '#1d2b3c');
      c.fillText(String(index), x(index), bottom + 16);
    }
    function band(lower, upper, color) {
      c.beginPath();
      for (let i = 0; i <= n; i++) c.lineTo(x(i), y(upper[i]));
      for (let i = n; i >= 0; i--) c.lineTo(x(i), y(lower[i]));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    function curve(values, color, weight, dash) {
      c.beginPath();
      values.forEach((v, i) => c.lineTo(x(i), y(v)));
      stroke(color, weight, dash);
    }
    band(bands[0], bands[4], 'rgba(58,150,219,.21)');
    band(bands[1], bands[3], 'rgba(44,196,217,.33)');
    rule(left, y(actual[0]), right, y(actual[0]), '#99adc38c', [2, 4]);
    for (const sample of paths) curve(sample, '#cabafe8c', 1.15);
    c.lineJoin = 'round';
    curve(bands[2], '#77f0ff', 2, [6, 4]);
    curve(actual, '#ffce67', 2.25);
    rule(x(cursor), top, x(cursor), bottom, '#d6e8ff99', [3, 3]);
    for (const [v, color] of [[bands[2][cursor], '#77f0ff'], [actual[cursor], '#ffce67']]) {
      c.beginPath();
      c.arc(x(cursor), y(v), 4, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      stroke('#0c1523', 1.5);
    }
    return {left, right};
  }

  const heading = '<h2><svg width="30" height="24" viewBox="0 0 30 24" aria-hidden="true"><path fill="#267492" d="M1 12 28 1V23Z"/><path fill="#66ddee" d="M1 12 28 7V17Z"/><path d="M1 12 9 10 16 13 22 6 29 4" stroke="#ffd271" fill="none" stroke-width="2.4"/></svg>Monte Carlo</h2>';
  const template = `
    <div class="gm-head">${heading}
      <div class="gm-switch" role="group" aria-label="Sampling method">
        <button type="button" value="bootstrap" aria-pressed="true">Bootstrap</button>
        <button type="button" value="shuffle" aria-pressed="false">Shuffle</button>
      </div>
    </div>
    <p class="gm-explain"></p>
    <p class="gm-warn" hidden></p>
    <form class="gm-settings">
      <label>Runs<input name="runs" type="number" inputmode="numeric" min="100" max="5000" value="1000" required></label>
      <label>Seed<input name="seed" type="number" inputmode="numeric" min="0" max="4294967295" value="2026" required></label>
      <button type="submit">Update</button>
      <label class="gm-paths"><input type="checkbox" name="paths">Show 5 sample paths</label>
    </form>
    <div class="gm-grid">
      <div class="gm-graph">
        <div class="gm-key"><span>Actual</span><span>Median</span><span>25–75%</span><span>5–95%</span></div>
        <canvas tabindex="0" role="slider" aria-label="Inspect balance by closed trade" aria-valuemin="0"></canvas>
        <div class="gm-inspect"><strong></strong><span>Point, tap or use ← →</span></div>
        <div class="gm-values">${['Actual', '5th', '25th', 'Median', '75th', '95th'].map(label =>
          '<div>' + label + '<b></b></div>').join('')}</div>
      </div>
      <div class="gm-summary">
        <div class="gm-result" role="status">
          <div class="gm-kicker"></div><strong></strong><div class="gm-net"></div>
          <p class="gm-range"></p>
        </div>
        <div class="gm-risk gm-loss">
          <div>Finish below start<b></b></div>
          <meter min="0" max="1" aria-label="Share finishing below start"></meter>
          <span></span>
        </div>
        <div class="gm-risk gm-dd">
          <div>Drawdown ≥ <output>10%</output><b></b></div>
          <meter min="0" max="1" aria-label="Share reaching the drawdown threshold"></meter>
          <span></span>
          <label>Threshold<input type="range" min="1" max="50" value="10" aria-label="Closed drawdown threshold in percent"></label>
        </div>
      </div>
    </div>
    <p class="gm-note"><span></span> Fixed net USD per trade. Drawdown uses closed balances only. No resizing, margin calls or risk stops are replayed. These samples do not predict future returns.</p>
    <details><summary>How to read the fan</summary>
      <p>Each vertical slice shows simulated balances after that many trades. The dark band spans the 5th to 95th percentiles and the brighter band spans the middle half. The gold line follows the original backtest. The dotted horizontal line marks starting cash.</p>
      <p>Each path has the original trade count. A loss means ending strictly below the starting balance. Drawdown measures each fall from the highest balance so far, including the opening balance. A path counts once if it ever reaches the threshold. Fixed losses can take cash below zero.</p>
      <p>Percentiles use nearest ranks. The first five paths can be overlaid in lavender. The same seed and settings reproduce this chart. Its browser generator differs from the offline validation sample, so percentiles may differ. Use 100–5,000 runs and an integer seed from 0 to 4,294,967,295.</p>
    </details>`;

  function mount(root, run) {
    mounted.get(root)?.();
    const panel = document.createElement('div');
    panel.className = 'gm';
    root.replaceChildren(panel);
    const events = new AbortController();
    const on = (el, type, fn) => el.addEventListener(type, fn, {signal: events.signal});
    let observer, restoreFrame = null;
    function cleanup() {
      events.abort();
      if (restoreFrame !== null) cancelAnimationFrame(restoreFrame);
      observer?.disconnect();
      panel.remove();
      if (mounted.get(root) === cleanup) mounted.delete(root);
    }
    mounted.set(root, cleanup);
    const input = read(run);
    if (input.empty) {
      panel.innerHTML = heading + '<p class="gm-explain"></p>';
      panel.lastChild.textContent = input.empty;
      return cleanup;
    }
    panel.innerHTML = template;
    const find = selector => panel.querySelector(selector);
    const form = find('form'), canvas = find('canvas'), slider = find('[type=range]');
    const {runs, seed, paths} = form.elements;
    const values = panel.querySelectorAll('.gm-values b');
    const switches = panel.querySelectorAll('.gm-switch button');
    const {initial, amounts} = input, n = amounts.length;
    let result, bounds, cursor = n;
    const warning = find('.gm-warn');
    if (n < 10 || amounts.every(x => x === amounts[0])) {
      warning.hidden = false;
      warning.textContent = amounts.every(x => x === amounts[0])
        ? 'Only one distinct trade outcome. Every path coincides. Variation cannot be estimated.'
        : 'Small sample. Repeating these few trades gives a limited view of possible outcomes.';
    }
    canvas.setAttribute('aria-valuemax', n);
    function draw() {
      bounds = plot(canvas, result, cursor, paths.checked);
    }
    function inspect(index) {
      cursor = Math.max(0, Math.min(n, index));
      const balances = [result.actual, ...result.bands].map(line => money(line[cursor]));
      values.forEach((el, i) => el.textContent = balances[i]);
      find('.gm-inspect strong').textContent = 'Trade ' + cursor + ' / ' + n;
      canvas.setAttribute('aria-valuenow', cursor);
      canvas.setAttribute('aria-valuetext', 'Trade ' + cursor + ', actual ' + balances[0] +
        ', median ' + balances[3] + ', 5th through 95th ' + balances[1] + ' to ' + balances[5]);
      draw();
    }
    function risk(selector, hits, extra = '') {
      const box = find(selector);
      box.querySelector('b').textContent = frequency(hits, result.runs);
      box.querySelector('meter').value = hits / result.runs;
      box.querySelector('span').textContent = hits.toLocaleString('en-US') + ' of ' +
        result.runs.toLocaleString('en-US') + ' paths' + extra;
    }
    function threshold() {
      const limit = +slider.value;
      find('output').textContent = limit + '%';
      slider.setAttribute('aria-valuetext', limit + '%');
      let hits = 0;
      for (const depth of result.depths) if (depth >= limit) hits++;
      risk('.gm-dd', hits, ' · Actual ' + percent(result.actualDepth));
    }
    function update(mode) {
      if (!form.reportValidity()) return;
      result = simulate(input, mode, +runs.value, +seed.value);
      switches.forEach(btn => btn.setAttribute('aria-pressed', btn.value === mode));
      const shuffle = mode === 'shuffle';
      find('.gm-note span').textContent = result.runs.toLocaleString('en-US') + ' paths · Seed ' + result.seed + ' ·';
      find('.gm-explain').textContent = money(initial) + ' start · ' + n + ' closed trade' + (n === 1 ? '' : 's') +
        ' · ' + (shuffle ? 'Each trade appears once in random order. The ending balance stays fixed.'
          : 'Draw trades with replacement. A trade can repeat or be left out.');
      const median = result.bands[2][n];
      find('.gm-kicker').textContent = shuffle ? 'Shared final balance' : 'Median final balance';
      find('.gm-result strong').textContent = money(median);
      find('.gm-net').textContent = (median > initial ? '+' : '') + money(median - initial) + ' net';
      find('.gm-range').textContent = shuffle ? 'Order can change drawdown.' :
        '5th–95th · ' + money(result.bands[0][n]) + ' to ' + money(result.bands[4][n]);
      risk('.gm-loss', result.losses);
      threshold();
      inspect(n);
    }
    on(form, 'submit', e => { e.preventDefault(); update(result.mode); });
    switches.forEach(btn => on(btn, 'click', () => update(btn.value)));
    on(paths, 'change', draw);
    on(slider, 'input', threshold);
    function point(e) {
      if (!bounds) return;
      const x = e.clientX - canvas.getBoundingClientRect().left;
      const index = Math.round((x - bounds.left) * n / (bounds.right - bounds.left));
      if (index !== cursor) inspect(index);
    }
    on(canvas, 'pointerdown', point);
    on(canvas, 'pointermove', e => { if (e.pointerType === 'mouse') point(e); });
    on(canvas, 'keydown', e => {
      const index = {ArrowLeft: cursor - 1, ArrowDown: cursor - 1, ArrowRight: cursor + 1,
        ArrowUp: cursor + 1, Home: 0, End: n}[e.key];
      if (index !== undefined) { e.preventDefault(); inspect(index); }
    });
    // History traversal may restore native controls after pageshow without firing
    // input/change. Read the completed form on the next frame, scoped to this run.
    function reconcile() {
      restoreFrame = null;
      if (!runs.validity.valid || !seed.validity.valid) {
        runs.value = result.runs;
        seed.value = result.seed;
      }
      if (+runs.value !== result.runs || +seed.value !== result.seed) {
        update(result.mode);
      } else {
        threshold();
        draw(); // The sample-path checkbox may also have been restored.
      }
    }
    on(window, 'pageshow', event => {
      // On a fresh visit a visitor may already be editing while assets load.
      if (!event.persisted && performance.getEntriesByType('navigation')[0]?.type === 'navigate') return;
      if (restoreFrame === null) restoreFrame = requestAnimationFrame(reconcile);
    });
    if (!form.checkValidity()) form.reset();
    update('bootstrap');
    observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return cleanup;
  }

  if (typeof window !== 'undefined') window.GuardMonte = {mount};
  if (typeof module !== 'undefined') module.exports = {read, simulate};
})();

// Enclosed by profiles.add with the two Trade History parsers and public session marks.
const $ = id => document.getElementById(id);
const root = $('eaLab');
$('eaStarter').insertAdjacentHTML('beforeend', `
<p>${$('eaStarter').dataset.tested?'Check another version or account.':'Check your own trades here.'} Files stay in this tab.</p>
<div class="eaChoices">
<button id="eaArchive" type="button" aria-expanded="false" aria-controls="eaArchiveBox" aria-label="MT5 benchmark file" aria-describedby="eaFormat">MT5 benchmark file<small id="eaFormat">For GoldBots JSON only</small></button>
</div>
<div id="eaArchiveBox" hidden>
<p>Open GoldBots-reports.json to check for a matching build. Some listings have no match.</p>
<input type="file" id="eaArchiveFile" accept=".json" autocomplete="off" aria-label="Local GoldBots benchmark file">
<p id="eaArchiveStatus" role="status"></p>
</div>`);
const analyze = $('analyze');
analyze.setAttribute('aria-label',analyze.textContent);
analyze.setAttribute('aria-describedby','eaLocalFormat');
analyze.insertAdjacentHTML('beforeend','<small id="eaLocalFormat">CSV or MT5 HTML</small>');
$('eaArchive').before(analyze);
root.innerHTML = `
<div class="eaModes" role="group" aria-label="Replay source">
<button id="eaMarket" aria-pressed="true">Gold history</button>
<button id="eaReport" aria-pressed="false">My backtest</button>
</div>
<div class="eaFrame">
<div id="eaReference">
<div class="eaTop"><h2>Gold price <span>· XAUUSD</span></h2>
<select autocomplete="off" id="eaRange" aria-label="Historical period"><option value="2026-12">Dec 2026 · partial</option><option value="2026" selected>2026 to Dec 23</option><option value="2025">2025</option><option value="">All sessions</option></select></div>
<p>Market reference only. This chart shows gold in USD per ounce at the last sample of each New York session. It shows no EA trades or returns.</p>
</div>
<div id="eaImport" hidden>
<h2>Replay your closed trades</h2>
<p>Use this EA’s XAUUSD trades from a USD account. Check the build and settings yourself.</p>
<p><a id="eaHelp">Formats, sample CSV and overlapping MT5 deals ↗</a></p>
<div class="eaTop"><input type="file" id="eaFile" autocomplete="off" aria-label="Local trades, CSV or MT5 HTML" accept=".csv,.htm,.html">
<button type="button" id="eaClear" hidden>Clear file</button></div>
<p role="status" id="eaStatus"></p>
<form id="eaCosts" hidden>
<label>Starting USD<input id="eaStart" aria-describedby="eaStatus" inputmode="decimal" required></label>
<label>Extra USD per lot<input id="eaFee" aria-describedby="eaStatus" inputmode="decimal" required></label>
<button>Recalculate</button>
<p>Recorded lots stay fixed. Added round-trip cost is rounded to cents per position. CSV starts with an editable $1,000 illustration. Drawdown uses closed balances, excluding margin and floating losses.</p>
</form>
</div>
<div id="eaGraph">
<div class="eaTop"><div><span id="eaStamp"></span><strong id="eaValue"></strong></div><b id="eaDelta"></b></div>
<canvas id="eaCanvas" role="img"></canvas>
<div class="eaEnds"><span id="eaFirst"></span><span id="eaLast"></span></div>
<input type="range" autocomplete="off" min="0" id="eaSeek" aria-label="Replay position">
<div class="eaActions">
<button id="eaPlay">Replay</button>
<button id="eaPrevious" aria-label="Previous observation">←</button><button id="eaNext" aria-label="Next observation">→</button>
<button id="eaEnd">End</button><button id="eaWorst" hidden>Worst trade</button>
</div>
<p id="eaTicket"></p><div id="eaMetrics"></div>
</div></div><div id="eaCostsReview"></div><div id="eaCalendar"></div><div id="eaMonte"></div>`;
const dollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const usd = cents => dollars.format(cents/100);
const iso = t => new Date(t).toISOString().slice(0,19).replace('T',' ');
const bid = $('detailFavorite').dataset.favorite;
$('eaHelp').href='/trade-history/#ea='+bid;
root.hidden=analyze.hidden=false;
let report=false, rows=[], series=[], cursor=0, timer, request=0, cleanup, low, high, worst;
let disposeCost,disposeMonths,archiveJob=0;
function archive(open){
  archiveJob++;
  $('eaArchiveBox').hidden=!open;
  $('eaArchive').setAttribute('aria-expanded',open);
  $('eaArchiveStatus').textContent=$('eaArchiveFile').value='';
  if(open){
    stop();
    $('eaArchiveFile').focus();
  }else window.EAStudy?.close();
}
$('eaArchive').onclick=()=>archive($('eaArchiveBox').hidden);
$('eaArchiveFile').onchange=async()=>{
  const job=++archiveJob,file=$('eaArchiveFile').files[0];
  $('eaArchiveFile').value=$('eaArchiveStatus').textContent='';
  if(!file)return;
  try{
    const builds=await EAStudy.read(file);
    if(job!==archiveJob)return;
    stop();
    EAStudy.show(builds,{listing:Number(bid)});
  }catch{
    if(job===archiveJob)$('eaArchiveStatus').textContent='Use the original GoldBots-reports.json file. For your own CSV or MT5 HTML, choose My backtest.';
  }
};
function stop(){
  clearInterval(timer);timer=null;
  $('eaPlay').textContent=cursor===series.length-1?'Replay':'Play';
}
function paint(){
  const canvas=$('eaCanvas'),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!series.length)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  const line=report?'#65ead7':'#ffc95c';
  const x=i=>6+i/(series.length-1)*(w-12);
  const y=v=>9+(high-v)/(high-low||1)*(h-18);
  c.strokeStyle='#29384d';
  for(let i=0;i<5;i++){
    c.beginPath();c.moveTo(0,9+i*(h-18)/4);c.lineTo(w,9+i*(h-18)/4);c.stroke();
  }
  c.setLineDash([5,5]);c.strokeStyle='#71859c';
  c.beginPath();c.moveTo(0,y(series[0].cash));c.lineTo(w,y(series[0].cash));c.stroke();
  c.setLineDash([]);c.lineJoin='round';
  c.beginPath();c.moveTo(x(0),y(series[0].cash));
  for(let i=1;i<=cursor;i++){
    if(report)c.lineTo(x(i),y(series[i-1].cash));
    c.lineTo(x(i),y(series[i].cash));
  }
  c.lineWidth=2.3;c.strokeStyle=line;c.stroke();
  const grad=c.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,line+'46');grad.addColorStop(1,line+'00');
  c.lineTo(x(cursor),h);c.lineTo(x(0),h);c.closePath();c.fillStyle=grad;c.fill();
  c.beginPath();c.arc(x(cursor),y(series[cursor].cash),4,0,Math.PI*2);c.fillStyle=line;c.fill();
}
function seek(i){
  cursor=Math.min(series.length-1,Math.max(0,i));
  const point=series[cursor],delta=point.cash-series[0].cash;
  $('eaSeek').value=cursor;
  $('eaStamp').textContent=point.time;
  $('eaValue').textContent=usd(point.cash);
  $('eaDelta').textContent=(delta>0?'+':'')+usd(delta)+' since start';
  $('eaDelta').className=delta<0?'negative':'';
  const focused=document.activeElement;
  $('eaPrevious').disabled=!cursor;
  $('eaNext').disabled=$('eaEnd').disabled=cursor===series.length-1;
  if(focused?.disabled&&['eaPrevious','eaNext','eaEnd'].includes(focused.id))$('eaSeek').focus({preventScroll:true});
  $('eaTicket').textContent=report?(cursor?'Close #'+cursor+' · '+point.side.toUpperCase()+' · '+point.lots+' lots · net '+usd(point.net)+' · extra cost '+usd(point.extra):'Starting balance'):'Sample '+(cursor+1)+' of '+series.length+' · UTC';
  const label=(report?'Closed balance':'Gold price')+' · '+point.time+' · '+usd(point.cash)+' · '+$('eaTicket').textContent;
  $('eaCanvas').setAttribute('aria-label',label);
  $('eaSeek').setAttribute('aria-valuetext',label);
  if(!timer||cursor===series.length-1)stop();
  paint();
}
function show(points, metrics){
  stop();
  series=points;
  $('eaGraph').hidden=false;
  low=Math.min(...points.map(p=>p.cash));high=Math.max(...points.map(p=>p.cash));
  if(low===high){low--;high++}
  $('eaFirst').textContent=points[0].time.slice(0,10);
  $('eaLast').textContent=points.at(-1).time.slice(0,10);
  $('eaWorst').hidden=!report;
  $('eaSeek').max=points.length-1;
  $('eaMetrics').replaceChildren(...metrics.map(([caption,value])=>{
    const d=document.createElement('div'),b=document.createElement('b');
    b.textContent=value;d.append(caption,b);return d;
  }));
  seek(points.length-1);
}
function market(){
  const points=marks.map(([t,cash])=>({cash,time:iso(t*1000)})).filter(p=>p.time.startsWith($('eaRange').value));
  show(points,[['Sessions',points.length],['First sample',usd(points[0].cash)],['Sample low',usd(Math.min(...points.map(p=>p.cash)))],['Sample high',usd(Math.max(...points.map(p=>p.cash)))]]);
}
function hide(){
  stop();cleanup?.();disposeCost?.();disposeMonths?.();
  cleanup=disposeCost=disposeMonths=null;series=[];
  $('eaGraph').hidden=true;$('eaMonte').replaceChildren();
  $('eaCanvas').width=0;
  for(const id of ['eaStamp','eaValue','eaDelta','eaTicket','eaFirst','eaLast','eaMetrics'])$(id).replaceChildren();
  $('eaCanvas').removeAttribute('aria-label');$('eaSeek').removeAttribute('aria-valuetext');$('eaSeek').max=0;
}
function invalidField(id,message){
  $(id).setAttribute('aria-invalid','true');
  $('eaStatus').textContent=message;
  $(id).focus({preventScroll:true});
  $('eaStatus').scrollIntoView({block:'center'});
}
function validFields(){
  for(const id of ['eaStart','eaFee'])$(id).removeAttribute('aria-invalid');
}
function clear(){
  validFields();
  request++;rows=[];hide();
  $('eaFile').value=$('eaStatus').textContent='';
  $('eaClear').hidden=$('eaCosts').hidden=true;
  $('eaStart').value='1000';$('eaFee').value='0';
}
function mode(local){
  archive(false);
  if(local!==report){
    clear();report=local;
    // Keep the active replay in reading order. Gold history belongs below listing evidence.
    $(local?'eaStarter':'listing-extra').after(root);
    $('eaReference').hidden=local;$('eaImport').hidden=!local;
    $('eaMarket').setAttribute('aria-pressed',!local);
    $('eaReport').setAttribute('aria-pressed',local);
    if(!local)market();
  }
}
// Exact half-up rounding from the reader’s eight decimal places to a cent per close.
function surcharge(lots,cents){
  const units=BigInt(lots.toFixed(8).replace('.',''));
  return Number((units*BigInt(cents)+50000000n)/100000000n);
}
function replay(){
  validFields();hide();
  const cents = id => /^\d{1,8}(\.\d{1,2})?$/.test($(id).value)?Math.round(Number($(id).value)*100):NaN;
  const start=cents('eaStart'),cost=cents('eaFee');
  if(!(start>0&&cost>=0)){
    return invalidField(!(start>0)?'eaStart':'eaFee','Use a positive deposit and nonnegative cost with at most two decimal places.');
  }
  let balance=start,peak=start,dd=0n,declined=false,wins=0,extras=0;
  const points=[{time:'Start',cash:start}];
  worst=1;
  for(const r of rows){
    const extra=surcharge(r.lots,cost),net=r.netCents-extra;
    balance+=net;extras+=extra;
    // Even integer cents can lose a cent when converted to USD for display.
    if(![r.netCents,extra,net,balance,extras,balance-start].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<2**51)){
      return invalidField('eaFee','Amounts exceed the supported precision. Reduce extra costs or check your report.');
    }
    peak=Math.max(peak,balance);
    // Compare rounded basis points. Rounding is monotone, so ties stay half-up
    // even at exact boundaries like $10.15 below a $1,000 high.
    const top=BigInt(peak);
    const decline=((top-BigInt(balance))*20000n+top)/(2n*top);
    if(balance<peak)declined=true;
    if(decline>dd)dd=decline;
    if(net>0)wins++;
    points.push({time:iso(r.closed),cash:balance,net,extra,side:r.side,lots:r.lots});
    if(net<points[worst].net)worst=points.length-1;
  }
  $('eaStatus').textContent='Local file · unverified EA identity · source clock · '+rows.length+' closed positions. After changing EA settings, rerun the test and import a fresh export. Clear removes this report.';
  const depth=declined&&dd===0n?'<0.01%':(dd/100n)+'.'+String(dd%100n).padStart(2,'0')+'%';
  show(points,[['Full net',usd(balance-start)],['Closed DD',depth],['Winners',wins+' / '+rows.length],['Extra costs',usd(extras)]]);
  disposeCost=EACosts.mount($('eaCostsReview'),rows,start,cost);
  const adjusted=rows.map((r,i)=>({closed:r.closed,netCents:points[i+1].net}));
  disposeMonths=EAMonthly.mount($('eaCalendar'),adjusted,start,n=>{
    stop();seek(n);$('eaSeek').focus({preventScroll:true});$('eaGraph').scrollIntoView({block:'center'});
  });
  if(rows.length<=500){
    cleanup=window.GuardMonte.mount($('eaMonte'),{initial_cents:start,trades:points.slice(1).map(p=>({pnl_cents:p.net}))});
  }else $('eaMonte').textContent='Monte Carlo is available for files with up to 500 closes.';
}
$('eaFile').onchange=async()=>{
  const file=$('eaFile').files[0];
  if(!file)return;
  clear();
  const job=request;
  $('eaStatus').textContent='Reading locally…';$('eaClear').hidden=false;
  try{
    const html=/\.html?$/i.test(file.name);
    if(!html&&!/\.csv$/i.test(file.name)||file.size>(html?32:16)*1024*1024)throw Error('Choose a closed positions CSV up to 16 MiB or an MT5 report up to 32 MiB.');
    const bytes=await file.arrayBuffer();
    if(job!==request)return;
    if(html){
      const history=parseDeals(bytes);
      if(history.schema!=='mt5-deals-v1'||!history.fills.length)throw Error('This report needs fill-level review. Open Trade history for overlapping or unpaired fills.');
      $('eaStart').value=(history.startingBalanceCents/100).toFixed(2);
      for(let j=0;j<history.fills.length;j+=2){
        const a=history.fills[j],b=history.fills[j+1];
        rows.push({closed:Date.parse(b.time.replace(' ','T')+'Z'),side:a.side,lots:a.lots,netCents:a.netCents+b.netCents});
      }
      if(rows.reduce((n,r)=>n+r.netCents,0)!==history.netCents)throw Error('Closed trades do not reconcile.');
    }else rows=parsePositions(bytes).sort((a,b)=>a.closed-b.closed);
    if(rows.length>10000)throw Error('Use Trade history for more than 10,000 positions.');
    $('eaCosts').hidden=false;
    replay();
  }catch(e){
    if(job!==request)return;
    clear();$('eaStatus').textContent=e.message||'Unable to read this report.';
  }
};
$('eaClear').onclick=()=>{clear();$('eaFile').focus()};
$('eaCosts').oninput=()=>{validFields();hide();$('eaStatus').textContent='Recalculate to apply these terms.'};
$('eaCosts').noValidate=true;
$('eaCosts').onsubmit=e=>{e.preventDefault();replay()};
$('eaMarket').onclick=()=>{mode(false);$('eaMarket').focus({preventScroll:true});root.scrollIntoView({block:'start'})};
$('eaReport').onclick=$('analyze').onclick=()=>{mode(true);$('eaFile').focus({preventScroll:true});root.scrollIntoView({block:'start'})};
$('eaRange').onchange=market;
$('eaPlay').onclick=()=>{
  if(timer)return stop();
  if(cursor===series.length-1)seek(0);
  $('eaPlay').textContent='Pause';
  timer=setInterval(()=>seek(cursor+Math.ceil(series.length/180)),120);
};
$('eaPrevious').onclick=()=>{stop();seek(cursor-1)};
$('eaNext').onclick=()=>{stop();seek(cursor+1)};
$('eaEnd').onclick=()=>{stop();seek(series.length-1)};
$('eaWorst').onclick=()=>{stop();seek(worst)};
$('eaSeek').oninput=e=>{stop();seek(+e.target.value)};
new ResizeObserver(paint).observe($('eaCanvas'));
window.addEventListener('pagehide',()=>{
  archive(false);
  if(report)mode(false);else stop();
});
window.addEventListener('pageshow',()=>requestAnimationFrame(()=>{
  if(!report){
    // Session traversal can restore the select and range after script initialization.
    const n=Number($('eaSeek').value);
    market();seek(n);
  }
}));
market();

})();;
window.GoldMonths?.profile({"B004":[11,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B013":[2423,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B033":[946,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B043":[2404,[105,-3.38,0.07,0,0],[90,2.21,0.02,0,0]],"B061":[2205,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B085":[1567,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B093":[7,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B097":[1578,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B103":[10,[13474,-9658.89,96.59,0,1],[17205,-9644.68,96.46,0,1]],"B104":[4,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B105":[1088,[2,34.55,3.29,0,0],[14,89.71,4.49,0,1]],"B124":[817,[133,-885.71,21.09,0,0],[149,2474.28,8.22,0,0]],"B126":[1767,[143,-4089.42,95.8,0,1],[118,527.02,13.04,0,1]],"B141":[1163,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B144":[2406,[46,-4.88,0.06,0,0],[39,-4.71,0.07,0,0]],"B148":[2478,[146,10.65,1.49,0,1],[142,-119.48,1.74,0,1]],"B166":[1156,[416,28.63,10.92,0,0],[382,1694.88,8.91,0,0]],"B172":[2405,[168,2.85,0.1,0,1],[170,0.03,0.06,0,1]],"B179":[1985,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B185":[12,[86,1317.39,6.47,0,1],[80,768.11,9.35,0,1]],"B189":[2,[23,36.81,0.16,0,0],[17,-11.26,0.22,0,0]],"B195":[33,[135,233.14,5.4,0,1],[121,-472.77,6.77,0,1]],"B198":[667,[4406,-393.02,3.96,0,1],[3875,-257.03,2.6,0,1]],"B207":[492,[2200,-3006.15,37.76,0,1],[1967,774.35,16.98,0,0]],"B210":[1,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B212":[1286,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B217":[6,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B227":[101,[329,3156.52,5.41,0,1],[235,-118.37,9.45,0,0]],"B228":[312,[68,419.13,1.76,0,1],[61,-381.85,4.4,0,1]],"B229":[355,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B230":[369,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B231":[478,[5641,-6451.87,64.63,0,1],[5071,-2125.36,22.19,0,1]],"B232":[496,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B233":[497,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B234":[623,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B235":[772,[74,975.28,5.07,0,1],[78,2052.98,5.02,0,1]],"B236":[777,[2361,-9282.68,94.78,23,1],[943,-9248.66,93.2,3,1]],"B237":[900,[240,-850.44,15.19,0,1],[181,631.25,5.59,0,0]],"B238":[1039,[5,-78.97,0.8,0,1],[8,122.27,0.97,0,1]],"B239":[1146,[0,0.0,0.0,0,1],[0,0.0,0.0,0,1]],"B240":[1148,[14,168.71,1.73,0,0],[14,-74.59,2.1,0,0]],"B241":[1174,[1,18.33,0.14,0,1],[1,-3.9,0.09,0,0]],"B242":[1176,[0,0.0,0.0,0,1],[0,0.0,0.0,0,1]],"B243":[1191,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B244":[1192,[0,0.0,0.0,0,1],[0,0.0,0.0,0,1]],"B245":[1193,[0,0.0,0.0,0,1],[0,0.0,0.0,0,1]],"B246":[1195,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B247":[1197,[37,665.82,2.61,0,1],[45,502.77,3.94,0,1]],"B248":[1199,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B249":[1208,[92,-142.95,8.53,0,1],[80,356.19,4.46,0,0]],"B250":[1243,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B251":[1244,[65,1530.68,7.06,0,0],[79,327.38,7.23,0,1]],"B252":[1303,[55,449.77,1.81,0,1],[38,-328.27,4.27,0,1]],"B253":[1319,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B254":[1354,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B255":[1355,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B256":[1356,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B257":[1361,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B258":[1377,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B259":[1404,[180,1245.23,9.24,0,1],[160,1427.58,8.89,0,1]],"B260":[1455,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B261":[1468,[86,1496.62,7.69,0,1],[83,928.21,17.07,0,1]],"B262":[1514,[154,-572.73,14.18,0,1],[130,1626.38,5.66,0,1]],"B263":[1647,[1,36.11,0.56,0,0],[5,973.32,0.59,0,0]],"B264":[1702,[35,-686.79,11.93,0,1],[45,227.78,12.0,0,1]],"B265":[1741,[1225,110.66,3.72,0,1],[1016,-475.77,11.49,0,1]],"B266":[1905,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B267":[2196,[58,-264.41,10.92,0,1],[65,257.23,10.12,0,0]],"B268":[2201,[3,-20.65,0.23,0,1],[19,34.76,0.51,0,0]],"B269":[2359,[4433,-35.8,7.06,0,0],[3761,217.42,4.65,0,0]],"B270":[2428,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B271":[2431,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B272":[2445,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B273":[2451,[1,68.71,0.65,0,0],[8,551.6,1.86,0,0]],"B274":[2452,[1,68.71,0.65,0,0],[6,634.65,1.73,0,0]],"B275":[2453,[0,0.0,0.0,0,0],[6,-42.82,2.68,0,0]],"B276":[2454,[6,343.14,2.26,0,0],[22,974.28,3.75,0,0]],"B277":[2455,[0,0.0,0.0,0,0],[0,0.0,0.0,0,0]],"B278":[2460,[2,-19.42,0.74,0,0],[7,190.16,0.78,0,0]],"B279":[2476,[121,-602.07,13.25,0,0],[808,1326.88,2.28,0,0]],"B280":[2490,[49,13.07,0.32,0,1],[38,23.91,0.15,0,1]],"B281":[2509,[2905,-109.58,1.14,0,1],[2635,-150.76,1.54,0,1]]});
