"use strict";
const panel=document.getElementById('pair');
const fee=document.getElementById('cost');
const money=n=>(n<0?'−$':'$')+Math.abs(n).toFixed(2);
panel.innerHTML=['A','B'].map((tag,i)=>'<article><b>Bot '+tag+'</b><label>Net profit in USD<input type="number" step=".01" value="100" max="1000000000" min="-1000000000"></label><label>Completed trades<input type="number" min="1" max="10000000" step="1" value="'+(i?200:20)+'"></label><output aria-live="polite"></output><small></small></article>').join('');
function recalc(){
 document.getElementById('charge').textContent=money(+fee.value);
 for(const a of panel.children){
  const [profit,count]=a.querySelectorAll('input'),p=profit.valueAsNumber,n=count.valueAsNumber;
  const ok=Number.isFinite(p)&&n>0&&Number.isInteger(n)&&profit.validity.valid&&count.validity.valid;
  const total=p-n*Number(fee.value),out=a.querySelector('output');
  out.textContent=ok?money(total):'Check both inputs';
  out.className=total<0?'loss':'gain';
  a.querySelector('small').textContent=ok?(p>0?'Break-even at '+money(p/n)+' extra per trade':'No positive cost buffer'):'';
 }
}
document.getElementById('reset').onclick=()=>{for(const i of panel.querySelectorAll('input'))i.value=i.defaultValue;fee.value='0.5';recalc()};
panel.oninput=fee.oninput=recalc;recalc();

