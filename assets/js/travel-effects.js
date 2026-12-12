// A small transparent surface follows each boat. The same renderer handles the rail and enlarged view.
let random
function water(art,svg){
const ferry=!!svg.querySelector('.dl-ferry'),anchor=svg.querySelector('.wake-position')
const {min,max,floor,abs,sin,cos,PI}=Math
const length=ferry?23.1:11.1, tail=ferry?31:20, width=tail+length+4, span=ferry?145.97:140, period=ferry?25500:28600
const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:true})
canvas.className="water-layer";art.append(canvas)
let rate=0,buffer,last,scale=0
if(!random){
random=new Float32Array(256*256)
let seed=2071
for(let k=0;k<random.length;k++){seed=(1664525*seed+1013904223)>>>0;random[k]=seed/2147483648-1}
}
function noise(x,y,mask=255){
 let a=floor(x),b=floor(y),i=a&mask,j=(a+1)&mask,k=(b&255)<<8,l=((b+1)&255)<<8
 x-=a;y-=b;x=x*x*(3-2*x);y=y*y*(3-2*y)
 return (random[k+i]*(1-x)+random[k+j]*x)*(1-y)+(random[l+i]*(1-x)+random[l+j]*x)*y
}
function sat(x){return x<0?0:x>1?1:x}
function ridge(x){return 1/(1+x*x*1.6)}
// Each noise layer covers a whole number of its periods per crossing.
function paint(ms){
 const m=anchor.getCTM();if(!m?.a)return;const  x0=m.e/m.a,phase=(ms%period)/period,t=phase*2*PI
 const px=m.a, resolution=min(7,max(4,Math.ceil(px*1.22)))
 if(resolution!==rate||scale!==px){
   scale=px;rate=resolution
   canvas.width=Math.ceil(width*rate);canvas.height=10*rate
   canvas.style.width=canvas.width/rate*px+'px';canvas.style.height=10*px+'px'
   buffer=ctx.createImageData(canvas.width,canvas.height);last=-1
 }
 // Keep the departing wake on the far shore until it has dissipated.
 const copy=x0+span<120+tail,main=x0+length+4>0
 if(!main&&!copy){canvas.style.display=ghost.style.display='none';return}
 canvas.style.display='block'
 const start=(x0-tail)*px
 canvas.style.transform='translate3d('+start+'px,'+(m.f-4*px)+'px,0)'
 if(ms===last)return
 last=ms
 const data=buffer.data,w=canvas.width
 const water=phase*span
 const drift=sin(t*2)*1.15+.29*sin(t*10)
 const twist=cos(t*3)*.76
 // Field coordinates run from the stern towards the bow. The hull wave stays attached,
 // while turbulent texture moves aft relative to the hull.
 for(let i=0;i<w;i++){
  const x=(i+.5)/rate-tail,aft=max(0,-x),u=sat(x/length),q=aft/tail
  const outside=max(0,x-length),fade=(1-q)**1.45*sat(1-outside/3)
  const bend=sin(u*PI),edge=ferry? .16+.21*bend : .24+.43*bend
  // Prop wash spreads in uneven packets. Their centres drift astern relative to the boat.
  const surge=ferry?sin(.63*x+17*t)+.55*sin(.92*x+22*t):0
  const road=(.39+aft*.045)*(1+.19*surge)
  const stream= .1*sin(x*.56+13*t)+.06*cos(x*1.12+24*t)
  const dist=length-x
  const wake= (ferry?.042:.075)*dist
  const phase1=x*.47+11*t, phase2=x*.98+23*t
  const wave1=.55*sin(phase1)+.21*cos(phase2)+.24*sin(x*1.55+31*t)
  const under=sat((x+1.3)*.69)*sat((length+.82-x)*1.1)
  const churn=sat((1.5-x)*.54)
  const flare=sat(1-abs(x-length+.9)/3.5)
  const pos=x+water
  for(let j=0;j<canvas.height;j++){
   const y=(j+.5)/rate-4,idx=4*(j*w+i)
   data[idx+3]=0
   if(y< -2.7||y>4.8|| (x>1&&y<-.45) || (x<-2&&y>3.6) || (y<edge-.16&&x>.52&&x<length-.15))continue
   const n=noise(pos*(256/span),y*7.7+drift)
   const b=noise(pos*(64/span)+cos(t*4)*.4,y*2.8+twist,63)
   const h=noise(pos*(512/span)+.9*b,y*16+sin(6*t))
   const r=noise(pos*(128/span)+b*.48,y*4.6+drift,127)
   const chop=.55*n+.23*r+.22*h
   let red=0,green=0,blue=0,alpha=0
   function over(R,G,B,A){
    A=sat(A);let left=1-A;red=red*left+R*A;green=green*left+G*A;blue=blue*left+B*A;alpha=alpha*left+A
   }
   // Depth-compressed reflected hull: bands shear with the prevailing wave field.
   if(y>=edge-.14&&x>-2&&outside<2){
     const dy=y-edge,shift=.44*b+.66*n+.28*h+.14*wave1
     const hull=sat((x+.45+shift*(.45+dy))*1.28)*sat((length+.28-x+shift*(.3+dy))*1.26)
     if(hull>0){
      const z=dy*(1.02+shift*.47)+shift*.24
      let a=hull*sat(1-dy/(ferry?4.45:5.1))**1.5
      if(ferry){
       if(z<1.36)over(43,78,76,a*(.72+.16*chop)*sat((1.72-z)*1.9))
       else if(z<2.85)over(189,166,108,a*(.22+.18*r))
       else over(75,110,119,a*.4)
      }else{
       if(z<.7)over(82,82,110,a*.58)
       else if(z<1.54||z>2.64||u<.16||u>.69)over(224,214,208,a*(.58+.11*n))
       else over(99,98,122,a*.65)
      }
      over(ferry?33:68,ferry?62:67,ferry?69:89,.68*hull*sat(1-dy/.38))
     }
   }
   const pert=(.15*b+.14*chop+.09*wave1)
   const local=y-stream-pert
   const sy=abs(local)
   const shore=y>0?1:.49
   // Displacement from the bow and the wake shoulders. A highlight sits beside a trough.
   if(dist>-.9){
    let z=sy-wake*(y>0?1:.69)-.18
    let packet=sin(phase1*2+.43*b+y*1.7)*.38+.67*wave1
    let size=(ferry?.22:.205)+q*.15
    let crest=ridge(z/size)
    let trough=ridge((z-.23)/size)
    let a=shore*fade*sat(1.2*dist+.9)
    if(ferry){
      over(42,79,93,trough*a*(.38+.15*chop))
      over(227,237,228,crest*a*(.47+.38*packet+.24*h))
    }else{
      over(62,67,97,trough*a*(.42+.16*chop))
      over(231,221,207,crest*a*(.68+.32*packet+.14*chop))
    }
   }
   if(ferry){
    let d=sy/road
    let turbulence=.45*b+.44*n+.35*h+.22*r+.21*wave1+.17*surge
    let slurry=sat((1.03-d)*1.12+turbulence*.64)
    if(churn>0&&d<2.1){
     over(145,189,184,churn*fade*sat(1.22-d*.67)*(.74+.13*surge))
     over(234,243,235,churn*fade*slurry*(1.12+.34*chop))
     over(251,251,242,churn*fade*sat((turbulence-.08)*1.86)*sat(1.3-d))
    }
    if(y>=0&&x>-.7){
      let cut=y-edge-.13-.16*pert
      let bow=ridge(cut/(.13+.12*flare))*sat(1-outside*.66)
      over(226,239,231,bow*(.32+flare*.57+.27*n+.13*wave1))
    }
   }else{
    // Small craft: dark scallops alternating with reflected sky, no propeller foam.
    let f=churn*fade*sat(1-sy/(.79+.1*aft))
    const ripple=sin(x*2.62+54*t+.82*r+1.9*sy*sy+.4*sin(12*t))
    over(58,65,91,f*(.25+.17*b+.19*ripple))
    over(228,219,211,f*sat(.35*ripple+.15*chop+.15))
   }
   if(alpha>.006){data[idx]=red/alpha;data[idx+1]=green/alpha;data[idx+2]=blue/alpha;data[idx+3]=255*min(1,alpha)}
  }
 }
 ctx.putImageData(buffer,0,0)
 if(copy){
  ghost.style.display='block';if(ghost.width!==canvas.width){ghost.width=canvas.width;ghost.height=canvas.height}
  ghost.style.width=canvas.style.width;ghost.style.height=canvas.style.height
  ghost.style.transform='translate3d('+(start+span*px)+'px,'+(m.f-4*px)+'px,0)'
  ghost.getContext('2d').putImageData(buffer,0,0)
 }else ghost.style.display='none'
}
const ghost=document.createElement('canvas');ghost.className="water-layer";art.append(ghost)
return [ferry?'dl-ferry-pass':'lakePass',paint]
}
function lights(svg,$){
const {cos,sin,PI}=Math
function add(parent,tag,props){let el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(let [k,v] of Object.entries(props))el.setAttribute(k,v);parent.append(el);return el}
let clockName,tick
const r=x=>Math.round(x*100)/100
 const pearl=$('pearl'),root=pearl||$('harbour')
 clockName=pearl?'gz2-w':'lbw-r'
 let seed=913
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const lamps=pearl?[[40,3.5,1],[47,1,.27],[14,.7,.2],[72,.78,.18],[95,.93,.19]]:[[3.2,.7,.21],[9.6,.63,.3],[21.92,.95,.55],[38,.88,.51],[56,2.38,.86],[74.4,.81,.5],[87.52,.9,.45],[96.8,.66,.24],[104.6,.5,.22],[114.8,.65,.24]]
 const parts=[]
 root.replaceChildren()
 if(pearl)$('pods').replaceChildren()
 for(let [x,w,power] of lamps){
  const main=pearl&&x===40
  const g=add(root,'g',{fill:main?'#daaec0':'#ffdcaa'})
  let count=main?120:Math.round((pearl?13:21)+w*(pearl?8:21))
  let dots=[]
  for(let i=0;i<count;i++)dots.push([rand(),(rand()+rand()-1)*1.38,rand()*6.28,rand()*6.28,.45+.88*rand()])
  let paths=Array.from({length:6},(_,j)=>add(g,'path',{opacity:power*[.11,.2,.31,.43,.56,.73][j]}))
  parts.push({x,w,g,main,dots,paths})
 }
 let pods=pearl?Array.from({length:16},()=>add($('pods'),'use',{href:'#'+$('gz2-pod').id})):[]
 tick=phase=>{
  pods.forEach((p,i)=>{
   let a=(i*2*PI+phase)/16
   p.setAttribute('transform','translate('+r(60+7.87*cos(a))+' '+r(22+.83*sin(a))+') scale(.62)')
   p.setAttribute('opacity',.59+.31*sin(a))
  })
  if(pearl)parts[0].g.setAttribute('fill',getComputedStyle(svg.querySelector('.gz2-lat')).stroke)
  for(const {x,w,g,main,dots,paths} of parts){
    let d=['','','','','','']
    for(let [u,v,a,b,size] of dots){
     let pulse=(pearl?.46:.56)+.29*sin(a+phase*(pearl?7:4))+.18*sin(b+phase*(pearl?13:6))+.1*cos(phase*3+u*20)
     let depth=u+.012*sin(a+phase*3)
     let energy=pulse*(1.1-.42*u)
     if(energy<.1)continue
     const sx=x+w*(v*(.63+u)+.15*sin(b+phase*4)+.14*cos(phase*3+u*23))
     const sy=(pearl?64.65:55.1)+depth*(main?15.55:pearl?10:22)
     const width=(pearl?.26+w*.18:.38+w*.24)*size*(.71+1.5*pulse)*(.6+.96*u)
     const h=(pearl?.086+.14*u:.135+.18*u)*(.46+energy)
     d[Math.min(5,Math.floor(energy*6.15))]+='M'+r(sx-width)+' '+r(sy)+'q'+r(width)+' '+r(-h*1.4)+' '+r(2*width)+' '+r(.22*h)+'q'+r(-width)+' '+r(h*1.26)+' '+r(-2*width)+' '+r(-.22*h)+'Z'
    }
    paths.forEach((path,i)=>path.setAttribute('d',d[i]))
  }
 }
return [clockName,(ms,duration)=>tick(ms/duration*2*PI)]
}
function mist($){
const layers=['cdt','cdtB','cdtC'].map($)
const {sin,cos,PI}=Math
function clouds(time){
 let t=(time%12800)/12800*2*PI
 for(let n=0;n<3;n++){
  let d=''
  for(let i=0;i<=96;i++){
   let x=i*2/3,q=i/96*2*PI+n*2.1
   let h=3.3-2.43*cos(q-2.5)-1.21*sin(2*q+t+.6*n)-.73*cos(3*q+1.2-.7*n)-.54*sin(5*q-t+n)-.34*sin(8*q+t*2+n)-.15*sin(14*q+t*2)
   h+=.74*cos(t+q*2+n*3)+.32*sin(q*7+3*t+n)
   h+=n==0?-.85:n==1?.55:1.2
   d+=(i?'L':'M')+x.toFixed(2)+' '+h.toFixed(2)
  }
  layers[n].setAttribute('d',d+'V24H0Z')
 }
}
return ['chengdua-a',clouds]
}
function prepareBridge(art) {
  const bay = art.querySelector('.gg-bay');
  if (!bay || bay.firstChild) return;
  // Baked Golden Gate ripple paths, in hundredths of an SVG unit, grouped by drift phase.
  // Each 12-byte record is x:i16, y:u16, width:u16, two unsigned control-point
  // magnitude pairs, palette index and opacity percent. Preserve the reviewed curves.
  const inks = ['#584849', '#d8e5df', '#974b3c', '#3e6678', '#dfe7df', '#e1ebe8'];
  const phases = [
    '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'
  ];
  phases.forEach((phase, i) => {
    const bytes = new DataView(Uint8Array.from(atob(phase), c => c.charCodeAt(0)).buffer);
    const g = document.createElementNS(bay.namespaceURI, 'g');
    g.style.setProperty('--bay-period', 12.4 / (3 + i % 3) + 's');
    g.style.setProperty('--bay-delay', -i * .98 + 's');
    for (let j = 0; j < bytes.byteLength; j += 12) {
      const x = bytes.getInt16(j) / 100, y = bytes.getUint16(j + 2) / 100, w = bytes.getUint16(j + 4) / 100;
      const n = k => bytes.getUint8(j + k) / 100;
      const path = document.createElementNS(bay.namespaceURI, 'path');
      path.setAttribute('fill', inks[bytes.getUint8(j + 10)]);
      path.setAttribute('opacity', n(11));
      path.setAttribute('d', 'M' + x + ' ' + y + 'q' + n(6) + ' ' + -n(7) + ' ' + w + ' 0q' + -n(8) + ' ' + n(9) + ' ' + -w + ' 0Z');
      g.append(path);
    }
    bay.append(g);
  });
}

