// The Work page's threat hunt walkthrough (docs/contracts/work.md, "Work walkthrough"): writes the static markup of the
// scene into work.html, between the work-hunt markers inside the #agentic-ai card. Run it after changing any string here:
//   node tools/scenes/work-hunt/apply.cjs
// The timeline and all motion live in assets/js/work-hunt.js, the styles in assets/css/work-hunt.css. The script only
// animates this markup, so a class or element renamed here must be renamed there too.
// Everything shown is invented for the example except the MITRE ATT&CK technique IDs, names and tactic names.
// Ported 15 Dec 2026 from the round 12 prototype (three steps: Plan, Hunt, Flag; the Flag step is a search of process logs).
const fs = require('fs'); const path = require('path');
const F=4,N=12
/* one table of times (ms) */
// r14 (15 Dec 2026): holds added so each narration line reads at about 3 words a second; see lab/audit-1215
const K={hl:[250,900],arm:900,fly:[1050,1800],out:1950,outStep:100,dot:80,plan:3500,run:4500,runStep:40,pick:5300,
 cut1:6300,learn:[6850,7500],observe:[8900,9550],check:10800,q1:[11550,12200],r1:12750,q2:[16650,17300],rows:18200,rowStep:320,match:19200,
 cut2:21600,judge:21700,cmpA:[22300,22660],rule:23800,cmpB:[25050,25410],ruleB:25550,look:28800,cmpC:[29000,29600],same:29700,flag:30200,hit:30600,chain:31050,ask:34150,
 cut3:34750,send:[34750,35600],open:35400,trail:36200,trailStep:720,asks:37900,answer:[38350,39150],cur:[39450,40100],press:40400,decide:40550,outcome:41200,end:42450}
const T=K.trail+2*K.trailStep+450,CUTS=[0,K.cut1,K.cut2,T],MATCH=K.match,LEAD=K.chain+650
// exact ATT&CK technique IDs and names, in tactic order (owner, 14 Dec 2026: do not dumb it down)
const TECH=[['T1566','Phishing',0],['T1078','Valid Accounts',0],['T1059','Command and Scripting Interpreter',1],['T1204','User Execution',1],['T1053.005','Scheduled Task',2],['T1547','Boot or Logon Autostart Execution',2],['T1543','Create or Modify System Process',2],['T1082','System Information Discovery',3],['T1057','Process Discovery',3],['T1087','Account Discovery',3],['T1113','Screen Capture',4],['T1115','Clipboard Data',4]]
// exact ATT&CK tactic names (owner, 14 Dec 2026: keep the exact terms, no plain-word versions)
const TACTICS=['Initial Access','Execution','Persistence','Discovery','Collection']
// first 12 characters of each SHA-256: the report's indicator, then the two files. Neither file is the report's; the second is
// Windows PowerShell's own hash, under another name.
const IOC='9f2c4e81a7d3',PS='b3e8d1f6c4a0',HASHES=['41d07b3c9e02',PS]
const PERM=[3,7,0,9,1,10,5,2,11,6,4,8]
// task, path, how often it runs
const TASKS=[['App Updater','C:\\IT\\Tools\\','weekly'],['Daily Update','C:\\Users\\Public\\','every 10 min']]
// vendor-neutral query text: [text, class]. k = keyword, s = string
// r13 (15 Dec 2026; the owner found task_events -> tasks "not very significant", a rename rather than a second question):
// the miss asks whether a task was made to run the file, the retry which tasks ran it. Run events name the task and its action, and a
// task that still runs is logged each time while its creation may have aged out (process starts show only the Scheduler as parent).
const Q1=[['FROM ','k'],['task_created ',''],['WHERE ','k'],['cmd ',''],['LIKE ','k'],["'%updater.exe%'",'s']],Q2=[['FROM ','k'],['task_runs','c'],[' WHERE ','k'],['action ',''],['LIKE ','k'],["'%updater.exe%'",'s']]
const hex=(h,cls='')=>'<code class="hn-hex '+cls+'">'+[...h].map(c=>'<i>'+c+'</i>').join('')+'<i>…</i></code>'
const tick='<svg class="hn-yes" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.500 7.400 5.600 10.400 11.500 3.900"/></svg>'
const fileIcon='<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1.500 1h5.600L10.500 4.400V13h-9z" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linejoin="round"/><path d="M7 1v3.600h3.500" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linejoin="round"/></svg>'
const file=(extra='')=>'<span class="hn-file '+extra+'">'+fileIcon+'<b>updater.exe</b></span>'
const diamond='<svg viewBox="0 0 20 20" aria-hidden="true"><rect x=".5" y=".5" width="19" height="19" rx="4" fill="#1f2937" stroke="#374151"/><path d="M10 4.600 15.400 10 10 15.400 4.600 10Z" fill="none" stroke="#f97316" stroke-width="1.600"/><path d="M10 7.800 12.200 10 10 12.200 7.800 10Z" fill="#f97316"/></svg>'
const ico=d=>'<svg class="hn-ico" viewBox="0 0 16 16" aria-hidden="true">'+d+'</svg>'
const I={doc:ico('<path d="M4 1.800h5.200L12.500 5v9.200h-8.500z"/><path d="M9 1.800V5.200h3.500M6.200 8.200h4M6.200 10.800h4"/>'),quote:ico('<path d="M2.500 2.500v11M5.500 2.500v11M8.500 2.500v11M11 3.200l2.600 10"/>'),ok:ico('<circle cx="8" cy="8" r="6"/><path d="M5.400 8.200 7.200 10 10.700 6.200"/>'),warn:ico('<path d="M8 2.300 14.200 13H1.800z"/><path d="M8 6.600v3M8 11.300v.100"/>'),book:ico('<path d="M8 4.200C6.600 3.200 4.600 2.900 2 3v9c2.600-.100 4.600.200 6 1.200 1.400-1 3.400-1.300 6-1.200V3c-2.600-.100-4.600.200-6 1.200zM8 4.200v9"/>'),code:ico('<path d="M5.500 4.500 2 8l3.500 3.500M10.500 4.500 14 8l-3.500 3.500"/>')}

