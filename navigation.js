(() => {
  for (const header of document.querySelectorAll('.gbBar')) {
    const toggle=header.querySelector('.gbToggle');
    function menu(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open?'Close navigation':'Open navigation');
      toggle.textContent=open?'Close':'Menu';
    }
    const expanded=()=>toggle.getAttribute('aria-expanded')==='true';
    menu(false);
    toggle.hidden=false;
    toggle.onclick=()=>menu(!expanded());
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && expanded() && !e.isComposing) {
        menu(false);
        toggle.focus();
      }
    });
    document.addEventListener('click',e=>{
      if (expanded() && !toggle.contains(e.target)) menu(false);
    });
    document.addEventListener('focusin',e=>{
      if (expanded() && !header.contains(e.target)) menu(false);
    });
    matchMedia('(max-width: 930px)').addEventListener?.('change',()=>menu(false));
    window.addEventListener('pageshow',()=>menu(false));
    // Preserve the current account and selections on a second click.
    header.querySelector('a[aria-current]')?.addEventListener('click',e=>{
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        window.scrollTo(0,0);
        if(expanded()) toggle.focus();
      }
    });
  }
})();