;(() => {
  'use strict';
  const limit = 32 * 1024 * 1024;
  const malformed = 'Choose a complete MT5 Strategy Tester HTML report in English or Russian.';
  class ReportError extends Error {}
  function check(condition, message = malformed) {
    if (!condition) throw new ReportError(message);
  }

  const fields = new Map([
    ['symbol', 'символ'], ['currency', 'валюта'], ['total net profit', 'чистая прибыль'],
    ['total trades', 'всего трейдов'], ['symbols', 'символы'], ['period', 'период'],
    ['initial deposit', 'начальный депозит'], ['leverage', 'плечо'],
    ['history quality', 'качество истории'], ['bars', 'бары'], ['ticks', 'тики'],
    ['equity drawdown relative', 'относительная просадка по средствам']
  ].flatMap(([name, ru]) => [[name, name], [ru, name]]));

  // Read only adjacent summary cells. Never turn file contents into a document.
  function summary(html) {
    const data = new Map();
    // Bound the work on large deal histories and unterminated comments.
    const prefix = html.slice(0, 512 * 1024).replace(/<!--.*?(?:-->|$)/gs, '');
    let row = false, cell = null, field = null, skip = null;
    for (const [part] of prefix.matchAll(/<[^<>]*>|[^<]+/g)) {
      if (part[0] !== '<') {
        if (!skip && cell !== null) cell += part;
        continue;
      }
      const tag = /^<(\/?[a-z]+)\b/i.exec(part)?.[1].toLowerCase();
      if (skip) {
        if (tag === '/' + skip) skip = null;
      } else if (['script', 'style', 'textarea', 'template'].includes(tag)) {
        skip = tag;
      } else if (tag === 'tr' || tag === '/tr') {
        row = tag === 'tr';
        cell = field = null;
      } else if (row && tag === 'td') {
        cell = '';
      } else if (row && tag === '/td' && cell !== null) {
        const value = cell.replace(/&(?:nbsp|#160|#x0*a0);/gi, ' ').replace(/\s+/gu, ' ').trim();
        if (field) {
          check(!data.has(field), 'Choose one test report. The summary contains repeated fields.');
          data.set(field, value);
          field = null;
        } else if (value.endsWith(':')) {
          field = fields.get(value.slice(0, -1).trim().toLowerCase());
        }
        cell = null;
      }
    }
    return data;
  }

  function parse(bytes) {
    check(bytes.byteLength <= limit, 'Choose an HTML report of 32 MiB or less.');
    const raw = new Uint8Array(bytes);
    const wide = (raw[0] === 255 && raw[1] === 254) || (raw[1] === 0 && raw[3] === 0);
    let html;
    try {
      html = new TextDecoder(wide ? 'utf-16le' : 'utf-8', {fatal:true}).decode(raw);
    } catch {
      throw new ReportError('Use a UTF-8 or UTF-16 LE HTML report.');
    }
    const end = /<\/html\s*>/i.exec(html);
    check(/^\s*(?:<!doctype\s+html[^>]*>\s*)?<html\b/i.test(html) &&
      end && !html.slice(end.index + end[0].length).trim() && !html.includes('\0'));
    const data = summary(html);
    const symbol = data.get('symbol');
    check(symbol && data.has('currency') && data.has('total net profit') && data.has('total trades'));
    check(/^XAUUSD[A-Z0-9._+#-]{0,25}$/i.test(symbol), 'Choose an XAUUSD report. Broker suffixes are supported.');
    check(data.get('currency').toUpperCase() === 'USD', 'Choose a USD account report. This tool cannot convert currencies.');

    function number(name, whole = false) {
      const value = data.get(name);
      const pattern = whole ? /^(?:\d+|\d{1,3}(?: \d{3})+)$/ :
        /^[+−-]?(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d{1,2})?$/;
      check(pattern.test(value), 'Check the reported ' + name + ' value.');
      const n = Number(value.replaceAll(' ', '').replace(',', '.').replace('−', '-'));
      check(Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER);
      return n;
    }
    if (data.has('symbols')) check(number('symbols', true) === 1, 'Choose a single-symbol XAUUSD test.');
    const profit = number('total net profit');
    const trades = number('total trades', true);
    check(trades > 0, 'This test has no completed trades. Choose a test with at least one trade.');
    check(Math.abs(profit) <= 1e9 && trades <= 1e7, 'These results exceed the calculator limits.');

    // Only the leading percentage of the relative equity measure is relevant.
    const facts = {'Symbol':symbol};
    const period = data.get('period');
    if (/^(?:MN|[MHDW])\d{1,2}(?: \(\d{4}\.\d\d\.\d\d - \d{4}\.\d\d\.\d\d\))?$/.test(period))
      facts['Period'] = period;
    const usd = n => n.toLocaleString('en-US', {style:'currency', currency:'USD'});
    if (data.has('initial deposit')) facts['Initial deposit'] = usd(number('initial deposit'));
    const leverage = data.get('leverage');
    if (/^1:[1-9]\d{0,6}$/.test(leverage)) facts['Leverage'] = leverage;
    for (const name of ['Bars', 'Ticks']) {
      if (data.has(name.toLowerCase())) facts[name] = number(name.toLowerCase(), true).toLocaleString('en-US');
    }
    const quality = /^(\d{1,3}(?:[.,]\d{1,2})?)\s*%(?:\s+(real ticks|реальных тиков))?$/i.exec(data.get('history quality'));
    if (quality && +quality[1].replace(',', '.') <= 100) facts['History quality'] = quality[1].replace(',', '.') + '%' + (quality[2] ? ' real ticks' : '');
    const dd = /^(\d{1,6}(?:[.,]\d{1,2})?)\s*%(?: \([\d., ]+\))?$/.exec(data.get('equity drawdown relative'));
    if (dd) facts['Relative equity drawdown'] = dd[1].replace(',', '.') + '%';
    return {profit, trades, facts};
  }

  if (typeof module !== 'undefined') {
    module.exports = parse;
    return;
  }
  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  const cards = document.querySelector('.lab #pair');
  const reset = document.getElementById('reset');
  const intro = node('div', null, 'mt5-intro');
  intro.append(node('strong', 'Try your own MT5 reports'),
    node('p', 'Choose a Strategy Tester HTML file for either bot. Use a single XAUUSD test in USD, in English or Russian (up to 32 MiB). Files stay on this device. Nothing is uploaded or saved.'));
  cards.before(intro);
  const difference = node('p', null, 'mt5-difference');
  difference.setAttribute('role', 'status');
  cards.after(difference);
  const reports = new Map();
  function compare(card, facts) {
    if (facts) reports.set(card, facts);
    else reports.delete(card);
    const [a, b] = reports.values();
    const changes = b ? ['Symbol', 'Period', 'Initial deposit', 'Leverage', 'History quality']
      .filter(field => a[field] && b[field] && a[field] !== b[field]) : [];
    difference.textContent = changes.length ? 'Differences between reports · ' + changes.join(' · ') : '';
  }

  for (const card of cards.querySelectorAll('article')) {
    const name = card.querySelector('b');
    const [profit, trades] = card.querySelectorAll('input[type=number]');
    profit.autocomplete = trades.autocomplete = 'off';
    const fee = document.getElementById('cost');
    const caption = node('span', null, 'mt5-caption');
    function showCost() {
      caption.textContent = 'Net after an extra $' + Number(fee.value).toFixed(2) + ' per trade';
    }
    card.querySelector('output').before(caption);
    fee.addEventListener('input', showCost);
    reset.addEventListener('click', showCost);
    showCost();
    const head = node('div', null, 'mt5-head');
    const button = node('button', 'Import HTML', 'outline');
    button.type = 'button';
    button.setAttribute('aria-label', 'Import HTML report for ' + name.textContent);
    const picker = node('input');
    picker.type = 'file';
    picker.accept = '.htm,.html,text/html';
    picker.hidden = true;
    const source = node('span', 'Example', 'mt5-source');
    source.setAttribute('aria-live', 'polite');
    const status = node('p', null, 'mt5-status');
    status.setAttribute('role', 'status');
    const info = node('div', null, 'mt5-info');
    head.append(name, source);
    card.prepend(head, button, status);
    card.append(info);
    cards.parentElement.append(picker);
    button.onclick = () => picker.click();

    let revision = 0;
    function clear(label) {
      revision++;
      compare(card);
      info.replaceChildren();
      status.textContent = '';
      source.textContent = label;
    }
    reset.addEventListener('click', () => clear('Example'));
    card.addEventListener('input', () => clear('Manual'));
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value = '';
      if (!file) return;
      const ticket = ++revision;
      status.textContent = 'Reading summary…';
      try {
        check(file.size <= limit, 'Choose an HTML report of 32 MiB or less.');
        const report = parse(await file.arrayBuffer());
        if (ticket !== revision) return;
        profit.value = report.profit.toFixed(2);
        trades.value = report.trades;
        cards.dispatchEvent(new Event('input'));
        clear('MT5 · USD');
        compare(card, report.facts);
        const list = node('dl');
        for (const [key, value] of Object.entries(report.facts)) list.append(node('dt', key), node('dd', value));
        info.append(list);
        if (report.facts['Relative equity drawdown']) {
          info.append(node('p', 'Largest percentage drop from an equity peak, including open positions. This is the original test figure, before the extra cost.'));
        }
      } catch (error) {
        if (ticket === revision) status.textContent =
          (error instanceof ReportError ? error.message : 'Could not read the file.') + ' Values unchanged.';
      }
    };
  }
  window.addEventListener('pagehide', () => reset.click());
})();
