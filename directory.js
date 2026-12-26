window.directoryProfiles=true;
;(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const size=24;
 let images=[];
 function portrait(box,i){
   box.replaceChildren();
   element(box,'span','gbPortrait art'+(i%16));
   if(images[i-1]){
     const image=element(box,'img','');
     image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';
     image.onerror=()=>image.remove();
     image.src=images[i-1];
   }
 }
 const num=n=>n.toLocaleString('en-US');
 const title=document.title;
 const hosts=new Set(('ea-bank.com eabuild.app fansdeltrading.com forexflexea.com forexstore.com gist.github.com github.com gitlab.com gogold.me goldcatalyst-ea.com goldscalpers.com goldtriengine.com hotmart.com jayucapitallabs.com trexa.id www.fxautomater.com www.gogojungle.co.jp www.happyforex.de www.metatraderkit.com www.mql5.com www.wallstreet-forex.com xaurfor.com').split(' '));
 function safe(raw){
  if(!/^https:\/\/[a-z0-9.-]+\/[^\s\\]*$/i.test(raw)||/[\u0000-\u001f\u007f]/.test(raw))return null;
  try{
   const url=new URL(raw);
   if(url.search&&raw!=='https://www.metatraderkit.com/product.php?id=63')return null;
   return url.protocol==='https:'&&hosts.has(url.hostname)&&!url.username&&!url.password&&!url.port?url:null;
  }catch{return null}
 }
 const kinds={Code:'Source code',CodeBase:'CodeBase',Free:'Free Market',Paid:'Paid Market',Publisher:'Publisher'};
 const info=new Map([
  ['Pinned source','The link points to a specific source file revision. It identifies the code version, but tells us nothing about its trading results or safety.'],
  ['Card only','A marketplace card identifies this expert advisor. Check the original product page for the current version and access terms.'],
  ['Demo listed','A demo was listed on the product page when indexed. Its current availability, limitations and compatibility still need checking.'],
  ['Attachment listed','The CodeBase entry listed an attachment. Check the filename, dependencies and version on the original page.'],
  ['Product page','The original product page describes this expert advisor. Performance figures and claims there come from the publisher.']
 ]);
 const element=(parent,tag,cls,text)=>{
  const el=document.createElement(tag);el.className=cls;
  if(text!==undefined)el.textContent=text;
  parent.append(el);return el;
 };
 const normalize=s=>s.toLowerCase().replace(/[\s._/-]+/g,' ').trim();
 let items=[],filtered=[],platform='',page=1,onlyFavorites=false;
 const path=()=>location.pathname+location.hash;
 const idLink=i=>'#id='+i;
 const favoriteKey='goldbots.directory.favorites.v1',viewKey='goldbots.directory.view.v1';
 let favorites=new Set();
 function read(key){
  try{return localStorage.getItem(key)}
  catch{$('localNotice').hidden=false;return null}
 }
 function write(key,value){
  try{localStorage.setItem(key,value)}
  catch{$('localNotice').hidden=false}
 }
 function readFavorites(){
  let ids;
  try{ids=JSON.parse(read(favoriteKey))}catch{ids=[]}
  favorites=new Set(Array.isArray(ids)?ids.filter(i=>Number.isInteger(i)&&i>0&&i<=items.length):[]);
 }
 function layout(value){
  const view=value==='list'?'list':'grid';
  $('listingBoard').dataset.layout=view;
  for(const button of document.querySelectorAll('.views button')){
   button.setAttribute('aria-pressed',String(button.dataset.view===view));
  }
 }
 function favoriteState(button,b){
  const saved=favorites.has(b.id);
  button.setAttribute('aria-pressed',String(saved));
  button.setAttribute('aria-label','Favorite '+b.name+' (#'+b.id+')');
  button.title=saved?'Remove from favorites':'Save to favorites in this browser';
  if(button.id==='detailFavorite')button.lastChild.textContent=saved?'Saved to favorites':'Add to favorites';
 }
 function favoriteButton(button,b){
  button.type='button';
  button.dataset.favorite=b.id;
  button.replaceChildren($('favoritesOnly').querySelector('svg').cloneNode(true));
  if(button.id==='detailFavorite')element(button,'span','');
  favoriteState(button,b);
  button.onclick=()=>{
   if(favorites.has(b.id))favorites.delete(b.id);
   else favorites.add(b.id);
   write(favoriteKey,JSON.stringify([...favorites]));
   $('favoriteCount').textContent=num(favorites.size);
   if(onlyFavorites&&button.id!=='detailFavorite'){
    const index=[...$('results').querySelectorAll('.favorite')].indexOf(button);
    browse();
    const left=$('results').querySelectorAll('.favorite');
    (left[Math.min(index,left.length-1)]||$('favoritesOnly')).focus();
   }else favoriteState(button,b);
  };
 }
 function monogram(name){
  const parts=name.replace(/([a-z])([A-Z])/g,'$1 $2').match(/[a-z]+/gi)||[];
  return parts.length?(parts[0][0]+(parts[1]?.[0]||parts[0][1]||'')).toUpperCase():'EA';
 }
 function profileHref(id,from){
  return (window.GoldEAPath?.(id)||'/experts/'+id+'/')+(from?'#from='+encodeURIComponent(from):'');
 }
 function listing(b){
  const item=element($('results'),'div','listing');
  const row=element(item,'a','row');
  const from=state().split('#')[1];
  row.href=window.directoryProfiles?profileHref(b.id,from):idLink(b.id);
  row.title=b.name;
  const name=element(row,'span','identity');
  element(name,'i','symbol tone'+(b.id%8),monogram(b.name)).setAttribute('aria-hidden','true');
  if(window.directoryProfiles){
    name.firstChild.dataset.profile=b.id;
    portrait(name.firstChild,b.id);
  }
  const block=element(name,'span','name');
  element(block,'b','',b.name);
  element(block,'small','','#'+b.id+' · '+b.domain);
  element(row,'span','platform '+b.platform,b.platform);
  element(row,'span','type '+b.kind, b.kind==='Free'||b.kind==='Paid'?b.kind:kinds[b.kind]);
  element(row,'span','level',b.ev);
  favoriteButton(element(item,'button','favorite'),b);
 }
 function state(){
  const q=new URLSearchParams();
  for(const [k,v] of [['q',$('search').value.trim()],['platform',platform],['kind',$('kind').value],['evidence',$('evidence').value],['favorites',onlyFavorites?'1':''],['page',page>1?page:'']])if(v)q.set(k,v);
  return location.pathname+(q.toString()?'#'+q:'');
 }
 function browse(){
  const term=normalize($('search').value),search=term.split(' ');
  const find=b=>/^#\d+$/.test(term)?b.id===Number(term.slice(1)):search.every(q=>b.search.includes(q));
  const kind=$('kind').value,ev=$('evidence').value;
  $('favoritesOnly').setAttribute('aria-pressed',String(onlyFavorites));
  $('favoriteCount').textContent=num(favorites.size);
  const matches=items.filter(b=>(!onlyFavorites||favorites.has(b.id))&&(!kind||kind===b.kind)&&(!ev||ev===b.ev)&&find(b));
  for(const button of document.querySelectorAll('[data-platform]')){
   const p=button.dataset.platform;
   button.setAttribute('aria-pressed',String(platform===p));
   if(p)$(p.toLowerCase()).textContent=num(matches.filter(b=>b.platform===p).length);
  }
  filtered=matches.filter(b=>!platform||b.platform===platform);
  const max=Math.max(1,Math.ceil(filtered.length/size));
  page=Math.max(1,Math.min(max,parseInt(page,10)||1));
  const start=(page-1)*size;
  $('results').replaceChildren();
  $('pager').hidden=max===1;
  $('prev').disabled=page===1;
  $('next').disabled=page===max;
  $('page').max=max;$('page').value=page;$('pages').textContent=max;
  $('empty').hidden=!!filtered.length;
  const noneSaved=onlyFavorites&&!favorites.size;
  $('empty').querySelector('h2').textContent=noneSaved?'No favorites yet':'No matches';
  $('empty').querySelector('p').textContent=noneSaved?'Use the heart on a listing to save it in this browser.':
   onlyFavorites?'No favorites match these filters. Try removing a filter.':'Try a shorter name or remove a filter.';
  $('count').textContent=filtered.length?num(start+1)+'–'+num(Math.min(start+size,filtered.length))+' of '+num(filtered.length):'0 listings';
  if(window.directoryProfiles){
   const from=state().split('#')[1];
   for(const a of document.querySelectorAll('.evidence-row a[id^="id="]')){
    const id=Number(a.id.slice(3));
    if(items[id-1])a.href=profileHref(id,from);
   }
  }
  filtered.slice(start,start+size).forEach(listing);
  history.replaceState(null,'',state());
 }
 function openItem(b){
  document.title=b.name+' · '+b.platform+' · GoldBots directory';
  $('back').href=history.state?.from||'/experts/';
  $('copy').textContent='Copy listing link ↗';
  $('identity').textContent='Listing #'+b.id+'  /  '+b.platform;
  $('name').textContent=b.name;
  $('domain').textContent=b.domain;
  $('platform').textContent=b.platform;
  $('source').textContent=kinds[b.kind];
  $('level').textContent=b.ev;
  favoriteButton($('detailFavorite'),b);
  const study=$('listing-extra');
  study.dataset.listingId=b.id;study.replaceChildren();
  if([905,2128].includes(b.id)){
    element(study,'p','',b.id===905?'The publisher describes trend filters and optional size escalation in version 2.8. No verified run.':'Comment #1 lists propfirm.set. Its drawdown figures are claims. Attachment contents remain unverified.');
    const a=element(study,'a','','Read the settings review →');
    a.href='/research/gold-ea-settings/';
  }
  $('proof').textContent=info.get(b.ev)||'This record identifies an external source. Its claims and availability require independent checks.';
  $('check').textContent=b.kind==='Code'||b.kind==='CodeBase'
   ?'Check the license, included files and dependencies. Review the source before compiling or running any code.'
   :'Check the publisher, exact build and tester permissions. A product name can cover several versions.';
  $('official').hidden=!b.url;
  $('blocked').hidden=!!b.url;
  $('official').removeAttribute('href');
  if(b.url)$('official').href=b.url.href;
  $('earlier').hidden=b.id===1;$('earlier').href=idLink(b.id-1);
  $('later').hidden=b.id===items.length;$('later').href=idLink(b.id+1);
  $('copy').onclick=async()=>{
   const link='https://goldbots.online/experts/'+idLink(b.id);
   try{await navigator.clipboard.writeText(link);$('copy').textContent='Link copied ✓'}
   catch{window.prompt('Copy listing link',link)}
  };
 }
 function route(){
  if(!items.length)return;
  const q=new URLSearchParams(location.hash.slice(1));
  const id=q.get('id');
  const chosen=q.getAll('id').length===1&&/^[1-9]\d{0,6}$/.test(id)?items[Number(id)-1]:null;
  document.title=title;
  $('directory').hidden=q.has('id');
  $('detail').hidden=!chosen;
  $('missing').hidden=!q.has('id')||!!chosen;
  if(chosen&&window.directoryProfiles){
    q.delete('id');
    const fragment = q.toString() ? '#from='+encodeURIComponent(q.toString()) : '';
    location.replace((window.GoldEAPath?.(chosen.id)||'/experts/'+chosen.id+'/')+location.search+fragment);return;
  }
  if(chosen){openItem(chosen);window.scrollTo(0,0)}
  if(q.has('id'))return;
  $('search').value=(q.get('q')||'').slice(0,120);
  onlyFavorites=q.get('favorites')==='1';
  platform=['MT4','MT5'].includes(q.get('platform'))?q.get('platform'):'';
  for(const field of ['kind','evidence']){
   $(field).value=q.get(field)||'';
   if(!$(field).value)$(field).selectedIndex=0;
  }
  page=q.get('page');browse();
 }
 function navigate(event){
  const a=event.target.closest('a[href^="#id="]');
  if(!a||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  history.pushState({from:$('directory').hidden?history.state?.from:path()},'',a.hash);
  route();
 }
 document.addEventListener('click',navigate);
 window.addEventListener('popstate',route);
 window.addEventListener('storage',event=>{
  if(!items.length)return;
  if(event.key===null||event.key===viewKey)layout(read(viewKey));
  if(event.key===null||event.key===favoriteKey){
   readFavorites();
   if(!$('directory').hidden)browse();
   else if(!$('detail').hidden)favoriteState($('detailFavorite'),items[Number($('detailFavorite').dataset.favorite)-1]);
  }
 });
 for(const button of document.querySelectorAll('.views button')){
  button.onclick=()=>{layout(button.dataset.view);write(viewKey,button.dataset.view)};
 }
 $('favoritesOnly').onclick=()=>{onlyFavorites=!onlyFavorites;page=1;browse()};
 $('search').oninput=$('kind').onchange=$('evidence').onchange=()=>{page=1;browse()};
 for(const b of document.querySelectorAll('[data-platform]'))b.onclick=()=>{platform=b.dataset.platform;page=1;browse()};
 $('clear').onclick=$('resetEmpty').onclick=()=>{history.replaceState(null,'',location.pathname);route();$('search').focus()};
 function go(n){
  page=n;browse();
  $('toolbar').focus({preventScroll:true});$('toolbar').scrollIntoView();
 }
 $('prev').onclick=()=>go(page-1);
 $('next').onclick=()=>go(page+1);
 $('page').onchange=()=>go($('page').value);
 $('page').onkeydown=e=>{if(e.key==='Enter')$('page').blur()};
 async function init(){
  $('retry').hidden=true;
  $('status').querySelector('p').textContent='Loading public listings…';
  try{
   const r=await fetch('/listings.json',{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!r.ok)throw Error();
   const data=await r.json();
   if(!Array.isArray(data)||!data.length)throw Error();
   items=data.map((row,i)=>{
    if(!Array.isArray(row)||row.length!==5||!row.every(value=>typeof value==='string'))throw Error();
    const [name,platform,kind,ev,raw]=row;
    if(!['MT4','MT5'].includes(platform)||!Object.hasOwn(kinds,kind))throw Error();
    const url=safe(raw),domain=url?url.hostname.replace(/^www\./,''):'Source unavailable';
    return {name,platform,kind,ev,url,domain,id:i+1,search:normalize([name,domain,platform,kind,kinds[kind],ev,'#'+(i+1)].join(' '))};
   });
   for(const [value,name] of Object.entries(kinds))$('kind').add(new Option(name,value));
   for(const v of [...new Set(items.map(b=>b.ev))].sort())$('evidence').add(new Option(v,v));
   $('total').textContent=num(items.length);
   layout(read(viewKey));
   readFavorites();
   $('status').hidden=true;route();
   if(window.directoryProfiles&&!location.hash.startsWith('#id=')){
     fetch('/profile-images.json',{credentials:'omit'}).then(r=>r.json()).then(data=>{
       if(data.length!==items.length||data.some(u=>u&&!/^https:\/\/c\.mql5\.com\/\d+\/\d+\/[a-z0-9-]+\.png$/.test(u)))return;
       images=data;
       for(const box of $('results').querySelectorAll('[data-profile]'))portrait(box,Number(box.dataset.profile));
     }).catch(()=>{});
   }
  }catch{
   $('status').hidden=false;
   $('status').querySelector('p').textContent='The directory could not load. Check your connection and try again.';
   $('retry').hidden=false;
  }
 }
 $('retry').onclick=init;init();
})();
