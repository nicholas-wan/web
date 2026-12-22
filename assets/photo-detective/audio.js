'use strict';
// The existing master switch is preserved. Create audio nodes and request
// the long track only after a gesture that actually needs them.
function createGameAudio({read,save,report}){
 const cues={tap:[490],year:[650],deal:[392,523],hit:[523,659,784],perfect:[523,659,784,1047],miss:[392,330]};
 const level=(v,fallback)=>Number.isFinite(v)?Math.round(Math.min(100,Math.max(0,v))):fallback;
 const mix={enabled:read('sound',false)===true,
  effects:level(read('effects',80),80),music:level(read('music',30),30)};
 let ctx,bus,track,musicGain,started=false,pending=false,failed=false,duckTimer,notice='';
 let pageActive=true;
 const audible=()=>mix.enabled&&(mix.effects>0||mix.music>0);
 function status(value){notice=value;report()}
 function ready(){
  try{
   if(!ctx){
    ctx=new AudioContext();
    bus=ctx.createGain();bus.connect(ctx.destination)
   }
   if(ctx.state!=='running')ctx.resume().catch(()=>status('Tap to resume audio.'));
   return true
  }catch{status('Audio is unavailable in this browser.');return false}
 }
 function ramp(node,to,seconds=.025){
  const t=ctx.currentTime;
  node.gain.cancelScheduledValues(t);node.gain.setTargetAtTime(to,t,seconds)
 }
 function fadeMusic(scale=1){
  if(musicGain)ramp(musicGain,mix.enabled?scale*mix.music/100:0,scale===1 ? .09:.012)
 }
 function sync(){
  if(!started||!audible()||document.hidden||!pageActive){
   track?.pause();if(bus)ramp(bus,0);return
  }
  if(!ready())return;
  ramp(bus,1);
  if(!mix.music){track?.pause();status('Music off');return}
  if(!track){
   track=new Audio();track.loop=true;track.preload='none';
   musicGain=ctx.createGain();musicGain.gain.value=0;
   ctx.createMediaElementSource(track).connect(musicGain).connect(bus);
   track.addEventListener('playing',()=>{failed=false;status('Playing')});
   track.addEventListener('waiting',()=>status('Loading music…'));
   track.src='/play/airport-lounge.mp3'
  }
  fadeMusic();
  if(!track.paused||pending)return;
  if(failed){track.load();failed=false}
  pending=true;status('Loading music…');
  track.play().catch(err=>{
   if(err.name==='AbortError')return;
   failed=true;status('Music unavailable')
  }).finally(()=>{pending=false;if(!failed&&track.paused&&mix.enabled&&mix.music&&!document.hidden)sync()})
 }
 function start(){started=true;sync()}
 function set(key,value){
  if(key==='enabled'){
   mix.enabled=value;
   if(value&&!mix.music&&!mix.effects){mix.effects=80;save('effects',80)}
  }else{
   mix[key]=level(value,mix[key]);
  }
  save(key==='enabled'?'sound':key,mix[key]);start();report()
 }
 function tone(cue='tap',sample=false,delay=0,volume=mix.effects){
  if(!pageActive||document.hidden||volume<=0||(!sample&&(!mix.enabled||!mix.effects))||!ready())return;
  if(!sample&&!started)start();
  const year=cue==='year',peak=(year ? .09:.16)*volume/100;
  if(sample&&musicGain){
   clearTimeout(duckTimer);fadeMusic(0);
   duckTimer=setTimeout(()=>fadeMusic(),delay*1000+680)
  }else if(musicGain){
   clearTimeout(duckTimer);fadeMusic(cue==='hit'||cue==='perfect' ? .44:year ? .58:.78);
   duckTimer=setTimeout(()=>fadeMusic(),100+cues[cue].length*85)
  }
  cues[cue].forEach((f,i)=>{
   const at=ctx.currentTime+delay+i*.085,osc=ctx.createOscillator(),vol=ctx.createGain();
   osc.frequency.value=f;
   vol.gain.setValueAtTime(.0001,at);
   vol.gain.exponentialRampToValueAtTime(peak,at+.007);
   vol.gain.exponentialRampToValueAtTime(.0001,at+(year ? .12:.22));
   osc.connect(vol).connect(sample?ctx.destination:bus);
   osc.start(at);osc.stop(at+.24)
  })
 }
 document.addEventListener('visibilitychange',()=>{if(started)sync()});
 window.addEventListener('pagehide',()=>{pageActive=false;track?.pause()});
 window.addEventListener('pageshow',e=>{pageActive=true;if(e.persisted&&started)sync()});
 return {mix,set,start,tone,audible,get notice(){return notice},get failed(){return failed}}
}
if(typeof module!=='undefined')module.exports=createGameAudio;
