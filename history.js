(()=>{'use strict';
// The parent mounts after confirmation and owns the report parser and its results.
;(() => {
  'use strict';
  const mounts = new WeakMap();
  const MiB = 1024 * 1024;
  const sampleSize = 1024;
  const one = 'Choose exactly one file. Drop a closed positions CSV or an MT5 tester HTML report.';
  const next = 'Export a completed MT5 tester report or ask the owner for a closed positions CSV.';
  const program = 'Advisor identity and results are unknown. Programs cannot be opened, run or optimized here. ';
  const mismatch = 'This does not look like the selected history format. Renaming a binary or settings file cannot convert it. ';
  const csvTypes = new Set(['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/tab-separated-values']);
  const htmlTypes = new Set(['text/html', 'application/xhtml+xml']);

  // Refuse programs, settings, archives and conflicting metadata before reading any bytes.
  function classify(file) {
    const name = file.name.normalize('NFKC').toLowerCase();
    const type = file.type.split(';')[0].trim().toLowerCase();
    if (/\.(ex[45])\b/.test(name)) return {error:'Compiled advisor (EX4/EX5). ' + program + next};
    if (/\.(mq[45h])\b/.test(name)) return {error:'Advisor source (MQ4/MQ5/MQH). ' + program + next};
    if (/\.(set|ini)\b/.test(name)) return {error:'Settings describe inputs. They contain no verified fills. ' + next};
    if (/\.(exe|com|msi|dll|so|dylib|app|bat|cmd|ps1|sh|js|vbs|py|jar|bin|zip|7z|rar|gz|pdf|xls[xm]?)\b/.test(name) ||
        /[\p{C}\/\\:]/u.test(name)) return {error:'Unsupported program, archive or file name. ' + next};
    const csv = /\.csv$/i.test(file.name);
    if (!csv && !/\.html?$/i.test(file.name)) return {error:'Unknown file type. ' + next};
    if (type && type !== 'text/plain' && !(csv ? csvTypes : htmlTypes).has(type))
      return {error:'The file type conflicts with its extension. Binary files are unsupported. ' + next};
    if (!file.size) return {error:'This file is empty. ' + next};
    const limit = csv ? 16 : 32;
    if (file.size > limit * MiB)
      return {error:(csv ? 'CSV' : 'HTML') + ' exceeds ' + limit + ' MiB. Export a shorter period with complete trades.'};
    return {csv};
  }

  // Only test for a text header on an eligible report. Leave all rows, markup and
  // reconciliation to the parent parser. A slice can end partway through a character.
  async function historyHeader(file, csv) {
    const bytes = new Uint8Array(await file.slice(0, sampleSize).arrayBuffer());
    const little = (bytes[0] === 255 && bytes[1] === 254) || (!csv && bytes[1] === 0 && bytes[3] === 0);
    const big = csv && bytes[0] === 254 && bytes[1] === 255;
    const decoder = new TextDecoder(little ? 'utf-16le' : big ? 'utf-16be' : 'utf-8', {fatal:true});
    let text;
    try { text = decoder.decode(bytes, {stream:file.size > sampleSize}); }
    catch { return false; }
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufeff]/.test(text)) return false;
    if (!csv) {
      const start = text.trimStart().replace(/^(?:<!--[\s\S]*?-->\s*)+/, '');
      return /^<(?:!doctype\s+html|html)(?:\s|>)/i.test(start);
    }
    const lines = text.split(/\r\n?|\n/, 2);
    const first = /^(?:Positions|"Positions")$/i.test(lines[0].trim()) ? lines[1] : lines[0];
    return !!first && /^[ \t]*"? *(?:opened|closed|symbol|side|lots|profit|commission|swap|fee|stop_out|currency|time) *"? *(?:[,;\t])/i.test(first);
  }

  function mount(root, onFile, {onStart, onReject, onCancel} = {}) {
    if (!(root instanceof HTMLElement) || typeof onFile !== 'function') return () => {};
    mounts.get(root)?.();
    const controller = new AbortController();
    const {signal} = controller;
    const box = document.createElement('div');
    box.className = 'hi-intake';
    const add = (parent, tag, cls, label) => {
      const node = document.createElement(tag);
      node.className = 'hi-' + cls;
      if (label) node.textContent = label;
      if (tag === 'button') node.type = 'button';
      parent.append(node);
      return node;
    };
    const choose = add(box, 'button', 'zone');
    add(choose, 'span', 'icon', '↓').setAttribute('aria-hidden', 'true');
    const labels = add(choose, 'span', 'copy');
    add(labels, 'strong', 'title', 'Choose a file or drop it here');
    add(labels, 'span', 'formats', 'Positions CSV ≤ 16 MiB · MT5 HTML ≤ 32 MiB');
    const picker = add(box, 'input', 'file');
    picker.type = 'file';
    picker.accept = '.csv,.htm,.html';
    picker.hidden = true;
    add(box, 'div', 'privacy', 'Analyze positions or replay reported deals in this tab. No upload or saved copy.');
    const message = add(box, 'div', 'message');
    message.setAttribute('role', 'status');
    message.setAttribute('aria-atomic', 'true');
    const dismiss = add(box, 'button', 'dismiss', 'Reset selection');
    dismiss.hidden = true;
    root.append(box);

    let revision = 0;
    function enabled() {
      return !signal.aborted && !box.closest('[hidden],[inert],[aria-disabled="true"]') &&
        !choose.matches(':disabled') && !picker.matches(':disabled');
    }
    function reset() {
      if (message.textContent.startsWith('Checking')) onCancel?.();
      revision++;
      picker.value = '';
      delete box.dataset.drag;
      message.textContent = '';
      dismiss.hidden = true;
    }
    function reject(reason) {
      if (onReject) {
        message.textContent = '';
        dismiss.hidden = true;
        onReject(reason);
        return;
      }
      message.textContent = reason;
      dismiss.hidden = false;
    }
    async function select(files) {
      const file = files?.length === 1 ? files[0] : null;
      reset();
      if (!enabled()) return;
      onStart?.();
      if (!(file instanceof File) || file.webkitRelativePath) return reject(one);
      const {error, csv} = classify(file);
      if (error) return reject(error);
      const current = revision;
      message.textContent = 'Checking the history format locally…';
      dismiss.hidden = false;
      try {
        const valid = await historyHeader(file, csv);
        if (current !== revision || !enabled()) return;
        if (!valid) return reject(mismatch + next);
        message.textContent = '';
        dismiss.hidden = true;
        await onFile(file);
      } catch {
        if (current === revision && enabled()) reject('This history could not be read locally. ' + next);
      }
    }

    choose.addEventListener('click', () => {
      if (!enabled()) return;
      reset();
      picker.click();
    }, {signal});
    picker.addEventListener('change', () => select(picker.files), {signal});
    picker.addEventListener('cancel', reset, {signal});
    dismiss.addEventListener('click', () => { reset(); choose.focus(); }, {signal});
    box.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !dismiss.hidden) {
        e.preventDefault();
        reset();
        choose.focus();
      }
    }, {signal});
    for (const type of ['dragenter','dragover']) root.addEventListener(type, e => {
      e.preventDefault();
      const ok = enabled();
      if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? 'copy' : 'none';
      if (ok) box.dataset.drag = 'true';
    }, {signal});
    root.addEventListener('dragleave', e => {
      if (!root.contains(e.relatedTarget)) delete box.dataset.drag;
    }, {signal});
    root.addEventListener('drop', e => {
      e.preventDefault();
      e.stopPropagation();
      delete box.dataset.drag;
      if (!enabled()) return;
      const transfer = e.dataTransfer;
      const items = transfer?.items;
      if (items?.length && (items.length !== 1 || items[0].kind !== 'file' ||
          items[0].webkitGetAsEntry?.()?.isDirectory)) return select(null);
      select(transfer?.files);
    }, {signal});
    window.addEventListener('pagehide', reset, {signal});
    function cleanup() {
      if (signal.aborted) return;
      controller.abort();
      reset();
      box.remove();
      mounts.delete(root);
    }
    mounts.set(root, cleanup);
    return cleanup;
  }
  window.HistoryIntake = {mount};
})();

