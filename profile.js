(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  // Carry only validated directory filters. Never treat a fragment as a destination.
  function restoreFilters() {
    const from = new URLSearchParams(location.hash.slice(1)).get('from');
    if (!from || from.length > 2000) return;
    const accepted = {
      q: /^[^\u0000-\u001f\u007f]{1,120}$/,
      platform: /^MT[45]$/,
      kind: /^(Code|CodeBase|Free|Paid|Publisher)$/,
      evidence: /^(Pinned source|Card only|Demo listed|Attachment listed|Product page)$/,
      favorites: /^1$/,
      page: /^[1-9]\d{0,2}$/
    };
    const filters = new URLSearchParams();
    for (const [k, v] of new URLSearchParams(from)) {
      if (Object.hasOwn(accepted, k) && accepted[k].test(v)) filters.set(k, v);
    }
    const query = filters.toString();
    if (!query) return;
    byId('back').hash = query;
    const fragment = 'from=' + encodeURIComponent(query);
    byId('earlier').hash = fragment;
    byId('later').hash = fragment;
  }
  restoreFilters();

  const image = document.querySelector('.profileArt img');
  if (image) {
    const showArt = () => {
      image.closest('figure').querySelector('figcaption').textContent = 'Store logo';
      image.classList.add('loaded');
    };
    image.addEventListener('load', showArt, {once: true});
    if (image.complete && image.naturalWidth) showArt();
  }

  const copy = byId('copy');
  const manual = byId('manualCopy');
  const link = manual.querySelector('input');
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    byId('copyStatus').textContent = '';
    try {
      await navigator.clipboard.writeText(link.value);
      manual.hidden = true;
      byId('copyStatus').textContent = 'Listing link copied.';
    } catch {
      manual.hidden = false;
      link.focus();
      link.select();
    }
  });

  // Keep the numeric IDs and storage key in sync with directory/directory.js.
  const key = 'goldbots.directory.favorites.v1';
  const favorite = byId('detailFavorite');
  const id = Number(favorite.dataset.favorite);
  const status = byId('favoriteStatus');
  function sync(toggle = false) {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(stored)) throw Error('Invalid favorites');
      const ids = new Set(stored.filter(n => Number.isInteger(n) && n > 0));
      if (toggle) {
        if (ids.has(id)) ids.delete(id);
        else ids.add(id);
        localStorage.setItem(key, JSON.stringify([...ids]));
      }
      const saved = ids.has(id);
      favorite.hidden = false;
      favorite.setAttribute('aria-pressed', String(saved));
      favorite.title = saved ? 'Remove from favorites' : 'Save to favorites in this browser';
      status.textContent = toggle ? (saved ? 'Saved in this browser.' : 'Removed from favorites.') : '';
    } catch {
      if (!toggle) favorite.hidden = true;
      status.textContent = 'Favorites are unavailable in this browser. Copy the link to keep this listing.';
    }
  }
  favorite.addEventListener('click', () => sync(true));
  window.addEventListener('pageshow', () => sync());
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  sync();
})();

(() => {
  const selector=document.getElementById('layer');
  if(!selector)return;
  selector.onchange=()=>{
    const multiplier=Number(selector.value)||100;
    let size=1, total=0;
    const steps=[];
    for(let i=0;i<5;i++){
      if(i)size=Math.min(10, Math.floor(size*multiplier/100));
      if(size+total>25){steps.push('Cap reached');break}
      total+=size;
      steps.push((size/100).toFixed(2));
    }
    document.getElementById('lots').textContent=steps.join(' → ')+' · '+(total/100).toFixed(2)+' lots in this basket';
  };
  selector.onchange();
})();
