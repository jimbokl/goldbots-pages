(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 function group(id,action){
  const buttons=Array.from($(id).querySelectorAll('button'));
  for(const button of buttons)button.onclick=()=>{
   for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
   action(button.dataset);
  };
  $(id).hidden=false;
 }
 document.querySelectorAll('a[href="#methodology"]').forEach(a=>a.onclick=()=>{$('methodology').open=true});
 if($('results')){
  const entries=Array.from($('results').children);
  let tier='';
  function update(){
   const term=$('search').value.toLowerCase().trim().split(/\s+/);
   const order=$('order').value;
   entries.sort((a,b)=>(a.dataset[order]-b.dataset[order])*(order==='return'?-1:1)||a.dataset.rank-b.dataset.rank);
   let count=0;
   for(const item of entries){
    const text=item.querySelector('.identity').textContent.toLowerCase();
    item.hidden=(tier && tier!==item.dataset.tier)||!term.every(t=>text.includes(t));
    $('results').appendChild(item);
    if(!item.hidden)count++;
   }
   $('count').textContent=count+(count===1?' bot':' bots');
   $('empty').hidden=count>0;
  }
  $('search').oninput=$('order').onchange=update;
  $('clear').onclick=()=>{
   $('search').value='';
   $('order').value='rank';
   $('filters').querySelector('button').click();
   $('search').focus();
  };
  group('filters',d=>{tier=d.tier;update()});
  update();
  return;
 }
 const graph=$('graph'), select=$('compare'), cursor=$('cursor');
 const line=JSON.parse(graph.dataset.line), days=JSON.parse(graph.dataset.days);
 let mode='gain', measure, peer, x,y,right, pinned=22;
 const cash=c=> (c<0?'−':'')+'$'+(Math.abs(c)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const fmt=v=>mode==='balance'?cash(v):(v>0?'+':'')+v.toFixed(2).replace('-','−')+'%';
 function values(data){
  let peak=0;
  return data.map(t=>{
   peak=Math.max(peak,t);
   return mode==='balance'?1000000+t:mode==='dd'?100*(t-peak)/(1000000+peak):t/10000;
  });
 }
 function inspect(){
  const i=+cursor.value;
  $('copyProfile').textContent='Copy chart link ↗';
  $('date').textContent=i?'Mar '+days[i-1]:'Start';
  $('today').textContent=i?'Day '+cash(line[i]-line[i-1]):'Opening';
  $('mineValue').textContent=fmt(measure[i]);
  $('peerValue').textContent=peer.length?fmt(peer[i]):'';
  cursor.setAttribute('aria-valuetext',$('date').textContent+' · '+fmt(measure[i])+(peer.length?' vs '+fmt(peer[i]):''));
  const dot=(a,c)=>'<circle cx="'+x(i)+'" cy="'+y(a[i])+'" r="4" fill="'+c+'" stroke="#080b10"/>';
  $('pointer').innerHTML='<path d="M'+x(i)+' 6V201" stroke="#8995a8" stroke-dasharray="3 4"/>'+dot(measure,'#ffca53')+(peer.length?dot(peer,'#53e4fa'):'');
 }
 function draw(){
  measure=values(line);
  peer=select.value?values(JSON.parse(select.selectedOptions[0].dataset.line)):[];
  $('openPeer').hidden=!peer.length;
  if(peer.length)$('openPeer').href='/bots/'+select.value+'/';
  const w=Math.max(graph.clientWidth,195);
  right=w-(mode==='balance'?64:53);
  const all=measure.concat(peer);
  const unit=mode==='balance'?10000:1;
  const hi=Math.ceil(Math.max(...all)/unit)*unit, lo=Math.floor(Math.min(...all)/unit)*unit;
  x=i=>6+(right-6)*i/22;
  y=v=>14+180*(hi-v)/(hi-lo||1);
  const points=a=>a.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  let svg='<svg viewBox="0 0 '+w+' 228" role="img" aria-label="March '+mode+'"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffca53" stop-opacity=".21"/><stop offset="1" stop-color="#ffca53" stop-opacity="0"/></linearGradient></defs>';
  for(let n=0;n<=4;n++){
   const v=lo+(hi-lo)*n/4;
   const label=mode==='balance'?'$'+(v/100).toLocaleString('en-US'):v+'%';
   svg+='<path d="M6 '+y(v)+'H'+right+'" stroke="#303b4b"/><text x="'+(w-1)+'" y="'+(y(v)+4)+'" text-anchor="end">'+label+'</text>';
  }
  for(const i of (w<510?[1,8,14,22]:[1,5,10,14,18,22]))svg+='<text x="'+x(i)+'" y="221" text-anchor="'+(i===1?'start':'middle')+'">'+days[i-1]+' Mar</text>';
  svg+='<polygon points="6,198 '+points(measure)+' '+right+',198" fill="url(#wash)"/>';
  if(peer.length)svg+='<polyline class="peer" points="'+points(peer)+'"/>';
  graph.innerHTML=svg+'<polyline points="'+points(measure)+'"/><g id="pointer"></g></svg>';
  inspect();
 }
 $('scrub').hidden=$('compareBox').hidden=false;
 group('modes',d=>{mode=d.mode;draw()});
 select.onchange=draw;
 cursor.oninput=()=>{pinned=+cursor.value;inspect()};
 graph.onpointerdown=graph.onpointermove=e=>{
  cursor.value=Math.round((e.clientX-graph.getBoundingClientRect().left-6)*22/(right-6));
  if(e.type==='pointerdown'||e.buttons)pinned=+cursor.value;
  inspect();
 };
 graph.onpointerleave=()=>{cursor.value=pinned;inspect()};
 window.addEventListener('resize',draw);
 function restore(){
  const hash=new URLSearchParams(location.hash.slice(1));
  const get=k=>hash.getAll(k).length===1?hash.get(k):null;
  const candidate=get('vs'), metric=get('metric');
  const options=Array.from(select.options);
  select.value=options.some(o=>o.value===candidate)?candidate:options.find(o=>o.defaultSelected).value;
  pinned=/^(?:[0-9]|1[0-9]|2[0-2])$/.test(get('day'))?Number(get('day')):22;
  cursor.value=pinned;
  const safe=['balance','dd'].includes(metric)?metric:'gain';
  document.querySelector('[data-mode="'+safe+'"]').click();
 }
 window.addEventListener('hashchange',restore);
 restore();
 $('copyProfile').hidden=false;
 $('copyProfile').onclick=async()=>{
  const state=new URLSearchParams({vs:select.value,metric:mode,day:pinned});
  const url=document.querySelector('[rel=canonical]').href+'#'+state;
  try{await navigator.clipboard.writeText(url);$('copyProfile').textContent='Link copied ✓'}
  catch{window.prompt('Copy this chart link',url)}
 };
})();
