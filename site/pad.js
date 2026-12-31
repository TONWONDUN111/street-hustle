/* Full controller support (PS5 DualSense / Xbox / any standard pad), shared by the game, /boxing/ and /pinks/.
   Menus: d-pad or left stick moves, X/A selects, O/B goes back, L1/R1 switch tabs, right stick scrolls.
   Driving keys stay in index.html (padPoll). This file runs every menu, plus the fight and drag-race buttons. */
(function(){
 'use strict';
 const PAGE=/^\/boxing\//.test(location.pathname)?'box':/^\/pinks\//.test(location.pathname)?'drag':'main';
 const $=id=>document.getElementById(id);
 const vis=el=>{if(!el||!el.isConnected||el.classList.contains('hidden')||el.hidden)return false;const r=el.getBoundingClientRect();if(!r.width||!r.height)return false;const c=getComputedStyle(el);return c.visibility!=='hidden'&&c.display!=='none';};
 const game=()=>window.shPad?window.shPad.st():{running:false,paused:false};
 const CFG={
  main:{layers:'.overlay,#ageGate,#appGuide,#panel',extra:'',
   back:{panel:'pclose',cshop:'cClose',holo:'hNo',narrOv:'narrDone',howOv:'howDone',narrOffer:'offNo',appGuide:'appClose',daily:'dBtn',careOv:'careX',recOv:'recLater',bust:'bustBtn',adv:'advStay',diagOv:'diagClose'}},
  box:{layers:'#menu,#result,#paused',extra:'#shgBack',back:{paused:'resume'},
   play:{0:'KeyJ',2:'KeyK',3:'KeyL',1:'KeyI',4:'KeyQ',5:'KeyE',6:'Space',7:'Space',9:'KeyP',12:'KeyW',13:'KeyS',14:'KeyA',15:'KeyD'},stick:1,
   help:n=>[[n.x,'Jab'],[ps?'□':'X','Cross'],[ps?'△':'Y','Hook'],[n.o,'Uppercut'],['L1 R1','Slip'],['L2 R2','Block']]},
  drag:{layers:'#ui,#hud',extra:'',back:{},play:{0:'Space',7:'Space',5:'ArrowUp',12:'ArrowUp',1:'KeyN',4:'KeyN'},help:n=>[['R2','Gas'],['R1','Shift'],[n.o,'NOS'],[n.opt,'Forfeit']]}
 }[PAGE];
 const PAD=window.PAD={menu:false,block:{},active:false};
 let ps=true,prev=[],layer=null,cur=null,curSig='',curRect=null,openT=0,rep={k:'',t:0},held={},kbFor=null,shown=false,confirmOK=false;
 const N=()=>ps?{x:'✕',o:'○',opt:'OPTIONS'}:{x:'A',o:'B',opt:'MENU'};

 /* ---------- look ---------- */
 const st=document.createElement('style');st.textContent=
 'body.padNav .padFocus{outline:3px solid #ffd27a!important;outline-offset:2px;box-shadow:0 0 0 6px rgba(255,210,122,.28)!important}'+
 '#padHint{position:fixed;left:calc(14px + env(safe-area-inset-left));bottom:calc(12px + env(safe-area-inset-bottom));z-index:100001;display:none;gap:14px;padding:7px 14px;border-radius:16px;background:rgba(5,6,15,.9);border:1px solid rgba(255,255,255,.16);color:#cfd6ee;font:700 12px/1.2 system-ui,sans-serif;white-space:nowrap;pointer-events:none}'+
 '#padHint b{color:#ffd27a;margin-right:4px}body.padNav #padHint.on{display:flex}'+
 '.padBox{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(3,4,10,.82);padding:20px;font-family:system-ui,sans-serif}.padBox.hidden{display:none!important}'+
 '.padBox .in{width:100%;max-width:520px;max-height:88vh;overflow-y:auto;background:#0c0f1e;border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:18px 18px 44px;color:#fff;box-sizing:border-box}'+
 '.padBox h2{margin:0 0 12px;font-size:22px;font-weight:900;letter-spacing:2px}.padBox p{margin:0 0 14px;color:#cfd6ee;font-size:15px;line-height:1.45}'+
 '.padBox .g{display:grid;grid-template-columns:1fr 1fr;gap:9px}.padBox button{min-height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:800 14px/1.2 system-ui,sans-serif;letter-spacing:.5px;padding:8px}'+
 '.padBox button.go{background:#39ff14;color:#04210a;border-color:#39ff14}.padBox .wide{grid-column:1/-1}'+
 '#padKb .k{display:grid;grid-template-columns:repeat(10,1fr);gap:6px}#padKb .k button{min-height:42px;padding:0;font-size:16px}#padKb .w2{grid-column:span 2}#padKb .w4{grid-column:span 4}'+
 '#padKbV{min-height:46px;display:flex;align-items:center;padding:0 14px;margin-bottom:12px;border-radius:12px;background:#05060f;border:1px solid rgba(255,255,255,.2);font:800 20px/1 ui-monospace,monospace;letter-spacing:2px;overflow:hidden}';
 document.head.appendChild(st);
 const hint=document.createElement('div');hint.id='padHint';
 const box=(id,html)=>{const d=document.createElement('div');d.id=id;d.className='padBox hidden';d.innerHTML='<div class="in">'+html+'</div>';document.body.appendChild(d);return d;};
 let ask,kb,menu;
 function build(){document.body.appendChild(hint);
  ask=box('padAsk','<h2>ARE YOU SURE?</h2><p id="padAskT"></p><div class="g"><button id="padNo">NO, GO BACK</button><button id="padYes">YES</button></div>');
  kb=box('padKb','<div id="padKbV"></div><div class="k" id="padKeys"></div>');
  const K='1234567890QWERTYUIOPASDFGHJKL-ZXCVBNM_.\''.split('');
  $('padKeys').innerHTML=K.map(c=>`<button data-c="${c.replace(/'/g,'&#39;')}">${c}</button>`).join('')+'<button class="w2" data-c=" ">SPACE</button><button class="w2" data-x="case">abc</button><button class="w2" data-x="del">DELETE</button><button class="w4 go" data-x="ok">DONE</button>';
  $('padKeys').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const v=$('padKbV');
   if(b.dataset.x==='ok')return kbDone();if(b.dataset.x==='del'){v.textContent=v.textContent.slice(0,-1);return;}
   if(b.dataset.x==='case'){const low=b.textContent==='abc';b.textContent=low?'ABC':'abc';$('padKeys').querySelectorAll('[data-c]').forEach(q=>{if(/[a-z]/i.test(q.dataset.c)){q.dataset.c=low?q.dataset.c.toLowerCase():q.dataset.c.toUpperCase();q.textContent=q.dataset.c;}});return;}
   const inp=kbInput(),mx=inp&&inp.maxLength>0?inp.maxLength:60;if(v.textContent.length<mx)v.textContent+=b.dataset.c;});
  $('padNo').addEventListener('click',()=>{ask.classList.add('hidden');});
  if(PAGE==='main'){menu=box('padMenu','<h2>GAME MENU</h2><div class="g" id="padItems"></div>');}}

 /* ---------- yes/no boxes: a controller cannot press the browser's own pop-up ---------- */
 const realConfirm=window.confirm.bind(window);
 function press(el){let asked='';window.confirm=m=>{if(confirmOK)return true;asked=String(m||'');return false;};
  try{el.click();}finally{window.confirm=realConfirm;confirmOK=false;}
  if(asked){$('padAskT').textContent=asked;ask.classList.remove('hidden');$('padYes').onclick=()=>{ask.classList.add('hidden');confirmOK=true;press(el);};}}

 /* ---------- on-screen keyboard for names and codes ---------- */
 function kbInput(){return kbFor&&(kbFor.isConnected?kbFor:kbFor.id&&$(kbFor.id));}
 function kbOpen(inp){kbFor=inp;$('padKbV').textContent=inp.value;kb.classList.remove('hidden');}
 function kbDone(){const i=kbInput();if(i){i.value=$('padKbV').textContent;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));}kb.classList.add('hidden');kbFor=null;}

 /* ---------- pause menu: every on-screen button, reachable from the controller ---------- */
 let mine=false;
 function on(id){const e=$(id);return e&&!e.classList.contains('hidden')&&e.style.display!=='none';}
 function items(){const s=game(),radioOn=$('rTog')&&!$('radio').classList.contains('off'),L=[];const go=(l,id,c)=>L.push({l,id,c});
  L.push({l:'BACK TO THE STREETS',id:'',c:'go wide'});
  go('JOBS + LEADERBOARD','jobsBtn');if(on('turfBtn'))go('CREW','turfBtn');if(on('bossBtn'))go('BOSS CHALLENGE','bossBtn');go('CASH SHOP + CODES','cashBtn');
  if(!s.sea)L.push({l:'GPS: '+s.gps,id:'map',stay:1});if(on('heliBtn'))go($('heliBtn').textContent.replace(/[^A-Z ]/g,'').trim()+' HELICOPTER','heliBtn');
  if(on('tutBox'))go('SKIP TUTORIAL','tutSkip');const ba=document.querySelector('#bzArrow button');if(ba&&vis(ba))L.push({l:'BUSINESS ARROW: '+(ba.textContent.replace(/[^\w ]/g,'').trim()||'CLOSE'),el:ba});
  if($('rTog')){L.push({l:'RADIO: '+(radioOn?'ON':'OFF'),id:'rTog',stay:1});if(radioOn)L.push({l:'NEXT SONG',id:'rSkip',stay:1});}
  L.push({l:'SOUND: '+(s.muted?'OFF':'ON'),id:'muteBtn',stay:1});if($('qBtn'))L.push({l:'GRAPHICS: '+$('qBtn').textContent.trim(),id:'qBtn',stay:1});
  go('NARRATOR','narrBtn');go('HOW TO PLAY','howBtn');return L;}
 let list=[];
 function menuDraw(){list=items();$('padItems').innerHTML=list.map((m,i)=>`<button data-i="${i}" class="${m.c||''}">${m.l.replace(/</g,'')}</button>`).join('');}
 function menuOpen(){if(!window.shPad)return;const s=game();if(!s.running||s.paused)return;mine=true;window.shPad.pause(true);menuDraw();menu.classList.remove('hidden');}
 function menuClose(){menu.classList.add('hidden');if(mine){mine=false;window.shPad.pause(false);}}
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#padItems button');if(!b)return;const m=list[+b.dataset.i];if(!m)return;const t=m.el||(m.id&&$(m.id));
  if(m.stay){if(t)t.click();setTimeout(menuDraw,60);return;}menuClose();if(t)press(t);});

 /* ---------- focus ---------- */
 const Q='button,input,select,summary,a[href]:not([target="_blank"]):not([href^="mailto"])';
 function topLayer(){for(const b of [ask,kb,menu])if(b&&!b.classList.contains('hidden'))return b;
  if(PAGE==='main'&&game().ext)return null;
  let best=null,bz=-1;for(const el of document.querySelectorAll(CFG.layers)){if(!vis(el)||el.classList.contains('padBox'))continue;
   if(PAGE==='drag'&&el.id==='hud'&&!vis($('p-start'))&&!el.classList.contains('done')&&!/BACK/.test($('h-back').textContent))continue;
   const z=+getComputedStyle(el).zIndex||0;if(z>=bz){bz=z;best=el;}}
  return best;}
 function able(L){const a=[...L.querySelectorAll(Q)];if(CFG.extra&&!L.classList.contains('padBox'))a.push(...document.querySelectorAll(CFG.extra));
  return a.filter(e=>vis(e)&&getComputedStyle(e).pointerEvents!=='none'&&!(PAGE==='drag'&&L.id==='hud'&&/^p-(shift|nos|launch)$/.test(e.id)));}
 const sig=e=>e.id||e.tagName+JSON.stringify(e.dataset)+(Object.keys(e.dataset).length?'':e.textContent.replace(/[\d,.$]+/g,'#'));
 function setCur(e,noScroll){if(cur&&cur!==e)cur.classList.remove('padFocus');cur=e;if(!e)return;curSig=sig(e);e.classList.add('padFocus');if(!noScroll)e.scrollIntoView({block:'nearest',inline:'nearest'});curRect=e.getBoundingClientRect();}
 function first(L){const a=able(L);if(!a.length)return null;if(L.id==='padAsk')return $('padNo');if(L.id==='title')return $('startBtn');
  if(L.id==='panel')return a.find(e=>e.closest('#pbody')&&!e.disabled)||a.find(e=>e.closest('#pbody'))||a[0];
  if(L.id==='padKb')return a.find(e=>e.dataset.c==='Q');if(L.id==='padMenu')return a[0];if(L.id==='hud')return vis($('p-start'))?$('p-start'):$('h-back');
  if(L.id==='chModal')return $('chAcc');if(PAGE==='box'){for(const i of ['shgBack','resume','start','again'])if(a.includes($(i)))return $(i);}
  return a.find(e=>e.classList.contains('big')&&!e.disabled)||a[0];}
 function keep(L){if(cur&&cur.isConnected&&(L.contains(cur)||(CFG.extra&&cur.matches(CFG.extra)))&&vis(cur)){if(!cur.classList.contains('padFocus'))cur.classList.add('padFocus');return;}
  const a=able(L);if(!a.length){setCur(null);return;}let e=curSig&&a.find(x=>sig(x)===curSig);
  if(!e&&curRect){let bd=1e9;const cx=curRect.left+curRect.width/2,cy=curRect.top+curRect.height/2;for(const x of a){const r=x.getBoundingClientRect(),d=Math.hypot(r.left+r.width/2-cx,(r.top+r.height/2-cy)*1.5);if(d<bd){bd=d;e=x;}}}
  setCur(e||first(L));}
 function scroller(L){const ok=e=>e&&e.scrollHeight>e.clientHeight+4&&/auto|scroll/.test(getComputedStyle(e).overflowY);
  for(let e=cur;e&&e!==document.body;e=e.parentElement){if(ok(e))return e;if(e===L)break;}
  if(ok(L))return L;for(const e of L.querySelectorAll('#pbody,.tcard,.card,.in,#view,pre'))if(ok(e))return e;return null;}
 function scrollBy(L,dy){const s=scroller(L);if(!s)return false;const b=s.scrollTop;s.scrollTop+=dy;return Math.abs(s.scrollTop-b)>.5;}
 function refocus(L){const s=scroller(L);if(!s||!cur||!s.contains(cur))return;const v=s.getBoundingClientRect(),r=cur.getBoundingClientRect();if(r.bottom<=v.bottom+2&&r.top>=v.top-2)return;
  let e=null,bd=1e9;const ty=r.top<v.top?v.top:v.bottom;for(const x of able(L)){if(!s.contains(x))continue;const q=x.getBoundingClientRect();if(q.top<v.top||q.bottom>v.bottom)continue;const d=Math.abs((q.top+q.bottom)/2-ty)+Math.abs(q.left-r.left)*.3;if(d<bd){bd=d;e=x;}}
  if(e)setCur(e,true);}
 function move(L,dx,dy){if(!cur)return keep(L);
  if(dx&&cur.tagName==='INPUT'&&cur.type==='range'){const s=+cur.step||1;cur.value=+cur.value+dx*s;cur.dispatchEvent(new Event('input',{bubbles:true}));cur.dispatchEvent(new Event('change',{bubbles:true}));return;}
  if(dx&&cur.tagName==='SELECT')return cycle(cur,dx);
  const r=cur.getBoundingClientRect();let best=null,bs=1e9;
  for(const e of able(L)){if(e===cur)continue;const q=e.getBoundingClientRect();let d,gap;
   if(dy){d=dy>0?(q.top+q.bottom)/2-(r.top+r.bottom)/2:(r.top+r.bottom)/2-(q.top+q.bottom)/2;if(d<Math.min(r.height,q.height)*.45)continue;gap=Math.max(0,q.left-r.right,r.left-q.right);d+=Math.abs((q.left+q.right)/2-(r.left+r.right)/2)*.15;}
   else{d=dx>0?(q.left+q.right)/2-(r.left+r.right)/2:(r.left+r.right)/2-(q.left+q.right)/2;if(d<4)continue;gap=Math.max(0,q.top-r.bottom+2,r.top-q.bottom+2);if(gap>0)continue;}
   const sc=d+gap*2;if(sc<bs){bs=sc;best=e;}}
  if(dy){const s=scroller(L),far=s&&s.clientHeight*.6;/* long text with no buttons: scroll through it instead of jumping past it */
   if(s&&s.contains(cur)&&(!best||(s.contains(best)&&bs>far)||!s.contains(best))){if(scrollBy(L,dy*Math.min(130,s.clientHeight*.4))){curRect=cur.getBoundingClientRect();return;}}}
  if(best)setCur(best);}
 function cycle(s,d){const n=s.options.length;if(!n)return;s.selectedIndex=(s.selectedIndex+d+n)%n;s.dispatchEvent(new Event('change',{bubbles:true}));}
 function act(L){if(!cur)return;if(cur.disabled)return;if(cur.tagName==='SELECT')return cycle(cur,1);if(cur.tagName==='INPUT'){if(/^(checkbox|radio)$/.test(cur.type))press(cur);else if(cur.type!=='range')kbOpen(cur);return;}press(cur);}
 function back(L){if(L===ask)return ask.classList.add('hidden');if(L===kb){kb.classList.add('hidden');kbFor=null;return;}if(L===menu)return menuClose();
  const id=CFG.back[L.id];if(id&&$(id))press($(id));}
 function tab(L,d){let t=[];if(L.id==='panel')t=[...document.querySelectorAll('#ptabs button')];else if(L.id==='ui')t=[...document.querySelectorAll('#tabs button')];if(t.length<2)return;
  let i=t.findIndex(b=>b.classList.contains('on')||b.getAttribute('aria-selected')==='true'||b.classList.contains('active'));i=(i+d+t.length)%t.length;t[i].click();cur=null;curSig='';curRect=null;setTimeout(()=>{const y=$('pbody');if(y)y.scrollTop=0;if(layer)setCur(first(layer));},0);}

 /* ---------- keys for the fight and the drag race ---------- */
 function key(code,down){dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code,bubbles:true,cancelable:true}));}
 function play(B,ax,ay){const w={};if(CFG.play){for(const i in CFG.play)if(B[i]&&!PAD.block[i])w[CFG.play[i]]=1;if(CFG.stick){if(ax<-.35)w.KeyA=1;if(ax>.35)w.KeyD=1;if(ay<-.35)w.KeyW=1;if(ay>.35)w.KeyS=1;}}
  for(const k in w)if(!held[k])key(k,true);for(const k in held)if(!w[k])key(k,false);held=w;}
 function drop(){for(const k in held)key(k,false);held={};}

 function getPad(){for(const w of [window,window.parent]){try{const g=[...w.navigator.getGamepads()].find(x=>x&&x.connected&&x.mapping==='standard')||[...w.navigator.getGamepads()].find(x=>x&&x.connected);if(g)return g;}catch(e){}if(window.parent===window)break;}return null;}
 function setHint(L){const n=N();let h='';if(L){h=`<span><b>${n.x}</b>Select</span>`;if(L.classList.contains('padBox')||CFG.back[L.id])h+=`<span><b>${n.o}</b>Back</span>`;if(L.id==='panel'&&$('ptabs').children.length>1)h+='<span><b>L1 R1</b>Tabs</span>';if(scroller(L))h+='<span><b>Right stick</b>Scroll</span>';}
  else if(CFG.help)h=CFG.help(n).map(x=>`<span><b>${x[0]}</b>${x[1]}</span>`).join('');
  if(hint.innerHTML!==h)hint.innerHTML=h;hint.classList.toggle('on',!!h);}
 let hT=0;
 function tick(now){requestAnimationFrame(tick);const g=getPad();if(!g){if(PAD.active){PAD.active=false;drop();}PAD.menu=false;return;}
  PAD.active=true;ps=!/xbox|xinput|045e/i.test(g.id);const B=g.buttons.map(b=>b.pressed||b.value>.35),X=g.axes,was=prev;prev=B;
  for(const i in PAD.block)if(!B[i])delete PAD.block[i];
  if(PAGE==='main'&&game().ext){PAD.menu=true;layer=null;for(let i=0;i<B.length;i++)if(B[i])PAD.block[i]=1;setHint(null);return;}
  const hit=i=>B[i]&&!was[i];const any=B.some((b,i)=>b&&!was[i])||Math.abs(X[0])>.5||Math.abs(X[1])>.5||Math.abs(X[3]||0)>.3;
  if(any&&!shown){shown=true;document.body.classList.add('padNav');}
  const L=topLayer();PAD.menu=!!L;
  if(L!==layer){if(cur)cur.classList.remove('padFocus');cur=null;curSig='';curRect=null;openT=now;rep.k='';if(!L)for(const i of [0,1,2,3,4,5,8,9])if(B[i])PAD.block[i]=1;layer=L;if(L)setCur(first(L));hT=0;}
  if(now>hT){hT=now+400;setHint(L);}
  if(!L){if(PAGE==='main'){if(hit(9)&&!PAD.block[9])menuOpen();}
   else{if(PAGE==='drag'&&hit(9)&&!PAD.block[9]&&vis($('h-back')))press($('h-back'));play(B,X[0]||0,X[1]||0);}return;}
  drop();keep(L);
  let dx=B[15]?1:B[14]?-1:0,dy=B[13]?1:B[12]?-1:0;if(!dx&&!dy){if(Math.abs(X[1])>.55&&Math.abs(X[1])>=Math.abs(X[0]))dy=Math.sign(X[1]);else if(Math.abs(X[0])>.55)dx=Math.sign(X[0]);}
  const k=dx+','+dy;if(!dx&&!dy)rep.k='';else if(rep.k!==k){rep.k=k;rep.t=now+330;move(L,dx,dy);}else if(now>rep.t){rep.t=now+95;move(L,dx,dy);}
  const ry=X[3]||0;if(Math.abs(ry)>.18&&scrollBy(L,ry*Math.abs(ry)*26))refocus(L);
  if(now-openT<300)return;               // a button already going down when a box pops up must not press it
  if(hit(0))act(L);else if(hit(1))back(L);else if(hit(4))tab(L,-1);else if(hit(5))tab(L,1);else if(hit(9)){if(L===menu)menuClose();else if(L.id==='title')press($('startBtn'));else back(L);}}
 addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&(Math.abs(e.movementX)+Math.abs(e.movementY))>2){shown=false;document.body.classList.remove('padNav');}},{passive:true});
 if(document.body)start();else addEventListener('DOMContentLoaded',start);
 function start(){build();requestAnimationFrame(tick);}
})();