;(() => {
  'use strict';

  const months = 'January February March April May June July August September October November December'.split(' ');
  const dollars = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', signDisplay: 'exceptZero'});
  const compact = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', signDisplay: 'exceptZero', notation: 'compact', maximumFractionDigits: 1
  });
  const money = cents => dollars.format(cents / 100);
  const count = (n, label) => n.toLocaleString('en-US') + ' ' + label + (n === 1 ? '' : 's');
  const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const dayLabel = (month, day) => months[month.index].slice(0, 3) + ' ' + day.number;

  // The parser encodes wall-clock fields in milliseconds. There is no timezone conversion.
  function summarize(rows) {
    const days = new Map();
    for (const {closed, netCents} of rows) {
      if (!Number.isSafeInteger(closed) || Math.abs(closed) > 8640000000000000 ||
          !Number.isSafeInteger(netCents)) {
        throw new TypeError('Expected closing times and complete net cents');
      }
      const key = Math.floor(closed / 86400000);
      let day = days.get(key);
      if (!day) {
        day = {count: 0, net: 0};
        days.set(key, day);
      }
      day.count++;
      day.net += netCents;
      if (!Number.isSafeInteger(day.net)) throw new RangeError('Daily net exceeds cent precision');
    }

    const years = new Map();
    let active = 0, positive = 0, scale = 0;
    for (const key of [...days.keys()].sort((a, b) => a - b)) {
      const date = new Date(key * 86400000);
      const year = date.getUTCFullYear(), index = date.getUTCMonth();
      const day = days.get(key);
      day.number = date.getUTCDate();
      if (!years.has(year)) years.set(year, []);
      const list = years.get(year);
      let month = list.at(-1);
      if (!month || month.index !== index) {
        month = {index, year, days: [], net: 0, count: 0, best: day, ties: 0};
        list.push(month);
        active++;
      }
      month.days.push(day);
      month.count += day.count;
      month.net += day.net;
      if (!Number.isSafeInteger(month.net)) throw new RangeError('Monthly net exceeds cent precision');
      // Strict comparison keeps the earliest day when the largest signed totals tie.
      if (day.net > month.best.net) {
        month.best = day;
        month.ties = 0;
      }
      if (day.net === month.best.net) month.ties++;
    }
    for (const list of years.values()) {
      for (const month of list) {
        if (month.net > 0) positive++;
        scale = Math.max(scale, Math.abs(month.net));
        if (!Number.isSafeInteger(month.net - month.best.net)) throw new RangeError('Remaining net exceeds cent precision');
      }
    }
    return {years, active, positive, scale};
  }

  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }

  function amount(parent, net) {
    add(parent, 'strong', money(net)).dataset.tone = tone(net);
  }

  function drilldown(panel, month) {
    const {index, year, days, net, best, ties} = month;
    const title = months[index] + ' ' + year;
    const selected = dayLabel(month, best);
    panel.replaceChildren();
    const head = add(panel, 'div', null, 'hm-heading');
    add(head, 'b', title);
    amount(head, net);
    add(panel, 'div', count(month.count, 'position') + ' · ' + count(days.length, 'closing day'), 'hm-meta');

    if (days.length > 1) {
      const compare = add(panel, 'div', null, 'hm-compare');
      const full = add(compare, 'div', 'Best day · ' + selected);
      amount(full, best.net);
      add(full, 'small', count(best.count, 'position'));
      const rest = add(compare, 'div', 'Without ' + selected);
      amount(rest, net - best.net);
      add(rest, 'small', count(month.count - best.count, 'position'));
      const note = ties > 1 ? 'The earliest of ' + ties + ' tied days is removed. ' : '';
      add(panel, 'div', note + 'Only that day’s closes are removed. All other positions stay fixed.', 'hm-note');
    } else {
      add(panel, 'div', 'Only one closing day. No other day remains for comparison.', 'hm-note');
    }

    const table = add(panel, 'table');
    table.setAttribute('aria-label', 'Closing days in ' + title);
    const labels = add(add(table, 'thead'), 'tr');
    for (const label of ['Close date', 'Positions', 'Net (USD)']) add(labels, 'th', label).scope = 'col';
    const body = add(table, 'tbody');
    for (const day of days) {
      const row = add(body, 'tr');
      const date = add(row, 'th', dayLabel(month, day));
      date.scope = 'row';
      if (days.length > 1 && day === best) date.className = 'hm-best';
      add(row, 'td', day.count.toLocaleString('en-US'));
      amount(add(row, 'td'), day.net);
    }
  }

  function render(root, {years, active, positive, scale}) {
    if (!active) {
      const empty = add(root, 'div', 'No closing dates in this history.', 'hMonths');
      return () => empty.remove();
    }
    const box = add(root, 'details', null, 'hMonths');
    const summary = add(box, 'summary', 'Monthly net');
    add(summary, 'span', count(active, 'month') + ' · ' + positive + ' positive');

    const layout = add(box, 'div', null, 'hm-layout');
    const overview = add(layout, 'div');
    const tools = add(overview, 'div', null, 'hm-tools');
    const keys = [...years.keys()].reverse();
    const year = add(tools, 'select');
    year.setAttribute('aria-label', 'Closing year');
    for (const key of keys) add(year, 'option', key).value = key;
    year.disabled = keys.length === 1;
    add(tools, 'span', 'File clock · Only reported closing dates appear.');
    const grid = add(overview, 'div', null, 'hm-grid');
    grid.setAttribute('role', 'group');
    if (active > 1) add(overview, 'div', 'Stronger color means a larger gain or loss across the file.', 'hm-note');
    const status = add(box, 'div', null, 'hm-sr');
    status.setAttribute('role', 'status');
    const panel = add(layout, 'div', null, 'hm-panel');

    function choose(i) {
      const month = years.get(Number(year.value))[i];
      for (const button of grid.children) button.setAttribute('aria-pressed', String(button === grid.children[i]));
      drilldown(panel, month);
      const remaining = month.days.length > 1 ? ' Without the best day, ' + money(month.net - month.best.net) + '.' : ' Only one closing day.';
      status.textContent = months[month.index] + ' ' + month.year + ', ' + money(month.net) + ' net, ' +
        count(month.count, 'position') + '.' + remaining;
    }

    function showYear() {
      const list = years.get(Number(year.value));
      grid.replaceChildren();
      grid.setAttribute('aria-label', 'Choose a closing month in ' + year.value);
      for (const month of list) {
        const {net, index} = month;
        const label = months[index] + ' ' + month.year + ', ' + money(net) + ' net, ' +
          count(month.count, 'position') + ', ' + count(month.days.length, 'closing day');
        const button = add(grid, 'button', months[index].slice(0, 3));
        button.type = 'button';
        button.title = label;
        button.setAttribute('aria-label', label);
        button.dataset.tone = tone(net);
        button.dataset.heat = net ? Math.ceil(4 * Math.sqrt(Math.abs(net) / scale)) : 0;
        add(button, 'b', Math.abs(net) < 100000 ? money(net) : '≈' + compact.format(net / 100));
      }
      choose(list.length - 1);
    }

    year.onchange = showYear;
    grid.onclick = event => {
      const button = event.target.closest('button');
      if (button) choose([...grid.children].indexOf(button));
    };
    showYear();
    return () => {
      year.onchange = null;
      grid.onclick = null;
      years.clear();
      for (const node of [year, grid, status, panel]) node.replaceChildren();
      box.replaceChildren();
      box.remove();
    };
  }

  function mount(root, rows) {
    root.replaceChildren();
    return render(root, summarize(rows));
  }

  window.HistoryMonths = Object.freeze({mount});
})();

