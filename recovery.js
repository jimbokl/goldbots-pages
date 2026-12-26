if(self.H1_TAPE?.revision!=="412fec862f344a7b57d850bc"){
const notice=document.getElementById("rcLoad");
notice.textContent="The recorded history could not be verified. Reload to try again. ";
const link=document.createElement("a");link.href="/hourly/";link.textContent="View the recorded strategies";notice.append(link);
}else{
// H1 Account Lab v1. One cash unit is USD 0.0001. One volume unit is 0.001 lot.
(function (root) {
  'use strict';
  const HOUR = 3600000;
  const strategies = ['ema', 'rsi', 'channel', 'bands', 'regime'];
  const fields = ['deposit', 'mode', 'risk', 'step', 'fee'];

  function integer(value, low, high) {
    return Number.isSafeInteger(value) && value >= low && value <= high;
  }

  function cash(value) {
    if (!Number.isSafeInteger(value)) throw new RangeError('Cash arithmetic exceeds safe precision.');
    return value;
  }

  function account(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        Object.keys(input).length !== fields.length ||
        !fields.every(k => Object.prototype.hasOwnProperty.call(input, k))) {
      throw new TypeError('Expected deposit, mode, risk, step and fee.');
    }
    const {deposit, mode, risk, step, fee} = input;
    if (!integer(deposit, 100, 100000) || !['fixed', 'compound', 'cash'].includes(mode) ||
        ![1, 10].includes(step) || !integer(fee, 0, 500) ||
        !(mode === 'cash' ? integer(risk, 1, Math.min(200000, deposit*100)) : integer(risk, 10, 200))) {
      throw new RangeError('Account terms are outside the supported ranges.');
    }
    return {deposit, mode, risk, step, fee};
  }

  function budgetFor(terms, balance) {
    if (terms.mode === 'cash') return terms.risk*100;
    const basis = terms.mode === 'fixed' ? terms.deposit*10000 : Math.max(0, balance);
    // Split before multiplying so an otherwise safe balance cannot overflow at 200 bp.
    const remainder = basis % 10000;
    return (basis-remainder)/10000 * terms.risk + Math.floor(remainder*terms.risk/10000);
  }

  function validate(row, slug, previousEntry, index) {
    function invalid() {
      throw new RangeError('Invalid H1 evidence at row ' + (index + 1) + '.');
    }
    if (!Array.isArray(row) || row.length !== 7) invalid();
    const [due, entry, side, stop, t, gross, reason] = row;
    // A later decision can only be made once the previous entry hour has closed.
    if (!integer(due, 0, 8640000000000000) || due % HOUR || due <= previousEntry ||
        !integer(entry, due, 8640000000000000) || (side !== 1 && side !== -1) ||
        !Number.isSafeInteger(stop) || stop < 0) invalid();
    if (!stop || entry-due > 60000) {
      if (t !== null || gross !== null || reason !== (stop ? 'late' : 'invalid_stop')) invalid();
      return;
    }
    if (!integer(t, entry, 8640000000000000) || !Number.isSafeInteger(gross)) invalid();
    // The trigger order is fixed by the H1 rules, including adverse gaps and capped targets.
    const target = slug === 'rsi' || slug === 'bands' ? null : stop + Math.ceil(stop/2);
    if (gross <= -stop) {
      if (reason !== 'stop') invalid();
    } else if (target !== null && gross >= target) {
      if (reason !== 'target' || gross !== target) invalid();
    } else if (t-entry >= 24*HOUR) {
      if (reason !== 'time') invalid();
    } else if (reason === 'signal') {
      if (slug === 'channel' || slug === 'regime' || t < due+HOUR) invalid();
    } else if (reason !== 'archive') invalid();
  }

  function simulate(slug, rows, input) {
    if (!strategies.includes(slug) || !Array.isArray(rows)) throw new TypeError('Unknown H1 book.');
    const terms = account(input);
    const initial = terms.deposit*10000;
    const counts = {}, trades = [], decisions = [];
    let balance = initial, peak = initial, closed = 0, fees = 0;
    let pending = null, previousEntry = -1, lastObserved = -1, archive = null;

    function settle() {
      const {due, entry, t, side, qty, planned, gross, reason} = pending;
      const charge = qty*terms.fee;
      const net = cash(cash(qty*gross) - charge);
      balance = cash(balance + net);
      fees = cash(fees + charge);
      peak = Math.max(peak, balance);
      closed = Math.max(closed, cash(peak-balance)/peak*100);
      trades.push({due, entry, t, side, qty, planned, net, fees:charge, reason, balance});
      pending = null;
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      validate(row, slug, previousEntry, i);
      const [due, entry, side, stop, t, gross, exit] = row;
      previousEntry = entry;
      lastObserved = Math.max(lastObserved, t === null ? entry : t);
      if (exit === 'archive' && archive === null) archive = t;
      if (archive !== null && (lastObserved > archive || (exit === 'archive' && t !== archive))) {
        throw new RangeError('Inconsistent end of H1 archive.');
      }

      // Entry is considered before an exit on the same observation. No future
      // settlement may affect a decision, even one whose own stop is invalid.
      if (pending && pending.t < entry) settle();
      const budget = pending ? null : budgetFor(terms, balance);
      const minimum = stop ? cash((stop + terms.fee)*terms.step) : null;
      let reason, trade = null;
      if (!stop) reason = 'invalid_stop';
      else if (pending) reason = 'occupied';
      else if (exit === 'late') reason = 'late';
      else if (balance <= 0) reason = 'cash';
      else {
        const qty = Math.min(1000, Math.floor(budget/minimum)*terms.step);
        const planned = cash(qty*(stop + terms.fee));
        if (!qty) reason = 'minimum';
        else if (planned > balance) reason = 'cash';
        else {
          reason = 'filled';
          trade = trades.length + 1;
          pending = {due, entry, t, side, qty, planned, gross, reason:exit};
        }
      }
      counts[reason] = (counts[reason] || 0) + 1;
      decisions.push({due, entry, side, reason, budget, minimum, trade});
    }
    if (pending) settle();
    return {slug, terms, net:cash(balance-initial), fees, closed:trades.length ? closed : null,
            counts, trades, decisions};
  }

  root.H1Model = Object.freeze({simulate});
})(window);
;
// Post-loss sizing on the public H1 tape. Milli-lots and $0.0001, integer arithmetic.
(function(root){
  'use strict';
  function run(tape,terms){
    const {slug,deposit,base,mult,levels,fee,step,period}=terms;
    const valid=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
    if(!valid(base,1,100)||!valid(mult,10,50)||!valid(levels,1,10)||
        base%step!==0||!['early','later','full'].includes(period))throw RangeError('Check the multiplier, base lot and step.');
    const book=tape.books[slug];
    // This also validates every tuple, including skipped and out-of-period quotes.
    root.H1Model.simulate(slug,book,{deposit,mode:'fixed',risk:50,step,fee});
    const july=Date.UTC(2026,6,1),start=july-72*3600000;
    const ladder=Array.from({length:levels+1},(_,i)=>{
      const power=BigInt(i);
      return Math.min(1000,step*Number(BigInt(base/step)*BigInt(mult)**power/10n**power));
    });
    let balance=deposit*10000,peak=balance,dd=null,bust=null,fees=0,max=0;
    let previous=-1,level=0,skipped=0,low=balance;
    const trades=[];
    for(const [due,entry,side,stop,t,gross,reason] of book){
      if(period==='early'&&due>=start||period==='later'&&due<july)continue;
      if(period==='early'&&t>=july)throw RangeError('Settlement crosses the reset.');
      if(bust)break;
      // A simultaneous exit cannot fund another entry on the same observation.
      if(previous>=entry||!stop||t===null){skipped++;continue}
      const qty=ladder[level],charge=qty*fee,net=qty*gross-charge;
      balance+=net;
      if(![charge,net,balance].every(Number.isSafeInteger))throw RangeError('Cash overflow');
      previous=t;
      max=Math.max(max,qty);
      fees+=charge;
      peak=Math.max(peak,balance);
      low=Math.min(low,balance);
      const dip=(peak-balance)*100/peak;
      dd=Math.max(dd||0,dip);
      trades.push({due,entry,t,side,reason,level,qty,charge,net,balance,dip});
      if(balance<=0)bust=trades.length;
      level=net<0&&level<levels?level+1:0;
    }
    return {terms:{...terms},trades,fees,skipped,ladder,max,dd,low,bust,end:balance,net:balance-deposit*10000};
  }
  root.Recovery=Object.freeze({run});
})(window);
;
;(() => {
  'use strict';
  const $ = id => document.getElementById('rc'+id);
  const tape = window.H1_TAPE;
  const version = 'martingale-v1';
  const defaults = {slug:'bands',deposit:1000,base:1,mult:30,levels:6,fee:70,step:1,period:'full'};
  const windows = {full:'Jan – Nov',early:'Jan 1 – Jun 27',later:'Jul 1 – Nov 30'};
  const formatter = n => new Intl.NumberFormat('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
  const short = formatter(2),exact = formatter(4);
  const usd = (v,fmt=exact) => (v<0?'−':'')+'$'+fmt.format(Math.abs(v)/10000);
  const signed = (v,fmt) => (v>0?'+':'')+usd(v,fmt);
  const color = v => v<0?'rcLoss':v>0?'rcGain':'';
  const lot = n => (n/1000).toFixed(3);
  const factor = n => (n/10).toFixed(1)+'×';
  const percent = n => n==null?'—':n.toFixed(2)+'%';
  const stamp = t => new Date(t).toISOString().slice(0,23).replace('T',' ');
  const side = row => row.side===1?'Buy':'Sell';
  const simulate = t => Recovery.run(tape,t);
  let current, trials, selected, target, first, period, sweepKey, change=0;

  // Links identify both the recorded outcomes and the post-loss sizing rule.
  function link(t,n){
    return '#'+new URLSearchParams({model:version,h1:tape.revision,bot:t.slug,
      deposit:t.deposit,base:t.base,mult:t.mult,levels:t.levels,fee:t.fee,step:t.step,period:t.period,close:n});
  }
  function parse(hash){
    if(!hash)return {t:{...defaults}};
    if(hash.length>280)throw Error();
    const params=new URLSearchParams(hash.slice(1)),slug=params.get('bot');
    if(!Object.hasOwn(tape.books,slug))throw Error();
    if(hash==='#bot='+slug)return {t:{...defaults,slug}};
    const t={...defaults,slug,period:params.get('period')};
    for(const k of ['deposit','base','mult','levels','fee','step'])t[k]=Number(params.get(k));
    const n=Number(params.get('close'));
    if(!Number.isInteger(n)||n<1||hash!==link(t,n)||n>simulate(t).trades.length)throw Error();
    return {t,n};
  }
  function message(text=''){
    $('Message').textContent=text;
    $('Manual').hidden=true;
    $('FileStatus').textContent='';
    change++;
  }
  function focus(id){
    $(id).focus({preventScroll:true});
    $(id).scrollIntoView({block:'start'});
  }
  function ready(ok){
    $('Review').hidden=$('Visual').hidden=$('Share').disabled=$('Save').disabled=!ok;
    $('Ladder').hidden=!ok;
  }
  function load(){
    message();
    $('Load').hidden=true;
    $('Actions').hidden=false;
    try{
      const {t,n}=parse(location.hash);
      apply(t,n);
    }catch{
      $('Tool').hidden=true;
      ready(false);
      message('This replay link is incomplete or belongs to a different version. Reset to start a new test.');
    }
  }
  function apply(t,n){
    $('Bot').value=t.slug;
    $('Mult').value=t.mult;
    $('Deposit').value=t.deposit;
    $('Base').value=lot(t.base);
    $('Step').value=t.step;
    $('Levels').value=t.levels;
    $('Fee').value=(t.fee/10).toFixed(2);
    $('Name').value='';
    clearErrors();
    $('Tool').hidden=false;
    render(t,n);
  }
  function clearErrors(){
    $('Error').textContent='';
    $('Settings').querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));
  }
  function readNumber(id,decimals,min,max,error){
    const value=$(id).value.trim();
    const parts=value.split('.');
    const result=Number((parts[0]||'0')+(parts[1]||'').slice(0,decimals).padEnd(decimals,'0'));
    if(!/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(value)||
       /[1-9]/.test((parts[1]||'').slice(decimals))||result<min||result>max){
      $(id).setAttribute('aria-invalid','true');
      throw Error(error);
    }
    return result;
  }
  function edit(){
    clearErrors();
    message();
    let t;
    try{
      t={slug:$('Bot').value,mult:Number($('Mult').value),period,step:Number($('Step').value),
        deposit:readNumber('Deposit',0,100,100000,'Use whole dollars from $100 to $100,000.'),
        base:readNumber('Base',3,1,100,'Base lot must be 0.001 to 0.100 in steps of 0.001.'),
        levels:readNumber('Levels',0,1,10,'Choose 1 to 10 whole loss levels.'),
        fee:readNumber('Fee',1,0,500,'Fee must be $0 to $50 per lot in $0.10 steps.')};
      if(t.base%t.step){
        $('Base').setAttribute('aria-invalid','true');
        throw Error('Base lot must be a multiple of '+lot(t.step)+'.');
      }
    }catch(error){
      ready(false);
      $('Config').open=true;
      $('Error').textContent=error.message;
      $('Terms').textContent='Fix the account settings to run the test.';
      return;
    }
    render(t);
  }

  function render(t,n){
    t={...defaults,...t};
    const key=[t.slug,t.deposit,t.base,t.levels,t.fee,t.step,t.period].join('/');
    if(key!==sweepKey){
      trials=Array.from({length:41},(_,i)=>simulate({...t,mult:10+i}));
      first=trials.find(x=>x.bust);
      sweepKey=key;
    }
    current=trials[t.mult-10];
    period=t.period;
    const r=current, fixed=trials[0], count=r.trades.length;
    target=r.bust||r.trades.findIndex(row=>row.dip===r.dd)+1;
    const label=factor(t.mult);
    ready(true);
    $('Mult').value=t.mult;
    $('Mult').setAttribute('aria-valuetext',label);
    $('Factor').textContent=label;
    for(const b of $('Quick').children)b.setAttribute('aria-pressed',+b.dataset.mult===t.mult);
    $('Terms').textContent=usd(t.deposit*10000,short)+' · '+lot(t.base)+' base lot · '+t.levels+' levels · '+lot(t.step)+' step · '+usd(t.fee*1000,short)+'/lot';
    $('Period').textContent=windows[period]+' 2026';
    $('Stats').innerHTML=stat('End balance',usd(r.end,short),r.bust?'rcLoss':'')+
      stat('Net after fees',signed(r.net,short),color(r.net))+stat('Max drawdown',percent(r.dd),'rcLoss')+
      stat('Peak lots',lot(r.max));
    $('Active').textContent=label+' · '+count+' closes';
    $('Fixed').textContent='1× fixed · '+fixed.trades.length+' closes · '+signed(fixed.net,short)+' net · '+percent(fixed.dd)+' drawdown'+
      (count<fixed.trades.length?' (line through #'+count+')':'');
    $('Outcome').className=r.bust?'rcLoss':'';
    $('Outcome').textContent=r.bust?'Cash exhausted on close '+r.bust+' · '+usd(r.end):'Lowest balance '+usd(r.low);
    $('Jump').textContent=r.bust?'Jump to failure':'Worst drawdown · #'+target;
    $('Trade').max=$('Index').max=count;
    $('Name').placeholder=$('Bot').selectedOptions[0].text+' '+label+' · '+windows[period];
    $('Ladder').textContent='Lots after successive losses · '+r.ladder.map(lot).join(' → ')+'.';
    $('Totals').textContent=count+' closes · '+r.skipped+' signals skipped before the end of this run · '+usd(r.fees)+' in fees · '+signed(r.net)+' net · '+usd(r.end)+' ending balance.';
    $('Candidate').textContent=label+' · '+percent(r.dd)+' drawdown · '+signed(r.net)+' net';
    $('Count').textContent=trials.filter(x=>x.bust).length+' of 41 ran out of cash';
    $('Fail').hidden=!first;
    if(first)$('Fail').textContent='First failure · '+factor(first.terms.mult);
    if($('Grid').open)grid();
    if($('Book').open)ledger();
    for(const b of $('Windows').children){
      const p=b.dataset.period;
      const run=p===period?r:simulate({...t,period:p});
      b.setAttribute('aria-pressed',p===period);
      b.innerHTML='<b>'+windows[p]+'</b><span>'+signed(run.net)+' net</span><span>'+percent(run.dd)+' drawdown</span><span>'+
        (run.bust?'Cash exhausted on #'+run.bust:run.trades.length+' closes')+'</span>';
    }
    sweep();
    select(n||target);
  }
  function stat(name,value,cls=''){
    return '<span>'+name+'<strong class="'+cls+'">'+value+'</strong></span>';
  }
  function select(n){
    const r=current,row=r.trades[n-1];
    if(!row)return;
    selected=n;
    message();
    const before=row.balance-row.net;
    const fixed=trials[0].trades[n-1];
    const comparison=!fixed?'The fixed run ended before this close.':
      'Fixed lots at #'+n+' · '+usd(fixed.balance)+' balance · '+signed(row.balance-fixed.balance)+' difference.';
    $('Trade').value=$('Index').value=n;
    $('Trade').setAttribute('aria-valuetext','Close '+n+' of '+r.trades.length);
    $('Prev').disabled=n===1;
    $('Next').disabled=n===r.trades.length;
    $('Ticket').innerHTML='<div class="rcLine"><b>#'+n+' of '+r.trades.length+' · '+side(row)+' '+lot(row.qty)+' lot · '+row.reason+
      '</b><strong class="'+color(row.net)+'">'+signed(row.net)+' net</strong></div>'+
      '<p>'+stamp(row.t)+' UTC · Level '+row.level+' of '+r.terms.levels+' · '+percent(row.dip)+' drawdown</p>'+
      '<p>'+usd(before)+' before · '+signed(row.net+row.charge)+' gross − '+usd(row.charge)+' fee → <b>'+usd(row.balance)+'</b></p>'+
      '<p>'+why(row,n)+'</p>'+(r.terms.mult!==10?'<p>'+comparison+'</p>':'');
    if($('Book').open){
      const old=$('Ledger').querySelector('[aria-pressed=true]');
      if(old)old.setAttribute('aria-pressed','false');
      $('Ledger').querySelector('[data-close="'+n+'"]').setAttribute('aria-pressed','true');
    }
    chart();
    history.replaceState(null,'',link(r.terms,n));
  }
  function why(row,n){
    const r=current,last=r.trades[n-2];
    let cause=!last?'First position at base size.':row.level
      ? 'Previous loss '+usd(-last.net)+' raised the level from '+last.level+' to '+row.level+'.'
      : last.net<0?'Final level reached. Size reset to base.':'Previous close was flat or positive. Size reset to base.';
    if(n===r.bust)cause+=' Cash exhausted. No further entries.';
    return cause;
  }
  function grid(){
    $('Rows').innerHTML=trials.map(r=>'<tr><th><button data-mult="'+r.terms.mult+'" aria-pressed="'+(r===current)+'">'+
      factor(r.terms.mult)+'</button></th><td>'+percent(r.dd)+'</td><td>'+signed(r.net)+'</td><td>'+lot(r.max)+
      '</td><td>'+r.trades.length+'</td><td>'+(r.bust?'#'+r.bust:'No')+'</td></tr>').join('');
  }
  function ledger(){
    $('Ledger').innerHTML=current.trades.map((row,i)=>'<tr><th><button data-close="'+(i+1)+'" aria-pressed="false">#'+(i+1)+
      '</button></th><td>'+[side(row),stamp(row.entry),stamp(row.t),row.reason,row.level,lot(row.qty),signed(row.net+row.charge),
        usd(row.charge),signed(row.net),usd(row.balance),percent(row.dip)].join('</td><td>')+'</td></tr>').join('');
    if(selected&&selected<=current.trades.length)$('Ledger').querySelector('[data-close="'+selected+'"]').setAttribute('aria-pressed','true');
  }
  // Integer close numbers on the x-axis. A stopped line ends at its last close.
  function text(x,y,value,anchor='middle'){
    return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+value+'</text>';
  }
  function line(x,y,x2,y2,stroke='#344051'){
    return '<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+stroke+'"/>';
  }
  function chart(){
    const svg=$('Chart'), width=svg.clientWidth-15, height=svg.clientHeight-27, left=75;
    if(width<100)return;
    const r=current, n=r.trades.length;
    const balances=run=>[r.terms.deposit*10000,...run.trades.slice(0,n).map(x=>x.balance)];
    const main=balances(r),fixed=balances(trials[0]),low=Math.min(...main,...fixed),high=Math.max(...main,...fixed);
    const range=Math.max(1,high-low),x=i=>left+(width-left)*i/n,y=v=>height-(height-14)*(v-low)/range;
    const path=series=>'M'+left+' '+y(series[0])+series.slice(1).map((v,i)=>'H'+x(i+1)+'V'+y(v)).join('');
    const axis=new Intl.NumberFormat('en-US',{notation:range<1000000?'standard':'compact',maximumFractionDigits:2});
    const px=x(selected),py=y(main[selected]),d=path(main);
    let s='<defs><linearGradient id="rcWash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffca53" stop-opacity=".2"/><stop offset="1" stop-color="#ffca53" stop-opacity=".01"/></linearGradient></defs>';
    for(let i=0;i<5;i++){
      const v=low+range*i/4;
      s+=line(left,y(v),width,y(v))+text(left-8,y(v)+5,'$'+axis.format(v/10000),'end');
    }
    const ticks=width<460?3:5;
    for(let i=0;i<=ticks;i++){
      const k=Math.round(n*i/ticks);
      s+=text(x(k),height+21,k);
    }
    if(low<0)s+=line(left,y(0),width,y(0),'#ff9b94');
    s+='<path d="'+d+'V'+height+'H'+left+'Z" fill="url(#rcWash)"/>'+
      '<path d="'+d+'" stroke="#ffca53" stroke-width="2" fill="none"/>'+
      '<path d="'+path(fixed)+'" stroke="#53e4fa" stroke-width="1.8" stroke-dasharray="6 4" fill="none"/>'+
      line(px,6,px,height,'#f6f7fa')+'<circle cx="'+px+'" cy="'+py+'" r="5" stroke="#fff" stroke-width="2" fill="'+
      (selected===r.bust?'#ec514c':'#af7601')+'"/>';
    svg.innerHTML=s;
    svg.setAttribute('aria-label','Balance after each close through #'+n+'. Selected #'+selected+' at '+usd(main[selected])+'. Fixed lots shown through #'+(fixed.length-1)+'.');
    svg.onclick=e=>select(Math.max(1,Math.min(n,Math.round((e.clientX-svg.getBoundingClientRect().left-left)*n/(width-left)))));
  }
  function sweep(){
    const svg=$('Sweep'),w=svg.clientWidth,h=svg.clientHeight-26,left=60;
    if(w<100)return;
    const step=(w-left-12)/41;
    const max=Math.max(1,...trials.map(r=>r.dd)),y=v=>h-(h-25)*v/max;
    let s='';
    for(let i=0;i<=2;i++){
      const val=max*i/2;
      s+=line(left,y(val),w,y(val))+text(left-5,y(val)+4,Math.round(val)+'%','end');
    }
    trials.forEach((r,i)=>{
      const x=left+i*step,mid=x+step/2,top=y(r.dd);
      const label=factor(r.terms.mult)+' · '+percent(r.dd)+(r.bust?' · Failure on #'+r.bust:'');
      if(r===current)s+=line(mid,3,mid,h,'#ffca53');
      s+='<rect x="'+(x+0.5)+'" width="'+(step-1)+'" y="'+top+'" height="'+Math.max(1,h-top)+'" fill="'+
        (r===current?'#ffca53':r.bust?'#ff9b94':'#67bdce')+'"><title>'+label+'</title></rect>';
      if(r.bust){
        const size=Math.min(step*.36,4);
        s+=line(mid-size,top-5,mid+size,top-5-size*2,'#ff9b94')+line(mid-size,top-5-size*2,mid+size,top-5,'#ff9b94');
      }
      if(!(i%10))s+=text(mid,h+20,(r.terms.mult/10)+'×');
    });
    svg.innerHTML=s;
    svg.onclick=e=>{
      const i=Math.floor((e.clientX-svg.getBoundingClientRect().left-left)/step);
      if(trials[i])choose(trials[i].terms);
    };
  }
  function choose(t){
    render(t);
    focus('Title');
  }

  function report(name,r,n){
    return {model:version,revision:tape.revision,name,replay:link(r.terms,n),
      units:{cash:'0.0001 USD',deposit:'USD',fee:'0.10 USD per lot',volume:'0.001 lot',mult:'0.1x',time:'UTC epoch milliseconds'},
      run:r};
  }
  function download(){
    const name=$('Name').value.trim()||$('Name').placeholder;
    const data=JSON.stringify(report(name,current,selected),null,2);
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;
    a.download='GoldBots-'+name.replace(/[^a-zA-Z0-9._-]+/g,'-')+'.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
    $('FileStatus').textContent='Download requested for “'+name+'”.';
  }
  async function reopen(){
    const file=$('File').files[0];
    if(!file)return;
    $('File').value='';
    const token=++change;
    try{
      if(file.size>512*1024)throw Error();
      const raw=await file.text();
      if(change!==token)return;
      const data=JSON.parse(raw);
      if(typeof data.name!=='string'||!data.name.trim()||data.name.length>64||typeof data.replay!=='string')throw Error();
      const {t,n}=parse(data.replay);
      if(!n||JSON.stringify(data)!==JSON.stringify(report(data.name,simulate(t),n)))throw Error();
      apply(t,n);
      $('Name').value=data.name;
      message('Reopened “'+data.name+'”. All '+current.trades.length+' closes match this historical replay.');
      focus('Title');
    }catch{
      if(change===token)$('FileStatus').textContent='Could not match this file. Choose an original Martingale JSON up to 512 KiB. Your current run is unchanged.';
    }
  }
  async function copy(){
    const url=location.origin+location.pathname+link(current.terms,selected);
    const token=change;
    try{
      await navigator.clipboard.writeText(url);
      if(token===change)message('Copied the settings and close #'+selected+'.');
    }catch{
      if(token!==change)return;
      message('Copy the selected link to reopen this close.');
      $('Manual').value=url;
      $('Manual').hidden=false;
      $('Manual').select();
    }
  }

  $('Config').open=!matchMedia('(max-width:780px)').matches;
  $('Windows').innerHTML=Object.keys(windows).map(p=>'<button data-period="'+p+'"></button>').join('');
  $('Windows').onclick=e=>{const b=e.target.closest('button');if(b)choose({...current.terms,period:b.dataset.period});};
  $('Settings').oninput=edit;
  $('Quick').onclick=e=>{if(e.target.dataset.mult){$('Mult').value=e.target.dataset.mult;edit();}};
  $('Jump').onclick=()=>select(target);
  $('Fail').onclick=()=>choose(first.terms);
  $('Prev').onclick=()=>select(selected-1);
  $('Next').onclick=()=>select(selected+1);
  $('Trade').oninput=e=>select(+e.target.value);
  $('Index').onchange=e=>{select(+e.target.value);e.target.value=selected;};
  $('Index').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
  $('Rows').onclick=e=>{if(e.target.dataset.mult)choose({...current.terms,mult:+e.target.dataset.mult});};
  $('Ledger').onclick=e=>{if(e.target.dataset.close){select(+e.target.dataset.close);focus('Title');}};
  $('Grid').ontoggle=()=>{if($('Grid').open)grid();};
  $('Book').ontoggle=()=>{if($('Book').open)ledger();};
  $('Reset').onclick=()=>{apply({...defaults});$('Bot').focus();};
  $('Save').onclick=()=>focus('SaveTitle');
  $('Download').onclick=download;
  $('Reopen').onclick=()=>$('File').click();
  $('File').onchange=reopen;
  $('Share').onclick=copy;
  window.addEventListener('hashchange',load);
  new ResizeObserver(()=>{if(current&&!$('Visual').hidden){chart();sweep();}}).observe($('Chart'));
  load();
})();

}
