if(self.H1_TAPE?.revision!=="412fec862f344a7b57d850bc"){
const notice=document.getElementById("swLoading");
notice.textContent="The recorded history could not be verified. Reload to try again. ";
const link=document.createElement("a");link.href="/hourly/";link.textContent="View the recorded strategies";notice.append(link);
}else{
self.H1_REV="97b888a62c5c1e55732e1421";self.H1_ACCOUNT_REV="412fec862f344a7b57d850bc";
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
})(self);

// H1 budget search v1. The account model owns execution and cash rounding.
(function (root) {
  'use strict';
  const slugs = ['ema', 'rsi', 'channel', 'bands', 'regime'];
  const modes = ['fixed', 'compound'];
  const fields = ['deposit','step','fee','mode','bot','lo','hi','stride','min','cap','goal'];
  const terms = ['deposit','mode','risk','step','fee'];
  const summary = ['id','slug','terms','train','check','full','reason'];
  const metrics = ['net','fees','closed','fills','skips','over'];
  const start = Date.UTC(2026,0,1), end = Date.UTC(2026,11,1);
  const july = Date.UTC(2026,6,1), cutoff = july - 72*3600000;

  function exact(obj, keys) {
    return obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
      Reflect.ownKeys(obj).length === keys.length &&
      keys.every(k => Object.prototype.hasOwnProperty.call(obj,k));
  }

  function integer(n, low, high = Number.MAX_SAFE_INTEGER) {
    return Number.isSafeInteger(n) && n >= low && n <= high;
  }

  function plan(request) {
    if (!exact(request,fields)) throw new TypeError('Expected the complete H1 search request.');
    const {deposit,step,fee,mode,bot,lo,hi,stride,min,cap,goal} = request;
    if (!integer(deposit,100,100000) || ![1,10].includes(step) || !integer(fee,0,500) ||
        (mode !== 'both' && !modes.includes(mode)) || (bot !== 'all' && !slugs.includes(bot)) ||
        !integer(lo,10,200) || !integer(hi,lo,200) || ![1,5,10].includes(stride) ||
        !integer(min,1,500) || !integer(cap,1,10000) || !['net','dd'].includes(goal)) {
      throw new RangeError('H1 search settings are outside the allowed ranges.');
    }
    // At most five rules × two modes × 191 distinct basis-point values.
    const jobs = [];
    for (const slug of slugs) {
      if (bot !== 'all' && bot !== slug) continue;
      for (const sizing of modes) {
        if (mode !== 'both' && mode !== sizing) continue;
        for (let risk = lo; risk <= hi; risk += stride) {
          jobs.push({id:slug+'-'+sizing+'-'+risk, slug, terms:{deposit,mode:sizing,risk,step,fee}});
        }
      }
    }
    return jobs;
  }

  function windows(tape) {
    if (!tape || tape.version !== 1 || typeof tape.revision !== 'string' ||
        !/^[0-9a-f]{24}$/.test(tape.revision) || !exact(tape.books,slugs)) {
      throw new TypeError('Expected versioned H1 candidate evidence.');
    }
    const periods = {};
    for (const slug of slugs) {
      const source = tape.books[slug];
      if (!Array.isArray(source)) throw new TypeError('Missing H1 candidate list.');
      const train = [], check = [], full = [];
      for (const row of source) {
        if (!Array.isArray(row) || row.length !== 7 || !integer(row[0],start,end-1) ||
            !integer(row[1],row[0],end-1) || (row[4] !== null && !integer(row[4],row[1],end-1))) {
          throw new RangeError('Invalid H1 candidate dates.');
        }
        // Snapshot each candidate once. No running job observes later input edits.
        const candidate = row.slice();
        full.push(candidate);
        if (candidate[0] < cutoff) {
          if (candidate[4] !== null && candidate[4] >= july) {
            throw new RangeError('A training exit reaches the July check window.');
          }
          train.push(candidate);
        } else if (candidate[0] >= july) check.push(candidate);
      }
      periods[slug] = {train,check,full};
    }
    return periods;
  }

  function replay(job, rows) {
    const {net,fees,closed,trades,decisions} = root.H1Model.simulate(job.slug,rows,job.terms);
    let over = 0;
    for (const d of decisions) {
      if (d.trade !== null && -trades[d.trade-1].net > d.budget) over++;
    }
    return {net,fees,closed,fills:trades.length,skips:decisions.length-trades.length,over};
  }

  function screen(train, min, cap) {
    if (!train.fills) return 'empty';
    if (train.fills < min) return 'activity';
    // At exact equality H1Model divides before multiplying by 100. Recognize
    // that representation too, without rounding away an actual excess loss.
    const equal = train.closed === cap/10000*100;
    return train.closed > cap/100 && !equal ? 'drawdown' : null;
  }

  function engine(request,tape) {
    const jobs = plan(request), data = windows(tape);
    const {min,cap} = request;
    function at(index) {
      if (!integer(index,0,jobs.length-1)) throw new RangeError('Unknown H1 search index.');
      const job = jobs[index], book = data[job.slug];
      const train = replay(job,book.train);
      const check = replay(job,book.check);
      const full = replay(job,book.full);
      return {id:job.id, slug:job.slug, terms:{...job.terms}, train, check, full,
              reason:screen(train,min,cap)};
    }
    return {total:jobs.length,at};
  }

  function coverage(period, account) {
    if (!exact(period,metrics)) throw new TypeError('Incomplete H1 period.');
    const {net,fees,closed,fills,skips,over} = period;
    const charge = account.fee*account.step;
    if (!Number.isSafeInteger(net) || !integer(fills,0) || !integer(skips,0) ||
        !Number.isSafeInteger(fills+skips) || !integer(over,0,fills) ||
        !integer(fees,charge*fills,account.fee*1000*fills) || (charge && fees%charge) ||
        (fills ? !Number.isFinite(closed) || closed < 0 : closed !== null || net !== 0)) {
      throw new RangeError('Inconsistent H1 period.');
    }
    if (fills === 1) {
      // Skips leave the deposit intact in either mode. Match H1Model's exact
      // division order for drawdown. A loss equal to the budget fits it.
      const loss = Math.max(0,-net);
      const drawdown = loss/(account.deposit*10000)*100;
      const breaches = loss > account.deposit*account.risk ? 1 : 0;
      if (closed !== drawdown || over !== breaches) {
        throw new RangeError('Inconsistent single-fill H1 period.');
      }
    }
    return fills+skips;
  }

  function rank(request,rows) {
    const jobs = plan(request);
    if (!Array.isArray(rows) || rows.length !== jobs.length) throw new RangeError('Incomplete H1 search.');
    const excluded = {empty:0,activity:0,drawdown:0}, eligible = [];
    let previous;
    for (let i=0; i<jobs.length; i++) {
      const job = jobs[i], row = rows[i];
      if (!exact(row,summary) || row.id !== job.id || row.slug !== job.slug ||
          !exact(row.terms,terms) || !terms.every(k => row.terms[k] === job.terms[k])) {
        throw new RangeError('H1 results do not match the requested order and terms.');
      }
      // The three sample sizes must agree across all sizing choices for a rule.
      const train = coverage(row.train,job.terms);
      const check = coverage(row.check,job.terms);
      const full = coverage(row.full,job.terms);
      if (train+check > full || (previous && previous.slug === job.slug &&
          (previous.train !== train || previous.check !== check || previous.full !== full))) {
        throw new RangeError('Inconsistent H1 candidate counts.');
      }
      previous = {slug:job.slug,train,check,full};
      const reason = screen(row.train,request.min,request.cap);
      if (reason !== row.reason) throw new RangeError('Inconsistent H1 screening result.');
      if (reason === null) eligible.push(i);
      else excluded[reason]++;
    }
    eligible.sort((i,j) => {
      const a = rows[i].train, b = rows[j].train;
      const net = b.net-a.net, dd = a.closed-b.closed;
      return (request.goal === 'net' ? net || dd : dd || net) || i-j;
    });
    return {ranked:eligible.map(i => rows[i]),excluded};
  }

  root.H1Search = Object.freeze({plan,engine,rank});
})(self);

self.WALK_REVISION="e1613cd46b5e0b12f48a00f9";
// Bind the selection rule and the exact signal to the walk data, never to a shortlist position.
;((root)=>{
  'use strict';
  function codec(revision){
    const search=H1Links.codec(revision);
    function write(request,quarter='2024Q1',side='check',signal=null){
      if(!/^202(?:[45]Q[1-4]|6Q[1-3])$/.test(quarter)||!['train','check'].includes(side)||
         (signal!==null&&(!Number.isSafeInteger(signal)||signal<=0||signal%3600000)))
        throw RangeError('Invalid quarter, period or signal.');
      return search.write(request).replace('#s=','#wf=')+'&quarter='+quarter+'&side='+side+
        (signal===null?'':'&signal='+signal);
    }
    function read(hash){
      if(hash==='')return {request:{...H1Links.base},quarter:'2024Q1',side:'check',signal:null};
      if(typeof hash!=='string'||hash.length>320)return null;
      const params=new URLSearchParams(hash.slice(1));
      const quarter=params.get('quarter'),side=params.get('side');
      const signal=params.has('signal')?Number(params.get('signal')):null;
      const parsed=search.read(hash.split('&quarter=')[0].replace('#wf=','#s='));
      try{
        return parsed&&!parsed.id&&write(parsed.request,quarter,side,signal)===hash?
          {request:parsed.request,quarter,side,signal}:null;
      }catch{return null;}
    }
    return Object.freeze({write,read});
  }
  root.WalkLinks=Object.freeze({codec});
})(self);