// Inputs are already validated by parsePositions or reconciled by parseDeals.
const HistoryBuyer = (() => {
  'use strict';
  function reference(hash) {
    const match = /^#ea=([1-9]\d{0,3})$/.exec(hash);
    return match && Number(match[1]) <= 3258 ? Number(match[1]) : null;
  }

  function amount(raw) {
    const m = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(raw.trim());
    return m ? Number(m[1] + (m[2] || '').padEnd(2, '0')) || null : null;
  }

  function series(data) {
    const csv = Array.isArray(data);
    const entries = csv ? data.slice().sort((a,b) => a.opened - b.opened)
      : data.fills.filter(f => f.direction === 'in');
    const steps = [];
    let net = 0;
    if (csv) {
      // A CSV gives no order for simultaneous closes. Only their combined change is observable.
      const closes = new Map();
      for (const row of data) closes.set(row.closed, (closes.get(row.closed) || 0) + row.netCents);
      for (const at of [...closes.keys()].sort((a,b) => a - b)) {
        net += closes.get(at);
        steps.push({net, day: new Date(at).toISOString().slice(0,10)});
      }
    } else {
      for (const fill of data.fills) {
        net = fill.balanceCents - data.startingBalanceCents;
        steps.push({net, day: fill.time.slice(0,10)});
      }
    }
    let comparisons = 0, increases = 0, largest = null;
    for (let i = 1; i < entries.length; i++) {
      const prev = entries[i-1], next = entries[i];
      if (csv && (prev.opened === next.opened || entries[i-2]?.opened === prev.opened ||
          next.opened === entries[i+1]?.opened)) continue;
      comparisons++;
      if (next.lots > prev.lots) {
        increases++;
        largest = Math.max(largest || 0, next.lots / prev.lots);
      }
    }
    return {steps, net, comparisons, increases, largest, count: entries.length,
      deposit: csv ? null : data.startingBalanceCents};
  }

  function measure(model, start = model.deposit) {
    let peak = 0, cash = 0, drop = start ? 0 : null, when = null;
    for (const step of model.steps) {
      peak = Math.max(peak, step.net);
      const loss = peak - step.net;
      cash = Math.max(cash, loss);
      if (start && loss / (start + peak) > drop) {
        drop = loss / (start + peak);
        when = step.day;
      }
    }
    return {cash, drop, when, gain: start ? model.net / start : null};
  }

  function node(parent, tag, text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }

  function field(parent, id, label) {
    const input = node(node(parent,'label',label),'input');
    input.id = id;
    input.autocomplete = 'off';
    input.inputMode = 'decimal';
    return input;
  }

  const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
  const money = n => usd.format(n / 100);
  const percent = new Intl.NumberFormat('en-US', {style:'percent', minimumFractionDigits:2, maximumFractionDigits:4});
  const pct = n => n == null ? 'Needs deposit' : n && Math.abs(n) < .000001
    ? (n < 0 ? 'Loss <0.0001%' : '<0.0001%') : percent.format(n);

  function mount(anchor, data) {
    const model = series(data);
    const panel = document.createElement('section');
    panel.id = 'buyerRisk';
    anchor.before(panel);
    node(panel,'h3','Return and risk in this file');
    const first = model.steps[0].day, last = model.steps.at(-1).day;
    node(panel,'p', (model.deposit ? 'MT5 fills' : 'CSV closes') + ' · ' +
      (first === last ? first : first+' – '+last) + ' · ' + model.count +
      (model.count === 1 ? ' entry' : ' entries') + (model.deposit ? ' · Deposit '+money(model.deposit) : ''));
    const controls = node(panel,'div');
    controls.className = 'buyerFields';
    const deposit = model.deposit ? null : field(controls,'buyerDeposit','Starting balance (USD)');
    const limit = field(controls,'buyerLimit','Your drawdown limit (%)');
    limit.placeholder = 'Optional';
    const results = node(panel,'dl');
    function metric(label) {
      const cell = node(results,'div');
      node(cell,'dt',label);
      return node(cell,'dd');
    }
    const gain = metric('Net return');
    const drop = metric('Worst balance drawdown');
    const cash = metric('Largest cash drop');
    const sizing = metric('Size increases');
    sizing.textContent = model.comparisons ? model.increases+' of '+model.comparisons : 'No ordered pair';
    const comparison = node(panel,'p');
    comparison.setAttribute('role','status');
    function update() {
      const initial = deposit ? amount(deposit.value) : model.deposit;
      const threshold = amount(limit.value);
      const invalidBalance = !!(deposit?.value && !initial);
      const invalidLimit = !!limit.value && (!threshold || threshold > 10000);
      deposit?.setAttribute('aria-invalid', String(invalidBalance));
      limit.setAttribute('aria-invalid', String(invalidLimit));
      const m = measure(model,initial);
      gain.textContent = pct(m.gain);
      drop.textContent = pct(m.drop);
      cash.textContent = money(m.cash);
      const messages = [];
      if (invalidBalance) messages.push('Enter a positive USD amount with up to two decimals.');
      else if (!initial) messages.push('Enter the starting balance for this period to calculate percentages.');
      if (invalidLimit) messages.push('Enter a limit from 0.01 to 100 with up to two decimals.');
      if (m.when) messages.push('Worst drawdown on '+m.when+'.');
      if (initial && threshold && !invalidLimit) {
        messages.push('Recorded drawdown '+(m.drop > threshold/10000 ? 'exceeded' :
          m.drop === threshold/10000 ? 'equaled' : 'was below')+' your '+pct(threshold/10000)+' limit.');
      }
      comparison.textContent = messages.join(' ');
    }
    controls.addEventListener('input',update);
    update();
    node(panel,'p',(model.largest ? 'Largest increase to '+Number(model.largest.toPrecision(5))+'× the previous lot size. ' : '') +
      'We compare consecutive entries'+(deposit ? ' and skip pairs with tied opening times' : ' in fill order')+
      '. A larger lot does not establish a martingale rule.');
    node(panel,'p','The file cannot verify the EA version, show floating equity drawdown or predict the chance of a future loss.');
    const details = node(panel,'details');
    node(details,'summary','How the comparison works');
    node(details,'p','Net return divides the period’s net change by the starting balance. Drawdown is the largest percentage decline from a prior balance peak. The largest dollar decline may occur at a different peak. '+
      (deposit ? 'We group closes at the same time and count all costs at close. The calculation assumes no deposits or withdrawals. Changing the balance leaves all trades unchanged.'
        : 'Each reported balance counts in fill order, including entry charges, even when positions cannot be paired.'));
    return () => {
      controls.removeEventListener('input',update);
      panel.remove();
    };
  }
  return {reference, amount, series, measure, mount};
})();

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
const profile=(()=>{
// Closed positions only. Timestamps encode the source clock, not a verified time zone.
const MAX_DATE = 8640000000000000;
const DAY_MS = 86400000;

function validate(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError('Expected a position');
  for (const ms of [row.opened, row.closed]) {
    if (!Number.isSafeInteger(ms) || Math.abs(ms) > MAX_DATE) {
      throw new RangeError('Expected an integer timestamp in milliseconds');
    }
  }
  if (row.opened > row.closed) throw new RangeError('Closing time precedes entry');
  if (row.side !== 'buy' && row.side !== 'sell') throw new TypeError('Expected buy or sell');
  if (!Number.isFinite(row.lots) || row.lots <= 0) throw new RangeError('Expected positive lots');
  if (row.netCents !== null && !Number.isSafeInteger(row.netCents)) {
    throw new TypeError('Expected signed integer cents or null');
  }
  if (row.stopOut !== null && typeof row.stopOut !== 'boolean') {
    throw new TypeError('Expected a stop-out flag or null');
  }
}

function median(values) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  if (values.length % 2) return values[mid];
  const lower = values[mid - 1], upper = values[mid];
  const result = lower / 2 + upper / 2;
  if (result > Number.MAX_SAFE_INTEGER / 2 && lower % 2 !== upper % 2) {
    throw new RangeError('Pause exceeds half-millisecond precision');
  }
  return result;
}

function maximum(values) {
  let best = null;
  for (const value of values) if (best === null || value > best) best = value;
  return best;
}

/** One row per fully closed position. Does not read the environment or change caller data. */
function profile(rows) {
  if (!Array.isArray(rows)) throw new TypeError('Expected an array of closed positions');
  const count = rows.length;
  const closes = [];
  let unknownNetCount = 0, knownStopOuts = 0, unknownStopOuts = 0;
  let holding = 0n;
  for (const row of rows) {
    validate(row);
    if (row.stopOut === true) knownStopOuts++;
    if (row.stopOut === null) unknownStopOuts++;
    if (row.netCents === null) unknownNetCount++;
    if (row.closed > row.opened) closes.push(row.closed);
    holding += BigInt(row.closed) - BigInt(row.opened);
  }
  const sorted = rows.slice().sort((a, b) => a.opened - b.opened);
  closes.sort((a, b) => a - b);
  const last = count ? Math.max(sorted[count - 1].opened, closes[closes.length - 1] ?? -Infinity) : 0;
  if (count && !Number.isSafeInteger(last - sorted[0].opened)) {
    throw new RangeError('History exceeds safe millisecond precision');
  }

  const days = new Map(), months = new Map(), pauses = [];
  const sideEnd = {buy: -Infinity, sell: -Infinity};
  let active = 0, nextClose = 0, peakOpen = 0, overlapEntries = 0, sameSideAdds = 0;
  let end = -Infinity, size = 0, seriesCount = 0, largestSeriesPositions = 0;
  let net = 0n, series = 0n, bestSeries = null, bestTrade = null;
  for (let i = 0; i < count;) {
    const start = sorted[i].opened;
    // Exact touches connect series. Only strictly positive breaks are pauses.
    if (start > end) {
      if (seriesCount) {
        pauses.push(start - end);
        if (bestSeries === null || series > bestSeries) bestSeries = series;
      }
      seriesCount++;
      size = 0;
      series = 0n;
      end = start;
    }
    // A close and a new open at one instant consume one concurrent slot.
    while (nextClose < closes.length && closes[nextClose] <= start) {
      nextClose++;
      active--;
    }
    const earlier = active;
    const priorBuy = sideEnd.buy, priorSell = sideEnd.sell;
    do {
      const row = sorted[i++];
      if (earlier > 0) overlapEntries++;
      if ((row.side === 'buy' ? priorBuy : priorSell) > start) sameSideAdds++;
      if (row.closed > start) active++;
      sideEnd[row.side] = Math.max(sideEnd[row.side], row.closed);
      end = Math.max(end, row.closed);
      size++;

      const amount = row.netCents === null ? 0n : BigInt(row.netCents);
      net += amount;
      series += amount;
      if (bestTrade === null || amount > bestTrade) bestTrade = amount;
      const day = Math.floor(row.closed / DAY_MS);
      const date = new Date(row.closed);
      const month = date.getUTCFullYear() * 12 + date.getUTCMonth();
      days.set(day, (days.get(day) ?? 0n) + amount);
      months.set(month, (months.get(month) ?? 0n) + amount);
    } while (i < count && sorted[i].opened === start);
    peakOpen = Math.max(peakOpen, active);
    largestSeriesPositions = Math.max(largestSeriesPositions, size);
  }
  if (seriesCount && (bestSeries === null || series > bestSeries)) bestSeries = series;

  const complete = count > 0 && !unknownNetCount;
  function money(amount) {
    if (!complete) return null;
    const result = Number(amount);
    if (!Number.isSafeInteger(result)) throw new RangeError('Cash total exceeds safe cent precision');
    return result;
  }
  const bestDay = maximum(days.values());
  const without = best => complete ? money(net - best) : null;
  const n = BigInt(count);
  return {
    count, days: days.size, activeMonths: months.size,
    positiveMonths: complete ? [...months.values()].filter(x => x > 0n).length : null,
    netCents: money(net), unknownNetCount,
    bestDayCents: money(bestDay), afterBestDayCents: without(bestDay),
    bestTradeCents: money(bestTrade), afterBestTradeCents: without(bestTrade),
    bestSeriesCents: money(bestSeries), afterBestSeriesCents: without(bestSeries),
    seriesCount, largestSeriesPositions, overlapEntries, sameSideAdds, peakOpen,
    pauseCount: pauses.length, medianPauseMs: median(pauses),
    meanHoldingMs: count ? Number(holding / n) + Number(holding % n) / count : null,
    stopOuts: count && !unknownStopOuts ? knownStopOuts : null,
    knownStopOuts, unknownStopOuts
  };
}

return profile;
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
const mountTimeline=(()=>{
// Display an already validated parseDeals result. Index 0 is the deposit.
// Subsequent indices are executions in file order, even at equal timestamps.
const mounted = new WeakMap();
const digits = new Intl.NumberFormat('en-US');
const quote = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 8 });

// A caller may keep the cleanup handle after clearing the view. Detach the
// closure that owns the report and its DOM as soon as cleanup is invoked.
function cleanupOnce(release) {
  return () => {
    const pending = release;
    release = null;
    pending?.();
  };
}

function money(value, signed = false) {
  const cents = BigInt(value);
  const absolute = cents < 0n ? -cents : cents;
  const sign = cents < 0n ? '−' : signed && cents > 0n ? '+' : '';
  return sign + '$' + digits.format(absolute / 100n) + '.' + String(absolute % 100n).padStart(2, '0');
}

function amount(node, value) {
  node.textContent = money(value, true);
  node.dataset.sign = value < 0 ? 'loss' : value > 0 ? 'gain' : 'flat';
}

function element(parent, tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}

const paths = {
  Play: 'M6 3L20 12L6 21Z',
  Pause: 'M5 4H10V20H5ZM14 4H19V20H14Z',
  Previous: 'M5 4H8V20H5ZM19 4L9 12L19 20Z',
  Next: 'M16 4H19V20H16ZM5 4L15 12L5 20Z',
  Drop: 'M4 5L10 11L13 8L19 14V10H21V18H13V16H18L13 11L10 14L3 7Z',
};

function icon(parent, name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  parent.append(svg);
  return path;
}

function control(parent, name, label) {
  const button = element(parent, 'button', 'gt' + name);
  button.type = 'button';
  if (label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  return button;
}

function fields(parent, names) {
  const list = element(parent, 'dl', 'gtFields');
  return names.map(name => {
    const pair = element(list, 'div');
    element(pair, 'dt', '', name);
    return element(pair, 'dd');
  });
}

// The slider covers the full report. Keep each plotted execution distinct
// and retain its preceding balance even after a jump to another window.
function makeChart(canvas, caption, report) {
  const ctx = canvas.getContext('2d');
  const count = report.fills.length;
  const balance = i => i ? report.fills[i - 1].balanceCents : report.startingBalanceCents;
  const price = i => report.fills[i - 1].price;
  let left = 0, right = 0, x0, x1, width, height;

  function draw(index) {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (width < 90 || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = '12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const maxAxis = Math.min(150, width * 0.44);
    const capacity = Math.max(2, Math.floor((width - Math.min(110, maxAxis) - 25) / 13));
    if (index <= left || index > right || right - left !== Math.min(capacity, count)) {
      const offset = Math.ceil(capacity * (index <= left ? 2 / 3 : 1 / 3));
      left = Math.max(0, Math.min(index - offset, count - capacity));
      right = Math.min(count, left + capacity);
    }
    caption.textContent = 'Fill order · ' + (left ? '#' + digits.format(left) : 'Deposit') +
      '–#' + digits.format(right);
    let low = balance(left), high = low, min = Infinity, max = -Infinity;
    for (let i = left; i <= right; i++) {
      low = Math.min(low, balance(i));
      high = Math.max(high, balance(i));
      if (i) {
        min = Math.min(min, price(i));
        max = Math.max(max, price(i));
      }
    }
    const cyan = '#53e4fa', gold = '#ffca53', muted = '#a4b7ce';
    const top = 14, bottom = Math.round(height * 0.50);
    const divider = bottom + 19, priceTop = divider + 36, priceBottom = height - 27;
    const hi = money(high), lo = money(low), mx = quote.format(max), mn = quote.format(min);
    const axis = Math.min(maxAxis, Math.max(...[hi, lo, mx, mn].map(s => ctx.measureText(s).width)));
    x0 = 11;
    x1 = Math.max(x0 + 1, width - axis - 18);
    const x = i => x0 + (x1 - x0) * (i - left) / (right - left);
    const y = i => top + (bottom - top) * (high === low ? 0.5 : (high - balance(i)) / (high - low));
    const py = i => priceTop + (priceBottom - priceTop) * (max === min ? 0.5 : (max - price(i)) / (max - min));
    function rule(a, b, c, d, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(c, d);
      ctx.stroke();
    }
    function scale(a, b, upper, lower, flat) {
      ctx.textAlign = 'right';
      ctx.fillStyle = muted;
      if (flat) {
        ctx.fillText(upper, width - 1, (a + b) / 2, maxAxis);
      } else {
        ctx.fillText(upper, width - 1, a, maxAxis);
        ctx.fillText(lower, width - 1, b, maxAxis);
      }
      for (let j = 0; j <= 4; j++) {
        const yy = a + (b - a) * j / 4;
        rule(1, yy, x1 + 6, yy, '#233044');
      }
    }
    scale(top, bottom, hi, lo, high === low);
    scale(priceTop, priceBottom, mx, mn, min === max);
    rule(0, divider, width, divider, '#334052');
    ctx.fillStyle = muted;
    ctx.textAlign = 'left';
    ctx.fillText('Fill price', 0, divider + 16);
    ctx.fillText('Entry', 83, divider + 16);
    ctx.fillText('Exit', 147, divider + 16);
    function marker(xx, yy, entry, radius) {
      ctx.beginPath();
      if (entry) {
        ctx.arc(xx, yy, radius, 0, Math.PI * 2);
      } else {
        ctx.moveTo(xx, yy - radius - 1);
        ctx.lineTo(xx + radius + 1, yy);
        ctx.lineTo(xx, yy + radius + 1);
        ctx.lineTo(xx - radius - 1, yy);
        ctx.closePath();
      }
      ctx.fillStyle = entry ? gold : '#c1adff';
      ctx.fill();
    }
    marker(72, divider + 16, true, 3.5);
    marker(135, divider + 16, false, 3.5);
    const tick = i => i ? '#' + digits.format(i) : 'Start';
    const ticks = Math.min(right - left, Math.max(1, Math.floor((x1 - x0) / 64)));
    const lastStart = Math.max(0, x1 - ctx.measureText(tick(right)).width);
    let occupied = -7;
    ctx.textAlign = 'left';
    ctx.fillStyle = muted;
    for (let j = 0; j <= ticks; j++) {
      const i = left + Math.round((right - left) * j / ticks);
      const text = tick(i), size = ctx.measureText(text).width;
      const start = j === 0 ? 1 : j === ticks ? lastStart : x(i) - size / 2;
      if (start < occupied + 6 || (j !== ticks && start + size + 6 > lastStart)) continue;
      ctx.fillText(text, start, height - 8);
      occupied = start + size;
    }

    // Only the cash ledger has continuity between executions.
    ctx.beginPath();
    ctx.moveTo(x0, y(left));
    for (let i = left + 1; i <= right; i++) {
      ctx.lineTo(x(i), y(i - 1));
      ctx.lineTo(x(i), y(i));
    }
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineTo(x1, bottom + 6);
    ctx.lineTo(x0, bottom + 6);
    const shade = ctx.createLinearGradient(0, top, 0, bottom + 6);
    shade.addColorStop(0, '#53e4fa42');
    shade.addColorStop(1, '#53e4fa04');
    ctx.fillStyle = shade;
    ctx.fill();
    if (index < right) {
      ctx.fillStyle = '#0e141eaa';
      ctx.fillRect(x(index) + 1, 0, x1 - x(index), bottom + 8);
    }
    const cursor = x(index);
    ctx.setLineDash([3, 3]);
    rule(cursor, 3, cursor, bottom + 8, gold);
    rule(cursor, priceTop - 8, cursor, priceBottom + 8, gold);
    ctx.setLineDash([]);
    for (let i = Math.max(1, left); i <= right; i++) {
      ctx.globalAlpha = i > index ? 0.45 : 1;
      marker(x(i), py(i), report.fills[i - 1].direction === 'in', i === index ? 5 : 3.5);
    }
    ctx.globalAlpha = 1;
    function ring(yy, color) {
      ctx.beginPath();
      ctx.arc(cursor, yy, 8, 0, 2 * Math.PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ring(y(index), cyan);
    ctx.fillStyle = '#efffff';
    ctx.beginPath();
    ctx.arc(cursor, y(index), 4, 0, 2 * Math.PI);
    ctx.fill();
    if (index) ring(py(index), '#f6f7ff');
  }
  function at(clientX) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !width || x1 == null) return null;
    const fraction = ((clientX - rect.left) * width / rect.width - x0) / (x1 - x0);
    return left + Math.round(Math.max(0, Math.min(1, fraction)) * (right - left));
  }
  return { draw, at };
}

/** Mount an immutable parseDeals result in a dedicated container. Returns a disposer. */
function mountTimeline(root, report) {
  const sequential = report?.schema === 'mt5-deals-v1' && report.pairing === undefined;
  const unknown = report?.schema === 'mt5-deals-v2' && report.pairing === 'unknown';
  if ((!unknown && !sequential) || report.timeZone !== 'unknown' ||
      report.symbol !== 'XAUUSD' || report.currency !== 'USD' || !Array.isArray(report.fills) ||
      report.dealCount !== report.fills.length || report.dealCount < 2) {
    throw new TypeError('Expected a supported MT5 deals report.');
  }
  mounted.get(root)?.();
  const controller = new AbortController();
  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: controller.signal });
  const { fills, startingBalanceCents: start } = report;
  const count = fills.length;
  let worst = 0;
  fills.forEach((f, i) => {
    if (f.netCents < (worst ? fills[worst - 1].netCents : 0)) worst = i + 1;
  });

  const panel = document.createElement('div');
  panel.className = 'gbTimeline';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'MT5 realized balance replay');
  const top = element(panel, 'div', 'gtTop');
  element(top, 'span', 'gtMarket', 'XAUUSD · MT5');
  const pairing = element(top, 'span', 'gtPairing', unknown ? 'Pairing unknown' : 'Sequential fills');
  if (unknown) pairing.classList.add('gtUnknown');

  const plot = element(panel, 'div', 'gtPlot');
  element(plot, 'div', 'gtKicker', 'Realized balance');
  const headline = element(plot, 'div', 'gtHeadline');
  const cash = element(headline, 'span', 'gtCash');
  const delta = element(headline, 'span', 'gtDelta');
  const change = element(delta, 'span');
  element(delta, 'span', '', ' since deposit');
  const canvas = element(plot, 'canvas');
  canvas.setAttribute('role', 'img');
  const view = element(plot, 'div', 'gtView');
  const chart = makeChart(canvas, element(view, 'span'), report);
  element(view, 'span', 'gtZone', 'Time zone unknown');

  const transport = element(panel, 'div', 'gtTransport');
  const position = element(transport, 'div', 'gtPosition');
  const progress = element(position, 'span');
  const date = element(position, 'span');
  const range = element(transport, 'input', 'gtRange');
  range.type = 'range';
  range.min = '0';
  range.max = String(count);
  range.step = '1';
  range.setAttribute('aria-label', 'Replay position by fill');
  range.setAttribute('aria-keyshortcuts', 'Space K ArrowLeft ArrowRight Home End');
  const actions = element(transport, 'div', 'gtActions');
  const prev = control(actions, 'Previous', 'Previous fill');
  icon(prev, 'Previous');
  const play = control(actions, 'Play');
  const playIcon = icon(play, 'Play');
  const playText = element(play, 'span');
  const next = control(actions, 'Next', 'Next fill');
  icon(next, 'Next');
  const speed = element(actions, 'select', 'gtSpeed');
  speed.setAttribute('aria-label', 'Playback speed');
  for (const n of [0.5, 1, 2, 4, 8, 32, 128]) {
    const option = element(speed, 'option', '', n + '×');
    option.value = String(n);
  }
  speed.value = '1';
  const jump = control(actions, 'Drop');
  icon(jump, 'Drop');
  element(jump, 'span', '', worst ? 'Largest fill loss' : 'No losing fills');
  if (worst) amount(element(jump, 'span'), fills[worst - 1].netCents);
  jump.disabled = !worst;

  const ticket = element(panel, 'div', 'gtTicket');
  const selected = element(ticket, 'div', 'gtSelected');
  const identity = element(selected, 'div', 'gtIdentity');
  const action = element(identity, 'span', 'gtAction');
  const volume = element(identity, 'span', 'gtVolume');
  const execution = element(selected, 'div', 'gtExecution');
  const priceLabel = element(execution, 'div', 'gtKicker');
  const priceValue = element(execution, 'div', 'gtPrice');
  const [profit, commission, swap, net] = fields(ticket, ['Gross profit', 'Commission', 'Swap', 'Fill net']);

  const evidence = element(panel, 'details', 'gtEvidence');
  element(evidence, 'summary', '', 'Report evidence & fees');
  const totals = fields(evidence, ['Starting balance', 'Gross profit', 'Commission', 'Swap', 'Net change', 'Ending balance']);
  totals[0].textContent = money(start);
  totals[5].textContent = money(report.endingBalanceCents);
  [report.profitCents, report.commissionCents, report.swapCents, report.netCents]
    .forEach((value, i) => amount(totals[i + 1], value));
  element(evidence, 'p', '', 'Full report · ' + digits.format(count) + ' fills · ' +
    digits.format(report.tradeCount) + (report.tradeCount === 1 ? ' reported trade' : ' reported trades') +
    ' · ' + report.startTime + ' to ' + fills[count - 1].time +
    ' · USD. The ending balance includes gross profit, commission and swap applied to the initial deposit.');
  element(evidence, 'p', '', (unknown
    ? 'Overlapping entries have no position links. Exits cannot be matched to specific entries. '
    : 'Entries and exits alternate. ') +
    'Buy and sell describe each execution. Largest fill loss selects the biggest single balance drop, including charges at entry or exit. Ties go to the first fill.');
  element(evidence, 'p', '', 'Steps show realized cash. Dots and diamonds show execution prices only. Spacing follows file order, including equal times. The report gives no time zone, price path or floating equity.');
  element(evidence, 'p', '', 'Play from the end to restart. At 1× the replay advances two fills per second. Focus the slider and use Space to play or pause, arrow keys to step, Home for the deposit and End for the last fill.');
  const live = element(panel, 'span', 'gtLive');
  live.setAttribute('role', 'status');
  root.replaceChildren(panel);

  let index = count, playing = false, frame = 0, last = 0, fraction = 0;
  function show(i) {
    index = i;
    const f = fills[i - 1];
    const balance = f ? f.balanceCents : start;
    const time = f ? f.time : report.startTime;
    cash.textContent = money(balance);
    amount(change, BigInt(balance) - BigInt(start));
    progress.textContent = i ? 'Fill ' + digits.format(i) + ' / ' + digits.format(count) : 'Deposit';
    date.textContent = time;
    action.textContent = f ? (f.side === 'buy' ? 'Buy' : 'Sell') +
      (f.direction === 'in' ? ' · Entry' : ' · Exit') : 'Deposit';
    action.dataset.direction = f?.direction ?? '';
    volume.textContent = f ? quote.format(f.lots) + (f.lots === 1 ? ' lot' : ' lots') : '';
    priceLabel.textContent = f ? 'Fill price' : 'Deposit value';
    priceValue.textContent = f ? quote.format(f.price) : money(start);
    if (f) {
      amount(profit, f.profitCents);
      amount(commission, f.commissionCents);
      amount(swap, f.swapCents);
      amount(net, f.netCents);
    } else {
      for (const field of [profit, commission, swap, net]) {
        field.textContent = '—';
        delete field.dataset.sign;
      }
    }
    const label = progress.textContent + ', ' + time + ', ' +
      (f ? action.textContent + ' at ' + priceValue.textContent + ', net ' + net.textContent + ', ' : '') +
      'realized balance ' + cash.textContent;
    range.value = String(i);
    range.style.setProperty('--gt-progress', (100 * i / count) + '%');
    range.setAttribute('aria-valuetext', label + ', time zone unknown');
    canvas.setAttribute('aria-label', 'Realized balance steps and individual XAUUSD execution prices in fill order. ' + label + '. Use the slider to inspect every fill.');
    const active = document.activeElement;
    prev.disabled = i === 0;
    next.disabled = i === count;
    if ((active === prev && prev.disabled) || (active === next && next.disabled)) {
      range.focus({ preventScroll: true });
    }
    chart.draw(i);
  }
  function stop(announce = false) {
    cancelAnimationFrame(frame);
    playing = false;
    playIcon.setAttribute('d', paths.Play);
    playText.textContent = 'Play';
    play.title = index === count ? 'Play from deposit' : 'Resume replay';
    if (announce) live.textContent = (index === count ? 'End. ' : 'Paused. ') + range.getAttribute('aria-valuetext');
  }
  function seek(i) {
    show(Math.min(count, Math.max(0, i)));
    stop(document.activeElement !== range);
  }
  function tick(now) {
    if (!playing) return;
    fraction += Math.max(0, now - last) * Number(speed.value) / 500;
    last = now;
    const steps = Math.floor(fraction);
    if (steps) {
      fraction -= steps;
      show(Math.min(index + steps, count));
    }
    if (index === count) stop(true);
    else frame = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing) return stop(true);
    if (index === count) show(0);
    playing = true;
    playIcon.setAttribute('d', paths.Pause);
    playText.textContent = 'Pause';
    play.title = 'Pause replay';
    live.textContent = 'Playing';
    fraction = 0;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  on(play, 'click', toggle);
  on(prev, 'click', () => seek(index - 1));
  on(next, 'click', () => seek(index + 1));
  on(jump, 'click', () => seek(worst));
  on(range, 'pointerdown', () => stop());
  on(range, 'input', () => seek(range.valueAsNumber));
  on(canvas, 'click', e => {
    const target = chart.at(e.clientX);
    if (target !== null) seek(target);
  });
  on(panel, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target === speed || evidence.contains(e.target)) return;
    const key = e.key;
    if (key === ' ' && e.target !== range) return; // native button activation
    if (key === ' ' || key === 'k' || key === 'K') {
      if (!e.repeat) toggle();
    } else if (key === 'Home') seek(0);
    else if (key === 'End') seek(count);
    else if (key === 'ArrowLeft' || key === 'ArrowDown') seek(index - 1);
    else if (key === 'ArrowRight' || key === 'ArrowUp') seek(index + 1);
    else return;
    e.preventDefault();
  });
  on(document, 'visibilitychange', () => {
    if (document.hidden && playing) stop(true);
  });
  const observer = new ResizeObserver(() => {
    if (!controller.signal.aborted) chart.draw(index);
  });
  observer.observe(canvas);
  show(count);
  stop();

  const dispose = cleanupOnce(() => {
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    playing = false;
    panel.remove();
    mounted.delete(root);
  });
  mounted.set(root, dispose);
  return dispose;
}

