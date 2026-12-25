(() => {
  'use strict';
  // Static allowlist, compared against season.roster() in test.cjs.
  const paths = {
    "break:2:1": "/bots/breakout-2h-1r/",
    "break:2:1.5": "/bots/onyx/",
    "break:2:2": "/bots/breakout-2h-2r/",
    "break:2:2.5": "/bots/breakout-2h-2-5r/",
    "break:2:3": "/bots/breakout-2h-3r/",
    "break:3:1": "/bots/breakout-3h-1r/",
    "break:3:1.5": "/bots/breakout-3h-1-5r/",
    "break:3:2": "/bots/breakout-3h-2r/",
    "break:3:2.5": "/bots/breakout-3h-2-5r/",
    "break:3:3": "/bots/breakout-3h-3r/",
    "break:4:1": "/bots/breakout-4h-1r/",
    "break:4:1.5": "/bots/breakout-4h-1-5r/",
    "break:4:2": "/bots/helios/",
    "break:4:2.5": "/bots/breakout-4h-2-5r/",
    "break:4:3": "/bots/breakout-4h-3r/",
    "fade:2:1": "/bots/reversal-2h-1r/",
    "fade:2:1.5": "/bots/reversal-2h-1-5r/",
    "fade:2:2": "/bots/reversal-2h-2r/",
    "fade:2:2.5": "/bots/reversal-2h-2-5r/",
    "fade:2:3": "/bots/reversal-2h-3r/",
    "fade:3:1": "/bots/reversal-3h-1r/",
    "fade:3:1.5": "/bots/reversal-3h-1-5r/",
    "fade:3:2": "/bots/reversal-3h-2r/",
    "fade:3:2.5": "/bots/midas/",
    "fade:3:3": "/bots/reversal-3h-3r/",
    "fade:4:1": "/bots/reversal-4h-1r/",
    "fade:4:1.5": "/bots/aurum-ii/",
    "fade:4:2": "/bots/aurum/",
    "fade:4:2.5": "/bots/reversal-4h-2-5r/",
    "fade:4:3": "/bots/reversal-4h-3r/"
  };
  const sample = [
    '00:02 Mark the first 3 hours after midnight in New York.',
    '00:05 Use 30-minute opens.',
    '00:09 Fade the opening range.',
    '00:15 Stop at the excursion extreme.',
    '00:22 Target 2.5R.',
    '00:29 Exit at 15:30.',
    '00:34 Risk $5 per trade.'
  ].join('\n');
  const labels = {
    move:'Signal', hours:'Range', target:'Target', stop:'Stop', zone:'Time zone', exit:'Time exit',
    start:'Range start', market:'Market', interval:'Observations', risk:'Planned risk', entry:'Entry', limit:'Frequency',
    cost:'Round trip', size:'Sizing', capital:'Monthly start'
  };
  const choices = {
    move:{fade:'Reversal', break:'Breakout'},
    hours:{2:'2 hours', 3:'3 hours', 4:'4 hours'},
    target:Object.fromEntries([1,1.5,2,2.5,3].map(n => [n,n+'R'])),
    stop:{fade:'Excursion extreme', break:'Opposite edge'},
    zone:{ny:'New York'}, exit:{close:'15:30'}, start:{midnight:'Midnight'},
    market:{xau:'XAUUSD'}, risk:{risk5:'$5 per trade'}, entry:{next:'Next observation'}, limit:{once:'Once at most'},
    interval:{m30:'30-minute opens'}, cost:{flat:'$0.20'}, size:{fractional:'Fractional'}, capital:{monthly:'$1,000'}
  };
  const maximum = 64000;
  class InputError extends Error {}
  function check(condition, message) {
    if (!condition) throw new InputError(message);
  }
  function time(label) {
    const m = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?:[,.](\d{3}))?$/.exec(label);
    check(m && +m[2]<60, 'Check the cue times. Use MM:SS or HH:MM:SS with optional milliseconds.');
    return ((+(m[1]||0)*60 + +m[2])*60 + +m[3])*1000 + +(m[4]||0);
  }
  function cues(raw) {
    check(new TextEncoder().encode(raw).length <= maximum, 'Use an excerpt of 64 KB or less.');
    let text = raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    check(text, 'Add a timestamped excerpt first.');
    check(!/[<>]/.test(text.replaceAll('-->', '')) && !/(?:https?:\/\/|www\.)/i.test(text),
      'Use plain English captions. Links, videos and markup are unsupported.');
    const subtitles = text.includes('-->') || /^WEBVTT\b/.test(text);
    text = text.replace(/^WEBVTT[ \t]*\n+/, '');
    const blocks = subtitles ? text.split(/\n(?:[ \t]*\n)+/) : text.split(/\n+/);
    check(blocks.length<=160, 'Choose a shorter excerpt with at most 160 cues.');
    let previous = -1, until = -1;
    return blocks.map((block, index) => {
      const bad = 'Check cue ' + (index+1) + '. Each rule needs a timestamp and text.';
      let stamp, content, end;
      if (subtitles) {
        const lines = block.trim().split('\n');
        if (/^\d+$/.test(lines[0].trim())) lines.shift();
        const timing = /^(\S+)\s+-->\s+(\S+)$/.exec((lines.shift() || '').trim());
        check(timing, bad);
        stamp = timing[1];
        end = time(timing[2]);
        content = lines.join(' ').trim();
      } else {
        const line = /^(?:\[([\d:,.]+)\]|([\d:,.]+))\s+(.+)$/.exec(block.trim());
        check(line, bad);
        stamp = line[1] || line[2];
        content = line[3].trim();
      }
      const start = time(stamp);
      check(start>previous && start>=until && (end==null || end>start), stamp+' · Check for reversed, repeated or overlapping cue times.');
      check(content && content.length<=500, bad);
      previous = start;
      until = end ?? start;
      return {stamp, content, block:block.trim()};
    });
  }

  // Account for every clause. A partial keyword match cannot qualify a setup.
  function parse(raw) {
    const fields = {};
    let range = false;
    for (const {stamp,content,block} of cues(raw)) {
      const put = (key, value) => {
        const past = fields[key];
        check(!past || past.value===value, stamp+' · Conflicting '+labels[key].toLowerCase()+' rules. Choose one setup.');
        if (!past) fields[key] = {value, stamp, block};
      };
      const bad = stamp+' · Unsupported or ambiguous wording. Use one opening range setup and the phrases in “Which rules can I use?”';
      const text = content.toLowerCase().replace(/\s+/g,' ').replace(/[.]$/,'');
      check(!/\b(?:(?:5|five)[ -]?min(?:ute)?s?|5m|m5|16:00)\b/.test(text),
        stamp+' · Unsupported timing. Studio uses 30-minute opening prices and a 15:30 New York cutoff.');
      for (let clause of text.split(/(?:[.;,] | and )/)) {
        let m;
        const mode = word => put('move', word==='breakout' ? 'break' : 'fade');
        if (/^(?:trade |market[: ]+)?(?:xauusd|gold)$/.test(clause)) {
          put('market','xau'); continue;
        }
        if (/^(?:risk |risk: )\$5(?:\.00)?(?: per trade)?$/.test(clause)) {
          put('risk','risk5'); continue;
        }
        if (/^(?:use )?(?:30[ -]minute|30m|m30) (?:opens|opening prices|observations)$/.test(clause)) {
          put('interval','m30'); continue;
        }
        if (/^(?:use )?fractional sizing$/.test(clause)) {
          put('size','fractional'); continue;
        }
        if (/^(?:start each month with|monthly start:) \$1,?000$/.test(clause)) {
          put('capital','monthly'); continue;
        }
        if (/^(?:flat )?\$0\.20 (?:per round trip|round-trip cost)$/.test(clause)) {
          put('cost','flat'); continue;
        }
        if (/^(?:at most )?one (?:entry|trade) per (?:day|session)$/.test(clause)) {
          put('limit','once'); continue;
        }
        if (/^enter (?:at|on) the next (?:observed price|observation)(?: after the signal)?$/.test(clause)) {
          put('entry','next'); continue;
        }
        if (/^(?:time ?zone[: ]+)?(?:new york|ny)(?: time)?$/.test(clause)) {
          put('zone','ny'); continue;
        }
        if (/^(?:exit|close|time exit)(?: at|:)? 15:30(?: (?:new york|ny) time)?$/.test(clause)) {
          put('exit','close');
          if (clause.endsWith('time')) put('zone','ny');
          continue;
        }
        if (/^(?:set (?:the )?)?stop(?: loss)?(?: at|:)? (?:the )?(?:excursion extreme|opposite (?:range )?(?:boundary|edge))$/.test(clause)) {
          put('stop', clause.includes('excursion') ? 'fade' : 'break'); continue;
        }
        if (/^(?:wait for )?a return inside the range after (?:a|the) break$/.test(clause)) {
          put('move','fade'); range=true; continue;
        }
        const target = /(?:^| with (?:a )?)(?:(?:target|take profit)(?: at|:)? ([123](?:\.0)?|[12]\.5) ?r|([123](?:\.0)?|[12]\.5) ?r target)$/.exec(clause);
        if (target) {
          put('target', String(+(target[1] || target[2])));
          if (!target.index) continue;
          clause = clause.slice(0,target.index);
        }
        if (/^(?:trade (?:the )?)?(?:breakout|fade|reversal)$/.test(clause)) {
          mode(clause.split(' ').pop()); continue;
        }
        if (/(?:^| )(?:new york|ny)(?: time)?(?: |$)/.test(clause)) {
          put('zone','ny');
          clause = clause.replace(/(?:in )?(?:new york|ny)(?: time)?\b/, '').replace(/ +/g,' ').trim();
        }
        if (/(?:after|from) midnight$/.test(clause)) {
          put('start','midnight');
          clause = clause.replace(/ (?:after|from) midnight$/, '');
        }
        if ((m = /^(?:trade (?:the )?)?(breakout|fade|reversal) of (?:the )?(.+)$/.exec(clause))) {
          mode(m[1]); clause = m[2];
        } else if (clause.startsWith('fade the ')) {
          put('move','fade'); clause = clause.slice(9);
        } else if ((m = /^(?:trade (?:the )?)?(.+) (breakout|reversal|fade)$/.exec(clause))) {
          mode(m[2]); clause = m[1];
        }
        clause = clause.replace(/^(?:(?:mark|use|measure) )?(?:the )?/, '');
        if (clause==='opening range') {
          range=true; continue;
        }
        m = /^(?:(?:opening )?range(?: of|:)? )?(?:first )?(2|3|4|two|three|four)(?:[ -]hours?| ?h)(?: (?:opening )?range)?$/.exec(clause);
        check(m && /\b(?:range|first)\b/.test(clause), bad);
        range=true;
        put('hours', ({two:'2',three:'3',four:'4'})[m[1]] || m[1]);
      }
    }
    check(range && (fields.move || fields.hours), 'Include an opening range signal or mark the first 2, 3 or 4 hours. Other setups cannot be matched.');
    check(!fields.move || !fields.stop || fields.move.value===fields.stop.value,
      fields.stop?.stamp+' · The stop conflicts with the signal. Breakouts use the opposite edge. Reversals use the excursion extreme.');
    return fields;
  }
  function resolve(values) {
    if (values.zone!=='ny' || values.exit!=='close' || !values.move || values.stop!==values.move) return null;
    return paths[[values.move, values.hours, values.target].join(':')] || null;
  }
  if (typeof module!=='undefined') {
    module.exports = {paths, parse, resolve, sample, cues};
    return;
  }

  const $ = id => document.getElementById(id);
  const input = $('transcript'), rights = $('rights'), confirm = $('confirm'), match = $('match');
  let version = 0, draft = null;
  function reset() {
    version++;
    draft = null;
    $('rules').hidden = true;
    $('waiting').hidden = false;
    $('fields').replaceChildren();
    $('issue').textContent = '';
    $('review').disabled = !(rights.checked && input.value.trim());
    update();
  }
  function load(text) {
    input.value = text;
    rights.checked = false;
    reset();
  }
  function error(e) {
    $('issue').textContent = e instanceof InputError ? e.message : 'Use a readable UTF-8 text file.';
  }
  $('example').onclick = () => load(sample);
  $('clear').onclick = () => load('');
  window.addEventListener('pagehide', () => load(''));
  input.oninput = () => {rights.checked = false; reset();};
  rights.onchange = reset;
  $('choose').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    rights.checked = false;
    reset();
    const ticket = version;
    try {
      check(/\.(srt|vtt|txt)$/i.test(file.name) && file.size && file.size<=maximum,
        'Open a TXT, VTT or SRT file up to 64 KB.');
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if (ticket===version) load(text);
    } catch (e) {
      if (ticket===version) error(e);
    }
  };

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function row(key, fact) {
    const wrap = node('div','field');
    const label = node(fact ? 'strong' : 'label', '', labels[key]);
    const title = node('div');
    title.append(label);
    wrap.append(title);
    if (fact) {
      const evidence = node('div','evidence from');
      const cue = node('button','',fact.stamp);
      cue.type = 'button';
      cue.setAttribute('aria-label','Show '+labels[key]+' cue at '+fact.stamp);
      cue.onclick = () => {
        const pos = input.value.indexOf(fact.block);
        input.focus();
        input.setSelectionRange(pos, pos+fact.block.length);
      };
      evidence.append(cue);
      title.append(evidence);
      wrap.append(node('span','value',choices[key][fact.value]));
    } else {
      const select = node('select');
      select.id = label.htmlFor = 'rule-'+key;
      select.autocomplete = 'off';
      select.add(new Option('Choose…',''));
      const options = Object.entries(choices[key]);
      if (key==='target') options.sort(([a],[b]) => Number(a)-Number(b));
      for (const [value,name] of options) select.add(new Option(name,value));
      const note = node('div','evidence','Missing');
      select.onchange = () => {note.textContent = select.value ? 'Your choice' : 'Missing'; update();};
      title.append(note);
      wrap.append(select);
    }
    $('fields').append(wrap);
  }
  function update() {
    confirm.checked = false;
    confirm.disabled = true;
    match.removeAttribute('href');
    match.setAttribute('aria-disabled','true');
    if (!draft) return;
    const values = {};
    for (const key of Object.keys(labels)) {
      values[key] = draft[key]?.value || $('rule-'+key)?.value || '';
    }
    const missing = ['move','hours','target','stop','zone','exit'].filter(key=>!values[key]).length;
    const conflict = values.stop && values.move && values.stop!==values.move;
    $('count').textContent = conflict ? 'Incompatible stop. Check the signal description below.' :
      missing ? 'Choose '+missing+' missing '+(missing===1?'detail.':'details.') : 'All details filled. Confirm the assumptions below.';
    $('signal').textContent = values.move==='fade'
      ? 'Reversal waits for a sampled price outside the range followed by a return inside. The stop uses the most extreme observed price during the break.'
      : values.move==='break' ? 'Breakout follows the first observed price outside the range. The stop uses the opposite edge.'
      : 'Choose reversal for a return inside the range or breakout for a move beyond it.';
    const path = resolve(values);
    confirm.disabled = !path;
    confirm.onchange = () => {
      const ok = confirm.checked && rights.checked && path && draft;
      const period = $('period').value;
      if (ok) match.setAttribute('href', path+(period==='mtd'?'':'#period='+period));
      else match.removeAttribute('href');
      match.setAttribute('aria-disabled',String(!ok));
    };
  }
  $('period').onchange = update;
  $('review').onclick = () => {
    reset();
    if (!rights.checked) return;
    try {
      draft = parse(input.value);
      for (const key of Object.keys(labels)) {
        if (draft[key] || ['move','hours','target','stop','zone','exit'].includes(key)) row(key,draft[key]);
      }
      $('waiting').hidden = true;
      $('rules').hidden = false;
      update();
      $('reviewTitle').focus({preventScroll:true});
      if (matchMedia('(max-width:780px)').matches) $('reviewTitle').scrollIntoView();
    } catch (e) { error(e); }
  };
  load('');
})();
