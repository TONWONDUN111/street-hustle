/* Street Hustle Gang radio: Ant Dizog tracks. Songs load only when they play.
   Add a song: drop the mp3 in /music and add a line to SONGS. */
(function(){
 const ARTIST='Ant Dizog';
 const SONGS=[['a-run','A Run'],['cant-take-it-rough',"Can't Take It Rough"],['all-day','All Day'],['ynot','YNOT'],['cletus','Cletus'],['bitches-and-hoes','Bitches and Hoes']];
 const VOL=.42,LOW=.14,KEY='sh_radio';
 let on=true;try{on=localStorage.getItem(KEY)!=='off';}catch(e){}
 const a=new Audio();a.preload='none';a.volume=0;
 let order=[],cur=-1,vol=0,fails=0,trying=false,popT=0;
 function shuffle(){const last=order[order.length-1];order=SONGS.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[order[i],order[j]]=[order[j],order[i]];}
  if(order.length>1&&order[0]===last)order.push(order.shift());cur=0;}
 const css=document.createElement('style');css.textContent=
 '#radio{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:4;display:none;align-items:center;gap:4px;padding:4px 4px 4px 14px;border-radius:22px;background:rgba(10,12,26,.78);border:1px solid rgba(255,255,255,.16);color:#fff;font-size:12px;font-weight:700;max-width:min(420px,90vw)}'+
 '#radio.show{display:flex}#radio .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}#radio .t small{color:#5dff9a;font-weight:900;font-size:10px;letter-spacing:1px;margin-right:7px}'+
 '#radio button{flex:none;height:34px;min-width:44px;padding:0 10px;border-radius:17px;border:0;background:rgba(255,255,255,.12);color:#fff;font-weight:900;font-size:11px;touch-action:manipulation}'+
 '#radio.off .t{color:#9aa0b5}#radio.off #rSkip{display:none}'+
 '@media (max-width:600px),(max-height:520px){#radio{padding-left:11px;max-width:62vw}#radio #rName{display:none}#radio.pop #rName{display:inline}#radio:not(.pop) .t small{margin-right:3px}#radio button{height:32px;padding:0 9px;font-size:10px}}'+
 '@media (max-width:600px){#radio{left:10px;bottom:auto;top:calc(200px + env(safe-area-inset-top))}#radio.pop #rTog{display:none}}'+
 '@media (orientation:landscape) and (max-height:520px){#radio{left:50%;transform:translateX(-50%);bottom:auto;top:calc(76px + env(safe-area-inset-top));max-width:46vw}}';
 document.head.appendChild(css);
 const el=document.createElement('div');el.id='radio';
 el.innerHTML='<span class="t"><small>RADIO</small><span id="rName"></span></span><button id="rSkip" aria-label="Next song">NEXT</button><button id="rTog"></button>';
 document.body.appendChild(el);
 const G=()=>window.shState?window.shState():{running:false,paused:false,muted:false};
 const $=id=>document.getElementById(id);
 function label(){el.classList.toggle('off',!on);$('rTog').textContent=on?'OFF':'RADIO ON';$('rTog').setAttribute('aria-label',on?'Turn radio off':'Turn radio on');
  $('rName').textContent=on&&cur>=0?ARTIST+' \u2013 '+SONGS[order[cur]][1]:'Off';}
 function pop(){el.classList.add('pop');clearTimeout(popT);popT=setTimeout(()=>el.classList.remove('pop'),5000);}
 function load(){a.src='music/'+SONGS[order[cur]][0]+'.mp3';label();pop();}
 function next(){if(cur<0||++cur>=order.length)shuffle();load();play();}
 function play(){if(trying||!a.src)return;trying=true;const p=a.play();if(p)p.then(()=>{trying=false;fails=0;},()=>{trying=false;});else trying=false;}
 a.addEventListener('ended',next);
 a.addEventListener('error',()=>{if(++fails<=SONGS.length)setTimeout(()=>{if(on)next();},1500);});
 function wants(){const g=G();return on&&g.running&&!g.muted&&!document.hidden&&fails<=SONGS.length&&!document.body.classList.contains('chOn');}
 $('rSkip').addEventListener('click',e=>{fails=0;next();e.currentTarget.blur();});
 $('rTog').addEventListener('click',e=>{on=!on;fails=0;try{localStorage.setItem(KEY,on?'on':'off');}catch(_){}label();tick();e.currentTarget.blur();});
 function tick(){const {running,paused,muted}=G();
  el.classList.toggle('show',!!running&&!paused&&!document.body.classList.contains('chOn'));
  if(wants()){if(cur<0){shuffle();load();}if(a.paused)play();}
  const talk=window.speechSynthesis&&speechSynthesis.speaking;const goal=wants()?(paused||talk?LOW:VOL):0;vol+=(goal-vol)*.35;if(Math.abs(goal-vol)<.01)vol=goal;try{a.volume=vol;}catch(e){}
  a.muted=!!muted;if(!wants()&&!a.paused&&vol===0)a.pause();}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)a.pause();else tick();});
 label();setInterval(tick,120);
 /* phones only start sound from a tap */
 ['pointerup','touchend','click','keydown'].forEach(ev=>addEventListener(ev,()=>setTimeout(tick,0),{passive:true}));
 document.getElementById('startBtn').addEventListener('click',()=>{tick();});
 window.shRadio={audio:a,next};
})();
