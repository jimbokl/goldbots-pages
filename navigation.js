(() => {
  const small=matchMedia('(max-width: 1023px)');
  for (const header of document.querySelectorAll('.gbBar')) {
    const toggle=header.querySelector('.gbToggle');
    const tools=header.querySelector('.gbTools');
    const summary=tools.querySelector('summary');
    const expanded=()=>toggle.getAttribute('aria-expanded')==='true';
    function menu(open) {
      tools.open=false;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open?'Close menu':'Menu');
      toggle.textContent=open?'Close':'Menu';
    }
    function close(){
      if(expanded()||tools.open)menu(false);
    }
    menu(false);
    toggle.hidden=false;
    toggle.onclick=()=>menu(!expanded());
    header.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.isComposing)return;
      if(tools.open){
        tools.open=false;
        summary.focus();
      }else if(expanded()){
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
          else if(tools.contains(a))summary.focus();
        }
        close();
      }
    });
    document.addEventListener('focusin',e=>{
      if(!header.contains(e.target))close();
      else if(!tools.contains(e.target))tools.open=false;
    });
    small.addEventListener?.('change',close);
    // The first pageshow can arrive after Menu has opened on a slow connection.
    // Only a restored document should forget an existing selection.
    window.addEventListener('pageshow',e=>{if(e.persisted)close()});
    for(const event of ['pagehide','hashchange'])window.addEventListener(event,close);
  }
})();
