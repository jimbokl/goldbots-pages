;((global)=>{
  'use strict';
  const dollars=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const percent=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:4});
  const count=new Intl.NumberFormat('en-US');
  const periods=['Training','Later check'];
  const dates=['Oct 2025 – Mar 2026','Apr – May 2026'];
  const money=n=>(n<0?'−':n>0?'+':'')+'$'+dollars.format(Math.abs(n)/100);

  function requireValid(ok){
    if(!ok)throw new TypeError('Invalid recorded settings');
  }

  // Convert the recorded decimal amounts to cents and 1/10000 percentage points.
  function result(data){
    requireValid(Array.isArray(data)&&data.length===3);
    const [net,dd,trades]=data;
    const cents=Math.round(net*100), units=Math.round(dd*10000);
    requireValid(Number.isSafeInteger(cents)&&Math.abs(cents)<Number.MAX_SAFE_INTEGER/4&&cents/100===net&&
      Number.isSafeInteger(trades)&&trades>=0&&
      (trades ? Number.isSafeInteger(units)&&units>=0&&units/10000===dd
              : net===0&&(dd===0||dd===null)));
    return {cents,units,trades};
  }

  function read(grid){
    requireValid(grid.axes&&typeof grid.axes==='object'&&!Array.isArray(grid.axes));
    const axes=Object.entries(grid.axes);
    requireValid(axes.length===1||axes.length===2);
    let capacity=1;
    for(const [name,levels] of axes){
      requireValid(/^[A-Za-z_]\w{0,63}$/.test(name)&&Array.isArray(levels)&&
        levels.length>=1&&levels.length<=3);
      const seen=new Set();
      for(const value of levels){
        requireValid((typeof value==='number'||typeof value==='string')&&
          /^-?\d+(?:\.\d+)?$/.test(value)&&String(value).length<=24&&!seen.has(Number(value)));
        seen.add(Number(value));
      }
      capacity*=levels.length;
    }
    requireValid(Array.isArray(grid.rows)&&grid.rows.length>0&&grid.rows.length<=capacity);
    const seen=new Set();
    const rows=Array.from(grid.rows,(row,index)=>{
      requireValid(Array.isArray(row)&&row.length===3);
      const [coords,train,later]=row;
      requireValid(Array.isArray(coords)&&coords.length===axes.length);
      const inputs=axes.map(([name,levels],i)=>{
        const k=coords[i];
        requireValid(Number.isInteger(k)&&k>=0&&k<levels.length);
        return [name,String(levels[k])];
      });
      const key=coords.join(',');
      requireValid(!seen.has(key));
      seen.add(key);
      return {index,inputs,results:[result(train),result(later)]};
    });
    return {rows,capacity};
  }

  // Keep the first equal row. Never use later data to break a training tie.
  function leader(rows,period){
    let best=null;
    for(const row of rows){
      const value=row.results[period];
      if(!value.trades)continue;
      const prior=best?.results[period];
      if(!prior||value.cents>prior.cents||
        (value.cents===prior.cents&&value.units<prior.units))best=row;
    }
    return best;
  }

  function mount(root,grid,onPick){
    const doc=root.ownerDocument;
    function add(parent,tag,cls,text){
      const node=doc.createElement(tag);
      if(cls)node.className=cls;
      if(text!=null)node.textContent=text;
      if(parent)parent.append(node);
      return node;
    }
    const panel=add(null,'section','benchSelection');
    panel.setAttribute('aria-label','Recorded settings comparison');
    root.replaceChildren(panel);
    const header=add(panel,'div','bsHead');
    add(header,'h3','bsTitle','Compare settings');
    const events=new AbortController();
    function destroy(){
      events.abort();
      panel.remove();
    }
    function unavailable(text){
      add(panel,'div','bsNote',text);
      return {destroy,select:()=>false};
    }
    if(grid==null||Array.isArray(grid.rows)&&grid.rows.length===0)
      return unavailable('No settings comparison was recorded.');
    let parsed;
    try{parsed=read(grid);}
    catch{return unavailable('The recorded settings are inconsistent. No comparison is shown.');}

    const {rows,capacity}=parsed;
    const winner=leader(rows,0), maximum=leader(rows,1);
    const ties=[winner,maximum].map((best,i)=>best?rows.filter(row=>{
      const current=row.results[i];
      return current.trades&&current.cents===best.results[i].cents;
    }).length:0);
    const setName=row=>'Set '+(row.index+1);
    const netText=value=>value.trades?money(value.cents):'No fills';
    const tone=value=>!value.trades?'bsIdle':value.cents<0?'bsLoss':value.cents>0?'bsGain':'';
    function stats(node,value){
      node.replaceChildren();
      if(!value)return;
      if(value.trades)add(node,'span','',percent.format(value.units/10000)+'% DD');
      add(node,'span','',count.format(value.trades)+(value.trades===1?' trade':' trades'));
    }
    add(header,'span','bsTotal',rows.length+(rows.length===1?' setting':' settings'));
    const note=add(panel,'div','bsNote','MT5 · M5 · 1-min OHLC');
    add(note,'span','bsStart','$10,000 per period');
    if(rows.length<capacity)
      add(panel,'div','bsPartial','Partial grid. Only '+rows.length+' of '+capacity+' combinations are recorded.');
    const summary=add(panel,'div','bsOverview');
    const status=add(summary,'div','bsStatus');
    status.setAttribute('role','status');
    status.setAttribute('aria-atomic','true');
    const viewing=add(status,'div','bsViewing');
    const inputs=add(status,'div','bsInputs');
    const pair=add(status,'div','bsPair');
    const totals=periods.map((title,i)=>{
      const side=add(pair,'div','bsSide');
      add(side,'div','bsPeriod',title);
      add(side,'div','bsDates',dates[i]);
      return {net:add(side,'strong','bsSum'),details:add(side,'div','bsStats')};
    });
    const hindsight=add(summary,'div','bsHindsight');
    add(hindsight,'span','','Later maximum · Hindsight only');
    add(hindsight,'strong','',maximum?setName(maximum)+' · '+money(maximum.results[1].cents):'No later fills');
    add(panel,'div','bsRule','Only settings with trades compete. Highest net wins, then lower equity drawdown (DD), then row order.');
    const table=add(panel,'table','bsTable');
    table.setAttribute('aria-label','Recorded results by setting in USD');
    // Keep table semantics when narrow containers reflow each row.
    table.setAttribute('role','table');
    const group=tag=>{
      const part=add(table,tag);
      part.setAttribute('role','rowgroup');
      return part;
    };
    function tr(part){
      const line=add(part,'tr');
      line.setAttribute('role','row');
      return line;
    }
    const headings=tr(group('thead'));
    for(const title of ['Inputs',...periods,'Inspect']){
      const col=add(headings,'th','',title);
      col.scope='col';
      col.setAttribute('role','columnheader');
    }
    const body=group('tbody');
    const controls=rows.map(row=>{
      const line=tr(body);
      const label=add(line,'th','bsSetting');
      label.scope='row';
      label.setAttribute('role','rowheader');
      add(label,'strong','',setName(row));
      for(const [key,value] of row.inputs){
        const field=add(label,'span','bsField',key+' ');
        add(field,'b','',value);
      }
      row.results.forEach((value,i)=>{
        const cell=add(line,'td','bsResult');
        cell.setAttribute('role','cell');
        add(cell,'span','bsMobile',periods[i]).setAttribute('aria-hidden','true');
        add(cell,'strong','bsNet '+tone(value),netText(value));
        stats(add(cell,'div','bsStats'),value);
        if(row===(i?maximum:winner)){
          add(cell,'span',i?'bsMax':'bsWinner',i?'Hindsight max':'Training winner');
          if(ties[i]>1)add(cell,'span','bsTies',ties[i]+' tied on net');
        }
        const base=winner?.results[i];
        if(row!==winner&&value.trades&&base?.trades){
          const difference=add(cell,'span','bsDiff',money(value.cents-base.cents)+' ');
          add(difference,'span','','vs set '+(winner.index+1));
        }
      });
      const action=add(line,'td','bsAction');
      action.setAttribute('role','cell');
      const b=add(action,'button','bsInspect','Inspect');
      b.type='button';
      b.setAttribute('aria-label','Inspect '+setName(row)+', '+row.inputs.map(a=>a.join(' ')).join(', '));
      b.addEventListener('click',()=>{
        if(select(row.index)&&typeof onPick==='function')onPick(row.index);
      },{signal:events.signal});
      return {b,line};
    });

    function show(row){
      for(const [i,{b,line}] of controls.entries()){
        const active=i===row?.index;
        line.classList.toggle('bsSelected',active);
        b.setAttribute('aria-pressed',String(active));
      }
      const leaderLabel=winner?'Training winner · '+setName(winner):'No training fills';
      viewing.textContent=row&&row!==winner?'Inspecting set '+(row.index+1)+' · '+
        (winner?setName(winner)+' won training':leaderLabel):leaderLabel;
      inputs.textContent=row?row.inputs.map(a=>a.join(' ')).join(' · '):'Inspect any recorded setting.';
      totals.forEach(({net,details},i)=>{
        const value=row?.results[i];
        net.textContent=value?netText(value):'—';
        net.className='bsSum '+(value?tone(value):'bsIdle');
        stats(details,value);
      });
    }
    function select(index){
      if(events.signal.aborted||panel.parentNode!==root||!Number.isInteger(index)||index<0||index>=rows.length)return false;
      show(rows[index]);
      return true;
    }
    show(winner);
    return {select,destroy};
  }
  global.BenchSelection=Object.freeze({mount});
})(window);
;
// Only the public, validated projection can populate the interactive sections.
(() => {
  'use strict';
  const page = document.querySelector('main[data-benchmark]');
  if (!page) return;
  const historyTool = page.querySelector('[data-history]');
  const settings = page.querySelector('[data-settings]');
  const followup = page.querySelector('[data-august]');
  const heading = page.querySelector('h1');
  window.GoldIdentity?.mark(heading,Number(page.dataset.source)||null,page.dataset.benchmark,heading.textContent);
  if (!historyTool && !settings && !followup) return;
  const lifetime = new AbortController();
  const cleanups = [];
  function listen(node, type, fn) {
    node.addEventListener(type, fn, {signal:lifetime.signal});
  }
  listen(window, 'pagehide', event => {
    if (event.persisted) return;
    lifetime.abort();
    for (const cleanup of cleanups) cleanup();
  });

  // The monthly history can arrive after the grid. A reload can also
  // restore an older scroll offset. Stop aligning as soon as the reader
  // interacts, leaves this entry or closes the map.
  const initial = settings && location.hash;
  const landing = new AbortController();
  if (settings && initial.startsWith('#set=')) {
    for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange', 'pagehide']) {
      window.addEventListener(name, () => landing.abort(), {passive:true, signal:landing.signal});
    }
  }
  async function alignSelection(signal) {
    const loaded = document.readyState === 'complete' || new Promise(resolve =>
      window.addEventListener('pageshow', resolve, {once:true}));
    await Promise.all([loaded, document.fonts?.ready, window.GoldMonths?.whenReady?.()]);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (landing.signal.aborted || signal.aborted || location.hash !== initial) return;
      landing.abort();
      const field = settings.querySelector('.eaGrid select');
      if (!settings.open || !field?.getClientRects().length) return;
      const rect = field.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight)
        settings.scrollIntoView({block:'start', behavior:'instant'});
    }));
  }

  // The recorded grid uses zeros as placeholders when no trades filled.
  // Preserve the actual trade count and suppress unavailable cash, DD and deltas.
  function maskEmpty(map, byCell, cells) {
    const selected = cells.findIndex(b => b.getAttribute('aria-pressed') === 'true');
    const base = cells.findIndex(b => b.classList.contains('egReference'));
    const period = map.querySelector('.egTabs button').getAttribute('aria-pressed') === 'true' ? 1 : 2;
    const filled = (i, p) => byCell[i][p][2] > 0;
    map.querySelectorAll('.egResults').forEach((table, k) => {
      const a = filled(selected, k + 1), b = filled(base, k + 1);
      if (a && b) return;
      for (const row of Array.from(table.tBodies[0].rows).slice(0, 2)) {
        if (!a) row.querySelector('.egValue').textContent = '—';
        if (!b) row.querySelector('.egBase span').textContent = '—';
        row.querySelector('.egDiff span').textContent = '—';
      }
    });
    cells.forEach((cell, i) => {
      if (filled(i, period)) return;
      cell.title = cell.title.replace(/\. Gain .+$/, '. No fills, 0 trades.');
      cell.setAttribute('aria-label', cell.textContent + ' · ' + cell.title);
    });
    if ((!filled(selected, period) || !filled(base, period)) &&
        map.querySelector('.egTools select').selectedIndex !== 2) {
      map.querySelector('.egSnapshot > div:last-child strong').textContent = '—';
      map.querySelector('[role=status]').textContent = cells[selected].title + ' Change unavailable.';
    }
  }

  // Only a verified public detail page can opt in. Bind cell numbers to the
  // exact published axes and results so a changed grid cannot reuse a pin.
  async function comparisonEntry(bot) {
    const path = '/experts/mt5/benchmarks/' + bot.id.toLowerCase() + '/';
    if (location.pathname !== path) return () => ({});
    try {
      const bytes = new TextEncoder().encode(JSON.stringify([bot.source, bot.grid]));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const revision = btoa(String.fromCharCode(...new Uint8Array(digest)));
      return function read() {
        const size = bot.grid.rows.length;
        const index = (n, limit) => Number.isInteger(n) && n >= 0 && n < limit;
        const s = history.state?.gbBenchmark;
        let saved = s?.v === 1 && s.id === bot.id && s.revision === revision &&
          Object.getPrototypeOf(s) === Object.prototype && Object.keys(s).length === 9 &&
          typeof s.open === 'boolean' && typeof s.map === 'boolean' &&
          index(s.selected, size) && index(s.base, size) &&
          index(s.period, 2) && index(s.metric, 3) ? s : null;
        if (location.hash.startsWith('#set=')) {
          const match = /^#set=(B[0-9]{3})\.(0|[1-9]\d?)\.(0|[1-9]\d?)\.([01])\.([012])\.([A-Za-z0-9+/]{20})$/.exec(location.hash);
          const notice = page.querySelector('.bmAlert');
          if (match && match[1] === bot.id && match[6] === revision.slice(0,20) &&
              index(Number(match[2]),size) && index(Number(match[3]),size)) {
            saved ??= {selected:Number(match[2]), base:Number(match[3]), period:Number(match[4]),
              metric:Number(match[5]), map:true, open:true, incoming:true};
            notice.textContent = 'Your selection and reference are in the settings map below.';
            notice.hidden = false;
          } else {
            saved = null;
            notice.textContent = 'This settings link is invalid or out of date. The original test is shown.';
            notice.hidden = false;
          }
        }
        function save({selected, base, period, metric}, map) {
          try {
            const entry = history.state;
            if (location.pathname !== path || (entry !== null && Object.getPrototypeOf(entry) !== Object.prototype)) return;
            const next = {v:1, id:bot.id, revision, selected, base, period, metric, map, open:settings.open};
            if (Object.keys(next).every(k => next[k] === entry?.gbBenchmark?.[k])) return;
            history.replaceState({...entry, gbBenchmark:next}, '');
          } catch { /* Navigation state may be unavailable. The comparison still works. */ }
        }
        return {saved, save};
      };
    } catch { return () => ({}); }
  }

  function comparisons(bot, {saved, save}, controller) {
    const {signal} = controller;
    const listen = (node, type, fn) => node.addEventListener(type, fn, {signal});
    settings.hidden = true;
    settings.open = false;
    const map = page.querySelector('#bmMap');
    const table = page.querySelector('#bmTable');
    const switches = settings.querySelectorAll('.bmSwitch button');
    const rows = bot.grid.rows;
    const pick = Number(settings.dataset.pick);
    const position = coords => coords.reduce((n, k) => n * 3 + k, 0);
    // EAGrid presents coordinates in map order, while BenchSelection uses source indices.
    const byCell = [], indices = [];
    rows.forEach((row, i) => {
      const n = position(row[0]);
      byCell[n] = row;
      indices[n] = i;
    });
    const cells = () => Array.from(map.querySelectorAll('.egMap button'));
    let current, inspected = false;
    function remember() {
      if (inspected && current && !settings.hidden) save?.(current, !map.hidden);
    }
    function view(showMap) {
      map.hidden = !showMap;
      table.hidden = showMap;
      settings.querySelector('.bmGuide').hidden = showMap;
      switches[0].setAttribute('aria-pressed', String(!showMap));
      switches[1].setAttribute('aria-pressed', String(showMap));
      if (showMap) {
        inspected = true;
        const index = cells().findIndex(b => b.getAttribute('aria-pressed') === 'true');
        selection.select(indices[index]);
      }
      remember();
    }
    const selection = window.BenchSelection.mount(table, bot.grid, index => {
      // Selecting the existing cell keeps a visitor's pin, period and metric intact.
      const cell = cells()[position(rows[index][0])];
      cell.click();
      view(true);
      cell.focus();
    });
    signal.addEventListener('abort', selection.destroy, {once:true});
    const cleanup = window.EAGrid.mount(map, bot, {
      coords:saved ? byCell[saved.selected][0] : rows[pick]?.[0],
      comparison:saved,
      onComparison:state => {
        current = state;
        if (!map.hidden) remember();
      },
      onChange:coords => selection.select(indices[position(coords)])
    });
    signal.addEventListener('abort', cleanup, {once:true});
    if (cells().length !== rows.length || table.querySelectorAll('.bsInspect').length !== rows.length) {
      throw Error('Unsupported settings');
    }
    const note = map.querySelector('.egNote');
    note.textContent = 'Historical MT5 model · XAUUSD · M5 · One-minute OHLC · $10,000 start. Dashes indicate no fills or an unavailable comparison.';
    if (rows.some(([, a, b]) => !a[2] || !b[2])) {
      const count = p => rows.filter(row => row[p][2]).length;
      map.querySelector('.egInsight').textContent =
        'Settings with fills · ' + count(1) + ' in training, ' + count(2) + ' in the later check.';
      const sync = () => maskEmpty(map, byCell, cells());
      sync();
      for (const type of ['click', 'change', 'keydown']) listen(map, type, sync);
    }
    if (!saved) view(false);
    if (saved) {
      inspected = true;
      settings.open = saved.open;
      selection.select(indices[saved.selected]);
      view(saved.map);
    }
    listen(settings, 'toggle', remember);
    listen(switches[0], 'click', () => view(false));
    listen(switches[1], 'click', () => view(true));
    settings.hidden = false;
  }

  function unavailable() {
    if (lifetime.signal.aborted) return;
    const notice = page.querySelector('.bmAlert');
    notice.textContent = 'Some interactive records could not load. The historical summaries above are still available.';
    notice.hidden = false;
  }

  async function load() {
    const response = await fetch('/listings.json', {
      credentials:'omit', mode:'same-origin', redirect:'error', signal:lifetime.signal
    });
    if (!response.ok) throw Error('Missing listings');
    const rows = await window.EAStudy.benchmark(await response.json());
    if (lifetime.signal.aborted) return;
    const bot = rows.find(row => row.id === page.dataset.benchmark);
    if (!bot || String(bot.source || '') !== page.dataset.source ||
        bot.name !== page.querySelector('h1').textContent) throw Error('Mismatched public record');
    for (const [tool, record, target, month] of [
      [historyTool,bot.march,'[data-player]','2026-03'],
      [followup,bot.august,'[data-followup]','2026-08']
    ]) {
      if (!tool) continue;
      try {
        const [net, , trades, balances] = record;
        if (!trades || balances[0] !== 1000000 || balances.at(-1) !== 1000000 + Math.round(net * 100)) {
          throw Error('Incomplete daily history');
        }
        cleanups.push(window.EABalance.mount(tool.querySelector(target), {
          name:bot.name, month, initialCents:1000000, balances
        }));
        tool.hidden = false;
      } catch { unavailable(); }
    }
    if (settings) {
      if (bot.grid?.rows.length !== Number(settings.dataset.count)) throw Error('Incomplete settings');
      const read = await comparisonEntry(bot);
      if (lifetime.signal.aborted) return;
      let controller, last;
      const notice = page.querySelector('.bmAlert');
      const original = notice.textContent, hidden = notice.hidden;
      function restore() {
        const hash = location.hash;
        if (hash === last) return;
        const fresh = last === undefined;
        const changed = fresh || [last, hash].some(h => h.startsWith('#set='));
        last = hash;
        if (!changed) return;
        controller?.abort();
        controller = new AbortController();
        notice.hidden = hidden;
        notice.textContent = original;
        const entry = read();
        comparisons(bot, entry, controller);
        for (const field of settings.querySelectorAll('input, select')) field.autocomplete = 'off';
        if (fresh && hash === initial && hash.startsWith('#set=') && entry.saved?.map) {
          if (!landing.signal.aborted && entry.saved.incoming)
            settings.scrollIntoView({block:'start', behavior:'instant'});
          alignSelection(controller.signal);
        } else if (entry.saved?.incoming) settings.scrollIntoView({block:'start'});
      }
      cleanups.push(() => controller?.abort());
      listen(window, 'hashchange', () => {
        try { restore(); } catch { controller?.abort(); unavailable(); }
      });
      restore();
    }
    for (const field of page.querySelectorAll('input, select')) field.autocomplete = 'off';
  }
  load().catch(unavailable);
})();
