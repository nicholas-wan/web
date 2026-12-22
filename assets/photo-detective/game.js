'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const app=$('#app'),topbar=$('#top'), modal=$('#window'), param=new URLSearchParams(location.search);
const direct=param.get('mode');
const ICON={
 music:'M9 18V5l12-2v13M9 9l12-2M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 search:'M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Z',
 arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',right:'m9 5 7 7-7 7',close:'M6 6l12 12M6 18 18 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3v.1',
 stats:'M4 20V9h4v11zm6 0V4h4v16zm6 0v-8h4v8z',
 sound:'M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14',
 mute:'M11 4 5 9H2v6h3l6 5zM16 9l6 6m-6 0 6-6',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
 both:'M7 3H3v4m14-4h4v4M3 17v4h4m10 0h4v-4M6 12h2m8 0h2M12 6v2m0 8v2M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 pin:'M19.5 10C19.5 15 12 22 12 22S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 pair:'M2 5h8v14H2zM14 5h8v14h-8zM5 15l2-2 3 3m4-1 3-4 5 6',
 again:'M4 4v6h6m-6 0a8.5 8.5 0 1 1 1 7',
 zoom:'M16.5 16.5 22 22M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM7.5 10.5h6m-3-3v6',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',tick:'m4 12 5 5L20 6',
 trophy:'M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 8 6 8m10-8h4q0 8-6 8m-4 2v6m-5 0h10',
 cal:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M9 15l2 2 4-4',
 spark:'M12 2q1.5 8.5 10 10-8.5 1.5-10 10Q10.5 13.5 2 12 10.5 10.5 12 2Z',
 hint:'M8 16c0-3-3-3-3-8a7 7 0 0 1 14 0c0 5-3 5-3 8ZM9.5 20h5',
 share:'M8 8l4-5 4 5m-4-5v12M6 11H4v10h16V11h-2',
 out:'M5 19 19 5M7 5h12v12',
 shuffle:'M3 6h2c6 0 7 12 13 12h3m-4-4 4 4-4 4M3 18h2c2 0 3-1 5-4m4-5c1-2 3-3 4-3h3m-4-4 4 4-4 4',
 book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 flame:'M12 22a8 8 0 0 1-6-13q0 4 3 4Q8 7 14 2q0 4 4 8a7 7 0 0 1-6 12Z',
 pause:'M8 5v14M16 5v14',
 home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z'
};
const I=(k,s=20)=>`<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${ICON[k]}"/></svg>`;
const B=(action,content,cls='',label='',args='')=>`<button data-act="${action}" class="${cls}" ${label?'aria-label="'+label+'" title="'+label+'"':''} ${args}>${content}</button>`;
const get=id=>cardIndex.get(id),num=n=>n.toLocaleString('en-US'),pad=n=>String(n).padStart(2,'0');
const coverCard=id=>get(id)||get(library.backups[id]);
const modes={
 both:['Where & when','both',767,'Drop a pin and guess the year. Each part is worth 500 points.'],
 where:['Where is it?','pin',186,'Place your pin as close to the scene as you can.'],
 age:['How long ago?','clock',526,'Choose the year the photo was taken. Open Trip clues for a free look at the destinations in each year.'],
 first:['Which came first?','pair',848,'Choose the older of two photographs.'],
};
const photo=(card,cls='',thumb=false,alt=card.description||'Travel photograph',sizes='')=>`<img draggable="false"${sizes&&card.srcset?' srcset="'+card.srcset+'" sizes="'+sizes+'"':''} class="${cls}" src="${thumb?card.thumb:card.src}" alt="${alt}" style="--focus:${card.id===5?'top':card.id===507?'50% 84%':card.id===629?'50% 72%':'center'}">`;
const playIcon='<svg aria-hidden="true" class="playIcon" width="22" height="22" viewBox="0 0 24 24"><path fill="currentColor" d="M6 4Q6 1 9 3L22 11Q23.5 12 22 13L9 21Q6 23 6 20Z"/></svg>';
const glyph=`<svg class="emblem" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M20 38S6 24.5 6 16a14 14 0 0 1 28 0C34 24.5 20 38 20 38" fill="currentColor"/><circle cx="20" cy="16.5" r="9.7" fill="#111e2b"/><g stroke="currentColor" stroke-width="1.5">${Array.from({length:6},(_,i)=>`<path d="M20 7l4 12" transform="rotate(${60*i} 20 16.5)"/>`).join('')}</g></svg>`;
const storeKey='PD.v1';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(storeKey+k))??f}catch{return f}};
const save=(k,v)=>{try{localStorage.setItem(storeKey+k,JSON.stringify(v))}catch{}};
const store=()=>read('stats',{plays:0,best:0,daily:{},by:{},streak:0,day:''});
const day=()=>Deal.day(), displayDay=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const streak=s=>s.day&&Math.abs(Date.parse(day())-Date.parse(s.day))<=86400000?s.streak:0;
let session=null, toastTimer;
const lowMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
function scoreDigits(total){return `<span class="srOnly">${num(total)}</span><strong class="digits" aria-hidden="true">${num(total)}</strong>`}
function countScore(from,to){
 const display=$('.digits');
 if(!display||lowMotion.matches||from>=to)return;
 const start=performance.now();
 const tick=now=>{
  if(!display.isConnected)return;
  const t=lowMotion.matches?1:Math.min(1,Math.max(0,(now-start)/500));
  display.textContent=num(Math.round(from+(to-from)*(1-Math.pow(1-t,3))));
  if(t<1)requestAnimationFrame(tick)
 };
 tick(start)
}
const freshState=()=>({mark:null,year:null,choice:null,help:false,zoom:1,pan:[0,0],submitted:false});
let state=freshState();
const dialog=(content,type='')=>{modal.className=type;modal.innerHTML=B('close',I('close'),'icon dismiss','Close')+content;modal.showModal()};
function toast(text){const t=$('#toast');t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,2800)}
const gameAudio=createGameAudio({read,save,report:renderSound});
const chime=gameAudio.tone;
function renderSound(){
 const on=gameAudio.audible(),icon=I(on?'sound':'mute');
 for(const control of $$('[data-act=sound]')){
  control.innerHTML=icon+(control.closest('.actions')?'Sound & music':'');
  control.title='Sound & music · '+(on?'On':'Off');
  control.setAttribute('aria-label',control.title)
 }
 const toggle=$('[data-act=master]');if(!toggle)return;
 toggle.setAttribute('aria-checked',String(on));
 toggle.innerHTML=icon+'<b>Game audio</b><span>'+(on?'On':'Off')+'</span><i></i>';
 for(const el of $$('.mixer input')){
  const key=el.dataset.channel;
  el.value=gameAudio.mix[key];el.setAttribute('aria-valuetext',el.value+' percent');
  el.style.setProperty('--value',el.value+'%');
  $('#out-'+key).textContent=el.value+'%'
 }
 $('.trackCredit').classList.toggle('sounding',on&&gameAudio.notice==='Playing');
 $('.musicState').textContent=on?(gameAudio.notice||'Ready'):'Muted';
 $('[data-act=sample]').disabled=!gameAudio.mix.effects;
 $('[data-act=retryMusic]').hidden=!gameAudio.failed||!on;
}
function soundPanel(){
 const slider=(channel,label,symbol)=>`<div class="channel">
  <label for="mix-${channel}">${I(symbol,18)}${label}<output id="out-${channel}" for="mix-${channel}"></output></label>
  <input type="range" id="mix-${channel}" data-channel="${channel}" min="0" max="100" step="1" aria-label="${label}">
 </div>`;
 dialog(`<div class="eyebrow">Photo Detective</div><h2>Sound &amp; music</h2>
 ${B('master','','master','Game audio','role="switch"')}
 ${slider('effects','Game effects','spark')}${slider('music','Music','music')}
 <div class="trackCredit">
  <span class="recordArt" aria-hidden="true"></span>
  <div><div class="trackLine"><a href="https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100806" target="_blank" rel="noopener">Airport Lounge ${I('out',13)}</a></div>
  <div>Kevin MacLeod · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></div>
  <small><span class="musicState" role="status"></span> · MP3 re-encoded</small></div>
 </div>
 <button data-act="retryMusic" hidden>Retry music</button>
 <div class="mixFoot">${B('sample',playIcon+'Test chime','testSound')}${B('close','Done','gold')}</div>`,'mixer');
 renderSound();
 for(const el of $$('.mixer input')){
  el.oninput=()=>gameAudio.set(el.dataset.channel,Number(el.value));
  el.onchange=()=>{if(el.dataset.channel==='effects')chime('hit')}
 }
 if(gameAudio.audible()&&navigator.userActivation?.isActive)gameAudio.start()
}
function header(){
 topbar.innerHTML=`<div class="nav wrap">${!session?`<a class="return" href="/travel#travel-games">${I('back',17)} Travel journals</a>`:B('home',I('back',17)+'<span>Games</span>','return','Game menu')}
 <div class="wordmark">${glyph}<b>${session?'Photo Detective':'Travel games'}</b></div>
 <div class="tools">${B('sound',I(gameAudio.audible()?'sound':'mute'),'icon','Sound & music · '+(gameAudio.audible()?'On':'Off'))}${B('stats',I('stats'),'icon','My stats')}${B('help',I('help'),'icon','How to play')}</div>${session?B('options',I('pause',22),'icon options','Game options'):''}</div>`;
}
function options(){
 dialog(`<div class="eyebrow">Photo Detective · Round ${session.index+1} of 5</div>
 <h2>Game options</h2><div class="actions">
 ${B('sound',I(gameAudio.audible()?'sound':'mute')+'Sound & music')}
 ${B('help',I('help')+'How to play')}
 ${B('stats',I('stats')+'My stats')}</div>
 ${B('close',playIcon+'Resume game','gold full')}`,'optionsPanel')
}
function stamp(){return `<svg viewBox="0 0 120 120" class="seal" aria-hidden="true"><defs><path id="stamp" d="M17,60a43,43 0 1,1 86,0a43,43 0 1,1-86,0"/></defs><circle cx="60" cy="60" r="57" stroke-width="2.5"/><circle cx="60" cy="60" r="53" stroke-dasharray="1 3"/><circle cx="60" cy="60" r="37" stroke-width="1.5"/><text textLength="265" fill="currentColor" stroke="none"><textPath href="#stamp" textLength="268">PHOTO DETECTIVE ✦ WORLD TOUR ✦ </textPath></text><path d="m59 28 5 23 19-10-11 17 20 3-23 4 11 16-17-11-5 22-3-23-16 10 10-16-21-5 22-3-10-17 15 12Z" fill="currentColor"/><circle cx="60" cy="60" r="4" fill="#183136" stroke-width="2"/></svg>`}
const menuPhoto=(id,print=false)=>photo(coverCard(id),'',true,'',print?
 '(max-width:700px) 30vw, min(36vw, 44svh, 440px)':
 '(max-width:850px) max(45vw, 220px), min(26vw, 360px)');