/* ---- scope: the product's geometry. Three stage tracks (Learn, Observe, Check) cut by the cross, an even rim with one slot per technique ---- */
const rad=d=>d*Math.PI/180,pt=(r,a)=>(100+r*Math.cos(rad(a))).toFixed(2)+' '+(100+r*Math.sin(rad(a))).toFixed(2)
const arc=(r,a,b)=>'M'+pt(r,a)+'A'+r+' '+r+' 0 0 1 '+pt(r,b)
const TRACKS=[[38,46],[50,58],[62,70]],RIM=80,GAP=3.5/RIM*180/Math.PI,RIMLEN=rad(30-GAP)*RIM
let svg='<svg class="hn-dial" viewBox="0 0 200 200" fill="none" aria-hidden="true"><defs>'
for(let i=0;i<N;i++)svg+='<clipPath id="hnw'+i+'"><circle cx="100" cy="100" r="38"/></clipPath>'
svg+='</defs><g class="hn-tracks">'
for(const [a,b] of TRACKS){const m=(a+b)/2,hg=Math.asin(2.5/m)*180/Math.PI;for(let q=0;q<4;q++)svg+='<path d="'+arc(m,-90+q*90+hg,q*90-hg)+'" stroke-width="8"/>'}
svg+='</g><path class="hn-diamond" d="M100 89 111 100 100 111 89 100Z"/>'
for(let i=0;i<N;i++){
 const s0=-90+30*i+GAP/2,s1=-90+30*(i+1)-GAP/2,mid=-75+30*i
 svg+='<g class="hn-slot"'+(i===F?' data-f':'')+'><path class="hn-out" d="'+arc(77.5,s0,s1)+'"/><path class="hn-out" d="'+arc(82.5,s0,s1)+'"/><path class="hn-rim" d="'+arc(RIM,s0,s1)+'" stroke-width="5" stroke-dasharray="'+RIMLEN.toFixed(2)+'"/><g class="hn-wedge" clip-path="url(#hnw'+i+')">'+TRACKS.map(([a,b])=>'<path d="'+arc((a+b)/2,mid-8,mid+8)+'" stroke-width="8"/>').join('')+'</g></g>'
}
svg+='</svg>'

const caps=[
 ['Plan','One report, 12 sub-hunts','The AI maps a threat report to 12 MITRE ATT&CK techniques, one sub-hunt each.','I led the context engineering that lets our on-premises AI read these reports.'],
 ['Hunt','Query, miss, query again','Each sub-hunt writes its own query. Zero rows isn’t an all-clear, so it checks what still runs.','I tested hunts like this with mock attacks (red-teaming).'],
 ['Flag','The AI flags a threat','A name isn’t proof, so the AI counts where each file runs, then reads what it really is.','I set the product direction: show evidence, route uncertain findings to a person.'],
 ['Review','An analyst decides next','The verdict arrives with its evidence. The analyst adds what the AI couldn’t see, then decides.','I designed this guardrail: a person makes the final call.']]
