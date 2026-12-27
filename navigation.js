(() => {
  const small=matchMedia('(max-width: 1023px)');
  for (const header of document.querySelectorAll('.gbBar')) {
    const toggle=header.querySelector('.gbToggle');
    const expanded=()=>toggle.getAttribute('aria-expanded')==='true';
    function menu(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open?'Close menu':'Menu');
      toggle.textContent=open?'Close':'Menu';
    }
    function close(){
      if(expanded())menu(false);
    }
    if(location.pathname==='/experts/'){
      const mark=()=>{
        const saved=new URLSearchParams(location.hash.slice(1)).get('favorites')==='1';
        for(const link of header.querySelectorAll('.gbLinks a')){
          if(link.pathname==='/experts/'&&!!link.hash===saved)link.setAttribute('aria-current','page');
          else link.removeAttribute('aria-current');
        }
      };
      mark();window.addEventListener('hashchange',mark);
      window.addEventListener('pageshow',mark);
      document.addEventListener('click',()=>queueMicrotask(mark));
    }
    menu(false);
    toggle.hidden=false;
    toggle.onclick=()=>menu(!expanded());
    header.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.isComposing)return;
      if(expanded()){
        close();
        toggle.focus();
      }
    });
    document.addEventListener('click',e=>{
      if(!header.contains(e.target))close();
      else if(e.target.closest('a')) {
        const a=e.target.closest('a');
        // Keep any applied Lab state on repeated clicks. A different
        // dashboard book or a filtered ranking must still navigate.
        const currentTool=a.pathname===location.pathname && a.search===location.search &&
          a.pathname!=='/' && !a.hash && !['/compare/','/tier-list/','/experts/','/presets/','/seasons/'].includes(a.pathname);
        if(!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey &&
           (a.href===location.href || currentTool)){
          e.preventDefault();
          window.scrollTo(0,0);
          if(expanded())toggle.focus();
        }
        close();
      }
    });
    document.addEventListener('focusin',e=>{
      if(!header.contains(e.target))close();
    });
    small.addEventListener?.('change',close);
    // The first pageshow can arrive after Menu has opened on a slow connection.
    // Only a restored document should forget an existing selection.
    window.addEventListener('pageshow',e=>{if(e.persisted)close()});
    for(const event of ['pagehide','hashchange'])window.addEventListener(event,close);
  }
})();

// Loaded by the early menu script and the profile fallback. Install once.
;(() => {
  const page = document.querySelector('#profile .eaCrumbs');
  if (!page || page.hasAttribute('data-routed')) return;
  const byId = id => document.getElementById(id);
  const back = byId('back');
  // Carry only validated directory filters. Never treat a fragment as a destination.
  function restoreFilters() {
    back.hash = byId('earlier').hash = byId('later').hash = '';
    const from = new URLSearchParams(location.hash.slice(1)).get('from');
    if (!from || from.length > 2000) return;
    const accepted = {
      q: /^[^\u0000-\u001f\u007f]{1,120}$/,
      platform: /^MT[45]$/,
      kind: /^(Code|CodeBase|Free|Paid|Publisher)$/,
      evidence: /^(Pinned source|Card only|Demo listed|Attachment listed|Product page|rated|report|active|empty)$/,
      favorites: /^1$/,
      page: /^[1-9]\d{0,2}$/
    };
    const filters = new URLSearchParams();
    for (const [k, v] of new URLSearchParams(from)) {
      if (Object.hasOwn(accepted, k) && accepted[k].test(v)) filters.set(k, v);
    }
    const query = filters.toString();
    if (!query) return;
    back.hash = query;
    const fragment = 'from=' + encodeURIComponent(query);
    byId('earlier').hash = fragment;
    byId('later').hash = fragment;
  }
  restoreFilters();

  addEventListener('hashchange',restoreFilters);
  addEventListener('pageshow',restoreFilters);
  page.setAttribute('data-routed','');
})();
