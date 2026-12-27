// Frame indices and 640 × 538 screen coordinates captured with the silent 24 fps MP4.
// A stroke includes only the contacts it reached. A volley cuts off the previous trace.
const flight = [[490,306],[488,323],[486,342],[484,363],[481,360],[479,357],[476,355],[474,354],[472,353],[464,313],[457,278],[450,249],[445,224],[440,203],[441,198],[444,199],[447,200],[450,203],[453,206],[456,210],[459,216],[462,222],[466,230],[469,239],[473,250],[477,262],[481,275],[485,290],[489,307],[494,325],[498,345],[503,368],[508,392],[513,416],[516,414],[520,413],[524,413],[527,414],[531,417],[535,420],[520,366],[507,322],[497,284],[487,253],[479,226],[471,203],[465,183],[459,167],[460,163],[462,163],[465,165],[467,167],[470,170],[473,175],[476,180],[479,187],[482,194],[485,203],[488,214],[492,225],[495,238],[499,253],[503,269],[506,287],[510,306],[515,328],[519,351],[523,377],[528,404],[532,418],[534,413],[537,410],[539,409],[504,358],[473,315],[446,279],[423,249],[403,223],[385,201],[369,183],[360,178],[353,178],[345,180],[337,182],[329,185],[321,190],[313,195],[304,202],[295,209],[285,218],[276,229],[266,240],[255,254],[252,258],[253,249],[254,241],[254,234],[255,229],[256,225],[256,222],[257,220],[257,219],[258,219],[258,220],[259,222],[259,225],[260,228],[260,233],[260,238],[260,248],[259,259],[258,271],[258,281],[257,278],[257,275],[256,274],[255,273],[255,273],[254,274],[253,276],[253,279],[252,283],[251,289],[251,295],[250,302],[249,310],[249,312],[246,279],[244,251],[240,237],[235,236],[230,235],[224,235],[218,237],[213,239],[207,242],[200,246],[194,251],[187,258],[181,266],[174,275],[166,285],[159,297],[151,311],[143,326],[134,343],[126,362],[116,382],[107,405],[98,422],[91,421],[83,422],[75,425],[67,429],[63,433],[84,402],[105,375],[124,352],[142,331],[158,313],[174,297],[189,283],[203,272],[215,262],[228,253],[239,246],[250,240],[260,236],[270,233],[280,230],[288,229],[297,229],[305,231],[313,238],[321,246],[329,255],[338,265],[346,277],[355,289],[361,292],[365,289],[370,288],[374,288],[377,288],[361,258],[348,233],[341,231],[333,230],[326,230],[318,230],[310,232],[301,234],[293,238],[284,242],[275,248],[265,255],[255,264],[247,272],[244,241],[241,214],[238,192],[236,172],[233,163],[228,162],[223,162],[217,163],[212,165],[206,168],[200,172],[195,177],[188,183],[182,191],[176,199],[169,209],[162,221],[155,234],[147,248],[140,264],[132,281],[123,301],[115,322],[106,345],[97,371],[88,398],[78,428],[75,438],[75,440],[75,441],[75,443],[75,444],[75,445],[75,446],[75,447],[75,447],[75,448],[75,448],[75,448],[75,448],[75,448],[75,448]]
const strokes = [[0,"Drive",81,1,[[4,484,365]],[]],[8,"Drive",100,0,[[14,439,199],[33,513,417]],[]],[39,"Drive",95,1,[[48,458,163],[69,530,420]],[]],[72,"Crosscourt",101,0,[[80,366,178]],[]],[93,"Volley drop",28,1,[[108,261,237],[112,258,282]],[[31,13],[57,12],[53,12]]],[126,"Drive",98,0,[[129,243,239],[149,100,422]],[]],[154,"Boast",62,1,[[155,63,431],[172,303,229],[179,358,293]],[[10,1],[10,1],[57,17],[49,23]]],[183,"Crosscourt",103,0,[[185,349,234]],[]],[197,"Drive",91,1,[[202,235,164],[225,75,436],[225,75,436]],[[32,12],[57,10],[14,1],[14,1]]]]
const examples = [
  [4,'Volley drop','I judge the touch by the first bounce. Here the volley takes the pace off a 101 km/h crosscourt and lands 66 cm from the front wall.'],
  [6,'Boast','I check the angle off the side wall. From the back left, the ball should cross the court and draw the opponent to the front right.'],
  [8,'Into the nick','I check how much the ball kicks up where the wall meets the floor. A clean nick should stay almost flat.']
]
const icon = (path, size=18) => `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`
const play = icon('M5 2l12 8-12 8z')
const pause = icon('M4 3h4v14H4zm8 0h4v14h-4z')

