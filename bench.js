if(self.H1_TAPE?.revision!=="412fec862f344a7b57d850bc"){
const notice=document.getElementById("hbLoading");
notice.textContent="The recorded history could not be verified. Reload to try again. ";
const link=document.createElement("a");link.href="/hourly/";link.textContent="View the recorded strategies";notice.append(link);
}else{
window.H1_TEAM_REV="c6b6a4a1a2c6e63586e29a72";
window.H1_SEARCH_REV="97b888a62c5c1e55732e1421";
window.H1_RULES={"ema":{"name":"EMA Cross","kind":"Trend following","trigger":"Buy when the 20-hour exponential average crosses above the 50-hour average. Sell on a cross below.","exit":"An opposite cross exits an open position. A new trade needs another signal. The target is 1.5 times the stop distance.","color":"#ffca53"},"rsi":{"name":"RSI Recovery","kind":"Momentum reversal","trigger":"Buy after the 14-hour relative strength index crosses back above 30. Sell after it crosses back below 70.","exit":"Close a long when RSI crosses above 50, or a short when it crosses below 50. There is no fixed profit target.","color":"#53e4fa"},"channel":{"name":"Channel Breakout","kind":"Price breakout","trigger":"Buy a close above the previous 20 hourly highs. Sell a close below the previous 20 lows. The signal hour is excluded from that channel.","exit":"The target is 1.5 times the stop distance. A second break while a trade is open cannot add to it.","color":"#ff9289"},"bands":{"name":"Band Reentry","kind":"Mean reversion","trigger":"Use a 20-hour mean and bands two population standard deviations away. Buy a close back above the lower band, or sell one back below the upper band.","exit":"Exit a long when the close crosses above the mean, or a short when it crosses below. There is no fixed profit target.","color":"#87efae"},"regime":{"name":"Regime Switch","kind":"Trend and reversal","trigger":"At a 14-hour ADX of 25 or higher, take a 20 and 50 EMA cross. Otherwise take an RSI recovery through 30 for a buy or 70 for a sell.","exit":"The target is 1.5 times the stop distance. A change of regime by itself never triggers an exit.","color":"#c4abff"}};
;(()=>{// The two labs share controls, never storage or import formats.
const hourly = globalThis.location?.pathname === '/hourly/lab/';
const page = hourly ? '/hourly/lab/' : '/lab/';
const prefix = hourly ? 'goldbots:hourly:vault:v1:' : 'goldbots:lab:vault:v1:';
const format = hourly ? 'goldbots-hourly-setups' : 'goldbots-lab-setups';
const capacity = 40;
const fileLimit = 192 * 1024;
const dateLabel = new Intl.DateTimeFormat('en-US', {dateStyle:'medium', timeStyle:'medium'});
const storageError = 'Browser storage is full or unavailable. Check site permissions and free space, then retry.';
const invalidFile = 'Invalid or incompatible setup file. Nothing was imported.';
const privateField = /^(?:account|user|client|customer|person|device|session|visitor|contact|profile|owner|broker|telegram|email|phone|mobile)(?:id|number|name|no|login|handle|email|address)?$/;
const privateValue = /^(?:id|uid|mail|address|login|password|token|name|firstname|lastname|fullname|file|filename|referrer|utm.*)$/;
class VaultError extends Error {}

function exact(value, fields) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function label(value, max) {
  return typeof value === 'string' && value.length <= max && value.trim() && value.trim() === value &&
    !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069<>]/u.test(value) &&
    !/\S+@\S+|\+\d[\d ()-]{8,}\d/.test(value);
}

// Keep the fragment intact. Only the lab knows the allowed setup fields and frozen versions.
function safeLink(href, validate) {
  if (typeof href !== 'string' || href.length > 2048 || !href.startsWith(page) || !/^#[-\w.%~+:,|=&]+$/.test(href.slice(page.length))) return false;
  try {
    const url = new URL(href, document.baseURI);
    if (url.origin !== location.origin || url.pathname !== page || url.search || url.hash !== href.slice(page.length)) return false;
    const keys = new Set();
    for (const part of href.slice(page.length + 1).split('&')) {
      const decoded = decodeURIComponent(part);
      if (!/^[-\w.~+:,|=]+$/.test(decoded) || /\+\d{9,}/.test(decoded)) return false;
      const key = decoded.split('=', 1)[0].toLowerCase().replace(/[-_.]/g, '');
      if (!key || keys.has(key) || privateField.test(key) || privateValue.test(key)) return false;
      keys.add(key);
    }
    return validate(href) === true;
  } catch {
    return false;
  }
}

function validSetup(item, validate) {
  return exact(item, ['name','title','href','savedAt']) && label(item.name, 64) && label(item.title, 180) &&
    Number.isSafeInteger(item.savedAt) && item.savedAt > 0 && item.savedAt <= Date.now() + 86400000 &&
    safeLink(item.href, validate);
}

function parseFile(text, validate) {
  let data;
  try { data = JSON.parse(text); } catch { throw new VaultError(invalidFile); }
  if (!exact(data, ['format','version','setups']) || data.format !== format || data.version !== 1 ||
      !Array.isArray(data.setups) || !data.setups.length || data.setups.length > capacity ||
      !data.setups.every(item => validSetup(item, validate))) throw new VaultError(invalidFile);
  return data.setups;
}

function readVault(validate) {
  const store = window.localStorage;
  const entries = [];
  for (const key of Object.keys(store)) {
    if (!key.startsWith(prefix)) continue;
    const raw = store.getItem(key);
    if (raw === null) continue;
    let setup = null;
    if (raw.length <= 4096) {
      try {
        const parsed = JSON.parse(raw);
        if (validSetup(parsed, validate)) setup = parsed;
      } catch { /* Corrupt entries can still be removed individually. */ }
    }
    entries.push({key, raw, setup});
    if (entries.length > capacity) break;
  }
  // Two tabs may save in the same millisecond. Local keys change when moving a file.
  return entries.sort((a,b) => {
    const time = (b.setup?.savedAt || 0) - (a.setup?.savedAt || 0);
    if (time) return time;
    const left = a.setup ? a.raw : a.key, right = b.setup ? b.raw : b.key;
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

function appendSetups(entries, setups) {
  if (entries.length + setups.length > capacity) throw new VaultError('This browser holds up to '+capacity+' setups. Delete a setup and retry.');
  const written = [];
  try {
    for (const setup of setups) {
      const key = prefix + crypto.getRandomValues(new Uint32Array(4)).join('-');
      if (localStorage.getItem(key) !== null) throw new Error();
      const raw = JSON.stringify(setup);
      localStorage.setItem(key, raw);
      written.push({key, raw});
    }
  } catch {
    // A quota error midway through an import must leave the previous vault intact.
    try {
      for (const {key, raw} of written) {
        if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
      }
    } catch { throw new VaultError('Storage failed during import. Check the saved list before retrying.'); }
    throw new VaultError(storageError);
  }
}

function node(tag, text, cls) {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}

function mountVault(root, {snapshot, validate}) {
  const controller = new AbortController();
  const {signal} = controller;
  const hadClass = root.classList.contains('labVault');
  root.classList.add('labVault');
  root.innerHTML = `
    <div class="lv-head">
      <h2>Saved setups</h2><span class="lv-count"></span>
    </div>
    <p class="lv-note">Saved only in this browser. Clearing site data removes these setups.</p>
    <form autocomplete="off">
      <label>Setup name<input required maxlength="64" type="text" placeholder="e.g. Morning range"></label>
      <button type="submit" class="lv-save">Save setup</button>
    </form>
    <div class="lv-status" role="status" aria-atomic="true"></div>
    <p class="lv-empty">No saved setups yet.</p>
    <ul class="lv-list" aria-label="Saved setups"></ul>
    <div class="lv-transfer">
      <p class="lv-note">Move setups between browsers with a JSON file. It includes names and links. Keep personal details out of names.</p>
      <div class="lv-actions">
        <button type="button" class="lv-export">Export JSON</button>
        <button type="button" class="lv-import">Import JSON</button>
        <input type="file" accept=".json,application/json" hidden aria-label="Import setups from JSON">
      </div>
    </div>`;
  const find = selector => root.querySelector(selector);
  const form = find('form'), input = find('input[type=text]'), file = find('input[type=file]');
  const list = find('.lv-list'), status = find('.lv-status'), empty = find('.lv-empty');
  const count = find('.lv-count'), download = find('.lv-export');
  let busy = false, remoteUpdate;

  function report(message, error = false) {
    status.classList.toggle('lv-error', error);
    status.textContent = message;
  }
  function row({key, raw, setup}) {
    const item = node('li', '', 'lv-item');
    item.dataset.key = key;
    const info = node('div', '', 'lv-info');
    const name = setup?.name || 'Unavailable setup';
    const when = setup && dateLabel.format(setup.savedAt);
    const description = setup ? [name,setup.title,when].join(' · ') : name;
    info.append(node('bdi', name, 'lv-name'));
    const actions = node('div', '', 'lv-actions');
    if (setup) {
      const date = node('time', when, 'lv-date');
      date.dateTime = new Date(setup.savedAt).toISOString();
      info.append(node('span', setup.title, 'lv-title'), date);
      const link = node('a', 'Reopen', 'lv-open');
      link.href = setup.href;
      link.rel = 'noreferrer';
      link.setAttribute('aria-label', 'Reopen '+description);
      link.addEventListener('click', event => {
        try {
          if (localStorage.getItem(key) === raw && safeLink(setup.href, validate)) {
            // Same-fragment navigation emits no hashchange. Reapply without reloading the draft.
            if (link.href === location.href && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
              event.preventDefault();
              window.dispatchEvent(new HashChangeEvent('hashchange', {oldURL:location.href, newURL:link.href}));
            }
            return;
          }
        } catch { /* Refresh will report blocked storage. */ }
        event.preventDefault();
        refresh('This setup changed or is no longer available.', true);
      });
      actions.append(link);
    } else {
      info.append(node('span', 'Invalid data or unavailable version. Excluded from export.', 'lv-title'));
    }
    const remove = node('button', 'Delete', 'lv-delete');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Delete '+description);
    remove.addEventListener('click', () => change(() => {
      if (localStorage.getItem(key) !== raw) throw new VaultError('This setup has already changed. Review the updated list.');
      localStorage.removeItem(key);
      return 'Setup deleted.';
    }));
    actions.append(remove);
    item.append(info, actions);
    return item;
  }
  function refresh(message = '', error = false) {
    if (signal.aborted) return;
    clearTimeout(remoteUpdate);
    let entries;
    try { entries = readVault(validate); }
    catch {
      count.textContent = 'Unavailable';
      download.disabled = true;
      empty.hidden = true;
      list.replaceChildren();
      report(storageError, true);
      return;
    }
    const focus = document.activeElement;
    const previous = focus?.closest('.lv-item');
    const index = Array.from(list.children).indexOf(previous);
    list.replaceChildren(...entries.map(row));
    count.textContent = entries.length+' / '+capacity;
    download.disabled = !entries.some(entry => entry.setup);
    empty.hidden = entries.length !== 0;
    if (index >= 0) {
      const same = entries.findIndex(entry => entry.key === previous.dataset.key);
      const next = list.children[same < 0 ? Math.min(index, entries.length - 1) : same];
      (next?.querySelector(focus.tagName) || input).focus({preventScroll:true});
    }
    report(message, error);
  }

  // Always read current records inside the lock. Separate keys also isolate writers on older browsers.
  async function change(operation) {
    if (signal.aborted) return;
    if (busy) return report('Another change is in progress. Please retry in a moment.', true);
    busy = true;
    try {
      const run = () => {
        if (!signal.aborted) refresh(operation(readVault(validate)));
      };
      if (navigator.locks) await navigator.locks.request(prefix, {signal}, run);
      else run();
    } catch (error) {
      refresh(error instanceof VaultError ? error.message : storageError, true);
    } finally { busy = false; }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const draft = input.value;
    const name = draft.trim();
    if (!label(name, 64)) {
      input.focus();
      return report('Enter a short setup name without contact details or markup.', true);
    }
    let current;
    try { current = snapshot(); } catch { current = null; }
    const setup = {name, title:current?.title, href:current?.href, savedAt:Date.now()};
    if (!validSetup(setup, validate)) return report('This setup is unavailable. Check the settings and try again.', true);
    change(entries => {
      appendSetups(entries, [setup]);
      if (input.value === draft) input.value = '';
      return 'Setup saved.';
    });
  }, {signal});

  download.addEventListener('click', () => {
    try {
      const setups = readVault(validate).flatMap(entry => entry.setup ? [entry.setup] : []);
      if (!setups.length || setups.length > capacity) return refresh('No valid export available.', true);
      const json = JSON.stringify({format, version:1, setups});
      const url = URL.createObjectURL(new Blob([json], {type:'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = format + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      report('Prepared '+setups.length+(setups.length === 1 ? ' setup' : ' setups')+' for download.');
    } catch { report('Could not export. Check browser storage and download permissions.', true); }
  }, {signal});
  find('.lv-import').addEventListener('click', () => file.click(), {signal});
  file.addEventListener('change', async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected) return;
    if (!selected.size || selected.size > fileLimit) return report('Choose a nonempty JSON file up to 192 KB.', true);
    let text;
    try { text = await selected.text(); }
    catch { if (!signal.aborted) report('Unable to read the selected file.', true); return; }
    if (signal.aborted) return;
    change(entries => {
      const incoming = parseFile(text, validate);
      const identity = item => JSON.stringify([item.name, item.href, item.savedAt]);
      const seen = new Set(entries.filter(entry => entry.setup).map(entry => identity(entry.setup)));
      const added = incoming.filter(item => {
        const id = identity(item);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      appendSetups(entries, added);
      const skipped = incoming.length - added.length;
      return 'Imported '+added.length+'.' + (skipped ? ' Skipped '+skipped+(skipped === 1 ? ' duplicate.' : ' duplicates.') : '');
    });
  }, {signal});
  window.addEventListener('storage', event => {
    if (event.key !== null && !event.key.startsWith(prefix)) return;
    // A batch writes one key per record. Refresh once when the burst ends.
    clearTimeout(remoteUpdate);
    remoteUpdate = setTimeout(() => refresh('Saved setups updated in another tab.'), 25);
  }, {signal});
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); }, {signal});
  refresh();
  return () => {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(remoteUpdate);
    root.replaceChildren();
    if (!hadClass) root.classList.remove('labVault');
  };
}

window.mountH1Vault=mountVault;})();;
// Five independent accounts on a single, linear UTC clock. All cash is in $0.0001.
;(() => {
  'use strict';
  const start = Date.UTC(2026, 0, 1);
  const finish = Date.UTC(2026, 11, 1) - 1;
  const span = finish - start;
  const mounted = new WeakMap();
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov'];
  const palette = ['#ffca53', '#53e4fa', '#ff9289', '#87efae', '#c4abff'];
  const dashes = ['none', '9 3', '4 3', '12 3 2 3', '2 3'];
  const symbols = [
    'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
    'M0 -5.5L5.5 0 0 5.5 -5.5 0Z',
    'M-4 -4H4V4H-4Z',
    'M0 -5.5L5 4H-5Z',
    'M-5 -2H-2V-5H2V-2H5V2H2V5H-2V2H-5Z'
  ];
  const number = new Intl.NumberFormat('en-US');
  function money(n, axis = false) {
    const units = Math.abs(n);
    const fraction = String(units % 10000).padStart(4, '0');
    const decimals = axis ? fraction.replace(/0+$/, '') : fraction;
    return (n < 0 ? '−$' : '$') + number.format(Math.floor(units / 10000)) + (decimals ? '.' + decimals : '');
  }

  function html(parent, tag, cls, label) {
    const el = document.createElement(tag);
    el.className = cls;
    if (label !== undefined) el.textContent = label;
    parent.append(el);
    return el;
  }

  function svg(parent, tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  }

  function icon(parent, d) {
    const el = svg(parent, 'svg', {viewBox:'0 0 24 24', 'aria-hidden':true, class:'htIcon'});
    return svg(el, 'path', {d});
  }

  // Only literal colors with enough contrast against the plot can reach SVG.
  function color(hex) {
    if (typeof hex !== 'string' || !/^#[\da-f]{6}$/i.test(hex)) return null;
    const [r,g,b] = hex.slice(1).match(/../g).map(s => {
      const c = parseInt(s, 16) / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126*r + .7152*g + .0722*b >= .25 ? hex.toLowerCase() : null;
  }

  function prepare(series, deposit) {
    if (!Array.isArray(series) || series.length !== 5) throw new TypeError('Expected five accounts.');
    const slugs = new Set(), used = new Set(), events = new Set([start, finish]);
    let low = deposit, high = deposit, count = 0;
    const bots = Array.from(series, (s, i) => {
      if (typeof s?.slug !== 'string' || !s.slug || slugs.has(s.slug) ||
          typeof s.name !== 'string' || !s.name.trim() || !Array.isArray(s.trades))
        throw new TypeError('Expected unique named accounts and trade arrays.');
      slugs.add(s.slug);
      let ink = color(s.color);
      if (!ink || used.has(ink)) ink = palette.slice(i).concat(palette.slice(0, i)).find(c => !used.has(c));
      used.add(ink);
      const times = [], balances = [deposit];
      let cash = deposit, last = start;
      for (const trade of s.trades) {
        if (!Number.isSafeInteger(trade?.t) || trade.t < last || trade.t > finish ||
            !Number.isSafeInteger(trade.net) || !Number.isSafeInteger(cash + trade.net))
          throw new RangeError('Expected ordered 2026 January–November closes and integer cash units.');
        last = trade.t;
        cash += trade.net;
        times.push(last);
        balances.push(cash);
        low = Math.min(low, cash);
        high = Math.max(high, cash);
        events.add(last);
        count++;
      }
      return {slug:s.slug, name:s.name, ink, times, balances, dash:dashes[i], symbol:symbols[i]};
    });
    return {bots, low, high, count, stops:Array.from(events).sort((a,b) => a-b)};
  }

  // Include all closes at the inspected millisecond, preserving their source order.
  function through(times, t) {
    let lo = 0, hi = times.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (times[mid] <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function ruler(low, high, deposit) {
    if (low === high) return [deposit];
    const raw = Math.max(1, (high - low) / 5);
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].find(n => n*power >= raw) * power;
    const from = Math.floor((low - deposit)/step);
    const to = Math.ceil((high - deposit)/step);
    return Array.from({length:to - from + 1}, (_,i) => deposit + (from + i)*step);
  }

  function mount(root, series, onPick, depositUnits = 1000 * 10000) {
    if (!Number.isSafeInteger(depositUnits) || depositUnits % 10000 !== 0 ||
        depositUnits < 100 * 10000 || depositUnits > 100000 * 10000)
      throw new RangeError('Expected opening cash in units of $0.0001 for $100 to $100,000 in whole dollars.');
    const deposit = depositUnits;
    const opening = money(deposit, true);
    const {bots, count, low, high, stops} = prepare(series, deposit);
    if (onPick != null && typeof onPick !== 'function') throw new TypeError('Expected a selection handler.');
    mounted.get(root)?.destroy();
    const events = new AbortController();
    const listen = (target, type, fn) => target.addEventListener(type, fn, {signal:events.signal});
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const panel = document.createElement('div');
    panel.className = 'hourTrack';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Closed balances in USD, January through November 2026');
    const header = html(panel, 'div', 'htHeader');
    const brand = html(header, 'div', 'htBrand');
    icon(brand, 'M2 19H8V12H15V5H22M2 10H5M13 19H21V14');
    html(brand, 'strong', '', 'Closed balances');
    const status = html(header, 'span', 'htStatus');
    status.setAttribute('role', 'status');
    const clock = html(header, 'time', 'htClock');
    const date = html(clock, 'b', '');
    const time = html(clock, 'span', '');
    const layout = html(panel, 'div', 'htLayout');
    const stage = html(layout, 'div', 'htStage');
    const plot = svg(stage, 'svg', {class:'htPlot', role:'img', 'aria-label':count ?
      'Five balances by UTC close. Each step is a settled trade. Use the slider to inspect exact values.' :
      'No trades closed. All five balances remained at the initial ' + opening + '.'});
    const axis = svg(plot, 'g', {class:'htAxis'});
    const reveal = svg(plot, 'svg', {overflow:'hidden'});
    const lines = svg(reveal, 'g', {});
    const cursor = svg(plot, 'line', {class:'htCursor'});
    const markers = svg(plot, 'g', {});

    const controls = html(stage, 'div', 'htControls');
    const seek = html(controls, 'input', 'htSeek');
    seek.type = 'range';
    seek.min = start;
    seek.max = finish;
    seek.step = 1;
    seek.setAttribute('aria-label', 'Replay time in UTC');
    const transport = html(controls, 'div', 'htTransport');
    function button(action, label) {
      const b = html(transport, 'button', 'htButton');
      b.type = 'button';
      b.dataset.action = action;
      b.title = label;
      b.setAttribute('aria-label', label);
      return b;
    }
    const previous = button('previous', 'Previous close');
    icon(previous, 'M6 5V19M18 5L10 12 18 19');
    const play = button('play', 'Play');
    const glyph = icon(play, '');
    const playText = html(play, 'span', '');
    const next = button('next', 'Next close');
    icon(next, 'M18 5V19M6 5L14 12 6 19');
    const speed = html(transport, 'select', 'htSpeed');
    speed.setAttribute('aria-label', 'Playback speed');
    for (const n of [.5, 1, 2, 4]) speed.add(new Option(n + '×', String(n)));
    speed.value = '1';
    play.disabled = speed.disabled = seek.disabled = !count;
    const tally = html(controls, 'span', 'htTally');
    const legend = html(layout, 'div', 'htLegend');
    legend.setAttribute('role', 'group');
    legend.setAttribute('aria-label', 'Select a strategy to highlight its balance');
    const wide = money(low).length > 11 || money(high).length > 11 ||
      bots.some(b => b.times.length >= 1000);
    for (const bot of bots) {
      const line = svg(lines, 'path', {class:'htCurve', fill:'none', stroke:bot.ink,
        'stroke-dasharray':bot.dash, 'data-slug':bot.slug});
      const point = svg(markers, 'g', {});
      const halo = svg(point, 'circle', {r:9, fill:bot.ink, 'fill-opacity':.25});
      svg(point, 'path', {d:bot.symbol, fill:bot.ink, stroke:'#09121e', 'stroke-width':1.4});
      const pick = html(legend, 'button', 'htPick');
      pick.type = 'button';
      pick.dataset.slug = bot.slug;
      const key = svg(pick, 'svg', {class:'htKey', 'aria-hidden':true, viewBox:'0 0 32 18'});
      svg(key, 'path', {d:'M0 9H32', stroke:bot.ink, 'stroke-width':2, 'stroke-dasharray':bot.dash});
      svg(key, 'path', {d:bot.symbol, fill:bot.ink, transform:'translate(16 9)'});
      const title = html(pick, 'span', 'htName', bot.name);
      icon(title, 'M4 13L9 18 20 6');
      const balance = html(pick, 'b', 'htBalance');
      const result = html(pick, 'span', 'htCount');
      if (wide) {
        balance.style.minWidth = 'max-content';
        balance.style.fontSize = '17px';
        result.style.textAlign = 'right';
        pick.style.columnGap = '6px';
        pick.style.paddingInline = '8px';
      }
      Object.assign(bot, {line, point, halo, pick, balance, result});
      listen(pick, 'click', () => choose(bot));
    }
    const guide = html(panel, 'div', 'htGuide');
    html(guide, 'span', '', opening + ' USD per account · Closed trades only');
    if (count) html(guide, 'span', '', 'Tap or hover to inspect · ← → step by close');

    const ticks = ruler(low, high, deposit);
    let current = finish, preview = null, layoutBox, pointer;
    let playing = false, frame = 0, last = 0;
    function draw() {
      const w = plot.clientWidth, h = plot.clientHeight;
      if (!w || !h || events.signal.aborted) return;
      preview = null;
      plot.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      axis.replaceChildren();
      const top = 16, bottom = h - 32;
      const y = value => ticks.length === 1 ? (bottom + top) / 2 :
        top + (bottom - top)*(ticks.at(-1) - value)/(ticks.at(-1) - ticks[0]);
      const labels = ticks.map(value => {
        const label = svg(axis, 'text', {y:y(value)+4, 'text-anchor':'end', class:value === deposit ? 'htStart' : ''});
        label.textContent = money(value, true);
        return label;
      });
      const left = Math.ceil(Math.max(...labels.map(el => el.getComputedTextLength()))) + 12;
      const width = Math.max(1, w - left - 12);
      const x = t => width*(t - start)/span;
      layoutBox = {left, width, x, y};
      labels.forEach((label,i) => {
        label.setAttribute('x', left - 10);
        const py = y(ticks[i]);
        svg(axis, 'line', {x1:left, x2:left + width, y1:py, y2:py, class:ticks[i] === deposit ? 'htBase' : ''});
      });
      const skip = width >= 480 ? 1 : width >= 264 ? 2 : width >= 159 ? 3 : 5;
      months.forEach((month, i) => {
        if (i % skip) return;
        const px = left + x(Date.UTC(2026, i, 1));
        svg(axis, 'line', {x1:px, x2:px, y1:top, y2:bottom});
        svg(axis, 'text', {x:px, y:h-7, 'text-anchor':'middle'}).textContent = month;
      });
      reveal.setAttribute('x', left);
      reveal.setAttribute('height', h);
      cursor.setAttribute('y1', top - 7);
      cursor.setAttribute('y2', bottom + 7);
      for (const b of bots) {
        let d = 'M0 ' + y(deposit).toFixed(3);
        b.ends = [d.length];
        for (let i = 0; i < b.times.length; i++) {
          d += 'H' + x(b.times[i]).toFixed(3) + 'V' + y(b.balances[i+1]).toFixed(3);
          b.ends.push(d.length);
        }
        b.path = d;
        b.visible = -1;
      }
      render();
    }

    function render() {
      const t = preview ?? current;
      const moment = new Date(t);
      const iso = moment.toISOString();
      clock.dateTime = iso;
      date.textContent = moment.getUTCDate() + ' ' + months[moment.getUTCMonth()] + ' 2026';
      time.textContent = iso.slice(11, 23) + ' UTC';
      const state = !count ? 'No fills' : preview !== null ? 'Inspect' : playing ? 'Playing' :
        current === finish ? 'Final' : current === start ? 'Start' : 'Paused';
      if (state !== status.textContent) status.textContent = state;
      const spoken = [date.textContent + ' ' + time.textContent];
      let total = 0;
      for (const b of bots) {
        const n = through(b.times, t);
        const cash = b.balances[n];
        total += n;
        if (b.n !== n) {
          b.n = n;
          b.balance.textContent = money(cash);
          b.result.textContent = !b.times.length ? 'No fills' : n === 1 ? '1 close' : number.format(n) + ' closes';
        }
        spoken.push(b.name + ' ' + b.balance.textContent + ', ' + b.result.textContent);
        if (layoutBox) {
          const {left,width,x,y} = layoutBox;
          // A stroke has width. Clipping the full series alone would leak a
          // future vertical step if two closes map to the same screen pixel.
          const visible = t < current ? through(b.times, current) : n;
          if (b.visible !== visible) {
            b.line.setAttribute('d', b.path.slice(0, b.ends[visible]) + 'H' + width);
            b.visible = visible;
          }
          b.point.setAttribute('transform', 'translate(' + (left + x(t)) + ' ' + y(cash) + ')');
        }
      }
      tally.textContent = number.format(total) + ' / ' + number.format(count) + ' closes';
      seek.value = t;
      seek.setAttribute('aria-valuetext', spoken.join('. '));
      if ((current === start && document.activeElement === previous) ||
          (current === finish && document.activeElement === next)) seek.focus({preventScroll:true});
      previous.disabled = !count || current === start;
      next.disabled = !count || current === finish;
      if (layoutBox) {
        const {left,x} = layoutBox;
        reveal.setAttribute('width', x(Math.max(t, current)) + 1);
        cursor.setAttribute('x1', left + x(t));
        cursor.setAttribute('x2', left + x(t));
      }
    }

    function select(slug) {
      if (events.signal.aborted) return false;
      const bot = bots.find(b => b.slug === slug);
      if (!bot) return false;
      for (const b of bots) {
        b.pick.setAttribute('aria-pressed', b === bot);
        b.line.setAttribute('stroke-width', b === bot ? 2.9 : 1.9);
        b.line.setAttribute('opacity', b === bot ? 1 : .82);
        b.halo.setAttribute('visibility', b === bot ? 'visible' : 'hidden');
      }
      lines.append(bot.line);
      markers.append(bot.point);
      return true;
    }

    function choose(bot) {
      if (select(bot.slug)) onPick?.(bot.slug);
    }
    function playback(state) {
      playing = state;
      preview = null;
      cancelAnimationFrame(frame);
      panel.dataset.playing = state;
      const label = state ? 'Pause' : 'Play';
      play.title = playText.textContent = label;
      play.setAttribute('aria-label', label);
      glyph.setAttribute('d', state ? 'M5 4H10V20H5ZM14 4H19V20H14Z' : 'M6 3L21 12 6 21Z');
      if (state) {
        if (current === finish) current = start;
        last = performance.now();
        frame = requestAnimationFrame(advance);
      }
      render();
    }
    function advance(now) {
      if (!playing || events.signal.aborted) return;
      const elapsed = now - last;
      if (elapsed >= (reduced.matches ? 500 : 1000/30)) {
        // A 30-second pass at 1×. Only the clock advances between recorded closes.
        current = Math.min(finish, current + Math.round(elapsed * span * Number(speed.value) / 30000));
        last = now;
        if (current === finish) return playback(false);
        render();
      }
      frame = requestAnimationFrame(advance);
    }
    function seekTo(t) {
      current = Math.max(start, Math.min(t, finish));
      preview = null;
      if (playing) playback(false);
      else render();
    }
    function step(direction) {
      const i = direction > 0 ? through(stops, current) : through(stops, current - 1) - 1;
      seekTo(stops[i] ?? (direction > 0 ? finish : start));
    }
    listen(play, 'click', () => playback(!playing));
    listen(previous, 'click', () => step(-1));
    listen(next, 'click', () => step(1));
    listen(seek, 'input', () => seekTo(Number(seek.value)));
    listen(seek, 'pointerdown', () => { if (playing) playback(false); });
    listen(panel, 'keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target === speed || !count) return;
      if (e.key === 'ArrowLeft' || (e.target === seek && e.key === 'ArrowDown')) step(-1);
      else if (e.key === 'ArrowRight' || (e.target === seek && e.key === 'ArrowUp')) step(1);
      else if (e.key === 'Home') seekTo(start);
      else if (e.key === 'End') seekTo(finish);
      else if (e.key === ' ' && e.target === seek) { if (!e.repeat) playback(!playing); }
      else if (e.key === 'Escape') playback(false);
      else return;
      e.preventDefault();
    });
    listen(document, 'visibilitychange', () => { if (document.hidden && playing) playback(false); });

    function at(e) {
      const rect = plot.getBoundingClientRect();
      const px = (e.clientX - rect.left)*plot.clientWidth/rect.width;
      const ratio = (px - layoutBox.left)/layoutBox.width;
      return start + Math.round(span * Math.max(0, Math.min(1, ratio)));
    }
    function leave() {
      if (preview !== null) { preview = null; render(); }
    }
    listen(plot, 'pointerdown', e => {
      if (!layoutBox || !e.isPrimary || e.button !== 0 || !count) return;
      pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, dragged:false};
      plot.setPointerCapture(e.pointerId);
      // A touch might be the start of a vertical page scroll. Wait for a tap
      // or a deliberate horizontal scrub before pausing and moving the clock.
      if (e.pointerType !== 'touch') seekTo(at(e));
    });
    listen(plot, 'pointermove', e => {
      if (!layoutBox || !e.isPrimary || !count) return;
      if (pointer?.id === e.pointerId) {
        const dx = Math.abs(e.clientX - pointer.x), dy = Math.abs(e.clientY - pointer.y);
        if (!pointer.dragged && e.pointerType === 'touch' && (dx <= 5 || dy > dx)) return;
        if (Math.hypot(dx, dy) > 5) pointer.dragged = true;
        seekTo(at(e));
      } else if (!playing && !pointer && e.pointerType === 'mouse') {
        preview = at(e);
        render();
      }
    });
    listen(plot, 'pointerup', e => {
      if (pointer?.id !== e.pointerId) return;
      const {dragged, y} = pointer;
      pointer = null;
      if (!dragged && e.pointerType === 'touch' && Math.abs(e.clientY - y) > 5) return;
      seekTo(at(e));
      if (dragged) return;
      const rect = plot.getBoundingClientRect();
      const py = (e.clientY - rect.top)*plot.clientHeight/rect.height;
      // Pick the closest visible trace, leaving exact overlaps to the legend.
      const hits = bots.filter(b => b.times.length).map(bot => ({
        bot, distance:Math.abs(layoutBox.y(bot.balances[bot.n]) - py)
      })).sort((a,b) => a.distance - b.distance);
      if (hits[0]?.distance <= 9 && (!hits[1] || hits[1].distance - hits[0].distance > 1))
        choose(hits[0].bot);
    });
    listen(plot, 'pointercancel', () => { pointer = null; });
    listen(plot, 'lostpointercapture', () => { pointer = null; });
    listen(plot, 'pointerleave', leave);

    const observer = new ResizeObserver(draw);
    function destroy() {
      if (events.signal.aborted) return;
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      mounted.delete(root);
      panel.remove();
    }
    const api = {destroy, select};
    mounted.set(root, api);
    root.replaceChildren(panel);
    select((bots.find(b => b.times.length) || bots[0]).slug);
    playback(false);
    draw();
    observer.observe(plot);
    document.fonts?.ready.then(draw);
    return api;
  }

  window.HourTrack = Object.freeze({mount});
})();
;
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
// Public H1 decisions. A ticket number always identifies a signal, including skips.
;(() => {
  'use strict';
  const installed=new WeakMap(), limit=6;
  const labels={filled:'Filled',minimum:'Minimum lot',occupied:'Occupied',late:'Late',
    cash:'Insufficient cash',invalid_stop:'Invalid stop'};
  const exits={time:'24-hour limit',stop:'Stop',target:'Target',signal:'Signal',archive:'Archive end'};
  const integer=Number.isSafeInteger;
  const fmt=new Intl.NumberFormat('en-US');
  const usd=(n,signed=false)=>{
    if(n==null) return '—';
    const a=Math.abs(n);
    return (n<0?'−':signed&&n>0?'+':'')+'$'+fmt.format(Math.floor(a/10000))+'.'+String(a%10000).padStart(4,'0');
  };
  const lots=q=>(q/1000).toFixed(3);
  const stamp=t=>new Date(t).toISOString().slice(0,-1).replace('T',' ');
  const valid=t=>integer(t)&&t>=0&&t<=8640000000000000;
  const color=n=>n<0?'h1dLoss':n>0?'h1dGain':'';
  function add(parent,type,cls,text) {
    const node=document.createElement(type);
    if(cls) node.className=cls;
    if(text!=null) node.append(text);
    parent.append(node);
    return node;
  }
  const box=(parent,cls)=>add(parent,'div',cls);
  const say=(parent,text,cls)=>add(parent,'p',cls,text);
  function button(parent,text,n,label) {
    const b=add(parent,'button','',text);
    b.type='button';
    if(n) b.dataset.decision=n;
    if(label) b.setAttribute('aria-label',label);
    return b;
  }
  function fact(parent,k,v,cls) {
    const item=box(parent);
    add(item,'dt','',k);
    add(item,'dd',cls,v);
  }
  function time(t,short=false) {
    const node=document.createElement('time');
    node.dateTime=new Date(t).toISOString();
    node.textContent=short?stamp(t).slice(0,16):stamp(t);
    return node;
  }

  function index(run) {
    const p=run?.terms;
    if(!p||typeof run.name!=='string'||!run.name.trim()||!Array.isArray(run.decisions)||!Array.isArray(run.trades)||
       !['fixed','compound','cash'].includes(p.mode)||![1,10].includes(p.step)||
       ![p.deposit,p.risk,p.fee].every(integer)||p.fee<0||p.fee>500||p.deposit<100||p.deposit>100000||
       (p.mode==='cash'?p.risk<1||p.risk>Math.min(200000,p.deposit*100):p.risk<10||p.risk>200)) return;
    const rows=[],counts={all:run.decisions.length,blocked:0,over:0};
    let due=-1,filled=0,balance=p.deposit*10000,last=-1,heldBy=0,fees=0;
    for(const d of run.decisions) {
      if(!d||!valid(d.due)||!valid(d.entry)||d.due<=due||d.entry<d.due||![1,-1].includes(d.side)||
         typeof d.reason!=='string'||!Object.hasOwn(labels,d.reason)||
         (d.reason==='invalid_stop'?d.minimum!=null:!integer(d.minimum)||d.minimum<=p.step*p.fee||d.minimum%p.step)||
         (d.budget!=null&&(!integer(d.budget)||d.budget<0))) return;
      due=d.due;
      const n=rows.length+1,side=d.side===1?'Long':'Short',kind=d.reason;
      const cash=d.entry>last?balance:null;
      const budget=cash==null||kind==='occupied'?null:d.budget;
      const occupiedBy=kind==='occupied'&&heldBy&&cash==null?
        'The position from decision #'+heldBy+(last===d.entry?' closed on this tick.':' was still open.'):'';
      let t=null,over=false;
      if(kind==='filled') {
        if(d.trade!==++filled||cash==null||budget==null||d.minimum==null) return;
        t=run.trades[filled-1];
        if(!t||t.entry!==d.entry||t.due!==due||t.side!==d.side||!valid(t.t)||t.t<t.entry||
           ![t.qty,t.fees,t.net,t.planned,t.balance,t.net+t.fees].every(integer)||
           t.qty<=0||t.qty>1000||t.qty%p.step||t.fees!==t.qty*p.fee||
           t.planned!==d.minimum*(t.qty/p.step)||t.planned>budget||t.balance!==balance+t.net||
           typeof t.reason!=='string'||!Object.hasOwn(exits,t.reason)) return;
        balance=t.balance;
        fees+=t.fees;
        last=t.t;
        heldBy=n;
        over=-t.net>budget;
        if(over) counts.over++;
      } else {
        if(d.trade!=null||kind==='minimum'&&!(budget!=null&&d.minimum>budget)) return;
        counts.blocked++;
      }
      counts[kind]=(counts[kind]||0)+1;
      const text=[side,kind,labels[kind],stamp(due),stamp(d.entry),
        t?t.reason+' '+exits[t.reason]+' '+stamp(t.t):'blocked skipped',over?'over budget':''].join(' ').toLowerCase();
      rows.push({n,d,side,t,over,cash,budget,occupiedBy,text});
    }
    if(filled!==run.trades.length||run.net!=null&&run.net!==balance-p.deposit*10000||
       run.fees!=null&&run.fees!==fees) return;
    return {rows,counts};
  }

  function detail(body,r,p) {
    const {d,t,budget,cash}=r;
    const min=d.minimum,fee=p.step*p.fee;
    const times=add(body,'dl','h1dFacts h1dTimes');
    fact(times,'Signal due UTC',time(d.due));
    fact(times,t?'Opened UTC':'First observation UTC',time(d.entry));
    if(t) fact(times,'Closed UTC',time(t.t));
    const facts=add(body,'dl','h1dFacts');
    if(budget!=null) fact(facts,'Risk budget',usd(budget));
    if(min!=null) fact(facts,'Minimum risk',usd(min));
    if(t) {
      fact(facts,'Volume',lots(t.qty)+' '+(t.qty===1000?'lot':'lots'));
      fact(facts,'Exposure',(t.qty/10).toFixed(1)+' oz');
      fact(facts,'Stop before fee',usd(t.planned-t.fees));
      fact(facts,'Round-trip fee',usd(t.fees));
      fact(facts,'Planned loss',usd(t.planned));
      fact(facts,'Gross result',usd(t.net+t.fees,true));
      fact(facts,'Cash before',usd(cash));
      fact(facts,'Net result',usd(t.net,true),color(t.net));
      fact(facts,'Cash after',usd(t.balance));
      fact(facts,'Exit',exits[t.reason]);
      const room=budget-t.planned;
      if(room>0) say(body,usd(room)+' of risk budget was unused. '+
        (t.qty===1000&&room>=min?'The one-lot cap applied.':'Another '+lots(p.step)+' lot would exceed the budget.'));
      say(body,usd(t.planned-t.fees)+' stop risk + '+usd(t.fees)+' fee = '+usd(t.planned)+' planned loss.');
      say(body,usd(t.net+t.fees,true)+' gross − '+usd(t.fees)+' fee = '+usd(t.net,true)+' net.');
      if(-t.net>t.planned) {
        const gap=usd(-t.net-t.planned);
        say(body,r.over&&budget===t.planned?'Loss exceeded both plan and budget by '+gap+'.':
          'Loss exceeded the plan by '+gap+(r.over?' and the budget by '+usd(-t.net-budget)+'.':
          '. It stayed within budget.'),'h1dWarn');
      }
      return;
    }
    let note;
    switch(d.reason) {
      case 'invalid_stop':
        note='No valid stop distance was available. Minimum risk could not be calculated.';
        break;
      case 'occupied':
        note=(r.occupiedBy||'A position occupied this tick.')+' No new budget was set.';
        break;
      case 'late':
        note='The first observation arrived '+((d.entry-d.due)/1000).toFixed(3)+
          ' seconds after the signal, beyond the 60-second limit.';
        break;
      case 'minimum':
        note='The smallest order exceeded the budget by '+usd(min-budget)+'.';
        break;
      case 'cash':
        if(cash!=null) fact(facts,'Closed cash',usd(cash));
        note='The account could not cover the planned loss. The order was not resized.';
        if(cash!=null&&cash<=0) note='Closed cash was zero or negative. New entries were blocked.';
        else if(cash!=null&&budget>=min&&min>0) {
          const steps=Math.min(1000/p.step,Math.floor(budget/min)),cost=min*steps;
          if(cost>cash) note='The planned '+lots(steps*p.step)+' lot order needed '+usd(cost)+
            ', exceeding closed cash by '+usd(cost-cash)+'. No smaller order was substituted.';
        }
    }
    if(!facts.children.length) facts.remove();
    say(body,note,'h1dWarn');
    if(min!=null) say(body,'At '+lots(p.step)+' lot, '+usd(min-fee)+' stop risk + '+usd(fee)+' fee = '+usd(min)+' minimum risk.');
    say(body,'No new position. No fee charged.');
  }

  function mount(root,run,numberOrNull,onPick) {
    installed.get(root)?.destroy();
    const panel=document.createElement('section');
    panel.className='h1Decisions';
    panel.setAttribute('aria-label','Decision log');
    root.replaceChildren(panel);
    let active=true;
    const api={select:()=>{},destroy(){
      if(!active) return;
      active=false;
      installed.delete(root);
      panel.onclick=panel.oninput=panel.onchange=null;
      panel.remove();
      api.select=()=>{};
    }};
    installed.set(root,api);
    const data=index(run);
    if(!data) {
      say(panel,'Decision log unavailable. Check the supplied run.');
      return api;
    }
    const {rows,counts}=data,p=run.terms;
    const top=box(panel,'h1dLine');
    add(top,'h3','','Decision log');
    add(top,'strong','h1dGold',run.name);
    const risk=p.mode==='cash'?usd(p.risk*100)+' fixed budget':
      (p.risk/100).toFixed(2)+'% of '+(p.mode==='fixed'?'starting':'closed')+' cash';
    say(panel,usd(p.deposit*10000)+' start · '+risk+' · '+lots(p.step)+' lot minimum and step · '+
      usd(p.fee*1000)+' round trip per lot');
    if(!counts.filled) say(panel,'No exposure. '+(rows.length?'Every signal was blocked.':'No signals in this run.')+
      ' No return or drawdown to compare.','h1dNotice');
    if(!rows.length) return api;

    say(panel,rows.length+(rows.length===1?' decision':' decisions')+' · '+(counts.filled||0)+' filled · '+counts.blocked+
      ' blocked · '+counts.over+(counts.over===1?' loss':' losses')+' over budget','h1dSummary');
    if(counts.blocked) say(panel,Object.keys(labels).filter(k=>k!=='filled'&&counts[k])
      .map(k=>labels[k]+' '+counts[k]).join(' · '));
    const jumps=box(panel,'h1dBar');
    for(const [text,row] of [['First fill',rows.find(r=>r.t)],['First blocked',rows.find(r=>!r.t)],
      ['First loss over budget',rows.find(r=>r.over)]]) {
      if(row) button(jumps,text+' #'+row.n,row.n);
    }

    let current=null,page=0,results=rows;
    const ticket=box(panel,'h1dTicket');
    const line=box(ticket,'h1dLine');
    const title=add(line,'h4');
    title.tabIndex=-1;
    title.setAttribute('aria-live','polite');
    title.setAttribute('aria-atomic','true');
    const nav=box(line,'h1dSteps');
    const prev=button(nav,'Previous',null,'Previous matching decision');
    const next=button(nav,'Next',null,'Next matching decision');
    const body=box(ticket);
    const filters=box(panel,'h1dFilters');
    const search=add(add(filters,'label','','Search decisions'),'input');
    search.type='search';
    search.placeholder='#12, 2026-03, short, stop';
    search.autocomplete='off';
    search.maxLength=80;
    const filter=add(add(filters,'label','','Outcome'),'select');
    filter.autocomplete='off';
    for(const [k,text] of Object.entries({all:'All decisions',blocked:'Blocked',over:'Loss over budget',...labels}))
      filter.append(new Option(text+' ('+(counts[k]||0)+')',k));
    const reset=button(filters,'Clear',null,'Clear search and filters');
    const pager=box(panel,'h1dLine h1dPager');
    const status=add(pager,'span');
    status.setAttribute('role','status');
    const controls=box(pager,'h1dSteps');
    const earlier=button(controls,'‹',null,'Previous page');
    const later=button(controls,'›',null,'Next page');
    const cols=['Decision','Due UTC','Outcome','Minimum risk','Budget','Net'];
    const headers=box(panel,'h1dRow h1dHead');
    headers.setAttribute('aria-hidden','true');
    for(const c of cols) add(headers,'span','',c);
    const list=add(panel,'ol','h1dList');
    list.setAttribute('aria-label','Decisions in signal order');
    const foot=box(panel,'h1dLine h1dFoot');
    say(foot,'Minimum risk includes the fee. Search by original decision number with #. UTC dates match the signal, first observation or exit.');
    const back=button(foot,'Back to search ↑');

    function draw(i) {
      page=i;
      const start=i*limit,total=results.length;
      const slice=results.slice(start,start+limit);
      const pos=results.indexOf(current);
      // Filtering must not move the search field by the entire height of the ticket.
      ticket.hidden=!current;
      prev.disabled=pos<=0;
      next.disabled=pos<0||pos===total-1;
      reset.disabled=!search.value&&filter.value==='all';
      status.textContent=(total?(start+1)+'–'+(start+slice.length)+' of '+total:'No matching decisions')+
        (current&&pos<0?' · #'+current.n+' outside filter':'');
      earlier.disabled=!i;
      later.disabled=start+limit>=total;
      controls.hidden=back.hidden=total<=limit;
      headers.hidden=!total;
      list.replaceChildren();
      for(const r of slice) {
        const {n,side,d,t,budget}=r;
        const item=add(list,'li');
        item.value=n;
        const b=button(item,null,n);
        b.className='h1dRow';
        if(r===current) b.setAttribute('aria-current','true');
        const outcome=t?'Filled · '+lots(t.qty)+(t.qty===1000?' lot':' lots'):labels[d.reason];
        const values=['#'+n+' · '+side,time(d.due,true),outcome,usd(d.minimum),usd(budget),t?usd(t.net,true):'No fill'];
        values.forEach((v,j)=>{
          const cell=add(b,'span',j===5&&t?color(t.net):'');
          add(cell,'small','',cols[j]);
          cell.append(v);
          if(j===5&&r.over) add(cell,'small','h1dWarn','Over budget');
        });
        b.setAttribute('aria-label','Decision #'+n+', '+side+', due '+stamp(d.due)+' UTC, '+outcome+
          ', minimum risk '+(d.minimum==null?'unavailable':usd(d.minimum))+
          ', budget '+(budget==null?'not evaluated':usd(budget))+(t?', net '+values[5]:', no fill')+
          (r.over?', loss over budget':''));
      }
    }

    function clear() {
      filter.value='all';
      search.value='';
      results=rows;
    }
    function select(n) {
      if(!active) return;
      if(n===null) {
        clear();
        current=null;
        title.textContent='';
        body.replaceChildren();
        draw(0);
        return;
      }
      if(!integer(n)||n<1||n>rows.length) return;
      current=rows[n-1];
      if(!results.includes(current)) clear();
      const d=current.d;
      title.textContent='Decision #'+n+' · '+current.side+' · '+labels[d.reason]+(current.t?' · Trade '+d.trade:'');
      body.replaceChildren();
      detail(body,current,p);
      draw(Math.floor(results.indexOf(current)/limit));
    }
    function refine() {
      const k=filter.value;
      const terms=search.value.toLowerCase().trim().split(/\s+/);
      results=rows.filter(r=>(k==='all'||k===r.d.reason||k==='blocked'&&!r.t||k==='over'&&r.over)&&
        terms.every(s=>s.startsWith('#')?'#'+r.n===s:r.text.includes(s)));
      draw(0);
    }
    panel.oninput=e=>{if(e.target===search) refine()};
    panel.onchange=e=>{if(e.target===filter) refine()};
    panel.onclick=e=>{
      const b=e.target.closest('button');
      if(!active||!b||b.disabled||!panel.contains(b)) return;
      if(b===reset||b===back) {
        if(b===reset) {clear();draw(0)}
        search.focus();
        return;
      }
      if(b===earlier||b===later) {
        draw(page+(b===earlier?-1:1));
        if(b.disabled) (b===earlier?later:earlier).focus();
        return;
      }
      const step=b===prev||b===next;
      const n=step?results[results.indexOf(current)+(b===prev?-1:1)]?.n:Number(b.dataset.decision);
      if(!integer(n)||n<1||n>rows.length) return;
      select(n);
      if(!step||b.disabled) title.focus();
      if(typeof onPick==='function') onPick(n);
    };
    api.select=select;
    select(integer(numberOrNull)&&rows[numberOrNull-1]?numberOrNull:null);
    return api;
  }
  window.H1Decisions={mount};
})();
;
;(() => {
  'use strict';
  const risks = [10,25,40,50,75,100,125,150,200];
  const labels = {ema:'EMA',rsi:'RSI',channel:'Chan.',bands:'Bands',regime:'Reg.'};
  const metrics = [
    ['Net USD',25,'Net after fees · ±$25, ±$50, ±$100'],
    ['Trades',50,'Trade count · 50, 100, 200'],
    ['Closed DD',5,'Drawdown on closed balances · 5%, 10%, 20%']
  ];
  const installed = new WeakMap();
  const usd = {style:'currency',currency:'USD'};
  const money = new Intl.NumberFormat('en-US',usd).format;
  const signed = new Intl.NumberFormat('en-US',{...usd,signDisplay:'exceptZero',
    minimumFractionDigits:4,maximumFractionDigits:4}).format;
  const brief = new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:2}).format;
  const pct = bp => (bp/100).toFixed(2)+'%';
  const cash = n => signed(n).replace('-','−');
  const dd = n => n>0 && n<0.01 ? '<0.01%' : n.toFixed(2)+'%';

  function add(parent,tag,text,cls) {
    const node = document.createElement(tag);
    if (text!=null) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  }
  function button(parent,text,label) {
    const b = add(parent,'button',text);
    b.type = 'button';
    b.setAttribute('aria-label',label);
    return b;
  }
  function pair(parent,full,short) {
    add(parent,'span',full,'hmFull');
    add(parent,'span',short,'hmShort');
  }
  function valid(a) {
    if (!a) return false;
    const {mode,deposit,risk,step,fee} = a;
    return [deposit,risk,fee].every(Number.isSafeInteger) && deposit>=100 && deposit<=100000 &&
      [1,10].includes(step) && fee>=0 && fee<=500 &&
      (mode==='cash' ? risk>=1 && risk<=Math.min(200000,deposit*100) :
        ['compound','fixed'].includes(mode) && risk>=10 && risk<=200);
  }
  function same(a,b) {
    return b && ['deposit','mode','risk','step','fee'].every(k=>a[k]===b[k]);
  }
  function sample(slug,rows,terms) {
    if (!Array.isArray(rows)) return null;
    try {
      const r = window.H1Model.simulate(slug,rows,{...terms});
      const n = r.trades.length;
      if (r.slug!==slug || !same(terms,r.terms) || !Array.isArray(r.trades) ||
          (r.counts.filled??0)!==n || !Number.isSafeInteger(r.net) ||
          (n ? !Number.isFinite(r.closed) || r.closed<0 : r.closed!==null)) return null;
      return [r.net/10000,n,r.closed];
    } catch { return null; }
  }
  function short(value,key) {
    const n = Math.abs(value);
    if (!n) return '0';
    if (key===2 && n<100) return n<0.01 ? '<.01' : n.toFixed(n<10 ? 2 : 1);
    const sign = value<0 ? '−' : key===0 ? '+' : '';
    if (key===0 && n<99.95) return sign+(n<0.01 ? '<.01' : n.toFixed(n<1 ? 2 : 1));
    return sign+(n>=999.5 ? brief(n) : Math.round(n));
  }
  function paint(cell,key) {
    const {b,values} = cell;
    b.replaceChildren();
    b.className = 'hmCell';
    if (!values || !values[1]) {
      b.textContent = !values ? '?' : key===1 ? '0' : '—';
      b.classList.add('hmEmpty');
      return;
    }
    const v = values[key], n = Math.abs(v), cut = metrics[key][1];
    if (n) {
      b.classList.add(key===2 ? 'hmDD' : key===1 ? 'hmCount' : v<0 ? 'hmLoss' : 'hmGain',
        'hm'+(n>=4*cut ? 4 : n>=2*cut ? 3 : n>=cut ? 2 : 1));
    }
    const text = key===0 ? cash(v) : key===2 ? dd(v) : String(v);
    pair(b,text.length>12 ? short(v,key) : text,short(v,key));
  }

  function mount(root,series,tape,onPick) {
    installed.get(root)?.destroy();
    const box = document.createElement('section');
    box.className = 'h1Map';
    box.setAttribute('aria-label','Hourly risk map');
    root.replaceChildren(box);
    const abort = new AbortController();
    const listen = (node,event,handler) => node.addEventListener(event,handler,{signal:abort.signal});
    function destroy() {
      if (abort.signal.aborted) return;
      abort.abort();
      box.remove();
      installed.delete(root);
    }
    const instance = {destroy};
    installed.set(root,instance);
    const a = series?.[0]?.terms;
    if (!valid(a) || !Array.isArray(series) || series.length!==5 ||
        !series.every(s=>s && Object.hasOwn(labels,s.slug) && same(a,s.terms) && typeof s.name==='string') ||
        new Set(series.map(s=>s.slug)).size!==5 || tape?.version!==1 || !tape.books ||
        typeof window.H1Model?.simulate!=='function') {
      add(box,'p','Risk map unavailable. All five strategies need the same account settings and historical model.');
      return destroy;
    }
    const {deposit,step,fee} = a;
    const mode = a.mode==='cash' ? 'fixed' : a.mode;
    const top = add(box,'div',null,'hmTop');
    add(top,'h3',a.mode==='cash' ? 'Fixed percentage preview' : 'Current risk · '+pct(a.risk));
    const startCash = '$'+deposit.toLocaleString('en-US');
    const info = a.mode==='cash' ?
      'Choosing a cell replaces your '+money(a.risk/100)+' cash budget with a fixed percentage of the '+startCash+' start.' :
      mode==='fixed' ? 'Fixed risk uses the '+startCash+' starting balance.' :
        'Compound risk uses the latest closed balance, starting at '+startCash+'.';
    add(box,'p',info,a.mode==='cash' ? 'hmCash' : '');
    add(box,'p',step/1000+' lot minimum and step · '+money(fee/10)+' per lot round trip.');
    const bar = add(top,'div',null,'hmBar');
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','Map metric');
    const legend = add(box,'p',null,'hmLegend');
    legend.setAttribute('role','status');
    const grid = add(box,'table');
    grid.setAttribute('role','grid');
    const head = add(add(grid,'thead'),'tr');
    add(head,'th','Risk').scope = 'col';
    for (const {slug,name} of series) {
      const th = add(head,'th');
      th.scope = 'col';
      th.title = name;
      th.setAttribute('aria-label',name);
      pair(th,name,labels[slug]);
    }
    const body = add(grid,'tbody'), cells = [];
    const preview = add(box,'div','Focus or hover over a cell for its full result.','hmPreview');
    const canPick = typeof onPick==='function';
    const start = a.mode==='cash' ? risks[0] : risks.includes(a.risk) ? a.risk : risks[0];
    let active,metric;
    for (const risk of risks) {
      const row = add(body,'tr');
      const th = add(row,'th',pct(risk));
      th.scope = 'row';
      if (a.mode!=='cash' && risk===a.risk) th.setAttribute('aria-current','true');
      const terms = {deposit,mode,risk,step,fee};
      for (const {slug,name} of series) {
        const values = sample(slug,tape.books[slug],terms);
        const result = !values ? 'Unavailable' : !values[1] ? 'No trades' :
          cash(values[0])+' net · '+values[1]+(values[1]===1 ? ' trade' : ' trades')+' · '+dd(values[2])+' closed DD';
        const summary = name+' · '+pct(risk)+' '+mode+' · '+result;
        const b = button(add(row,'td'),null,(canPick && values ? 'Apply ' : '')+summary);
        b.title = summary;
        b.dataset.slug = slug;
        b.dataset.risk = risk;
        b.tabIndex = risk===start && slug===series[0].slug ? 0 : -1;
        if (!b.tabIndex) active = b;
        cells.push({b,values});
        listen(b,'mouseenter',()=>{preview.textContent=summary;});
        listen(b,'focus',()=>{
          active.tabIndex = -1;
          active = b;
          b.tabIndex = 0;
          preview.textContent = summary;
        });
        if (!values || !canPick) b.setAttribute('aria-disabled','true');
        else listen(b,'click',()=>{
          const focused = document.activeElement===b;
          onPick(slug,{...terms});
          // The host may synchronously rebuild the map when it applies a cell.
          // Continue in that cell unless the host deliberately moved focus.
          if (abort.signal.aborted) {
            installed.get(root)?.show?.(metric);
            if (focused && document.activeElement===document.body) {
              root.querySelector('.hmCell[data-slug="'+slug+'"][data-risk="'+risk+'"]')?.focus({preventScroll:true});
            }
          }
        });
      }
    }
    const buttons = metrics.map(([label],key)=>{
      const b = button(bar,label,label==='Closed DD' ? 'Closed DD · closed balance drawdown' : label);
      listen(b,'click',()=>show(key));
      return b;
    });
    function show(key) {
      metric = key;
      grid.setAttribute('aria-label',metrics[key][0]+' by risk per trade and strategy');
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(key===i)));
      legend.replaceChildren();
      const strip = add(legend,'span',null,'hmStrip');
      strip.setAttribute('aria-hidden','true');
      if (!key) for (const n of [4,3,2,1]) add(strip,'i',null,'hmLoss hm'+n);
      for (const n of [1,2,3,4]) add(strip,'i',null,['hmGain','hmCount','hmDD'][key]+' hm'+n);
      add(legend,'span',metrics[key][2]);
      add(legend,'span',key===1 ? '0 = no trades' : '— No trades');
      if (cells.some(c=>!c.values)) add(legend,'span','? unavailable');
      cells.forEach(cell=>paint(cell,key));
    }
    instance.show = show;
    listen(grid,'keydown',e=>{
      const i = cells.findIndex(c=>c.b===e.target);
      if (i<0) return;
      const left = i-i%5, all = e.ctrlKey || e.metaKey;
      const to = {ArrowUp:i-5,ArrowDown:i+5,PageUp:i%5,PageDown:cells.length-5+i%5,ArrowLeft:Math.max(left,i-1),
        ArrowRight:Math.min(left+4,i+1),Home:all ? 0 : left,End:all ? cells.length-1 : left+4};
      if (!Object.hasOwn(to,e.key)) return;
      e.preventDefault();
      cells[to[e.key]]?.b.focus();
    });
    show(0);
    add(box,'p','Values are rounded. Use arrow keys to explore.'+(canPick ? ' Press Enter or tap a cell to apply its strategy and risk.' : ''));
    return destroy;
  }
  window.H1Map = Object.freeze({mount});
})();
;
// H1 commission scenarios. Cash uses $0.0001 units, rate uses $0.10 per lot.
;(() => {
  'use strict';
  const installed = new WeakMap();
  const labels = ['Fee / lot','Fills','Skips','Fees','Closed DD','Net','First change'];
  const skipped = {minimum:'Below minimum', occupied:'Already open', late:'Late',
    cash:'Insufficient cash', invalid_stop:'Invalid stop'};
  const rate = fee => '$'+(fee/10).toFixed(fee%10 ? 2 : 0);
  const cash = (n, signed=false) => {
    const a = Math.abs(n);
    return (n<0?'−':signed&&n>0?'+':'')+'$'+Math.floor(a/10000).toLocaleString('en-US')+
      '.'+String(a%10000).padStart(4,'0');
  };
  const dd = n => n==null ? '—' : n>0 && n<0.005 ? '<0.01%' : n.toFixed(2)+'%';

  function add(parent, tag, text, cls) {
    const node = document.createElement(tag);
    if (text!=null) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  }

  // A stale tape must not open a different decision in the current account.
  const same = (a,b) => Array.isArray(b) && a.length===b.length &&
    a.every((item,i)=>Object.keys(item).every(k=>item[k]===b[i]?.[k]));

  function compare(run, rows) {
    const rates = [...new Set([0,70,140,210,run.terms.fee])].sort((a,b)=>a-b);
    const books = rates.map(fee=>window.H1Model.simulate(run.slug,rows,{...run.terms,fee}));
    const base = books.find(b=>b.terms.fee===run.terms.fee);
    if (base.net!==run.net || base.closed!==run.closed || base.fees!==run.fees ||
        !same(base.decisions,run.decisions) || !same(base.trades,run.trades))
      throw new Error('Unmatched H1 run');
    return books;
  }

  function action(book, i) {
    const d = book.decisions[i];
    return d.trade==null ? skipped[d.reason] : (book.trades[d.trade-1].qty/1000).toFixed(3)+' lot';
  }

  function render(body,run,rows,picks) {
    const books = compare(run,rows);
    add(body,'p',run.name+' · We recalculate lot sizes and skips at each round-trip fee. Spreads stay fixed.');
    if (!books.some(b=>b.trades.length))
      add(body,'p',rows.length?'No fills at any tested rate.':'No decisions in this run.','h1sNotice');
    const head = add(body,'div',null,'h1sHead');
    head.setAttribute('aria-hidden','true');
    labels.forEach(label=>add(head,'span',label));
    for (const book of books) {
      const {fee} = book.terms;
      const current = fee===run.terms.fee;
      const row = add(body,'dl',null,current?'h1sRow h1sCurrent':'h1sRow');
      row.dataset.fee = fee;
      const fills = book.trades.length;
      const fields = [rate(fee),fills,book.decisions.length-fills,cash(book.fees),
        dd(book.closed),cash(book.net,true),null];
      const cells = fields.map((value,i)=>{
        const field = add(row,'div');
        add(field,'dt',labels[i]);
        return add(field,'dd',value);
      });
      if (book.net) cells[5].className = book.net>0 ? 'h1sGain' : 'h1sLoss';
      const change = cells[6];
      if (current) {
        change.textContent = 'Current setup';
        continue;
      }
      // Fees, budgets and net can change without altering a single action.
      const i = book.decisions.findIndex((d,j)=>d.reason!==run.decisions[j].reason ||
        (d.trade!=null && book.trades[d.trade-1].qty!==run.trades[run.decisions[j].trade-1].qty));
      if (i<0) {
        change.textContent = rows.length ? 'Same decisions' : 'No decisions';
        continue;
      }
      const n = i+1, from = action(run,i), to = action(book,i);
      const button = add(change,'button');
      button.type = 'button';
      button.dataset.n = n;
      button.setAttribute('aria-label','View original decision #'+n+'. '+from+' changes to '+to+
        ' at '+rate(fee)+' per lot.');
      add(button,'span','#'+n);
      add(button,'span',from+' → '+to);
      picks.set(button,n);
    }
    const note = picks.size ? 'Select a number to inspect the first changed size or skip in your original run. ' : '';
    add(body,'p',note+'Drawdown uses closed balances. A dash means no fills.');
  }

  function mount(root,run,rows,onPick) {
    installed.get(root)?.();
    const box = document.createElement('details');
    box.className = 'h1Stress';
    const title = add(box,'summary');
    add(title,'span','Commission sensitivity');
    if (Number.isSafeInteger(run?.terms?.fee)) add(title,'span','Current '+rate(run.terms.fee)+' / lot');
    const picks = new Map();
    box.ontoggle = () => {
      if (!box.open) return;
      box.ontoggle = null;
      const body = add(box,'div',null,'h1sBody');
      try {
        render(body,run,rows,picks);
      } catch {
        picks.clear();
        body.replaceChildren();
        add(body,'p','Commission comparison unavailable. Check the selected run and its decisions.').setAttribute('role','status');
      }
    };
    box.onclick = event => {
      const n = picks.get(event.target.closest('button'));
      if (n) onPick(n);
    };
    function cleanup() {
      if (installed.get(root)!==cleanup) return;
      installed.delete(root);
      box.onclick = box.ontoggle = null;
      picks.clear();
      box.remove();
    }
    root.replaceChildren(box);
    installed.set(root,cleanup);
    return cleanup;
  }
  window.H1Stress = Object.freeze({mount});
})();
;
// H1 Account Lab. All durations use UTC epoch milliseconds, independent of size.
;(function (global) {
  'use strict';
  const installed = new WeakMap();
  const start = Date.UTC(2026,0,1), end = Date.UTC(2026,11,1), hour = 3600000;
  const fields = ['deposit','mode','risk','step','fee'];
  const skipped = ['minimum','occupied','cash','late','invalid_stop'];
  const number = new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format;
  const clock = new Intl.DateTimeFormat('en-GB',{
    timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).format;
  const int = (v,lo,hi) => Number.isSafeInteger(v) && v>=lo && v<=hi;

  function requireValid(ok) {
    if (!ok) throw new RangeError('Inconsistent H1 runs.');
  }

  // Only link fills backed by the exact original decision. Within an account
  // H1 allows one position and blocks another entry even on the closing tick.
  function validate(series) {
    const remaining = new Set(['ema','rsi','channel','bands','regime']);
    requireValid(Array.isArray(series) && series.length===remaining.size);
    const terms = series[0].terms;
    const {deposit,mode,risk,step,fee} = terms;
    requireValid(int(deposit,100,100000) && int(fee,0,500) && [1,10].includes(step) &&
      (mode==='cash' ? int(risk,1,Math.min(200000,deposit*100)) :
        ['compound','fixed'].includes(mode) && int(risk,10,200)));
    return Array.from(series,run=>{
      const {slug,name,decisions,trades} = run;
      requireValid(remaining.delete(slug) && typeof name==='string' && name.trim() &&
        Array.isArray(decisions) && Array.isArray(trades) &&
        fields.every(k=>terms[k]===run.terms[k]));
      let held = 0, filled = 0, prior = start-1, exit = start-1;
      for (const d of decisions) {
        requireValid(int(d.due,prior+1,end-1) && d.due%hour===0 &&
          int(d.entry,d.due,end-1) && (d.side===1 || d.side===-1));
        prior = d.entry;
        if (d.trade===null) {
          requireValid(skipped.includes(d.reason));
          continue;
        }
        const t = trades[filled++];
        requireValid(d.trade===filled && d.reason==='filled' && t && t.due===d.due &&
          t.entry===d.entry && t.side===d.side && t.entry>exit && t.entry-t.due<=60000 &&
          int(t.t,t.entry,end-1));
        held += t.t-t.entry;
        exit = t.t;
      }
      requireValid(filled===trades.length);
      return {slug,name,decisions,trades,held};
    });
  }

  function compare(a,b) {
    let i = 0, j = 0, simultaneous, overlap;
    const signals = [0,0], times = [0,0];
    while (i<a.decisions.length && j<b.decisions.length) {
      const x = a.decisions[i], y = b.decisions[j];
      if (x.due===y.due) {
        signals[x.side===y.side ? 0 : 1]++;
        simultaneous ??= {at:x.due,rows:[x,y],label:'First shared signal'};
      }
      if (x.due<=y.due) i++;
      if (y.due<=x.due) j++;
    }
    // Intersect half-open intervals. Keep the longer position available for
    // the other account's next trade. Equal ends advance both lists.
    i = j = 0;
    while (i<a.trades.length && j<b.trades.length) {
      const x = a.trades[i], y = b.trades[j];
      const at = Math.max(x.entry,y.entry), until = Math.min(x.t,y.t);
      if (until>at) {
        times[x.side===y.side ? 0 : 1] += until-at;
        overlap ??= {at,rows:[x,y],label:'First overlap'};
      }
      if (x.t<=y.t) i++;
      if (y.t<=x.t) j++;
    }
    const both = times[0]+times[1];
    return {signals,times,both,either:a.held+b.held-both,first:overlap || simultaneous};
  }

  function add(parent,tag,text,cls) {
    const el = document.createElement(tag);
    if (text!=null) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }

  function duration(parent,ms) {
    const text = !ms ? '0 h' : ms<1000 ? ms+' ms' : ms<60000 ? number(ms/1000)+' s' :
      ms<hour ? number(ms/60000)+' min' : number(ms/hour)+' h';
    const el = add(parent,'time',text);
    el.dateTime = 'PT'+ms/1000+'S';
    el.title = number(ms)+' ms';
  }

  function strategy(parent,run,peer,event,index,picks) {
    const line = add(parent,'div');
    if (event) {
      const {due,side} = event.rows[index];
      const direction = side===1?'long':'short';
      const btn = add(line,'button',run.name);
      btn.type = 'button';
      add(btn,'span',' · '+direction+' ↗').setAttribute('aria-hidden','true');
      btn.setAttribute('aria-label',run.name+' · '+direction+' signal due '+clock(due)+
        ' UTC · Inspect '+event.label.toLowerCase()+' with '+peer.name);
      picks.set(btn,[run.slug,due]);
    } else add(line,'b',run.name);
    duration(line,run.held);
  }

  function split(row,label,values,asTime) {
    const box = add(row,'div',null,asTime?'hoTimes':'hoSignals');
    add(box,'b',label);
    values.forEach((v,i)=>{
      const line = add(box,'div',null,i?'hoOpp':'hoSame');
      add(line,'span',i?'Opposite':'Same');
      if (asTime) duration(line,v);
      else add(line,'strong',v);
    });
  }

  function share(row,{times,both,either}) {
    const box = add(row,'div',null,'hoShare');
    add(box,'b','Both / either open');
    if (!either) {
      add(box,'div','No time held');
      return;
    }
    const line = add(box,'div');
    const pct = 100*both/either;
    add(line,'strong',!both?'0%':pct<0.1?'<0.1%':both===either?'100%':
      pct>99.9?'>99.9%':pct.toFixed(1)+'%');
    const bar = document.createElementNS('http://www.w3.org/2000/svg','svg');
    bar.setAttribute('aria-hidden','true');
    line.append(bar);
    times.forEach((ms,i)=>{
      const part = document.createElementNS('http://www.w3.org/2000/svg','rect');
      part.setAttribute('x',(i?100*times[0]/either:0)+'%');
      part.setAttribute('width',100*ms/either+'%');
      part.setAttribute('height','100%');
      part.setAttribute('class',i?'hoOpp':'hoSame');
      bar.append(part);
    });
    const total = add(box,'div');
    duration(total,both);
    add(total,'span','of');
    duration(total,either);
  }

  function pair(list,a,b,picks) {
    const result = compare(a,b), first = result.first;
    const row = add(list,'li');
    row.setAttribute('aria-label',a.name+' and '+b.name);
    const pair = add(row,'div',null,'hoPair');
    add(pair,'b',first ? first.label+' · '+clock(first.at) : 'No shared event');
    strategy(pair,a,b,first,0,picks);
    strategy(pair,b,a,first,1,picks);
    split(row,'Shared signals',result.signals,false);
    split(row,'Held together',result.times,true);
    share(row,result);
  }

  function mount(root,series,onPick) {
    installed.get(root)?.();
    const box = document.createElement('details'), picks = new Map();
    box.className = 'h1Overlap';
    const title = add(box,'summary');
    add(title,'span','Signal & position overlap');
    try {
      const runs = validate(series);
      requireValid(typeof onPick==='function');
      add(title,'span','10 pairs');
      const body = add(box,'div');
      const intro = add(body,'p');
      add(intro,'strong','Jan–Nov 2026 · UTC. ');
      intro.append('Shared signals match by hourly close, including skips. Same means both long or both short. Opposite means one of each.');
      const active = runs.some(run=>run.held);
      const note = add(body,'p',active ?
        'Times beside names cover all fills, including gaps. Overlap = time both open ÷ time either open.' :
        'No time held across these accounts. The overlap share is undefined.');
      const list = add(body,'ul');
      list.setAttribute('role','list');
      runs.forEach((a,i)=>runs.slice(i+1).forEach(b=>pair(list,a,b,picks)));
      if (picks.size) note.append(' Select a name to inspect the event shown.');
      add(body,'p',(active?'Gray means just one position was open. ':'')+
        'We count elapsed milliseconds from entry up to, but excluding, exit. The 8,016 calendar hours include weekends and gaps. The archive has 5,409 observed hourly bars. These separate accounts show neither portfolio performance nor return correlation.');
    } catch {
      picks.clear();
      title.replaceChildren(title.firstChild);
      box.replaceChildren(title);
      add(box,'p','Overlap unavailable. Use five complete runs with the same account settings and UTC history.').setAttribute('role','status');
    }
    box.onclick = e=>{
      const pick = picks.get(e.target.closest('button'));
      if (pick) onPick(...pick);
    };
    function cleanup() {
      if (installed.get(root)!==cleanup) return;
      installed.delete(root);
      box.onclick = null;
      picks.clear();
      box.remove();
    }
    root.replaceChildren(box);
    installed.set(root,cleanup);
    return cleanup;
  }

  global.H1Overlap = Object.freeze({mount});
})(self);
;
;((root)=>{
  'use strict';
  const revision='412fec862f344a7b57d850bc';
  const tapeSHA256='41a90d9fbe9bcb2663d71c075568db915115f15054e6aa4c5f91e53493bdfcd5';
  const modelSHA256='d71d08529bde05cad7b3b7f7b2fbf95200a0fd2f5182257980771171b4a656e4';
  const names={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',
    bands:'Band Reentry',regime:'Regime Switch'};
  const slugs=Object.keys(names),path='/hourly/lab/';
  // The Lab decorates its simulations with the published display fields.
  // Check these against the loaded copy, but never export free text from a run.
  const display=slugs.map(id=>({...root.H1_RULES?.[id]}));
  function check(ok){if(!ok)throw Error('Invalid or stale H1 experiment.');}

  // Canonical data only. Do not invoke accessors, custom serializers or coercion.
  function data(x,depth=0){
    if(x===null||Number.isFinite(x)&&!Object.is(x,-0)||typeof x==='string'&&x.length<=512)return x;
    check(typeof x==='object'&&depth<7);
    const list=Array.isArray(x),keys=Reflect.ownKeys(x),p=Object.getPrototypeOf(x);
    if(list)check(x.length<=1214&&keys.pop()==='length'&&keys.length===x.length);
    else{
      check(keys.length<=16&&(!p||Object.getPrototypeOf(p)===null));
      keys.sort();
    }
    const out=list?[]:Object.create(null);
    for(const k of keys){
      const d=Object.getOwnPropertyDescriptor(x,k);
      check(typeof k==='string'&&d.enumerable&&'value' in d&&(!list||k===String(out.length)));
      out[k]=data(d.value,depth+1);
    }
    return out;
  }

  // Synchronous SHA-256 for the bounded ASCII tape. Replay alone cannot detect
  // a changed outcome on a skipped candidate. Pin the exact build input too.
  const K=[
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rot=(x,n)=>(x>>>n)|(x<<(32-n));
  function sha(s){
    const n=s.length;
    check(n<=100000&&!/[^\x00-\x7f]/.test(s));
    const words=new Uint32Array(Math.ceil((n+9)/64)*16),w=new Uint32Array(64);
    for(let i=0;i<=n;i++)words[i>>2]|=(i<n?s.charCodeAt(i):128)<<(24-8*(i%4));
    words[words.length-1]=n*8;
    let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    for(let off=0;off<words.length;off+=16){
      let [a,b,c,d,e,f,g,h]=H;
      w.set(words.subarray(off,off+16));
      for(let i=0;i<64;i++){
        if(i>=16){
          const x=w[i-15],y=w[i-2];
          w[i]=w[i-16]+(rot(x,7)^rot(x,18)^x>>>3)+w[i-7]+(rot(y,17)^rot(y,19)^y>>>10);
        }
        const t=h+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+K[i]+w[i];
        const u=(rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c));
        h=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+u)|0;
      }
      H=[a,b,c,d,e,f,g,h].map((x,i)=>(x+H[i])>>>0);
    }
    return H.map(x=>x.toString(16).padStart(8,'0')).join('');
  }

  const iso=ms=>new Date(ms).toISOString();
  function usd(v){
    if(v==null)return null;
    check(Number.isSafeInteger(v));
    const s=String(Math.abs(v)).padStart(5,'0');
    return (v<0?'-':'')+s.slice(0,-4)+'.'+s.slice(-4);
  }
  function ledger(run){
    const {slug,terms,trades,decisions,net,fees,closed}=run;
    const counts={filled:0,invalid_stop:0,occupied:0,late:0,minimum:0,cash:0,...run.counts};
    return {slug,name:names[slug],signals:decisions.length,skips:decisions.length-trades.length,
      firstDueUtc:decisions.length?iso(decisions[0].due):null,
      lastDueUtc:decisions.length?iso(decisions.at(-1).due):null,
      counts,totalFeesUsd:usd(fees),totalNetUsd:usd(net),endBalanceUsd:usd(terms.deposit*10000+net),
      maxClosedDrawdownPct:closed,
      decisions:decisions.map((d,i)=>{
        const t=d.trade===null?null:trades[d.trade-1];
        return {n:i+1,signal:d.due,dueUtc:iso(d.due),observedUtc:iso(d.entry),
          side:d.side===1?'long':'short',reason:d.reason,budgetUsd:usd(d.budget),
          minimumUsd:usd(d.minimum),trade:d.trade,entryUtc:t?iso(t.entry):null,
          lots:t?(t.qty/1000).toFixed(3):null,
          plannedUsd:usd(t?.planned),exitUtc:t?iso(t.t):null,exitReason:t?.reason??null,
          grossUsd:usd(t&&t.net+t.fees),feesUsd:usd(t?.fees),netUsd:usd(t?.net),
          balanceUsd:usd(t?.balance),lossOverBudgetUsd:usd(t&&Math.max(0,-t.net-d.budget))};
      })};
  }

  function table(meta,notes,terms,state,runs){
    const common={...meta,chosenSlug:state.slug,sort:state.sort,chosenN:state.n,
      chosenSignal:state.signal,...terms};
    const rows=[];
    for(const {slug,name,decisions,counts,...totals} of runs){
      const base={...common,slug,name};
      rows.push({record:'summary',...base,...totals,...counts,...notes});
      for(const d of decisions)rows.push({record:'decision',...base,...d});
    }
    const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];
    const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
    return [cols.join(','),...rows.map(r=>cols.map(k=>quote(r[k])).join(','))].join('\r\n')+'\r\n';
  }

  function create(input,source,options){
    const tape=data(source),{books,version}=tape;
    check(tape.revision===revision&&version===1&&Object.keys(tape).length===3);
    check(sha(JSON.stringify({books,version}))===tapeSHA256);
    const opts=data(options),{timestamp,href}=opts;
    check(Object.keys(opts).length===2&&typeof timestamp==='string'&&timestamp.length===24&&
      iso(timestamp)===timestamp&&typeof href==='string'&&href.startsWith(path+'#h1='));
    const codec=root.H1State.codec(revision,books),chosen=codec.read(href.slice(path.length));
    check(chosen&&path+codec.write(chosen)===href);
    const {slug,terms,sort,n}=chosen;
    const state={slug,sort,n,signal:n===null?null:books[slug][n-1][0]};
    const supplied=data(input);
    check(Array.isArray(supplied)&&supplied.length===slugs.length);
    const runs=slugs.map((id,i)=>{
      const provided=supplied.find(r=>r.slug===id);
      check(provided);
      const replay=root.H1Model.simulate(id,books[id],terms);
      const expected={...replay,name:names[id]};
      if(Object.hasOwn(provided,'kind')){
        const {kind,trigger,exit,color}=display[i];
        Object.assign(expected,{kind,trigger,exit,color});
      }
      check(JSON.stringify(data(expected))===JSON.stringify(provided));
      return ledger(replay);
    });
    const meta={schema:'goldbots.h1.lab.v1',timestamp,href,revision,tapeVersion:version,
      depositUsd:usd(terms.deposit*10000),commissionPerLotUsd:usd(terms.fee*1000),
      stepLots:(terms.step/1000).toFixed(3),cashRiskUsd:terms.mode==='cash'?usd(terms.risk*100):null};
    const notes={tapeSHA256,modelSHA256,
      coverage:'Historical XAUUSD H1, January through November 2026 UTC. Five separate simulated accounts.',
      startUtc:'2026-01-01T00:00:00.000Z',endExclusiveUtc:'2026-12-01T00:00:00.000Z',
      assumptions:'100 closed hourly bars to warm up. First observation within 60 seconds. One position at a time, up to 1 lot. Fees charged once per fill. Fixed uses initial cash, compound uses last closed cash.',
      units:'Deposit in USD. Risk in basis points or cents for cash mode. Step in 0.001 lots. Fee in USD 0.0001 per 0.001 lot, round trip.',
      ledger:'Signal is due time in UTC epoch milliseconds. Decision n and trade numbers start at 1 per rule. Observed time includes skips. An occupied account has no available budget value.',
      limitations:'Recorded candidates only. Loss can exceed budget. Closed balance drawdown only. No margin, swaps, live execution or forward evidence. Blank fields are unavailable.'};
    const json=JSON.stringify({...meta,...notes,terms,state,runs});
    return {json,csv:table(meta,notes,terms,state,runs)};
  }
  root.H1Report=Object.freeze({create});
})(self);
;
;((root)=>{
  'use strict';
  const path='/hourly/lab/';
  const names={ema:'EMA Cross',rsi:'RSI Recovery',channel:'Channel Breakout',
    bands:'Band Reentry',regime:'Regime Switch'};

  function restore(text,tape){
    if(typeof text!=='string'||text.length>2*1024*1024)return;
    const doc=JSON.parse(text);
    if(doc?.schema!=='goldbots.h1.lab.v1'||doc.revision!==tape.revision||
        doc.tapeVersion!==1||tape.version!==1)return;
    const {timestamp,href}=doc;
    if(typeof timestamp!=='string'||timestamp.length!==24||new Date(timestamp).toISOString()!==timestamp||
        typeof href!=='string'||!href.startsWith(path+'#h1='))return;

    // The local codec supplies the terms. Never restore file-provided account
    // fields, rule labels or decisions, even for an apparently matching revision.
    const codec=root.H1State.codec(tape.revision,tape.books);
    const state=codec.read(href.slice(path.length));
    if(!state)return;
    const canonical=path+codec.write(state);
    if(canonical!==href)return;
    const runs=Object.keys(names).map(slug=>{
      const rows=tape.books[slug];
      if(!Array.isArray(rows)||rows.length>1214)throw Error();
      return {...root.H1Model.simulate(slug,rows,state.terms),name:names[slug]};
    });
    // H1Report pins the tape and model revision. Compare the original string
    // so duplicate keys, alternate encodings and trailing bytes cannot survive.
    const expected=root.H1Report.create(runs,tape,{timestamp,href:canonical});
    if(expected.json===text)return canonical;
  }

  function verify(text,tape){
    try{
      const href=restore(text,tape);
      if(href)return href;
    }catch{
      // Do not leak file fragments from parsing errors to the interface.
    }
    throw Error('Invalid or stale H1 JSON report.');
  }
  root.H1Reopen=Object.freeze({verify});
})(self);
;
// File contents stay in memory only. Restore through the Lab codec after a complete replay.
;((root)=>{
  'use strict';
  function mount(box,tape,apply){
    const select=box.querySelector('#hbLoad'),input=box.querySelector('#hbInput');
    const status=box.querySelector('#hbFileNotice'),cancel=box.querySelector('#hbCancel');
    let revision=0;
    function clear(message=''){
      revision++;
      input.value='';
      status.textContent=message;
      cancel.hidden=true;
    }
    cancel.onclick=()=>{clear('Open cancelled. The current test is unchanged.');select.focus();};
    select.onclick=()=>{
      clear();input.click();
    };
    input.onchange=async()=>{
      const file=input.files[0];
      clear();
      if(!file||box.closest('[inert]')||select.disabled)return;
      if(!/\.json$/i.test(file.name)||!file.size||file.size>2*1024*1024){
        clear('Choose a GoldBots hourly report in JSON format, up to 2 MiB.');return;
      }
      const token=revision,origin=location.href;
      const current=()=>token===revision&&location.href===origin&&box.open&&!box.closest('[inert]')&&!select.disabled;
      status.textContent='Checking all five accounts on this device…';
      cancel.hidden=false;
      try{
        const bytes=await file.arrayBuffer();
        if(!current())return;
        if(bytes.byteLength!==file.size)throw Error();
        // Keep a BOM, if present, so an altered byte sequence cannot match an original export.
        const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
        const href=root.H1Reopen.verify(text,tape);
        if(!current())return;
        clear();
        apply(href);
      }catch{
        if(current())clear('Could not verify this report. Use the original unedited JSON from this version of the hourly Lab. The current test is unchanged.');
      }
    };
    box.addEventListener('toggle',()=>{if(!box.open)clear();});
    window.addEventListener('pagehide',()=>clear());
    return clear;
  }
  root.H1File=Object.freeze({mount});
})(self);
;
;(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const tape=window.H1_TAPE, rules=window.H1_RULES, slugs=Object.keys(rules);
  const codec=H1State.codec(tape.revision,tape.books);
  const usd=(v,places=2)=> (v<0?'−':'')+'$'+(Math.abs(v)/10000).toLocaleString('en-US',
    {minimumFractionDigits:places,maximumFractionDigits:places});
  const signed=v=>(v>0?'+':'')+usd(v,4);
  const percent=v=>(v/100).toFixed(2)+'%';
  const volume=step=>step===1?'0.001':'0.01';
  const cashRisk=terms=>terms.mode==='cash'?terms.risk*100:terms.risk*terms.deposit;
  const describe=t=>usd(t.deposit*10000,0)+' each · '+(t.mode==='cash'?usd(t.risk*100)+' fixed':
    percent(t.risk)+(t.mode==='compound'?' of balance':' of deposit'))+' · '+volume(t.step)+' lot minimum · '+usd(t.fee*1000)+' per lot';
  const compare={net:(a,b)=>b.net-a.net,closed:(a,b)=>a.closed-b.closed,
    fills:(a,b)=>b.trades.length-a.trades.length,fees:(a,b)=>a.fees-b.fees};
  const fields={deposit:$('hbDeposit'),mode:$('hbMode'),risk:$('hbRisk'),step:$('hbStep'),fee:$('hbFee')};
  const compact=matchMedia('(max-width:800px)');
  const config=$('hbConfig');
  config.open=!compact.matches;
  let priorMode='fixed';
  let state,series,race,tickets,closeMap,closeCosts,closeOverlap,epoch=0,dirty=false;
  const cancelOpen=H1File.mount($('hbFiles'),tape,href=>{
    if(dirty||!state)return;
    const next=codec.read(href.slice('/hourly/lab/'.length));
    if(!next)throw Error();
    run(next);url(true);
    if(compact.matches)config.open=false;
    info('Verified five accounts and all 1,214 historical decisions. The original settings are restored.');
    focus(next.n?'hbTickets':'hbResult');
  });
  function info(text){
    $('hbCopyDecision').textContent='Copy link';
    $('hbFileNotice').textContent='';
    const box=$('hbMessage');
    box.textContent=text;box.hidden=!text;
    $('hbManual').hidden=true;$('hbManual').value='';
  }
  function focus(id){
    const el=$(id);
    el.focus({preventScroll:true});el.scrollIntoView({block:'start'});
  }
  function values(){
    return Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.value]));
  }
  function appliedText(t){
    return {deposit:String(t.deposit),mode:t.mode,risk:(t.risk/100).toFixed(2),step:String(t.step),fee:(t.fee/10).toFixed(2)};
  }
  function setFields(terms){
    priorMode=terms.mode;
    for(const [k,v] of Object.entries(appliedText(terms)))fields[k].value=v;
    preview();
  }
  function preview(){
    cancelOpen();
    const raw=values(),cash=raw.mode==='cash',compound=raw.mode==='compound';
    $('hbRiskLabel').textContent=cash?'Risk per trade · USD':'Risk per trade · %';
    $('hbHint').textContent=cash?'$0.01–$2,000, up to your deposit. Risk includes the fee.':
      '0.10–2.00% of '+(compound?'the last closed balance.':'the initial deposit.')+' Risk includes the fee.';
    let draft=null,error='',invalid=null;
    try{draft=H1State.controls(raw);}
    catch(e){error=e.message;invalid=e.field;}
    for(const [name,field] of Object.entries(fields)){
      if(invalid===name){
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','hbHint hbError');
      }else{
        field.removeAttribute('aria-invalid');
        field.setAttribute('aria-describedby','hbHint');
      }
    }
    dirty=!draft||!state||Object.keys(fields).some(k=>draft[k]!==state.terms[k]);
    $('hbError').hidden=!error;
    $('hbError').textContent=error;
    $('hbBudget').textContent=draft?(compound?'Initial budget ':'Risk budget ')+usd(cashRisk(draft),4):'Check account terms';
    $('hbUndo').hidden=!dirty;
    $('hbFlag').textContent=dirty?'Unapplied':'Applied';
    $('hbFlag').dataset.dirty=String(dirty);
    $('hbEdit').textContent=dirty?'Unapplied':'Edit';
    $('hbShare').disabled=$('hbSave').disabled=dirty;
    $('hbVault').inert=dirty;
    $('hbReview').inert=dirty;
    $('hbLoad').disabled=$('hbJSON').disabled=$('hbCSV').disabled=dirty;
    $('hbRace').inert=dirty;
    $('hbExplain').disabled=dirty;
    $('hbTerms').textContent=state?(dirty?'Previous test · ':'')+describe(state.terms):'';
    $('hbTerms').dataset.dirty=String(dirty);
    $('hbSweep').hidden=dirty;
    teamLink();
    if(!dirty){
      const {deposit,step,fee}=state.terms;
      $('hbOptimizer').removeAttribute('aria-disabled');
      $('hbOptimizer').href=$('hbSweep').href='/hourly/optimizer/#'+new URLSearchParams({s:window.H1_SEARCH_REV,deposit,step,fee,
        mode:'both',bot:'all',lo:10,hi:200,stride:1,min:20,cap:1000,goal:'net'});
    }else{
      $('hbOptimizer').removeAttribute('href');
      $('hbOptimizer').setAttribute('aria-disabled','true');
    }
    $('hbTool').classList.toggle('hbPending',dirty);
    for(const btn of document.querySelectorAll('.hbJump [data-to]'))btn.disabled=dirty&&btn.dataset.to!=='hbMethod';
    return draft;
  }
  function teamLink(){
    const team=$('hbTeam');
    team.hidden=dirty||!state||state.terms.mode==='cash';
    if(team.hidden){team.removeAttribute('href');return;}
    const {deposit,risk,mode,fee,step}=state.terms;
    const params=new URLSearchParams({team:window.H1_TEAM_REV,deposit,risk,mode,cap:100,
      fee,step,bots:'ema.rsi.channel.bands.regime'});
    if(state.n){
      params.set('bot',state.slug);
      params.set('signal',String(tape.books[state.slug][state.n-1][0]));
    }
    team.href='/hourly/portfolio/#'+params;
    team.textContent=(state.n?'Same signal · ':'')+'Five bots · 1% cap →';
  }
  function url(push){
    teamLink();
    cancelOpen();
    const hash=codec.write(state);
    if(location.hash!==hash)history[push?'pushState':'replaceState'](null,'',hash);
    epoch++;info('');
  }
  function create(parent,tag,text,cls){
    const el=document.createElement(tag);if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);return el;
  }
  function standings(){
    const holder=$('hbScores');holder.replaceChildren();
    const rows=[...series].sort((a,b)=>Number(!a.trades.length)-Number(!b.trades.length)||
      compare[state.sort](a,b)||slugs.indexOf(a.slug)-slugs.indexOf(b.slug));
    for(const run of rows){
      const btn=create(holder,'button',null,'hbRow');
      btn.type='button';btn.dataset.slug=run.slug;
      btn.setAttribute('aria-pressed',String(state.slug===run.slug));
      const count=run.trades.length;
      const name=create(btn,'span',null,'hbName');
      create(name,'b',run.name);create(name,'small',run.kind);
      const cell=(key,value,cls)=>{const c=create(btn,'span');create(c,'small',key);create(c,'b',value,cls);};
      cell('Filled',count+' / '+run.decisions.length);
      cell('Fees',usd(run.fees,4));
      cell('Closed DD',count?run.closed.toFixed(2)+'%':'—');
      cell('Net P&L',count?signed(run.net):'No fills',run.net>0?'hbPlus':run.net<0?'hbMinus':'');
      cell('End balance',usd(state.terms.deposit*10000+run.net,4));
      btn.onclick=()=>{choose(run.slug);focus('hbDetail');};
    }
  }
  function record(n){
    if(dirty)return;
    state={...state,n};url(false);
  }
  function view(n){
    if(dirty)return;
    tickets.select(n);record(n);focus('hbTickets');
  }
  function detail(){
    const run=series.find(s=>s.slug===state.slug);
    race.select(run.slug);
    for(const b of $('hbScores').children)b.setAttribute('aria-pressed',String(b.dataset.slug===state.slug));
    $('hbProfile').href='/hourly/'+run.slug+'/#record';
    $('hbStrategy').textContent=run.name;
    $('hbRule').textContent=run.trigger+' '+run.exit;
    tickets?.destroy();closeCosts?.();
    tickets=H1Decisions.mount($('hbTickets'),run,state.n,record);
    closeCosts=H1Stress.mount($('hbCosts'),run,tape.books[run.slug],view);
    $('hbBlocked').hidden=!!run.trades.length;
    if(!run.trades.length){
      $('hbBlockReason').textContent=run.name+' had no fills. '+(run.counts.minimum||0)+' signals fell below the lot minimum.';
      const first=run.decisions.findIndex(d=>d.reason==='minimum');
      $('hbExplain').onclick=()=>view(first<0?1:first+1);
    }
  }
  function choose(slug){
    if(dirty||slug===state.slug)return;
    state={...state,slug,n:null};detail();url(true);
  }
  function run(next){
    const rows=slugs.map(slug=>({...H1Model.simulate(slug,tape.books[slug],next.terms),...rules[slug]}));
    epoch++;info('');
    series=rows;state=next;
    $('hbTool').hidden=false;$('hbLinks').hidden=false;$('hbLoading').hidden=true;
    $('hbSort').value=state.sort;
    setFields(state.terms);
    race?.destroy();closeMap?.();closeOverlap?.();
    race=HourTrack.mount($('hbRace'),series,choose,state.terms.deposit*10000);
    standings();detail();
    closeOverlap=H1Overlap.mount($('hbOverlap'),series,(slug,due)=>{
      if(dirty||!state)return;
      const n=series.find(r=>r.slug===slug)?.decisions.findIndex(d=>d.due===due)+1;
      if(!n)return;
      state={...state,slug,n};detail();url(true);focus('hbTickets');
    });
    closeMap=H1Map.mount($('hbMap'),series,tape,(slug,terms)=>{
      if(dirty)return;
      apply({...state,slug,terms,n:slug===state.slug?state.n:null});
    });
  }
  function apply(next){
    const prev=state;
    run(next);url(true);
    if(compact.matches)config.open=false;
    if(next.n&&prev&&prev.slug===next.slug){
      info('Kept decision #'+next.n+' on the same UTC date under the new terms.');
      focus('hbTickets');
    }else focus('hbResult');
  }
  // Capture before the vault can dispatch a same-URL hashchange inside its click handler.
  let reopenLink=null;
  $('hbVault').addEventListener('click',event=>{
    reopenLink=event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey
      ?null:event.target.closest('a.lv-open');
  },true);
  function restore(){
    cancelOpen();
    const fromVault=reopenLink?.isConnected&&reopenLink.href===location.href;
    reopenLink=null;
    const next=codec.read(location.hash);
    if(!next){
      epoch++;
      race?.destroy();tickets?.destroy();closeMap?.();closeCosts?.();closeOverlap?.();
      $('hbOptimizer').removeAttribute('href');
      $('hbOptimizer').setAttribute('aria-disabled','true');
      state=null;$('hbTool').hidden=true;$('hbShare').disabled=$('hbSave').disabled=true;
      $('hbLinks').hidden=false;$('hbLoading').hidden=true;
      info('Test unavailable. The link is incomplete or uses a different model or history. Reset to start a new test.');
      return;
    }
    run(next);
    if(state.n)focus('hbTickets');
    else if(fromVault)focus('hbResult');
  }
  function download(format){
    if(dirty||!state)return;
    cancelOpen();
    const timestamp=new Date().toISOString();
    const href='/hourly/lab/'+codec.write(state);
    try{
      const payload=H1Report.create(series,tape,{timestamp,href})[format];
      const type=format==='csv'?'text/csv;charset=utf-8':'application/json';
      const link=document.createElement('a'),address=URL.createObjectURL(new Blob([payload],{type}));
      link.href=address;
      link.download='goldbots-h1-'+timestamp.slice(0,19).replaceAll(':','-')+'Z.'+format;
      document.body.append(link);
      try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(address),2000);}
      $('hbFileNotice').textContent='Report prepared · '+format.toUpperCase()+' · '+timestamp.slice(0,19).replace('T',' ')+' UTC';
    }catch{
      $('hbFileNotice').textContent='Report unavailable. Reset the test and try again.';
    }
  }
  $('hbJSON').onclick=()=>download('json');
  $('hbCSV').onclick=()=>download('csv');
  $('hbForm').onsubmit=e=>{
    e.preventDefault();
    const terms=preview();
    if(!terms){
      const input=$('hbForm').querySelector('[aria-invalid=true]');
      input?.focus({preventScroll:true});
      (input||$('hbError')).scrollIntoView({block:'center'});return;
    }
    apply({...state,terms});
  };
  $('hbForm').oninput=()=>{epoch++;info('');preview();};
  config.ontoggle=()=>{if(!compact.matches&&!config.open)config.open=true;};
  fields.mode.addEventListener('focus',()=>{priorMode=fields.mode.value;});
  fields.mode.addEventListener('input',()=>{
    const cash=fields.mode.value==='cash';
    const old=priorMode==='cash';
    if(cash!==old){
      try{
        const t=H1State.controls({...values(),mode:priorMode});
        // Conversion always rounds down to the next whole cent or basis point.
        const lower=cash?Math.floor(cashRisk(t)/100):Math.floor(t.risk*100/t.deposit);
        fields.risk.value=lower>0?(lower/100).toFixed(2):'';
      }catch{fields.risk.value='';}
    }
    priorMode=fields.mode.value;
  });
  $('hbUndo').onclick=()=>{setFields(state.terms);fields.deposit.focus();};
  $('hbSort').onchange=e=>{
    if(dirty)return;
    state={...state,sort:e.target.value};standings();url(false);
  };
  $('hbReset').onclick=()=>{run(codec.read(''));url(true);config.open=true;fields.deposit.focus();};
  window.mountH1Vault($('hbVault'),{
    snapshot:()=>state&&!dirty?{
      href:'/hourly/lab/'+codec.write(state),
      title:rules[state.slug].name+' · '+describe(state.terms)+(state.n?' · Decision #'+state.n:'')
    }:null,
    validate:href=>!!codec.read(new URL(href,location.origin).hash)
  });
  $('hbSave').onclick=$('hbSaveDecision').onclick=()=>{
    if(!state||dirty)return;
    $('hbVault').querySelector('input[type=text]').focus();
  };
  $('hbEditTest').onclick=()=>{config.open=true;fields.deposit.focus();};
  $('hbShare').onclick=$('hbCopyDecision').onclick=async()=>{
    if(!state||dirty)return;
    const link=location.origin+location.pathname+codec.write(state);
    const token=++epoch;
    try{
      await navigator.clipboard.writeText(link);
      if(token===epoch){
        info('Test link copied. It includes your account settings'+(state.n?' and selected decision.':'.'));
        $('hbCopyDecision').textContent='Copied';
      }
    }catch{
      if(token!==epoch)return;
      info('Select and copy the test link.');
      const field=$('hbManual');
      field.hidden=false;field.value=link;field.focus();field.select();
    }
  };
  for(const btn of document.querySelectorAll('.hbJump [data-to]'))btn.onclick=()=>focus(btn.dataset.to);
  compact.addEventListener('change',()=>{if(!compact.matches||dirty)config.open=true;});
  window.addEventListener('hashchange',restore);
  restore();
})();

}
