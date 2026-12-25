"use strict";
const $=id=>document.getElementById(id);
let state,round=14,speed=1,playing=false,timer,base=0,edit,lastToast;
let watched=false,fromStart=false;
const speeds=[1,5,20,100];
const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const score=(bot,n)=>bot.hits.slice(0,n).reduce((a,b)=>a+b,0);
const deck={"manifest":{"contract":"points-v1","deck_hash":"0097ede59ecdbd3af4967737038573b5888676a440fffad478c09982dd63f645","edition":"practice-deck-01","engine":"strike-1.0","execution":"direction + power threshold","fees":null,"id":"d5a7d7656043321f3941eed11e0b0f2fd407f0d0511fd93370dd3db9e76c390e","leverage":null,"market_data":false,"rounds":22,"scores_hash":"6a42742deb7c3758af5875e0ee78a3c1afff3f4f6d0ad6503d5bc2dde13cac23","seed":"authored","split":14,"starting_points":0,"timezone":"UTC","unit":"points","validation":"local practice only"},"names":["Midas","Onyx","Aurum","Vesper","Cinder","Frost"],"options":{"move":["Reversal","Breakout"],"power":[1,2,3,4,5],"window":[2,3,4]},"rules":[{"hits":[0,1,0,0,1,0,0,1,0,0,1,0,1,0,1,0,1,0,0,1,0,1],"rules":{"move":"Reversal","power":1,"window":2}},{"hits":[0,2,0,0,0,0,0,2,0,0,0,0,2,0,2,0,2,0,0,0,0,2],"rules":{"move":"Reversal","power":2,"window":2}},{"hits":[0,3,0,0,0,0,0,3,0,0,0,0,3,0,0,0,3,0,0,0,0,0],"rules":{"move":"Reversal","power":3,"window":2}},{"hits":[0,0,0,0,0,0,0,4,0,0,0,0,0,0,0,0,4,0,0,0,0,0],"rules":{"move":"Reversal","power":4,"window":2}},{"hits":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"rules":{"move":"Reversal","power":5,"window":2}},{"hits":[1,1,0,1,1,1,0,1,1,1,1,0,1,0,1,1,1,0,1,0,0,1],"rules":{"move":"Reversal","power":1,"window":3}},{"hits":[2,2,0,2,2,0,0,2,2,2,2,0,2,0,2,2,2,0,2,0,0,2],"rules":{"move":"Reversal","power":2,"window":3}},{"hits":[0,3,0,3,0,0,0,3,0,3,0,0,3,0,3,0,3,0,3,0,0,3],"rules":{"move":"Reversal","power":3,"window":3}},{"hits":[0,4,0,0,0,0,0,4,0,0,0,0,0,0,4,0,4,0,0,0,0,4],"rules":{"move":"Reversal","power":4,"window":3}},{"hits":[0,0,0,0,0,0,0,5,0,0,0,0,0,0,0,0,5,0,0,0,0,0],"rules":{"move":"Reversal","power":5,"window":3}},{"hits":[0,0,1,1,0,1,0,0,1,0,0,1,1,0,1,0,1,1,0,1,0,0],"rules":{"move":"Reversal","power":1,"window":4}},{"hits":[0,0,2,2,0,2,0,0,2,0,0,2,0,0,0,0,2,2,0,2,0,0],"rules":{"move":"Reversal","power":2,"window":4}},{"hits":[0,0,0,3,0,3,0,0,3,0,0,0,0,0,0,0,3,3,0,3,0,0],"rules":{"move":"Reversal","power":3,"window":4}},{"hits":[0,0,0,4,0,0,0,0,4,0,0,0,0,0,0,0,0,4,0,0,0,0],"rules":{"move":"Reversal","power":4,"window":4}},{"hits":[0,0,0,5,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"rules":{"move":"Reversal","power":5,"window":4}},{"hits":[1,0,1,1,0,1,1,0,1,1,0,1,0,1,0,1,0,1,1,0,1,0],"rules":{"move":"Breakout","power":1,"window":2}},{"hits":[2,0,2,2,0,2,2,0,2,2,0,2,0,2,0,2,0,2,2,0,2,0],"rules":{"move":"Breakout","power":2,"window":2}},{"hits":[3,0,0,3,0,0,3,0,3,0,0,3,0,0,0,0,0,0,3,0,3,0],"rules":{"move":"Breakout","power":3,"window":2}},{"hits":[0,0,0,4,0,0,4,0,0,0,0,4,0,0,0,0,0,0,4,0,0,0],"rules":{"move":"Breakout","power":4,"window":2}},{"hits":[0,0,0,0,0,0,5,0,0,0,0,0,0,0,0,0,0,0,5,0,0,0],"rules":{"move":"Breakout","power":5,"window":2}},{"hits":[0,0,1,0,0,0,1,0,0,0,0,1,0,1,0,0,0,1,0,1,1,0],"rules":{"move":"Breakout","power":1,"window":3}},{"hits":[0,0,0,0,0,0,2,0,0,0,0,2,0,2,0,0,0,2,0,2,0,0],"rules":{"move":"Breakout","power":2,"window":3}},{"hits":[0,0,0,0,0,0,3,0,0,0,0,3,0,0,0,0,0,3,0,3,0,0],"rules":{"move":"Breakout","power":3,"window":3}},{"hits":[0,0,0,0,0,0,4,0,0,0,0,0,0,0,0,0,0,0,0,4,0,0],"rules":{"move":"Breakout","power":4,"window":3}},{"hits":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"rules":{"move":"Breakout","power":5,"window":3}},{"hits":[1,1,0,0,1,0,1,1,0,1,1,0,0,1,0,1,0,0,1,0,1,1],"rules":{"move":"Breakout","power":1,"window":4}},{"hits":[2,0,0,0,2,0,2,0,0,2,2,0,0,2,0,2,0,0,0,0,2,2],"rules":{"move":"Breakout","power":2,"window":4}},{"hits":[3,0,0,0,3,0,0,0,0,0,3,0,0,3,0,0,0,0,0,0,0,3],"rules":{"move":"Breakout","power":3,"window":4}},{"hits":[4,0,0,0,0,0,0,0,0,0,4,0,0,4,0,0,0,0,0,0,0,4],"rules":{"move":"Breakout","power":4,"window":4}},{"hits":[0,0,0,0,0,0,0,0,0,0,0,0,0,5,0,0,0,0,0,0,0,0],"rules":{"move":"Breakout","power":5,"window":4}}],"seeds":[7,16,11,23,27,1],"signals":[[3,-2,4],[-3,-4,1],[2,1,-2],[4,-3,-5],[-1,-2,3],[2,-1,-3],[5,4,2],[-4,-5,1],[3,-2,-4],[2,-3,2],[-1,-2,4],[4,3,-2],[-3,-3,-1],[2,2,5],[-2,-4,-1],[2,-2,2],[-4,-5,-3],[2,3,-4],[5,-3,1],[-1,4,-3],[3,1,2],[-2,-4,4]]};
// Public, unranked practice. Links encode a pair of finite rule IDs and ancestry.
// No account ID, private API, names, prices, user code or externally supplied scores.
const params=new URLSearchParams(location.search);
const mini=location.pathname==='/telegram/';
const home=mini?'/telegram/':'/';
const tg=mini?window.Telegram?.WebApp:null;
const telegramBase='https://t.me/GoldBotsOnlineBot?startapp=';
const launch=mini?(params.get('tgWebAppStartParam')||new URLSearchParams(location.hash.slice(1)).get('tgWebAppStartParam')):null;
let badLink=false;
if(launch){
 const parsed=/^v1_([cr])_([0-9a-t]{2,64})$/.exec(launch);
 if(launch==='v1_daily')params.set('daily','');
 else if(parsed&&valid(parsed[2]))params.set(parsed[1],parsed[2]);
 else badLink=true;
}
const route=params.has('daily')?'/daily':params.has('r')?'/r/':'/';
const book=(()=>{try{return JSON.parse(localStorage.getItem('goldbots.v1'))||{}}catch{return {}}})();
book.battles=Array.isArray(book.battles)?book.battles.filter(valid):[];
book.picks=book.picks||{};
function remember(){
 try{localStorage.setItem('goldbots.v1',JSON.stringify(book))}
 catch{toast('Storage unavailable. Copy a result link to keep it.')}
}
function valid(key){
 if(typeof key!=='string'||!/^[0-9a-t]{2}(?:[0-9a-t]{2}){0,31}$/.test(key)||key[0]===key[1])return false;
 for(let i=2;i<key.length;i+=2){
  if(!key.slice(i-2,i).includes(key[i]))return false;
  const [a,b]=[key[i],key[i+1]].map(v=>deck.rules[parseInt(v,30)].rules);
  if(Object.keys(a).filter(field=>a[field]!==b[field]).length!==1)return false;
 }
 return true;
}
function code(n){return n.toString(30)}
function seed(n){return code(deck.seeds[n])}
function schedule(){
 const pairs=deck.seeds.flatMap((_,i)=>deck.seeds.slice(i+1).map((_,j)=>seed(i)+seed(j+i+1)));
 return pairs[(Math.floor(Date.now()/86400000)+719163)%pairs.length];
}
const requested=params.get('r')||params.get('c')||params.get('b');
const key=valid(requested)?requested:route==='/daily'?schedule():seed(0)+seed(1);
const urlFor=(kind,k)=>home+'?'+kind+'='+k;
const config=(idx)=>deck.rules[parseInt(idx,30)];
function player(idx,limit=22){
 const n=parseInt(idx,30),r=config(idx),face=deck.seeds.indexOf(n);
 const hits=r.hits.slice(0,limit);
 return {id:idx,name:face<0?'Alloy '+String(n+1).padStart(2,'0'):deck.names[face],
   face:face<0?n%6:face,rules:r.rules,hits,score:hits.reduce((x,v)=>x+v,0)};
}
function match(k,limit){
 const [a,b]=k.slice(-2).split('').map(v=>player(v,limit));
 if(a.face===b.face)b.face=(b.face+2)%6;
 return [a,b];
}
function view(force=false){
 const choice=book.picks[key]??null;
 const own=book.battles.includes(key);
 const revealed=force||choice!==null||route==='/r/'||(params.has('b')&&own);
 const bots=match(key,revealed?22:14);
 return {bots,battle:key,parent:key.length>2?key.slice(0,-2):null,share:params.has('c')||params.has('r'),own,
  revealed,pick:choice,signals:revealed?deck.signals:[],options:deck.options,manifest:deck.manifest};
}
function node(k){
 const [a,b]=match(k), changes={};
 if(k.length>2)for(const prop in a.rules)if(a.rules[prop]!==b.rules[prop])changes[prop]=[a.rules[prop],b.rules[prop]];
 return {base:a.name,name:b.name,changes,path:urlFor('b',k)};
}
const track=async()=>{};
async function api(action,data={}){
 if(action==='pick'){
  if(![0,1].includes(data.choice))throw Error('Pick a bot.');
  book.picks[key]??=data.choice;remember();return view(true);
 }
 if(action==='share')return {path:'/?'+data.kind+'='+key};
 if(action==='entry'){
  const {base,field,value}=data;
  if(!key.slice(-2).includes(base)||!Object.hasOwn(deck.options,field)||
     !deck.options[field].includes(value)||config(base).rules[field]===value)throw Error('Choose a different rule.');
  const next={...config(base).rules,[field]:value};
  const id=deck.rules.findIndex(p=>Object.keys(p.rules).every(k=>p.rules[k]===next[k]));
  if(id<0)throw Error('Rule outside the practice set.');
  const child=key.slice(-62)+base+code(id);
  book.battles=[child,...book.battles.filter(k=>k!==child)].slice(0,100);
  remember();return {path:urlFor('r',child)};
 }
 if(action==='family'){
  const ancestors=[];
  for(let n=2;n<key.length;n+=2)ancestors.push(node(key.slice(0,n)));
  return {here:node(key),ancestors,children:book.battles.filter(k=>k.slice(0,-2)===key).map(node)};
 }
 if(action==='mine'){
  const record={correct:0,missed:0,draws:0};
  for(const [k,v] of Object.entries(book.picks)){
   if(!valid(k))continue;
   const [a,b]=match(k);
   record[a.score===b.score?'draws':Number(b.score>a.score)===v?'correct':'missed']++;
  }
  return {record,list:book.battles.map(k=>({path:urlFor('r',k),own:true,bots:match(k),totals:match(k).map(p=>p.score)}))};
 }
 throw Error('Unknown action');
}
function describeEdition(){
 $('format').textContent='Fictional practice game · Points only · No prices or live trading';
}
function privacy(){
 present('<h2>Your <em>privacy</em></h2><p>Your predictions and last 100 entries stay in this browser. Challenge links contain the rules and recent ancestry. Send a result link back to show a friend your reply.</p><p>No sign-in or analytics scripts. GitHub Pages hosts this site and may log requests. Clearing site storage removes local history.</p><button id="forget" class="outline">Clear local game history</button>');
 $('forget').onclick=()=>{
  try{
   localStorage.removeItem('goldbots.v1');
   for(const name of Object.keys(sessionStorage))if(/^[0-9a-t]{2,64}:(round|edit)$/.test(name))sessionStorage.removeItem(name);
  }catch{}
  location.assign(home)
 };
}
$('privacy').onclick=privacy;
function telegramShare(kind){
 const appLink=telegramBase+'v1_'+kind+'_'+key;
 const caption=kind==='c'?'Eight rounds left. Pick the winner and challenge my bot.':'See the finish. Change one rule and send a rematch.';
 const dest='https://t.me/share/url?'+new URLSearchParams({url:appLink,text:caption});
 const send=document.createElement('a');
 send.id='sendTelegram';send.className='sendTelegram';send.textContent='Send in Telegram ↗';
 send.href=dest;send.target='_blank';send.rel='noopener noreferrer';
 send.onclick=e=>{
  if(tg?.openTelegramLink&&tg.isVersionAtLeast('6.1')){
   try{tg.openTelegramLink(dest);e.preventDefault()}catch{}
  }
 };
 $('link').before(send);
}
function startTelegram(){
 if(!mini)return;
 if(badLink){
  document.querySelector('main').innerHTML='<h1>Match <em>unavailable</em></h1><p>This link could not be read.</p><a class="sendTelegram" href="/telegram/">Start a new duel →</a>';
 }
 if(!tg)return;
 const back=tg.isVersionAtLeast('6.1')?tg.BackButton:null;
 const sync=()=>{
  if(!back)return;
  if($('dialog')?.open||location.search)back.show();else back.hide();
 };
 if(back){
  back.onClick(()=>{if($('dialog')?.open)$('dialog').close();else location.assign(home)});
  if($('dialog'))new MutationObserver(sync).observe($('dialog'),{attributes:true,attributeFilter:['open']});
  sync();
 }
 if(tg.isVersionAtLeast('6.9'))tg.setHeaderColor('#0b0e13');
 tg.ready();tg.expand();
}

const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const labels={move:'Move',window:'Window',power:'Power'};
const historical=()=>false;
const display=String;
const amount=v=>v+' points';
const explain={
 move:'Breakout scores on a positive signal. Reversal scores on a negative signal.',
 window:'Choose one of three signal columns. Switching windows changes which signals your bot sees.',
 power:'Higher power gives more points per hit. A signal weaker than your power scores zero.'
};
function showError(message){$('error').hidden=false;$('error').textContent=message;}
function toast(msg){$('toast').hidden=false;$('toast').textContent=msg;clearTimeout(lastToast);lastToast=setTimeout(()=>$('toast').hidden=true,2400);}
function present(text){$('contents').innerHTML=text;if(!$('dialog').open)$('dialog').showModal();}
function flash(msg){$('error').hidden=false;$('error').textContent=msg;$('error').scrollIntoView({block:'center'});}
window.addEventListener('error',()=>{if(state)track('client_error')});
window.addEventListener('unhandledrejection',()=>{if(state)track('client_error');flash('The arena could not save this step. Please reload and try again.')});
function save(k,v){try{sessionStorage.setItem(state.battle+':'+k,JSON.stringify(v))}catch{}}
function read(k){try{return JSON.parse(sessionStorage.getItem(state.battle+':'+k))}catch{return null}}
function leader(n){const [a,b]=state.bots;return Math.sign(score(a,n)-score(b,n))}
function moment(){
 let lead=0,hit=1;
 for(let n=1;n<=22;n++){const who=leader(n);if(who&&who!==lead){lead=who;hit=n}}
 return hit;
}
function plot(){
 if(!state)return;
 const W=Math.max(220,$('plot').clientWidth),H=$('plot').clientHeight,l=6,r=W-(historical()?49:27),top=11,low=H-24;
 const vals=state.bots.flatMap(b=>b.hits.map((_,n)=>score(b,n+1)));
 const span=Math.max(...vals,0)-Math.min(...vals,0);
 const step=historical()?Math.max(5000,Math.ceil(span/25000)*5000):Math.max(5,Math.ceil(span/25)*5);
 const max=Math.max(step,Math.ceil(Math.max(...vals)/step)*step),min=Math.min(0,Math.floor(Math.min(...vals)/step)*step);
 const x=i=>l+(r-l)*i/22,y=v=>top+(low-top)*(max-v)/(max-min);
 const line=(a,b,c,d,ink,dash='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+ink+'" stroke-dasharray="'+dash+'"/>';
 const text=(a,b,v,anchor='middle',ink='#92a0b4')=>'<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'" fill="'+ink+'" font-size="11">'+v+'</text>';
 let svg='<svg aria-hidden="true" viewBox="0 0 '+W+' '+H+'">';
 for(let p=min;p<=max;p+=step)svg+=line(l,y(p),r,y(p),p?'#303846':'#68778a',p?'3 4':'')+text(r+7,y(p)+4,historical()?'$'+p/100:p,'start');
 for(let i of [1,5,10,14,18,22])svg+=text(x(i),H-4,i);
 if(!state.revealed)svg+='<rect x="'+x(14)+'" y="0" width="'+(r-x(14))+'" height="'+low+'" fill="#0b1019" opacity=".66"/>'+text(x(18),low/2,'LOCKED')+line(x(14),0,x(14),low,'#8894a8','4 4');
 else svg+=line(x(round),0,x(round),low,'#8491a8','3 3');
 let lead=0;
 for(let n=1;n<=round;n++){
  let who=leader(n);
  if(who&&lead&&who!==lead)svg+='<path d="M'+x(n)+' 0l4 4-4 4-4-4Z" fill="#dbe4f3"/>';
  if(who)lead=who;
 }
 state.bots.forEach((bot,i)=>{
  const ink=['#ffcb55','#4ee3ff'][i];
  const points=Array.from({length:round+1},(_,n)=>x(n)+','+y(score(bot,n))).join(' ');
  svg+='<polyline stroke="'+ink+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none" points="'+points+'"/><circle cx="'+x(round)+'" cy="'+y(score(bot,round))+'" r="4.3" fill="'+ink+'" stroke="#10151d" stroke-width="1.5"/>';
 });
 $('plot').innerHTML=svg+'</svg>';
}
function paint(){
 const [a,b]=state.bots,delta=score(a,round)-score(b,round),winner=delta>0?a:b;
 $('score0').textContent=display(score(a,round));$('score1').textContent=display(score(b,round));$('round').textContent=round;
 $('summary').textContent=delta?winner.name+(round===22?' wins':' leads')+' by '+display(Math.abs(delta)):round?'Level':'The match begins';
 $('delta').textContent=round===22?'Final score':(22-round)+' rounds left';
 $('seek').value=round;$('play').textContent=playing?'Pause':round===22?'Replay':'Play';
 $('phase').textContent=round===22?'FINAL':historical()?'DAY':'ROUND';
 $('picks').hidden=state.revealed;$('controls').hidden=!state.revealed;
 const end=round===22&&state.revealed;
 $('after').hidden=$('extra').hidden=$('workshop').hidden=!end;
 if(end){
  let good=state.pick===null?'':delta?(state.bots[state.pick]===winner?'You called it. ':'Your pick fell short. '):'';
  $('headline').innerHTML=delta?html(winner.name)+' <em>wins</em>':'It’s a <em>draw</em>';
  $('dek').textContent=good+(state.own?'Your change was worth '+(delta<0?'+':'')+amount(-delta)+' versus its parent.':'Change a rule and race your version against the original.');
  if(watched){
   track('battle_completed');
   if(fromStart)track('full_replay_completed');
   watched=false;fromStart=false;
  }
 }else{
  $('headline').innerHTML=state.revealed?'Watch the <em>battle</em>':'Pick your <em>champion</em>';
  $('dek').textContent=state.revealed?'Diamonds mark a new leader.':historical()?'Fourteen sessions down. Eight to go. Who finishes ahead?':'Fourteen rounds down. Eight to go. Who will win?';
 }
 save('round',round);plot();
}
function pause(){clearInterval(timer);playing=false;}
function play(){
 if(playing){pause();paint();return}
 if(round===22)round=0;
 if(round===0)fromStart=true;
 watched=true;track('battle_started');playing=true;paint();
 timer=setInterval(()=>{round=Math.min(22,round+1);if(round===22)pause();paint()},Math.max(36,530/speed));
}
async function pick(i){
 $('pick0').disabled=$('pick1').disabled=true;
 try{
  state={preview:state.preview,measured:state.measured,...await api('pick',{choice:i})};round=14;prepareResult();watched=true;if(reduced){round=22;paint()}else play();
 }catch(e){$('pick0').disabled=$('pick1').disabled=false;flash(e.message)}
}
function ruleText({rules:r}){return r.move+' · Window '+r.window+' · Power '+r.power}
function details(bot){return bot.hits.filter(Boolean).length+' hits · '+amount(bot.score)}
function prepareResult(){
 const [a,b]=state.bots;
 const saved=read('edit');
 base=state.share||state.own?1:(a.score>=b.score?0:1);
 chooseBase(saved?.base??base,saved?.edit);
 $('dna').innerHTML=state.bots.map(bot=>'<article><b>'+html(bot.name)+'</b><p>'+html(ruleText(bot))+'</p><p class="minor">'+details(bot)+'</p></article>').join('');
 $('rounds').innerHTML=state.signals.map((s,i)=>'<div class="log"><b>'+(historical()?s:i+1)+'</b>'+state.bots.map(bot=>{

  const val=s[bot.rules.window-2], direction=val>0?'Breakout':'Reversal';
  return '<span>'+direction+' '+Math.abs(val)+' · '+(bot.hits[i]?'+'+bot.hits[i]:bot.rules.move!==direction?'wrong move':'too weak')+'</span>';
 }).join('')+'</div>').join('');
 $('manifest').textContent=JSON.stringify({...state.manifest,battle:state.battle,versions:state.bots.map(({hits,score,...v})=>v)},null,2);
 $('ancestry').innerHTML=state.parent?'<a href="'+html(urlFor('b',state.parent))+'">← Open parent battle</a>':'';
}
function chooseBase(i,stored){
 base=i;const r=state.bots[i].rules;
 edit=stored||{field:'power',value:r.power>1?r.power-1:2};
 $('bases').innerHTML=state.bots.map((bot,n)=>'<button data-base="'+n+'" aria-pressed="'+(i===n)+'">'+html(bot.name)+'</button>').join('');
 $('options').innerHTML=Object.entries(state.options).map(([field,values])=>'<div><b>'+labels[field]+'</b>'+values.map((v,n)=>'<button class="chip '+(v===r[field]?'was':'')+'" data-field="'+field+'" data-index="'+n+'" '+(v===r[field]?'disabled':'')+' aria-pressed="'+(edit.field===field&&edit.value===v)+'">'+v+'</button>').join('')+'</div>').join('');
 $('change').textContent=labels[edit.field]+' '+r[edit.field]+' → '+edit.value;
 $('explain').textContent=explain[edit.field];save('edit',{base,edit});
}
$('bases').onclick=e=>{if(e.target.dataset.base!==undefined)chooseBase(+e.target.dataset.base)};
$('options').onclick=e=>{
 const {field,index}=e.target.dataset;if(!field)return;
 chooseBase(base,{field,value:state.options[field][index]});track('rule_changed');
};
function editBot(){
 track('remix_started');$('workshop').scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
}
$('remix').onclick=editBot;
$('again').onclick=()=>{track('rematch_started');chooseBase(1);editBot()};
$('submit').onclick=async()=>{
 $('submit').disabled=true;
 try{
  await track('remix_started');
  const answer=await api('entry',{base:state.bots[base].id,...edit});
  location.assign(answer.path);
 }catch(e){flash(e.message);$('submit').disabled=false}
};
$('pick0').onclick=()=>pick(0);$('pick1').onclick=()=>pick(1);
$('play').onclick=play;
$('seek').oninput=e=>{pause();fromStart=false;watched=false;round=+e.target.value;paint()};
$('speed').onclick=()=>{speed=speeds[(speeds.indexOf(speed)+1)%speeds.length];$('speed').textContent=speed+'×';if(playing){pause();play()}};
$('moment').onclick=()=>{pause();fromStart=false;round=Math.max(0,moment()-1);speed=1;$('speed').textContent='1×';play()};
window.addEventListener('resize',plot);

async function share(kind){
 const link=location.origin+(await api('share',{kind})).path;
 present('<h2>'+(kind==='c'?'Challenge a <em>friend</em>':'Share the <em>result</em>')+'</h2><p>'+(kind==='c'?'Your friend picks after round 14. The link preview hides the winner.':'This link opens the finished match.')+'</p><input readonly aria-label="Share URL" id="link" value="'+html(link)+'"><div><button class="outline" id="copy">Copy link</button>'+(navigator.share?'<button class="outline" id="native">Share…</button>':'')+'<button class="outline" id="download">Save card</button></div><p class="minor">Send this link to a friend. Ask them to share their result with you.</p>');
 telegramShare(kind);
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(link);$('copy').textContent='Copied'}catch{$('link').select();$('copy').textContent='Selected'}};
 if($('native'))$('native').onclick=()=>navigator.share({title:'GoldBots',text:kind==='c'?'Think you can beat my bot?':'Replay my battle',url:link}).catch(()=>{});
 $('download').onclick=()=>saveCard(kind);
}
async function saveCard(kind){
 const c=document.createElement('canvas'),ctx=c.getContext('2d');c.width=1200;c.height=630;
 const bg=new Image();bg.src='/art/clash.jpg';await Promise.all([bg.decode(),document.fonts.ready]);
 ctx.fillStyle='#0a0c12';ctx.fillRect(0,0,1200,630);ctx.drawImage(bg,0,0,1200,490);
 const shade=ctx.createLinearGradient(0,80,0,485);shade.addColorStop(0,'#0000');shade.addColorStop(1,'#0a0c12');
 ctx.fillStyle=shade;ctx.fillRect(0,80,1200,410);ctx.textAlign='center';ctx.fillStyle='#ffd064';ctx.font='45px Race';
 ctx.fillText('GOLDBOTS  /  XAU BATTLES',600,365);
 const [a,b]=state.bots;
 ctx.font='74px Race';ctx.fillStyle='white';ctx.fillText((a.name+(kind==='c'?'   VS   ':'   '+display(a.score)+' – '+display(b.score)+'   ')+b.name).toUpperCase(),600,455,1100);
 ctx.font='bold 34px Body';ctx.fillText(kind==='c'?'Who wins the final eight rounds?':'Can you beat this score?',600,523);
 ctx.font='25px Body';ctx.fillStyle='#b8c2ce';ctx.fillText('Fictional practice game  /  22 rounds  /  Points only',600,588);
 const aTag=document.createElement('a');aTag.download='goldbots-'+kind+'.png';aTag.href=c.toDataURL();aTag.click();
}
$('invite').onclick=()=>share('c');$('shareResult').onclick=()=>share('r');
$('tree').ontoggle=async()=>{
 if(!$('tree').open)return;
 const {ancestors,here,children}=await api('family',{});
 const link=(r,tag)=>{
  const change=Object.entries(r.changes).map(([field,[a,b]])=>labels[field]+' '+a+' → '+b).join(' ');
  return '<a class="match" href="'+html(r.path)+'"><small>'+tag+' · '+html(change||'Opening match')+'</small>'+html(r.base)+' vs '+html(r.name)+'</a>';
 };
 $('branches').innerHTML=ancestors.map(r=>link(r,'Previous')).join('')+link(here,'Here')+
  (children.map(r=>link(r,'Reply')).join('')||'<p class="minor">No other remixes on this device. Send a challenge and ask your friend for a result link.</p>');
};
$('mine').onclick=async()=>{
 const {list,record}=await api('mine',{});
 present('<h2>My <em>bots</em></h2><p>Your predictions · '+record.correct+' correct · '+record.missed+' missed · '+record.draws+' drawn</p><p>Your last 100 entries on this device. Send a result link to show a friend your reply.</p>'+
 (list.map(r=>'<a class="match" href="'+html(r.path)+'"><small>'+(r.own?'Your entry':'A reply to your battle')+'</small>'+html(r.bots[0].name)+' '+display(r.totals[0])+' – '+display(r.totals[1])+' '+html(r.bots[1].name)+'</a>').join('')||'<p>Pick a winner and change one rule to enter your first challenger.</p>'));
};
$('method').onclick=$('how').onclick=()=>present('<h2>How to <em>play</em></h2><p>Pick a winner after round 14. Watch the last eight, then change one rule to take on a bot.</p><h3>Scoring</h3><p>Every round has three signals. Window 2, 3 or 4 picks a column. A positive signal favors Breakout and a negative one favors Reversal. If the direction matches and the signal is at least as strong as your power, earn that many points of power. Otherwise score zero.</p><p>Highest total wins. Ties stand. Every bot faces the same 22 authored rounds. Your browser calculates every result using the same fixed deck. The battle log shows each hit and miss.</p><p>Fictional practice game. No market data, real trades, fees or account returns. Daily matches rotate at midnight UTC.</p>');
async function start(){
 const result=view();
 state=result;
 $('mode').textContent=route==='/daily'?'Daily battle':state.own?'Your challenger':state.share?'Friend challenge':'XAU Battles · Practice';
 describeEdition();
 $(route==='/daily'?'daily':'arena').classList.add('current');
 if(state.bots[0].face!==0||state.bots[1].face!==1){
  $('poster').className='poster split';
  $('poster').innerHTML=state.bots.map(b=>'<span class="portrait"><i style="--x:'+(b.face%3*50)+'%;--y:'+Math.floor(b.face/3)*100+'%"></i></span>').join('');
 }
 state.bots.forEach((b,i)=>{$('name'+i).textContent=b.name;$('pick'+i).textContent='Pick '+b.name;$('pick'+i).disabled=false});
 if(state.revealed){
  const progress=read('round');
  round=route.startsWith('/r/')?22:Number.isInteger(progress)&&progress>=0&&progress<=22?progress:22;prepareResult();
 }
 $('invite').disabled=$('mine').disabled=false;
 paint();track('battle_loaded');
 if(state.revealed&&round!==22)play();
}
$('invite').disabled=$('mine').disabled=true;
startTelegram();
if(badLink){}
else if(document.visibilityState==='hidden')document.addEventListener('visibilitychange',()=>start().catch(e=>showError(e.message)),{once:true});
else start().catch(e=>showError(e.message));
