if(self.H1_TAPE?.revision!=="412fec862f344a7b57d850bc"){
const notice=document.getElementById("ttLoad");
notice.textContent="The recorded history could not be verified. Reload to try again. ";
const link=document.createElement("a");link.href="/hourly/";link.textContent="View the recorded strategies";notice.append(link);
}else{
window.H1_TEAM_REV="c6b6a4a1a2c6e63586e29a72";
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
;(()=>{
  'use strict';
  const base=Object.freeze({deposit:1000,mode:'fixed',risk:50,step:1,fee:70});
  const orders=['net','closed','fills','fees'];
  const keys=['deposit','mode','risk','step','fee'];
  function amount(raw,decimals){
    const s=String(raw).trim();
    if(s.length>13||!(/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/).test(s))return null;
    const [main,f='']=s.split('.');
    if(f.length>decimals && /[1-9]/.test(f.slice(decimals)))return null;
    const n=Number((main||'0')+f.slice(0,decimals).padEnd(decimals,'0'));
    return Number.isSafeInteger(n)?n:null;
  }
  function invalid(field,message){
    throw Object.assign(new Error(message),{field});
  }
  function validate(terms){
    if(!terms||typeof terms!=='object'||Object.keys(terms).length!==5||
      !keys.every(k=>Object.hasOwn(terms,k)))throw Error('Missing account terms.');
    const {deposit,mode,risk,step,fee}=terms;
    if(!Number.isSafeInteger(deposit)||deposit<100||deposit>100000)invalid('deposit','Enter a whole dollar deposit from $100 to $100,000.');
    if(!['cash','fixed','compound'].includes(mode))invalid('mode','Select a sizing rule.');
    if(mode==='cash'){
      if(!Number.isSafeInteger(risk)||risk<1||risk>Math.min(deposit*100,200000))
        invalid('risk','Enter $0.01 to $2,000, no more than the starting balance.');
    }else if(!Number.isSafeInteger(risk)||risk<10||risk>200)
      invalid('risk','Enter 0.10% to 2.00% in steps of 0.01%.');
    if(![1,10].includes(step))invalid('step','Choose a supported lot minimum.');
    if(!Number.isSafeInteger(fee)||fee<0||fee>500)
      invalid('fee','Enter $0 to $50 per lot in steps of $0.10.');
    return {deposit,mode,risk,step,fee};
  }
  function controls(raw){
    return validate({deposit:amount(raw.deposit,0),mode:raw.mode,risk:amount(raw.risk,2),
      step:amount(raw.step,0),fee:amount(raw.fee,1)});
  }
  function codec(revision,books){
    if(!/^[a-f0-9]{24}$/.test(revision))throw Error('Expected model and data identity.');
    const has=(slug)=>Object.hasOwn(books,slug)&&Array.isArray(books[slug]);
    function write({slug,terms,sort,n}){
      if(!has(slug)||!orders.includes(sort))throw Error('Invalid experiment.');
      const applied=validate(terms);
      const params=new URLSearchParams({h1:revision,bot:slug,...applied,sort});
      if(n!==null){
        if(!Number.isSafeInteger(n)||n<1||n>books[slug].length)throw Error('Invalid decision.');
        params.set('signal',String(books[slug][n-1][0]));
      }
      return '#'+params;
    }
    function read(hash){
      if(!hash)return {slug:'channel',terms:{...base},sort:'net',n:null};
      if(typeof hash!=='string'||hash.length>256||!hash.startsWith('#'))return null;
      const params=new URLSearchParams(hash.slice(1));
      if(params.get('h1')!==revision)return null;
      const slug=params.get('bot'),sort=params.get('sort');
      if(!has(slug)||!orders.includes(sort))return null;
      const terms={};
      for(const k of keys)terms[k]=k==='mode'?params.get(k):Number(params.get(k));
      const n=params.has('signal')?1+books[slug].findIndex(x=>String(x[0])===params.get('signal')):null;
      try{
        const state={slug,terms:validate(terms),sort,n};
        if(hash!==write(state))return null;
        return state;
      }catch{return null;}
    }
    return Object.freeze({write,read});
  }
  window.H1State=Object.freeze({codec,controls,base,validate});
})();
;
// Shared closed-balance simulation for the five historical H1 unit books.
;(function (root) {
  'use strict';
  const slugs = ['ema','rsi','channel','bands','regime'];
  const fields = ['deposit','risk','mode','cap','fee','step','bots'];

  function exact(obj, keys) {
    return obj && typeof obj === 'object' && !Array.isArray(obj) &&
      Reflect.ownKeys(obj).length === keys.length &&
      keys.every(k => Object.prototype.hasOwnProperty.call(obj,k));
  }

  function validate(tape, request) {
    if (!exact(tape,['version','revision','books']) || tape.version !== 1 ||
        typeof tape.revision !== 'string' || !/^[0-9a-f]{24}$/.test(tape.revision) ||
        !exact(tape.books,slugs)) throw new TypeError('Expected five revisioned H1 books.');
    if (!exact(request,fields)) throw new TypeError('Expected the complete H1 team request.');
    const {deposit,risk,mode,cap,fee,step,bots} = request;
    if (!['fixed','compound'].includes(mode) || !Number.isSafeInteger(cap) || cap < 10 || cap > 1000 ||
        !Array.isArray(bots) || !bots.length || bots.length > slugs.length ||
        new Set(bots).size !== bots.length || [...bots].some(slug => !slugs.includes(slug))) {
      throw new RangeError('Invalid portfolio terms or priority order.');
    }
    // Reuse the account contract for sizing terms, bounded timestamps, trigger
    // order and archive consistency. No solo balances or fills enter the team.
    const terms = {deposit,risk,mode,fee,step};
    for (const slug of slugs) root.H1Model.simulate(slug,tape.books[slug],terms);
  }

  function cash(n) {
    if (!Number.isSafeInteger(n)) throw new RangeError('Cash arithmetic exceeds safe precision.');
    return n;
  }

  // The product can exceed safe Number precision even when the result fits.
  function portion(basis, bp) {
    return Number(BigInt(basis) * BigInt(bp) / 10000n);
  }

  function simulate(tape, request) {
    validate(tape,request);
    const {deposit,risk,mode,fee,step,bots} = request;
    const books = bots.map(slug => ({slug,rows:tape.books[slug],index:0,open:null}));
    const initial = deposit * 10000;
    const decisions = [], exits = [], events = [];
    let balance = initial, peak = initial, closed = 0, fees = 0, over = 0;
    let gross = 0, netQty = 0, reserved = 0;

    function exposure(order, t, kind) {
      const direction = kind === 'open' ? 1 : -1;
      gross += direction * order.qty;
      netQty += direction * order.side * order.qty;
      reserved += direction * order.planned;
      events.push({t,n:order.n,kind,balance,gross,netQty,reserved});
    }

    function enter(book) {
      const row = book.rows[book.index++];
      const [due,entry,side,stop] = row;
      const basis = mode === 'fixed' ? initial : Math.max(0,balance);
      const budget = book.open ? null : portion(basis,risk);
      const cap = portion(basis,request.cap);
      const minimum = stop ? cash((stop + fee) * step) : null;
      let reason, qty = 0, planned = 0;
      if (!stop) reason = 'invalid_stop';
      else if (book.open) reason = 'occupied';
      else if (entry - due > 60000) reason = 'late';
      else if (balance <= 0) reason = 'cash';
      else {
        qty = Math.min(1000,Number(BigInt(budget) / BigInt(minimum)) * step);
        planned = qty * (stop + fee);
        if (!qty) reason = 'minimum';
        else if (reserved + planned > balance) reason = 'cash';
        else if (reserved + planned > cap) reason = 'cap';
        else reason = 'filled';
      }
      const order = {n:decisions.length+1,slug:book.slug,due,entry,side,reason,
        budget,minimum,qty,planned,reserved,cap,balance};
      decisions.push(order);
      if (reason === 'filled') {
        book.open = {order,row};
        exposure(order,entry,'open');
      }
    }

    function settle(book) {
      const {order,row} = book.open;
      const {n,slug,qty,budget} = order;
      const charge = qty * fee;
      const net = cash(cash(qty * row[5]) - charge);
      balance = cash(balance + net);
      fees = cash(fees + charge);
      if (-net > budget) over++;
      peak = Math.max(peak,balance);
      closed = Math.max(closed,cash(peak - balance) / peak * 100);
      exits.push({n,slug,t:row[4],net,fees:charge,reason:row[6],balance});
      book.open = null;
      exposure(order,row[4],'close');
    }

    // Merge at most five ordered streams. Strict comparisons preserve priority
    // within each pass, and only an earlier exit can displace an entry.
    for (;;) {
      let next = null, time = Infinity, closing = false;
      for (const book of books) {
        const row = book.rows[book.index];
        if (row && row[1] < time) {
          time = row[1];
          next = book;
        }
      }
      for (const book of books) {
        if (book.open && book.open.row[4] < time) {
          time = book.open.row[4];
          next = book;
          closing = true;
        }
      }
      if (!next) break;
      if (closing) settle(next);
      else enter(next);
    }
    return {net:cash(balance - initial),fees,closed:exits.length ? closed : null,
      over,decisions,exits,events};
  }

  root.H1Team = Object.freeze({simulate});
})(self);
;
;(function(root){
  'use strict';
  const base={deposit:1000,risk:50,mode:'fixed',cap:100,fee:70,step:1,bots:['ema','rsi','channel','bands','regime']};
  function codec(revision,books){
    if(!/^[a-f0-9]{24}$/.test(revision))throw Error('Missing portfolio revision.');
    function write(request,ticket=null){
      const {deposit,risk,mode,cap,fee,step,bots}=request;
      root.H1State.validate({deposit,risk,mode,fee,step});
      if(mode==='cash'||!Number.isSafeInteger(cap)||cap<10||cap>1000||
        !Array.isArray(bots)||!bots.length||new Set(bots).size!==bots.length||
        !bots.every(k=>base.bots.includes(k)&&Object.hasOwn(books,k)))throw Error('Invalid shared account.');
      const values=new URLSearchParams({team:revision,deposit,risk,mode,cap,fee,step,bots:bots.join('.')});
      if(ticket!==null){
        const {slug,due}=ticket;
        if(!bots.includes(slug)||!books[slug].some(x=>x[0]===due))throw Error('Unknown signal.');
        values.set('bot',slug);
        values.set('signal',String(due));
      }
      return '#'+values;
    }
    function read(hash){
      if(hash==='')return {request:{...base,bots:[...base.bots]},ticket:null};
      if(typeof hash!=='string'||hash.length>256||hash[0]!=='#')return null;
      const p=new URLSearchParams(hash.slice(1));
      const request={bots:(p.get('bots')||'').split('.'),mode:p.get('mode')};
      for(const field of ['deposit','risk','cap','fee','step'])request[field]=Number(p.get(field));
      const ticket=p.has('bot')?{slug:p.get('bot'),due:Number(p.get('signal'))}:null;
      try{return hash===write(request,ticket)?{request,ticket}:null;}catch{return null;}
    }
    return Object.freeze({write,read});
  }
  root.TeamLinks=Object.freeze({codec});
})(self);
;
// Event-indexed H1 replay. Entries and settlements at the same time remain separate.
;(()=>{
  'use strict';
  const mounted=new WeakMap();
  let serial=0;
  const names={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',
    bands:'Band Reentry',regime:'Regime Switch'};
  const reasons={stop:'Stop',target:'Target',signal:'Signal',time:'24-hour limit',archive:'Archive end'};
  const integer=Number.isSafeInteger;
  const count=new Intl.NumberFormat('en-US');
  const sign=n=>n<0?'−':n>0?'+':'';
  function usd(n,signed=false,axis=false){
    const a=Math.abs(n);
    const digits=String(a%10000).padStart(4,'0');
    const f=axis?digits.replace(/0+$/,''):digits;
    return (signed||n<0?sign(n):'')+'$'+count.format(Math.floor(a/10000))+(f?'.'+f:'');
  }
  const lots=q=>(Math.abs(q)/1000).toFixed(3);
  const stamp=t=>new Date(t).toISOString().slice(0,-1).replace('T',' ')+' UTC';
  function check(ok){if(!ok) throw Error('Inconsistent portfolio replay')}
  function add(p,tag,cls,text){
    const el=document.createElement(tag);
    if(cls) el.className=cls;
    if(text!=null) el.textContent=text;
    p.append(el);
    return el;
  }
  const div=(p,cls)=>add(p,'div',cls);
  function button(p,text,label){
    const b=add(p,'button','',text);
    b.type='button';
    if(label) b.setAttribute('aria-label',label);
    return b;
  }

  function prepare(run,request){
    const {events,decisions,exits}=run;
    const {deposit,bots,step,fee}=request;
    const inRange=(v,a,b)=>integer(v)&&v>=a&&v<=b;
    check([events,decisions,exits,bots].every(Array.isArray)&&inRange(bots.length,1,5)&&
      bots.every(k=>typeof k==='string'&&Object.hasOwn(names,k))&&new Set(bots).size===bots.length&&
      inRange(deposit,100,100000)&&inRange(fee,0,500)&&[1,10].includes(step)&&
      inRange(request.risk,10,200)&&inRange(request.cap,10,1000)&&['fixed','compound'].includes(request.mode));
    const cash=deposit*10000;
    const frames=[{balance:cash,gross:0,netQty:0,reserved:0}];
    const opens=new Map(),active=new Map();
    let fills=0,last=-1,priority=-1;
    for(const [i,d] of decisions.entries()){
      const order=bots.indexOf(d.slug);
      check(order>=0&&d.n===i+1&&[1,-1].includes(d.side)&&integer(d.entry)&&
        (d.entry>last||d.entry===last&&order>priority));
      last=d.entry; priority=order;
      if(d.reason==='filled') fills++;
      else check(['invalid_stop','occupied','late','minimum','cash','cap'].includes(d.reason));
    }
    check(fills===exits.length&&events.length===2*fills);
    let at=-1,order=-1,closed=0,fees=0,over=0,peak=cash,dd=0;
    let balance=cash,gross=0,netQty=0,reserved=0,risk=0,loss=0;
    for(const e of events){
      const d=decisions[e.n-1],opening=e.kind==='open';
      check(d?.reason==='filled'&&d.n===e.n&&(opening||e.kind==='close'));
      const rank=bots.indexOf(d.slug)+(opening?0:bots.length);
      check(inRange(e.t,0,8640000000000000)&&
        (e.t>at||e.t===at&&rank>order));
      at=e.t; order=rank;
      const i=frames.length;
      let exit=null;
      if(opening){
        const basis=request.mode==='fixed'?cash:Math.max(0,balance);
        const portion=bp=>Number(BigInt(basis)*BigInt(bp)/10000n);
        check(d.budget===portion(request.risk)&&d.cap===portion(request.cap)&&
          integer(d.due)&&d.due%3600000===0&&inRange(e.t-d.due,0,60000));
        check(!opens.has(e.n)&&!active.has(d.slug)&&e.t===d.entry&&
          d.balance===balance&&d.reserved===reserved&&inRange(d.qty,step,1000)&&d.qty%step===0&&
          integer(d.minimum)&&integer(d.cap)&&integer(d.planned)&&d.planned>0&&integer(d.budget)&&d.planned<=d.budget&&
          d.planned===d.minimum*(d.qty/step)&&d.planned+reserved<=Math.min(balance,d.cap));
        opens.set(e.n,i);
        active.set(d.slug,e.n);
      }else{
        exit=exits[closed++];
        check(active.get(d.slug)===e.n&&active.delete(d.slug)&&exit.n===e.n&&exit.slug===d.slug&&
          exit.t===e.t&&exit.fees===d.qty*fee&&integer(exit.net)&&typeof exit.reason==='string'&&Object.hasOwn(reasons,exit.reason));
        balance+=exit.net;
        check(balance===exit.balance&&integer(balance));
        fees+=exit.fees;
        if(-exit.net>d.budget) over++;
        peak=Math.max(peak,balance);
        dd=Math.max(dd,(peak-balance)/peak*100);
        if(exit.net<(frames[loss].exit?.net??0)) loss=i;
      }
      const q=opening?d.qty:-d.qty;
      gross+=q;
      netQty+=d.side*q;
      reserved+=opening?d.planned:-d.planned;
      check(gross===e.gross&&netQty===e.netQty&&reserved===e.reserved&&balance===e.balance);
      if(reserved>frames[risk].reserved) risk=i;
      frames.push({t:e.t,n:e.n,balance,gross,netQty,reserved,d,exit});
    }
    check(!active.size&&!gross&&!netQty&&!reserved&&balance-cash===run.net&&fees===run.fees&&
      over===run.over&&(fills?Number.isFinite(run.closed)&&Math.abs(dd-run.closed)<=1e-10:run.closed===null));
    return {frames,risk,loss,opens,cash};
  }

  function svg(p,tag,attrs){
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const k in attrs) e.setAttribute(k,attrs[k]);
    p.append(e);
    return e;
  }
  function chart(p,frames,seek){
    const id='tp'+(++serial),end=frames.length-1;
    const plot=div(p,'tpPlot'),axis=div(plot,'tpAxis');
    axis.setAttribute('aria-hidden','true');
    const graph=svg(plot,'svg',{viewBox:'0 0 1000 250',preserveAspectRatio:'none',
      role:'img','aria-label':'Closed balance and reserved risk after each event. Use the event slider to read exact values.'});
    const defs=svg(graph,'defs',{});
    const clip=svg(defs,'clipPath',{id});
    const mask=svg(clip,'rect',{x:-10,y:0,height:250});
    const played=svg(graph,'g',{'clip-path':'url(#'+id+')'});
    const cursor=svg(graph,'line',{class:'tpCursor',y1:6,y2:244});
    const x=i=>1000*i/end;
    const marks=[];
    function lane(key,top,base,color){
      let lo=frames[0][key],hi=lo;
      for(const f of frames){lo=Math.min(lo,f[key]);hi=Math.max(hi,f[key]);}
      const unit=10**Math.max(0,Math.floor(Math.log10((hi-lo)||10000)));
      if(lo===hi){lo-=unit;hi+=unit;}
      lo=Math.floor(lo/unit)*unit;
      hi=Math.ceil(hi/unit)*unit;
      const scale=div(axis);
      add(scale,'span','',usd(hi,false,true));
      add(scale,'span','tpAxisLabel',key==='balance'?'Balance':'Risk');
      add(scale,'span','',usd(lo,false,true));
      const y=f=>base-(f[key]-lo)/(hi-lo)*(base-top);
      const points=frames.map(y);
      let path='M0 '+points[0];
      for(let i=1;i<=end;i++){
        if(points[i]!==points[i-1]) path+='H'+x(i)+'V'+points[i];
      }
      path+='H1000';
      const gradient=svg(defs,'linearGradient',{id:id+key,x1:0,x2:0,y1:0,y2:1});
      for(const i of [0,1]) svg(gradient,'stop',{offset:i,'stop-color':color,'stop-opacity':i?0.035:0.28});
      const group=svg(graph,'g',{});
      for(const v of [top,(top+base)/2,base]) svg(group,'path',{d:'M0 '+v+'H1000',class:'tpRule'});
      if(key==='balance') svg(group,'path',{d:'M0 '+points[0]+'H1000',class:'tpStart'});
      svg(group,'path',{d:path+'V'+base+'H0Z',fill:'url(#'+id+key+')'});
      svg(group,'path',{d:path,stroke:color,class:'tpTrace '+key,fill:'none'});
      played.append(group.cloneNode(true));
      group.setAttribute('opacity','.28');
      graph.insertBefore(group,played);
      const dot=svg(graph,'line',{stroke:color,class:'tpDot'});
      marks.push({dot,points});
    }
    lane('balance',12,134,'#ffd069');
    lane('reserved',164,238,'#55dff2');
    graph.onclick=e=>{
      const r=graph.getBoundingClientRect();
      if(r.width) seek(Math.round((e.clientX-r.left)*end/r.width));
    };
    return {graph,plot,move(i){
      const offset=x(i);
      mask.setAttribute('width',offset+10);
      for(const el of [cursor,...marks.map(m=>m.dot)]){
        el.setAttribute('x1',offset);
        el.setAttribute('x2',offset);
      }
      for(const {dot,points} of marks){
        dot.setAttribute('y1',points[i]);
        dot.setAttribute('y2',points[i]);
      }
    }};
  }

  function mount(root,run,request,onPick){
    mounted.get(root)?.destroy();
    const host=document.createElement('section');
    host.className='teamPlayer';
    host.setAttribute('aria-label','Historical account replay');
    root.replaceChildren(host);
    let active=true,stop=()=>{};
    const api={select(){},pause(){},destroy(){
      if(!active) return;
      active=false;
      stop();
      mounted.delete(root);
      host.remove();
      api.select=api.pause=()=>{};
    }};
    mounted.set(root,api);
    const head=div(host,'tpRow');
    add(head,'h2','','Account replay');
    add(head,'span','','Historical · Jan–Nov 2026 UTC');
    let data;
    try{data=prepare(run,request);}catch{
      add(host,'p','tpNote','Replay unavailable. The event record could not be verified.').setAttribute('role','alert');
      return api;
    }
    const {frames,risk,loss,opens,cash}=data,end=frames.length-1;
    if(!end){
      add(host,'p','tpNote','No fills. '+(run.decisions.length?run.decisions.length+(run.decisions.length===1?' signal skipped.':' signals skipped.'):'No signals.')+
        ' Starting cash '+usd(cash)+'. No open risk or closed drawdown to replay.');
      return api;
    }
    const stats=add(host,'dl','tpStats');
    const values=['Closed balance','Reserved risk','Gross lots','Net lots'].map(label=>{
      const cell=div(stats);
      add(cell,'dt','',label);
      return add(cell,'dd');
    });
    const trace=chart(host,frames,seek);
    add(trace.plot,'span','tpAxisName','Event');
    const range=add(trace.plot,'input');
    range.type='range';
    range.min='0';
    range.max=String(end);
    range.step='1';
    range.autocomplete='off';
    range.setAttribute('aria-label','Portfolio event');
    const bar=div(host,'tpRow');
    const tools=div(bar,'tpTools');
    const prev=button(tools,'‹','Previous event'),play=button(tools,'Replay'),next=button(tools,'›','Next event');
    const counter=add(bar,'span','tpCount');
    const card=div(host,'tpRow tpCard'),meta=div(card);
    meta.setAttribute('role','status');
    meta.setAttribute('aria-atomic','true');
    const time=add(meta,'span','tpTime');
    const name=add(meta,'b');
    const detail=add(meta,'span');
    const inspect=button(card,'Inspect decision');
    inspect.hidden=typeof onPick!=='function';
    const jumps=div(host,'tpJumps');
    const peak=button(jumps,'Peak reserved ');
    add(peak,'b','',usd(frames[risk].reserved));
    const worst=button(jumps,loss?'Largest loss ':'No losing trades');
    if(loss) add(worst,'b','',usd(frames[loss].exit.net));
    worst.disabled=!loss;
    add(host,'p','tpNote','Events are evenly spaced. Openings come first at a shared timestamp. Balance changes only on close. Reserved risk sums open plans including fees. Gross lots add both sides. Net lots subtract shorts from longs.');
    let index=end,playing=false,raf=0,inspected=0;
    function draw(i){
      if(i!==index) inspected=0;
      index=i;
      const f=frames[i],d=f.d,exit=f.exit;
      trace.move(i);
      values[0].textContent=usd(f.balance);
      values[1].textContent=usd(f.reserved);
      values[2].textContent=lots(f.gross);
      values[3].textContent=sign(f.netQty)+lots(f.netQty);
      range.value=String(i);
      prev.disabled=!i;
      next.disabled=i===end;
      play.textContent=playing?'Pause':i===end?'Replay':'Play';
      let first=i,last=i;
      while(first>1&&frames[first-1].t===f.t) first--;
      while(last<end&&frames[last+1].t===f.t) last++;
      const tie=first===last?'':' · '+(i-first+1)+' of '+(last-first+1)+' at this time';
      counter.textContent='Event '+i+' of '+end+tie;
      inspect.disabled=!i;
      inspect.textContent=i?'Inspect decision #'+f.n:'Inspect decision';
      time.textContent=i?stamp(f.t):'Before the first fill';
      name.textContent=i?(exit?'Closed':'Opened')+' · '+names[d.slug]+' · '+
        (d.side===1?'Long ':'Short ')+lots(d.qty)+(d.qty===1000?' lot':' lots'):'Starting cash';
      detail.textContent=exit?reasons[exit.reason]+' · Net '+usd(exit.net,true)+' · Fee '+usd(exit.fees):
        i?'Planned '+usd(d.planned)+' · Budget '+usd(d.budget):usd(cash);
      range.setAttribute('aria-valuetext',counter.textContent+(i?', decision '+f.n:'')+', '+time.textContent+', '+name.textContent+
        ', balance '+usd(f.balance)+', reserved '+usd(f.reserved)+', gross '+lots(f.gross)+
        ' lots, net '+sign(f.netQty)+lots(f.netQty)+' lots');
    }
    function pause(){
      if(!playing) return;
      cancelAnimationFrame(raf);
      playing=false;
      meta.setAttribute('aria-live','polite');
      play.textContent=index===end?'Replay':'Play';
    }
    function seek(i){
      if(!active) return;
      pause();
      draw(Math.min(end,Math.max(0,i)));
    }
    function toggle(){
      if(playing) return pause();
      meta.setAttribute('aria-live','off');
      if(index===end) draw(0);
      playing=true;
      play.textContent='Pause';
      const delay=Math.max(50,Math.min(800,30000/end));
      let last=performance.now();
      function tick(now){
        if(!playing||!active) return;
        const steps=Math.floor((now-last)/delay);
        if(steps>0){
          last+=steps*delay;
          // Keep the order of tied events visible even after a delayed frame.
          draw(index+1);
        }
        if(index===end) pause();
        else raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    }
    host.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.disabled||!active) return;
      if(b===play) toggle();
      if(b===peak) seek(risk);
      if(b===worst) seek(loss);
      if(b===prev||b===next){
        seek(index+(b===prev?-1:1));
        if(b.disabled) range.focus();
      }
      if(b===inspect&&index&&typeof onPick==='function'){
        pause();
        inspected=frames[index].n;
        onPick(inspected);
      }
    };
    range.oninput=()=>seek(Number(range.value));
    range.onpointerdown=pause;
    function visibility(){if(document.hidden) pause();}
    document.addEventListener('visibilitychange',visibility);
    stop=()=>{
      pause();
      document.removeEventListener('visibilitychange',visibility);
      host.onclick=range.oninput=range.onpointerdown=trace.graph.onclick=null;
    };
    api.pause=pause;
    api.select=n=>{
      if(!active) return;
      if(n===null) seek(end);
      // Keep the inspected close in view if the parent echoes that selection.
      else if(opens.has(n)) seek(inspected===n?index:opens.get(n));
    };
    draw(end);
    return api;
  }
  window.TeamPlayer=Object.freeze({mount});
})();
;
;(()=>{
  'use strict';
  const mounts=new WeakMap(), size=8;
  const bots={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',
    bands:'Band Reentry',regime:'Regime Switch'};
  const reasons={filled:'Filled',cap:'Portfolio cap',occupied:'Occupied',minimum:'Minimum lot',
    late:'Late',cash:'Insufficient cash',invalid_stop:'Invalid stop'};
  const count=n=>n.toLocaleString('en-US');
  function money(n,signed=false){
    const v=Math.abs(n);
    return (n<0?'−':signed&&n>0?'+':'')+'$'+count(Math.floor(v/10000))+'.'+String(v%10000).padStart(4,'0');
  }
  function add(p,tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    if(tag==='button')el.type='button';
    p.append(el);
    return el;
  }
  function mount(root,run,n,onPick){
    mounts.get(root)?.();
    const rows=run.decisions, exits=new Map(run.exits.map(e=>[e.n,e.net]));
    root.replaceChildren();
    const host=add(root,'section','teamLedger');
    host.setAttribute('aria-label','Portfolio decisions');
    const top=add(host,'div','tlTop');
    add(top,'h3','','Decision log');
    const status=add(top,'span');
    status.setAttribute('role','status');
    add(host,'p','','Reserved risk is the amount already in use before each decision. Choose a row to inspect it.');
    const filters=add(host,'div','tlFilters');
    function filter(key,label,options,all){
      const select=add(add(filters,'label','',label),'select');
      select.dataset.filter=key;
      add(select,'option','',all).value='all';
      for(const [k,text] of Object.entries(options)){
        if(rows.some(d=>d[key==='bot'?'slug':'reason']===k))add(select,'option','',text).value=k;
      }
      return select;
    }
    const bot=filter('bot','Strategy',bots,'All strategies');
    const reason=filter('reason','Outcome',reasons,'All outcomes');
    const clear=add(filters,'button','','Clear');
    const head=add(host,'div','tlHead');
    for(const text of ['Decision','Entry time · UTC','Outcome','Reserved USD','Net USD'])add(head,'span','',text);
    const list=add(host,'ol','tlList');
    const pager=add(host,'div','tlPager');
    const prev=add(pager,'button','','Previous');
    const pages=add(pager,'select');
    const next=add(pager,'button','','Next');
    prev.setAttribute('aria-label','Previous page');
    next.setAttribute('aria-label','Next page');
    pages.setAttribute('aria-label','Page');
    let shown=rows,current=null,index=0,active=true;
    function summary(){
      const start=index*size,total=shown.length;
      const range=total?count(start+1)+'–'+count(Math.min(total,start+size))+' of '+count(total):
        rows.length?'No matching decisions':'No decisions';
      status.textContent=range+(current&&!shown.includes(rows[current-1])?' · #'+current+' outside filters':'');
    }
    function draw(i){
      index=i;
      const start=i*size,total=shown.length,last=Math.min(total,start+size);
      summary();
      clear.disabled=shown===rows;
      pager.hidden=total<=size;
      prev.disabled=!i;
      next.disabled=last>=total;
      head.hidden=!total;
      const length=Math.ceil(total/size);
      if(pages.length!==length){
        pages.replaceChildren();
        for(let j=1;j<=length;j++)add(pages,'option','',j+' / '+length);
      }
      pages.selectedIndex=i;
      list.replaceChildren();
      for(const d of shown.slice(start,last)){
        const li=add(list,'li');
        li.value=d.n;
        const b=add(li,'button','tlRow');
        b.dataset.decision=d.n;
        if(document.getElementById('ttTicket'))b.setAttribute('aria-controls','ttTicket');
        if(current===d.n)b.setAttribute('aria-current','true');
        const date=new Date(d.entry).toISOString();
        const side=d.side===1?'Long':'Short';
        const title=add(b,'span','','#'+d.n+' · '+bots[d.slug]);
        add(title,'small','',side);
        const t=add(b,'time','',date.slice(0,10));
        t.dateTime=date;
        add(t,'small','',date.slice(11,-1)+' UTC');
        add(b,'span','tlReason',reasons[d.reason]);
        const net=d.reason==='filled'?exits.get(d.n):null;
        const value=net!=null?money(net,true):d.reason==='filled'?'—':'No fill';
        const cost=money(d.reserved);
        add(b,'span','tlCost',cost);
        add(b,'span','tlNet '+(net>0?'tlUp':net<0?'tlDown':''),value);
        b.setAttribute('aria-label','Open decision #'+d.n+', '+bots[d.slug]+', '+side+', '+
          date.slice(0,-1).replace('T',' ')+' UTC, '+reasons[d.reason]+', reserved '+cost+', net '+value);
      }
    }
    function filterRows(){
      shown=bot.value==='all'&&reason.value==='all'?rows:rows.filter(d=>
        (bot.value==='all'||d.slug===bot.value)&&(reason.value==='all'||d.reason===reason.value));
    }
    function refine(){filterRows();draw(0);}
    function select(k){
      if(!active)return;
      if(k===null){
        current=null;
        list.querySelector('[aria-current]')?.removeAttribute('aria-current');
        summary();return;
      }
      if(!Number.isInteger(k))return;
      const d=rows[k-1];
      if(d?.n!==k)return;
      if(current===k&&list.querySelector('[aria-current]'))return;
      current=k;
      if(!shown.includes(d)){
        if(bot.value!==d.slug)bot.value='all';
        if(reason.value!==d.reason)reason.value='all';
        filterRows();
      }
      draw(Math.floor(shown.indexOf(d)/size));
    }
    function turn(i){
      draw(i);
      list.querySelector('button').focus();
    }
    bot.onchange=reason.onchange=refine;
    clear.onclick=()=>{bot.value=reason.value='all';refine();bot.focus();};
    prev.onclick=()=>turn(index-1);
    next.onclick=()=>turn(index+1);
    pages.onchange=()=>turn(pages.selectedIndex);
    list.onclick=e=>{
      const b=e.target.closest('button[data-decision]');
      if(!b)return;
      const k=Number(b.dataset.decision);
      list.querySelector('[aria-current]')?.removeAttribute('aria-current');
      b.setAttribute('aria-current','true');
      current=k;
      summary();
      onPick?.(k);
    };
    function destroy(){
      if(!active)return;
      active=false;
      list.onclick=pages.onchange=prev.onclick=next.onclick=bot.onchange=reason.onchange=clear.onclick=null;
      host.remove();mounts.delete(root);
    }
    mounts.set(root,destroy);
    draw(0);
    if(n!=null)select(n);
    return {destroy,select};
  }
  window.TeamLedger=Object.freeze({mount});
})();
;
// Compare priority only. Recompute the same admission policy on each order.
;(function(root){
  'use strict';
  function orders(ids){
    return ids.length<2?[ids]:ids.flatMap(id=>orders(ids.filter(k=>k!==id)).map(r=>[id,...r]));
  }
  function summarize(tape,terms,bots){
    const r=root.H1Team.simulate(tape,{...terms,bots});
    return {bots,net:r.net,fees:r.fees,dd:r.closed,over:r.over,fills:r.exits.length,
      cap:r.decisions.filter(d=>d.reason==='cap').length};
  }
  function mount(el,tape,terms,names,format,write,use){
    el.replaceChildren();
    el.hidden=terms.bots.length<2;
    el.ontoggle=null;el.open=false;
    if(el.hidden)return;
    const all=orders([...terms.bots].sort());
    const rows=[];
    const add=(p,k,t,c)=>{
      const x=document.createElement(k);
      if(t)x.textContent=t;
      if(c)x.className=c;
      p.append(x);
      return x;
    };
    add(el,'summary','Compare all '+all.length+' priority orders');
    const status=add(el,'p','','prStatus');
    status.setAttribute('role','status');
    let task;
    function next(){
      if(!el.open||!status.isConnected)return;
      const end=Math.min(rows.length+8,all.length);
      try{
        while(rows.length<end)rows.push(summarize(tape,terms,all[rows.length]));
        if(rows.length===all.length)show();
        else{
          status.textContent='Checking orders · '+rows.length+' / '+all.length;
          task=requestAnimationFrame(next);
        }
      }catch{status.textContent='Unable to finish the comparison. Run the portfolio again.';}
    }
    function show(){
      const active=rows.filter(r=>r.fills);
      rows.sort((a,b)=>Number(!a.fills)-Number(!b.fills)||a.net-b.net);
      const current=rows.findIndex(r=>r.bots.join()===terms.bots.join());
      const base=rows[current], nets=active.map(r=>r.net),positive=nets.filter(n=>n>0).length;
      const lo=Math.min(0,...nets),hi=Math.max(0,...nets),span=hi-lo||1;
      const empty=rows.length-nets.length;
      status.textContent=active.length?
        positive+' of '+rows.length+' finished positive · '+new Set(nets).size+' distinct net amounts'+
        (empty?' · '+empty+' with no fills':''):'No orders filled at these settings.';
      const label=add(el,'p','Same dates and risk limits. Each order starts flat. These tests reuse the same signals.','prNote');
      if(!active.length)return;
      const sorted=rows.slice(0,active.length);
      const mid=Math.floor(sorted.length/2);
      const median=sorted.length%2?sorted[mid].net:(sorted[mid-1].net+sorted[mid].net)/2;
      const midLabel=Number.isInteger(median)?format(median):(median>0?'+':'−')+'$'+(Math.abs(median)/1e4).toFixed(5);
      add(status,'span',' · Median '+midLabel,'prMoney');
      const graph=add(el,'div',null,'prGraph');
      graph.setAttribute('aria-hidden','true');
      graph.style.setProperty('--axis',hi/span*100+'%');
      const bars=rows.map((r,i)=>{
        const bar=add(graph,'i',null,r.net<0?'prLoss':r.net===0?'prFlat':'');
        bar.style.height='max(2px,'+Math.abs(r.net)/span*100+'%)';
        bar.style.top=(hi-Math.max(0,r.net))/span*100+'%';
        if(i===current)bar.classList.add('prHere');
        return bar;
      });
      const ends=add(el,'div',null,'prEnds');
      add(ends,'span',format(Math.min(...nets)));
      add(ends,'span',empty?'No fills':format(Math.max(...nets)));
      const slider=add(el,'input');
      slider.type='range';slider.min=0;slider.max=rows.length-1;slider.value=current;
      slider.setAttribute('aria-label','Priority order by net after fees');
      const panel=add(el,'div',null,'prRead');
      const title=add(panel,'b'),order=add(panel,'p'),stats=add(panel,'p');
      const actions=add(el,'div',null,'ttActions');
      const apply=add(actions,'button','Replay this order','ttBtn ttGold');
      const home=add(actions,'button','Current order','ttBtn');
      const csv=add(actions,'button','Download CSV','ttBtn');
      for(const b of [apply,home,csv])b.type='button';
      let last=current;
      function update(){
        const i=+slider.value,r=rows[i];
        bars[last].classList.remove('prOn');bars[i].classList.add('prOn');last=i;
        title.replaceChildren();
        add(title,'span',r.fills?format(r.net):'No fills','prMoney');
        if(i===current)title.append(' · Current order');
        else if(base.fills&&r.fills){
          title.append(' · ');
          add(title,'span',format(r.net-base.net),'prMoney');
          title.append(' vs current');
        }
        order.textContent=r.bots.map(k=>names[k]).join(' → ');
        stats.textContent=r.fills+' fills · '+r.cap+' cap refusals · '+(r.dd==null?'—':r.dd.toFixed(4)+'%')+' closed drawdown';
        slider.setAttribute('aria-valuetext',[i+1+' of '+rows.length,title.textContent,order.textContent,stats.textContent].join('. '));
        apply.disabled=i===current;
      }
      slider.oninput=update;
      home.onclick=()=>{slider.value=current;update();slider.focus();};
      apply.onclick=()=>use(rows[+slider.value].bots);
      csv.onclick=()=>{
        const money=n=>(n/10000).toFixed(4);
        const lines=rows.map(r=>[r.bots.join('.'),r.fills,r.cap,money(r.fees),r.fills?money(r.net):'',r.dd??'',r.over,
          '/hourly/portfolio/'+write({...terms,bots:r.bots})].join(','));
        const url=URL.createObjectURL(new Blob(['priority,fills,cap_refusals,fees_usd,net_usd,closed_dd_pct,over_budget,setup\r\n'+lines.join('\r\n')+'\r\n'],{type:'text/csv'}));
        const a=document.createElement('a');a.href=url;a.download='goldbots-priority.csv';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),20000);
      };
      graph.addEventListener('click',e=>{
        const box=graph.getBoundingClientRect();
        slider.value=Math.floor((e.clientX-box.left)*rows.length/box.width);
        update();slider.focus({preventScroll:true});
      });
      label.textContent+=' Net after fees runs from low to high. Gold marks your current order. Drag to preview.';
      update();
    }
    el.ontoggle=()=>{
      cancelAnimationFrame(task);
      if(el.open&&rows.length<all.length)next();
    };
  }
  root.TeamPriority=Object.freeze({mount});
})(self);
;
;(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const names={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',bands:'Band Reentry',regime:'Regime Switch'};
  const reasons={filled:'Filled',cap:'Shared cap',occupied:'Already open',late:'Late observation',cash:'Cash limit',invalid_stop:'Invalid stop',minimum:'Lot minimum'};
  const tape=window.H1_TAPE,links=TeamLinks.codec(window.H1_TEAM_REV,tape.books);
  const lab=H1State.codec(tape.revision,tape.books),fields=$('ttForm').elements;
  const number=v=>v.toLocaleString('en-US');
  const usd=(v,digits=4)=>v==null?'—':(v<0?'−':'')+'$'+(Math.abs(v)/10000).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const signed=v=>(v>0?'+':'')+usd(v);
  const rate=n=>(n/100).toFixed(2)+'%';
  const time=t=>new Date(t).toISOString().slice(0,-1).replace('T',' ')+' UTC';
  const volume=n=>(n/1000).toFixed(3);
  const compact=matchMedia('(max-width:820px)');
  const add=(parent,tag,text,cls)=>{
    const el=document.createElement(tag);if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);return el;
  };
  function action(parent,label,callback){
    const button=add(parent,'button',label,'ttBtn');
    button.type='button';button.onclick=callback;return button;
  }
  function card(parent,label,value,tone){
    const cell=add(parent,'div',null,'ttCard');
    add(cell,'span',label);
    add(cell,'b',value,tone);
  }
  function focus(id){
    const el=$(id);el.focus({preventScroll:true});el.scrollIntoView({block:'start'});
  }
  const tone=n=>n>0?'ttUp':n<0?'ttDown':'';
  const same=(a,b)=>a.slug===b.slug&&a.due===b.due;
  let request=null,run,player,ledger,selected=null,epoch=0,dirty=false;
  $('ttConfig').open=!compact.matches;
  function notice(text=''){
    epoch++;$('ttRemoval').textContent='';$('ttUrl').hidden=true;$('ttStatus').textContent=text;
  }
  function termsLink(id,d=null){
    const {deposit,risk,mode,fee,step}=request;
    const n=d?1+tape.books[id].findIndex(x=>x[0]===d.due):null;
    return '/hourly/lab/'+lab.write({slug:id,terms:{deposit,risk,mode,fee,step},sort:'net',n});
  }
  function order(roster){
    const root=$('ttPicks');root.replaceChildren();
    for(const id of roster.concat(Object.keys(names).filter(k=>!roster.includes(k)))){
      const row=add(root,'div',null,'ttPick');
      const label=add(row,'label'),check=add(label,'input');
      check.type='checkbox';check.checked=roster.includes(id);check.value=id;
      add(label,'span',names[id]);
      for(const delta of [-1,1]){
        const btn=action(row,delta===1?'↓':'↑',()=>{
          const neighbor=delta===1?row.nextElementSibling:row.previousElementSibling;
          if(neighbor)root.insertBefore(row,delta===1?neighbor.nextElementSibling:neighbor);
          preview();btn.focus();
        });
        btn.setAttribute('aria-label','Move '+names[id]+(delta===1?' down':' up'));
      }
    }
  }
  function readForm(){
    const values=Object.fromEntries(['deposit','risk','mode','fee','step'].map(k=>[k,fields[k].value]));
    const terms=H1State.controls(values);
    const raw=fields.cap.value.trim();
    const cap=Math.round(Number(raw)*100);
    if(!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw)||cap<10||cap>1000)
      throw Object.assign(Error('Set the shared cap between 0.10% and 10.00% in steps of 0.01%.'),{field:'cap'});
    const bots=[...$('ttPicks').querySelectorAll('input:checked')].map(e=>e.value);
    if(!bots.length)throw Error('Choose at least one strategy.');
    return {...terms,cap,bots};
  }
  function preview(){
    $('ttError').textContent='';
    for(const field of $('ttForm').querySelectorAll('[aria-invalid]')){
      field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');
      if(field===fields.fee)field.setAttribute('aria-describedby','ttFeeNote');
    }
    const rows=[...$('ttPicks').children];
    rows.forEach((row,i)=>{
      row.children[1].setAttribute('aria-disabled',String(i===0));
      row.children[2].setAttribute('aria-disabled',String(i===rows.length-1));
    });
    let draft;
    try{draft=readForm();}catch(e){
      const el=fields[e.field]||$('ttPicks').querySelector('input');
      el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','ttError');
      if(el.type==='checkbox')$('ttPicks').before($('ttError'));
      else {
        const last=e.field==='deposit'?fields.fee:e.field==='risk'?fields.cap:el;
        last.closest('label').after($('ttError'));
      }
      $('ttError').textContent=e.message;
    }
    dirty=!draft||links.write(draft)!==links.write(request);
    if(dirty)player?.pause();
    $('ttUndo').disabled=!dirty;
    $('ttResult').inert=$('ttBelow').inert=dirty;
    $('ttJump').disabled=$('ttShare').disabled=dirty;
    $('ttJump').textContent=run.exits.length?'Chart ↓':'Review ↓';
    if(dirty)$('ttLab').removeAttribute('href');
    else $('ttLab').href=termsLink(selected?.slug||request.bots[0],selected);
    $('ttLab').setAttribute('aria-disabled',String(dirty));
    $('ttTool').classList.toggle('ttPending',dirty);
    $('ttConfig').querySelector('summary').textContent=dirty?'Unapplied settings':'Build your portfolio';
    notice(dirty?'Edits pending. Run the portfolio to replace the previous results.':'');
    return draft;
  }
  function populate(){
    for(const k of ['deposit','mode','step'])fields[k].value=request[k];
    for(const k of ['risk','cap'])fields[k].value=(request[k]/100).toFixed(2);
    fields.fee.value=(request.fee/10).toFixed(2);
    order(request.bots);preview();
  }
  function updateUrl(push){
    const hash=links.write(request,selected);
    if(hash!==location.hash)history[push?'pushState':'replaceState'](null,'',hash);
    notice();
  }
  function pick(n,move=true){
    if(dirty||!request)return;
    const d=run.decisions[n-1];
    if(!d)return;
    selected=d;
    ledger.select(n);player.select(d.reason==='filled'?n:null);
    ticket(d);$('ttLab').href=termsLink(d.slug,d);
    $('ttShare').textContent='Copy decision';
    updateUrl(false);
    if(move)focus('ttTicket');
  }
  function summary(){
    const {deposit,step,bots,cap,risk,fee,mode}=request;
    const stats=$('ttStats'),note=$('ttRiskNote'),count=run.exits.length;
    stats.replaceChildren();note.replaceChildren();
    $('ttTitle').textContent=bots.length+(bots.length===1?' bot':' bots')+' · '+usd(deposit*10000,0)+' shared';
    $('ttTerms').textContent=rate(risk)+' per order · '+rate(cap)+' combined · '+(mode==='fixed'?'Initial deposit':'Closed balance')+
      ' · '+volume(step)+' lot step · '+usd(fee*1000,2)+'/lot';
    card(stats,'Net after fees',count?signed(run.net):'No fills',tone(run.net));
    card(stats,'Closed drawdown',count?run.closed.toFixed(4)+'%':'—');
    card(stats,'Orders filled',number(count)+' / '+number(run.decisions.length));
    card(stats,'Peak reserved',usd(run.events.reduce((v,e)=>Math.max(v,e.reserved),0)));
    const blocks=run.decisions.filter(d=>d.reason==='cap');
    const breach=run.exits.find(e=>-e.net>run.decisions[e.n-1].budget);
    const first=blocks[0]||run.decisions.find(d=>d.reason!=='filled');
    add(note,'p',count?
      number(blocks.length)+(blocks.length===1?' cap refusal':' cap refusals')+' · '+number(run.over)+
      (run.over===1?' loss over budget':' losses over budget')+' · '+usd(run.fees)+' in fees':
      'No order fit these terms. Review the first refusal or change the shared cap and lot minimum.');
    if(first)action(note,blocks.length?'First cap refusal':'First refusal',()=>pick(first.n));
    if(breach)action(note,'Loss over budget',()=>pick(breach.n));
  }
  function contributions(){
    const root=$('ttRows');root.replaceChildren();
    for(const [i,id] of request.bots.entries()){
      const fills=run.exits.filter(e=>e.slug===id),net=fills.reduce((a,e)=>a+e.net,0);
      const declines=run.decisions.filter(d=>d.slug===id&&d.reason==='cap');
      const row=add(root,'div',null,'ttRow');
      add(row,'b',(i+1)+' · '+names[id]);
      card(row,'Fills',number(fills.length));card(row,'Cap refusals',number(declines.length));
      card(row,'Contribution',fills.length?signed(net):'No fills',tone(net));
      const first=declines[0]||run.decisions.find(d=>d.slug===id);
      if(first)action(row,declines.length?'Inspect refusal':'First signal',()=>pick(first.n))
        .setAttribute('aria-label',(declines.length?'Inspect refusal':'First signal')+' · '+names[id]);
    }
    const box=$('ttCompare');box.replaceChildren();box.hidden=request.bots.length<2;
    if(box.hidden)return;
    const other={...request,bots:[...request.bots].reverse()},back=H1Team.simulate(tape,other);
    const key=d=>d.slug+'.'+d.due;
    const matches=new Map(back.decisions.map(d=>[key(d),d]));
    const changed=run.decisions.filter(d=>{
      const b=matches.get(key(d));return d.reason!==b.reason||d.qty!==b.qty;
    });
    add(box,'h3','What if priority were reversed?');
    const row=add(box,'div',null,'ttCompareValues');
    card(row,'Current net',run.exits.length?signed(run.net):'No fills',tone(run.net));
    card(row,'Reversed net',back.exits.length?signed(back.net):'No fills',tone(back.net));
    card(row,'Decisions changed',number(changed.length));
    const shared=run.decisions.filter(d=>d.reason==='filled'&&matches.get(key(d)).reason==='filled').length;
    add(box,'p',number(shared)+' signals filled in both runs. Only the current order filled '+number(run.exits.length-shared)+
      ' others. Only the reversed order filled '+number(back.exits.length-shared)+' others.','ttCommon');
    const first=changed[0];
    add(box,'p',first?'First change · '+time(first.due)+' · '+names[first.slug]+
      '. '+describe(first)+' becomes '+describe(matches.get(key(first)))+
      '. The count includes changes to the decision or proposed size.':
      'Reversing the order left every decision and proposed size unchanged.');
    const actions=add(box,'div',null,'ttActions');
    if(first)action(actions,'Inspect first change',()=>pick(first.n)).id='ttFirst';
    action(actions,'Run reversed order',()=>apply(other,selected||first||null,true)).id='ttFlip';
  }
  function describe(d){return reasons[d.reason]+(d.qty?' · '+volume(d.qty)+' lot':'');}
  function ticket(d){
    const box=$('ttTicket');box.replaceChildren();box.hidden=!d;
    if(!d)return;
    const e=run.exits.find(r=>r.n===d.n);
    const heading=add(box,'div',null,'ttHeading');
    add(heading,'h2','#'+d.n+' · '+names[d.slug]);
    add(heading,'strong',reasons[d.reason],e?'ttUp':'ttWarn');
    add(box,'p',(d.side>0?'Long':'Short')+' signal · '+time(d.due));
    const hints={
      cap:'This order needed '+usd(d.planned)+'. Existing positions reserved '+usd(d.reserved)+
        ' against a '+usd(d.cap)+' cap. Together they would exceed the cap by '+usd(d.planned+d.reserved-d.cap)+'.',
      occupied:'This strategy already had a position when this signal arrived.',
      cash:'Available closed cash could not cover another position.',
      late:'The first recorded quote arrived more than 60 seconds after the signal.',
      invalid_stop:'Rounding left no valid stop distance.',
      minimum:'The minimum size needed '+usd(d.minimum)+' including fees, above the budget by '+usd(d.minimum-d.budget)+'.'
    };
    add(box,'p',e?volume(d.qty)+' lot · '+time(d.entry)+' → '+time(e.t)+' · '+e.reason+
      '. '+(-e.net>d.budget?'Loss exceeded the budget by '+usd(-e.net-d.budget)+'.':'Net includes the full fee.'):
      hints[d.reason]+' No order opened. No fee charged.','ttWhy');
    const row=add(box,'div',null,'ttTicketData');
    card(row,'Cash before',usd(d.balance));card(row,'Order budget',usd(d.budget));
    card(row,'Reserved before',usd(d.reserved));card(row,'Shared cap',usd(d.cap));
    if(e){
      card(row,'Planned risk',usd(d.planned));
      card(row,'Round-trip fee',usd(e.fees));card(row,'Net at exit',signed(e.net),tone(e.net));
      card(row,'Cash after exit',usd(e.balance));
    }
    const occupants=run.exits.filter(x=>x.n<d.n&&x.t>=d.entry).map(x=>run.decisions[x.n-1]);
    if(occupants.length){
      add(box,'p','Open immediately before this decision','ttSmall');
      const list=add(box,'div',null,'ttActions');
      for(const o of occupants)action(list,names[o.slug]+' · '+usd(o.planned)+' ↗',()=>pick(o.n));
    }
    const actions=add(box,'div',null,'ttActions');
    action(actions,'Copy decision',copy).id='ttCopySignal';
    action(actions,run.exits.length?'Back to chart':'Back to results',showChart);
    add(actions,'a','Inspect solo ↗').href=termsLink(d.slug,d);
    add(box,'p','Solo replay uses a separate balance with the same account terms. Fills and order sizes may change.','ttSmall');
  }
  function apply(next,identity,push){
    const result=H1Team.simulate(tape,next);
    const match=identity?result.decisions.find(x=>same(x,identity)):null;
    if(identity&&!match)throw Error('No corresponding signal.');
    player?.destroy();ledger?.destroy();
    request=next;run=result;selected=match;
    $('ttTool').hidden=false;
    $('ttLoad').hidden=true;
    populate();summary();contributions();
    TeamPriority.mount($('ttOrders'),tape,next,names,signed,links.write,bots=>{
      if(!dirty&&request===next)apply({...next,bots},selected,true);
    });
    player=TeamPlayer.mount($('ttPlayer'),run,request,pick);
    ledger=TeamLedger.mount($('ttLedger'),run,match?.n??null,pick);
    if(match&&match.reason==='filled')player.select(match.n);
    ticket(match);$('ttShare').textContent=match?'Copy decision':'Copy setup';
    updateUrl(push);
    if(push||match){
      if(compact.matches)$('ttConfig').open=false;
      focus(match?'ttTicket':'ttResult');
    }
  }
  function restore(){
    const state=links.read(location.hash);
    if(state){
      try{apply(state.request,state.ticket,false);return;}catch{/* Suppress unavailable or inconsistent histories. */}
    }
    request=null;player?.destroy();ledger?.destroy();selected=null;
    $('ttLoad').hidden=$('ttTool').hidden=true;$('ttJump').disabled=$('ttShare').disabled=true;
    $('ttLab').removeAttribute('href');$('ttLab').setAttribute('aria-disabled','true');
    notice('Portfolio unavailable. This link is incomplete or belongs to a different experiment. Reset to run the default account.');
  }
  async function copy(){
    if(dirty||!request)return;
    const before=epoch,url=new URL('/hourly/portfolio/'+links.write(request,selected),location.href).href;
    try{
      await navigator.clipboard.writeText(url);
      if(epoch===before)notice('Copied the exact portfolio link.');
    }catch{
      if(epoch!==before)return;
      notice('Copy the selected link below.');
      const field=$('ttUrl');field.value=url;field.hidden=false;field.focus();field.select();
    }
  }
  $('ttForm').oninput=preview;
  $('ttForm').onchange=preview;
  $('ttForm').onsubmit=e=>{
    e.preventDefault();
    const next=preview();
    if(!next){
      const invalid=$('ttForm').querySelector('[aria-invalid]');
      invalid.focus({preventScroll:true});
      invalid.scrollIntoView({block:'center'});
      return;
    }
    const keep=selected&&next.bots.includes(selected.slug);
    const dropped=selected&&!keep?names[selected.slug]:null;
    apply(next,keep?selected:null,true);
    if(dropped)$('ttRemoval').textContent=dropped+' was removed. The previous decision has been cleared.';
  };
  $('ttReset').onclick=()=>apply(links.read('').request,null,true);
  $('ttShare').onclick=copy;
  function showChart(){
    const slider=$('ttPlayer').querySelector('.tpPlot input[type=range]');
    if(!slider){focus('ttResult');return;}
    slider.focus({preventScroll:true});
    const plot=slider.closest('.tpPlot');
    if(innerHeight<700)plot.scrollIntoView({block:'start'});
    else focus('ttPlayer');
  }
  $('ttJump').onclick=showChart;
  $('ttReverse').onclick=()=>{
    const root=$('ttPicks');
    for(const row of [...root.children].reverse())root.append(row);
    preview();
  };
  $('ttUndo').onclick=()=>{populate();fields.deposit.focus();};
  addEventListener('hashchange',restore);
  restore();
})();

}
