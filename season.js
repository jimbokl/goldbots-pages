;(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const listing=$('results');
 const graph=$('graph'), select=$('compare'), cursor=$('cursor');
 const entries=listing?Array.from(listing.children):[];
 const formatDay=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
 const labelDay=iso=>formatDay.format(new Date(iso+'T00:00:00Z'));
 const cash=v=>(v<-.004?'−':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const pct=v=>(v>0?'+':'')+v.toFixed(2).replace('-','−')+'%';
 const tint=v=>v<0?'down':v>0?'up':'';
 const tier=b=>!b.trades?'U':b.gain>=1?'A':b.gain>0?'B':b.gain>-1?'C':'D';
 const order=(a,b)=>Number(!a.trades)-Number(!b.trades)||b.gain-a.gain||a.dd-b.dd||b.trades-a.trades||a.name.localeCompare(b.name,'en');
 const group=(selector,key,selected)=>{
  for(const button of document.querySelectorAll(selector))button.setAttribute('aria-pressed',String(button.dataset[key]===selected));
 };
 const labels={mtd:'Month to date',ytd:'Year to date',all:'All time'};
 const stamp=()=>period==='mtd'?'':'#period='+period;
 const methodology=$('methodology');
 const bySlug=new Map();
 let period='mtd',days=[],active,mode='gain',pinned=0,grade='',measure,peer,x,y,right;
 const setGrade=(element,value)=>{
  element.textContent=value;
  element.className='grade '+value;
  element.title=value==='U'?'Unranked':'Tier '+value;
 };
 function boards(){
  for(const entry of entries){
   const b=bySlug.get(entry.dataset.bot);
   const get=cls=>entry.querySelector('.'+cls);
   Object.assign(entry.dataset,{rank:b?b.rank:0,tier:b?b.tier:'U',trades:b?b.trades:0,dd:b?b.dd:0});
   get('rank').textContent=b&&b.trades?String(b.rank).padStart(2,'0'):'—';
   setGrade(get('grade'),entry.dataset.tier);
   get('net').className='net'+(b?' '+tint(b.gain):'');
   get('net').textContent=b?pct(b.gain):'—';
   get('dip').textContent=b?b.dd.toFixed(2)+'%':'—';
   get('trades').textContent=b?b.trades:'—';
   const svg=get('spark');
   svg.setAttribute('class','spark '+(b?tint(b.gain):''));
   svg.textContent='';
   if(!b)continue;
   const lo=Math.min(...b.line),hi=Math.max(...b.line);
   const path=document.createElementNS('http://www.w3.org/2000/svg','polyline');
   path.setAttribute('points',b.line.map((v,i)=>(110*i/days.length).toFixed(2)+','+(lo===hi?14:29*(hi-v)/(hi-lo)).toFixed(2)).join(' '));
   svg.appendChild(path);
  }
  filter();
  $('listing').hidden=false;
 }
 function filter(){
  const search=$('search').value.toLowerCase().trim().split(/\s+/);
  const sort=$('order').value;
  entries.sort((a,b)=>(a.dataset[sort]-b.dataset[sort])*(sort==='trades'?-1:1)||a.dataset.rank-b.dataset.rank);
  let count=0;
  for(const item of entries){
   const text=item.querySelector('.identity').textContent.toLowerCase();
   item.hidden=(grade && grade!==item.dataset.tier)||!search.every(t=>text.includes(t));
   listing.appendChild(item);
   if(!item.hidden)count++;
  }
  $('count').textContent=count+(count===1?' bot':' bots');
  $('empty').hidden=count>0;
  $('findEA').href='/experts/#q='+encodeURIComponent($('search').value.trim().slice(0,120));
 }
 function details(rows){
  const b=active;
  for(const id of ['copyProfile','performance','breakdown','history','position','next'])$(id).hidden=!b;
  if(!b)return;
  const multi=days[0].slice(0,4)!==days[days.length-1].slice(0,4);
  setGrade(document.querySelector('#position .grade'),b.tier);
  $('place').textContent=b.trades?'Rank '+b.rank+' of '+rows.length+' · '+labels[period]:'Unranked · Awaiting a closed trade';
  $('gain').textContent=pct(b.gain);
  $('gain').className=tint(b.gain);
  $('drawdown').textContent=b.dd.toFixed(2)+'%';
  $('trades').textContent=b.trades;
  $('wins').textContent=b.trades?(b.wins*100/b.trades).toFixed(1)+'%':'—';
  $('summary').textContent=b.wins+' wins across '+b.trades+' closed trades · '+b.skipped+' skipped sessions';
  $('balance').textContent=cash(b.balance);
  const end=b.line[b.line.length-1];
  $('equity').textContent=cash(end);
  $('net').textContent=cash(end-b.line[0]);
  $('net').className=tint(end-b.line[0]);
  $('historyTitle').textContent='Daily equity · '+days.length+(days.length===1?' session':' sessions');
  $('historyRows').innerHTML=days.map((iso,i)=>{
   const net=Math.round(b.line[i+1]*100)-Math.round(b.line[i]*100);
   return '<tr><td>'+(multi?iso:labelDay(iso))+'</td><td class="'+tint(net)+'">'+cash(net/100)+'</td><td>'+cash(b.line[i+1])+'</td></tr>';
  }).join('');
  const other=rows[b.rank%rows.length];
  $('next').href='/bots/'+other.slug+'/'+stamp();
  $('next').textContent='Next · '+other.name+' ›';
  for(const o of select.options)o.disabled=!!o.value&&!bySlug.has(o.value);
  if(!bySlug.has(select.value))select.value='';
  cursor.max=days.length;
  cursor.value=pinned;
  draw();
 }
 const fmt=v=>mode==='balance'?cash(v):pct(v);
 function values(line){
  let peak=line[0];
  return line.map(v=>{
   peak=Math.max(peak,v);
   return mode==='balance'?v:mode==='dd'?100*(v-peak)/peak:100*(v-line[0])/line[0];
  });
 }
 function inspect(){
  const i=+cursor.value;
  $('copyProfile').textContent='Copy chart link ↗';
  $('date').textContent=i?(days.length>250?days[i-1]:labelDay(days[i-1])):'Start';
  $('today').textContent=i?'Day '+cash(active.line[i]-active.line[i-1]):'Opening';
  $('mineValue').textContent=fmt(measure[i]);
  $('peerValue').textContent=peer.length?fmt(peer[i]):'';
  cursor.setAttribute('aria-valuetext',$('date').textContent+' · '+fmt(measure[i])+(peer.length?' vs '+fmt(peer[i]):''));
  const dot=(a,c)=>'<circle cx="'+x(i)+'" cy="'+y(a[i])+'" r="4" fill="'+c+'" stroke="#080b10"/>';
  $('pointer').innerHTML='<path d="M'+x(i)+' 6V201" stroke="#8995a8" stroke-dasharray="3 4"/>'+dot(measure,'#ffca53')+(peer.length?dot(peer,'#53e4fa'):'');
 }
 function draw(){
  if(!active)return;
  measure=values(active.line);
  const opponent=bySlug.get(select.value);
  peer=opponent?values(opponent.line):[];
  group('[data-mode]','mode',mode);
  $('openPeer').hidden=!peer.length;
  if(peer.length)$('openPeer').href='/bots/'+opponent.slug+'/'+stamp();
  const w=Math.max(graph.clientWidth,195);
  right=w-(mode==='balance'?68:55);
  const all=measure.concat(peer);
  const top=Math.max(...all),bottom=Math.min(...all);
  const step=Math.max((top-bottom)/4,.01);
  const base=10**Math.floor(Math.log10(step));
  const unit=Math.ceil(step/base)*base;
  const hi=top===bottom?top+2*unit:Math.ceil(top/unit)*unit;
  const lo=top===bottom?top-2*unit:Math.floor(bottom/unit)*unit;
  x=i=>6+(right-6)*i/days.length;
  y=v=>14+180*(hi-v)/(hi-lo);
  const points=a=>a.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  let svg='<svg viewBox="0 0 '+w+' 228" role="img" aria-label="Daily '+({balance:'equity',gain:'return',dd:'drawdown'})[mode]+'"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffca53" stop-opacity=".21"/><stop offset="1" stop-color="#ffca53" stop-opacity="0"/></linearGradient></defs>';
  for(let n=0;n<=4;n++){
   const v=lo+(hi-lo)*n/4;
   const label=mode==='balance'?'$'+Number(v.toFixed(2)).toLocaleString('en-US'):Number(v.toFixed(2))+'%';
   svg+='<path d="M6 '+y(v)+'H'+right+'" stroke="#303b4b"/><text x="'+(w-1)+'" y="'+(y(v)+4)+'" text-anchor="end">'+label+'</text>';
  }
  const slots=Math.min(days.length,Math.max(1,Math.min(6,Math.floor(right/58))));
  for(let n=0;n<=slots;n++){
   const i=Math.round(n*days.length/slots);
   const label=!i?'Start':days.length>250?days[i-1].slice(0,7):labelDay(days[i-1]);
   svg+='<text x="'+x(i)+'" y="221" text-anchor="'+(n===0?'start':'middle')+'">'+label+'</text>';
  }
  svg+='<polygon points="6,198 '+points(measure)+' '+right+',198" fill="url(#wash)"/>';
  if(peer.length)svg+='<polyline class="peer" points="'+points(peer)+'"/>';
  graph.innerHTML=svg+'<polyline points="'+points(measure)+'"/><g id="pointer"></g></svg>';
  inspect();
 }
 function hrefState(){
  const params=new URLSearchParams({period});
  if(active){
   params.set('vs',select.value);
   params.set('metric',mode);
   params.set('day',pinned);
   if(pinned)params.set('date',days[pinned-1]);
  }
  return '#'+params;
 }
 function restore(){
  const hash=new URLSearchParams(location.hash.slice(1));
  const get=k=>hash.getAll(k).length===1?hash.get(k):null;
  const requested=get('period')||new URLSearchParams(location.search).get('period');
  period=/^\d{4}(?:-(0[1-9]|1[0-2]))?$/.test(requested)||['ytd','all'].includes(requested)?requested:'mtd';
  if(!labels[period])labels[period]=(period.length===4?'Year ':'Season ')+period;
  group('[data-period]','period',period);
  for(const a of document.querySelectorAll('[data-keep]'))a.href=a.pathname+stamp();
  bySlug.clear();
  active=null;
  days=[];
  let rows=[];
  const data=window.GoldPeriods.get(period);
  if(data.days.length && data.rows.length){
   days=data.days;
   rows=data.rows.map(b=>{
    if(!/^[a-z0-9-]+$/.test(b.slug)||b.line.length!==days.length+1||!b.line.every(Number.isFinite))throw Error('Invalid period');
    return {...b,tier:tier(b)};
   }).sort(order);
   rows.forEach((b,index)=>{b.rank=index+1;bySlug.set(b.slug,b)});
  }
  const startYear=days.length&&days[0].slice(0,4), endYear=days.length&&data.through.slice(0,4);
  $('range').textContent=labels[period]+(days.length?' · '+labelDay(days[0])+(startYear===endYear?'':', '+startYear)+' – '+labelDay(data.through)+', '+endYear:' · No coverage yet');
  $('source').textContent=data.source||'';
  $('notes').textContent=data.coverage||'';
  if(listing){boards();return}
  active=bySlug.get(document.querySelector('[data-profile]').dataset.profile);
  const candidate=get('vs'),metric=get('metric');
  const options=Array.from(select.options);
  select.value=options.some(o=>o.value===candidate)?candidate:options.find(o=>o.defaultSelected).value;
  mode=['balance','dd'].includes(metric)?metric:'gain';
  pinned=/^\d{1,3}$/.test(get('day')) && +get('day')<=days.length?+get('day'):days.length;
  $('expired').hidden=true;
  if(get('date')!==null){
   const index=days.indexOf(get('date'));
   pinned=index<0?days.length:index+1;
   $('expired').hidden=index>=0;
  }
  details(rows);
 }
 function load(){
  try{restore()}
  catch{
   active=null;
   $('range').textContent='Current results unavailable';
   $('source').textContent='';
   $('notes').textContent='Refresh the page to try again.';
   if(listing){bySlug.clear();boards()}else details([]);
  }
 }
 for(const button of document.querySelectorAll('[data-period]'))button.onclick=()=>{
  period=button.dataset.period;
  pinned=0;
  const state=new URLSearchParams({period});
  if(graph){state.set('metric',mode);state.set('vs',select.value)}
  history.replaceState(null,'','#'+state);
  load();
 };
 $('periods').hidden=false;
 if(listing){
  $('search').oninput=$('order').onchange=filter;
  $('clear').onclick=()=>{
   $('search').value='';
   $('order').value='rank';
   $('filters').querySelector('button').click();
   $('search').focus();
  };
  for(const button of document.querySelectorAll('#filters button'))button.onclick=()=>{
   grade=button.dataset.tier;
   group('#filters button','tier',grade);
   filter();
  };
 }else{
  for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{mode=button.dataset.mode;draw()};
  select.onchange=draw;
  cursor.oninput=()=>{pinned=+cursor.value;inspect()};
  graph.onpointerdown=graph.onpointermove=e=>{
   cursor.value=Math.round((e.clientX-graph.getBoundingClientRect().left-6)*days.length/(right-6));
   if(e.type==='pointerdown'||e.buttons)pinned=+cursor.value;
   inspect();
  };
  graph.onpointerleave=()=>{cursor.value=pinned;inspect()};
  window.addEventListener('resize',draw);
  $('copyProfile').onclick=async()=>{
   const url=document.querySelector('[rel=canonical]').href+hrefState();
   try{await navigator.clipboard.writeText(url);$('copyProfile').textContent='Link copied ✓'}
   catch{window.prompt('Copy this chart link',url)}
  };
 }
 window.addEventListener('goldcalendar',load);
 window.addEventListener('hashchange',()=>{if(location.hash==='#methodology')methodology.open=true;else load()});
 if(location.hash==='#methodology')methodology.open=true;
 load();
})();
