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
