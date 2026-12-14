// The Work page's threat hunt walkthrough (docs/contracts/work.md, "Work walkthrough"): writes the static markup of the
// scene into work.html, between the work-hunt markers inside the #agentic-ai card. Run it after changing any string here:
//   node tools/scenes/work-hunt/apply.cjs
// The timeline and all motion live in assets/js/work-hunt.js, the styles in assets/css/work-hunt.css. The script only
// animates this markup, so a class or element renamed here must be renamed there too.
// Everything shown is invented for the example except the MITRE ATT&CK technique IDs, names and tactic names.
const fs = require('fs'); const path = require('path');
const F=4,N=12
// exact ATT&CK technique IDs and names, in tactic order (owner, 14 Dec 2026: do not dumb it down)
const TECH=[['T1566','Phishing',0],['T1078','Valid Accounts',0],['T1059','Command and Scripting Interpreter',1],['T1204','User Execution',1],['T1053.005','Scheduled Task',2],['T1547','Boot or Logon Autostart Execution',2],['T1543','Create or Modify System Process',2],['T1082','System Information Discovery',3],['T1057','Process Discovery',3],['T1087','Account Discovery',3],['T1113','Screen Capture',4],['T1115','Clipboard Data',4]]
// exact ATT&CK tactic names (owner, 14 Dec 2026: keep the exact terms, no plain-word versions)
const TACTICS=['Initial Access','Execution','Persistence','Discovery','Collection']
const BARS=[10,16,7,13,18,9,15,6,12,17]
// first ten characters of each SHA-256: the report's indicator, the lookalike, and the real one
const IOC='9f2c4e81a7d3',HASHES=['41d07b3c9e02',IOC]
// task, path, signer
const TASKS=[['App Updater','C:\\IT\\Tools\\','signed · IT'],['Daily Update','C:\\Users\\Public\\','unsigned']]
const hex=(h,cls='')=>'<code class="hn-hex '+cls+'">'+[...h].map(c=>'<i>'+c+'</i>').join('')+'<i>…</i></code>'
const tick='<svg class="hn-yes" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.500 7.400 5.600 10.400 11.500 3.900"/></svg>'
const cross='<svg class="hn-no" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.500 3.500l7 7M10.500 3.500l-7 7"/></svg>'
const fileIcon='<svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1.500 1h5.600L10.500 4.400V13h-9z" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linejoin="round"/><path d="M7 1v3.600h3.500" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linejoin="round"/></svg>'
const fp=(bars,cls='')=>'<i class="hn-fp '+cls+'">'+bars.map(h=>'<i style="--h:'+h+'"></i>').join('')+'</i>'
const file=(extra='')=>'<span class="hn-file '+extra+'">'+fileIcon+'<b>updater.exe</b>'+fp(BARS.slice(0,5))+'</span>'
const diamond='<svg viewBox="0 0 20 20" aria-hidden="true"><rect x=".5" y=".5" width="19" height="19" rx="5" fill="#111c2f" stroke="#2a3a55"/><path d="M10 4.600 15.400 10 10 15.400 4.600 10Z" fill="none" stroke="#f97316" stroke-width="1.600"/><path d="M10 7.800 12.200 10 10 12.200 7.800 10Z" fill="#f97316"/></svg>'
// the three rings of the scope, with one lit: used beside Learn, Observe and Check
const ring=k=>'<svg class="hn-ring" viewBox="0 0 20 20" aria-hidden="true">'+[6,11,16].map((r,j)=>'<path d="M'+(2+r)+' 18A'+r+' '+r+' 0 0 0 2 '+(18-r)+'"'+(j===k?' class="on"':'')+'/>').join('')+'</svg>'

