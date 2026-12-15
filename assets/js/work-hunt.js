/* The Work page's threat hunt walkthrough (docs/contracts/work.md, "Work walkthrough"; ported 15 Dec 2026 from the
   round 12 prototype). One fictional hunt in three steps: a threat report becomes 12 sub-hunts on the Hunt Scope, one is
   followed through Learn, Observe and Check, and the AI flags a threat, leaving its evidence for an analyst to decide.
   The Flag step searches process logs: it counts each updater.exe by file across 2,400 hosts, pivots on the rare one,
   and reads its process event (name on disk against built-in name, and its command line).
   The markup is static, written into work.html by tools/scenes/work-hunt/apply.cjs; this script only animates it.
   Everything is drawn from `elapsed` in one paint(), so a step can be replayed from its start and a time jump never
   shows a half-moved frame. One area leads at a time (data-lead on the stage) and events follow one another.
   It plays once while on screen, pauses off screen and in a hidden tab, and holds the final frame until Replay.
   Reduced motion shows the final frame. */
(()=>{
const movie=document.querySelector('#agentic-ai .hunt')
if(!movie)return
// the followed sub-hunt's slot on the scope, and the number of slots
const F=4,N=12
/* one table of times (ms) */
// r14 (15 Dec 2026): holds added so each narration line reads at about 3 words a second; see lab/audit-1215
const K={hl:[250,900],arm:900,fly:[1050,1800],out:1950,outStep:100,dot:80,plan:3500,run:4500,runStep:40,pick:5300,
 cut1:6300,learn:[6850,7500],observe:[8900,9550],check:10800,q1:[11550,12200],r1:12750,q2:[16650,17300],rows:18200,rowStep:320,match:19200,
 cut2:21600,judge:21700,cmpA:[22300,22660],rule:23800,cmpB:[25050,25410],ruleB:25550,look:28800,cmpC:[29000,29600],same:29700,flag:30200,hit:30600,chain:31050,ask:34150,
 cut3:34750,send:[34750,35600],open:35400,trail:36200,trailStep:720,asks:37900,answer:[38350,39150],cur:[39450,40100],press:40400,decide:40550,outcome:41200,end:42450}
const T=K.trail+2*K.trailStep+450,CUTS=[0,K.cut1,K.cut2,T],MATCH=K.match,LEAD=K.chain+650
// first 12 characters of each SHA-256: the report's indicator, then the two files. Neither file is the report's; the second is
// Windows PowerShell's own hash, under another name.
const IOC='9f2c4e81a7d3',PS='b3e8d1f6c4a0',HASHES=['41d07b3c9e02',PS]
const PERM=[3,7,0,9,1,10,5,2,11,6,4,8]
// vendor-neutral query text: [text, class]. k = keyword, s = string
// r13 (15 Dec 2026; the owner found task_events -> tasks "not very significant", a rename rather than a second question):
// the miss asks whether a task was made to run the file, the retry which tasks ran it. Run events name the task and its action, and a
// task that still runs is logged each time while its creation may have aged out (process starts show only the Scheduler as parent).
const Q1=[['FROM ','k'],['task_created ',''],['WHERE ','k'],['cmd ',''],['LIKE ','k'],["'%updater.exe%'",'s']],Q2=[['FROM ','k'],['task_runs','c'],[' WHERE ','k'],['action ',''],['LIKE ','k'],["'%updater.exe%'",'s']]
// the scope's rim, as drawn by the generator
const rad=d=>d*Math.PI/180,RIM=80,GAP=3.5/RIM*180/Math.PI,RIMLEN=rad(30-GAP)*RIM
const $=s=>movie.querySelector(s),$$=s=>[...movie.querySelectorAll(s)]
const stage=$('.hn-stage'),ctrl=$('.hn-ctrl'),dial=$('.hn-dial'),slots=$$('.hn-slot'),clips=$$('clipPath circle'),marks=$$('.hn-paper [data-k]').sort((a,b)=>a.dataset.k-b.dataset.k)
const rows=$$('.hn-plan li'),boxes=$$('.hn-chain .hn-box').sort((a,b)=>a.dataset.i-b.dataset.i),chevs=$$('.hn-chev'),tasks=$$('.hn-tasks li'),capEls=$$('.hn-caps li')
const lock=$$('.hn-lock li'),say=$('.hn-say')
const cmpEl=$('.hn-cmp'),skRows=$$('.hn-sk-r'),skCount=$$('.hn-sk-c'),resRows=$$('.hn-res li')
const qtag=$('.hn-qtag')
const flyFile=$('.hn-fly-file'),flyPill=$('.hn-fly-pill'),cursor=$('.hn-cursor'),go=$('.hn-go'),pass=$('.hn-pass'),trail=$$('.hn-trail li')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const cl=v=>Math.max(0,Math.min(1,v)),out3=x=>1-Math.pow(1-x,3),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,ioq=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2
// the followed passage is tagged first and holds; the other eleven follow in order
const tOut=i=>i===F?K.arm:K.out+(i<F?i:i-1)*K.outStep,tLand=i=>tOut(i)+K.dot,tRun=i=>K.run+i*K.runStep,dist=i=>Math.min((i-F+N)%N,(F-i+N)%N),tSet=i=>K.hit+dist(i)*60,tBox=i=>K.chain+i*12
const ANSWER='No change ticket. Not IT.'
const put=(el,k,v)=>{if(el['_'+k]!==v){el['_'+k]=v;k==='text'?el.textContent=v:k==='html'?el.innerHTML=v:k[0]==='-'?el.style.setProperty(k,v):k==='opacity'||k==='transform'?el.style[k]=v:el.setAttribute(k,v)}}
const where=el=>{const a=el.getBoundingClientRect(),b=stage.getBoundingClientRect();return [a.left-b.left,a.top-b.top,a.width,a.height]}
const typed=(parts,p)=>{let left=Math.round(p*parts.reduce((n,x)=>n+x[0].length,0));return parts.map(([part,c])=>{const t=part.slice(0,Math.max(0,left));left-=part.length;return c?'<b class="'+c+'">'+t+'</b>':t}).join('')}
let elapsed=reduced.matches?T:0,paused=reduced.matches,visible=false,prev=0,req=0

// layout flags and measured positions are read once per layout, never per frame
let L=null,G={}
const layoutNow=()=>{const css=getComputedStyle(stage);L={wide:css.getPropertyValue('--wide').trim()==='1',side:css.getPropertyValue('--side').trim()==='1'};G={}}
const geo=(k,f)=>G[k]||(G[k]=f())
// position inside the stage from offsets, so a scene that is still sliding in measures where it will rest
const pos=el=>{let x=0,y=0,e=el;while(e&&e!==stage){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return [x,y,el.offsetWidth,el.offsetHeight]}
// a label never cuts: the old words fade out, the new ones fade in
const EASE='cubic-bezier(.2,0,0,1)',snapping=()=>stage.classList.contains('hn-snap')
const hard=(el,v)=>{if(el._v===v)return;el._v=v;clearTimeout(el._w);el._w=0;if(el._o){el._o.cancel();el._o=0}el.textContent=v}
function swap(el,v,html){
 if(el._v===v)return
 const soft=el._v&&v&&!snapping()&&!reduced.matches&&el.animate
 el._v=v
 const set=()=>{el._w=0;if(html)el.innerHTML=el._v;else el.textContent=el._v}
 if(!soft){clearTimeout(el._w);if(el._o){el._o.cancel();el._o=0}set();return}
 if(el._w)return
 el._o=el.animate([{opacity:1},{opacity:0}],{duration:130,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})
 el._w=setTimeout(()=>{set();if(el._o){el._o.cancel();el._o=0}el.animate([{opacity:0},{opacity:1}],{duration:300,easing:EASE})},130)
}
// the techniques under each tactic, read from the markup
const MINE=chevs.map(c=>[...c.querySelectorAll('.hn-box')].map(b=>+b.dataset.i))
const typedEl=$('.hn-typed'),noneEl=$('.hn-none'),tasksEl=$('.hn-tasks'),pillEl=$('.hn-pill'),countEl=$('.hn-count'),agentEl=$('.hn-run b'),readA=$('.hn-read strong'),readB=$('.hn-read span')

function paint(){
 if(!L)layoutNow()
 const E=elapsed,seg=(a,b)=>cl((E-a)/(b-a)),n=E>=CUTS[2]?2:E>=CUTS[1]?1:0,wide=L.wide,side=L.side
 const empty=E>=K.r1&&E<K.q2[0],second=E>=K.q2[0],matched=E>=MATCH,judging=E>=K.judge,flagged=E>=K.flag,hit=E>=K.hit,chained=E>=K.chain,decided=E>=K.decide
 put(movie,'data-frame',String(n));put(movie,'data-done',String(E>=T))
 put(stage,'data-scene',E<K.plan?'report':E<CUTS[1]?'plan':n===3&&!wide?'review':'card')
 put(stage,'data-body',judging?'evidence':E>=K.check?'search':E>=K.observe[0]-250?'observe':'learn')
 put(stage,'data-tone',flagged?'threat':matched&&!judging?'match':empty?'empty':'run');put(stage,'data-hit',String(hit));put(stage,'data-chip',String(E>=K.chain+350))
 // one lead at a time: the areas not named here recede, so the eye is sent to one place
 put(stage,'data-lead',E>=K.outcome?'pane scope chain human':E>=K.cut3?(wide?'human':'pane human'):chained?'pane scope chain':hit?'pane scope':E>=CUTS[1]?'pane':E>=K.arm?'pane scope':'pane')
 put(stage,'data-run',E<K.fly[1]?'idle':E<K.run?'plan':E<K.ask?'run':E<K.send[1]?'report':'done')
 swap(agentEl,E<K.fly[1]?'Report received':E<K.run?'Supervisor agent':E<CUTS[1]?'12 sub-hunts running':E<K.check?'Hypothesis agent':E<K.ask?'Detection agent':E<K.send[1]?'Report agent':'Hunt complete')
 // report: the sentence is marked first and the file goes into the hunt. Only then is each passage marked and tagged with its technique, and its slot on the scope lights
 put(marks[F],'--p',out3(seg(K.hl[0],K.hl[1])))
 for(let i=0;i<N;i++)if(i!==F)put(marks[i],'--p',out3(seg(tOut(i)-240,tOut(i))).toFixed(3))
 put($('.hn-file-src'),'data-armed',String(E>=K.arm))
 const f1=seg(K.fly[0],K.fly[1]);put($('.hn-slot-in'),'data-on',String(E>=K.fly[1]-80))
 if(f1>0&&f1<1){const [a,b]=geo('file',()=>[where($('.hn-file-src')),where($('.hn-file-in'))]),p=io(f1);put(flyFile,'transform','translate('+(a[0]+(b[0]-a[0])*p).toFixed(1)+'px,'+(a[1]+(b[1]-a[1])*p-Math.sin(p*Math.PI)*14).toFixed(1)+'px)');put(flyFile,'opacity',Math.min(1,f1*7,(1-f1)*7).toFixed(2))}else put(flyFile,'opacity','0')
 // the ID shows as its highlight finishes; the slot on the scope lights in place a moment later (no travelling dots)
 for(let i=0;i<N;i++)if(i!==F)put(marks[i],'--q',out3(seg(tOut(i),tOut(i)+140)).toFixed(2))
 // one tag is active at a time: the newest keeps a ring until the next one lands
 {const order=[...Array(N).keys()].sort((a,b)=>tOut(a)-tOut(b)),cur=order.filter(i=>E>=tOut(i)).pop();for(let i=0;i<N;i++){const on=i===cur&&E<K.plan;if(i===F)put(qtag,'data-now',String(on));else put(marks[i],'data-now',String(on))}}
 {const q=out3(seg(tOut(F),tOut(F)+180));put(qtag,'opacity',q.toFixed(2));put(qtag,'transform','scale('+(.92+.08*q).toFixed(3)+')')}
 // scope, plan rows and chain boxes share one state per technique
 let planned=0
 for(let i=0;i<N;i++){
  const s=slots[i],rim=s.children[2],wedge=s.children[3],focus=i===F
  const landed=E>=tLand(i)-90,run=E>=tRun(i),set=E>=tSet(i),boxed=E>=tBox(i)
  if(E>=tLand(i))planned++
  const kind=!landed?'none':!run?'queued':!set?'running':focus?'threat':'clear'
  put(s,'data-kind',kind);put(rows[i],'data-kind',kind==='none'?'queued':kind)
  // the flagged file ran a hidden, encoded PowerShell command: T1059 (Execution) becomes a lead for a person (amber), not a second threat
  put(boxes[i],'data-kind',!landed||E<K.plan+520+i*12?'none':!run?'queued':!boxed?'running':focus?'threat':i===2&&E>=LEAD?'lead':'clear')
  put(s,'data-pop',String(landed&&E<tLand(i)+420))
  if(focus)put(rim,'stroke-width',(5+2*Math.sin(Math.PI*seg(K.hit,K.hit+900))).toFixed(2))
  put(rim,'stroke-dashoffset',(RIMLEN*(1-out3(seg(tRun(i),tRun(i)+520)))).toFixed(2))
  // rings fill outward: Learn, Observe, Check. The followed sub-hunt keeps time with its card and stalls when its first query misses.
  // The other eleven fill slowly and evenly in the background until the verdict.
  const v=1+PERM[i]*.06,a=focus?seg(tRun(i),K.learn[1]):seg(tRun(i),tRun(i)+3000*v),b=focus?seg(K.learn[1],K.observe[1]):seg(tRun(i)+3000*v,tRun(i)+7400*v)
  const c=focus?.38*seg(K.check,K.r1)+.62*seg(K.q2[0],MATCH):seg(tRun(i)+7400*v,K.flag-300)
  const st=a<1?0:b<1?1:2
  put(clips[i],'r',(a<1?38+8*ioq(a):b<1?50+8*ioq(b):62+8*(focus?c:ioq(c))).toFixed(2))
  ;[...wedge.children].forEach((band,k)=>put(band,'data-now',String(focus&&k===st)))
  put(wedge,'opacity',(run?1-seg(tSet(i),tSet(i)+380):0).toFixed(2))
  put(rows[i],'opacity',out3(seg(K.plan+60+i*18,K.plan+340+i*18)).toFixed(2))
  put(rows[i].lastChild,'data-st',String(!run?0:st+1))
 }
 put(stage,'data-focus',String(E>=K.pick));put(rows[F],'data-pick',String(E>=K.pick))
 // the read-out under the scope says where the hunt is, and leaves the detail to the card
 const read=!planned?['No hunt yet','Report received']:E<K.plan?[planned+' of 12 techniques','Reading the report']:E<K.run?['12 sub-hunts queued','One per technique']:E<K.pick?['12 sub-hunts running','One per technique']:!hit?['12 sub-hunts running','Following T1053.005']:['1 threat flagged',decided?'Under investigation':E>=K.ask?'Review requested':E>=Math.max(tBox(N-1)+250,LEAD+150)?'10 no evidence · 1 lead':'Following T1053.005']
 ;(planned&&E<K.plan?hard:swap)(readA,read[0]);swap(readB,read[1]);put(readB,'data-ask',String(E>=K.ask))
 chevs.forEach((c,k)=>{
  const go=E>=tRun(MINE[k][0])
  const done=E>=Math.max(...MINE[k].map(tBox))
  const lead=k===1&&E>=LEAD
  put(c,'data-kind',done?(k===2?'threat':lead?'lead':'clear'):go?'running':'idle')
  swap(c.querySelector('small'),!go?'':done?(k===2?'1 threat':lead?'1 lead':'No evidence'):'Checking')
 })
 // the followed sub-hunt: Learn, Observe, then Check
 const stageNow=E<K.learn[0]-250?-1:E<K.observe[0]-250?0:E<K.check?1:2
 // the scope names the stage the followed sub-hunt is in, on its own track
 put(stage,'data-stage',String(hit||E<CUTS[1]?-1:Math.max(0,stageNow)))
 lock.forEach((li,k)=>{
  put(li,'data-state',k===2&&flagged?'threat':k<stageNow?'done':k===stageNow?'now':'wait')
  if(k<2)put(li.querySelector('p span'),'--p',out3(seg(...(k?K.observe:K.learn))).toFixed(3))
 })
 swap(say,E<K.check+300?'':flagged?'<b>An admin tool in disguise:</b> PowerShell, renamed.':E>=K.look?'Reading its process event.':E>=K.ruleB+750?'<b>Same file</b>, named powershell.exe elsewhere.':E>=K.rule?'<b>1 of 2,400 hosts</b> runs a different updater.exe.':judging?'<b>Report’s hash: 0 hosts.</b> Counting every updater.exe.':matched?'<b>2 tasks launch it.</b> A name isn’t proof.':second?'Old tasks still run. Searching task runs.':E>=K.r1+1050?'<b>0 rows</b> isn’t an all-clear: logs roll over.':'Was a task made to run it?',1)
 swap(pillEl,flagged?'Threat':'Running')
 put(typedEl,'html',second?typed(Q2,seg(K.q2[0]+150,K.q2[1])):typed(Q1,seg(K.q1[0],K.q1[1])))
 // the first query dims when it misses and fades before the second is typed
 put(typedEl,'opacity',(second?1:(1-.4*seg(K.r1,K.r1+350))*(1-seg(K.q2[0]-240,K.q2[0]-20))).toFixed(2))
 put($('.hn-caret'),'data-on',String((E>=K.q1[0]-200&&E<K.q1[1]+300)||(E>=K.q2[0]&&E<K.q2[1]+300)))
 put($('.hn-ask'),'data-kind',empty?'empty':second?'retry':'first')
 put($('.hn-valid'),'data-on',String((E>=K.q1[1]+200&&E<K.q2[0]-240)||E>=K.q2[1]+200))
 hard(countEl,E>=K.rows?'2 tasks':E>=K.r1?'0 rows':'');put(countEl,'data-on',String((empty&&E<K.q2[0]-240)||E>=K.rows))
 put(noneEl,'opacity',(E>=K.r1?out3(seg(K.r1+100,K.r1+480))*(1-seg(K.q2[0]-240,K.q2[0]-20)):0).toFixed(2));put(tasksEl,'opacity',E>=K.q2[0]+150?'1':'0')
 tasks.forEach((li,k)=>{
  const t0=K.rows+k*K.rowStep
  put(li,'--c',out3(seg(t0,t0+320)).toFixed(2))
  put(li,'data-kind',E<t0?'wait':E<K.match?'scan':k?'match':'hit')
 })
 // the stack (round 12): every updater.exe in the process events, grouped by file, counted by host. One file is rare.
 // Then that file on every host: it runs everywhere as powershell.exe. Then its own process event: two names, a hidden command.
 put(cmpEl,'opacity',out3(seg(K.judge+300,K.judge+680)).toFixed(2))
 // the rare file holds for a second before the pivot (fix12b): pivot over [ruleB+350, ruleB+750], its line at ruleB+750
 const PV=[K.ruleB+350,K.ruleB+750],ph=E>=K.look?2:E>=PV[0]?1:0,kind=flagged?'threat':E>=K.same?'same':ph===2?'scan':E>=(ph?PV[1]:K.rule)?'out':E>=K.cmpA[0]?'scan':'wait'
 put(cmpEl,'data-p',String(ph));put(cmpEl,'data-kind',kind)
 const grow=out3(seg(K.cmpA[0],K.cmpA[1])),pivot=io(seg(PV[0],PV[1])),fmt=n=>Math.round(n).toLocaleString('en-US')
 // row 0: IT's build on 2,398 hosts, then (the pivot) the rare file under its usual name on all 2,400
 put(skRows[0],'--w',(ph?.999:.999*grow).toFixed(4));put(skRows[0],'data-pv',String(ph>0));put(skRows[0],'data-now',String(E>=PV[0]&&E<K.look))
 put(skRows[1],'--w','0.004');put(skRows[1],'data-on',String(E>=K.cmpA[0]));put(skRows[1],'data-rare',String(E>=K.rule))
 put(skRows[1],'data-odd',String(E>=PV[1]))
 put(skCount[0],'text',E<K.cmpA[0]?'':ph?fmt(2399+pivot):fmt(2399*grow))
 put(skCount[1],'text',E<K.cmpA[0]+200?'':'1')
 put($('.hn-sk-id'),'data-on',String(E>=K.cmpC[0]));put($('.hn-sk-cmd'),'data-on',String(E>=K.same))
 // the two tasks wait in the list by name; each takes its result when the stack and the process event settle it
 put($('.hn-res'),'opacity',out3(seg(K.judge+420,K.judge+800)).toFixed(2))
 const kA=E>=K.rule+400?'out':E>=K.cmpA[0]?'miss':'wait',kB=flagged?'threat':E>=K.rule?'miss':'wait'
 put(resRows[0],'data-kind',kA);resRows[0]._kind=kA;put(resRows[1],'data-kind',kB);resRows[1]._kind=kB
 resRows.forEach(li=>swap(li.querySelector('.hn-tag'),li._kind==='wait'?'Waiting':li._kind==='miss'?'Checking':li.dataset.c==='1'?'Threat':'Not flagged'))
 swap(resRows[0].querySelector('.hn-res-v'),'<b aria-hidden="true">2,399</b>hosts',1)
 swap(resRows[1].querySelector('.hn-res-v'),'<b aria-hidden="true">1</b>host',1)
 resRows.forEach((li,k)=>put(li,'data-now',String(k?E>=K.rule&&E<K.flag:E>=K.cmpA[0]&&E<K.rule)))
 // the flag travels to the analyst with its evidence, and lands where the verdict will sit
 const f2=seg(K.send[0],K.send[1]),openAt=wide?K.open:K.cut3+300
 if(wide&&f2>0&&f2<1){const [a,b]=geo('pill',()=>[pos(pillEl),pos($('.hn-find .hn-tag'))]),p=io(f2);put(flyPill,'transform','translate('+(a[0]+(b[0]-a[0])*p).toFixed(1)+'px,'+(a[1]-2+(b[1]-a[1])*p-Math.sin(p*Math.PI)*20).toFixed(1)+'px)');put(flyPill,'opacity',Math.min(1,f2*7,(1-f2)*6).toFixed(2))}else put(flyPill,'opacity','0')
 put(stage,'data-review',E<K.send[0]?'idle':E<(wide?openAt:K.cut3)?'incoming':decided?'done':'review')
 const checked=trail.filter((li,k)=>E>=K.trail+k*K.trailStep+260).length,ready=E>=K.answer[1]+200
 swap($('.hn-rv-s'),E<K.send[0]?'Waiting for flags':E<openAt?'1 flag on its way':decided?'Investigation opened':ready?'Deciding what happens next':E>=K.asks?'Checking the change records':E>=T?'Awaiting the analyst’s decision':'Reading the evidence · '+checked+' of 3')
 put($('.hn-find'),'opacity',out3(seg(openAt+120,openAt+520)).toFixed(2));put($('.hn-find'),'--rise',(1-out3(seg(openAt+120,openAt+620))).toFixed(3))
 put($('.hn-trail-h'),'opacity',out3(seg(K.trail-420,K.trail-80)).toFixed(2));put($('.hn-trail'),'opacity',out3(seg(K.trail-320,K.trail+20)).toFixed(2))
 trail.forEach((li,k)=>{const t=K.trail+k*K.trailStep;put(li,'opacity',(.5+.5*out3(seg(t-120,t+220))).toFixed(2));put(li,'data-on',String(E>=t+260));put(li,'data-now',String(E>=t-120&&E<t+260))})
 put($('.hn-qa'),'opacity',out3(seg(K.trail-220,K.trail+120)).toFixed(2));put($('.hn-q'),'data-on',String(E>=K.asks));put($('.hn-a'),'data-on',String(E>=K.answer[0]-200))
 put($('.hn-ans'),'text',ANSWER.slice(0,Math.round(seg(...K.answer)*ANSWER.length)));put($('.hn-a .hn-caret'),'data-on',String(E>=K.answer[0]-200&&E<K.answer[1]+300))
 swap($('.hn-chip-rv span'),decided?'Analyst: investigate':'Review requested')
 swap(go.lastChild,decided?'Investigating':'Investigate')
 put(go,'data-kind',decided?'done':E>=K.press?'press':ready?'ready':'off');put(pass,'data-kind',decided?'gone':ready?'ready':'off')
 put($('.hn-acts'),'opacity',out3(seg(K.trail-120,K.trail+220)).toFixed(2))
 // the analyst's pointer: one click, on what happens next
 const show=Math.min(seg(K.cur[0]-140,K.cur[0]+120),1-seg(K.decide+450,K.decide+800));put(cursor,'opacity',show.toFixed(2))
 if(show>0){const [r,A]=geo('cur',()=>[pos($('.hn-review')),pos(go)]),p0=[r[0]+r[2]-18,r[1]+r[3]+8],pa=[A[0]+A[2]*.62,A[1]+A[3]*.55],u=io(seg(K.cur[0],K.cur[1]))
  put(cursor,'transform','translate('+(p0[0]+(pa[0]-p0[0])*u-3).toFixed(1)+'px,'+(p0[1]+(pa[1]-p0[1])*u-2).toFixed(1)+'px) scale('+(E>=K.press&&E<K.decide?.88:1)+')')}
 put($('.hn-sub'),'data-on',String(E>=K.outcome))
 // captions and control
 capEls.forEach((li,k)=>{put(li,'data-state',E>=T?'done':k===n?'now':k<n?'past':'next');put(li.querySelector('.hn-bar-p i'),'--p',cl((E-CUTS[k])/(CUTS[k+1]-CUTS[k])).toFixed(3))})
 const action=E>=T?'Replay':paused?'Play':'Pause'
 put(ctrl.lastChild,'text',action);put(ctrl,'data-action',action)
 put(ctrl.querySelector('path'),'d',action==='Pause'?'M4 3h3v10H4zM9 3h3v10H9z':action==='Play'?'M4.500 2.500v11l9-5.500z':'M13 8a5 5 0 1 1-1.600-3.700M13 2.500v3.200H9.800')
}
function frame(now){
 if(prev)elapsed=Math.min(T,elapsed+Math.min(100,now-prev))
 prev=now;paint()
 if(elapsed<T)req=requestAnimationFrame(frame)
}
function run(){
 cancelAnimationFrame(req);prev=0;paint()
 if(!paused&&visible&&!document.hidden&&elapsed<T)req=requestAnimationFrame(frame)
}
// a step button or Replay brings the scene back below the sticky navigation when it is not fully on screen (contract, 14 Dec 2026);
// pausing, resuming and playing on leave the scroll position alone
const frameStage=()=>{const b=stage.getBoundingClientRect(),inset=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0,room=innerHeight-inset
 if(b.top>=inset&&b.bottom<=innerHeight)return
 // the whole walkthrough when it fits, so the control stays with the scene; otherwise the console
 const el=movie.offsetHeight<=room?movie:stage
 el.scrollIntoView({block:el.offsetHeight<=room?'center':'start',behavior:reduced.matches?'auto':'smooth'})}
// no transitions when time jumps, so a replay never shows the ending first
const snap=()=>{G={};stage.classList.add('hn-snap');requestAnimationFrame(()=>requestAnimationFrame(()=>stage.classList.remove('hn-snap')))}
ctrl.onclick=()=>{if(elapsed>=T){snap();elapsed=0;paused=false;frameStage()}else paused=!paused;run()}
capEls.forEach((li,k)=>li.querySelector('button').onclick=()=>{snap();elapsed=reduced.matches?T:CUTS[k];paused=reduced.matches;run();frameStage()})
// it plays while most of it is on screen. On a screen shorter than the walkthrough, most of the screen is enough
new IntersectionObserver(([e])=>{const on=e.intersectionRect.height>=.6*Math.min(e.boundingClientRect.height,innerHeight);if(on!==visible){visible=on;run()}},{threshold:Array.from({length:21},(_,i)=>i/20)}).observe(movie)
document.addEventListener('visibilitychange',run)
addEventListener('resize',()=>requestAnimationFrame(()=>{layoutNow();paint()}))
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{G={};paint()})
// the browser tests hold the walkthrough on a chosen moment (milliseconds from the start)
movie.addEventListener('hunt-seek',e=>{cancelAnimationFrame(req);snap();elapsed=Math.max(0,Math.min(T,e.detail));paused=true;paint()})
if(reduced.matches)stage.classList.add('hn-snap')
run()
})()