return mountTimeline;
})();
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const sample=`opened,closed,symbol,side,lots,profit,commission,swap,fee,stop_out
2026-01-05 09:00:00,2026-01-05 09:15:00,XAUUSD,buy,0.01,4.00,-0.10,0,0,false
2026-01-05 09:08:00,2026-01-05 09:23:00,XAUUSD,buy,0.02,6.00,-0.20,0,0,false
2026-01-05 12:00:00,2026-01-05 12:30:00,XAUUSD,sell,0.01,3.00,-0.10,0,0,false
2026-01-06 09:00:00,2026-01-06 09:23:00,XAUUSD,sell,0.01,-8.00,-0.10,0,0,false
2026-01-07 09:00:00,2026-01-07 09:23:00,XAUUSD,buy,0.01,-3.00,-0.10,0,0,
`;
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=n=>n==null?'—':dollars.format(n/100);
const tone=n=>!n?'flat':n>0?'up':'down';
function duration(ms){
  if(ms==null)return '—';
  const unit=ms>=86400000?'d':ms>=3600000?'h':ms>=60000?'m':'s';
  return +(ms/({d:86400000,h:3600000,m:60000,s:1000})[unit]).toFixed(2)+' '+unit;
}
let cancel,disposeMonths,disposeBuyer,removeIntake,revision=0;
const fallback=$('hDrop').cloneNode(true);
function picker(){
  removeIntake?.();removeIntake=null;
  const root=$('hDrop');
  const enabled=$('hConfirm').checked;
  $('hPrivate').hidden=enabled;
  if(!enabled){
    root.replaceChildren(...fallback.cloneNode(true).children);
    return;
  }
  root.replaceChildren();
  removeIntake=window.HistoryIntake.mount(root,acceptFile,{
    onStart(){
      clear();
      $('hClear').hidden=false;
      $('hStatus').textContent='Checking this file locally…';
    },
    onReject(reason){clear();status(reason,true)},
    onCancel:clear
  });
  root.querySelector('.hi-zone').id='hOpen';
  root.querySelector('.hi-file').id='hFile';
}
function clear(){
  revision++;
  cancel?.();cancel=null;
  disposeMonths?.();disposeMonths=null;
  disposeBuyer?.();disposeBuyer=null;
  if($('hFile'))$('hFile').value='';
  $('hClear').hidden=true;
  $('hBody').hidden=$('hResult').hidden=true;
  for(const name of ['hStatus','hPair','hSource','hTitle','hImpact','hStats','hTimeline','hNet','hAnswer'])$(name).replaceChildren();
  $('hStatus').className='';
}
function forget(){
  clear();$('hConfirm').checked=false;picker();
}
function status(text,bad=false){
  $('hStatus').textContent=text;
  $('hStatus').className=bad?'bad':'';
  $('hStatus').focus({preventScroll:true});
  $('hStatus').scrollIntoView({block:'start'});
}
function add(parent,tag,text){
  const node=document.createElement(tag);node.textContent=text;parent.append(node);return node;
}
let selectedEA=null;
function reference(){
  const id=HistoryBuyer.reference(location.hash);
  if(id===selectedEA)return;
  // A new reference must never inherit an already-open report.
  forget();
  selectedEA=id;
  $('buyerReference')?.remove();
  if(!id)return;
  const note=document.createElement('p');
  note.id='buyerReference';
  add(note,'a','← Listing #'+id).href=window.GoldEAPath?.(id)||'/experts/'+id+'/';
  add(note,'span','Your reference only. We cannot verify which EA or version produced a file.');
  $('hist').prepend(note);
}
function results(rows){
  const p=profile(rows);
  if(!p.count||p.netCents===null)throw Error('Missing complete history');
  $('hBody').hidden=false;
  disposeMonths=window.HistoryMonths.mount($('hMonths'),rows);
  $('hNet').textContent=money(p.netCents)+' net';
  $('hNet').dataset.tone=tone(p.netCents);
  const omit=p.days>1?p.afterBestDayCents:null;
  $('hAnswer').textContent=omit==null?'Only one closing day. There is no second day to compare.':
    'Without the best closing day, '+money(omit)+' remains across '+(p.days-1)+(p.days===2?' day.':' days.');
  const comparisons=[['All positions',p.netCents],['Without best day',omit],
    ['Without best trade',p.count>1?p.afterBestTradeCents:null],['Without best series',p.seriesCount>1?p.afterBestSeriesCents:null]];
  const max=Math.max(1,...comparisons.map(([,n])=>Math.abs(n)));
  for(const [label,n] of comparisons){
    const row=add($('hImpact'),'div','');row.className='hBar';add(row,'span',label);
    const c=add(row,'canvas','');c.width=1000;c.height=52;c.setAttribute('aria-hidden','true');
    const ctx=c.getContext('2d');ctx.fillStyle='#283a52';ctx.fillRect(0,20,1000,12);
    ctx.fillStyle=n>0?'#62e5bb':'#ff988c';ctx.fillRect(500,11,490*(n||0)/max,30);
    ctx.fillStyle='#ffcb54';ctx.fillRect(498,0,4,52);
    add(row,'b',money(n)).dataset.tone=tone(n);
  }
  for(const [label,value] of [
    ['Closed positions',p.count],['Closing days',p.days],['Peak open',p.peakOpen],
    ['Overlapping entries',p.overlapEntries],['Same-side adds',p.sameSideAdds],['Series',p.seriesCount],
    ['Median pause',duration(p.medianPauseMs)],['Stop-outs',p.stopOuts??(p.knownStopOuts?'≥ '+p.knownStopOuts:'Unknown')]]){
    const div=add($('hStats'),'div',label);add(div,'b',value);
  }
}
function apply(bytes,type){
  $('hResult').hidden=$('hClear').hidden=false;
  $('hSource').textContent=type==='demo'?'Synthetic example · USD':'Your file · source clock';
  $('hTitle').textContent='Closed positions';
  if(type==='html'){
    const report=parseDeals(bytes);
    if(report.schema==='mt5-deals-v1'&&report.fills.length){
      const rows=[];
      // Use the report wall-clock fields solely for relative interval arithmetic.
      const clock=s=>Date.parse(s.replace(' ','T')+'Z');
      for(let i=0;i<report.fills.length;i+=2){
        const a=report.fills[i],b=report.fills[i+1];
        rows.push({opened:clock(a.time),closed:clock(b.time),side:a.side,lots:a.lots,netCents:a.netCents+b.netCents,stopOut:null});
      }
      if(rows.reduce((n,r)=>n+r.netCents,0)!==report.netCents)throw Error('Unreconciled');
      results(rows);
    }else{
      $('hTitle').textContent='Execution history';
      $('hPair').textContent=report.fills.length?'This report has overlapping fills without position links. Replay each fill below. For a position profile, import a closed positions CSV.':'No fills to analyze.';
    }
    cancel=mountTimeline($('hTimeline'),report);
    if(report.fills.length)disposeBuyer=HistoryBuyer.mount($('hBody'),report);
  }else{
    const rows=parsePositions(bytes);
    results(rows);
    if(type==='csv')disposeBuyer=HistoryBuyer.mount($('hBody'),rows);
  }
  status(type==='demo'?'Five fictional positions. No broker account or advisor was used.':'Read in memory. Clear to remove this view.');
}
$('hClear').onclick=()=>{forget();$('hConfirm').focus()};
$('example').onclick=()=>{forget();apply(new TextEncoder().encode(sample),'demo')};
$('hDownload').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([sample],{type:'text/csv;charset=utf-8'}));
  a.download='goldbots-synthetic-positions.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$('hConfirm').onchange=()=>{
  if(!$('hConfirm').checked)clear();
  picker();
};
async function acceptFile(file){
  if(!file||!$('hConfirm').checked)return;
  const version=revision;
  const html=/\.html?$/i.test(file.name);
  if(!html&&!/\.csv$/i.test(file.name)){
    status('Choose a closed positions CSV or MT5 tester HTML. Advisor programs and settings files contain no trade history.',true);return;
  }
  if(file.size>(html?32:16)*1024*1024){status('File exceeds the size limit. Choose a smaller history with complete positions.',true);return}
  $('hClear').hidden=false;
  $('hStatus').textContent='Checking this file locally…';
  try{
    const data=await file.arrayBuffer();
    if(version===revision)apply(data,html?'html':'csv');
  }catch(error){
    if(version!==revision)return;
    clear();
    status((['PositionCSVError','MT5ReportError'].includes(error.name)?error.message:'Could not reconcile this file.')+' Check the format guide below. No previous results were kept.',true);
    $('hFormat').open=!html;
    $('hReportFormat').open=html;
  }
}
window.addEventListener('pagehide',forget);
window.addEventListener('hashchange',reference);
forget();
reference();
})();

})();