// Miniature plan views use the same contacts as the film, with the front wall at the right.
function diagram(index) {
  const path = strokes[index][5]
  return `<svg viewBox="0 0 58 38" aria-hidden="true"><path d="M1 1H57V37H1ZM24 1V37M1 19H24" fill="none" stroke="#72858a" stroke-width="1"/><polyline points="${path.join(' ')}" fill="none" stroke="#ffbf6e" stroke-width="2" stroke-linejoin="round"/><circle cx="${path[0][0]}" cy="${path[0][1]}" r="2.6" fill="#f0f6fa"/><circle cx="${path.at(-1)[0]}" cy="${path.at(-1)[1]}" r="3" fill="#82eed1"/></svg>`
}

export default function replay(clip, visible) {
  const panel = clip.closest('.pj-review'), choices = clip.closest('article').querySelector('.pj-shots')
  const trace = document.createElement('canvas')
  trace.width = 640
  trace.height = 538
  const ctx = trace.getContext('2d')
  const badge = document.createElement('output')
  clip.after(trace, badge)
  const controls = document.createElement('div')
  controls.className = 'pj-controls'
  controls.innerHTML = '<button type="button"></button><input type="range" aria-label="Scrub the rally" min="0" max="239" step="1"><span></span><button type="button" aria-label="Replay speed">1×</button><button type="button" aria-label="Show shot path" title="Show shot path" aria-pressed="true"><svg width="23" height="19" viewBox="0 0 23 19" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 16Q11 -7 20 13" stroke-dasharray="3 2"/><circle cx="20" cy="13" r="2" fill="currentColor"/></svg></button>'
  panel.append(controls)
  const [toggle,slider,timer,rate,line] = controls.children
  choices.innerHTML = '<header>Replay a shot<button type="button">Full rally</button></header><div>' +
    examples.map(([id,label])=>`<button type="button">${diagram(id)}${label}</button>`).join('') + '</div><p aria-live="polite"></p>'
  const buttons = [...choices.querySelectorAll('button')], note = choices.querySelector('p')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let first = 0, last = 239, active = 0, stopped = false, manual = false, request, current = -1, label = -1
  function select(which) {
    active = which
    const example = examples[which-1]
    first = which ? strokes[example[0]][0] : 0
    last = which ? (strokes[example[0]+1]?.[0] || 231)-1 : 239
    buttons.forEach((b,i) => b.setAttribute('aria-pressed',i===which))
    note.textContent = example?.[2] || 'Pick a shot to slow it down. The line follows the ball and the rings mark where it hits a wall or the floor.'
    slider.min = first
    slider.max = last
    clip.loop = !which
  }
  select(0)
  function load() {
    if (clip.src) return
    // Scrubbing can be the first interaction with a reduced-motion poster.
    clip.preload = 'auto'
    clip.src = clip.dataset.src
  }
  function sync() {
    if (visible() && !stopped && (manual || !still.matches)) {
      load()
      clip.play()?.catch(() => {})
    } else clip.pause()
  }
  function speed(n) {
    clip.defaultPlaybackRate = clip.playbackRate = n
    rate.textContent = n===1 ? '1×' : n===.5 ? '0.5×' : '0.25×'
    rate.title = 'Replay speed · '+n+'×'
  }
  function seek(n) {
    load()
    clip.currentTime = (n+.05)/24
    draw(n)
  }
  function start() {
    manual = true
    stopped = false
    sync()
  }
  buttons.forEach((b,i)=>b.onclick=()=>{
    select(i)
    speed(i ? .5 : 1)
    line.setAttribute('aria-pressed','true')
    seek(i ? first : 8)
    start()
  })
  slider.oninput = () => {
    stopped = true
    clip.pause()
    seek(+slider.value)
  }
  toggle.onclick = () => {
    if (!clip.paused) { stopped = true; clip.pause(); return }
    if (+slider.value>=last) seek(first)
    start()
  }
  rate.onclick = () => speed(clip.playbackRate===1 ? .5 : clip.playbackRate===.5 ? .25 : 1)
  line.onclick = () => {
    line.setAttribute('aria-pressed',line.getAttribute('aria-pressed')!=='true')
    draw(+slider.value)
  }
  function state() {
    const freeze = clip.paused
    toggle.innerHTML = freeze ? play : pause
    toggle.title = freeze ? 'Play replay' : 'Pause replay'
    toggle.setAttribute('aria-label',toggle.title)
  }
  function draw(i) {
    current = i
    slider.value = i
    timer.textContent = (i/24).toFixed(2)+' s'
    let id = strokes.length-1
    while (id && strokes[id][0]>i) id--
    const [from,name,kmh,amber,hits] = strokes[id], colour = amber ? '#ffbd60' : '#85f2dd'
    if (id!==label) {
      badge.style.color = colour
      badge.innerHTML = name+'<b>'+kmh+' km/h</b>'
      label = id
    }
    ctx.clearRect(0,0,640,538)
    if (line.getAttribute('aria-pressed')!=='true' || i>233) return
    const [x,y] = flight[i]
    const dot = (x,y,r,fill) => {
      ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI); ctx.fillStyle=fill; ctx.fill()
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.beginPath()
    let k=0
    for(let n=from; n<=i; n++) {
      while (hits[k]?.[0]===n) {
        const [,a,b]=hits[k++]
        ctx.lineTo(a,b)
      }
      ctx.lineTo(...flight[n])
    }
    ctx.strokeStyle='#031225ad';ctx.lineWidth=4;ctx.stroke()
    ctx.strokeStyle=colour;ctx.lineWidth=2;ctx.stroke()
    for(const [at,a,b] of hits) if(at<=i) {
      dot(a,b,5,'#051422')
      ctx.stroke()
      dot(a,b,1.8,'#fff')
    }
    dot(x,y,5,'#2b201f')
    dot(x,y,3.7,'#ffca63')
    dot(x-1,y-1,1.5,'#fff')
  }
  function update(time) {
    const i = Math.max(0,Math.min(239,Math.floor(time*24+.001)))
    if (clip.seeking || (active && i<first)) return
    if (active && !clip.paused && i>=last) {
      stopped = true
      clip.pause()
      seek(last)
    } else if (i!==current) draw(i)
  }
  // Follow decoded frames, and never schedule work for a paused or off-screen video.
  function follow() {
    if (!request && !clip.paused) request = clip.requestVideoFrameCallback((_,meta)=>{
      request = null
      update(meta.mediaTime)
      follow()
    })
  }
  clip.addEventListener('play',()=>{state(); if(clip.requestVideoFrameCallback) follow()})
  clip.addEventListener('pause',()=>{
    state()
    if (request) clip.cancelVideoFrameCallback(request)
    request = null
  })
  clip.addEventListener('seeked',()=>update(clip.currentTime))
  if(!clip.requestVideoFrameCallback) clip.addEventListener('timeupdate',()=>update(clip.currentTime))
  still.addEventListener('change',()=>{ manual=false; sync() })
  state()
  draw(clip.currentTime ? Math.min(239,Math.floor(clip.currentTime*24)) : 8)
  if (clip.requestVideoFrameCallback) follow()
  return {sync}
}
