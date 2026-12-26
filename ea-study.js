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
;((root)=>{
  'use strict';
  // pack.py stores zero-based coordinates, then training and check triples.
  // Axis insertion order is significant. The middle level is the initial input.
  const scales=[100,10000,1];
  const metrics=['Gain','Equity DD','Trades'];
  const periods=['Training','Check'];
  const ranges=['Oct 2025 – Mar 2026','Apr – May 2026'];
  const usd=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const dd=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:4});
  const count=new Intl.NumberFormat('en-US');
  const label=i=>i?'B':'A';
  const sign=v=>v<0?'−':v>0?'+':'';
  function format(v,i,delta=false){
    const number=[usd,dd,count][i].format(Math.abs(v)/scales[i]);
    return (delta||!i?sign(v):'')+(i===0?'$':'')+number+(i===1?(delta?' pp':'%'):'');
  }
  function short(v,i){
    const n=Math.abs(v)/scales[i];
    let text;
    if(n>=1000)text=Number((n/1000).toFixed(n<100000?1:0))+'k';
    else if(n>0&&n<0.01)text='<0.01';
    else text=String(Number(n.toFixed(n<10?2:n<100?1:0)));
    return (i===0?sign(v):'')+text;
  }

  function require(ok){if(!ok)throw Error('Invalid settings grid');}
  function triple(values){
    require(Array.isArray(values)&&values.length===3);
    return scales.map((scale,i)=>{
      const v=values[i],units=Math.round(v*scale);
      require(typeof v==='number'&&Number.isSafeInteger(units)&&Math.abs(units)<=Number.MAX_SAFE_INTEGER/2&&
        units/scale===v&&(!i||v>=0));
      return units;
    });
  }
  function read(grid){
    require(grid&&grid.axes&&typeof grid.axes==='object'&&!Array.isArray(grid.axes));
    const axes=Object.entries(grid.axes);
    require(axes.length===1||axes.length===2);
    for(const [name,levels] of axes){
      require(/^[A-Za-z_]\w{0,63}$/.test(name)&&Array.isArray(levels)&&levels.length===3);
      let prior=0;
      for(const value of levels){
        require(typeof value==='string'&&value.length<=24&&/^\d+(?:\.\d+)?$/.test(value)&&Number(value)>prior);
        prior=Number(value);
      }
    }
    const size=3**axes.length;
    require(Array.isArray(grid.rows)&&grid.rows.length===size);
    const rows=Array(size);
    for(const row of grid.rows){
      require(Array.isArray(row)&&row.length===3);
      const [coords,train,check]=row;
      require(Array.isArray(coords)&&coords.length===axes.length);
      let index=0;
      for(const k of coords){
        require(Number.isInteger(k)&&k>=0&&k<3);
        index=index*3+k;
      }
      require(!rows[index]);
      rows[index]={coords:[...coords],values:axes.map((a,i)=>a[1][coords[i]]),results:[triple(train),triple(check)]};
    }
    return {axes,rows};
  }

  function mount(host,bot,{coords,onChange}={}){
    const doc=host.ownerDocument;
    function add(parent,tag,cls,text){
      const el=doc.createElement(tag);
      if(cls)el.className=cls;
      if(text!=null)el.textContent=text;
      if(parent)parent.append(el);
      return el;
    }
    const card=add(null,'section','eaGrid');
    card.setAttribute('aria-label','Recorded settings');
    const events=new AbortController();
    const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
    function cleanup(){events.abort();card.remove();}
    function button(parent,text,fn){
      const b=add(parent,'button','',text);
      b.type='button';
      on(b,'click',fn);
      return b;
    }
    function group(parent,cls,name){
      const el=add(parent,'div',cls);
      el.setAttribute('role','group');
      el.setAttribute('aria-label',name);
      return el;
    }
    const head=add(card,'div','egHead');
    add(head,host.closest('.esItem')?'h4':'h2','egTitle','Recorded settings');
    host.replaceChildren(card);
    if(!bot?.grid){
      add(card,'p','egNote','No tested input combinations are recorded here. A single report cannot show how changing settings affected results.');
      return cleanup;
    }
    let grid;
    try{grid=read(bot.grid);}
    catch{
      add(card,'p','egNote','Settings unavailable. The recorded grid is incomplete or inconsistent, so no comparison is shown.');
      return cleanup;
    }
    const {axes,rows}=grid, two=axes.length===2;
    const initial=two?4:1;
    const restore=Array.isArray(coords)&&coords.length===axes.length&&
      coords.every(n=>Number.isInteger(n)&&n>=0&&n<=2);
    let selected=restore?coords.reduce((i,n)=>i*3+n,0):initial;
    let base=initial,period=1,metric=0;
    const values=i=>rows[i].values.map((v,k)=>label(k)+'\u00a0'+v).join(' · ');
    const describe=i=>rows[i].values.map((v,k)=>axes[k][0]+' '+v).join(', ');
    const full=(r,p)=>r.results[p].map((v,i)=>metrics[i]+' '+format(v,i)).join(', ');
    const distinct=periods.map((_,p)=>new Set(rows.map(r=>r.results[p].join('/'))).size);
    add(head,'span','egCount',rows.length+' combinations');
    if(bot.preset==='Locked')add(card,'p','esWarning','The OHLC grid starts at its center. This file does not identify which inputs were locked for the separate tick tests.');
    add(card,'p','egNote','Historical MT5 tester · XAUUSD.XB · M5 · 1-minute OHLC · $10,000 start. Choose inputs or select a cell.');
    const body=add(card,'div','egBody'),explore=add(body,'div','egExplore');
    const inputBox=group(explore,'egInputs','Recorded input values');
    const inputs=axes.map(([name,levels],i)=>{
      const field=add(inputBox,'label'),text=add(field,'span');
      add(text,'b','',label(i));
      const fieldName=add(text,'span');
      name.split(/(?<=[a-z])(?=[A-Z])|(?<=_)/).forEach((word,n)=>{
        if(n)add(fieldName,'wbr');
        fieldName.append(word);
      });
      const select=add(field,'select');
      select.setAttribute('aria-label',label(i)+' '+name);
      for(const [j,value] of levels.entries()){
        const opt=add(select,'option','',value+(j===1?' · initial':''));
        opt.value=value;
      }
      on(select,'change',()=>{
        if(select.selectedIndex<0)return;
        selectRow(inputs.reduce((n,el)=>n*3+el.selectedIndex,0));
      });
      return select;
    });

    const bar=add(explore,'div','egTools');
    const split=group(bar,'egTabs','Map period');
    const tabs=periods.map((text,p)=>button(split,text,()=>{period=p;render();}));
    const metricSelect=add(bar,'select');
    metricSelect.setAttribute('aria-label','Map metric');
    for(const text of ['Gain · USD','Equity DD · %','Trades'])add(metricSelect,'option','',text);
    on(metricSelect,'change',()=>{
      if(metricSelect.selectedIndex>=0){metric=metricSelect.selectedIndex;render();}
    });

    const map=add(explore,'table','egMap');
    const caption=add(map,'caption','egSr');
    const header=add(add(map,'thead'),'tr');
    if(two)add(header,'th','','A ↓ B →');
    for(const level of axes.at(-1)[1])add(header,'th','',level).scope='col';
    const tbody=add(map,'tbody'),cells=[];
    let line;
    rows.forEach((row,i)=>{
      if(i%3===0){
        line=add(tbody,'tr');
        if(two)add(line,'th','',row.values[0]).scope='row';
      }
      const cell=button(add(line,'td'),'',()=>selectRow(i));
      cells.push(cell);
      on(cell,'keydown',e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const col=i%3, step=two?3:1;
        const next={ArrowLeft:col?i-1:i,ArrowRight:col<2?i+1:i,
          ArrowUp:i-step,ArrowDown:i+step,
          Home:0,End:rows.length-1}[e.key];
        if(!Number.isInteger(next))return;
        e.preventDefault();
        if(!rows[next]||next===i)return;
        selectRow(next);
        cells[next].focus();
      });
    });
    const snapshot=add(explore,'div','egSnapshot');
    const reading=add(snapshot,'div'),change=add(snapshot,'div');
    const readingLabel=add(reading,'span'),readingValue=add(reading,'strong');
    const changeLabel=add(change,'span'),changeValue=add(change,'strong');
    const key=add(explore,'div','egKey');
    const marker=add(key,'span','egMarker');
    const empty=add(key,'span');
    add(key,'span','','Rounded cells');
    const sensitivity=add(explore,'p','egInsight');
    sensitivity.textContent=distinct.every(n=>n===1)?
      'Changing the inputs left gain, equity DD and trade count unchanged in both periods.':
      'Distinct results across these settings · '+distinct[0]+' in training, '+distinct[1]+' in the check.';

    const compare=add(body,'div','egCompare');
    const pairs=add(compare,'div','egPair');
    const active=add(pairs,'div'),anchor=add(pairs,'div');
    add(active,'span','','Selected');
    const activeValue=add(active,'strong'),baseLabel=add(anchor,'span'),baseValue=add(anchor,'strong');
    const actions=group(compare,'egActions','Comparison baseline');
    const pin=button(actions,'Pin selection',()=>{if(base!==selected){base=selected;render();}});
    const reset=button(actions,'Use initial',()=>{if(base!==initial){base=initial;render();}});
    reset.setAttribute('aria-label','Use initial inputs for comparison');
    add(compare,'p','egNote','Pin a combination, then select another to compare.');
    const tables=periods.map((name,p)=>{
      const table=add(compare,'table','egResults');
      const cap=add(table,'caption');
      add(cap,'strong','',name);
      add(cap,'span','',ranges[p]);
      const titles=add(add(table,'thead'),'tr');
      const th=['Metric','Selected','Initial','Change'].map(text=>add(titles,'th','',text));
      th.forEach(el=>{el.scope='col';});
      const body=add(table,'tbody');
      const cells=metrics.map(text=>{
        const row=add(body,'tr');
        add(row,'th','',text).scope='row';
        const a=add(row,'td','egValue'),b=add(row,'td','egBase'),d=add(row,'td','egDiff');
        return [a,add(b,'span'),add(d,'span')];
      });
      return {baseTitle:th[2],cells};
    });
    add(card,'p','egNote egFoot','Stronger colors show larger amounts. Change is selected minus initial or pinned. Equity drawdown (DD) changes are in percentage points (pp). These periods differ in length. No new test runs here.');
    const live=add(card,'div','egSr');
    live.setAttribute('role','status');
    live.setAttribute('aria-atomic','true');

    function selectRow(index){
      if(!rows[index])return;
      selected=index;
      render();
      onChange?.(inputs.map(el=>el.selectedIndex));
    }

    function difference(el,current,prior,k,p){
      el.textContent=format(current-prior,k,true);
      const active=rows[selected].results[p][2]&&rows[base].results[p][2];
      const direction=!active?0:k===0?current-prior:k===1?prior-current:0;
      el.dataset.direction=direction>0?'up':direction<0?'down':'flat';
    }

    function render(){
      const against=base===initial?'Initial':'Pinned';
      inputs.forEach((el,k)=>{el.selectedIndex=rows[selected].coords[k];});
      tabs.forEach((el,p)=>el.setAttribute('aria-pressed',String(period===p)));
      const max=Math.max(1,...rows.map(r=>Math.abs(r.results[period][metric])));
      caption.textContent=periods[period]+' '+metrics[metric]+'. '+(two?'A in rows, B in columns. ':'')+
        'Use arrow keys to select a combination.';
      cells.forEach((el,i)=>{
        const row=rows[i],data=row.results[period],value=data[metric],blank=!data[2]&&metric!==2;
        el.textContent=blank?'—':short(value,metric);
        el.tabIndex=i===selected?0:-1;
        el.setAttribute('aria-pressed',String(i===selected));
        el.className=(i===base?'egReference ':'')+(!value||blank?'egBlank':metric?'egBlue':value<0?'egLoss':'egGain');
        el.style.setProperty('--egLevel',String(blank?0:Math.sqrt(Math.abs(value)/max)));
        const desc=describe(i)+(i===initial?', initial':'')+(i===base&&base!==initial?', pinned':'')+
          '. '+periods[period]+'. '+full(row,period);
        el.setAttribute('aria-label',el.textContent+' · '+desc);
        el.title=desc;
      });
      marker.textContent=against;
      empty.textContent=metric===2?'0 = no trades':'— No trades';
      const point=rows[selected].results[period];
      readingLabel.textContent=periods[period]+' · '+metrics[metric];
      readingValue.textContent=!point[2]&&metric!==2?'No trades':format(point[metric],metric);
      changeLabel.textContent='vs '+against.toLowerCase();
      difference(changeValue,point[metric],rows[base].results[period][metric],metric,period);
      pin.setAttribute('aria-disabled',String(base===selected));
      reset.setAttribute('aria-disabled',String(base===initial));
      activeValue.textContent=values(selected);
      baseValue.textContent=values(base);
      baseLabel.textContent=against;
      tables.forEach(({baseTitle,cells},p)=>{
        baseTitle.textContent=against;
        cells.forEach(([a,b,d],k)=>{
          const current=rows[selected].results[p][k],prior=rows[base].results[p][k];
          a.textContent=format(current,k);
          b.textContent=format(prior,k);
          b.parentElement.dataset.label=against;
          difference(d,current,prior,k,p);
        });
      });
      live.textContent='Selected '+describe(selected)+'. '+readingLabel.textContent+' '+
        readingValue.textContent+'. Change '+changeValue.textContent+' versus '+against+' '+describe(base)+'.';
    }
    render();
    return cleanup;
  }
  root.EAGrid=Object.freeze({mount});
})(window);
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
  const verified=new WeakSet(), published=new WeakSet();
  async function benchmark(listings){
    const res=await fetch('/benchmarks.json',{credentials:'omit'});
    if(!res.ok)throw Error('Missing benchmark');
    const bytes=await res.arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!=='d45ef950f3321425a6b6f4e976f67cbe2c03ce388fa02f30d6c3177ab51a8add')throw Error('Benchmark changed');
    const rows=JSON.parse(new TextDecoder().decode(bytes));
    for(const r of rows)r.name=r.source?listings[r.source-1][0]:'MT5 test '+r.id;
    function freeze(o){
      if(o&&typeof o==='object'){Object.values(o).forEach(freeze);Object.freeze(o)}
    }
    freeze(rows);
    verified.add(rows);published.add(rows);return rows;
  }
  let active;
  const picked=new WeakMap();
  function show(records,{id,listing,changed,onPublicPick,onPublicClose}){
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
      if(builtIn)el(item,'a','Open test page →').href='/experts/mt5/benchmarks/'+bot.id.toLowerCase()+'/';
      el(item,'p','Build '+bot.id+' · '+(bot.preset?bot.preset+' inputs':'Inventory only')+' · '+bot.status+' in this benchmark');
      const months=el(item,'div','','esMonths');
      summary(months,'March 2026 · initial test',bot.march,bot.status);
      summary(months,'August 2026 · different feed',bot.august,'No follow-up');
      el(item,'p','Historical MT5 tick tests on XAUUSD.XB · M5 · separate $10,000 starts. August covered profitable March builds only. Fees and sizing vary. No live performance is established.');
      if(bot.march?.[2]&&bot.march[3]){
        const chart=el(item,'div','','esChart');
        clearChart=EABalance.mount(chart,{name:bot.name,month:'2026-03',initialCents:1000000,balances:bot.march[3]});
      }
      const grid=el(item,'div','','esGrid');
      const remember=coords=>{
        picked.set(bot,coords.slice());
        if(id===bot.id)changed?.(coords);
      };
      clearGrid=EAGrid.mount(grid,bot,{coords:picked.get(bot),onChange:remember});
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
  window.EAStudy=Object.freeze({read,benchmark,show,picked:bot=>picked.get(bot)?.slice(),remember:(bot,coords)=>picked.set(bot,coords.slice()),close:()=>active?.()});
})();