/* ---- scope: the product's Hunt Scope geometry. Three stage tracks (Learn, Observe, Check) cut by the cross, an even rim with one slot per technique ---- */
const rad=d=>d*Math.PI/180,pt=(r,a)=>(100+r*Math.cos(rad(a))).toFixed(2)+' '+(100+r*Math.sin(rad(a))).toFixed(2)
const arc=(r,a,b)=>'M'+pt(r,a)+'A'+r+' '+r+' 0 0 1 '+pt(r,b)
const TRACKS=[[36,47],[50,61],[64,75]],RIM=83,GAP=3.5/RIM*180/Math.PI,RIMLEN=rad(30-GAP)*RIM,fm=-75+30*F
let svg='<svg class="hn-dial" viewBox="0 0 200 200" fill="none" aria-hidden="true"><defs>'
for(let i=0;i<N;i++)svg+='<clipPath id="hnw'+i+'"><circle cx="100" cy="100" r="36"/></clipPath>'
svg+='</defs><g class="hn-tracks">'
for(const [a,b] of TRACKS){const m=(a+b)/2,hg=Math.asin(2.5/m)*180/Math.PI;for(let q=0;q<4;q++)svg+='<path d="'+arc(m,-90+q*90+hg,q*90-hg)+'" stroke-width="11"/>'}
svg+='</g><path class="hn-diamond" d="M100 89 111 100 100 111 89 100Z"/>'
for(let i=0;i<N;i++){
 const s0=-90+30*i+GAP/2,s1=-90+30*(i+1)-GAP/2,mid=-75+30*i
 svg+='<g class="hn-slot"'+(i===F?' data-f':'')+'><path class="hn-out" d="'+arc(80,s0,s1)+'"/><path class="hn-out" d="'+arc(86,s0,s1)+'"/><path class="hn-rim" d="'+arc(RIM,s0,s1)+'" stroke-width="7" stroke-dasharray="'+RIMLEN.toFixed(2)+'"/><g class="hn-wedge" clip-path="url(#hnw'+i+')">'+TRACKS.map(([a,b])=>'<path d="'+arc((a+b)/2,mid-8,mid+8)+'" stroke-width="11"/>').join('')+'</g></g>'
}
svg+='<path class="hn-halo" d="'+arc(RIM,-90+30*F+GAP/2,-90+30*(F+1)-GAP/2)+'"/><path class="hn-mark" d="'+arc(91.5,-90+30*F+GAP/2,-90+30*(F+1)-GAP/2)+'"/><circle class="hn-shock" cx="'+(100+RIM*Math.cos(rad(fm))).toFixed(2)+'" cy="'+(100+RIM*Math.sin(rad(fm))).toFixed(2)+'" r="0"/></svg>'

const caps=[
 ['Plan','One report, 12 sub-hunts','The AI maps a threat report to 12 MITRE ATT&CK techniques, one sub-hunt each.','I led the context engineering that lets our on-premises AI read these reports.'],
 ['Hunt','Query, miss, query again','Each sub-hunt writes its own query. Zero rows isn’t an all-clear, so it tries another source.','I tested hunts like this with mock attacks (red-teaming).'],
 ['Flag','The AI flags a threat','A name isn’t proof, so the AI compares each file’s hash, its digital fingerprint, with the report’s.','I set the product direction: show evidence, route uncertain findings to a person.'],
 ['Review','An analyst decides next','The verdict arrives with its evidence. The analyst adds what the AI couldn’t see, then decides.','I designed this guardrail: a person makes the final call.']]