// what each step found, as a record readable without watching (band5, 15 Dec 2026, after Dropzone's hunt record)
const FOUND=['<span class="hn-found" data-s="Plan"><i>1 report</i><b aria-hidden="true">→</b><i>12 sub-hunts</i></span>','<span class="hn-found" data-s="Hunt"><i>0 created</i><b aria-hidden="true">→</b><i>2 still running</i></span>','<span class="hn-found" data-s="Flag"><i>1 of 2,400 hosts</i><b aria-hidden="true">·</b><i class="hn-fd-t">PowerShell, renamed</i></span>']
const TRAIL=[['Report','attackers schedule <code>updater.exe</code>'],['Query','2 scheduled tasks launch it'],['Evidence','<span class="hn-segs"><i>1 of 2,400 hosts</i><i>PowerShell, renamed</i></span>']]
let inner=
'<header class="hn-top"><div><span class="hn-eyebrow">Fictional example<i> · <span>simplified view, </span>not real data</i></span><strong>Follow one file through a threat hunt</strong><span class="hn-sub"><span>A threat hunt searches for attackers who may already be inside a network.</span><span>The AI flagged the threat. A person decided what to do next.</span></span></div><button type="button" class="hn-ctrl"><svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg><span>Pause</span></button></header>'+
'<div class="hn-stage" data-scene="report" data-body="learn" data-review="idle" data-run="idle" data-tone="run" data-lead="pane" data-hit="false" data-stage="-1">'+
 '<div class="hn-console">'+
  '<div class="hn-bar">'+diamond+'<strong>Threat hunt</strong><code class="hn-id">H-0042</code><span class="hn-fic">Fictional</span><span class="hn-slot-in"><span class="hn-slot-ph">file<i> from the report</i></span>'+file('hn-file-in')+'</span><span class="hn-run"><i></i><b></b></span></div>'+
  '<div class="hn-rail"><div class="hn-scope"><div class="hn-dialbox">'+svg+'<span class="hn-trk" aria-hidden="true"><i>Check</i><i>Observe</i><i>Learn</i></span></div><div class="hn-read"><strong></strong><span></span></div></div></div>'+
  '<div class="hn-main"><div class="hn-pane">'+
   '<div class="hn-scene hn-sc-report"><div class="hn-doc"><div class="hn-doc-h">'+I.doc+'<b>Threat intelligence report</b></div><div class="hn-doc-b"><div class="hn-paper"><div class="hn-ph"><i></i><i></i></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:86%"><u data-k="0" style="--l:6%;--s:30%"></u><u data-k="1" style="--l:52%;--s:34%"></u></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:100%"><u data-k="2" style="--l:30%;--s:38%"></u></div>'+
    '<p class="hn-quote">…the attackers <mark data-k="4">schedule this file to run later:</mark><i class="hn-qtag" aria-hidden="true">T1053.005</i> '+file('hn-file-src')+'<code class="hn-ioc">SHA-256 9f2c4e81a7d3…</code></p>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:94%"><u data-k="3" style="--l:4%;--s:26%"></u><u data-k="5" style="--l:58%;--s:30%"></u></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:100%"><u data-k="6" style="--l:20%;--s:24%"></u><u data-k="7" style="--l:66%;--s:28%"></u></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:78%"><u data-k="8" style="--l:10%;--s:30%"></u><u data-k="9" style="--l:60%;--s:26%"></u></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:90%"><u data-k="10" style="--l:0%;--s:26%"></u><u data-k="11" style="--l:48%;--s:30%"></u></div>'+
    '<div class="hn-ln" aria-hidden="true" style="--w:100%"></div><div class="hn-ln" style="--w:64%"></div>'+
   '</div></div></div></div>'+
   '<div class="hn-scene hn-sc-plan"><div class="hn-plan"><div class="hn-plan-h"><b>12 ATT&amp;CK techniques, 12 sub-hunts</b><span>run in parallel</span></div><div class="hn-th" aria-hidden="true"><span>Technique</span><span>Tactic</span><span>Stage</span></div><ol>'+TECH.map(([id,name,t],i)=>'<li data-i="'+i+'"><i class="hn-box"></i><code>'+id+'</code><span>'+name+'</span><small>'+TACTICS[t]+'</small><em class="hn-pips"><i></i><i></i><i></i></em></li>').join('')+'</ol></div></div>'+
   '<div class="hn-scene hn-sc-card"><div class="hn-card">'+
    '<div class="hn-card-h"><code>T1053.005</code><b>Scheduled Task</b><span class="hn-tac">Persistence</span><em class="hn-pill"></em></div>'+
    '<ol class="hn-lock">'+
     '<li><span class="hn-step"><i class="hn-n" aria-hidden="true">1</i><b>Learn</b></span><p data-l="Learn"><span>Hypothesis: a scheduled task relaunches it.</span></p></li>'+
     '<li><span class="hn-step"><i class="hn-n" aria-hidden="true">2</i><b>Observe</b></span><p data-l="Observe"><span>Baseline: IT-signed copy. <i>Others suspect.</i></span></p></li>'+
     '<li><span class="hn-step"><i class="hn-n" aria-hidden="true">3</i><b>Check</b></span><p class="hn-say" data-l="Check"></p></li>'+
    '</ol>'+
    '<div class="hn-body">'+
     '<div class="hn-view hn-learn"><div class="hn-src"><span class="hn-cap">'+I.quote+'From the report</span><p>“…the attackers <b>schedule this file to run later</b>”</p></div><div class="hn-learn-f">'+file('hn-file-learn')+'<code>runs on a schedule</code><small>'+I.book+'Technique runbook loaded: Scheduled Task</small></div></div>'+
     '<div class="hn-view hn-observe"><div class="hn-tile"><span class="hn-cap">'+I.ok+'Baseline</span><b>IT’s own updater</b><small>runs weekly</small><code>C:\\IT\\Tools\\</code></div><div class="hn-tile hn-tile-sus"><span class="hn-cap">'+I.warn+'Suspect</span><b>Same name, but…</b><small>a different file, or a rare one</small><code>any other path</code></div></div>'+
     '<div class="hn-view hn-search">'+
      '<div class="hn-ask"><div class="hn-ask-h"><span class="hn-cap">'+I.code+'Query</span><span class="hn-valid">'+tick+'validated<i> · read-only</i></span><em class="hn-count"></em></div><div class="hn-code"><i class="hn-gut" aria-hidden="true">1</i><span class="hn-typed"></span><i class="hn-caret"></i></div></div>'+
      '<div class="hn-results"><p class="hn-none"><span>No task-creation events in the log window.</span></p><div class="hn-tasks"><div class="hn-th" aria-hidden="true"><span>Task</span><span>Path</span><span>How often</span></div><ol>'+TASKS.map(([a,b,c])=>'<li><b>'+a+'</b><code>'+b+'</code><span>'+c+'</span></li>').join('')+'</ol></div></div>'+
     '</div><div class="hn-view hn-evid"><div class="hn-bench">'+
      '<div class="hn-cmp hn-stk" data-kind="wait" data-p="0" aria-hidden="true">'+
       '<span class="hn-sk-rows">'+[['41d07b3c…','updater.exe','b3e8d1f6…','powershell.exe'],['b3e8d1f6…','updater.exe']].map(([h,n,h2,n2],k)=>'<span class="hn-sk-r" data-r="'+k+'"><code class="hn-sk-x"><span>'+h+'</span>'+(h2?'<span>'+h2+'</span>':'')+'</code><b class="hn-sk-n"><span>'+n+'</span>'+(n2?'<span>'+n2+'</span>':'')+'</b><span class="hn-sk-bar"><i></i></span><em class="hn-sk-c"></em></span>').join('')+'</span>'+
       '<span class="hn-sk-id"><span><small>Name on disk</small><b>updater.exe</b></span><i>≠</i><span><small>Built-in name</small><b>PowerShell.EXE</b></span><span class="hn-sk-cmd"><small>Hidden, encoded command</small><code>-nop -w hidden -enc JABjAGwA…</code></span></span>'+
      '</div>'+
      '<ol class="hn-res">'+TASKS.map(([a,b,c],k)=>'<li data-c="'+k+'"><span class="hn-ev-n"><b>'+a+'</b><small>'+c+'<i class="hn-res-p"> · '+b+'</i></small></span><span class="hn-res-v"><b aria-hidden="true">≠</b>No IOC match</span><i class="hn-tag">'+(k?'Threat':'Not flagged')+'</i></li>').join('')+'</ol>'+
     '</div></div></div>'+
   '</div></div>'+
  '</div></div>'+
  '<div class="hn-foot"><div class="hn-chain"><div class="hn-chain-h">Attack chain<span>MITRE ATT&amp;CK tactics · one box per technique</span><em class="hn-key" aria-hidden="true">'+[['running','Running'],['clear','No evidence'],['lead','Lead'],['threat','Threat']].map(([k,t])=>'<span><i class="hn-sw" data-kind="'+k+'"></i>'+t+'</span>').join('')+'</em></div><div class="hn-chevs">'+TACTICS.map((t,k)=>'<div class="hn-chev" data-t="'+k+'"><div class="hn-cv"><b>'+t+'</b><small></small></div><div class="hn-boxes">'+TECH.map((x,i)=>x[2]===k?'<i class="hn-box" data-i="'+i+'"></i>':'').join('')+'</div></div>').join('')+'</div></div></div>'+
 '</div>'+
 '<div class="hn-human"><div class="hn-dock"><div class="hn-review">'+
  '<div class="hn-rv-h"><span class="hn-avatar"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="5.200"/><path d="M6.500 27c1.200-5 5-7.400 9.500-7.400s8.300 2.400 9.500 7.400"/><path d="M8.600 14.500v-2a7.400 7.400 0 0 1 14.800 0v2"/><rect x="6.800" y="12.800" width="3" height="5" rx="1.300"/><rect x="22.200" y="12.800" width="3" height="5" rx="1.300"/><path d="M23.700 17.800c0 2.200-2 3.300-4.600 3.400"/></svg></span><div><strong>Analyst review</strong><span class="hn-rv-s"></span></div></div>'+
  '<div class="hn-fold hn-fold-idle"><div><p class="hn-idle">The AI flags threats.<br>A person decides what happens next.</p></div></div>'+
  '<div class="hn-fold hn-fold-body"><div>'+
   '<div class="hn-find"><div class="hn-find-b"><b>Daily Update</b>'+file('hn-file-find')+'</div><div class="hn-find-h"><em class="hn-tag"><i>AI verdict</i>Threat</em><i class="hn-chip hn-chip-rv"><span></span></i></div></div>'+
   '<div class="hn-trail-h">Why the AI flagged it</div>'+
   '<ol class="hn-trail">'+TRAIL.map(([a,b])=>'<li><i>'+tick+'</i><span><b>'+a+'</b>'+b+'</span></li>').join('')+'</ol>'+
   '<dl class="hn-qa"><div class="hn-q"><dt>AI asks</dt><dd>Is this an approved change?</dd></div><div class="hn-a"><dt>Analyst</dt><dd><span class="hn-ans"></span><i class="hn-caret"></i></dd></div></dl>'+
   '<div class="hn-acts"><button type="button" class="hn-act hn-pass" tabindex="-1">No action</button><button type="button" class="hn-act hn-go" tabindex="-1">'+tick+'<span></span></button></div>'+
  '</div></div>'+
 '</div></div></div>'+
 '<svg class="hn-cursor" viewBox="0 0 20 22" aria-hidden="true"><path d="M3 2v15l4.200-3.700 2.700 6 2.600-1.200-2.700-5.900H15.500z"/></svg>'+
 '<span class="hn-fly hn-fly-file">'+file()+'</span><span class="hn-fly hn-fly-pill">Threat</span>'+
 '</div>'+
