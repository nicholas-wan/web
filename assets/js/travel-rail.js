/* Phone travel rail: which destination scenes play, and how (9 Nov 2026; lab/travel-motion-r2 has the
   comparison, measurements and reviews). travel-chronology.js builds the rows and hands each update here.
   - Every scene at least half on screen plays; the one nearest the viewport centre gets the focus ring.
   - While scrolling, pause current scenes and leave incoming artwork static.
     Only construct animation clocks once the viewport has settled.
   - A scene opens just before its own main moment, on its first pass only; repeats run from 0, since each
     scene's last frame matches its first. Two passes, then it plays on to a lit frame and rests there until
     the page scrolls about a row. */
(() => {
 'use strict';
 const OPEN={australia:5625,germany:150,usacanada:300};
 const REST={chengdu_zhangjiajie:1600,guangzhou:2400,japan:1800,australia:11250,germany:2400,usacanada:2700,perth:2300,europe:1800,siliconvalley:3400,seoul:2400};
 const SETTLE=140,NUDGE=150,STAGGER=70,PASSES=2;
 const BURST=[[3,250],[2,150],[1.4,150]];// rate, ms
 const STEADY=new Set(['mm-flag']);// sped up, Perth's flag shows how stiff its wave is
 const ease='cubic-bezier(.3,.6,.3,1)',key=e=>(e.icon.getAttribute('href')||'').replace(/^.*?travel_\d{4}_/,'');
 // The Eiffel Tower's hourly sparkle, on every other light (all of them turned the tower white).
 const SPARKLE=[{opacity:0,transform:'scale(1)'},{opacity:1,transform:'scale(1.7)',offset:.2},{opacity:.8,transform:'scale(1.2)',offset:.6}];
 const playing=new Map();let ctx,focus=null,scrolling=false,touching=false,settleTimer,wait;

 // The slowest animation: Perth's flag skips the beat's speed-up, so it runs behind the rest.
 const clock=s=>s.anims.length?Math.min(...s.anims.map(a=>a.currentTime||0)):0;
 function schedule(s){clearTimeout(s.timer);s.timer=setTimeout(s.ending?()=>hold(s):s.loop,Math.max(120,(s.ending?s.rest:s.full)-clock(s)));}
 function beat(e,s,delay){
  const rate=r=>s.anims.forEach(a=>{if(!STEADY.has(a.animationName))a.playbackRate=r;});let t=delay;
  BURST.forEach(([r,ms])=>{s.bursts.push(setTimeout(()=>rate(r),t));t+=ms;});
  s.bursts.push(setTimeout(()=>{rate(1);schedule(s);},t));// the scene clock ran ahead
  if(key(e)==='europe')e.art.querySelectorAll('.mm-star').forEach((el,i)=>{if(i%2===0)s.fx.push(el.animate(SPARKLE,{duration:900,delay:delay+100+i*2,easing:ease,fill:'backwards'}));});
 }
 function start(e){
  if(playing.has(e))return playing.get(e);
  const a=e.art,k=key(e),at=OPEN[k]||0;a.classList.add('is-active');
  const anims=a.getAnimations({subtree:true}).filter(x=>x.animationName);
  const s={art:a,anims,extra:[],full:+a.dataset.duration||6200,rest:REST[k]||1500,passes:0,bursts:[],fx:[]};
  const seek=t=>anims.forEach(x=>{x.currentTime=t;x.play();});
  s.loop=()=>{seek(0);notify(s);if(++s.passes>=PASSES)s.ending=true;schedule(s);};
  if(at)seek(at);playing.set(e,s);
  schedule(s);
  return s;
 }
 // WebKit can resolve a pause a frame late against a bogus clock (seen 9 Nov 2026: Sydney's ferry paused at
 // 3s read -11s and vanished), so pin the time it paused at.
 const halt=x=>{const t=x.currentTime;x.pause();if(t!=null)x.currentTime=t;};
 // A rewind or resume reuses the same animation objects without changing the scene class.
 function notify(s){s.art.dispatchEvent(new Event('scene-clock',{bubbles:true}));}
 function hold(s){clearTimeout(s.timer);s.resting=true;s.restAt=scrollY;s.anims.concat(s.extra).forEach(halt);notify(s);}
 function freeze(s){clearTimeout(s.timer);s.bursts.forEach(clearTimeout);s.bursts=[];s.anims.forEach(x=>{x.playbackRate=1;});s.anims.concat(s.extra).forEach(halt);s.fx=s.fx.filter(x=>x.playState!=='finished');s.fx.forEach(halt);notify(s);}
 // play() rewinds an animation sitting at its end; leave those for the loop's own rewind.
 function resume(s){if(s.resting){s.resting=s.ending=false;s.passes=0;}s.anims.concat(s.extra).forEach(x=>{if(!(x.currentTime>=x.effect.getComputedTiming().endTime))x.play();});s.fx.forEach(x=>{if(x.playState==='paused')x.play();});notify(s);schedule(s);}
 function stop(e){const s=playing.get(e);if(!s)return;freeze(s);s.extra.concat(s.fx).forEach(x=>{if(!x.animationName)x.cancel();});e.art.classList.remove('is-active');playing.delete(e);}
 function pick(e){if(focus!==e){focus?.art.classList.remove('is-focus');focus=e;e?.art.classList.add('is-focus');}}

 function update(c){
  ctx=c;const {entries,media,reduced,list}=c;
  // body.is-preload (main.css) turns all animation off; a scene started then holds none.
  if(document.body.classList.contains('is-preload')){clearTimeout(wait);wait=setTimeout(()=>update(c),120);return;}
  if(!media.matches||reduced.matches||document.hidden||list.hidden){[...playing.keys()].forEach(stop);pick(null);return;}
  if(scrolling)return;
  let nearest=null,distance=Infinity;const shown=[];
  entries.forEach(e=>{const box=e.art.getBoundingClientRect(),visible=Math.min(innerHeight,box.bottom)-Math.max(0,box.top);if(!box.height||visible<box.height/2)return;shown.push(e);const d=Math.abs((box.top+box.bottom)/2-innerHeight*.5)-(e===focus?28:0);if(d<distance){nearest=e;distance=d;}});
  [...playing.keys()].forEach(e=>{if(!shown.includes(e))stop(e);});
  let k=0;
  shown.forEach(e=>{
   const s=playing.get(e);
   if(!s)beat(e,start(e),Math.min(300,k++*STAGGER));
   else if(s.frozen&&(!s.resting||Math.abs(scrollY-s.restAt)>=NUDGE)){s.frozen=false;resume(s);}
  });
  pick(nearest);
 }
 function settle(){
  scrolling=false;
  if(ctx)update(ctx);
 }
 addEventListener('scroll',()=>{
  if(!ctx||!ctx.media.matches||ctx.reduced.matches||ctx.list.hidden)return;
  if(!scrolling){
   scrolling=true;
   pick(null);
   playing.forEach(s=>{if(!s.frozen){s.frozen=true;freeze(s);}});
  }
  clearTimeout(settleTimer);
  if(!touching)settleTimer=setTimeout(settle,SETTLE);
 },{passive:true});
 // A finger can hold a scroll still for longer than the settle delay.
 function contact(e){
  touching=e.touches.length>0;
  clearTimeout(settleTimer);
  if(!touching&&scrolling)settleTimer=setTimeout(settle,SETTLE);
 }
 ['touchstart','touchend','touchcancel'].forEach(type=>addEventListener(type,contact,{passive:true}));
 // A page restored from the back-forward cache picks its scenes up again.
 addEventListener('pageshow',e=>{if(e.persisted&&ctx){touching=scrolling=false;[...playing.keys()].forEach(stop);update(ctx);}});
 // reset: the artwork just moved or arrived, so playing scenes start again with their animations.
 window.travelRail={update,reset:()=>[...playing.keys()].forEach(stop)};
})();