// Bind once per SVG. Phone and desktop exchange the same drawing on resize.
// Drive procedural detail from the site's existing animation clocks, including flick holds.
const bindings=new WeakMap(),visible=new Set(),active=new Map()
let frame=0
function bind(art){
 // Do not initialise water, lights or mist on tiles just passing through the viewport.
 if(!art.classList.contains('is-active') && art.closest('.mobile-journal-row')){
  active.delete(art)
  return
 }
 const svg=art.querySelector('svg')
 if(!svg)return
 const lookup=id=>svg.querySelector('#'+id+',#zoom-'+id)
 let state=bindings.get(svg)
 if(!state||state.art!==art){
  art.querySelectorAll('canvas.water-layer').forEach(el=>el.remove())
  let effect
  if(svg.querySelector('.gg-bay')){prepareBridge(art);return}
  if(lookup('cdtB'))effect=mist(lookup)
  else if(lookup('pearl')||lookup('harbour'))effect=lights(svg,lookup)
  else if(svg.querySelector('.wake-position'))effect=water(art,svg)
  else return
  state={art,effect}
  bindings.set(svg,state)
 }
 const [name,paint]=state.effect
 const clock=art.getAnimations({subtree:true}).find(a=>a.animationName===name)
 const ms=clock?.currentTime||0
 paint(ms,clock?.effect.getTiming().duration||+art.dataset.duration)
 active.delete(art)
 if(clock?.playState==='running'&&visible.has(art)&&art.classList.contains('is-active')){
  active.set(art,{clock,paint,last:ms,stamp:0})
  schedule()
 }
}
function schedule(){
 if(!frame&&!document.hidden&&active.size)frame=requestAnimationFrame(draw)
}
function draw(now){
 frame=0
 for(const [art,s] of active){
  const t=s.clock.currentTime
  if(t==null||!art.isConnected||!art.classList.contains('is-active')){active.delete(art);continue}
  // Limit actual paints during the rail's accelerated entrance. Always sample the last frame.
  const done=s.clock.playState!=='running'
  if((now-s.stamp>=32&&t!==s.last)||t<s.last||done&&t!==s.last){
   s.paint(t,s.clock.effect.getTiming().duration);s.last=t;s.stamp=now
  }
  if(done)active.delete(art)
 }
 schedule()
}
const visibility=new IntersectionObserver(entries=>{
 for(const e of entries){
  if(e.isIntersecting){visible.add(e.target);bind(e.target)}
  else{visible.delete(e.target);active.delete(e.target)}
 }
})
const observer=new MutationObserver(records=>{
 for(const art of new Set(records.map(r=>r.target))){
  if(!art.querySelector('svg')){
   art.querySelectorAll('canvas.water-layer').forEach(c=>c.remove())
   active.delete(art)
  }else if(visible.has(art))bind(art)
 }
})
function observe(art){
 visibility.observe(art)
 observer.observe(art,{attributes:true,attributeFilter:['class'],childList:true})
}
document.querySelectorAll('.chronology-trip .authored-scene').forEach(observe)
const viewer=document.querySelector('.scene-viewer__art')
if(viewer)new MutationObserver(records=>{
 for(const r of records){
  r.removedNodes.forEach(art=>{visibility.unobserve(art);visible.delete(art);active.delete(art)})
  r.addedNodes.forEach(art=>visibility.observe(art))
 }
}).observe(viewer,{childList:true})
document.addEventListener('scene-clock',({target})=>{if(visible.has(target))bind(target)})
document.addEventListener('animationstart',event=>{
 const art=event.target.closest('.scene-viewer .authored-scene')
 if(art&&visible.has(art)&&!active.has(art))bind(art)
})
document.addEventListener('visibilitychange',schedule)