const dash='<svg class="hn-no" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.500 7h7"/></svg>'
const ev=k=>'<div class="hn-ev" data-c="'+k+'"><span class="hn-ev-n"><b>'+TASKS[k][0]+'</b><small>'+TASKS[k][2].replace(' · ',' by ')+'</small></span>'+hex(HASHES[k])+'<span class="hn-ev-v"><em>'+tick+dash+'<span></span></em><i class="hn-tag">'+(k?'Threat':'Not flagged')+'</i></span></div>'
const TRAIL=[['Report','IOC 9f2c4e81a7d3…'],['Query','2 scheduled tasks launch it'],['Evidence','IOC hash · unsigned · Public path']]
const inner=
'<header class="hn-top"><div><span class="hn-eyebrow">Fictional example<i> · <span>simplified view, </span>not real data</i></span><strong>Follow one file through a threat hunt</strong><span class="hn-sub"><span>A threat hunt is a search for attackers who may already be inside a network.</span><span>The AI flagged the threat. A person decided what to do next.</span></span></div><button type="button" class="hn-ctrl"><svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg><span>Pause</span></button></header>'+
'<div class="hn-stage" data-scene="report" data-body="learn" data-review="idle" data-run="idle" data-tone="run" data-lead="pane" data-hit="false">'+
 '<div class="hn-console">'+
  '<div class="hn-bar">'+diamond+'<strong>Threat hunt</strong><code class="hn-id">H-0042</code><span class="hn-fic">Fictional</span><span class="hn-slot-in"><span class="hn-slot-ph">file from the report</span>'+file('hn-file-in')+'</span><span class="hn-run"><i></i><b></b></span></div>'+
  '<div class="hn-scope"><div class="hn-dialbox">'+svg+'</div><div class="hn-read"><strong></strong><span></span></div><div class="hn-legend">'+['Learn','Observe','Check'].map((t,k)=>'<span>'+ring(k)+t+'</span>').join('')+'</div></div>'+
  '<div class="hn-pane">'+
   '<div class="hn-scene hn-sc-report"><div class="hn-paper"><div class="hn-ph"><span>Threat intelligence report</span></div>'+
    '<div class="hn-ln" style="--w:86%"><u data-k="0" style="--l:6%;--s:30%"></u><u data-k="1" style="--l:52%;--s:34%"></u></div>'+
    '<div class="hn-ln" style="--w:100%"><u data-k="2" style="--l:30%;--s:38%"></u></div>'+
    '<p class="hn-quote">…the attackers <mark data-k="4">schedule this file to run later:</mark> '+file('hn-file-src')+'<code class="hn-ioc">SHA-256 9f2c4e81a7d3…</code></p>'+
    '<div class="hn-ln" style="--w:94%"><u data-k="3" style="--l:4%;--s:26%"></u><u data-k="5" style="--l:58%;--s:30%"></u></div>'+
    '<div class="hn-ln" style="--w:100%"><u data-k="6" style="--l:20%;--s:24%"></u><u data-k="7" style="--l:66%;--s:28%"></u></div>'+
    '<div class="hn-ln" style="--w:78%"><u data-k="8" style="--l:10%;--s:30%"></u><u data-k="9" style="--l:60%;--s:26%"></u></div>'+
    '<div class="hn-ln" style="--w:90%"><u data-k="10" style="--l:0%;--s:26%"></u><u data-k="11" style="--l:48%;--s:30%"></u></div>'+
   '</div></div>'+
   '<div class="hn-scene hn-sc-plan"><div class="hn-plan"><div class="hn-plan-h"><b>12 ATT&amp;CK techniques, 12 sub-hunts</b><span>run in parallel</span></div><ol>'+TECH.map(([id,name,t],i)=>'<li data-i="'+i+'"><i class="hn-box"></i><code>'+id+'</code><span>'+name+'</span><small>'+TACTICS[t]+'</small><em class="hn-pips"><i></i><i></i><i></i></em></li>').join('')+'</ol></div></div>'+
   '<div class="hn-scene hn-sc-card"><div class="hn-card">'+
    '<div class="hn-card-h"><code>T1053.005</code><b>Scheduled Task</b><em class="hn-pill"></em></div>'+
    '<ol class="hn-lock">'+
     '<li>'+ring(0)+'<b>Learn</b><p data-l="Learn"><span>Hypothesis: a scheduled task relaunches it.</span></p></li>'+
     '<li>'+ring(1)+'<b>Observe</b><p data-l="Observe"><span>Baseline: IT-signed copy. <i>Others suspect.</i></span></p></li>'+
     '<li>'+ring(2)+'<b>Check</b><p class="hn-say" data-l="Check"></p></li>'+
    '</ol>'+
    '<div class="hn-body">'+
     '<div class="hn-view hn-learn"><span class="hn-cap">From the report</span><p>“…the attackers <b>schedule this file to run later</b>”</p><div class="hn-learn-f">'+file('hn-file-learn')+'<code>SHA-256 9f2c4e81a7d3…</code></div><small>Technique runbook loaded: Scheduled Task</small></div>'+
     '<div class="hn-view hn-observe"><div class="hn-tile"><span class="hn-cap">Baseline</span><b>IT’s own updater</b><small>signed by IT</small><code>C:\\IT\\Tools\\</code></div><div class="hn-tile hn-tile-sus"><span class="hn-cap">Suspect</span><b>Same name, but…</b><small>unsigned, or a hash from the report</small><code>any other path</code></div></div>'+
     '<div class="hn-view hn-search">'+
      '<div class="hn-ask"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.600"/><path d="M10.600 10.600 14 14"/></svg><span class="hn-typed"></span><i class="hn-caret"></i></div>'+
      '<div class="hn-strip"><span class="hn-valid">'+tick+'validated · read-only</span><em class="hn-count"></em></div>'+
      '<div class="hn-results"><p class="hn-none"><span>No task-creation events in the log window.</span></p><ol class="hn-tasks">'+TASKS.map(([a,b,c])=>'<li><b>'+a+'</b><code>'+b+'</code><span>'+c+'</span></li>').join('')+'</ol></div>'+
     '</div><div class="hn-view hn-evid">'+
      '<div class="hn-ev hn-ev-ref"><span class="hn-ev-n"><b>Report IOC</b><small>in the report</small></span>'+hex(IOC)+'<span class="hn-ev-v"><small>SHA-256</small></span></div>'+
      ev(0)+ev(1)+
     '</div></div>'+
   '</div></div>'+
  '</div>'+
  '<div class="hn-chain"><div class="hn-chain-h">Attack chain<span>MITRE ATT&amp;CK tactics · one box per technique</span></div><div class="hn-chevs">'+TACTICS.map((t,k)=>'<div class="hn-chev" data-t="'+k+'"><div class="hn-cv"><b>'+t+'</b><small></small></div><div class="hn-boxes">'+TECH.map((x,i)=>x[2]===k?'<i class="hn-box" data-i="'+i+'"></i>':'').join('')+'</div></div>').join('')+'</div></div>'+
 '</div>'+
 '<div class="hn-human"><div class="hn-link"><svg viewBox="0 0 26 16" aria-hidden="true"><path d="M1 8h20"/><path d="M16 3l6 5-6 5"/></svg></div><div class="hn-review">'+
  '<div class="hn-rv-h"><span class="hn-avatar"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="5.200"/><path d="M6.500 27c1.200-5 5-7.400 9.500-7.400s8.300 2.400 9.500 7.400"/><path d="M8.600 14.500v-2a7.400 7.400 0 0 1 14.800 0v2"/><rect x="6.800" y="12.800" width="3" height="5" rx="1.300"/><rect x="22.200" y="12.800" width="3" height="5" rx="1.300"/><path d="M23.700 17.800c0 2.200-2 3.300-4.600 3.400"/></svg></span><div><strong>Analyst review</strong><span class="hn-rv-s"></span></div></div>'+
  '<div class="hn-fold hn-fold-idle"><div><p class="hn-idle">The AI flags threats.<br>A person decides what happens next.</p><div class="hn-sk"><i></i><i></i><i></i><i></i><b></b><b></b></div></div></div>'+
  '<div class="hn-fold hn-fold-body"><div>'+
   '<div class="hn-find"><div class="hn-find-h"><em class="hn-tag"><i>AI verdict</i>Threat</em><i class="hn-chip hn-chip-rv"></i></div><div class="hn-find-b"><b>Daily Update</b>'+file('hn-file-find')+'</div></div>'+
   '<div class="hn-trail-h">Why the AI flagged it</div>'+
   '<ol class="hn-trail">'+TRAIL.map(([a,b])=>'<li><i>'+tick+'</i><span><b>'+a+'</b>'+b+'</span></li>').join('')+'</ol>'+
   '<dl class="hn-qa"><div class="hn-q"><dt>AI asks</dt><dd>Is this an approved change?</dd></div><div class="hn-a"><dt>Analyst</dt><dd><span class="hn-ans"></span><i class="hn-caret"></i></dd></div></dl>'+
   '<div class="hn-acts"><button type="button" class="hn-act hn-pass" tabindex="-1">No action</button><button type="button" class="hn-act hn-go" tabindex="-1">'+tick+'<span></span></button></div>'+
  '</div></div>'+
 '</div></div>'+
 '<svg class="hn-cursor" viewBox="0 0 20 22" aria-hidden="true"><path d="M3 2v15l4.200-3.700 2.700 6 2.600-1.200-2.700-5.900H15.500z"/></svg>'+
 '<svg class="hn-wire" aria-hidden="true"><path pathLength="1"/><circle r="2.500"/></svg><span class="hn-fly hn-fly-file">'+file()+'</span><span class="hn-fly hn-fly-pill">Threat</span>'+
 '<span class="hn-dots">'+TECH.map(()=>'<i></i>').join('')+'</span>'+
'</div>'+
'<ol class="hn-caps">'+caps.map(([short,title,note,role],i)=>'<li data-state="'+(i?'next':'now')+'"><button type="button" aria-label="Play step '+(i+1)+': '+title+'"><span class="hn-bar-p"><i></i></span><span class="hn-num"><b>'+(i+1)+'</b><em>'+short+'</em></span><strong>'+title+'</strong><span class="hn-note">'+note+'</span><span class="hn-role"><b>My part</b>'+role+'</span></button></li>').join('')+'</ol>'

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