'<ol class="hn-caps">'+caps.slice(0,3).map(([short,title,note],i)=>'<li><button type="button" aria-label="Play step '+(i+1)+': '+title+'"><span class="hn-bar-p"><i></i></span><span class="hn-num"><b>'+(i+1)+'</b><em>'+short+'</em></span><strong>'+title+'</strong><span class="hn-note">'+note+'</span>'+FOUND[i]+'</button></li>').join('')+'</ol>'

// each marked passage carries its technique ID, drawn by the stylesheet from data-t
inner=inner.replace(/<u data-k="(\d+)"/g,(m,k)=>m+' data-t="'+TECH[k][0]+'"')
const LABEL='Fictional threat hunt: one file followed from a report, to the AI’s flag, to an analyst’s decision';
const START='<!-- work-hunt:start -->',STOP='<!-- work-hunt:end -->';
const section=START+'<section class="hunt" aria-label="'+LABEL+'">'+inner+'</section>'+STOP;
if(/[\r\n]/.test(section))throw new Error('the walkthrough markup must stay on one line');
const pageFile=path.join(__dirname,'..','..','..','work.html');
let page=fs.readFileSync(pageFile,'utf8');
const card=page.indexOf('id="agentic-ai"'),stop=page.indexOf('</article>',card);
if(card<0||stop<0)throw new Error('no #agentic-ai card in work.html');
const a=page.indexOf(START,card),b=page.indexOf(STOP,card);
if(a<0||b<0||a>stop||b>stop)throw new Error('no work-hunt markers in the #agentic-ai card');
page=page.slice(0,a)+section+page.slice(b+STOP.length);
fs.writeFileSync(pageFile,page);
console.log('work hunt walkthrough applied:',section.length,'bytes of markup');
