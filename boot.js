// Deliberately ES5 so a missing or incompatible game script still leaves an exit.
(function () {
  var desk = document.getElementById('floor');
  window.goldMarketHome = !!desk && !/[?&](?:b|c|r|daily|play)(?:=|&|$)/.test(location.search);
  if (desk) {
    desk.hidden = !window.goldMarketHome;
    document.getElementById('gameShell').hidden = window.goldMarketHome;
  }
  var recovery = document.getElementById('recovery');
  var reason = document.getElementById('waitReason');
  var retry = document.getElementById('retry');
  var web = document.getElementById('webFallback');
  if (window.goldMarketHome) {
    reason.textContent = 'Loading live tools…';
    desk.querySelector('main').prepend(recovery);
  }
  var waiting = setTimeout(function () { recovery.hidden = false; }, 3200);
  var stalled = setTimeout(function () {
    reason.textContent = window.goldMarketHome ? 'Live tools are taking longer than usual. Retry or use the links below.' : 'The duel hasn’t loaded. Retry here or open the web edition.';
    retry.hidden = false;
    web.hidden = window.goldMarketHome;
  }, 8000);
  window.goldReady = function () {
    clearTimeout(waiting);
    clearTimeout(stalled);
    recovery.hidden = true;
  };
  if (window.__goldbotsPainted) window.goldReady();
  retry.onclick = function () { location.reload(); };
  // Only game IDs leave the WebView, never a Telegram session or URL fragment.
  var query = location.search + '&' + location.hash;
  var code = /[?&#]tgWebAppStartParam=v1_([cr])_([0-9a-t]{2,64})(?:[&#]|$)/.exec(query) ||
    /[?&]([bcr])=([0-9a-t]{2,64})(?:[&#]|$)/.exec(location.search);
  if (code) web.href = '/?' + code[1] + '=' + code[2];
  else if (/[?&#](daily|tgWebAppStartParam=v1_daily)(?:[=&#]|$)/.test(query)) web.href = '/?daily';
})();
;
// Root only. Telegram still uses its own static module and nomodule entry points.
(function () {
  if (!document.getElementById('floor')) return;
  function script(src, module) {
    var s = document.createElement('script');
    s.async = false;
    if (module) s.type = 'module';
    s.src = src;
    document.head.appendChild(s);
  }
  function sheet(src) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = src;
    document.head.appendChild(link);
  }
  if (!window.goldMarketHome) {
    if ('noModule' in document.createElement('script')) script('/play.js',true);
    else script('/play-legacy.js');
    return;
  }
  function mode() {
    var hash=location.hash;
    if(hash==='#account-check')return 'account';
    return /(?:^#|&)(?:bot|book)(?:=|&|$)/.test(hash) ||
        /^#(?:rankings|marketTable|goldChart|deskHelp|focusBot)$/.test(hash) ? 'desk' : 'rank';
  }
  var initial=mode();
  // Same-document links must enter the right runtime, including on Back.
  function changed(){if (initial!==mode()) location.reload()}
  window.addEventListener('hashchange',changed);
  window.addEventListener('pageshow',function(event){if(event.persisted) changed()});
  if (initial !== 'rank') {
    sheet('/playback.css');
    sheet('/ea-study.css');
    sheet('/league.css');
    script('/calendar.js');
    script('/playback.js');
    script('/market.js');
    script('/ea-study.js');
    script('/league.js');
  } else {
    window.GoldSearch && window.GoldSearch.mount(document.getElementById('goldSearchBox'));
  }
  if (initial !== 'desk') script('/ranking.js');
})();
