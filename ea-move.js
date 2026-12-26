(() => {
  const link = document.getElementById('destination');
  if (!link || link.origin !== location.origin ||
      !/^\/experts\/mt[45]\/[a-z0-9-]+\/$/.test(link.pathname)) return;
  link.search = location.search;
  link.hash = location.hash;
  location.replace(link.href);
})();
