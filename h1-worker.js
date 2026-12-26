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

// One job per worker. Only the main thread may advance the cursor.
;(()=>{
  'use strict';
  let engine, token, cursor;
  self.onmessage=({data})=>{
    if(data.revision!==self.H1_REV)throw Error('Different optimizer revision.');
    if(!engine){
      if(data.type!=='init'||data.tape?.revision!==self.H1_ACCOUNT_REV)throw Error('Missing lab data.');
      engine=H1Search.engine(data.request,data.tape);
      token=data.token;
      cursor=data.start;
      if(!Number.isSafeInteger(cursor)||cursor<0||cursor>=engine.total)throw Error('Invalid start.');
      self.postMessage({type:'ready',token,revision:self.H1_REV,total:engine.total});
      return;
    }
    if(data.type!=='next'||data.token!==token||data.start!==cursor||cursor>=engine.total)
      throw Error('Out of order batch.');
    const start=cursor, end=Math.min(start+16,engine.total), rows=[];
    while(cursor<end)rows.push(engine.at(cursor++));
    self.postMessage({type:'rows',token,revision:self.H1_REV,start,rows});
  };
})();