self.H1_RULES={"ema":{"name":"EMA Cross","color":"#ffca53"},"rsi":{"name":"RSI Recovery","color":"#53e4fa"},"channel":{"name":"Channel Breakout","color":"#ff9289"},"bands":{"name":"Band Reentry","color":"#87efae"},"regime":{"name":"Regime Switch","color":"#c4abff"}};
// Canonical account search links. A stale selection never silently becomes rank one.
;(()=>{
  'use strict';
  const base=Object.freeze({deposit:1000,step:1,fee:70,mode:'both',bot:'all',lo:10,hi:200,stride:1,min:20,cap:1000,goal:'net'});
  const keys=Object.keys(base);
  const fields={deposit:0,fee:1,lo:2,hi:2,cap:2,min:0};
  function form(req){
    const raw={};
    for(const k of keys){
      const places=fields[k];
      raw[k]=places?(req[k]/10**places).toFixed(k==='fee'?2:places):String(req[k]);
    }
    return raw;
  }
  function parse(raw){
    const req={};
    for(const k of keys){
      if(typeof base[k]==='string'){req[k]=raw[k];continue;}
      const text=String(raw[k]).trim(),places=fields[k]||0;
      const [whole,f='']=text.split('.');
      const valid=text.length<=12&&/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)&&!/[1-9]/.test(f.slice(places));
      req[k]=valid?Number((whole||'0')+f.slice(0,places).padEnd(places,'0')):NaN;
    }
    const bounds={
      deposit:[100,100000,'Use whole dollars from $100 to $100,000.'],
      fee:[0,500,'Use $0–$50 per lot in $0.10 steps.'],
      lo:[10,200,'Start at 0.10%–2.00% in steps of 0.01%.'],
      hi:[req.lo,200,'End at or above the starting risk, up to 2.00%.'],
      min:[1,500,'Use a whole number from 1 to 500 training trades.'],
      cap:[1,10000,'Set a drawdown limit from 0.01% to 100.00%.']
    };
    for(const [k,[low,high,message]] of Object.entries(bounds)){
      if(!Number.isSafeInteger(req[k])||req[k]<low||req[k]>high)
        throw Object.assign(new RangeError(message),{field:k});
    }
    H1Search.plan(req);
    return req;
  }
  function codec(revision){
    if(!/^[a-f0-9]{24}$/.test(revision))throw Error('Missing solver revision.');
    function write(request,id=null){
      const jobs=H1Search.plan(request),q=new URLSearchParams({s:revision});
      for(const k of keys)q.set(k,String(request[k]));
      if(id!==null){
        if(!jobs.some(job=>job.id===id))throw Error('Selection outside the search.');
        q.set('pick',id);
      }
      return '#'+q;
    }
    function read(hash){
      if(hash==='')return {request:{...base},id:null};
      if(typeof hash!=='string'||hash.length>256)return null;
      const q=new URLSearchParams(hash.slice(1)),request={},id=q.get('pick');
      for(const k of keys)request[k]=typeof base[k]==='string'?q.get(k):Number(q.get(k));
      try{return hash===write(request,id)?{request,id}:null;}catch{return null;}
    }
    return {read,write};
  }
  const lab=(data,row)=>'/hourly/lab/#'+new URLSearchParams({h1:data.revision,bot:row.slug,
    deposit:row.terms.deposit,mode:row.terms.mode,risk:row.terms.risk,step:row.terms.step,fee:row.terms.fee,sort:'net'});
  self.H1Links=Object.freeze({base,parse,form,codec,lab});
})();
;
// The controller never publishes a partial ranking. Keep one bounded job at a time.
;(()=>{
  'use strict';
  const batch=16;
  let serial=0;
  function create({request,tape,revision,progress,complete,fail,prefix=[]}){
    const req=Object.freeze({...request});
    const plan=H1Search.plan(req),total=plan.length,token=++serial;
    if(total>1910||!Array.isArray(prefix)||prefix.length>=total||
        !prefix.every((r,i)=>r.id===plan[i].id))throw Error('Invalid search prefix.');
    tape=structuredClone(tape);
    const rows=structuredClone(prefix),initial=rows.length;
    let active=true,paused=false,busy=true,ready=false,worker=null,channel=null,engine=null;
    let timer,hold=0,batches=0,fallback=false;
    const start=performance.now();
    let running=start;
    function stats(){
      const ms=hold+(paused?0:performance.now()-running);
      const n=rows.length-initial, eta=batches>=3&&n>0?(total-rows.length)*ms/n:null;
      return {total,count:rows.length,initial,paused,fallback,ms,eta,batches};
    }
    function clear(){
      clearTimeout(timer);
      worker?.terminate();worker=null;
      channel?.port1.close();channel?.port2.close();channel=null;engine=null;
    }
    function finish(){
      if(!active)return;
      active=false;clear();
      let result;
      try{result=H1Search.rank(req,rows);}
      catch{fail('Incomplete or inconsistent results. Run a fresh search.');return;}
      complete({request:req,rows,...result,stats:stats()});
    }
    function reject(){
      if(!active)return;
      active=false;clear();rows.length=0;
      fail('This search could not be verified. No partial result was applied.');
    }
    function accept(start,part){
      if(!active)return;
      if(!busy||start!==rows.length||!Array.isArray(part)||part.length!==Math.min(total-rows.length,batch)||
         part.some((r,i)=>r?.id!==plan[start+i].id))return reject();
      busy=false;rows.push(...part);batches++;
      progress(stats());
      pump();
    }
    function watchdog(){
      clearTimeout(timer);
      timer=setTimeout(()=>useCPU(),5000);
    }
    function useCPU(){
      if(!active||fallback)return;
      clear();
      // Recompute the interrupted search from its original sealed prefix.
      fallback=true;rows.length=initial;batches=0;busy=false;
      try{
        engine=H1Search.engine(req,tape);
        channel=new MessageChannel();
        channel.port1.onmessage=()=>{
          if(!active)return;
          if(paused){busy=false;progress(stats());return;}
          const at=rows.length,part=[];
          try{
            for(let i=at;i<Math.min(at+batch,total);i++)part.push(engine.at(i));
          }catch{return reject();}
          accept(at,part);
        };
      }catch{return reject();}
      progress(stats());pump();
    }
    function pump(){
      if(!active||paused||busy)return;
      if(rows.length===total)return finish();
      busy=true;
      if(fallback){channel.port2.postMessage(null);return;}
      try{
        watchdog();
        worker.postMessage({type:'next',token,revision,start:rows.length});
      }catch{useCPU();}
    }
    function init(){
      if(!active)return;
      busy=true;progress(stats());
      if(!active)return;
      try{
        worker=new Worker('/h1-worker.js?v='+revision,{name:'GoldBots H1 search'});
        worker.onerror=e=>{e.preventDefault();useCPU();};
        worker.onmessageerror=useCPU;
        worker.onmessage=({data})=>{
          if(!active||fallback)return;
          clearTimeout(timer);
          if(!data||data.token!==token||data.revision!==revision)return useCPU();
          if(data.type==='ready'&&!ready&&data.total===total&&rows.length===initial&&!batches){
            ready=true;
            busy=false;progress(stats());pump();
          }else if(data.type==='rows'&&ready)accept(data.start,data.rows);
          else useCPU();
        };
        watchdog();
        worker.postMessage({type:'init',token,revision,start:initial,request:req,tape});
      }catch{useCPU();}
    }
    queueMicrotask(init);
    return Object.freeze({
      pause(){
        if(!active||paused)return;
        hold+=performance.now()-running;paused=true;progress(stats());
      },
      resume(){
        if(!active||!paused)return;
        running=performance.now();paused=false;progress(stats());pump();
      },
      cancel(){
        if(!active)return;
        active=false;clear();rows.length=0;
      },
      snapshot(){
        if(!active||!paused||rows.length===total)return null;
        return {request:req,rows:structuredClone(rows)};
      }
    });
  }
  self.H1Jobs=Object.freeze({create});
})();
;
// Optional paused H1 searches. SHA-256 detects accidental changes only.
// The caller owns persistence and must verify the completed job before display.
;(function(root) {
  'use strict';
  const limit = 2*1024*1024;
  const periods = ['train','check','full'];

  function requireValid(ok) {
    if (!ok) throw new TypeError('Invalid or damaged H1 checkpoint.');
  }

  function pin(revision) {
    if (typeof revision !== 'string' || !/^[0-9a-f]{24}$/.test(revision) ||
        (root.H1_REV !== undefined && root.H1_REV !== revision)) {
      throw new RangeError('Unexpected H1 solver revision.');
    }
  }

  // Copy only own data fields in wire order. Never serialize caller hooks.
  function field(obj,key) {
    const d = Object.getOwnPropertyDescriptor(obj,key);
    requireValid(d && d.enumerable && 'value' in d);
    return d.value;
  }

  function record(obj,schema) {
    const keys = schema.split(' ');
    requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
      Reflect.ownKeys(obj).length === keys.length);
    const copy = {};
    for (const key of keys) copy[key] = field(obj,key);
    return copy;
  }

  function snapshot(input,prefix,revision) {
    const request = record(input,'deposit step fee mode bot lo hi stride min cap goal');
    const plan = root.H1Search.plan(request);
    const total = plan.length;
    requireValid(Array.isArray(prefix) && prefix.length < total &&
      Reflect.ownKeys(prefix).length === prefix.length+1);
    const rows = [];
    for (let i=0; i<prefix.length; i++) {
      const row = record(field(prefix,i),'id slug terms train check full reason');
      requireValid(row.id === plan[i].id);
      row.terms = record(row.terms,'deposit mode risk step fee');
      for (const key of periods) row[key] = record(row[key],'net fees closed fills skips over');
      rows.push(row);
    }

    // Each contiguous rule/mode block is a complete plan ending at its last
    // saved risk. Reuse the solver's financial checks and discard the ranking.
    const coverage = new Map();
    for (let i=0; i<rows.length;) {
      const {slug,terms:{mode}} = plan[i];
      let end = i+1;
      while (end<rows.length && plan[end].slug===slug && plan[end].terms.mode===mode) end++;
      const sub = {...request,bot:slug,mode,hi:plan[end-1].terms.risk};
      root.H1Search.rank(sub,rows.slice(i,end));
      const counts = periods.map(k=>rows[i][k].fills+rows[i][k].skips).join(',');
      requireValid(!coverage.has(slug) || coverage.get(slug) === counts);
      coverage.set(slug,counts);
      i = end;
    }
    return {version:1,revision,request,total,rows};
  }

  function bytes(text) {
    if (typeof text !== 'string' || text.length>limit) throw new RangeError('Expected JSON up to 2 MiB.');
    const data = new TextEncoder().encode(text);
    if (data.length>limit) throw new RangeError('Checkpoint exceeds 2 MiB.');
    return data;
  }

  async function seal(request,rows,revision,pick=null) {
    pin(revision);
    const body = snapshot(request,rows,revision);
    if(pick!==null){
      requireValid(typeof pick==='string' && root.H1Search.plan(body.request).some(job=>job.id===pick));
      body.pick=pick;
    }
    const subtle = (root.crypto || globalThis.crypto)?.subtle;
    if (!subtle) throw new Error('Saving or restoring a checkpoint requires Web Crypto.');
    const digest = await subtle.digest('SHA-256',bytes(JSON.stringify(body)));
    pin(revision);
    requireValid(digest.byteLength === 32);
    const sha256 = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    const text = JSON.stringify({...body,sha256});
    bytes(text);
    return text;
  }

  async function open(text,revision) {
    pin(revision);
    bytes(text);
    let data;
    try { data = JSON.parse(text); }
    catch { throw new TypeError('Malformed H1 checkpoint JSON.'); }
    requireValid(data && data.version===1 && data.revision===revision);
    const {request,rows} = data;
    // Exact canonical bytes also reject duplicate keys, extra fields and a
    // claimed total different from what the current solver generates.
    const pick=Object.hasOwn(data,'pick')?data.pick:null;
    requireValid(text === await seal(request,rows,revision,pick));
    return pick===null?{request,rows}:{request,rows,pick};
  }

  root.H1Checkpoint = Object.freeze({seal,open});
})(self);
;
// Classic worker or page. H1Search validates the complete snapshot before export.
;(function(root){
  'use strict';
  const periods=['train','check','full'];
  const contract={
    market:'XAUUSD H1', evidence:'Retrospective simulation. All windows have been viewed.',
    utc:'Signal due dates in UTC. Start and end inclusive. Before fields exclude the boundary at 00:00 UTC.',
    train:{start:'2026-01-01',end:'2026-06-30',dueBefore:'2026-06-28',exitBefore:'2026-07-01',bufferHours:72},
    check:{start:'2026-07-01',end:'2026-11-30',restart:'Flat at original deposit with warmed-up signals.'},
    full:{start:'2026-01-01',end:'2026-11-30',bufferHours:0,continuous:true},
    books:'Independent books per trial and period. Train excludes June 28-30 signals. Full includes the buffer. Never add train and check results.',
    currency:'USD',unitsPerUSD:10000,
    units:'Deposit in whole USD. Net and fees in 1/10000 USD. Step is the minimum and increment in 0.001 lots. Fee is round trip per 0.001 lot in cash units.',
    sizing:'100 oz per lot. Risk, lo, hi, stride and cap in basis points. Fixed uses initial cash, compound uses last closed cash. Floor budget to cash units and volume to steps. Minimum risk = (unit stop + fee) x step. Steps = floor(budget / minimum risk). Maximum 1 lot.',
    execution:'Recorded candidates. One position. Skip invalid stop, occupied (including same-tick exits), late over 60 seconds, minimum size or insufficient cash. Reject unaffordable plans without resizing. No margin, swap or stop-out model.',
    cash:'Nonpositive cash blocks new fills. Planned loss = stop risk plus fees. Net = gross less one round-trip fee per filled volume. Skips incur no fee.',
    closed:'Maximum closed-balance drawdown in percent from peak including initial deposit. Null without fills. No intratrade drawdown.',
    over:'Count of net losses strictly above the order budget.',
    ranking:'Train only. Exclude empty, then fills below min, then closed above cap. Goal net maximizes net, dd minimizes closed. Break ties by higher net, lower closed, then generation order. Ranked IDs are best first.'
  };

  function requireValid(ok){
    if(!ok) throw new TypeError('Invalid H1 receipt input.');
  }
  // Copy only own data fields in schema order. Never serialize input objects or hooks.
  function value(obj,k){
    const d=Object.getOwnPropertyDescriptor(obj,k);
    requireValid(d && d.enumerable && 'value' in d);
    return d.value;
  }
  function copy(obj,fields){
    const keys=fields.split(' ');
    requireValid(obj && typeof obj==='object' && !Array.isArray(obj) && Reflect.ownKeys(obj).length===keys.length);
    return Object.fromEntries(keys.map(k=>[k,value(obj,k)]));
  }
  function usd(n){
    const s=String(Math.abs(n)).padStart(5,'0');
    return (n<0?'-':'')+s.slice(0,-4)+'.'+s.slice(-4);
  }

  function create(input,results,revision){
    requireValid(typeof revision==='string' && /^[0-9a-f]{24}$/.test(revision));
    const request=copy(input,'deposit step fee mode bot lo hi stride min cap goal');
    const jobs=root.H1Search.plan(request);
    requireValid(Array.isArray(results) && results.length===jobs.length &&
      Reflect.ownKeys(results).length===jobs.length+1);
    const rows=jobs.map((_,i)=>{
      const r=copy(value(results,i),'id slug terms train check full reason');
      r.terms=copy(r.terms,'deposit mode risk step fee');
      for(const p of periods) r[p]=copy(r[p],'net fees closed fills skips over');
      return r;
    });
    const {ranked,excluded}=root.H1Search.rank(request,rows);
    const ranks=new Map(ranked.map((r,i)=>[r.id,i+1]));
    const schema='h1-search-v1';
    const json=JSON.stringify({schema,revision,contract,request,rows,ranked:[...ranks.keys()],excluded})+'\n';
    const fields=['net_usd','fees_usd','closed_dd_pct','fills','skips','over_budget'];
    const header=['generation','rank','exclusion','id','slug','mode','risk_bp','deposit_usd',
      'min_step_lots','round_trip_usd_per_lot','goal','min_train_fills','max_train_closed_dd_bp',
      'requested_bot','requested_mode','lo_bp','hi_bp','stride_bp','schema','revision',
      'study','books','usd_per_unit','start_utc','train_due_before_utc','buffer_hours',
      'train_exit_before_utc','check_start_utc','end_utc_inclusive',
      ...periods.flatMap(p=>fields.map(k=>p+'_'+k))];
    const {deposit,step,fee,goal,min,cap,bot,mode,lo,hi,stride}=request;
    const {train,check,full}=contract;
    const common=[usd(deposit*10000),(step/1000).toFixed(3),usd(fee*1000),goal,min,cap,bot,
      mode,lo,hi,stride,schema,revision,'retrospective_XAUUSD_H1',
      'independent_flat_check_continuous_full','0.0001',train.start,train.dueBefore,
      train.bufferHours,train.exitBefore,check.start,full.end];
    // Cells are validated numeric values, closed enums, generated IDs or fixed literals.
    const lines=[header.join(',')];
    rows.forEach((r,i)=>{
      const cells=[i+1,ranks.get(r.id),r.reason,r.id,r.slug,r.terms.mode,r.terms.risk,...common];
      for(const p of periods){
        const m=r[p];
        cells.push(usd(m.net),usd(m.fees),m.closed,m.fills,m.skips,m.over);
      }
      lines.push(cells.join(','));
    });
    return {json,csv:lines.join('\r\n')+'\r\n'};
  }
  root.H1Receipt=Object.freeze({create});
})(self);
;
;(() => {
  'use strict';
  const mounted = new WeakMap();
  const styles = {
    ema:['EMA Cross','#ffca53','M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'],
    rsi:['RSI Recovery','#53e4fa','M0 -5L5 0 0 5 -5 0Z'],
    channel:['Channel Breakout','#ff9289','M-3.6 -3.6h7.2v7.2h-7.2Z'],
    bands:['Band Reentry','#87efae','M0 -5L4.8 3.5H-4.8Z'],
    regime:['Regime Switch','#c4abff','M-4.6 -1.7H-1.7V-4.6H1.7V-1.7H4.6V1.7H1.7V4.6H-1.7V1.7H-4.6Z']
  };
  const count = new Intl.NumberFormat('en-US').format;
  const tick = new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:5}).format;
  const pct = n => n === null ? '—' : n>0 && n<.01 ? '<0.01%' : n.toFixed(2)+'%';
  const cash = n => (n<0?'−':n>0?'+':'')+'$'+count(Math.floor(Math.abs(n)/10000))+'.'+
    String(Math.abs(n)%10000).padStart(4,'0');
  const risk = row => pct(row.terms.risk/100)+' '+row.terms.mode;
  const axis = n => n>0 && n<.0001 ? n.toExponential(1) : tick(n);

  function add(parent,tag,cls,text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text!==undefined) node.textContent = text;
    parent.append(node);
    return node;
  }
  function svg(parent,tag,attrs={}) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    parent.append(node);
    return node;
  }
  function rule(slug) {
    const [fallback,ink,d] = styles[slug];
    const {name,color} = self.H1_RULES?.[slug] || {};
    return {name:typeof name==='string' && name.trim() ? name : fallback,
      ink:Object.values(styles).some(s=>s[1]===color) ? color : ink,d};
  }
  function mark(parent,bot) {
    const icon = svg(parent,'svg',{viewBox:'-7 -7 14 14','aria-hidden':true,class:'hfMark'});
    svg(icon,'path',{d:bot.d,fill:bot.ink});
  }

  // Both axes include zero. Net ticks stay in integer cash units. A constant
  // zero outcome uses a neutral scale with no artificial spread between dots.
  function scale(lo,hi,n,floor) {
    if (lo===hi) return floor ? [-10000,0,10000] : [0,1];
    const raw = Math.max(floor,(hi-lo)/n);
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1,2,5,10].find(x=>x*power>=raw)*power;
    const a = Math.floor(lo/step), b = Math.ceil(hi/step);
    return Array.from({length:b-a+1},(_,i)=>(a+i)*step);
  }

  function prepare(rows) {
    if (!Array.isArray(rows) || rows.length>1910) throw new RangeError('Expected a ranked shortlist.');
    const index = new Map();
    for (const [i,r] of rows.entries()) {
      if (!r || typeof r.slug!=='string' || !Object.hasOwn(styles,r.slug) || !['fixed','compound'].includes(r.terms?.mode) ||
          !Number.isInteger(r.terms.risk) || r.terms.risk<10 || r.terms.risk>200 ||
          r.id!==r.slug+'-'+r.terms.mode+'-'+r.terms.risk || index.has(r.id) || r.reason!=null)
        throw new RangeError('Invalid or duplicate setting.');
      for (const period of ['train','check']) {
        const p = r[period];
        if (!p || !Number.isSafeInteger(p.net) || !Number.isSafeInteger(p.fills) || p.fills<0 ||
            (p.fills ? !Number.isFinite(p.closed) || p.closed<0 :
              period==='train' || p.closed!==null || p.net!==0))
          throw new RangeError('Invalid period result.');
      }
      index.set(r.id,i);
    }
    return index;
  }

  function mount(root,rows,selectedId,onPick) {
    const index = prepare(rows);
    if (onPick!=null && typeof onPick!=='function') throw new TypeError('Expected a selection handler.');
    mounted.get(root)?.destroy();
    root.replaceChildren();
    const box = add(root,'div','h1Frontier');
    box.setAttribute('role','group');
    box.setAttribute('aria-label','Historical performance map');
    const abort = new AbortController();
    const listen = (node,event,handler) => node.addEventListener(event,handler,{signal:abort.signal});
    let observer;
    function destroy() {
      if (abort.signal.aborted) return;
      abort.abort();
      observer?.disconnect();
      box.remove();
      mounted.delete(root);
    }
    const api = {destroy,select};
    mounted.set(root,api);
    if (!rows.length) {
      add(box,'div','hfEmpty','No settings met the training filters. There are no results to plot.').setAttribute('role','status');
      return api;
    }

    function button(parent,text,label,action) {
      const b = add(parent,'button','',text);
      b.type = 'button';
      b.setAttribute('aria-label',label);
      listen(b,'click',action);
      return b;
    }
    const bots = new Map(Object.keys(styles).filter(s=>rows.some(r=>r.slug===s)).map(s=>[s,rule(s)]));
    const label = i => '#'+count(i+1)+' · '+bots.get(rows[i].slug).name+' · '+risk(rows[i]);
    const top = add(box,'div','hfTop');
    const brand = add(top,'div','hfBrand');
    const logo = svg(brand,'svg',{viewBox:'0 0 28 24','aria-hidden':true});
    for (const [cx,cy,r] of [[4,19,3],[16,18,2],[9,9,2.5],[17,11,3],[24,4,3.5]])
      svg(logo,'circle',{cx,cy,r});
    add(brand,'strong','','Performance map');
    const bar = add(top,'div','hfBar');
    const train = button(bar,'Training','Training · January to June',()=>show('train'));
    const check = button(bar,'Later check','Later check · July to November',()=>show('check'));
    const note = add(box,'div','hfNote');
    const layout = add(box,'div','hfLayout');
    const stage = add(layout,'div','hfStage');
    const heading = add(stage,'div','hfHeading');
    add(heading,'b','','↑ Net USD');
    const tally = add(heading,'span');
    const plot = svg(stage,'svg',{class:'hfPlot',role:'img'});
    add(stage,'div','hfX','Closed drawdown →');
    const rail = add(layout,'div','hfRail');
    const steps = add(rail,'div','hfSteps');
    const position = add(steps,'div','hfRank');
    add(position,'span','','Training rank');
    const rank = add(position,'b');
    const nav = add(steps,'div','hfNav');
    const prev = button(nav,'‹','Previous training rank',()=>pick(current-1));
    const seek = add(nav,'input');
    seek.type = 'range';
    seek.min = 1;
    seek.max = rows.length;
    seek.disabled = rows.length===1;
    seek.setAttribute('aria-label','Training rank');
    const next = button(nav,'›','Next training rank',()=>pick(current+1));
    const info = add(rail,'div','hfInfo');
    info.setAttribute('role','status');
    const name = add(info,'div','hfName');
    const budget = add(info,'div','hfBudget');
    const results = add(info,'div','hfResults');
    function stat(text) {
      const item = add(results,'div');
      add(item,'span','',text);
      return add(item,'b');
    }
    const net = stat('Net after fees'), dd = stat('Closed drawdown'), fills = stat('Fills');
    const missing = add(info,'div','hfMissing');
    const detail = add(layout,'div','hfDetail');
    const hint = add(detail,'div','hfHint');
    const options = add(detail,'div','hfOptions');
    const prompt = add(options,'b');
    const choice = add(options,'select');
    const cancel = button(options,'×','Cancel point selection',()=>reset());
    const legend = add(layout,'div','hfLegend');
    for (const bot of bots.values()) {
      const item = add(legend,'span');
      mark(item,bot);
      add(item,'span','',bot.name);
    }
    const summary = add(box,'div','hfSummary');
    let period, points, groups, focus, layoutBox, pending, hover, choicesFor;
    let current = index.get(selectedId) ?? 0;
    let committed = current;
    const pointText = p => cash(p.net)+' · '+pct(p.closed)+' DD';

    function show(key) {
      if (key===period) return;
      period = key;
      train.setAttribute('aria-pressed',key==='train');
      check.setAttribute('aria-pressed',key==='check');
      note.textContent = key==='train' ? 'Jan–Jun 2026 UTC · Signals due June 28–30 excluded.' :
        'Jul–Nov 2026 UTC · Retrospective check from the original deposit. Training ranks stay fixed.';
      // Only exact, unrounded coordinates can share a point. Preserve every
      // original rank, including accounts with no measurable later drawdown.
      const byValue = new Map();
      groups = rows.map((row,i)=>{
        const {net,closed} = row[key];
        if (closed===null) return null;
        const id = net+':'+closed;
        if (!byValue.has(id)) byValue.set(id,{net,closed,ids:[]});
        const point = byValue.get(id);
        point.ids.push(i);
        return point;
      });
      points = [...byValue.values()];
      const skipped = groups.filter(p=>!p).length;
      const stats = count(rows.length)+(rows.length===1?' setting':' settings')+' · '+
        count(points.length)+(points.length===1?' point':' points');
      tally.textContent = stats;
      plot.setAttribute('aria-label',(key==='train'?'Training':'Later check')+' net USD by closed drawdown. '+
        stats+'. Use training rank to inspect each result.');
      summary.textContent = 'Drawdown uses closed balances.'+
        (points.some(p=>p.ids.length>1) ? ' Rings mark settings with identical net and drawdown.' : '')+
        (points.some(p=>p.ids.some(i=>rows[i].slug!==rows[p.ids[0]].slug)) ?
          ' White points include multiple strategies.' : '')+
        (skipped ? ' No later fills for '+count(skipped)+(skipped===1?' setting':' settings')+
          '. These results appear by rank only.' : '');
      pending = hover = focus = choicesFor = null;
      update();
      draw();
    }

    function draw() {
      const w = plot.clientWidth, h = plot.clientHeight;
      if (abort.signal.aborted || !w || !h) return;
      plot.setAttribute('viewBox','0 0 '+w+' '+h);
      plot.replaceChildren();
      if (!points.length) {
        svg(plot,'text',{x:w/2,y:h/2,'text-anchor':'middle'}).textContent = 'No fills in this period';
        return;
      }
      const nets = points.map(p=>p.net);
      const ys = scale(Math.min(0,...nets),Math.max(0,...nets),5,1);
      const xs = scale(0,Math.max(...points.map(p=>p.closed)),Math.max(2,Math.floor((w-65)/80)),0);
      const bg = svg(plot,'g'), grid = svg(plot,'g',{class:'hfGrid'});
      const text = (value,anchor) => {
        const t = svg(plot,'text',{'text-anchor':anchor});
        t.textContent = value;
        return t;
      };
      const yLabels = ys.map(n=>text((n<0?'−':'')+'$'+axis(Math.abs(n)/10000),'end'));
      const xLabels = xs.map(n=>text(axis(n)+'%','middle'));
      const width = el=>Math.ceil(el.getComputedTextLength());
      const left = Math.max(...yLabels.map(width))+16;
      const right = w-Math.max(13,width(xLabels.at(-1))/2+2);
      const top = 14, bottom = h-32;
      const x = n=>left+(right-left)*n/xs.at(-1);
      const y = n=>top+(bottom-top)*(ys.at(-1)-n)/(ys.at(-1)-ys[0]);
      layoutBox = {left,bottom};
      for (const [start,end,fill] of [[top,y(0),'#183036'],[y(0),bottom,'#362431']])
        svg(bg,'rect',{x:left,y:start,width:right-left,height:end-start,fill,opacity:.43});
      const line = (x1,y1,x2,y2,zero)=>svg(grid,'line',{x1,y1,x2,y2,class:zero?'hfZero':''});
      yLabels.forEach((t,i)=>{
        const py = y(ys[i]);
        t.setAttribute('x',left-13);
        t.setAttribute('y',py+4);
        line(left,py,right,py,!ys[i]);
      });
      let end = -1;
      xLabels.forEach((t,i)=>{
        const px = x(xs[i]), half = width(t)/2;
        line(px,top,px,bottom,!i);
        if (i && i<xs.length-1 && (px-half<end+9 || px+half>right-width(xLabels.at(-1))/2-9))
          return t.remove();
        t.setAttribute('x',px);
        t.setAttribute('y',h-7);
        end = px+half;
      });
      const marks = svg(plot,'g',{class:'hfDots'});
      const size = points.length>450 ? .66 : points.length>120 ? .8 : 1;
      for (const p of points) {
        p.x = x(p.closed);
        p.y = y(p.net);
        const bot = bots.get(rows[p.ids[0]].slug);
        const mixed = p.ids.some(i=>rows[i].slug!==rows[p.ids[0]].slug);
        const fill = mixed ? '#f0f5ff' : bot.ink;
        const dot = svg(marks,'g',{transform:'translate('+p.x+' '+p.y+') scale('+size+')'});
        if (p.ids.length>1) svg(dot,'circle',{r:6.5,stroke:fill,fill:'none'});
        svg(dot,'path',{d:mixed?styles.ema[2]:bot.d,fill});
      }
      focus = svg(plot,'g',{class:'hfFocus'});
      hover = null;
      highlight();
    }

    function highlight() {
      const p = hover || pending || groups[current];
      hint.dataset.idle = !hover && !pending;
      hint.textContent = !p ? 'No fills for this setting. Drawdown is unavailable.' :
        pending?.near ? 'Several points overlap here. Choose a setting by training rank.' :
        hover || pending ? (p.ids.length===1 ? label(p.ids[0]) : count(p.ids.length)+' settings')+
          ' · '+pointText(p) : 'Select a point or use the slider to explore by training rank.';
      if (!focus) return;
      focus.replaceChildren();
      if (!p) return;
      const {x,y} = p.near || p;
      const color = hover || pending ? '#fff' : bots.get(rows[current].slug).ink;
      svg(focus,'path',{d:'M'+layoutBox.left+' '+y+'H'+x+'V'+layoutBox.bottom,
        stroke:color,fill:'none','stroke-dasharray':'4 4'});
      svg(focus,'circle',{cx:x,cy:y,r:12,fill:color,'fill-opacity':.14});
      svg(focus,'circle',{cx:x,cy:y,r:9,stroke:'#070e19','stroke-width':4,fill:'none'});
      svg(focus,'circle',{cx:x,cy:y,r:9,stroke:color,'stroke-width':2,fill:'none'});
    }

    function choices() {
      const p = pending || groups[current];
      options.hidden = !p || p.ids.length<2;
      if (options.hidden) return;
      if (choicesFor!==p || cancel.hidden===Boolean(pending)) {
        choicesFor = p;
        const slug = rows[p.ids[0]].slug;
        const alike = p.ids.every(i=>rows[i].slug===slug);
        const title = count(p.ids.length)+(p.near?' nearby settings':' settings at this point')+
          (alike ? ' · '+bots.get(slug).name : '');
        prompt.textContent = title;
        choice.setAttribute('aria-label',title);
        const list = document.createDocumentFragment();
        if (pending) list.append(new Option('Choose a setting…',''));
        for (const i of p.ids) {
          const text = alike ? '#'+count(i+1)+' · '+risk(rows[i]) : label(i);
          list.append(new Option(text+(p.near?' · '+pointText(groups[i]):''),rows[i].id));
        }
        choice.replaceChildren(list);
      }
      choice.value = pending ? '' : rows[current].id;
      cancel.hidden = !pending;
    }
    function update() {
      const r = rows[current], bot = bots.get(r.slug), p = r[period];
      rank.textContent = '#'+count(current+1)+' / '+count(rows.length);
      seek.value = current+1;
      seek.setAttribute('aria-valuetext',label(current)+' · '+(p.fills?pointText(p):'No fills'));
      prev.setAttribute('aria-disabled',!current);
      next.setAttribute('aria-disabled',current===rows.length-1);
      name.replaceChildren();
      mark(name,bot);
      add(name,'b','',bot.name);
      budget.textContent = risk(r)+' risk';
      net.textContent = cash(p.net);
      net.dataset.sign = Math.sign(p.net);
      dd.textContent = pct(p.closed);
      dd.title = p.closed===null ? 'Unavailable' : p.closed+'%';
      fills.textContent = count(p.fills);
      missing.textContent = p.fills ? '' : 'No later fills';
      choices();
      highlight();
    }
    function reset() {
      const inside = options.contains(document.activeElement);
      pending = hover = null;
      update();
      if (inside && (options.hidden || document.activeElement!==choice)) seek.focus({preventScroll:true});
    }
    function select(id) {
      if (abort.signal.aborted || !index.has(id)) return false;
      current = committed = index.get(id);
      reset();
      return true;
    }
    function pick(i) {
      if (!rows[i]) return;
      const changed = i!==committed;
      if (current!==i || pending || hover) select(rows[i].id);
      else committed = i;
      if (changed) onPick?.(rows[i].id);
    }
    function hit(e) {
      const rect = plot.getBoundingClientRect();
      const x = (e.clientX-rect.left)*plot.clientWidth/rect.width;
      const y = (e.clientY-rect.top)*plot.clientHeight/rect.height;
      let best = e.pointerType==='touch'?22:15, nearest = null;
      for (const point of points) {
        const d = Math.hypot(x-point.x,y-point.y);
        if (d<best) { best = d; nearest = point; }
      }
      return nearest;
    }
    listen(plot,'pointermove',e=>{
      if (e.pointerType!=='mouse' || pending) return;
      const p = hit(e);
      if (p!==hover) { hover=p; highlight(); }
    });
    listen(plot,'pointerleave',()=>{ hover=null; highlight(); });
    listen(plot,'click',e=>{
      const p = hit(e);
      if (!p) return reset();
      // Separate screen-space ambiguity from an identical numerical outcome.
      // A tight cluster remains multiple dots even on a narrow phone.
      const radius = e.pointerType==='touch' ? 4 : 1.25;
      const near = points.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<radius);
      if (near.length===1 && p.ids.length===1) return pick(p.ids[0]);
      hover = null;
      pending = near.length>1 ? {near:p,ids:near.flatMap(q=>q.ids).sort((a,b)=>a-b)} :
        p.ids.includes(current) ? null : p;
      choices();
      highlight();
      choice.focus({preventScroll:true});
      choice.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    listen(choice,'change',()=>pick(index.get(choice.value)));
    // Keep a scrub local until release so one drag makes one host selection.
    listen(seek,'input',()=>{
      current = Number(seek.value)-1;
      reset();
    });
    listen(seek,'change',()=>pick(Number(seek.value)-1));
    listen(options,'keydown',e=>{ if (e.key==='Escape') reset(); });
    show('train');
    observer = new ResizeObserver(draw);
    observer.observe(plot);
    document.fonts?.ready.then(draw);
    return api;
  }
  self.H1Frontier = Object.freeze({mount});
})();
;
;(() => {
  'use strict';
  const mounted = new WeakMap();
  const start = Date.UTC(2026,0,1), end = Date.UTC(2026,11,1);
  const cutoff = Date.UTC(2026,5,28), july = Date.UTC(2026,6,1);
  const periods = [
    ['train','Training','Jan–Jun 2026 UTC. The 72-hour buffer excludes signals due June 28–30. All training exits precede July 1.'],
    ['check','Later check','Jul–Nov 2026 UTC. A separate account starts flat at the original deposit with warmed-up signals.'],
    ['full','Full history','Jan–Nov 2026 UTC. One continuous account includes June 28–30. Adding the other periods would give a different test.']
  ];
  const integer = Number.isSafeInteger;
  const count = (n,unit) => n+' '+unit+(n===1?'':'s');
  function usd(n) {
    const x = Math.abs(n);
    return (n<0?'−':n>0?'+':'')+'$'+Math.floor(x/10000).toLocaleString('en-US')+'.'+String(x%10000).padStart(4,'0');
  }
  function check(ok) {
    if (!ok) throw Error();
  }
  function verify(row,tape) {
    const {slug,terms,id} = row;
    check(row.reason===null && row.train.fills>0 && ['ema','rsi','channel','bands','regime'].includes(slug) &&
      ['fixed','compound'].includes(terms.mode) && id===slug+'-'+terms.mode+'-'+terms.risk);
    check(tape.version===1 && typeof tape.revision==='string' && /^[0-9a-f]{24}$/.test(tape.revision) &&
      Array.isArray(tape.books[slug]));
    const books = {train:[],check:[],full:[]};
    for (const candidate of tape.books[slug]) {
      check(Array.isArray(candidate) && candidate.length===7);
      const [due,entry,,,exit] = candidate;
      check(integer(due) && due>=start && integer(entry) && entry>=due && entry<end &&
        (exit===null || integer(exit) && exit>=entry && exit<end));
      books.full.push(candidate);
      if (due<cutoff) {
        check(exit===null || exit<july); // Including candidates skipped by this account.
        books.train.push(candidate);
      } else if (due>=july) books.check.push(candidate);
    }
    return periods.map(([key])=>{
      const rows = books[key], expected = row[key];
      const run = self.H1Model.simulate(slug,rows,{...terms});
      const {decisions,trades,net,fees,closed} = run;
      check(run.slug===slug && Object.keys(terms).every(k=>run.terms[k]===terms[k]));
      check(decisions.length===rows.length && expected.fills===trades.length &&
        expected.skips===rows.length-trades.length && expected.net===net &&
        expected.fees===fees && expected.closed===closed);
      let n=0, sum=0, paid=0, over=0;
      const months = new Map(), wins = [];
      for (const [i,d] of decisions.entries()) {
        if (d.trade===null) continue;
        const t = trades[n++];
        check(d.trade===n && t.due===rows[i][0] && t.t===rows[i][4]);
        check(integer(t.t) && integer(t.net) && integer(t.fees) && integer(d.budget));
        if (-t.net>d.budget) over++;
        sum+=t.net;
        paid+=t.fees;
        const stamp = new Date(t.t).toISOString();
        const month = stamp.slice(0,7);
        const m = months.get(month) || {label:month,net:0,fills:0};
        m.net+=t.net;
        m.fills++;
        check(integer(m.net) && integer(sum) && integer(paid));
        months.set(month,m);
        if (t.net>0) wins.push({label:'Trade #'+n+' · '+stamp.slice(0,16).replace('T',' ')+' UTC',net:t.net,fills:1});
      }
      check(n===trades.length && expected.over===over && sum===net && paid===fees);
      // Fills arrive in exit order. A strict comparison keeps the earliest tie.
      function best(units) {
        const top = units.reduce((a,b)=>(!a || b.net>a.net) ? b : a,null);
        if (top) check(integer(net-top.net));
        return top;
      }
      return {net,n,months:months.size,trade:best(wins),month:best([...months.values()].filter(m=>m.net>0))};
    });
  }

  function add(root,tag,text,cls) {
    const node = document.createElement(tag);
    if (text!=null) node.textContent = text;
    if (cls) node.className = cls;
    root.append(node);
    return node;
  }
  function amount(root,n) {
    add(root,'strong',usd(n),n>0?'hcUp':n<0?'hcDown':'');
  }
  function removal(root,label,unit,data) {
    const card = add(root,'div',null,'hcCard');
    add(card,'h3','Without the best '+label);
    if (!unit) {
      add(card,'p','No profitable '+label+' to remove.');
      return;
    }
    const left = data.n-unit.fills, net = data.net-unit.net;
    add(card,'p',unit.label+(label==='month'?' · '+count(unit.fills,'fill'):''));
    if (!left) {
      add(card,'b','No fills remain');
      add(card,'p','Removed '+usd(unit.net));
      return;
    }
    amount(card,net);
    add(card,'p','Change '+usd(-unit.net)+' · '+count(left,'fill')+' left');
    if (data.net>0 && net<=0) add(card,'b','Profit erased','hcFlag');
  }
  function render(root,row,data) {
    const {risk,mode} = row.terms;
    const name = self.H1_RULES?.[row.slug]?.name || row.slug.toUpperCase();
    add(root,'p',name+' · '+(risk/100).toFixed(2)+'% '+mode+' risk · Historical simulation','hcName');
    const bar = add(root,'div',null,'hcBar');
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','Inspection period');
    const panel = add(root,'div');
    panel.setAttribute('aria-live','polite');
    panel.setAttribute('aria-atomic','true');
    const buttons = periods.map(([,label],i)=>{
      const b = add(bar,'button',label);
      b.type = 'button';
      b.onclick = ()=>show(i);
      b.onkeydown = e=>{
        const n = {ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key];
        if (!Number.isInteger(n)) return;
        e.preventDefault();
        buttons[n].focus();
        show(n);
      };
      return b;
    });
    function show(i) {
      buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
      panel.replaceChildren();
      const d = data[i];
      add(panel,'p',periods[i][2]);
      if (!d.n) {
        add(panel,'p','No fills in this period. Neither removal has a sample.','hcName');
        return;
      }
      const base = add(panel,'div',null,'hcBase');
      add(base,'span','Net after fees');
      amount(base,d.net);
      add(base,'span',count(d.n,'fill')+' · '+count(d.months,'exit month'));
      const pair = add(panel,'div',null,'hcPair');
      removal(pair,'trade',d.trade,d);
      removal(pair,'month',d.month,d);
    }
    show(0);
    add(root,'p','Each removal keeps other fills, sizes and fees fixed, even with compounding. Months use UTC exits. Earliest exit breaks ties. All periods have been reviewed.');
  }
  function mount(root,row,tape) {
    mounted.get(root)?.();
    const box = document.createElement('details');
    box.className = 'h1Concentration';
    const title = add(box,'summary');
    add(title,'b','Profit concentration');
    add(title,'span','Without the best trade or month');
    const body = add(box,'div',null,'hcBody');
    box.ontoggle = ()=>{
      body.replaceChildren();
      if (!box.open) return;
      try {
        render(body,row,verify(row,tape));
      } catch {
        body.replaceChildren();
        add(body,'p','Could not verify this selection against the historical record. Run the search again.').setAttribute('role','alert');
      }
    };
    function cleanup() {
      if (mounted.get(root)!==cleanup) return;
      mounted.delete(root);
      box.ontoggle = null;
      body.replaceChildren();
      box.remove();
    }
    mounted.set(root,cleanup);
    root.replaceChildren(box);
    return cleanup;
  }
  self.H1Concentration = Object.freeze({mount});
})();
;
// Compare one qualified row against a moving reference or a pinned row from this search.
;(()=>{
  'use strict';
  const installed=new WeakMap();
  const names={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',bands:'Band Reentry',regime:'Regime Switch'};
  const reasons={minimum:'Minimum lot over budget',occupied:'Position open',late:'Late',
    invalid_stop:'Invalid stop',cash:'Insufficient cash'};
  const periods={
    full:['Continuous','Jan–Nov 2026 UTC. One continuous account per setting, including June 28–30.'],
    train:['Training','Jan–Jun 2026 UTC. The 72-hour buffer excludes signals due June 28–30.'],
    check:['Later check','Jul–Nov 2026 UTC. Each account restarts flat at its original deposit.']
  };
  const metrics=['net','closed','fees','fills','skips','over'];
  const labels=['Net after fees','Closed drawdown','Fees','Fills','Skips','Over budget'];
  const cutoff=Date.UTC(2026,5,28), july=Date.UTC(2026,6,1);
  const title=r=>self.H1_RULES?.[r.slug]?.name||names[r.slug];
  const risk=t=>(t.risk/100).toFixed(2)+'% '+t.mode;
  const lots=q=>(q/1000).toFixed(3);
  const sign=n=>n<0?'−':n>0?'+':'';
  function usd(n,signed=false) {
    const s=String(Math.abs(n)).padStart(5,'0');
    return (signed||n<0?sign(n):'')+'$'+s.slice(0,-4)+'.'+s.slice(-4);
  }
  function check(ok){if(!ok) throw Error('Inconsistent comparison');}
  function add(parent,type,text,cls){
    const node=document.createElement(type);
    if(cls) node.className=cls;
    if(text!=null) node.textContent=text;
    parent.append(node);
    return node;
  }
  const div=(p,cls)=>add(p,'div',null,cls);
  function replay(row,tape,reference){
    const {slug,terms}=row;
    const windows={full:tape.books[slug],train:[],check:[]};
    for(const candidate of windows.full){
      const [due,entry,,,end]=candidate;
      check(due>=Date.UTC(2026,0,1)&&entry<Date.UTC(2026,11,1)&&(end===null||end<Date.UTC(2026,11,1)));
      if(due<cutoff){
        check(end===null||end<july);
        windows.train.push(candidate);
      }else if(due>=july) windows.check.push(candidate);
    }
    const out={slug,terms};
    for(const k of Object.keys(periods)){
      const run=self.H1Model.simulate(slug,windows[k],terms);
      const {net,closed,fees,trades,decisions}=run;
      const over=decisions.filter(d=>d.trade!==null&&-trades[d.trade-1].net>d.budget).length;
      const fills=trades.length;
      out[k]={net,closed,fees,fills,skips:decisions.length-fills,over};
      if(!reference) check(metrics.every(key=>out[k][key]===row[k][key]));
      if(k==='full') out.run=run;
    }
    return out;
  }

  function display(k,n,delta){
    if(n===null) return '—';
    if(k==='fees'||k==='net') return usd(n,delta||k==='net');
    const prefix=delta?sign(n):'';
    const abs=Math.abs(n);
    if(k==='closed') return prefix+(abs&&abs<0.0001?abs.toPrecision(2):+abs.toFixed(4))+(delta?' pp':'%');
    return prefix+abs;
  }
  function table(parent,a,b){
    const grid=div(parent,'hvMetrics');
    const head=div(grid,'hvLine hvHead');
    head.setAttribute('aria-hidden','true');
    const titles=['Before','After','Change'];
    for(const s of ['Metric',...titles]) add(head,'span',s);
    const list=add(grid,'dl');
    metrics.forEach((key,i)=>{
      const row=div(list,'hvLine');
      add(row,'dt',labels[i]);
      const missing=key==='net'&&(!a.fills||!b.fills);
      const delta=missing||a[key]===null||b[key]===null?null:b[key]-a[key];
      const values=[a,b].map(m=>key==='net'&&!m.fills?'No fills':display(key,m[key],false));
      values.push(display(key,delta,true));
      values.forEach((v,j)=>{
        const cell=add(row,'dd');
        add(cell,'small',titles[j]+' ');
        add(cell,'span',v);
      });
    });
    add(parent,'p','Change is after minus before. Drawdown changes use percentage points (pp). Over budget counts net losses above the trade budget.');
  }

  const fill=(run,d)=>d.trade===null?null:run.trades[d.trade-1];
  // The Lab identifies a decision by its original due timestamp, never a trade number.
  function detail(parent,run,i,label,revision){
    const d=run.decisions[i],t=fill(run,d),p=run.terms;
    const cell=div(parent,'hvCase');
    add(cell,'b',label+' · '+(t?lots(t.qty)+(t.qty===1000?' lot':' lots'):reasons[d.reason]));
    if(d.budget!==null) add(cell,'p','Budget '+usd(d.budget));
    if(t){
      const line=add(cell,'p','Planned '+usd(t.planned)+' · ');
      add(line,'span','Net '+usd(t.net,true));
      if(-t.net>d.budget) add(cell,'p','Loss over budget by '+usd(-t.net-d.budget));
    }
    else if(d.minimum!==null) add(cell,'p','Minimum risk '+usd(d.minimum));
    const a=add(cell,'a',label+' in Lab · #'+(i+1)+' ↗');
    a.href='/hourly/lab/#'+new URLSearchParams({h1:revision,bot:run.slug,deposit:p.deposit,
      mode:p.mode,risk:p.risk,step:p.step,fee:p.fee,sort:'net',signal:d.due});
  }
  function first(parent,a,b,revision){
    const wrap=div(parent,'hvFirst');
    add(wrap,'strong','First change · Continuous history');
    if(a.slug!==b.slug){
      add(wrap,'p','Different strategies generate different signals. Only the period totals are comparable.');
      return;
    }
    let change;
    const i=a.decisions.findIndex((d,j)=>{
      const e=b.decisions[j];
      check(d.due===e.due&&d.side===e.side);
      const x=fill(a,d),y=fill(b,e);
      if(d.reason!==e.reason) change='Action changed';
      else if(x?.qty!==y?.qty) change='Size changed';
      else if(x&&(-x.net>d.budget)!==(-y.net>e.budget)) change='Budget status changed';
      return !!change;
    });
    if(i<0){
      add(wrap,'p','Fill sizes, budget breaches and skip reasons match across all '+a.decisions.length+' signals.');
      return;
    }
    const d=a.decisions[i];
    add(wrap,'p','Decision #'+(i+1)+' · '+new Date(d.due).toISOString().slice(0,16).replace('T',' ')+
      ' UTC · '+(d.side===1?'Long':'Short')+' · '+change);
    const pair=div(wrap,'hvPair');
    detail(pair,a,i,'Before',revision);
    detail(pair,b,i,'After',revision);
  }

  function mount(root,rows,selectedId,tape,initial=null,onChange=null){
    installed.get(root)?.destroy();
    const box=document.createElement('details');
    box.className='h1Versus';
    const summary=add(box,'summary');
    add(summary,'b','Compare settings');
    const subtitle=add(summary,'span');
    const body=div(box,'hvBody');
    const byId=new Map();
    let active=true,selected=selectedId,pinned='',period='full',controls,menu,pin,notice,output;
    if(initial){
      pinned=initial.base;period=initial.period;box.open=initial.open;
    }
    function viewState(){
      if(!active||!byId.size||(!pinned&&period==='full'&&!box.open))return null;
      return {base:pinned,period,open:box.open};
    }
    const api={viewState,select(id){
      if(!active||!byId.has(id)) return;
      selected=id;
      render();
    },destroy(){
      if(!active) return;
      active=false;
      installed.delete(root);
      byId.clear();
      box.ontoggle=box.onclick=box.onchange=null;
      box.remove();
    }};
    installed.set(root,api);
    root.replaceChildren(box);
    function unavailable(){
      byId.clear();
      subtitle.textContent='Unavailable';
      body.replaceChildren();
      add(body,'p','The settings could not be verified against this history. Run a new search.').setAttribute('role','alert');
    }
    function setup(){
      check(Array.isArray(rows)&&rows.length<=1910&&tape.version===1&&typeof tape.revision==='string'&&
        /^[0-9a-f]{24}$/.test(tape.revision)&&(self.H1_ACCOUNT_REV===undefined||self.H1_ACCOUNT_REV===tape.revision));
      const common=rows[0].terms;
      for(const row of rows){
        const {id,terms:t,slug}=row;
        check(Object.hasOwn(names,slug)&&Array.isArray(tape.books[slug])&&
          ['fixed','compound'].includes(t.mode)&&row.reason===null&&row.train.fills>0&&
          id===slug+'-'+t.mode+'-'+t.risk&&!byId.has(id)&&
          ['deposit','fee','step'].every(k=>t[k]===common[k]));
        byId.set(id,{row,rank:byId.size+1});
      }
      check(byId.has(selected)&&(!pinned||byId.has(pinned))&&Object.hasOwn(periods,period));
    }
    function build(){
      controls=div(body,'hvControls');
      menu=add(add(controls,'label','Baseline'),'select');
      menu.autocomplete='off';
      menu.append(new Option('Reference · 0.50% fixed',''));
      const opts=document.createDocumentFragment();
      for(const {row,rank} of byId.values()){
        opts.append(new Option('#'+rank+' · '+title(row)+' · '+risk(row.terms),row.id));
      }
      menu.append(opts);
      const view=add(add(controls,'label','Period'),'select');
      view.autocomplete='off';
      for(const [k,[name]] of Object.entries(periods)) view.append(new Option(name,k));
      menu.value=pinned;view.value=period;
      pin=add(controls,'button');
      pin.type='button';
      notice=add(body,'p',null,'hvNotice');
      notice.setAttribute('role','status');
      output=div(body,'hvOutput');
      box.onchange=e=>{
        if(e.target===menu) pinned=menu.value;
        else if(e.target===view) period=view.value;
        else return;
        render();onChange?.();
      };
      box.onclick=e=>{
        if(e.target!==pin) return;
        pinned=pinned===selected?'':selected;
        menu.value=pinned;
        render();onChange?.();
      };
    }
    function render(){
      if(!active||!byId.size) return;
      try{
        const {row,rank}=byId.get(selected);
        const {slug,terms:p}=row;
        const prior=pinned?byId.get(pinned):byId.get(slug+'-fixed-50');
        subtitle.textContent=(pinned?'Pinned #'+prior.rank+' · '+title(prior.row)+' · '+risk(prior.row.terms):
          'Same strategy · 0.50% fixed reference');
        if(!box.open){
          output?.replaceChildren();
          if(notice) notice.textContent='';
          return;
        }
        if(!controls) build();
        pin.textContent=pinned===selected?'Use reference':'Pin selected';
        const standard={slug,terms:{...p,mode:'fixed',risk:50}};
        const before=replay(prior?.row||standard,tape,!prior);
        const after=replay(row,tape,false);
        output.replaceChildren();
        notice.textContent=pinned?(pinned===selected?'Pinned. Pick another setting in the training results.':
          'Baseline #'+prior.rank+' pinned for this search.'):'Reference follows the selected strategy.'+
          (prior?'':' It is outside the qualifying list.');
        const pair=div(output,'hvPair');
        function card(side,r,n){
          const c=div(pair,'hvCase');
          add(c,'small',side+(n?' · #'+n:''));
          add(c,'b',title(r));
          add(c,'span',risk(r.terms));
        }
        card(pinned?'Before · Pinned':'Before · Reference',before,prior?.rank);
        card('After · Selected',after,rank);
        add(output,'p','Both start at $'+p.deposit.toLocaleString('en-US')+' · '+lots(p.step)+
          ' lot minimum and step · $'+(p.fee/10).toFixed(2)+' per lot round trip');
        add(output,'p',periods[period][1]+' Historical simulation.');
        table(output,before[period],after[period]);
        first(output,before.run,after.run,tape.revision);
      }catch{unavailable();}
    }
    if(Array.isArray(rows)&&!rows.length) box.remove();
    else {
      try{setup();}catch{unavailable();}
      box.ontoggle=()=>{render();onChange?.();};
      render();
    }
    return api;
  }
  self.H1Versus=Object.freeze({mount});
})();
;
;(()=>{
  'use strict';
  const $=id=>document.getElementById('sw'+id);
  const rev=self.H1_REV,codec=H1Links.codec(rev),tape=self.H1_TAPE;
  Object.values(tape.books).forEach(book=>{book.forEach(Object.freeze);Object.freeze(book);});
  Object.freeze(tape.books);Object.freeze(tape);
  const form=$('Form'), config=$('Config'), media=matchMedia('(max-width:950px)');
  const names=Object.keys(H1Links.base), count=n=>n.toLocaleString('en-US');
  const label=slug=>H1_RULES[slug].name;
  const money=n=>(n<0?'−':'')+'$'+(Math.abs(n)/10000).toLocaleString('en-US',{minimumFractionDigits:4,maximumFractionDigits:4});
  const signed=n=>(n>0?'+':'')+money(n);
  const dd=n=>n===null?'—':n.toFixed(2)+'%';
  const risk=bp=>(bp/100).toFixed(2)+'%';
  const basis=mode=>({fixed:'initial',compound:'compounded',both:'initial & compounded'})[mode];
  const cls=n=>n>0?'swPlus':n<0?'swMinus':'';
  const timing=ms=>ms<1000?Math.round(ms)+' ms':(ms/1000).toFixed(1)+' s';
  const checkpointKey='goldbots:hourly:sweep:paused:v1';
  const perPage=8;
  let committed=null,selected=null,chart,reference,dispose,active=null,lastProgress=null,page=0;
  let draft=false,generation=0,copyId=0,requestedPick=null;
  function notice(message=''){
    ++copyId;
    $('Message').textContent=message;$('Message').hidden=!message;
    $('Manual').hidden=true;$('Manual').value='';
  }
  function focus(node){
    node.focus({preventScroll:true});node.scrollIntoView({block:'start'});
  }
  function add(root,tag,text,kind){
    const node=document.createElement(tag);if(kind)node.className=kind;
    if(text!=null)node.textContent=text;
    root.appendChild(node);
    return node;
  }
  function selectionHash(){
    const pair=reference?.viewState();
    const base=codec.write(committed.request,selected);
    return pair?base+'&vs='+(pair.base||'auto')+'&period='+pair.period+'&expanded='+Number(pair.open):base;
  }
  function parseLink(hash){
    const pair=/&vs=(auto|(?:ema|rsi|channel|bands|regime)-(?:fixed|compound)-[1-9]\d{1,2})&period=(train|check|full)&expanded=([01])$/.exec(hash);
    if(!pair)return codec.read(hash);
    const next=codec.read(hash.slice(0,pair.index));
    if(!next?.id)return null;
    return {...next,pair:{base:pair[1]==='auto'?'':pair[1],period:pair[2],open:pair[3]==='1'}};
  }
  function writeURL(push){
    const hash=selectionHash();
    if(hash!==location.hash)history[push?'pushState':'replaceState'](null,'',hash);
  }
  function explain(req){
    const last=req.lo+Math.floor((req.hi-req.lo)/req.stride)*req.stride;
    return [req.bot==='all'?'5 strategies':label(req.bot),'$'+count(req.deposit),
      risk(req.lo)+(last===req.lo?'':'–'+risk(last)+' every '+risk(req.stride)),
      basis(req.mode),req.step===1?'0.001 lot':'0.01 lot','$'+(req.fee/10).toFixed(2)+'/lot',
      '≥'+req.min+' trades','≤'+risk(req.cap)+' DD',req.goal==='net'?'highest net':'lowest DD'].join(' · ');
  }
  function preview(){
    let req,invalid;
    try{req=H1Links.parse(Object.fromEntries(new FormData(form)));}
    catch(e){invalid=e;}
    for(const name of names){
      const f=form.elements.namedItem(name),error=invalid?.field===name;
      if(error)f.setAttribute('aria-invalid','true');else f.removeAttribute('aria-invalid');
      if(error||name==='fee')f.setAttribute('aria-describedby',error?'swError':'swFee');
      else f.removeAttribute('aria-describedby');
    }
    const error=$('Error');
    const invalidLabel=invalid?.field&&form.elements.namedItem(invalid.field)?.closest('label');
    if(invalidLabel&&invalidLabel.nextElementSibling!==error)invalidLabel.after(error);
    error.textContent=invalid?.message||'';error.hidden=!invalid;
    draft=!req||!committed||names.some(k=>req[k]!==committed.request[k]);
    const busy=!!active,disable=busy||draft||!committed;
    $('Run').textContent=req?'Test '+count(H1Search.plan(req).length)+' settings':'Check inputs';
    $('Quick').hidden=!draft||busy;
    $('Quick').textContent=invalid?'Check':'Apply';
    $('Quick').setAttribute('aria-label',invalid?'Check inputs':'Apply · '+$('Run').textContent);
    $('Flag').hidden=draft&&!busy&&config.open;
    $('Share').disabled=$('Jump').disabled=disable;
    // The previous account is unavailable while a draft or an unfinished search is visible.
    for(const a of document.querySelectorAll('a[data-lab],#swLab,#swWalk')){
      if(disable&&!(a.hasAttribute('data-lab')&&!busy&&!committed&&!invalid&&
         names.every(k=>req[k]===H1Links.base[k]))){
        if(a.hasAttribute('href'))a.dataset.target=a.getAttribute('href');
        a.removeAttribute('href');a.setAttribute('aria-disabled','true');
        a.title='Apply or discard edits before leaving with these terms.';
      }else{
        if(!a.hasAttribute('href')&&a.dataset.target)a.setAttribute('href',a.dataset.target);
        a.removeAttribute('aria-disabled');a.removeAttribute('title');delete a.dataset.target;
      }
    }
    $('Undo').hidden=!draft||!committed;
    $('Flag').textContent=busy?(lastProgress?.paused?'Paused':'Running'):draft?'Unapplied':config.open?'Ready':'Edit +';
    $('Plot').inert=$('Result').inert=disable;
    $('App').classList.toggle('swPending',disable&&!!committed);
    $('Applied').textContent=committed?(disable?'Previous test · ':'')+explain(committed.request):'';
    $('Edit').disabled=busy;
    return req;
  }
  function setForm(req){
    for(const [k,v] of Object.entries(H1Links.form(req)))form.elements.namedItem(k).value=v;
    preview();
  }
  function showRows(){
    const table=$('Ranks'),rows=committed.ranked;
    table.replaceChildren();
    const pages=Math.ceil(rows.length/perPage);
    $('Pager').hidden=pages<=1;
    $('Page').textContent=count(page+1)+' / '+count(pages);
    $('Prev').disabled=page===0;
    $('Next').disabled=page+1>=pages;
    rows.slice(page*perPage,(page+1)*perPage).forEach((row,i)=>{
      const button=add(table,'button');
      button.dataset.key=row.id;
      button.setAttribute('aria-pressed',String(row.id===selected));
      const title=add(button,'span','#'+count(page*perPage+i+1)+'  '+label(row.slug));
      add(title,'small',risk(row.terms.risk)+' · '+basis(row.terms.mode));
      const cell=(key,value,className)=>{
        const slot=add(button,'span');add(slot,'small',key);add(slot,'b',value,className);
      };
      cell('Training net',signed(row.train.net),cls(row.train.net));
      cell('Trades',count(row.train.fills));
      cell('Closed DD',dd(row.train.closed));
      cell('Later net',row.check.fills?signed(row.check.net):'No fills',cls(row.check.net));
      button.onclick=()=>{pick(row.id);focus($('Detail'));};
    });
  }
  function detail(){
    dispose?.();dispose=null;
    const idx=committed.ranked.findIndex(row=>row.id===selected),row=committed.ranked[idx];
    for(const a of document.querySelectorAll('a[data-lab]')){
      a.href=row?H1Links.lab(tape,row):'/hourly/lab/';
      a.textContent=row?'Account lab':'Default lab';
    }
    $('Detail').hidden=$('Contrast').hidden=!row;
    if(!row)return;
    const brief=$('Contrast');
    brief.replaceChildren();
    add(brief,'span','#'+count(idx+1)+' · '+label(row.slug)+' · '+risk(row.terms.risk)+' '+basis(row.terms.mode));
    for(const [key,name] of [['train','Training'],['check','Later']]){
      const cell=add(brief,'span',name),m=row[key];
      add(cell,'b',m.fills?signed(m.net):'No fills',cls(m.net));
    }
    $('Rank').textContent='Training rank '+count(idx+1)+' / '+count(committed.ranked.length);
    $('Title').textContent=label(row.slug)+' · '+risk(row.terms.risk)+' '+basis(row.terms.mode);
    $('Lab').href=H1Links.lab(tape,row);
    const periods=$('Periods');periods.replaceChildren();
    for(const [key,name] of [['train','Jan–Jun · training'],['check','Jul–Nov · reset'],['full','Jan–Nov · continuous']]){
      const cell=add(periods,'div'),m=row[key];
      add(cell,'b',name);
      add(cell,'strong',m.fills?signed(m.net):'No fills',cls(m.net));
      add(cell,'p',m.fills+' filled · '+m.skips+' skipped · '+dd(m.closed)+' DD');
      add(cell,'p',money(m.fees)+' fees · '+m.over+' over budget');
    }
    const a=row.train.net,b=row.check.net;
    $('Comparison').textContent=(!row.check.fills?'No later fills.':
      a>0&&b<0?'A training gain became a loss on the later account.':
      a<0&&b>0?'A training loss became a gain on the later account.':
      'The later account started flat. Its results do not affect training rank.')+
      ' The continuous run carries its balance through June 28–30. Its result can differ from the sum of both periods.';
    dispose=H1Concentration.mount($('Concentration'),row,tape);
  }
  function pick(id){
    if(draft||active||selected===id)return;
    const idx=committed.ranked.findIndex(r=>r.id===id);
    if(idx<0)return;
    notice();selected=id;chart.select(id);reference?.select(id);
    page=Math.floor(idx/perPage);detail();showRows();writeURL(false);
  }
  function showStats(s){
    $('Load').max=s.total;$('Load').value=s.count;
    $('Controls').hidden=!active;
    $('Pause').textContent=s.paused?'Resume':'Pause';
    if(active)$('Flag').textContent=s.paused?'Paused':'Running';
    $('Store').hidden=!s.paused||s.count>=s.total;
    $('Progress').textContent=(s.paused?'Paused · ':'Testing ')+count(s.count)+' / '+count(s.total);
    $('Timing').textContent=(s.fallback?'CPU fallback':'CPU worker')+' · '+timing(s.ms)+
      (s.paused?'':s.eta===null?' · Estimating time':' · ~'+timing(s.eta)+' left');
  }
  function finished({ranked,stats}){
    showStats({...stats,count:stats.total});
    $('Progress').textContent=count(ranked.length)+' of '+count(stats.total)+' qualified';
    $('Timing').textContent=(stats.fallback?'CPU fallback':'CPU worker')+' · '+
      (stats.initial?'Resumed '+count(stats.initial)+' · ':'')+timing(stats.ms);
  }
  function render(result,id,route,move,pair){
    if(pair?.base&&!result.ranked.some(row=>row.id===pair.base)){
      unavailable('Comparison unavailable. The baseline does not qualify in this search.');return;
    }
    if(id!==null&&!result.ranked.some(row=>row.id===id)){
      unavailable('This setting does not qualify under the linked limits. Reset to run a new search.');
      return;
    }
    committed=result;
    const {ranked,stats,excluded,request}=result;
    selected=id||ranked[0]?.id||null;
    page=Math.max(0,Math.floor(ranked.findIndex(r=>r.id===selected)/perPage));
    finished(result);
    const reasons=$('Reasons');
    reasons.replaceChildren();reasons.hidden=false;
    for(const [n,key] of [[ranked.length,'Qualified'],[excluded.empty,'No fills'],[excluded.activity,'Too few trades'],[excluded.drawdown,'Above DD limit']]){
      const el=add(reasons,'div');add(el,'b',count(n));el.append(key);
    }
    $('NoResult').hidden=!!ranked.length;
    $('Explain').textContent=excluded.empty===stats.total?
      'No setting filled a training order. Check the minimum lot, deposit and risk budget.':
      'No account met all of the training limits. Review the counts below. The limits are unchanged.';
    $('Result').hidden=false;
    $('Walk').href='/hourly/walk-forward/'+WalkLinks.codec(self.WALK_REVISION).write(request);
    $('Report').textContent=count(stats.total)+' settings · '+count(3*stats.total)+
      ' account replays · '+count(stats.total-ranked.length)+' excluded · 0 native runs. '+
      'The downloads include every trial. Net is USD after fees. DD uses closed balances.';
    const gains=ranked.filter(x=>x.train.net>0);
    const later=gains.filter(x=>x.check.net>0).length;
    const losses=gains.filter(x=>x.check.net<0).length;
    const inactive=gains.filter(x=>!x.check.fills).length;
    const flat=gains.length-later-losses-inactive;
    $('Sensitivity').hidden=!ranked.length;
    $('Sensitivity').textContent=gains.length?
      count(gains.length)+' profitable in training · '+count(later)+' stayed profitable · '+
      count(losses)+' lost money later'+(flat?' · '+count(flat)+' broke even':'')+
      (inactive?' · '+count(inactive)+' had no later fills':'')+'. Settings share signals.':
      'No qualifying setting made money in training.';
    chart?.destroy();reference?.destroy();
    reference=ranked.length?H1Versus.mount($('Versus'),ranked,selected,tape,pair,()=>{
      if(committed&&!active&&!draft){notice();writeURL(false);}
    }):null;
    chart=ranked.length?H1Frontier.mount($('Plot'),ranked,selected,pick):null;
    detail();showRows();preview();
    if(route==='push')writeURL(true);
    else if(route==='reset')writeURL(false);
    if(move&&!draft){
      if(media.matches)config.open=false;
      if(media.matches||$('Meter').getBoundingClientRect().top<0)focus($('Meter'));
    }
  }
  function stop(){
    generation++;
    active?.cancel();active=null;
    $('Controls').hidden=true;
  }
  function status(text){
    $('Progress').textContent=text;$('Timing').textContent='';
    $('Load').value=0;
    preview();
  }
  function clear(){
    for(const a of document.querySelectorAll('a[data-lab]')){
      a.href='/hourly/lab/';a.textContent='Default lab';
    }
    reference?.destroy();reference=null;selected=committed=null;dispose?.();dispose=null;chart?.destroy();chart=null;
    $('Reasons').hidden=$('NoResult').hidden=$('Result').hidden=true;
    $('Ranks').replaceChildren();$('Plot').replaceChildren();$('Contrast').hidden=true;
  }
  function unavailable(reason){
    stop();clear();setForm(H1Links.base);status('No search loaded');notice(reason);
  }
  function search(request,{id=null,route='push',prefix=[],pair=null}={}){
    stop();notice();
    const ticket=generation;
    requestedPick=id;
    active=H1Jobs.create({
      request,tape,revision:rev,prefix,
      progress(s){
        if(ticket!==generation)return;
        lastProgress=s;showStats(s);
      },
      fail(message){
        if(ticket!==generation)return;
        stop();notice(message);status('Search stopped');
      },
      complete(result){
        if(ticket!==generation)return;
        active=null;
        render(result,id,route,route==='push',pair);
      }
    });
    preview();
  }
  function restore(){
    const next=parseLink(location.hash);
    if(!next)return unavailable('Search unavailable. Settings or version are missing or have changed. Reset for a new search.');
    stop();notice();clear();setForm(next.request);
    search(next.request,{id:next.id,route:'restore',pair:next.pair});
  }
  function cancel(){
    stop();status('Search cancelled');
    notice(committed?'The last completed result is still available.':'No results were applied. Run a new search.');
  }
  function reset(){
    stop();setForm(H1Links.base);search(H1Links.base);
  }
  function exportFile(format){
    if(!committed||active||draft)return;
    const source=H1Receipt.create(committed.request,committed.rows,rev)[format];
    const url=URL.createObjectURL(new Blob([source],{type:format==='csv'?'text/csv;charset=utf-8':'application/json'}));
    const a=add(document.body,'a');
    a.href=url;a.download='goldbots-h1-'+rev+'.'+format;a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  async function share(){
    if(!committed||active||draft)return;
    const url=location.origin+location.pathname+selectionHash();
    const n=++copyId;
    try{
      await navigator.clipboard.writeText(url);
      if(n===copyId)notice('Search link copied. It includes the account terms, filters and current selection.');
    }catch{
      if(n!==copyId)return;
      notice('Select and copy the search link.');
      const field=$('Manual');field.hidden=false;field.value=url;field.focus();field.select();
    }
  }
  function recovery(){
    try{
      $('Recovery').hidden=!sessionStorage.getItem(checkpointKey);
      $('RecoveryText').textContent='A paused search is available in this tab. Resuming replaces the saved checkpoint.';
    }catch{$('Recovery').hidden=true;}
  }
  async function store(){
    const save=active?.snapshot(),id=generation;
    if(!save)return;
    try{
      const data=await H1Checkpoint.seal(save.request,save.rows,rev,requestedPick);
      if(id!==generation||!active||!lastProgress.paused)return;
      sessionStorage.setItem(checkpointKey,data);recovery();
      notice('Progress saved in this tab. Reload and select Resume saved search to continue.');
    }catch{if(id===generation)notice('Progress could not be saved in this browser. You can still resume here.');}
  }
  async function resume(){
    const id=generation;
    try{
      const raw=sessionStorage.getItem(checkpointKey);
      const {request,rows,pick=null}=await H1Checkpoint.open(raw,rev);
      if(generation!==id||raw!==sessionStorage.getItem(checkpointKey))return;
      sessionStorage.removeItem(checkpointKey);recovery();setForm(request);
      search(request,{prefix:rows,id:pick});
    }catch{if(id===generation)notice('Saved progress unavailable or incompatible. Run a new search or delete the checkpoint.');}
  }
  $('Forget').onclick=()=>{
    try{sessionStorage.removeItem(checkpointKey);recovery();notice('Saved progress deleted.');}
    catch{notice('This browser blocked access to tab storage.');}
  };
  $('Resume').onclick=resume;
  $('Store').onclick=store;
  $('Share').onclick=share;
  $('Reset').onclick=reset;
  $('Jump').onclick=()=>focus($('NoResult').hidden?$('Result'):$('NoResult'));
  $('Cancel').onclick=cancel;
  $('Pause').onclick=()=>{
    if(!active)return;
    if(lastProgress.paused)active.resume();else active.pause();
  };
  $('Undo').onclick=()=>{
    if(!committed)return;
    stop();notice();setForm(committed.request);
    finished(committed);
    form.elements.namedItem('bot').focus();
  };
  $('Edit').onclick=()=>{config.open=true;form.elements.namedItem('step').focus();};
  $('JSON').onclick=()=>exportFile('json');
  $('CSV').onclick=()=>exportFile('csv');
  function turn(delta){
    const value=page+delta;
    if(!committed||active||draft||value<0||value*perPage>=committed.ranked.length)return;
    page=value;showRows();focus($('Ranks').firstElementChild);
  }
  $('Prev').onclick=()=>turn(-1);
  $('Next').onclick=()=>turn(1);
  form.onsubmit=e=>{
    e.preventDefault();
    const req=preview();
    if(!req){
      const f=form.querySelector('[aria-invalid=true]');
      f?.focus({preventScroll:true});f?.scrollIntoView({block:'center'});
      return;
    }
    if(media.matches)config.open=false;
    search(req);
  };
  form.oninput=()=>{
    notice();
    if(active)cancel();
    preview();
  };
  config.open=!media.matches;
  config.ontoggle=()=>{
    preview();
  };
  media.addEventListener('change',()=>{if(!media.matches||draft)config.open=true;});
  $('App').hidden=$('Actions').hidden=false;
  $('Loading').hidden=true;
  window.addEventListener('hashchange',restore);
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if(e.persisted)restore();});
  recovery();restore();
})();

}
