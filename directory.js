;(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const size=24;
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
 let items=[],filtered=[],platform='',page=1;
 const path=()=>location.pathname+location.hash;
 const idLink=i=>'#id='+i;
 function state(){
  const q=new URLSearchParams();
  for(const [k,v] of [['q',$('search').value.trim()],['platform',platform],['kind',$('kind').value],['evidence',$('evidence').value],['page',page>1?page:'']])if(v)q.set(k,v);
  return location.pathname+(q.toString()?'#'+q:'');
 }
 function browse(){
  const term=normalize($('search').value),search=term.split(' ');
  const find=b=>/^#\d+$/.test(term)?b.id===Number(term.slice(1)):search.every(q=>b.search.includes(q));
  const kind=$('kind').value,ev=$('evidence').value;
  const matches=items.filter(b=>(!kind||kind===b.kind)&&(!ev||ev===b.ev)&&find(b));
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
  $('count').textContent=filtered.length?num(start+1)+'–'+num(Math.min(start+size,filtered.length))+' of '+num(filtered.length):'0 listings';
  for(const b of filtered.slice(start,start+size)){
   const row=element($('results'),'a','row');
   row.href=idLink(b.id);
   const name=element(row,'span','identity');
   element(name,'i','symbol '+b.kind,({Code:'{ }',CodeBase:'< >',Publisher:'◆',Free:'◇',Paid:'◈'})[b.kind]).setAttribute('aria-hidden','true');
   const block=element(name,'span','name');
   element(block,'b','',b.name);
   element(block,'small','',b.domain+' · #'+b.id);
   element(row,'span','platform '+b.platform,b.platform);
   element(row,'span','type',kinds[b.kind]);
   element(row,'span','level',b.ev);
   element(row,'span','arrow','›').setAttribute('aria-hidden','true');
  }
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
  if(chosen){openItem(chosen);window.scrollTo(0,0)}
  if(q.has('id'))return;
  $('search').value=(q.get('q')||'').slice(0,120);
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
   $('status').hidden=true;route();
  }catch{
   $('status').hidden=false;
   $('status').querySelector('p').textContent='The directory could not load. Check your connection and try again.';
   $('retry').hidden=false;
  }
 }
 $('retry').onclick=init;init();
})();