function cover(){
 return `<div class="fan" aria-hidden="true"><svg class="path" viewBox="0 0 620 460"><path fill="none" stroke="#f4dfb5" stroke-width="1.6" stroke-dasharray="6 7" d="M-138 282Q29 390 77 165C111-32 435-17 560 46C694 114 605 204 543 125C473 26 685 47 741 103"/><path fill="#ffe1a3" d="M605 60l-23-27 5-2 35 28 22-1q18 3 0 8l-24 2-29 25-6-2 18-24-15-1-11 5-4-2 6-8-6-10 4-1 11 8z" transform="rotate(13,610,60) scale(.97)"/></svg>
 <div class="print rear">${menuPhoto(631,true)}</div><div class="print west">${menuPhoto(92,true)}</div><div class="print main">${menuPhoto(877,true)}<div class="print-caption"><span>TRAVEL JOURNALS</span><b>NW</b></div></div>${stamp()}</div>`;
}
const prompts={both:'Place and year',where:'Drop a pin',age:'Guess the year',first:'Older photo'};
function modeTile(k,[label,ic,id],best){
 const detail=prompts[k];
 const record=best==null?'':`<span class="tileRecord" aria-hidden="true">${I('trophy',14)}${num(best)}</span>`;
 const icon=I(ic,22);
 return B('mode',menuPhoto(id)+'<span class="shade"></span><span class="modeicon">'+icon+'</span>'+record+'<span class="tile-title">'+label+'</span><span class="tile-sub">'+detail+'</span><span class="playDot">'+playIcon+'</span>','tile',label,'data-mode="'+k+'" aria-description="'+detail+(best==null?'':'. Best '+num(best)+' out of 5,000')+'"')
}
function home(){
 dealSerial++;session=null;state=freshState();header();document.body.className='lobby';const s=store(),d=day(),done=s.daily[d]!=null;
 app.innerHTML=`<div class="wrap lounge"><section class="poster"><div class="terrain" aria-hidden="true"></div><div class="titles"><div class="edition"><span></span> TRAVEL JOURNALS <i></i> ${firstYear} — ${lastYear}</div>
 <h1>Photo<br><em>Detective</em></h1>
 <p>Find the place. Guess the year.</p><div class="launch">
 ${B('daily',(done?I('again',22):playIcon)+'<span>'+(done?'Replay daily':'Daily challenge')+'<small>'+(done?'Score '+num(s.daily[d]):displayDay(d).slice(0,-5)+' · 5 rounds')+'<span class="dailyMode"> · Where &amp; when</span></small></span><span class="dailyMode">'+I('arrow',21)+'</span>','gold',done?'Replay daily':'Daily challenge','aria-description="5 Where and when rounds"')}
 ${B('random',I('shuffle',22)+'<span>Quick play<small>5 × Where &amp; when</small></span>','ghost quick','Quick play — 5 shuffled Where & when rounds')}</div>
 <div class="tally">${I('flame',19)} ${streak(s)?streak(s)+' day streak':'Start a streak'} <i></i> ${I('trophy',19)} Best ${num(s.best)} <span>/ 5,000</span></div></div>
 ${cover()}</section>
 <div class="section-title"><h2><span class="deskModes">Choose a mode</span><span class="dailyMode">Quick play</span></h2><span>${I('shuffle',16)} 5 shuffled rounds</span></div>
 <div class="tiles">${Object.entries(modes).map(([k,v])=>modeTile(k,v,s.by[k])).join('')}</div>
 <footer class="micro"><span>${glyph} Nicholas Wan</span><span>${deck.length} photographs &nbsp; / &nbsp; ${library.counts.places} places</span></footer></div>`;
 window.scrollTo(0,0);follow('[data-act=daily]')
}
function info(){
 dialog(`<div class="eyebrow">Field guide</div><h2>How to play</h2>
 <p>Play today’s five-photo challenge or start a shuffled practice game. The daily set changes at midnight in Singapore.</p>
 <div class="guide">${Object.values(modes).map(([title,key,id,copy])=>`<div>${I(key)}<div><b>${title}</b><p>${copy}</p></div></div>`).join('')}</div>
 <p>Each round is worth 1,000 points. Tap the map or use Find a place. Zoom in to see named stops. Locations use the featured city or landmark, so pins are approximate. A pin within 75 km of the featured place earns full map points. After that the score falls with distance. Only the exact year earns date points. A hint deducts 100 after the scores are added, leaving a maximum of 900. Reopening it is free. Your score for a round can’t fall below zero.</p>
 <p>Choose from three years in the travel journals. A hint rules out one incorrect year. Open Trip notes after a guess to read the story behind the photo. Quick play shuffles five rounds. Only your first daily finish counts towards the streak.</p>${B('close','Got it','gold full')}`)
}
function stats(){
 let s=store();dialog(`<div class="eyebrow">Personal log</div><h2>My stats</h2><div class="numbers">${[[s.plays,'Games'],[num(s.best),'Best score'],[streak(s),'Day streak']].map(([n,l])=>`<div><b>${n}</b>${l}</div>`).join('')}</div>
 <h3>Best by mode</h3><div class="board">${Object.entries(modes).map(([k,[label,ic]])=>`<div>${I(ic)} ${label}<strong>${s.by[k]==null?'—':num(s.by[k])}</strong></div>`).join('')}</div><p>Saved in this browser. Only the first daily finish counts.</p>${B('close','Done','gold full')}`)
}
let dealSerial=0,keyboard=false;
document.addEventListener('keydown',()=>keyboard=true,true);
document.addEventListener('pointerdown',()=>keyboard=false,true);
function follow(selector){
 if(keyboard)$(selector)?.focus({preventScroll:true});
}
function announce(text){$('#status').textContent=text}
function enableGuess(label){
 const button=$('[data-act=submit]');
 if(!button||(!button.disabled&&button.textContent===label))return;
 button.disabled=false;button.innerHTML=I('tick',20)+label;
 button.classList.add('ready')
}
async function begin(mode,daily=false,shared=null){
 if(!Deal.valid.includes(mode))return;
 const serial=++dealSerial;
 if(modal.open)modal.close();
 const code=shared||(daily?day():Math.random().toString(36).slice(2,10)+Date.now().toString(36));
 let recent=read('recent',[]),hands;
 if(shared&&Array.isArray(shared)){
   hands=shared.map(group=>group.map(get));
 }else hands=Deal.make(deck,mode,code,daily?[]:recent);
 if(daily&&!shared){
   const i=hands.findIndex(g=>g[0].scene);
   if(i>0)hands.unshift(hands.splice(i,1)[0]);
 }
 try{await hydrate(hands.flat())}catch{
  if(serial===dealSerial){if(!session)home();toast('Couldn’t open a journal. Please try again.')}return false
 }
 if(serial!==dealSerial)return false;
 if(!daily&&!shared)save('recent',[...recent,...hands.flat().map(x=>x.id)].slice(-18));
 session={mode,daily,code,hands,years:Deal.yearsFor(deck,mode),index:0,answers:[],total:0,shared:!!shared};
 if(hasTime()){
  session.dates=Deal.dateChoices(session.years,hands.flat());

 }
 header();document.body.className='playing';startRound();return true
}
const current=()=>session.hands[session.index];
const hasMap=()=>['both','where'].includes(session.mode);
const hasTime=()=>['both','age'].includes(session.mode);
function startRound(){
 state=freshState();state.dates=session.dates?.[session.index];render();window.scrollTo(0,0);
 announce('Round '+(session.index+1)+' of 5. '+modes[session.mode][0]);
 follow(hasMap()?'.sea':hasTime()?'.yearKey':'[data-act=pick]');
 for(const next of session.hands[session.index+1]||[]){const preload=new Image();preload.fetchPriority='low';preload.src=next.src}
}
function progress(s){
 return s.hands.map((_,i)=>{
  const result=s.answers[i]?.res;
  const step=result?(result.points===1000?'perfect':result.points===0?'miss':'past'):i===s.index?'on':'';
  const icon=result?I(step==='perfect'?'spark':step==='miss'?'close':'tick',14):i+1;
  return `<i class="${step}">${icon}</i>`
 }).join('')
}
function hud(){
 const s=session;
 return `<div class="hud${s.mode==='age'?' yearHud':''}"><div class="modeName"><span class="signal">${I(s.daily?'cal':modes[s.mode][1])}</span><div><small>${s.daily?'Daily · '+displayDay(s.code):s.shared?'Friend challenge':'Practice'}</small><b>${modes[s.mode][0]}</b></div></div>
 <div class="roundTrack"><small><span class="playKind">${s.daily?'Daily':s.shared?'Shared':'Practice'} · </span><span class="roundText">Round </span>${s.index+1}<span class="roundText"> of </span><span class="shortOf">/</span>5</small><div aria-hidden="true">${progress(s)}</div></div>
 <div class="score${state.submitted?' banked':''}">${I('trophy')}<div><small>Score</small><b>${scoreDigits(s.total)} <span class="scoreMax">/ 5,000</span></b></div></div></div>`;
}
function stake(){return `<span class="stake">${session.mode==='both'?'500':'1,000'} pts</span>`}
// Build the reference once from the small draw table. No photo fetch or current hand needed.
function indexTrips(sets){
 const byYear=new Map();
 for(const [slug,,year] of sets){
  if(!year)continue;
  if(!byYear.has(year))byYear.set(year,new Set());
  byYear.get(year).add(library.tripNames[slug]);
 }
 return new Map([...byYear].map(([year,names])=>[year,[...names].join(' · ')]))
}
const tripsByYear=indexTrips(library.sets);
// Optional calendar context is available only in the year game. Showing
// destinations in a map round would give away the location.
function logBook(){
 if(session.mode!=='age')return;
 const years=state.options||state.dates.choices;
 dialog(`<div class="eyebrow">Trip clues · Free</div><h2>Where I went</h2>
 <p>Tap a year to select it. You can change your guess after another look at the photo.</p>
 <div class="itinerary">${years.map(year=>B('useYear',
  `<b>${year}</b><span>${tripsByYear.get(year)||'Travel journal'}<small>${(library.guide[year]?.months||[]).join(' · ')}</small></span>${I(state.year===year?'tick':'right',18)}`,
  '','',`data-year="${year}" aria-pressed="${state.year===year}"`)).join('')}</div>`,'logBook')
}
function hintControl(cls='glass'){
 return B('clue',I('hint',18)+' Hint <span>−100 pts</span>',cls,'','aria-expanded="false" aria-controls="clueText"')
}
function yearDistance(y){
 const ago=Number(day().slice(0,4))-y;
 if(ago<0)return 'In '+(-ago)+(ago===-1?' year':' years');
 return ago===0?'This year':ago===1?'Last year':ago+' years ago'
}
function yearBox(){
 const solo=session.mode==='age';
 const years=state.dates.choices;
 return `<div class="yearBox directYears">
 <div class="line yearTitle"><b>${solo?'When was this taken?':'Pick a year'}</b>${stake()}</div>
 <div class="yearPicks" role="radiogroup" aria-label="Year of the photograph" style="--choices:${years.length}">
 ${years.map(y=>`<label class="yearPick"><input class="yearKey" type="radio" name="year" value="${y}"><b>${y}</b>${solo?`<small>${yearDistance(y)}</small>`:''}<i>${I('tick',14)}</i></label>`).join('')}</div>
 <output id="ago" class="srOnly" aria-live="polite"></output>
 ${solo?`<div class="dateTools">${B('log',I('book',17)+'Trip clues <span>Free</span>','tripClues')}${hintControl('dateHint')}</div>`:''}</div>`
}
function photoStage(c,viewonly=false){
 return `<div class="photoStage" data-id="${c.id}" style="--scene:url(${c.thumb})">${photo(c,'main-photo')}<div class="photoTool">${B('expand',I('expand',18),'glass','Inspect photograph','data-id="'+c.id+'"')}</div>
 ${viewonly||session.mode==='age'?'':`<div class="clue">${hintControl()}</div>`}</div>`;
}
function mapBox(answer=false){
 return `<div class="mapZone"><div class="sea" tabindex="0" role="application" aria-label="${answer?'Your pin and the photo location. Use plus and minus to zoom.':'World map. Use arrow keys to move your pin. Hold Shift for smaller steps.'}"><div class="planet"><div class="ground"></div><div class="lettering" aria-hidden="true"></div><div class="pins"></div></div></div>
 <div class="mapBar">${answer?'':'<div class="mapPrompt"><b>'+I('pin',18)+'Drop a pin '+stake()+'</b>'+B('refine','<span class="coord"></span><span>'+I('zoom',15)+' Zoom to pin</span>','refine','','hidden')+'</div>'}
 ${B('bigMap',I('expand',16),'glass bigMap','Enlarge map')}<div class="zoom">${B('in',I('plus',17),'','Zoom map in')}${B('out',I('minus',17),'','Zoom map out')}${B('origin',I('both',17),'','Reset map')}</div></div>${answer?'<div class="legend"><i></i> Your pin <i></i> Actual</div>':'<div class="mapTip"><span class="radiusText">Full points within 75 km</span>'+B('findPlace',I('search',16)+' Find a place','findKey')+'</div>'}</div>`
}
function single(){
 const mode=session.mode,c=current()[0];
 return photoStage(c)+`<div class="rail ${mode}"><div id="clueText" hidden class="hinttext"></div>${hasMap()?mapBox():''}
 ${hasTime()?yearBox():''}${B('submit','','gold full','','disabled')}</div>`
}
function choiceStage(items){
 return `<div class="choiceStage"><div class="choiceHeading"><h2>Which came first?</h2><p>Tap the older photo.</p></div><div class="picks pair">${items.map((c,i)=>`<div class="pick" style="--scene:url(${c.thumb})" data-id="${c.id}">${B('pick',photo(c)+'<span class="rank">'+String.fromCharCode(65+i)+'</span>','card','Select photo '+(i+1),'aria-pressed="false" data-id="'+c.id+'"')}${B('expand',I('expand',17),'glass','Inspect photo '+(i+1),'data-id="'+c.id+'"')}</div>`).join('')}</div>
 <div class="choiceFoot"><span class="choiceNote" role="status">A or B?</span>${B('submit',I('pair',19)+'Pick a photo','gold','','disabled')}</div></div>`;
}
function render(){
 const mode=session.mode;
 app.innerHTML=`<div class="wrap playarea">${hud()}<div class="arena ${mode}">${mode==='first'?choiceStage(current()):single()}</div></div>`;
 if(hasMap())bindMap();
 if(mode!=='first')updatePrompt()
}
function updatePrompt(){
 const needPlace=hasMap()&&!state.mark,needYear=hasTime()&&!state.year;
 if(!needPlace&&!needYear){enableGuess(state.dates?'Lock in '+state.year:'Lock in guess');return}
 $('[data-act=submit]').innerHTML=I(needPlace?'pin':'clock',18)+(needPlace?needYear?'Drop a pin & pick a year':'Drop a pin':'Pick a year')
}
function yearUpdate(y){
 if(!(state.options||state.dates?.choices||session.years).includes(y)||state.submitted)return;
 const was=state.year;state.year=y;
 for(const el of $$('.yearKey'))el.checked=Number(el.value)===y;
 $('#ago').textContent=y+' selected';
 if(y!==was)chime('year');
 updatePrompt()
}
const mapStops=[...library.atlas,...library.landmarks];
// Search the public map index only. Results never depend on the photo or the trip.
const cleanName=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('&amp;','&').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// Fixed aliases return the same stops in every round.
const placeAliases={
 'Ivory Coast':"Cote d'Ivoire",
 USA:'United States of America US',UK:'United Kingdom Britain England', 'New York City':'NYC Manhattan Times Square Central Park Brooklyn Statue of Liberty',
 Fujiyoshida:'Mount Fuji Mt Fuji Fujisan Chureito Pagoda Arakurayama Sengen Park',
 Fujikawaguchiko:'Mount Fuji Mt Fuji Fujisan Lake Kawaguchi Kawaguchiko Fuji Five Lakes',
 Sydney:'Sydney Opera House Harbour Bridge', Dujiangyan:'Panda Valley', Chengdu:'Panda Base',
 'The Pinnacles':'Pinnacles Desert Nambung', 'Twelve Apostles':'12 Apostles', 'Nami Island':'Namiseom',
 Uji:'Nintendo Museum', Paris:'Eiffel Tower Louvre Notre Dame',
 'San Francisco':'Golden Gate Bridge Alcatraz', 'Las Vegas':'Vegas Strip', 'Los Angeles':'Hollywood LA',
 Tokyo:'Shibuya Ueno Asakusa Tokyo Tower', Kyoto:'Arashiyama Fushimi Inari',
 'Washington, D.C.':'Washington DC White House Capitol Smithsonian', 'Silicon Valley':'Bay Area',
 Zhangjiajie:'Wulingyuan Tianzi Mountain', Seoul:'Gyeongbokgung', Cologne:'Köln Koln',
 'Rottnest Island':'Rottnest Wadjemup', 'Lake Titisee':'Black Forest'
};
function placeIndex(){
 const list=[];
 for(const [places,stop] of [[mapStops,true],[library.countries,false]]){
  for(const [name,lat,lng] of places){
   const alias=placeAliases[name]||'';
   list.push({id:list.length,name,key:cleanName(name+' '+alias),base:cleanName(name),stop,loc:[lat,lng]})
  }
 }
 return list
}
const gazetteer=placeIndex();
function placeResults(input){
 const q=cleanName(input);
 return gazetteer.filter(row=>row.key.includes(q))
   .sort((a,b)=>Number(b.base===q)-Number(a.base===q)||Number(b.base.startsWith(q))-Number(a.base.startsWith(q))||Number(b.base.includes(q))-Number(a.base.includes(q))||a.key.localeCompare(b.key))
}
function searchMap(){
 const content=`<div class="eyebrow">World map</div><h2>Find a place</h2>
 <p>Search for a country, landmark or stop. Choose a result to place your pin.</p>
 <label class="findField">${I('search')}<input type="search" aria-label="Search places" placeholder="Search places" autocomplete="off" enterkeyhint="search"></label>
 <div class="srOnly" role="status" id="searchStatus"></div><div class="placeList"></div>`;
 if(modal.open&&$('.mapDesk')){
  $('.mapDesk').hidden=true;
  modal.className='findMap';
  modal.insertAdjacentHTML('beforeend',`<section class="mapResults">${content}${B('backMap',I('back',18)+'Back to map','backMap')}</section>`)
 }else dialog(content,'findMap');
 const input=$('.findField input'),results=$('.placeList');
 function show(){
  const matches=placeResults(input.value),q=cleanName(input.value);
  results.innerHTML=matches.map(row=>B('pinPlace',I(row.stop?'pin':'both',18)+`<span>${row.name}</span><small>${q&&!row.base.includes(q)&&row.stop?'Nearby':row.stop?'Stop':'Country'}</small>`,'','',`data-id="${row.id}"`)).join('')||'<p>No match in this atlas. Try a country or close the list and place the pin on the map.</p>';
  results.scrollTop=0;$('#searchStatus').textContent=matches.length+' matching places'
 }
 input.oninput=show;
 input.onkeydown=e=>{if(['ArrowDown','Enter'].includes(e.key)&&!e.isComposing){e.preventDefault();results.querySelector('button')?.focus()}};
 results.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  const el=e.target.closest('button');
  (e.key==='ArrowDown'?el.nextElementSibling:el.previousElementSibling||input)?.focus()
 };
 show();input.focus()
}
function backToMap(){
 $('.mapResults').remove();modal.className='mapModal';$('.mapDesk').hidden=false;
 project();$('.sea').focus()
}
function placePin(row){
 if($('.mapResults'))backToMap();else modal.close();
 state.mark=[...row.loc];state.zoom=row.stop?16:6;framePin();pins(current()[0]);
 chime();follow('.sea')
}
function pinLabel(ptr){
 let nearest='',distance=181;
 for(const [name,lat,lng] of mapStops){
  const d=km(ptr,[lat,lng]);
  if(d<distance){distance=d;nearest=name}
 }
 const [lat,lng]=ptr;
 return nearest?'Near '+nearest:Math.abs(lat).toFixed(1)+'°'+(lat<0?'S':'N')+' '+Math.abs(lng).toFixed(1)+'°'+(lng<0?'W':'E')
}
// Project an actual 75 km small circle on the globe. Avoid a wraparound
// polygon at the antimeridian, where the ring would span the map seam.
function targetZone([lat,lng]){
 const r=Math.PI/180,d=75/6371,l=lat*r;
 if(Math.abs(lat)+d/r>=90)return '';
 const points=[];
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24;
  const y=Math.asin(Math.sin(l)*Math.cos(d)+Math.cos(l)*Math.sin(d)*Math.cos(a));
  const x=lng+Math.atan2(Math.sin(a)*Math.sin(d)*Math.cos(l),Math.cos(d)-Math.sin(l)*Math.sin(y))/r;
  if(Math.abs(x)>180)return '';
  points.push(xy([y/r,x]).map(v=>v.toFixed(3)).join(','))
 }
 return `<svg aria-hidden="true" viewBox="0 0 1200 624" class="radius"><polygon points="${points.join(' ')}"/></svg>`
}
function showRadius(){
 const el=$('.radius'),tip=$('.radiusText');
 if(!tip)return;
 const visible=!!el&&state.zoom>=7;
 if(el){
  el.classList.toggle('visible',visible);
  if(visible){
   const scale=1200/($('.planet').offsetWidth*state.zoom);
   el.setAttribute('stroke-width',1.6*scale);
   el.setAttribute('stroke-dasharray',`${3.6*scale} ${2.2*scale}`)
  }
 }
 tip.textContent=visible?'75 km ring · Full points':'Full points within 75 km'
}
function pins(c){
 const ptr=state.mark;const host=$('.pins');if(!host||!ptr)return;
 const [x,y]=xy(ptr),[a,b]=xy(c.loc);
 host.innerHTML=`<span class="flag" style="${coord([x,y])}">${I('pin',32)}</span>`;
 if(state.submitted){
  const trail=Deal.route(ptr,c.loc).map(line=>line.map(xy));
  if(km(ptr,c.loc)===0){
   host.classList.add('exactHit');
   $('.legend').innerHTML='<i class="bullseye"></i> Same spot';
   $('.sea').setAttribute('aria-label','Your pin and the photo are at the same spot. Use plus and minus to zoom.')
  }
  state.path=trail.flat();
  const route=trail.map(line=>'M'+line.map(([xx,yy])=>xx.toFixed(3)+' '+yy.toFixed(3)).join('L')).join('');
  host.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 1200 624" class="arc" aria-hidden="true"><path d="${route}" fill="none" stroke="#ffcf56" stroke-linecap="round"/></svg><span class="actual" style="${coord([a,b])}"></span>`)
 }else{
  host.insertAdjacentHTML('afterbegin',targetZone(ptr));showRadius();
  const label=pinLabel(ptr);
  $('.coord').innerHTML=label;
  $('.refine').hidden=false;
  if($('#mapTitle'))$('#mapTitle').innerHTML=label;
  updatePrompt();drawLabels($('.planet'));announce('Pin · '+$('.coord').textContent)
 }
}
function fitRoute(){
 const path=$('.arc path'),plane=$('.planet');if(!path||!plane)return;
 const scale=1200/(plane.offsetWidth*state.zoom);
 const [u,v]=xy(state.mark),[a,b]=xy(current()[0].loc);
 plane.classList.toggle('closePins',Math.hypot(u-a,v-b)/scale<38);
 path.setAttribute('stroke-width',1.7*scale);
 path.setAttribute('stroke-dasharray',`${3*scale} ${5*scale}`)
}
function project(){
 const plane=$('.planet');if(!plane?.offsetWidth)return;
 const z=state.zoom;
 plane.parentElement.classList.toggle('worldStart',z===1&&!state.mark&&!state.submitted);
 state.pan=state.pan.map((a,i)=>{const reach=i?$('.sea').clientHeight/plane.offsetHeight:1;
 const bound=Math.max(0,(z-reach)/2);return Math.min(bound,Math.max(-bound,a))});fitRoute();
 plane.style.transform=`translate(${100*state.pan[0]}%,${100*state.pan[1]}%) scale(${z})`;
 plane.style.setProperty('--inverse',1/z);plane.style.setProperty('--magnification',z);showRadius();
 drawLabels(plane)
}
// Prioritize the journal stops when zoomed in, with the same labels for every hand.
const mapNames=(list,city=false)=>list.map(([name,lat,lon,level])=>({
 name,city,point:xy([lat,lon]),width:Math.max(30,name.replace(/&amp;/g,'&').length*8.15+11),
 minWidth:city?1550:Math.max(660,level*level*160)
}));
const atlasLabels=[...mapNames(mapStops,true),...mapNames(library.countries)];
const overviewLabels=new Set(['USA','Brazil','China','Australia','Russia','Nigeria']);
function drawLabels(plane){
 const width=plane.clientWidth*state.zoom,height=plane.clientHeight*state.zoom;
 const pins=(state.submitted?[state.mark,current()[0].loc]:[state.mark]).filter(Boolean).map(xy);
 const occupied=[],markup=[];
 const dx=width/1200,dy=height/624,viewportH=plane.parentElement.clientHeight,viewportW=plane.clientWidth;
 const cx=width/2-state.pan[0]*plane.clientWidth,cy=height/2-state.pan[1]*plane.clientHeight;
 // Name the answer at its pin. A nearby stop on its own can read as the answer.
 if(state.submitted){
  const [x,y]=pins[1],place=current()[0].place;
  const half=place.length*3.8+12,left=x*dx-half,right=x*dx+half;
  const top=y*dy+14,bottom=top+24;
  const clear=Math.abs(x*dx-cx)+half<=viewportW/2-5&&bottom<cy+viewportH/2-5&&top>cy-viewportH/2;
  const [u,v]=pins[0];
  if(clear&&!(u*dx>left-17&&u*dx<right+17&&v*dy>top-6&&v*dy<bottom+34)){
   occupied.push({left,right,top,bottom});
   markup.push(`<span class="destination" style="${coord([x,y])}">${place}</span>`)
  }
 }
 for(const {name,point,city,width:w,minWidth} of atlasLabels){
  if(city&&state.submitted&&!modal.open)continue;
  if(width<minWidth&&!overviewLabels.has(name))continue;
  const [x,y]=point;
  // Keep every word and its dot fully inside the frame, including during a drag.
  if(Math.abs(x*dx-cx)+w/2>viewportW/2-6)continue;
  const relativeY=y*dy-cy;
  if(relativeY-(city?4:10)<-viewportH/2+5||relativeY+(city?22:10)>viewportH/2-5)continue;
  const right=x*dx+w/2,left=right-w,top=y*dy+(city?5:-10),bottom=top+20;
  if(occupied.some(a=>a.left<right&&a.right>left&&a.top<bottom&&a.bottom>top-(city?7:0)))continue;
  const space=state.submitted?14:Math.max(14,width/380);
  if(pins.some(([u,v])=>u*dx>left-space&&u*dx<right+space&&v*dy>top-space&&v*dy<bottom+31))continue;
  occupied.push({left,right,top:city?top-8:top,bottom});
  markup.push(`<span class="${city?'town':'country'}" style="${coord(point)}">${name}</span>`)
 }
 const box=plane.querySelector('.lettering'),html=markup.join('');
 if(box.lastMarkup!==html){box.innerHTML=html;box.lastMarkup=html}
}
function framePin(){
 const [x,y]=xy(state.mark);state.pan=[(.5-x/1200)*state.zoom,(.5-y/624)*state.zoom];project()
}
function zoomBy(mult,focus){
 const z=state.zoom;state.zoom=mult?Math.max(1,Math.min(24,mult*z)):1;
 if(!focus&&state.mark&&state.zoom>z){
  return framePin();
 }else state.pan=state.pan.map((v,i)=>{const t=focus?.[i]||0;return t+(v-t)*state.zoom/z});
 project()
}
function focusAnswer(){
 const xs=state.path.map(p=>p[0]),ys=state.path.map(p=>p[1]);
 const x=Math.min(...xs),y=Math.min(...ys),a=Math.max(...xs),b=Math.max(...ys);
 const ratio=$('.sea').clientHeight/$('.planet').offsetHeight;
 const span=Math.max((a-x)/1200,(b-y)/(624*ratio));
 const z=state.zoom=Math.max(1,Math.min(18,.55/Math.max(span,.001)));
 state.pan=[(.5-(x+a)/2400)*z,(.5-(y+b)/1248)*z];project()
}
function enlarge(){
 const initial={zoom:state.zoom,pan:[...state.pan],mark:state.mark};
 const zone=$('.mapZone'),slot=document.createElement('div');
 slot.className='mapSlot';slot.style.height=zone.offsetHeight+'px';zone.before(slot);
 dialog(`<section class="mapDesk"><div class="line"><b>${I('pin',18)} <span id="mapTitle">${state.submitted?'The reveal':state.mark?pinLabel(state.mark):'Place your pin'}</span></b></div>${state.submitted?'':B('findPlace',I('search',18)+'Find a place','atlasSearch')}<div id="atlas"></div><div class="line"><p>Drag to pan. Pinch or use + and − to zoom. ${state.submitted?'':'Tap to move your pin.'}</p>${B('close','Done','gold')}</div></section>`,state.submitted?'mapModal resultMap':'mapModal');
 $('#atlas').append(zone);$('.sea').focus();
 const floor=$('.sea').clientHeight/$('.planet').offsetHeight;
 if(state.submitted){focusAnswer()}
 else if(state.mark&&floor>1.1&&floor>state.zoom){
  state.zoom=Math.min(4,floor*1.12);framePin()
 }else project();
 modal.addEventListener('close',()=>{slot.replaceWith(zone);
 if(zone.isConnected){
  if(initial.mark===state.mark){state.zoom=initial.zoom;state.pan=initial.pan;project()}else if(state.mark)framePin();
  $('.bigMap')?.focus({preventScroll:true})
 }},{once:true});
}
window.addEventListener('resize',()=>{if(session&&$('.planet'))project()});
const coast=fetch('/earth.svg').then(r=>r.ok?r.text():'').then(s=>s.slice(s.indexOf('<svg')).replace('<style>path{vector-effect:non-scaling-stroke}</style>','')).catch(()=>'');
// Rebase on each change of finger count. A pinch or drag must never place a pin.
function trackMap(sea,plane,onTap){
 const points=new Map();
 let start,pinching=false,moved=false;
 const measure=()=>{
  const [a,b=a]=points.values();
  return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))]
 };
 function anchor(){
  const rect=sea.getBoundingClientRect();
  start={point:measure(),z:state.zoom,pan:[...state.pan],
    centre:[rect.left+rect.width/2,rect.top+rect.height/2],size:[plane.offsetWidth,plane.offsetHeight]}
 }
 sea.onpointerdown=e=>{
  if(e.button||points.size>=2)return;
  if(!points.size)pinching=moved=false;
  sea.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);
  if(points.size===2)pinching=true;
  anchor()
 };
 sea.onpointermove=e=>{
  if(!points.has(e.pointerId))return;
  points.set(e.pointerId,[e.clientX,e.clientY]);
  const p=measure(),origin=start.point;
  if(!pinching&&!moved&&Math.hypot(p[0]-origin[0],p[1]-origin[1])<6)return;
  moved=true;
  const z=state.zoom=Math.min(24,Math.max(1,start.z*p[2]/origin[2]));
  state.pan=start.pan.map((v,i)=>{
   const anchorOffset=(origin[i]-start.centre[i])/start.size[i];
   return anchorOffset+(v-anchorOffset)*z/start.z+(p[i]-origin[i])/start.size[i]
  });
  project()
 };
 sea.onpointerup=sea.onpointercancel=sea.onlostpointercapture=e=>{
  if(!points.delete(e.pointerId))return;
  if(points.size){anchor();return}
  if(e.type==='pointerup'&&!pinching&&!moved&&Math.hypot(e.clientX-start.point[0],e.clientY-start.point[1])<6)onTap(e)
 }
}
function bindMap(){
 const sea=$('.sea'),plane=$('.planet');
 coast.then(svg=>{if(svg&&plane.isConnected){const ground=plane.querySelector('.ground');ground.innerHTML=svg;ground.style.background='none'}});
 sea.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Enter','+','-'].includes(e.key))return;
  if(state.submitted&&e.key!=='+'&&e.key!=='-')return;
  e.preventDefault();
  if(e.key==='+'||e.key==='-'){zoomBy(e.key==='+'?2:.5);return}
  const delta=(e.shiftKey ? .3 : 5)/state.zoom;
  const [lat,lng]=state.mark||[0,0],x=lng+delta*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),y=lat+delta*((e.key==='ArrowUp')-(e.key==='ArrowDown'));
  state.mark=[Math.max(-88,Math.min(88,y)),((x+540)%360)-180];pins(current()[0]);
  if(state.zoom>1)framePin()
 };
 trackMap(sea,plane,e=>{
 if(state.submitted)return;
 let box=plane.getBoundingClientRect(),x=(e.clientX-box.left)/box.width*1200,y=(e.clientY-box.top)/box.height*624;
 if(y<0||y>624){toast('Place your pin inside the map');return}
 state.mark=geo([x,y]);
 if($('.mapDesk')&&state.zoom===1){state.zoom=6;framePin()}
 pins(current()[0]);chime()
 });
 sea.addEventListener('wheel',e=>{if(e.ctrlKey||e.deltaY===0)return;e.preventDefault();let box=sea.getBoundingClientRect();zoomBy(e.deltaY>0 ? .8 : 1.25,[(e.clientX-box.left-box.width/2)/plane.offsetWidth,(e.clientY-box.top-box.height/2)/plane.offsetHeight])},{passive:false});
 project();pins(current()[0])
}
function paintChoice(){

 $$('.pick').forEach((el,i)=>{const id=+el.dataset.id;
 const selected=state.choice===id;el.classList.toggle('chosen',selected);el.querySelector('button').setAttribute('aria-pressed',selected);
 el.querySelector('.rank').innerHTML=String.fromCharCode(i+65)+(selected?I('tick',16):'')});
 enableGuess('Lock in choice');
 $('.choiceNote').textContent='Photo '+(state.choice===current()[0].id?'A':'B')+' selected';
}
const notes={
 279255855974318:'The stained glass is from the October 2022 visit inside Cologne Cathedral. The April 2024 photo shows the crowd outside.',
 110847270140889:'Bamboo and the red panda point to the October 2026 visit to Panda Valley in Dujiangyan.',
 22437235454199:'The game boxes are at the Nintendo Museum in Uji, on the 2025 Japan trip.',
 0:"This snowy lane is in Yongsan-gu, Seoul, during the December 2017 exchange visit.",
 5:"The winter coats and bare branches point to the December visit to Namsan Tower, overlooking Seoul.",
 6:"The snowy tracks are on Nami Island, near Chuncheon.",
 7:"This row of snowmen was part of the winter visit to Nami Island.",
 9:"The ski clothes are a clue to the winter stop at Elysian Gangchon Ski Resort.",
 10:"The walkway over the water is Soyanggang Skywalk in Chuncheon.",
 30:"That concrete arch belongs to Bixby Creek Bridge on the Big Sur coast.",
 38:"The enormous canopy of lights stretches over Fremont Street in Las Vegas.",
 64:"The dry hillside is in Bayview Park. Look beyond the freeway for the edge of the bay.",
 71:"Look past the houses on Bernal Heights for the Bay Bridge and the San Francisco skyline.",
 88:"Look across the rooftops from the Galeries Lafayette terrace for a tiny Eiffel Tower.",
 102:"The giant spheres at the end of the lawn are the Atomium in Brussels.",
 112:"The clock tower and carved pediment belong to the Royal Palace on Dam Square.",
 113:"Those spires belong to Cologne Cathedral, seen on the autumn visit in 2022.",
 120:"The autumn shrubs help distinguish this Cologne Cathedral visit from the return trip in spring 2024.",
 123:"The sandstone arches belong to Heidelberg’s Old Bridge over the Neckar.",
 131:"The autumn leaves frame the Rhine Falls near the Swiss border with Germany.",
 132:"Look beyond the spray at the houses on the hillside above the Rhine Falls.",
 147:"This view across the snow-covered peaks is from the summit of Mount Titlis.",
 157:"The little green train is passing the covered market in Colmar.",
 158:"The boats are moored along the Limmat in Zurich.",
 170:"Those fishermen on the jetty are bronze sculptures at Fremantle harbour.",
 176:"The arched clock entrance belongs to Fremantle station in Western Australia.",
 178:"The rainbow arch in Fremantle is made from shipping containers.",
 182:"The animal in the grass is a quokka, a clue to Rottnest Island.",
 231813608934704:'Sand and limestone spires mark the Pinnacles stop on the July 2023 trip to Western Australia.',
 233:"Those limestone spires are the Pinnacles in Western Australia.",
 247:"Look past the layers of red rock to the bend in the river at Kalbarri.",
 250:"The rust-coloured platform is Kalbarri Skywalk, suspended above the gorge.",
 265:"From Kings Park, you can see Perth across the treetops beside the Swan River.",
 274:"The towers and boats reflected in the water are at Elizabeth Quay in Perth.",
 309:"Look above the white ribs of the Oculus for One World Trade Center.",
 329:"The observation deck at Top of the Rock gives you this view across Midtown Manhattan.",
 359:"The sailboats are on the Charles River below the View Boston observation deck.",
 384:"Look beyond the boats on the Charles River for the Boston skyline.",
 411:"Both the American Falls and Horseshoe Falls are visible from this side of the gorge in Canada.",
 422:"Look closely for the lights of a tour boat below Niagara Falls.",
 438:"The sign gives this one away. Those concrete arches are in Nathan Phillips Square outside Toronto City Hall.",
 466:"The CN Tower rises behind the aircraft at Toronto’s waterfront airport.",
 493:"The white dome and broad lawn are on the west side of the US Capitol.",
 503:"That vaulted ceiling belongs to the main hall of Union Station in Washington, D.C.",
 540:"The twin red-brick turrets are part of the Klever Tor gateway in Xanten.",
 543:"This stretch of canal runs past red-brick apartments in Kleve, near the Dutch border.",
 545:"This is the spring 2024 return to Cologne Cathedral. Compare the crowd at the west entrance with the autumn photos.",
 546:"The glass station facade belongs to Cologne Hauptbahnhof, right beside the cathedral.",
 573:"The blue letters spell out the answer in Duisburg.",
 576:"The white columns belong to the theatre in Duisburg.",
 585:"The yellow facade and dome mark Flinders Street Station in Melbourne.",
 587:"The green desk lamps form rings under the skylight of the reading room in Melbourne.",
 593:"These are the Brighton Bathing Boxes on the sand beside Port Phillip Bay.",
 602:"The penguins are making their way across the sand at dusk on Phillip Island.",
 609:"These sea stacks are the Twelve Apostles on Australia’s Great Ocean Road.",
 637:"That sandy curve is Bondi Beach in Sydney. Look for the surfers in the waves.",
 646:"The three sandstone pinnacles are the Three Sisters, west of Sydney.",
 660:"The little harbour and white lighthouse are on the Wollongong coast.",
 675:"The floodlit ruins reflected in the river are Hiroshima’s Atomic Bomb Dome.",
 691:"The wooden gate with the gold lettering is Nandaimon at Todaiji in Nara.",
 727:"The rows of timber boathouses sit right on the water in Ine, on Kyoto’s northern coast.",
 732:"The narrow strip of pines across the water is the Amanohashidate sandbar.",
 740:"Beneath the rainbow is one of Shirakawa-go’s steep thatched farmhouses.",
 743:"Look for the steep thatched roofs of Shirakawa-go among the fields below.",
 766:"The maple leaves frame Mount Fuji from Arakurayama Sengen Park.",
 773:"The steam and yellow sulphur deposits mark the volcanic vents at Owakudani.",
 792:"The yellow facade is on Shamian Island in Guangzhou.",
 798:"This courtyard is part of the Cantonese Opera Museum in Guangzhou.",
 819:"The city below Baiyun Mountain is Guangzhou.",
 830:"This view over Guangzhou is from Canton Tower.",
 832:"That cabin belongs to the Bubble Tram at Canton Tower.",
 837:"The circle frames Canton Tower in Guangzhou.",
 840:"This giant panda was photographed among the bamboo at Panda Valley.",
 859:"The old tower among the lights at Taikoo Li was once used to burn paper bearing writing.",
 869:"The three amber arches belong to Desheng Gate in Dayong Ancient City.",
 875:"This panorama of peaks is from Tianzi Mountain in Zhangjiajie.",
 880:"The glass bridge spans the wooded cliffs of Zhangjiajie Grand Canyon.",
 42:'Look just behind the statue. A roller coaster runs through this replica of New York on the Las Vegas Strip.',
 39:'The sky above the canal is painted. This is the Venetian in Las Vegas.',
 92:'The beam of light comes from the top of the Eiffel Tower. Those reflections are on the Seine.',
 248281691480025:'This Apollo command module replica is at Boston’s Museum of Science.',
 767:'The red pagoda beside Mount Fuji is in Arakurayama Sengen Park.',
 507:'The Spotify Jam billboard helps date this Times Square street scene to the 2023 trip.',
 526:'The West 44th Street sign gives away the location in Times Square.',
 629:'The white sails are the Sydney Opera House, seen from across the harbour.',
 631:'Look either side of the water for Sydney’s Harbour Bridge and Opera House.',
 877:'The sandstone pillars and wooded ridges are the view from Tianzi Mountain.',
 186:'The curved white beach is Porpoise Bay on Rottnest Island, off Western Australia.',
 848:'The red pandas were photographed at Panda Valley in Dujiangyan.',
 867:'The green and gold lights trace the rooflines of 72 Wonder Tower.'
};
function timeClue(){
 const set=state.dates;
 const options=state.options=set.choices.filter(y=>y!==set.crossed);
 const excluded=state.year&&!options.includes(state.year);
 if(excluded){
  const removed=state.year;
  state.year=null;$('#ago').textContent='';
  const submit=$('[data-act=submit]');submit.disabled=true;submit.classList.remove('ready');
  updatePrompt();toast(removed+' ruled out. Pick a new year.')
 }
 for(const b of $$('.yearKey')){
  const possible=options.includes(Number(b.value));
  b.classList.toggle('possible',possible);b.disabled=!possible;if(!possible)b.checked=false;
  b.setAttribute('aria-label',b.value+(possible?'':', ruled out'))
 }
 return set.crossed?set.crossed+' ruled out':''
}
function resetSuggestions(){
 state.options=null;
 for(const el of $$('.yearKey')){
  el.disabled=false;el.classList.remove('possible');
  el.removeAttribute('aria-label')
 }
}
// Show the journal title and elapsed calendar years on the reveal.
function comparisonYear(c){
 return `<div class="journalDate">${I('book',18)}<div><b>${c.title}</b><small>${yearDistance(c.year)}</small></div></div>`
}
function praise(mode,r){
 if(mode!=='age'&&r.distance<=10)return mode==='both'&&r.yr?'Right on target!':'Bullseye!';
 if(r.points+r.penalty===1000)return 'Spot on!';
 if(mode!=='age'){
  if(r.distance<=75)return 'Perfect pin!';
  if(r.distance<=200)return 'Great pin!';
  if(r.distance<=500)return 'Close pin!';
 }
 if(mode!=='where'&&r.yr===0)return 'Nailed the year!';
 if(r.yr&&r.when===0&&mode!=='where')return 'Year missed';
 if(mode!=='where'&&r.yr===1)return 'One year away!';
 return 'The reveal'
}
function scorePart(kind,value){
 return kind==='both'?Math.round(value/2):value
}
function scoreBar(icon,caption,value,max){
 const amount=100*value/max;
 return `<div class="award${value===max?' fullPoints':''}">
 <div>${I(icon,16)}<span>${caption}</span><strong>+${num(value)}<span class="srOnly"> of ${num(max)} points</span></strong></div>
 <div class="meter" aria-hidden="true"><i style="width:${amount}%"></i></div></div>`
}
function breakdown(mode,res,year,actual){
 const max=scorePart(mode,1000);
 const date=year===actual?'Exact year':mode==='both'?`${year} → ${actual}`:`You chose ${year} · ${res.yr} yr${res.yr===1?'':'s'} ${year<actual?'early':'late'}`;
 return `<div class="awards">
 ${mode==='age'?'':scoreBar('pin',num(res.distance)+' km away',scorePart(mode,res.where),max)}
 ${mode==='where'?'':scoreBar('clock',date,scorePart(mode,res.when),max)}
 </div>`
}
const sceneNote=c=>notes[c.id]||c.caption+(/[.!?。]$/.test(c.caption)?'':'.');
function shortFact(c){
 const detail=sceneNote(c).split(/(?<=[.!?。])\s/)[0];
 if(detail.length<=116)return detail;
 const caption=c.caption.replace(/[.!?。]$/,'');
 return caption.length<=116?caption+'.':`From the ${c.title} journal. See Trip notes for the full story.`
}
function fieldMatch(c){
 const shared=library.guide[c.year]?.themes.filter(t=>c.description.includes(t));
 return shared?.length?`<span class="match">${I('book',15)} ${c.year} · ${shared.slice(0,2).join(', ')}</span>`:''
}
function points(n){
 const level=n===1000?'perfect':n>=800?'close':n>0?'partial':'miss';
 return `<span class="earned ${level}">${I(n===1000?'trophy':n?'spark':'close',18)}${n?'+':''}${num(n)} pts</span>`
}
// Keep facts from the journals separate from guesses about what the image shows.
function yearDifference(c,year){
 if(!year||!c.year||year===c.year)return '';
 const gap=Math.abs(year-c.year),when=year<c.year?'early':'late';
 const years=gap===1?'one year':gap+' years';
 const actual=c.title.replaceAll('&amp;','and');
 return `<p class="yearGap">${year} was ${years} ${when}. This photo is from the ${actual} trip in ${c.year}.</p>`
}
function memory(c,year,mark=null){
 const rows=[];
 if(mark)rows.push(`<strong>Your pin</strong><span>${pinLabel(mark)}</span>`);
 if(c.year&&year&&c.year!==year){
  rows.push(`<strong>Your year</strong><span>${year}</span>`);
  if(tripsByYear.get(year))rows.push(`<strong>Trips in ${year}</strong><span>${tripsByYear.get(year)}</span>`);
  rows.push(`<strong>Photo taken</strong><span>${c.title} · ${c.year}</span>`)
 }
 return rows.length?`<div class="memory">${rows.join('')}</div>`:''
}
function featuredShot(answer){
 const [a,b]=answer.items;
 return b&&b.year<a.year?b:a
}
function tripMoment(answer,c){
 if(!answer.guess.year)return '';
 const other=deck.filter(p=>p.trip===c.trip&&p.year===c.year&&p.thumb&&!session.hands.flat().some(q=>q.id===p.id));
 const peer=other.find(p=>p.place===c.place)||other[0];
 if(!peer)return '';
 return `<figure class="tripMoment"><img alt="${peer.description}" src="${peer.thumb}"><figcaption><small>From the same trip</small><b>${peer.place||peer.title}</b><span>${peer.date}</span></figcaption></figure>`
}
function story(answer,index=null,other=false){
 const first=featuredShot(answer),pair=answer.items.length===2;
 const c=other?answer.items.find(a=>a!==first):first;
 const title=index===null?'':`<div class="ticketHead"><b>Round ${index+1} of ${session.answers.length}</b>${points(answer.res.points)}</div>`;
 const detail=pair?`<div class="pairInfo"><b>${other?'Later':'Earlier'} photo${answer.guess.choice===c.id?' · Your pick':''}</b>${B('flip',other?'See earlier':'See later','logKey','',`data-index="${index}" data-other="${Number(!other)}"`)}</div>`:memory(c,answer.guess.year,answer.guess.mark);
 dialog(`<div class="storyPicture">${photo(c,'',false,c.caption)}</div>
 <div class="storyText">${title}<div class="eyebrow">${c.title} · ${c.date}</div>
 <h2>${c.place}</h2>${pair?'':yearDifference(c,answer.guess.year)}<p>${sceneNote(c)}</p>
 ${fieldMatch(c)}${detail}${tripMoment(answer,c)}
 <div class="line">${journalLink(c)}${B('close','Done','gold')}</div></div>`,'story');
 modal.scrollTop=0;
 if(pair)follow('.pairInfo button')
}
function souvenir(answer,i){
 const c=featuredShot(answer),n=answer.res.points;
 const label=`Round ${i+1}, ${c.place}, ${num(n)} points. Open trip notes`;
 return B('souvenir',photo(c,'',true,'')+`<span>${n===1000?I('spark',14):''}${num(n)}</span>`,n===1000?'perfect':'',label,`data-index="${i}"`)
}
const journalLink=(c,label='Open journal')=>`<a href="${c.url}" class="journalLink" target="_blank" rel="noopener">${label} ${I('out',15)}</a>`;
function submit(){
 if(!session||state.submitted||$('[data-act=submit]')?.disabled)return;
 const s=session, c=current()[0],items=current();
 if((hasMap()&&!state.mark)||(hasTime()&&!state.year))return;
 const res=Deal.grade(s.mode,items,state,hasMap()?km(state.mark,c.loc):0,state.help);
 state.submitted=true;s.total+=res.points;s.answers.push({items,res,guess:{year:state.year,choice:state.choice,mark:state.mark}});chime(res.points===1000?'perfect':res.points>=500?'hit':res.points?'tap':'miss');

 const last=s.index===s.hands.length-1;
 const nav=B('next',(last?'See results':'Next round')+I('arrow'),'gold full');
 const details=`<div class="revealList">${[...items].sort((a,b)=>a.year-b.year).map((photoC,i)=>{
  const right=state.choice===photoC.id&&i===0;
  const label=state.choice===photoC.id?'Your pick':'';
  return `<div>${photo(photoC,'',true)}<div><small>${photoC===items[0]?'A':'B'} · ${photoC.date}</small><b>${photoC.place}${right?' ✓':''}</b>${label?`<small class="yourpick ${right?'hit':'miss'}">${label}</small>`:''}</div>${journalLink(photoC,'Journal')}</div>`
 }).join('')}</div>`;
 const report=s.mode==='first'?`<div class="postgame"><div class="eyebrow">Earlier photograph</div><h2>${(res.ok?'That’s right!':(items[0].year<items[1].year?'A':'B')+' came first')}</h2>${points(res.points)}${details}${nav}</div>`:
 `${photoStage(c,true)}<div class="rail answer"> <div class="line verdict"><span class="eyebrow">${praise(s.mode,res)}</span>${res.help?`<small class="hintDebit">Hint −${res.penalty}</small>`:''}${points(res.points)}</div>
 <div class="answerTitle"><h2>${c.place}</h2><p>${c.country?c.country+' · ':''}${c.date}</p></div>
 ${hasMap()?mapBox(true):comparisonYear(c)}
 ${breakdown(s.mode,res,state.year,c.year)}
 ${res.help?`<small class="paidHint">Hint −${res.penalty}${res.penalty<100?' · Round minimum 0':''}</small>`:''}<div class="context"><p class="fact">${sceneNote(c)}</p><p class="shortFact">${shortFact(c)}</p></div>
 <div class="line revealFoot">${B('story',I('book',18)+'Trip notes','journalLink')}${nav}</div></div>`;
 $('.hud').outerHTML=hud();$('.arena').className='arena revealed '+s.mode;$('.arena').innerHTML=report;
 if(hasMap()){
  state.zoom=1;state.pan=[0,0];bindMap();
  focusAnswer()
 }
 if(hasTime())$('.photoStage').insertAdjacentHTML('beforeend',`<span class="dateStamp">${I('cal',15)} ${c.year}</span>`);
 countScore(s.total-res.points,s.total);
 if(last)record();window.scrollTo(0,0);
 announce((s.mode==='first'?$('.postgame h2').textContent.replace(/!$/,''):c.place+' '+c.date)+'. '+res.points+' points. Total '+s.total);
 follow('[data-act=next]');
}
function record(){
 const s=session;if(s.recorded)return;s.recorded=true;
 const st=store();if(s.daily&&st.daily[s.code]!=null){s.replay=true;return}
 s.previousBest=st.by[s.mode]??null;
 st.plays++;st.best=Math.max(st.best,s.total);st.by[s.mode]=Math.max(st.by[s.mode]||0,s.total);
 if(s.daily){st.daily[s.code]=s.total;st.streak=Date.parse(s.code)-Date.parse(st.day)===86400000?st.streak+1:1;st.day=s.code}
 save('stats',st)
}
function highlights(s){
 const rounds=s.answers.map(a=>a.res);
 const pins=rounds.filter(r=>r.distance<=75).length;
 const dates=rounds.filter(r=>r.yr===0).length;
 const correct=rounds.filter(r=>r.ok).length;
 const badges=s.mode==='first'?[['pair',correct,'older photos found']]:[
  ...(s.mode==='age'?[]:[['pin',pins,'pins within 75 km']]),
  ...(s.mode==='where'?[]:[['clock',dates,'exact years']])
 ];
 return `<div class="highlights">${badges.map(([icon,n,title,outOf=rounds.length])=>`<div>${I(icon,18)} <b>${n}/${outOf}</b> ${title}</div>`).join('')}</div>`
}
function summary(){
 const s=session,all=s.answers;
 document.body.classList.add('finished');
 const newBest=s.previousBest!=null&&s.total>s.previousBest;
 const perfect=all.filter(a=>a.res.points===1000).length;
 const result=newBest?'New best · +'+num(s.total-s.previousBest)+' pts':perfect===5?'All five perfect':perfect?perfect+' perfect '+(perfect===1?'round':'rounds')+(all.some(a=>a.res.help)?' without hints':''):num(Math.round(s.total/all.length))+' pts per round';
 app.innerHTML=`<div class="wrap finish"><div class="terrain" aria-hidden="true"></div><div class="finishCopy"><div class="eyebrow">${s.daily?'Daily · '+displayDay(s.code):modes[s.mode][0]}</div>
 <h2>${s.total===5000?'Perfect game!':s.total>=3800?'Sharp eye!':'Case closed.'}</h2>
 <div class="bigScore">${scoreDigits(s.total)} <small>/ 5,000</small></div>
 <div class="resultBadge${newBest||perfect===5?' record':''}">${I(newBest||perfect?'trophy':'both',18)} ${result}</div>
 <div class="strip" role="group" aria-label="Round photos and scores">${all.map(souvenir).join('')}</div>
 <p>${s.replay?'Daily replay · your first score stands.':s.daily?'Today’s challenge is complete. Come back tomorrow.':'Tap a photo to revisit the trip.'}</p>
 <div class="launch">${B('retry',I('shuffle',18)+'Play again','gold','Play again with new photos')}${B('copy',I('share',18)+'Share','ghost')}</div>${B('menu','All game modes '+I('right',16),'linkBtn')}</div>
 <section class="recap"><div class="line"><h3>Round recap</h3>${I('trophy')}</div>${highlights(s)}
 ${all.map(({items,res,guess},i)=>{
 const c=featuredShot(all[i]);
 return `<button class="${res.points===1000?'perfect':''}" data-act="souvenir" data-index="${i}"><small>${pad(i+1)}</small>${photo(c,'',true)}<div><b>${c.place}</b><small class="roundFacts"><span>${c.date}</span>${s.mode==='first'?'<span>'+(res.ok?'Correct':'Missed')+'</span>':hasTime()?'<span>Guessed '+guess.year+'</span>':''}${hasMap()?'<span>'+num(res.distance)+' km</span>':''}</small></div><strong>${res.points===1000?I('spark',15):''}${num(res.points)}</strong>${I('right',16)}</button>`
 }).join('')}</section></div>`;
 window.scrollTo(0,0);follow('[data-act=retry]');if(s.total!==5000)countScore(0,s.total);
 announce('Game complete. '+num(s.total)+' out of 5,000. '+result);
 chime(s.total>=3800?'perfect':s.total?'hit':'tap')
}
function share(){
 const s=session,u=new URL('/play/',location.href);u.searchParams.set('mode',s.mode);u.searchParams.set('set',s.hands.map(group=>group.map(c=>c.id).join('-')).join('.'));
 const text=`Photo Detective · ${modes[s.mode][0]} · ${num(s.total)}/5,000\\n${s.answers.map(({res})=>res.points>=800?'🟩':res.points>=400?'🟨':'⬜').join('')}\\n${u.href}`.replaceAll('\\n','\n');
 dialog(`<div class="eyebrow">Same photos, same order</div><h2>Share a challenge</h2><p>Send this link to play the same five rounds. No answers are included.</p><textarea readonly rows="4">${text}</textarea>${B('copyText','Copy result and link','gold full')}`)
}
function inspect(c){
 dialog(`<div class="magnify"><div class="photoPlane">${photo(c)}</div></div><div class="photoControls">${B('zoomDown',I('minus'),'icon','Zoom out')}<span>100%</span>${B('zoomUp',I('plus'),'icon','Zoom in')}${B('fit','Fit','icon')}</div>`,'viewer');
 const pad=$('.magnify'),im=pad.querySelector('.photoPlane');
 let zoom=1,offset=[0,0],base,pt=new Map();
 function refresh(){
 offset=offset.map((v,i)=>{const lim=(zoom-1)*(i?pad.clientHeight:pad.clientWidth)/2;return Math.max(-lim,Math.min(lim,v))});
 im.style.transform=`translate(${offset[0]}px,${offset[1]}px) scale(${zoom})`;
 $('.photoControls span').textContent=Math.round(zoom*100)+'%';
 }
 function scale(z){const old=zoom;zoom=Math.max(1,Math.min(6,z));offset=offset.map(v=>v*zoom/old);refresh()}
 $('[data-act=zoomDown]').onclick=()=>scale(zoom/1.6);$('[data-act=zoomUp]').onclick=()=>scale(zoom*1.6);$('[data-act=fit]').onclick=()=>scale(1);
 pad.onwheel=e=>{e.preventDefault();scale(zoom*(e.deltaY>0 ? .85 : 1.15))};pad.ondblclick=()=>scale(zoom>1?1:2.5);
 const separation=()=>{let [a,b]=[...pt.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])||1};
 pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);base=pt.size===2?separation()/zoom:0};
 pad.onpointermove=e=>{if(!pt.has(e.pointerId))return;const prev=pt.get(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);
 if(pt.size===2&&base)scale(separation()/base);else{offset[0]+=e.clientX-prev[0];offset[1]+=e.clientY-prev[1];refresh()}};
 pad.onpointerup=pad.onpointercancel=e=>pt.delete(e.pointerId);
}
document.addEventListener('change',e=>{
 if(e.target.matches('.yearKey'))yearUpdate(Number(e.target.value))
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]')||e.target.closest('.photoStage')?.querySelector('[data-act=expand]');if(!b)return;
 const action=b.dataset.act,id=Number(b.dataset.id);
 if(['daily','random','mode','retry'].includes(action)){
  if(gameAudio.audible())gameAudio.start();
  chime('deal')
 }else if(action==='next'&&session.index<4)chime('deal');
 switch(action){
 case 'close':modal.close();break;
 case 'home':
  if($('.finish')||session.answers.length===session.hands.length){home();break}
  dialog(`<div class="eyebrow">In progress</div><h2>Leave this game?</h2><p>This run will end without a score.</p><div class="launch">${B('close','Keep playing','gold')}${B('menu','Leave game','ghost')}</div>`);break;
 case 'menu':if(modal.open)modal.close();home();break;
 case 'options':options();break;
 case 'souvenir':case 'flip':{
  const index=Number(b.dataset.index);story(session.answers[index],index,b.dataset.other==='1');break
 }
 case 'log':logBook();break;
 case 'useYear':modal.close();yearUpdate(Number(b.dataset.year));follow('.yearKey:checked');break;
 case 'story':story(session.answers[session.index]);break;
 case 'sound':soundPanel();break;
 case 'master':gameAudio.set('enabled',!gameAudio.audible());chime('deal');break;
 case 'retryMusic':gameAudio.start();break;
 case 'sample':chime('perfect',true);break;
 case 'help':info();break;
 case 'stats':stats();break;
 case 'daily':begin('both',true);break;
 case 'mode':begin(b.dataset.mode);break;
 case 'random':begin('both');break;
 case 'retry':begin(session.mode);break;
 case 'bigMap':enlarge();break;
 case 'findPlace':searchMap();break;
 case 'backMap':backToMap();break;
 case 'pinPlace':placePin(gazetteer[id]);break;
 case 'refine':state.zoom=state.zoom<8?8:24;framePin();follow('.sea');break;
 case 'in':zoomBy(2);break;
 case 'out':zoomBy(.5);break;
 case 'origin':zoomBy(0);break;
 case 'expand':inspect(get(id));break;
 case 'clue':{
  const t=$('.hinttext');const c=current()[0];state.help=true;t.hidden=!t.hidden;b.setAttribute('aria-expanded',!t.hidden);chime();
  const submit=$('[data-act=submit]');
 submit.classList.add('assisted');
 submit.setAttribute('aria-description','Hint used. Deduct 100 from the round total. Maximum 900 points.');
 const prize=$('.rail.age .directYears .stake');if(prize)prize.textContent='900 max';
 const place=c.clue.replace('This is the northern side of Japan’s highest mountain.','North of Japan’s highest peak.');
 const yearHint=hasTime()&&!t.hidden?timeClue():'';
 const compact=hasMap()&&hasTime()&&!t.hidden&&place.length<=48;
 const yearOnlyHint=session.mode==='age';
 t.innerHTML=(hasMap()?place:'')+(yearHint?`<span class="possibleYears">${yearHint}${yearOnlyHint?' · 100 pts spent':''}</span>`:'');
 if(t.hidden)resetSuggestions();
 else announce([hasMap()?place:'',yearHint,'Hint used. Maximum 900 points.'].filter(Boolean).join(' '));
  b.innerHTML=I(t.hidden?'hint':'close',18)+(t.hidden?'Show hint':'<span class="hideLabel">Hide hint</span>');
  if(compact)b.insertAdjacentHTML('beforeend',`<span class="compactHint" aria-hidden="true">${place}</span>`);
  b.setAttribute('aria-label',t.hidden?(yearOnlyHint?'Show hint again at no extra cost':'Show hint'):'Hide hint');break}
 case 'pick':
  state.choice=id;paintChoice();chime();break;
 case 'submit':submit();break;
 case 'next':if(session.index===session.hands.length-1)summary();else{session.index++;startRound()}break;
 case 'copy':share();break;
 case 'copyText':try{await navigator.clipboard.writeText($('textarea').value);b.textContent='Copied'}catch{$('textarea').select();b.textContent='Select Copy to share'}break;
 }
});
function loadSet(){
 const kind=direct,value=param.get('set');if(!value||value.length>159||!Deal.valid.includes(kind)||!/^\d+(?:[.-]\d+)*$/.test(value))return false;
 const groups=value.split('.').map(g=>g.split('-').map(Number)),ids=groups.flat();
 const ok=groups.length===5&&new Set(ids).size===ids.length&&ids.every(x=>get(x)&&Deal.eligible(get(x),kind))&&
 groups.every(g=>g.length===(kind==='first'?2:1)&&new Set(g.map(x=>get(x).year)).size===g.length);
 if(ok)begin(kind,false,groups);return ok;
}if(!loadSet()){if(direct==='daily')begin('both',true);else if(Deal.valid.includes(direct))begin(direct);else home()}
if(param.get('audio')==='1')soundPanel();
