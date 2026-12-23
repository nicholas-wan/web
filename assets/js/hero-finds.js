/* Hidden pictures in the homepage hero (22 Dec 2026, owner: "looks amazing"
   and "Yes, build it in"; study in lab/hidden-icons, version v7).
   Four amber points wait in the contour field. A hover or a tap on one makes
   some of the field's own lines leave it and become a picture that links to a
   page. There are only ever 34 lines (27 on phones): the ones left behind
   spread out and bend round the picture, and all of them go home when it
   closes. main.js loads this file after the page and owns the network behind
   it (window.heroNet, absent under reduced motion).
   The desktop court uses the plain preview until Play game. Other mouse
   pictures fetch their own scene on first hover, and a finger's first tap
   fetches the cats or the wall. */
(function () {
  'use strict';

  const el = tag => document.createElement(tag);
  const intro = document.getElementById('intro');
  const drawing = intro && intro.querySelector('.hero-contour');
  if (!drawing) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  // The pictures for a mouse keep playing for as long as they are open.
  const files = document.querySelector('script[data-finds]');
  let net, still, LOOP;
  // Which pictures fetch their own scene. A finger has the cats and the wall, a mouse has them all.
  const rich = id => !still && (fine || id === 'personal' || id === 'work');

  // Every line under a title is a fact from the page it opens.
  const ITEMS = {
    work: { label: 'Threat hunting', sub: 'Planning cut from days to hours', href: 'work#agentic-ai' },
    travel: { label: 'Travel', sub: 'Ten trips, mapped', href: 'travel' },
    personal: { label: 'Outside work', sub: 'Cats, home and community', href: 'personal' },
    projects: { label: 'SquashBot', sub: 'Court bookings in Telegram', href: 'projects#squashbot' }
  };
  // Where a picture's own edge is, in radii, so every caption keeps the same gap.
  const EDGE = { work: [1, 1], travel: [1, 1], personal: [0.8, 0.87], projects: [1.04, 0.87] };
  const liveEdge = { ...EDGE, work: [1, 0.92], personal: [1.04, 1] };

  // World Squash singles dimensions, in metres. The glass back is z = 0.
  const COURT = { width: 6.4, length: 9.75, front: 4.57, rear: 2.13, tin: 0.48, service: 1.78, short: 4.26, box: 1.6 };
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const INK = [92, 220, 204], PALE = [157, 244, 222], AMBER = '255,184,84', DARK = '6,20,22';
  const rgba = (colour, alpha = 1) => 'rgba(' + colour + ',' + alpha + ')';
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  const ease = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const mix = (a, b, t) => a + (b - a) * t;

  /* ---------- where the four sit ---------- */

  // The hero copy and the space round it. Nothing is ever drawn across the copy.
  function measure() {
    const o = intro.getBoundingClientRect();
    let left = 1e5, top = 1e5, right = -1e5;
    const textRect = e => { const range = document.createRange(); range.selectNodeContents(e); return range.getBoundingClientRect(); };
    intro.querySelectorAll('h1, [data-scramble-source], .portfolio-hero__scramble-support').forEach(e => {
      const rect = textRect(e);
      if (!rect.width) return;
      left = Math.min(left, rect.left);
      right = Math.max(right, rect.right);
      if (e.tagName === 'H1') top = rect.top;
    });
    // Its place in the layout: for its first 240ms the copy is held above the screen (a-hold in custom.css).
    const copy = intro.querySelector('.portfolio-hero__summary');
    const about = intro.querySelector('.hero-about'), aboutText = textRect(about), aboutBox = about.getBoundingClientRect();
    const nav = document.getElementById('nav').getBoundingClientRect();
    const docked = nav.height && nav.top > innerHeight / 2;
    let foot = Math.min(o.height, innerHeight);
    if (docked) foot = Math.min(foot, nav.top - o.top);
    if (aboutBox.width) foot = Math.min(foot, aboutBox.top - o.top);
    return {
      l: left - o.left, t: top - o.top, r: right - o.left, b: copy.offsetTop + copy.offsetHeight, w: o.width, h: o.height, foot,
      al: aboutText.left - o.left, ar: aboutText.right - o.left, bar: docked ? nav.top - o.top : 0
    };
  }

  // x, y: a picture's centre. r: its radius. Its caption sits under it, or
  // beside it where height is short (cy: the caption's own middle, if other).
  function spots(b) {
    const side = b.l, wide = innerWidth > innerHeight;
    if (side > 230 && wide && innerHeight > 500) {
      const r = Math.max(74, Math.min(168, side * 0.36, b.foot / 2 * 0.37));
      const x = Math.max(r + 26, Math.min(side * 0.5, side - r - 46));
      const y1 = b.foot * 0.27, y2 = b.foot * 0.715;
      // Slightly off a grid, so four points never read as a frame.
      return [['work', x, y1, 0, 0], ['travel', b.w - x, y1, 0.03, 0.035], ['personal', x, y2, 0.05, -0.012], ['projects', b.w - x, y2, 0.02, 0.008]].map(([id, px, py, dx, dy]) => {
        const moved = Math.max(r + 26, Math.min(b.w - r - 26, px + dx * side)), clear = r + 46;
        return { id, x: moved < b.w / 2 ? Math.min(moved, side - clear) : Math.max(moved, b.w - side + clear), y: py + b.foot * dy, r, place: 'under' };
      });
    }
    if (wide && innerHeight <= 500) {
      const r = Math.max(34, Math.min(66, side * 0.27));
      return [['work', Math.max(r + 12, side * 0.5)], ['travel', b.w - side * 0.5]].map(([id, x]) => ({ id, x, y: b.foot * 0.42, r, place: 'under' }));
    }
    const out = [], menu = document.getElementById('navPanelToggle');
    const menuBox = menu && menu.getBoundingClientRect(), menuFoot = menuBox ? menuBox.bottom : 56;
    const band = (a, z, ids) => {
      const r = Math.max(27, Math.min(88, (z - a) / 2 - 8, (b.w - 232) / 2));
      ids.forEach((id, i) => out.push({ id, x: i ? b.w - r - 22 : r + 22, y: (a + z) / 2, r, place: i ? 'left' : 'right' }));
    };
    band(Math.min(menuFoot, 70) + 2, b.t - 10, ['work', 'travel']);
    band(b.b + 8, b.foot - 6, ['personal', 'projects']);
    // Short phones: use the free space beside the menu button, and the corners beside About me.
    if (out[0].r < 60 && menuBox) {
      const r = Math.max(out[0].r, Math.min(66, (b.t - 20) / 2, (menuBox.left - 150) / 2, (b.w - 232) / 2)), y = b.t - 11 - r;
      if (r > out[0].r + 4) {
        Object.assign(out[0], { r, x: r + 16, y, cy: b.w > 480 ? y : Math.max(y, menuFoot + 24) });
        Object.assign(out[1], { r, x: menuBox.left - 12 - r, y });
      }
    }
    // Even when there is no room to enlarge the upper pair, Menu must
    // leave the Travel link and the whole drawn globe reachable.
    const trip = out[1];
    if (menuBox?.width && trip.y - Math.max(30, trip.r * 1.12) < menuFoot + 2 && trip.x + trip.r > menuBox.left) {
      const r = Math.min(trip.r, Math.max(20, (b.t - 14) / 2));
      Object.assign(trip, { r, x: menuBox.left - r - 12, y: Math.max(26, b.t - 10 - r) });
    }
    if (out[2].r < 60 && b.al > 60) {
      const r = Math.min(58, (b.al - 24) / 2, (b.w - b.ar - 24) / 2), y = b.b + 10 + r, cy = Math.min(y, (b.b + b.foot) / 2);
      if (r > out[2].r + 3 && y + r < Math.min(b.h, innerHeight) - 8) {
        Object.assign(out[2], { r, x: r + 12, y, cy });
        Object.assign(out[3], { r, x: b.w - r - 12, y, cy });
      }
    }
    return out;
  }

  /* ---------- finding one: mouse, tap, keyboard ---------- */

  let finds = [], focus = null, touched = 0, builtW = 0, builtH = 0, wait = 0, pressed = '', asked = 0;
  // gather: the light whose lines are gathering as a clue. gathers: how many have. hand: the mouse in the hero.
  let gather = null, gathers = 0, gatherAt = -7e3, hand = null;
  // Which pictures this visitor has opened, kept while the tab is open.
  const opened = new Set();
  try { (sessionStorage.heroFound || '').split(' ').forEach(id => id && opened.add(id)); } catch {}
  const spot = e => { const o = intro.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; };
  const reach = s => s.r < 46 ? Math.max(60, s.r * 2) : Math.max(88, Math.min(150, s.r * 1.1));
  const resize = (s, d) => { s.link.style.width = s.link.style.height = d + 'px'; };
  const shrink = s => { s.wide = false; resize(s, reach(s)); s.link.style.borderRadius = ''; };
  // Crossing a new point may cancel its opening, never the old picture's exit.
  let closing = 0, wall;

  function build() {
    if (full) return sizeCourt();
    if (focus?.loading) return;
    // A keyboard request can still be waiting for its script, before show()
    // sets focus. Preserve that link too when the motion preference changes.
    const changed = still !== motion.matches;
    const keyed = changed && finds.find(s => s.keyed);
    const active = changed && (keyed || focus);
    // A phone's address bar changes the height by less than this.
    if (!changed && innerWidth === builtW && Math.abs(innerHeight - builtH) < (fine ? 1 : 160)) return;
    still = motion.matches;
    LOOP = fine && !still;
    net = still ? null : window.heroNet;
    SCENES = still ? plain : LOOP ? live : touch;
    builtW = innerWidth;
    builtH = innerHeight;
    clearTimeout(wait);
    clearTimeout(closing);
    dropLayer();
    focus = null;
    finds.forEach(s => { s.link.remove(); s.tag.remove(); });
    const box = measure();
    finds = spots(box).map(s => Object.assign(s, { k: 0, v: 0, shy: 0, z: 1, near: 0, found: opened.has(s.id), hush: 0, swing: [0, 0] }));
    SCENES.work = !still && wall && wideEnough(finds[0]) ? wall : dial;
    finds.forEach(s => addLink(s, box));
    if (net) { net.quiet(false); net.plant(finds); }
    layout(box);
    if (active) {
      const next = finds.find(s => s.id === active.id);
      if (next && keyed) next.link.focus({ preventScroll: true });
      else if (next && still) show(next);
    }
    wake();
  }

  function addLink(s, box) {
    const court = LOOP && s.id === 'projects';
    const item = ITEMS[s.id], link = el('a'), tag = el(court ? 'div' : 'a');
    s.link = link;
    s.tag = tag;
    link.className = 'hero-find';
    tag.className = 'hero-find__caption';
    link.href = item.href;
    if (!court) tag.href = item.href;
    link.setAttribute('aria-label', item.label + '. ' + item.sub);
    tag.tabIndex = -1;
    tag.innerHTML = '<b>' + item.label + '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8M6.5 2.5 10 6 6.5 9.5"/></svg></b><small>' + item.sub + '</small>';
    if (court) {
      const b = tag.firstChild, project = el('a');
      project.href = item.href;
      project.append(...b.childNodes);
      s.play = el('button');
      s.play.type = 'button';
      s.link.setAttribute('aria-label', 'Squash preview. Tab to Play game.');
      s.play.className = 'court-play';
      s.play.textContent = 'Play game';
      s.play.onclick = () => {
        if (full) return exitCourt();
        if (s.loading) return;
        clearTimeout(wait);
        s.loading = true;
        s.play.textContent = 'Loading…';
        ready(s, () => {
          s.loading = false;
          // If the preview closed while the match was on its way, the
          // button must not come back still saying Loading.
          if (focus !== s) { s.play.textContent = 'Play game'; return build(); }
          if (!matchScene) {
            s.play.textContent = 'Retry game';
            build();
            return;
          }
          s.play.textContent = 'Play game';
          play(s);
        }, true);
      };
      b.append(s.play, project);
      tag.addEventListener('focusout', e => {
        if (!full && focus === s && !tag.contains(e.relatedTarget) && e.relatedTarget !== link) show(null);
      });
      link.addEventListener('dragstart', e => e.preventDefault());
    }
    link.style.left = s.x + 'px';
    link.style.top = s.y + 'px';
    resize(s, reach(s));
    intro.append(link, tag);

    // The headline is widest below the name. Keep the caption in the free
    // corner above the dial, independent of the headline entrance animation.
    const above = s.id === 'work' && innerHeight <= 500 && innerWidth <= 700 && s.place === 'under';
    if (above && innerWidth < 600) {
      tag.style.width = '138px';
      tag.lastChild.style.whiteSpace = 'normal';
    }
    const edge = (rich(s.id) ? liveEdge : EDGE)[s.id];
    const w = tag.offsetWidth, h = tag.offsetHeight, gap = s.r * edge[0] + 13;
    const x = s.place === 'under' ? s.x - w / 2 : s.place === 'right' ? s.x + gap : s.x - gap - w;
    let y = above ? Math.max(8, s.y - s.r - 14 - h) : s.place === 'under' ? s.y + s.r * edge[1] + 14 : (s.cy || s.y) - h / 2;
    // Beside a small picture the second line can reach the top of the name.
    if (s.id === 'work' && s.place === 'right' && x + w > box.l) y = Math.max(8, Math.min(y, box.t - h - 6));
    tag.style.textAlign = s.place === 'under' ? 'center' : s.place === 'left' ? 'right' : 'left';
    tag.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px';
    tag.style.top = y + 'px';
    s.box = { x: tag.offsetLeft, y: tag.offsetTop, w, h };

    const mouse = (el, type, run) => el.addEventListener(type, e => { if (e.pointerType === 'mouse') run(e); });
    mouse(link, 'pointerenter', e => {
      if (full || s.returning) return;
      // A page that scrolls under a still hand sends no move, so the picture learns here where the hand is.
      s.mouse = spot(e);
      const came = performance.now();
      s.over = came;
      s.away = false;
      clearTimeout(wait);
      if (focus === s) {
        clearTimeout(closing);
        // Crossing back from the caption is intentional, even if the last
        // point inside the picture was only a few pixels from this one.
        if (s.led) {
          if (s.id === 'personal') s.idle = 0;
          s.held = true;
          return;
        }
      }
      ready(s, () => {
        if (s.over !== came || full) return;
        s.held = rich(s.id) && !!SCENES[s.id].live && (s.led || s.k < 0.06);
        if (s.held) s.led = true;
        wait = setTimeout(() => show(s), Math.max(0, 90 - performance.now() + came));
      });
    });
    function track(e) {
      if (still) return;
      drag(e);
      if (e.pointerType !== 'mouse') {
        // A finger drawn across the picture leads the light too.
        if (focus === s && s.goal) { s.goal = spot(e); s.idle = 0; }
        return;
      }
      // Keyboard previews play on their own until the first mouse movement.
      const scene = SCENES[s.id];
      if (s.keyed && focus === s && !s.led && scene.take) {
        scene.take(s);
        s.led = s.held = true;
        s.idle = 0;
        expand(s);
      }
      const at = spot(e);
      // A hand that rests still trembles, so only a real move or a lively wiggle counts.
      if (s.mouse) s.stir = (s.stir || 0) + Math.hypot(at[0] - s.mouse[0], at[1] - s.mouse[1]);
      s.mouse = at;
      // Paris and Düsseldorf can be only five pixels apart. Ignore one-pixel
      // jitter without making a deliberate move to the next city wake too late.
      const travel = s.id === 'travel', distance = s.parked && Math.hypot(at[0] - s.parked[0], at[1] - s.parked[1]);
      if (!s.parked || (travel ? distance > Math.max(1, s.r / 32) : s.stir > 16 || distance > 14)) {
        s.parked = at;
        s.idle = 0;
      } else if (travel && s.dark === 1) return;
      if (s.k && !layer) wake();
    }
    // The globe turns under a hand that drags it, and runs on a little when let go. s.swing: how far it has been turned,
    // in degrees. A finger that starts upwards or downwards still scrolls the page.
    function drag(e) {
      const g = s.grab, at = spot(e), now = performance.now();
      if (!g || e.pointerId !== g.id) return;
      if (!g.on) {
        if (Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) < 5) return;
        g.on = s.spun = true;
        link.setPointerCapture(g.id);
      } else {
        const by = [g.at[0] - at[0], at[1] - g.at[1]].map(d => d / s.r / RAD), dt = Math.max(4, now - g.t);
        s.swing = s.swing.map((v, i) => v + by[i]);
        s.fling = s.fling.map((v, i) => Math.max(-0.14, Math.min(0.14, mix(v, by[i] / dt, 0.35))));
      }
      g.at = at;
      g.t = now;
      s.idle = 0;
      wake();
    }
    if (s.id === 'travel') {
      link.draggable = false;
      link.addEventListener('pointerdown', e => {
        s.spun = false;
        if (focus !== s || still || e.button) return;
        s.grab = { id: e.pointerId, at: spot(e), t: performance.now() };
        s.fling = [0, 0];
      });
      ['pointerup', 'pointercancel'].forEach(type => link.addEventListener(type, () => {
        // A hand that stopped before it let go leaves the globe where it is.
        if (s.grab && performance.now() - s.grab.t > 60) s.fling = [0, 0];
        s.grab = null;
      }));
    }
    link.addEventListener('pointermove', track);
    function leave(ms) {
      if (full) return;
      s.onTag = s.over = s.held = false;
      clearTimeout(wait);
      if (focus !== s || s.loading || tag.contains(document.activeElement)) return;
      clearTimeout(closing);
      closing = setTimeout(() => show(null), ms);
    }
    mouse(link, 'pointerleave', () => leave(260));
    mouse(tag, 'pointerenter', () => {
      if (focus !== s) return;
      clearTimeout(closing);
      // Keep the last city or monitor lit while the pointer rests on the caption.
      if (s.led && (s.id === 'travel' || s.id === 'work')) s.held = true;
      // The cats park the point between the paws as before. Let them doze
      // there without treating the caption as mouse input to the picture.
      // The globe goes back to the last city it met.
      s.onTag = s.id === 'personal' || s.id === 'travel';
    });
    mouse(tag, 'pointerleave', () => leave(220));
    link.addEventListener('focus', () => { if (!s.returning && link.matches(':focus-visible')) { s.keyed = true; ready(s, () => { if (s.keyed) show(s); }); } });
    link.addEventListener('blur', e => { if (!full && focus === s && s.keyed && !tag.contains(e.relatedTarget)) show(null); s.keyed = false; });
    // With a finger the first tap shows the picture, and each later one plays
    // what happens next. The caption is the way to the page.
    // The cats and the wall follow the finger: the light goes where it taps.
    if (!LOOP) link.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') ready(s, () => {}); });
    link.addEventListener('click', e => {
      if (s.spun) return e.preventDefault();
      if (court) {
        e.preventDefault();
        show(s);
        s.tag.classList.add('is-on');
        s.play.focus({ preventScroll: true });
        return;
      }
      const at = pressed ? spot(e) : [s.x, s.y], now = performance.now();
      if (focus !== s && (pressed ? pressed !== 'mouse' : !fine)) {
        e.preventDefault();
        if (LOOP) show(s);
        else reveal(s, at);
      } else if (focus === s && !LOOP && !still && pressed && pressed !== 'mouse') {
        e.preventDefault();
        const scene = SCENES[s.id];
        s.touch = [...at, s.act = now];
        if (s.led) {
          s.goal = scene.tap?.(s, at) || at;
          s.idle = 0;
        } else {
          // The globe can turn before a waiting tap is played, so settle which city was touched now.
          s.tap = [...at, now, scene.aim?.(s, ...at)];
        }
      }
    });
  }

  // Only Play game fetches the match. Both scenes share the same nine lines.
  let full, matchScene, muted = false, level = 0, pro = false;
  function play(s) {
    if (full || !matchScene) return;
    SCENES.projects = matchScene;
    clearTimeout(wait);
    clearTimeout(closing);
    dropLayer();
    s.held = s.led = true;
    s.keyed = s.over = false;
    show(s);
    s.caption = s.tag.querySelector('small').textContent;
    s.k = 1;
    s.v = 0;
    s.idle = s.dark = 0;
    borrow();
    s.lines.forEach((f, i) => carry(s, f, i, base[s.taken[i]]));
    const d = el('dialog'), scene = SCENES[s.id];
    d.className = 'court-focus';
    d.setAttribute('aria-label', 'Squash game');
    const help = s.help = el('div');
    help.className = 'court-help';
    help.id = 'court-help';
    d.innerHTML = '<div class="court-key"></div><span class="sr-only" role="status"></span><style></style>';
    s.note = d.firstChild;
    s.status = d.children[1];
    // The match brings its own styles, and they leave with the dialog.
    d.lastChild.textContent = scene.css;
    const again = s.again = el('button');
    again.className = 'court-play';
    again.type = 'button';
    again.textContent = 'Play again';
    s.play.textContent = 'Exit game';
    const mute = s.mute = el('button');
    mute.type = 'button';
    mute.className = 'court-play';
    function volume() {
      s.silent = muted;
      mute.title = muted ? 'Unmute sound' : 'Mute sound';
      mute.setAttribute('aria-label', mute.title);
      const waves = muted ? 'M15 9l6 6m0-6-6 6' : 'M15 8q4 4 0 8m3-11q7 7 0 14';
      mute.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" style="width:20px;height:20px;margin:0;vertical-align:middle"><path d="M3 9h4l5-4v14l-5-4H3z ' + waves + '" stroke="currentColor" stroke-linejoin="round"/></svg>';
      s.audio?.mute(muted || s.away);
    }
    volume();
    mute.onmousedown = e => e.preventDefault();
    mute.onclick = () => {
      muted = !muted;
      volume();
      if (!s.game?.over) canvas.focus({ preventScroll: true });
    };
    s.play.before(mute);
    s.tag.classList.add('is-on');
    canvas.removeAttribute('aria-hidden');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Squash court. Choose a shot to play. Escape pauses, then exits.');
    canvas.setAttribute('aria-describedby', help.id);
    intro.append(d);
    // Restore the shot clock from the input event, excluding time spent paused.
    full = { s, d, keys: new Set(), start: performance.now(), wake, resume() {
      if (s.game) s.game.t = performance.now();
      wake();
    } };
    d.append(canvas, s.tag, help);
    d.showModal();
    net?.cover(true);
    // The game reads its difficulty once, before the first serve.
    const levels = el('div'), hint = el('div');
    levels.className = 'court-level';
    levels.setAttribute('role', 'group');
    levels.setAttribute('aria-label', 'Difficulty');
    try { pro ||= localStorage.getItem('squash.pro') === '1'; } catch {}
    const choices = scene.levels.map((name, i) => {
      const choice = el('button');
      choice.type = 'button';
      choice.className = 'court-play';
      choice.textContent = name;
      choice.onclick = () => {
        if (!s.waiting && !s.game?.over) return;
        level = i;
        if (s.waiting) startGame();
        else {
          selectLevel();
          again.focus({ preventScroll: true });
        }
      };
      return choice;
    });
    levels.append(...choices, hint);
    d.append(levels);
    function selectLevel(unlocked = false) {
      choices.forEach((choice, i) => choice.setAttribute('aria-pressed', i === level));
      choices[2].disabled = !pro;
      hint.textContent = unlocked ? 'Pro unlocked' : !pro ? 'Beat Competitive to unlock Pro' : '';
      levels.hidden = false;
    }
    s.report = () => {
      const g = s.game;
      if (!s.waiting && !levels.hidden) levels.hidden = true;
      if (!g.over) return;
      const unlocked = !pro && s.level === 1 && g.points > g.bot;
      if (unlocked) {
        pro = true;
        try { localStorage.setItem('squash.pro', '1'); } catch {}
        s.status.textContent += '. Pro unlocked';
      }
      selectLevel(unlocked);
      const summary = el('div');
      summary.className = 'court-sum';
      summary.innerHTML = scene.summary(g, unlocked);
      help.replaceChildren(summary, again);
      again.focus({ preventScroll: true });
    };
    function startGame() {
      selectLevel();
      s.level = level;
      // The winner of a game serves first in the next.
      s.botFirst = s.game?.over ? s.game.bot > s.game.points : s.waiting && s.botFirst;
      s.game = null;
      s.held = '';
      s.aim = s.heldAim = s.swap = 0;
      s.next = s.dir = null;
      s.seed = 1 + Math.floor(Math.random() * 2147483646);
      s.away = s.waiting = true;
      full.keys.clear();
      s.status.textContent = '';
      help.innerHTML = scene.help;
      canvas.focus({ preventScroll: true });
      wake();
    }
    again.onclick = startGame;
    startGame();
    sizeCourt();
    d.oncancel = e => { e.preventDefault(); escapeCourt(); };
    scene.keyboard(full, canvas);
    canvas.onblur = pauseCourt;
    s.rest = () => { pauseCourt(); wake(); };
  }
  function sizeCourt() {
    const { s, d } = full, w = d.clientWidth, h = d.clientHeight;
    full.x = w / 2;
    // Leave room above the front wall for difficulty and below the glass for calls.
    full.y = (h - 14) / 2;
    full.scale = Math.max(35, Math.min(Math.max(w * .54, w - 426) / 2.1, (h - 154) / 1.8, 570)) / s.r;
    canvas.width = w * DPR;
    canvas.height = h * DPR;
    wake();
  }

  function pauseCourt() {
    if (!full) return;
    const { s, keys } = full;
    s.away = true;
    s.audio?.mute(true);
    s.heldAim = s.swap = 0;
    if (s.held) s.release = s.game?.w;
    s.held = '';
    s.help.querySelectorAll('.down').forEach(k => k.classList.remove('down'));
    keys.clear();
    s.dir = null;
  }
  // Escape in a live rally pauses it, so a slip of the hand does not
  // throw the match away. Escape again, or at any other time, leaves.
  // A dialog's own cancel event can follow the key press that caused it.
  let escaped = 0;
  function escapeCourt(key) {
    const now = performance.now(), { s } = full;
    if (key) escaped = now;
    else if (now - escaped < 80) return;
    if (s.away || s.game?.over) return exitCourt();
    pauseCourt();
    wake();
  }
  function exitCourt() {
    if (!full) return;
    const { d, s } = full;
    // Closing a native dialog restores its opener synchronously. Keep that
    // focus event from immediately reopening the picture.
    s.returning = true;
    full = null;
    s.audio?.close();
    s.audio = null;
    s.mute.remove();
    s.mute = null;
    SCENES.projects = preview;
    s.game = null;
    s.tag.querySelector('small').textContent = s.caption;
    s.tag.classList.remove('is-playing');
    delete s.tag.dataset.call;
    delete s.tag.dataset.decision;
    s.waiting = s.away = s.held = s.led = false;
    s.play.textContent = 'Play game';
    s.note = s.again = s.help = s.status = s.report = s.rest = null;
    canvas.onblur = null;
    canvas.setAttribute('aria-hidden', 'true');
    for (const a of ['tabindex', 'aria-label', 'aria-describedby']) canvas.removeAttribute(a);
    d.close();
    drawing.after(canvas);
    s.link.after(s.tag);
    d.remove();
    net?.cover(false);
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    s.link.style.cursor = '';
    clearTimeout(wait);
    show(null);
    build();
    const point = finds.find(o => o.id === s.id);
    if (point && !pressed) {
      point.returning = true;
      point.link.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => { if (point) point.returning = false; });
  }
  function drawCourt(t) {
    const { s, scale, x, y, start } = full;
    const u = smooth(0, 1, (t - start) / 340), k = mix(1, scale, u);
    cx.resetTransform();
    cx.clearRect(0, 0, canvas.width, canvas.height);
    cx.setTransform(DPR * k, 0, 0, DPR * k, (mix(s.x, x, u) - k * s.x) * DPR, (mix(s.y, y, u) - k * s.y) * DPR);
    cx.lineJoin = 'round';
    canvas.style.cursor = '';
    foreground(t, [s], 0, () => 0, () => 1);
  }

  window.addEventListener('blur', pauseCourt);

  // A hover can request an illustration. Only an explicit activation can
  // upgrade the court, and a failed download leaves a working preview.
  const parts = window.heroPictures;
  // A smaller screen cannot fit the projected verdict. Keep the dial there.
  const wideEnough = s => s.r >= (fine ? 96 : 48);
  function ready(s, run, launch = false) {
    const id = s.id, src = rich(id) && files && files.dataset[id];
    if (!src || (s.play && (!launch || matchScene)) || (id === 'work' && (!wideEnough(s) || wall))) return run();
    parts.load(id, src, launch).then(() => {
      if (!finds.includes(s)) return;
      if (parts[id] && (launch || !s.k || s.gathered)) {
        parts[id](HERO);
        delete parts[id];
        if (launch) {
          matchScene = SCENES.projects;
          SCENES.projects = preview;
        } else {
          if (id === 'work') SCENES.work = wall = live.work;
          fit(s);
        }
      }
      run();
    });
  }

  function expand(s) {
    // Keep the back corners and the path down to Play inside one hit area.
    resize(s, Math.max(reach(s), s.r * (s.play ? 2.16 : s.goal ? 2.08 : s.led ? 2.24 : 2)));
    s.link.style.borderRadius = s.play ? '5%' : s.led ? '22%' : '';
  }

  // With a finger the light goes where it was tapped.
  function reveal(s, at) {
    s.touch = [...at, performance.now()];
    const mine = ++asked;
    ready(s, () => {
      if (mine !== asked) return;
      if (SCENES[s.id].live && (s.led || s.k < 0.06)) {
        s.led = s.held = true;
        s.goal = at;
        s.idle = 0;
      }
      show(s);
    });
  }

  function show(s) {
    if (full || s === focus || (s && focus?.loading)) return;
    gather = null;
    clearTimeout(closing);
    if (s && !s.lines) fit(s);
    const now = performance.now();
    focus = s;
    touched = now;
    finds.forEach(o => {
      if (o === s) {
        o.wide = false;
        if (!o.found) {
          o.found = true;
          opened.add(o.id);
          try { sessionStorage.heroFound = [...opened].join(' '); } catch {}
        }
        // Caught while it is still closing, a picture carries on from where it was.
        if (o.k < 0.05) o.t0 = now;
        o.act = now;
        expand(o);
      } else {
        o.tag.classList.remove('is-on');
        o.tap = null;
        if (o.goal) o.held = false;
        if (o.game) { o.held = false; o.away = false; }
        // A mouse that slips off a picture can catch it again until it has mostly gone.
        o.wide = !s && o.led && o.k > 0.3;
        if (!o.wide) shrink(o);
      }
      // A point under the open caption hides and lets the caption take the press.
      const c = s && s.box, under = !!s && o !== s && o.x > c.x - 14 && o.x < c.x + c.w + 14 && o.y > c.y - 14 && o.y < c.y + c.h + 14;
      o.link.style.pointerEvents = under ? 'none' : '';
      o.hush = under || o === s ? Infinity : o.hush === Infinity ? now + 700 : o.hush;
    });
    if (net) {
      net.quiet(!!s);
      if (s) net.find(s.id, s.x, s.y);
    }
    wake();
  }

  // k runs from 0 to 1 while a picture opens and back when it is left. It has
  // a speed of its own, so a change of mind turns it round without a jolt.
  function step(dt, now) {
    finds.forEach(s => {
      const point = net && net.at(s.id);
      if (point) {
        point.threat.mute = now < s.hush || s.k > 0;
        if (s.k > 0) s.open = true;
        else if (s.open && s !== focus) { s.open = false; point.threat.found = 0; point.threat.seen = 0; }
      }
    });
    finds.forEach(s => {
      // A tapped light crosses quickly and lands softly, so that eyes and paws can follow it.
      if (s.goal) s.mouse = (s.mouse || s.goal).map((c, i) => mix(c, s.goal[i], 1 - Math.exp(-dt / 90)));
      s.hold = s.led && s.mouse ? clamp((s.hold || 0) + (s.held ? dt / 220 : -dt / 420)) : 0;
      if (s.led && s !== focus && !s.held && !s.k && !s.hold) { s.led = false; s.mouse = s.parked = s.goal = null; }
      // Holding still puts the lights out, moving brings them back at once. A picture that plays by itself sets s.dusk.
      // A stationary first hover must have time to land before the globe goes dark.
      // After a tap there is no hand on the picture, so the lights stay on about twice as long.
      s.idle = s.id === 'travel' && s.k < 1 ? 0 : (s.idle || 0) + dt / (s.goal ? 2200 : 1000);
      s.stir = (s.stir || 0) * Math.exp(-dt / 300);
      const dusk = s.led ? +(s.k === 1 && (s.held || s.onTag) && s.idle > 1.3) : s.k ? s.dusk || 0 : 0;
      s.dark = !s.k ? 0 : s.led ? clamp((s.dark || 0) + (dusk ? dt / 1500 : -dt / 260)) : dusk;
      if (s.fling && !s.grab) {
        s.swing = s.swing.map((v, i) => v + s.fling[i] * dt);
        s.fling = Math.hypot(...s.fling) < 0.002 ? null : s.fling.map(v => v * Math.exp(-dt / 320));
      }
      if (s.fling) s.act = now;
      s.link.style.cursor = s !== focus ? '' : s.id === 'travel' ? s.grab?.on ? 'grabbing' : 'grab' : s.held && s.hold > 0.5 ? 'none' : '';
      if (s.wide && s.k < 0.3) shrink(s);
      const on = s === focus, was = s.k, clue = !focus && gather?.s === s;
      // A gathering is a smaller, fainter start to a picture: s.shy eases between the two and s.z is its size.
      if (on) s.gathered = false;
      s.shy = mix(s.shy, s.gathered ? 1 : 0, clue && !was ? 1 : 1 - Math.exp(-dt / 170));
      if (s.shy < .002) s.shy = 0;
      s.z = 1 - (small ? .5 : .46) * s.shy;
      if (still) s.k = +on;
      else {
        const duration = s.play ? 900 : 1400;
        const to = on ? (was || hasRoom(s) ? 1 / duration : 0) : clue ? (s.k < .46 ? 1 / 2300 : 0) : -1 / (focus ? 420 : s.gathered ? 1500 : 800);
        s.v += (to - s.v) * (1 - Math.exp(-dt / 110));
        s.k = clamp(s.k + s.v * dt);
        if (!s.k || s.k === 1) s.v = 0;
        // The lines gather, rest for half a second and go home.
        if (clue && s.k >= .46 && now - (gather.top ||= now) > 520) gather = null;
        if (!s.k && !clue) s.gathered = false;
      }
      // The lines lean in to a waiting light as the mouse comes near it.
      const near = hand && !focus && !s.k ? smooth(300, 60, Math.hypot(hand[0] - s.x, hand[1] - s.y)) : 0;
      if (Math.abs(near - s.near) > .003) { s.near = mix(s.near, near, 1 - Math.exp(-dt / 130)); stale = true; }
      else s.near = near;
      if (!s.k) { s.swing = [0, 0]; s.fling = s.grab = null; }
      // Fade Play in during the fold so it is ready when the court settles.
      const reveal = s.play ? .55 : s.id === 'personal' || s.id === 'projects' ? .72 : .64;
      if (on && s.k > reveal) s.tag.classList.add('is-on');
      if ((on || clue) && was === 0) {
        Object.assign(s, { t0: now, act: now, n: 0, tap: null, shot: null, old: null, marks: [9], stop: null });
        if (!LOOP) s.tag.lastChild.textContent = ITEMS[s.id].sub;
      }
      // One tap waits for a picture that is still busy with the last.
      if (on && s.tap && s.k === 1 && SCENES[s.id].next?.(s, now, ...s.tap)) {
        s.n++;
        s.b0 = s.act = now;
        s.tap = null;
      }
    });
  }

  // A visitor who has not opened one yet sees the lines gather round a waiting light and let go: the start of its
  // picture, small and faint. Once at each light, seven seconds apart, and never again after the first one is opened.
  function hint(now) {
    // A resize plants the lights again, so a gathering under way is over.
    if (gather && !finds.includes(gather.s)) gather = null;
    if (!net || still || full || focus || gather || gathers > 3 || now - touched < 3000 || now - gatherAt < 7000 || finds.some(s => s.found)) return;
    const s = finds[[1, 2, 0, 3][gathers] % finds.length];
    if (!s) return;
    gathers++;
    gatherAt = now;
    if (!s.lines) fit(s);
    if (!hasRoom(s)) return;
    gather = { s };
    s.gathered = true;
    wake();
  }

  /* ---------- the field and its lines ---------- */

  const canvas = el('canvas');
  let cx = canvas.getContext('2d');
  canvas.className = 'hero-field';
  canvas.setAttribute('aria-hidden', 'true');
  // K: points along a line. N: lines. base: the field at rest. work: each line this frame.
  let K = 288, N = 34, W = 0, H = 0, DPR = 1, small = false, ink = 1.85, frame, box, base = [], work = [];
  // For each line, the picture that has borrowed it, how much it still counts in the field, and its place there.
  let owner = [], weight = [], place = [], circle;

  function layout(b) {
    box = b;
    const s = drawing.getBoundingClientRect(), o = intro.getBoundingClientRect();
    small = innerWidth <= 736;
    K = small ? 168 : 288;
    circle = loop(a => [Math.cos(a), Math.sin(a)]);
    N = small ? 27 : 34;
    ink = innerWidth <= 980 ? 1.55 : 1.85;
    W = Math.round(o.width);
    H = Math.round(Math.max(o.height, 1));
    DPR = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    frame = { x: s.left - o.left, y: s.top - o.top, w: s.width, h: s.height };
    const scale = frame.w / 520;
    // The same curves as drawContours in main.js.
    base = Array.from({ length: N }, (_, j) => {
      const i = 13 + 34 * j / (N - 1);
      return loop(a => {
        const r = 21 + i * 4 + Math.sin(a * 3 + i * 0.065) * i * 0.7 + Math.cos(a * 5 - i * 0.03) * i * 0.25;
        return [frame.x + (260 + r * Math.cos(a)) * scale, frame.y + (260 + r * Math.sin(a)) * scale];
      });
    });
    work = base.map(() => new Float32Array(K * 2));
    owner = new Array(N).fill(null);
    weight = new Array(N).fill(1);
    place = base.map((_, j) => j);
    // Closed pictures don't need their paths or contour matching yet.
  }
  // Give a closed picture its lines.
  function fit(s) {
    const scene = SCENES[s.id];
    if (s.taken) s.taken.forEach(j => { owner[j] = null; });
    s.taken = null;
    s.far = Math.max(Math.hypot(s.x, s.y), Math.hypot(W - s.x, s.y), Math.hypot(s.x, H - s.y), Math.hypot(W - s.x, H - s.y));
    s.lines = scene.make(s);
    if (scene.tick) { s.k = 1; scene.tick(s, performance.now()); s.k = 0; }
    s.lines.forEach(f => { f.turn = match(f.from || f.p); f.now = new Float32Array(K * 2); });
  }

  // A closed line from a function of the angle, or through corner points with
  // the corners kept sharp. All lines have K points, so any can become any other.
  function loop(point) {
    const o = new Float32Array(K * 2);
    for (let k = 0; k < K; k++) { const p = point(k * TAU / K); o[k * 2] = p[0]; o[k * 2 + 1] = p[1]; }
    return o;
  }
  function polygon(pts) {
    const sides = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    const total = sides.reduce((a, b) => a + b, 0), o = new Float32Array(K * 2);
    let i = 0, before = 0;
    for (let k = 0; k < K; k++) {
      const t = total * k / K;
      while (i < pts.length - 1 && before + sides[i] < t) before += sides[i++];
      const q = pts[(i + 1) % pts.length], f = sides[i] ? (t - before) / sides[i] : 0;
      o[k * 2] = mix(pts[i][0], q[0], f);
      o[k * 2 + 1] = mix(pts[i][1], q[1], f);
    }
    before = 0;
    pts.forEach((p, n) => {
      const k = Math.round(before / total * K) % K;
      o[k * 2] = p[0];
      o[k * 2 + 1] = p[1];
      before += sides[n];
    });
    return o;
  }
  // Turn a line so each of its points is nearest the ring point it comes from.
  function match(p) {
    let mx = 0, my = 0, best = Infinity, turn = [0, 1];
    for (let k = 0; k < K; k++) { mx += p[k * 2] / K; my += p[k * 2 + 1] / K; }
    for (const dir of [1, -1]) for (let first = 0; first < K; first += 4) {
      let e = 0;
      for (let k = 0; k < K; k += 8) {
        const i = ((first + dir * k) % K + K) % K, a = k * TAU / K;
        e -= (p[i * 2] - mx) * Math.cos(a) + (p[i * 2 + 1] - my) * Math.sin(a);
      }
      if (e < best) { best = e; turn = [first, dir]; }
    }
    return turn;
  }
  const along = (f, k) => ((f.turn[0] + f.turn[1] * k) % K + K) % K;

  /* ---------- what the lines become ---------- */

  function dot(x, y, r, a) {
    if (a <= 0) return;
    cx.fillStyle = rgba(AMBER, a);
    cx.beginPath();
    cx.arc(x, y, r, 0, TAU);
    cx.fill();
  }
  function ring(x, y, r, a, width = 1) {
    if (a <= 0) return;
    cx.strokeStyle = rgba(AMBER, a);
    cx.lineWidth = width;
    cx.beginPath();
    cx.arc(x, y, r, 0, TAU);
    cx.stroke();
  }
  function light(x, y, r, a) {
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(AMBER, a));
    g.addColorStop(1, rgba(AMBER, 0));
    cx.fillStyle = g;
    cx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const trace = pts => { cx.beginPath(); pts.forEach((p, i) => { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); };
  // Seconds since the picture began to open. Reduced motion shows the finished one.
  const clock = (s, t) => still ? 9 : (t - s.t0) / 1000;
  // Seconds since the last tap was answered, and whether the picture is ready for another.
  const beat = (s, t) => s.n ? (t - s.b0) / 1000 : 0;
  const rested = (s, t, first, later) => s.n ? beat(s, t) > later : clock(s, t) > first;

  // Each scene has: make, its lines ({ p: points, a: strength, w: width });
  // tick, to move them; after, what is drawn on top; amber, where the waiting
  // point travels to ([x, y, radius, 1 if it then fades into the drawing]).
  let SCENES = {
    // The dial from the Work page's threat hunt: segmented rings closing on one amber mark.
    work: {
      make(s) {
        const rings = s.r < 62 ? [0.34, 0.36, 0.52, 0.68, 0.84, 0.975, 1] : [0.34, 0.36, 0.5, 0.52, 0.54, 0.66, 0.68, 0.7, 0.82, 0.84, 0.86, 0.975, 1, 0.985];
        return rings.map(q => ({ p: loop(a => [s.x + s.r * q * Math.cos(a), s.y + s.r * q * Math.sin(a)]), a: q > 0.96 ? 0.4 : q < 0.4 ? 0.34 : 0.22, w: q > 0.96 ? 1.15 : 1, gaps: 12 }));
      },
      amber: s => [s.x, s.y, 2.5, 1],
      // Another hunt. It closes on the sector under the finger, or on the next one not yet found.
      next(s, t, x, y) {
        if (!rested(s, t, 2.8, 1.6)) return;
        if (s.marks.length > 11) s.marks = [s.marks[0]];
        let n = Math.floor((Math.atan2(y - s.y, x - s.x) / TAU + 1) * 12) % 12;
        if (Math.hypot(x - s.x, y - s.y) < s.r * 0.25) n = s.marks[0];
        while (s.marks.includes(n)) n = (n + 5) % 12;
        return s.marks.unshift(n);
      },
      after(s, t) {
        const R = s.r, v = smooth(0.62, 0.85, s.k), wide = R < 62 ? 0.03 : 0.05, part = Math.PI / 6, [kept, was] = s.marks || [9];
        // Later hunts light every segment again and rule them out faster.
        const T = s.n ? 0.62 + 1.35 * beat(s, t) : clock(s, t), back = s.n ? smooth(0.62, 1.1, T) : 1;
        cx.lineCap = 'butt';
        [[0.35, 0.03], [0.52, wide], [0.68, wide], [0.84, wide], [0.9875, 0.034]].forEach(([q, w], band) => {
          for (let n = 0; n < 12; n++) {
            const lit = n === kept, out = 0.92 + 1.35 * ((n * 5 + band * 7) % 12) / 12 + 0.1 * band, on = lit ? 1 : 1 - smooth(out, out + 0.22, T);
            if (on <= 0 || !v) continue;
            cx.strokeStyle = rgba(PALE, (lit ? 0.55 * back + (1 - 0.55 * back) * smooth(2, 2.5, T) : s.n && n === was ? mix(1, 0.36, back) : 0.36 * back) * on * v);
            cx.lineWidth = w * R + 1.2;
            cx.beginPath();
            cx.arc(s.x, s.y, R * q, part * n + 0.055, part * (n + 1) - 0.055);
            cx.stroke();
          }
        });
        const p = smooth(2.2, 2.8, T) * v, e = R * 0.095 * (1 - Math.pow(1 - smooth(0.28, 0.85, s.k), 3)), size = R > 60 ? 3 : 2.4;
        const spoke = (n, p, a) => {
          const c = Math.cos(part * (n + 0.5)), d = Math.sin(part * (n + 0.5)), end = mix(R, e * 1.5, p);
          if (a <= 0) return;
          cx.strokeStyle = rgba(AMBER, 0.9 * a);
          cx.lineWidth = 1.4;
          trace([[s.x + R * c, s.y + R * d], [s.x + end * c, s.y + end * d]]);
          cx.stroke();
          dot(s.x + R * c, s.y + R * d, size, a * p);
        };
        // What was found before stays marked on the rim.
        if (s.n) {
          spoke(was, 1, (1 - back) * v);
          s.marks.slice(1).forEach(n => dot(s.x + R * Math.cos(part * (n + 0.5)), s.y + R * Math.sin(part * (n + 0.5)), size * 0.8, 0.6 * v));
        }
        if (p > 0) spoke(kept, p, 1);
        cx.save();
        cx.translate(s.x, s.y);
        cx.rotate(Math.PI / 4);
        cx.fillStyle = rgba(AMBER, (0.5 + 0.5 * Math.max(p, s.n ? 1 - back : 0)) * smooth(0.25, 0.7, s.k));
        cx.fillRect(-e * 0.8, -e * 0.8, e * 1.6, e * 1.6);
        cx.restore();
      }
    },

    // The globe, with the places in the travel journals and routes out of Singapore.
    travel: {
      make(s) {
        s.wires = s.r > 100 ? [7, 6] : [5, 4];
        const n = s.wires[0] + s.wires[1] + 1;
        return Array.from({ length: n }, (_, i) => ({ p: new Float32Array(K * 2), depth: new Float32Array(K), a: i === n - 1 ? 0.9 : 0.36, w: i === n - 1 ? 1.1 : 0.9 }));
      },
      amber(s, t) {
        const h = this.flown(s, t);
        return [s.x + h[0] * s.r, s.y - h[1] * s.r, s.r > 60 ? 3 : 2.2];
      },
      // The place under a finger, if there is one.
      aim(s, x, y) {
        let to, near = 22;
        PLACES.forEach((c, i) => {
          const q = onGlobe(s, c), d = Math.hypot(s.x + q[0] * s.r - x, s.y - q[1] * s.r - y);
          if (q[2] > 0.05 && d < near && i !== s.stop?.to) { near = d; to = i; }
        });
        return to;
      },
      // Another trip: to that place, or the next one.
      next(s, t, x, y, at, to) {
        if (!rested(s, t, 1.9, 1.5)) return;
        if (to === s.stop?.to) to = undefined;
        to ??= TOUR[(TOUR.indexOf(s.stop?.to) + 1) % 10];
        s.stop = { to, was: s.stop?.to, from: [-s.spin / RAD, s.tilt / RAD] };
        // The short way round, from wherever a finger has turned it to.
        s.stop.from[0] -= 360 * Math.round((s.stop.from[0] - STOPS[to][1]) / 360);
        s.swing = [0, 0];
        s.fling = null;
        // The place takes the caption's second line, as it does on a small globe with a mouse.
        s.tag.style.width = s.box.w + 'px';
        s.tag.lastChild.textContent = STOPS[to][0];
        return true;
      },
      // Home from the last place, then out along the new route.
      flown(s, t) {
        const T = beat(s, t), { to, was } = s.stop || {};
        if (!s.n || (T < 0.35 && was === undefined)) return onGlobe(s, HOME);
        return T < 0.35 ? arc(s, PLACES[was])(1 - ease(T / 0.35)) : arc(s, PLACES[to])(ease(clamp((T - 0.35) / 1.05)));
      },
      tick(s, t) {
        const go = s.n ? ease(clamp(beat(s, t) / 1.2)) : 0, to = s.n && STOPS[s.stop.to];
        s.spin = to ? -mix(s.stop.from[0], to[1], go) * RAD : (-86 + 6 * (still ? 1 : 1 - Math.exp(-Math.max(0, t - (s.t0 || t)) / 2600)) - (1 - ease(clamp((s.k - 0.4) / 0.6))) * 46) * RAD - s.swing[0] * RAD;
        const tilt = to ? mix(s.stop.from[1], to[2], go) : 14;
        s.swing[1] = lean(tilt + s.swing[1]) - tilt;
        s.tilt = (tilt + s.swing[1]) * RAD;
        projectGlobe(s);
      },
      after(s, t) {
        if (!land.length) for (let i = 0; i < LAND.length; i += 2) land.push(onSphere([LAND[i] / 10, LAND[i + 1] / 10]));
        const R = s.r, big = R > 100, v = smooth(0.74, 0.97, s.k), size = big ? 1.5 : 1.1, T = clock(s, t);
        const at = q => [s.x + q[0] * R, s.y - q[1] * R];
        // Land, in four strengths from the rim to the middle.
        if (!s.shades) {
          s.shades = [[], [], [], []];
          for (let i = 0; i < land.length; i += big ? 1 : 2) {
            const q = turned(s, land[i]);
            if (q[2] > 0.02) s.shades[Math.min(3, Math.floor(q[2] * 4))].push(at(q));
          }
        }
        s.shades.forEach((points, n) => {
          cx.fillStyle = rgba(PALE, (0.25 + 0.16 * n) * v);
          cx.beginPath();
          points.forEach(p => cx.rect(p[0] - size / 2, p[1] - size / 2, size, size));
          cx.fill();
        });
        PLACES.forEach((there, i) => {
          const u = Math.min(smooth(1.1 + i * 0.07, 1.65 + i * 0.09, T), smooth(0.7, 0.95, s.k));
          // The trip being flown is bright, and the others step back.
          const step = smooth(0, 0.4, beat(s, t)), level = !s.n ? 1 : mix(s.n < 2 || i === s.stop.was ? 1 : 0.35, 0.35, step);
          if (u > 0) route(s, there, u, at, level);
          const q = onGlobe(s, there), p = at(q);
          if (u > 0.9) dot(p[0], p[1], R > 60 ? 2 : 1.6, q[2] > 0.02 ? 1 : 0.7);
          if (!s.n || i !== s.stop.to) return;
          const f = clamp((beat(s, t) - 0.35) / 1.05), e = clamp((beat(s, t) - 1.3) / 0.8);
          if (f) route(s, there, ease(f), at);
          light(p[0], p[1], 16, 0.5 * smooth(0.9, 1, f) * v);
          if (e) ring(p[0], p[1], 4 + 13 * e * (2 - e), (1 - e) * v, 1.5);
        });
        const home = at(onGlobe(s, HOME));
        ring(home[0], home[1], R > 60 ? 8 : 6, 0.5 * v);
      }
    },

    // Home, drawn the way the site draws everything: as contour lines. One window is lit, and a cat is in it.
    personal: {
      room: 1.02,
      make(s) {
        const n = s.r < 62 ? 8 : 13;
        return Array.from({ length: n }, (_, i) => {
          const R = s.r * (0.34 + 0.66 * i / (n - 1)), w = R * 0.8, eaves = s.y + s.r * 0.06 - R * 0.12, foot = s.y + s.r * 0.06 + R * 0.8, peak = s.y + s.r * 0.06 - R * 0.9, c = R * 0.055, x = s.x;
          return {
            p: polygon([[x + w, eaves], [x + w, foot - c], [x + w - c, foot], [x - w + c, foot], [x - w, foot - c], [x - w, eaves], [x - c, peak], [x + c, peak]]),
            a: i === n - 1 ? 0.95 : 0.2 + 0.5 * Math.pow(i / n, 1.6), w: i === n - 1 ? 1.25 : 1
          };
        });
      },
      amber: s => [s.x, s.y + s.r * 0.3, 2.5, 1],
      // A second cat joins the first, the light goes out, and it comes back on.
      next: (s, t) => rested(s, t, 1.5, 0.8),
      after(s, t) {
        const R = s.r, v = smooth(0.66, 0.94, s.k), seen = smooth(0.86, 1, s.k), w = R * 0.215, h = mix(2, w, ease(v)), x = s.x, y = s.y + R * 0.3;
        if (!v) return;
        // How far the second cat is up, and how dark it is indoors. Each goes from the last tap's state to this one's.
        const T = beat(s, t), now = s.n % 3, step = (on, from, to) => mix(+on((now + 2) % 3), +on(now), s.n ? smooth(from, to, T) : 1);
        const two = step(n => n > 0, 0.05, 0.6), night = step(n => n === 2, 0, 0.35), lit = 1 - 0.88 * night;
        light(x, y, R * 0.62, 0.3 * v * lit);
        // A little light on the ground outside.
        light(x, y, R * 1.7, 0.07 * v * lit);
        const pane = () => {
          cx.beginPath();
          if (cx.roundRect) cx.roundRect(x - h, y - h, h * 2, h * 2, Math.max(1.5, R * 0.02));
          else cx.rect(x - h, y - h, h * 2, h * 2);
        };
        pane();
        cx.fillStyle = rgba(AMBER, 0.96 * clamp(v * 6) * lit);
        cx.fill();
        cx.save();
        if (s.n) {
          cx.strokeStyle = rgba(AMBER, 0.5 * night);
          cx.lineWidth = 1;
          cx.stroke();
          cx.clip();
        }
        cx.translate(x, y + w);
        cx.scale(w / 50, w / 50);
        cx.fillStyle = rgba(DARK, seen);
        cx.fillRect(-54, -1.5, 100, 3);
        // Two quick blinks in the dark, one cat after the other.
        const eyes = i => night * smooth(0.45, 0.7, T) * (1 - Math.max(...[1.5, 3.1].map(b => Math.max(0, 1 - Math.abs(T - b - 0.35 * i) / 0.09))));
        [[mix(6, -17, two), 0, 1], [23, 80 * (1 - two), -0.9]].forEach(([X, Y, size], i) => {
          if (Y === 80) return;
          cx.save();
          cx.translate(X, Y);
          cx.scale(size, Math.abs(size));
          cx.fillStyle = rgba(DARK, seen);
          cx.fill(CAT);
          const open = eyes(i);
          if (open > 0) {
            cx.fillStyle = rgba(AMBER, 0.95 * open);
            [0, 10].forEach(e => { cx.beginPath(); cx.ellipse(e, -53, 2.9, 2.9 * open, 0, 0, TAU); cx.fill(); });
          }
          cx.restore();
        });
        cx.restore();
        cx.strokeStyle = rgba(DARK, 0.85 * seen);
        cx.lineWidth = Math.max(1, R * 0.012);
        trace([[x - w * 0.42, y - w], [x - w * 0.42, y + w]]);
        cx.stroke();
      }
    },

    // A squash court seen from the back wall, and one serve.
    projects: {
      make(s) {
        const P = court(s), near = 0, { length: far, width: w, tin, service } = COURT;
        // Dimensions specify the edges of the 50 mm stripes. Draw their
        // centre lines, keeping the legal edges for collisions and serves.
        const half = .025, front = COURT.front + half, rear = COURT.rear + half;
        const short = COURT.short + half, box = COURT.box + half, boxBack = COURT.short - box;
        const F = (x, z) => P(x, 0, z), G = (x, y) => P(x, y, far);
        const nest = (q, k) => { const x = q.reduce((a, b) => a + b[0], 0) / 4, y = q.reduce((a, b) => a + b[1], 0) / 4; return q.map(p => [x + (p[0] - x) * k, y + (p[1] - y) * k]); };
        // Walked corner by corner, so a frame closes on its line like a blind.
        const corners = q => loop(a => { const u = a / TAU * 4, i = Math.min(3, Math.floor(u + 1e-9)), b = q[i], c = q[(i + 1) % 4]; return [mix(b[0], c[0], u - i), mix(b[1], c[1], u - i)]; });
        const wall = [G(0, 0), G(w, 0), G(w, front), G(0, front)], floor = [F(0, near), F(w, near), F(w, far), F(0, far)];
        // from: where the loop waits. p: the court line it then folds on to.
        const mark = (frame, k, to, a) => ({ from: corners(nest(frame, k)), p: corners(to), a, w: 1 });
        const flat = y => [G(0, y), G(w, y), G(w, y), G(0, y)];
        return [
          mark(wall, 0.7, flat(tin - half), 1),
          mark(wall, 0.85, flat(service + half), 0.65),
          mark(floor, 0.58, [F(0, boxBack), F(box, boxBack), F(box, short), F(0, short)], 0.5),
          mark(floor, 0.68, [F(w - box, boxBack), F(w, boxBack), F(w, short), F(w - box, short)], 0.5),
          mark(floor, 0.78, [F(w / 2, near), F(w / 2, near), F(w / 2, short), F(w / 2, short)], 0.85),
          mark(floor, 0.89, [F(0, short), F(w, short), F(w, short), F(0, short)], 0.85),
          { p: polygon(wall), a: 0.7, w: 1 },
          { p: polygon(floor), a: 0.8, w: 1.1 },
          { p: polygon([P(0, 0, near), P(0, rear, near), P(0, front, far), P(w, front, far), P(w, rear, near), P(w, 0, near)]), a: 0.95, w: 1.25 }
        ];
      },
      amber(s, t) { const { p, size } = serve(s, t); return [p[0], p[1], (s.r > 60 ? 3.6 : 2.8) * size]; },
      // The ball comes back off the front wall to the spot under the finger. It has to bounce before it is hit.
      next(s, t, x, y) {
        const { P, spot, down } = serve(s, t), { width: w, length: far } = COURT;
        if (!down) return;
        const z = clamp((y < P(0, 0, 7.4)[1] ? 7.4 : P.depth(y, 0)) / far, 0.14, 0.76) * far, X = Math.max(0.5, Math.min(w - 0.5, (x - s.x) / P.scale(z) + w / 2));
        // Off the wall at the angle it came in. A short ball meets it low and a long one high.
        const go = far - spot[2], back = far - z, wall = spot[0] + (X - spot[0]) * go / (go + back), on = X + (X - wall) * 1.6 / back;
        s.old = trail(s, t);
        s.shot = {
          stops: [spot, [wall, mix(3.1, 0.95, z / 7.4), 9.73], [X, 0.02, z], [Math.max(0.2, Math.min(w - 0.2, on)), 0.02, Math.max(0.3, z - 1.9)]],
          legs: [0.26 + go * 0.028, 0.4 + back * 0.055, 0.66]
        };
        return true;
      },
      after(s, t) {
        const { P, u, p, total } = serve(s, t), v = smooth(0.8, 1, s.k);
        if (!v || (u <= 0 && !s.shot)) return;
        if (s.shot) {
          const [, , [x, , z]] = s.shot.stops, e = clamp((u - s.shot.legs[0] - s.shot.legs[1]) / 0.5), q = P(x, 0, z), c = P.scale(z) * 0.62;
          // Where it will land, and a ring as it does.
          cx.lineWidth = 1.2;
          [[0.45 * (1 - e), 1], [e && 0.9 * (1 - e), 1 + 0.9 * e]].forEach(([a, k]) => {
            if (!a) return;
            cx.strokeStyle = rgba(AMBER, a * v);
            cx.beginPath();
            cx.ellipse(q[0], q[1], c * k, c * k * 0.36, 0, 0, TAU);
            cx.stroke();
          });
        }
        // The quarter it was served into lights as it lands.
        const gone = 1 - smooth(0, 0.35, beat(s, t)), landed = (!s.n ? smooth(1.37, 1.54, u) : s.n < 2 && gone) * v;
        if (landed) {
          const side = s.flip ? 0 : COURT.width;
          const mid = COURT.width / 2;
          trace([P(mid, 0, 0), P(side, 0, 0), P(side, 0, COURT.short), P(mid, 0, COURT.short)]);
          cx.closePath();
          cx.fillStyle = rgba(AMBER, 0.07 * landed);
          cx.fill();
          cx.strokeStyle = rgba(AMBER, 0.6 * landed);
          cx.lineWidth = 1.2;
          cx.stroke();
        }
        cx.lineWidth = 1.2;
        [[s.n && gone, s.old], [1, trail(s, t)]].forEach(([a, path]) => {
          if (!a || !path) return;
          cx.strokeStyle = rgba(AMBER, 0.55 * a * v);
          trace(path);
          cx.stroke();
        });
        const last = smooth(total - 0.19, total, u) * v;
        ring(p[0], p[1], (s.r > 60 ? 5 : 4) + 5 * last, 0.55 * last);
      }
    }
  };

  // A finger has the plain pictures, except the cats and the wall once they have loaded.
  const live = SCENES, plain = { ...live }, touch = { ...live, get personal() { return live.personal; } };
  const preview = live.projects, dial = live.work;

  // A sitting cat in profile, feet at 0,0, about 70 tall.
  const CAT = new Path2D('M-15 0C-20 -14 -17 -30 -8 -41C-10 -47 -10 -53 -8 -60L-7 -70L0 -63C3 -64 7 -64 10 -63L17 -69L17 -58C20 -53 19 -46 14 -42C15 -32 17 -22 17 -12L18 0ZM-13 0C-24 1 -31 -5 -30 -14C-30 -18 -26 -19 -25 -15C-25 -8 -21 -5 -14 -6Z');

  // The court in metres: 6.4 wide, 9.75 long. P gives a point on screen, seen from behind the back wall.
  function court(s) {
    const scale = z => s.r * 1.97 / (z + 6.15), horizon = s.y - s.r * 1.08;
    const P = (x, y, z) => [s.x + (x - COURT.width / 2) * scale(z), horizon + (6.05 - y) * scale(z)];
    P.scale = scale;
    P.depth = (y, height) => s.r * 1.97 * (6.05 - height) / Math.max(1, y - horizon) - 6.15;
    return P;
  }
  // Keep the plain picture light. Interpolate between the actual contacts
  // from strike('Serve', [1.1, 1.15, 3.35], 5.3) without fetching the game.
  function serve(s, t) {
    const P = court(s), { legs } = s.shot || { legs: [.4, .97, .82] }, total = legs[0] + legs[1] + legs[2];
    const elapsed = s.shot ? beat(s, t) : clock(s, t) - 1.3, cycle = Math.floor(Math.max(0, elapsed) / 3.1);
    if (s.play && (s.cycle !== cycle || elapsed < 0)) {
      s.cycle = cycle;
      s.flip = s.mouse && s.mouse[0] < s.x;
    }
    const stops = s.shot?.stops || [[1.1, 1.15, 3.35], [2.8, 3.02, 9.73], [5.13, .02, 3.61], [6.26, .02, 1.12]];
    if (s.flip) stops.forEach(p => p[0] = COURT.width - p[0]);
    const leg = w => { let i = 0; while (i < 2 && w > legs[i]) w -= legs[i++]; return [stops[i], stops[i + 1], clamp(w / legs[i]), legs[i]]; };
    const where = w => { const [a, b, k, d] = leg(w); return [mix(a[0], b[0], k), mix(a[1], b[1], k) + 9.81 * d * d / 2 * k * (1 - k), mix(a[2], b[2], k)]; };
    const at = w => P(...where(w));
    const u = total * clamp((s.play && elapsed > 0 ? elapsed % 3.1 : elapsed) / total / 1.15);
    const spot = where(u);
    return { P, u, at, spot, total, down: u > legs[0] + legs[1] + 0.1, p: at(u), size: 9 / (6.15 + spot[2]) };
  }

  // The ball's path so far.
  function trail(s, t) {
    const { u, at } = serve(s, t), n = Math.max(1, Math.ceil(u / 0.025));
    return Array.from({ length: n + 1 }, (_, i) => at(u * i / n));
  }

  // The globe. HOME is Singapore, and PLACES are the trips in the journals, as latitude and longitude.
  const HOME = [1.35, 103.82];
  const PLACES = [[35.68, 139.65], [30.57, 104.07], [-31.95, 115.86], [-33.87, 151.21], [23.13, 113.26], [37.57, 126.98], [48.86, 2.35], [51.23, 6.77], [37.77, -122.42], [40.71, -74.01]];
  // For a tapped globe: each place's name, and the longitude and latitude that show its whole route. TOUR is the order.
  const STOPS = [['Tokyo', 104, 22], ['Chengdu', 114, 8], ['Perth', 96, 0], ['Sydney', 112, -14], ['Guangzhou', 96, 8], ['Seoul', 106, 6], ['Paris', 62, 12], ['Düsseldorf', 62, 12], ['San Francisco', 156, 18], ['New York', 66, 54]];
  const TOUR = [0, 2, 1, 3, 4, 6, 5, 7, 8, 9];
  const land = [];
  // Keep the unit sphere on the lines. Only the rotation changes as the globe turns.
  // How far the globe tips, in degrees: never over a pole.
  const lean = v => Math.max(-65, Math.min(78, v));
  function projectGlobe(s) {
    if (s.spin === s.lon && s.tilt === s.lat && s.lines[0]?.grid) return;
    s.lon = s.spin;
    s.lat = s.tilt;
    s.shades = null;
    const [m, n] = s.wires, c = Math.cos(s.spin), d = Math.sin(s.spin), a = Math.cos(s.tilt), b = Math.sin(s.tilt);
    s.lines.forEach((f, i) => {
      if (!f.grid) {
        const lon = (i + 0.5) * Math.PI / m, lat = (i - m - (n - 1) / 2) * Math.PI / (n + 1);
        f.grid = new Float32Array(K * 3);
        for (let k = 0; k < K; k++) {
          const u = k * TAU / K, x = Math.cos(u), y = Math.sin(u);
          if (i === m + n) {
            f.p[2 * k] = s.x + x * s.r;
            f.p[2 * k + 1] = s.y + y * s.r;
            f.depth[k] = 1;
          } else {
            f.grid[3 * k] = i < m ? x * Math.sin(lon) : Math.cos(lat) * y;
            f.grid[3 * k + 1] = i < m ? y : Math.sin(lat);
            f.grid[3 * k + 2] = i < m ? x * Math.cos(lon) : Math.cos(lat) * x;
          }
        }
      }
      if (i === m + n) return;
      for (let j = 0, k = 0; k < K; j += 3, k++) {
        const x = f.grid[j], y = f.grid[j + 1], z = f.grid[j + 2], depth = z * c - x * d;
        f.p[2 * k] = s.x + (x * c + z * d) * s.r;
        f.p[2 * k + 1] = s.y - (y * a - depth * b) * s.r;
        f.depth[k] = y * b + depth * a;
      }
    });
  }
  const onSphere = c => { const la = c[0] * RAD, lo = c[1] * RAD; return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]; };
  function turned(s, p) {
    const c = Math.cos(s.spin), n = Math.sin(s.spin), z = -p[0] * n + p[2] * c, a = Math.cos(s.tilt), b = Math.sin(s.tilt);
    return [p[0] * c + p[2] * n, p[1] * a - z * b, p[1] * b + z * a];
  }
  const angle = (p, q) => Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  // Share the raised great circle between the still globe and the tour.
  function arc(s, there, calm = 0) {
    const p = onSphere(HOME), q = onSphere(there), w = angle(p, q);
    const height = mix(w * 0.085, Math.min(w, 1.5) * 0.17, calm);
    return f => {
      const a = Math.sin((1 - f) * w), b = Math.sin(f * w), lift = (1 + Math.sin(f * Math.PI) * height) / Math.sin(w);
      return turned(s, p.map((v, k) => (v * a + q[k] * b) * lift));
    };
  }
  const onGlobe = (s, c) => turned(s, onSphere(c));
  // A great circle from home, lifted off the ground, drawn as far as u and dimmer behind the globe.
  function route(s, there, u, at, level = 1) {
    const point = arc(s, there);
    let hidden = false, before = null;
    const pen = () => { cx.strokeStyle = rgba(AMBER, (hidden ? 0.42 : 0.8) * level); cx.beginPath(); if (before) cx.moveTo(before[0], before[1]); };
    cx.lineWidth = 1.1;
    pen();
    for (let i = 0; i < Math.ceil(27 * u); i++) {
      const g = point(i / 26), behind = g[2] < 0 && Math.hypot(g[0], g[1]) < 1, xy = at(g);
      if (behind !== hidden) { cx.stroke(); hidden = behind; pen(); }
      cx[before ? 'lineTo' : 'moveTo'](xy[0], xy[1]);
      before = xy;
    }
    cx.stroke();
  }

  // What a picture's own file may use.
  const HERO = { AMBER, COURT, DARK, HOME, INK, PALE, PLACES, RAD, lean, SCENES: live, TAU, get LOOP() { return !still; }, angle, arc, clamp, court, cx, dot, ease, land, light, match, mix, onGlobe, onSphere, polygon, projectGlobe, rgba, ring, smooth, get still() { return still; }, trace, turned, get K() { return K; } };

  /* ---------- drawing ---------- */

  // One rule: there are only ever N lines. A picture is made of lines taken
  // from the field, evenly across it, and the ones left spread out to share the room.
  function borrow() {
    finds.forEach(s => { if (!s.k && s.taken) { s.taken.forEach(j => { owner[j] = null; }); s.taken = null; } });
    finds.forEach(s => {
      if (!s.k || s.taken) return;
      const free = spare();
      s.taken = s.lines.map((f, i) => free[Math.floor((i + 0.5) * free.length / s.lines.length)]);
      s.taken.forEach((j, i) => { owner[j] = [s, s.lines[i], i]; });
    });
    let sum = 0;
    for (let j = 0; j < N; j++) {
      weight[j] = owner[j] ? 1 - smooth(0.04, 0.66, owner[j][0].k) : 1;
      place[j] = sum + weight[j] / 2;
      sum += weight[j];
    }
    const a = place[0], b = place[N - 1];
    for (let j = 0; j < N; j++) place[j] = (place[j] - a) / (b - a) * (N - 1);
  }
  // The outermost and innermost lines always stay.
  function spare() { const out = []; for (let j = 1; j < N - 1; j++) if (!owner[j]) out.push(j); return out; }
  // A second picture waits until enough lines are home again.
  const hasRoom = s => s.taken || spare().length >= s.lines.length;

  // Room for a picture: everything moves straight out from its middle, by its
  // full radius at the centre and less with distance, so lines bend round it and
  // keep their order. The court is square, so its room is too.
  const room = s => s.r * (SCENES[s.id].room || 1.1);
  const away = (s, x, y) => ((SCENES[s.id].square || s.id === 'projects') ? Math.sqrt(Math.sqrt(x * x * x * x + y * y * y * y)) : Math.sqrt(x * x + y * y));
  const shove = (d, h) => h * Math.exp(-d / (h * 2.3)) / Math.sqrt(d * d + h * h * 0.1);

  // Draw a long line as short strokes. The graphics chip treats each stroke as a
  // shape as big as its bounds, and whole lines at 2x took a desktop to 20 frames a second.
  // Phones have fewer pixels to cover, so longer pieces cost them less script.
  let drawn = 0;
  function start(x, y) { cx.beginPath(); cx.moveTo(x, y); drawn = 0; }
  function on(x, y) {
    cx.lineTo(x, y);
    if (++drawn === (small ? 24 : 12)) { cx.stroke(); start(x, y); }
  }
  function stroke(p, keep) {
    let down = false;
    for (let n = 0; n <= K; n++) {
      const k = n % K;
      if (keep && !keep(k)) { if (down) cx.stroke(); down = false; continue; }
      if (down) on(p[k * 2], p[k * 2 + 1]); else start(p[k * 2], p[k * 2 + 1]);
      down = true;
    }
    if (down) cx.stroke();
  }
  // A line left behind, with extra points where it has to bend sharply.
  function bend(p, out) {
    const near = finds.filter(s => s.hole > 1);
    let lx = p[K * 2 - 2], ly = p[K * 2 - 1];
    for (let k = -1; k < K; k++) {
      const at = (k + K) % K, x = p[at * 2], y = p[at * 2 + 1];
      let n = 1;
      for (const s of near) {
        const d = away(s, x - s.x, y - s.y);
        if (d < s.hole * 0.5) n = 12;
        else if (d < s.hole * 1.4 && n < 4) n = 4;
      }
      if (k < 0) n = 1;
      for (let i = 1; i <= n; i++) {
        let X = lx + (x - lx) * i / n, Y = ly + (y - ly) * i / n;
        for (const s of near) {
          const dx = X - s.x, dy = Y - s.y, m = shove(away(s, dx, dy), s.hole);
          X += dx * m;
          Y += dy * m;
        }
        if (out) out.push(X, Y);
        if (k < 0) start(X, Y); else on(X, Y);
      }
      lx = x;
      ly = y;
    }
    cx.stroke();
  }
  // Steering changes the globe, not the contours around it. Sample their
  // subpixel swell at the resting cadence, staggering the lines across frames.
  // Stroke lengths and opacity still follow the field's normal drawing rules.
  function restLine(s, j, t) {
    const p = (s.curves ||= [])[j] ||= [];
    const slot = Math.floor((t + j * 17) / 96);
    if (p.slot !== slot) {
      p.slot = slot;
      p.length = 0;
      return bend(settle(j, [], true), p);
    }
    start(p[0], p[1]);
    for (let k = 2; k < p.length; k += 2) on(p[k], p[k + 1]);
    cx.stroke();
  }
  // Where line j lies in the field just now: its place in the family, any
  // passing wave, the room made for other pictures and the swell at a waiting point.
  function settle(j, waves, any) {
    const o = work[j], u = any ? Math.min(N - 1.001, Math.max(0, place[j])) : j, i = Math.min(N - 2, Math.floor(u)), f = u - i;
    const A = base[i], B = base[i + 1], mine = owner[j] && owner[j][0];
    for (let k = 0; k < K * 2; k += 2) {
      let x = A[k] + (B[k] - A[k]) * f, y = A[k + 1] + (B[k + 1] - A[k + 1]) * f;
      for (const w of waves) {
        const dx = x - w[0], dy = y - w[1], d = Math.hypot(dx, dy) || 1, at = (d - w[2]) / 46;
        if (at > -1 && at < 1) {
          const h = 9 * Math.pow(Math.cos(at * Math.PI / 2), 2) * (1 - 0.7 * w[2] / w[3]);
          x += dx / d * h;
          y += dy / d * h;
        }
      }
      for (const s of finds) {
        const dx = x - s.x, dy = y - s.y, d2 = dx * dx + dy * dy;
        let m = 0;
        if (mine && s !== mine && s.hole > 1) m = shove(away(s, dx, dy), s.hole);
        if (s.swell && d2 < 14400) m += s.swell * Math.exp(-d2 / 1900);
        if (s.near && d2 < 62500) m -= .3 * s.near * Math.exp(-d2 / 8000);
        x += dx * m;
        y += dy * m;
      }
      o[k] = x;
      o[k + 1] = y;
    }
    return o;
  }
  // The same line on its way to being line i of a picture: it winds in to a
  // ring round the middle, then takes its shape.
  function carry(s, f, i, p) {
    // In a gathering every line finishes winding in, so it rests as tidy rings close to the light.
    const n = s.lines.length, lag = 0.16 * i / n, wind = (s.k - lag * 0.48) / (0.6 - 0.22 * s.shy);
    // Overlap travel, shaping and folding. A smoothstep here halves the
    // peak speed of the old cubic ease as the rings turn into corners.
    const form = smooth(.4 + lag * .38, (f.from ? .75 : .84) + lag * .38, s.k);
    const fold = f.from ? smooth(.61, .965, s.k) : 1;
    const r = s.r * s.z * (i + 1.2) / (n + 0.2), from = f.from || f.p, q = f.now;
    for (let k = 0; k < K; k++) {
      const ex = p[k * 2] - s.x, ey = p[k * 2 + 1] - s.y, d = Math.min(1, Math.sqrt(ex * ex + ey * ey) / s.far), w = smooth(0, 1, wind * 1.17 - d * .17);
      const m = along(f, k) * 2, twist = (1 - w) * w * 0.5, c = Math.cos(twist), n2 = Math.sin(twist);
      const X = mix(s.x + r * circle[2 * k], mix(from[m], f.p[m], fold), form), Y = mix(s.y + r * circle[2 * k + 1], mix(from[m + 1], f.p[m + 1], fold), form);
      q[k * 2] = mix(s.x + ex * c - ey * n2, X, w);
      q[k * 2 + 1] = mix(s.y + ex * n2 + ey * c, Y, w);
    }
    f.t = clamp((s.k - lag) / 0.78);
    f.done = smooth(.66, 1, f.t);
  }
  function pictureLine(s, f, calm, share) {
    const a = mix(calm, f.a, smooth(0, 1, f.t) * (1 - 0.55 * s.shy)) * share, done = f.done;
    if (a < 0.004) return;
    const colour = INK.map((v, i) => Math.round(mix(v, PALE[i], done)));
    cx.lineWidth = mix(ink, f.w * (s.r < 60 ? 0.85 : 1.1), f.t);
    cx.strokeStyle = rgba(colour, a);
    if (f.depth && done) {
      stroke(f.now, k => f.depth[along(f, k)] >= 0);
      cx.strokeStyle = rgba(colour, a * mix(1, 0.3, done));
      stroke(f.now, k => f.depth[along(f, k)] < 0);
    } else if (f.gaps && done) {
      stroke(f.now, k => { const u = k / K * f.gaps; return Math.abs(u - Math.round(u)) > 0.065 * done; });
    } else stroke(f.now);
  }

  // Rub out a soft oval, full strength out to `core` of its size.
  function rub(x, y, w, h, core, a) {
    cx.save();
    cx.translate(x, y);
    cx.scale(w, h);
    const g = cx.createRadialGradient(0, 0, core, 0, 0, 1);
    g.addColorStop(0, rgba('0,0,0', a));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g;
    cx.fillRect(-1, -1, 2, 2);
    cx.restore();
  }

  function draw(t, separate) {
    const open = finds.filter(s => s.k > 0), any = open.length > 0, lift = Math.max(0, ...open.map(s => s.k));
    const waves = net ? net.waves(t) : [];
    const night = Math.max(0, ...finds.map(s => ease(s.dark || 0))), calm = j => (1 - 0.62 * night) * 1.08 * (still ? 0.21 : 0.235 - 0.065 * Math.cos((t / 8000 + j * 0.0175) * TAU));
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx.clearRect(0, 0, W, H);
    cx.lineJoin = 'round';
    cx.lineCap = 'butt';
    borrow();
    finds.forEach(s => {
      s.push = ease(clamp(s.k * 1.7));
      s.hole = room(s) * s.push * s.z;
      s.swell = still ? 0 : (0.1 + 0.13 * Math.pow(Math.max(0, Math.sin(t / 1500 + s.x)), 3)) * (1 - smooth(0, 0.4, s.k));
    });
    if (!separate) open.forEach(s => { if (SCENES[s.id].tick) SCENES[s.id].tick(s, t); });

    // The field. A borrowed line is drawn partly here, under the field's own
    // masks, and partly above, so it never jumps between the two.
    const above = s => smooth(0.06, 0.42, s.k);
    const steady = open.length === 1 && open[0].id === 'travel' && open[0].k === 1 && !waves.length;
    for (let j = 0; j < N; j++) {
      // A local canvas replaces the borrowed lines at full size.
      if (separate && owner[j]) continue;
      if (owner[j]) {
        const [s, f, i] = owner[j];
        // Once on the sphere, a borrowed line no longer needs its old contour.
        if (s.id === 'travel' && s.k === 1) {
          f.t = f.done = 1;
          for (let k = 0; k < K; k++) {
            const m = along(f, k) * 2;
            f.now[k * 2] = f.p[m];
            f.now[k * 2 + 1] = f.p[m + 1];
          }
          continue;
        }
        carry(s, f, i, settle(j, waves, any));
        pictureLine(s, f, calm(j), 1 - above(s));
      } else {
        cx.strokeStyle = rgba(INK, calm(j));
        cx.lineWidth = ink;
        if (steady) restLine(open[0], j, t);
        else if (any) bend(settle(j, waves, true));
        else stroke(settle(j, waves, false));
      }
    }

    // Keep the field off About me, the desktop bar and the waiting points.
    cx.globalCompositeOperation = 'destination-out';
    const aw = (box.ar - box.al) * 0.62;
    if (aw > 0 && box.al > 0 && box.foot + 24 < H) rub((box.al + box.ar) / 2, box.foot + 24, aw, 30, 0.3, 0.78 + 0.16 * lift);
    if (box.bar) {
      const g = cx.createLinearGradient(0, box.bar - 90, 0, box.bar);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,.9)');
      cx.fillStyle = g;
      cx.fillRect(0, box.bar - 90, W, 90);
    }
    finds.forEach(s => rub(s.x, s.y, 22, 22, 0.2, (net ? net.at(s.id)?.w || 0 : .9) * (1 - s.push)));
    // The soft centre that .hero-contour has as a mask.
    cx.globalCompositeOperation = 'destination-in';
    cx.save();
    cx.translate(frame.x + frame.w / 2, frame.y + frame.h / 2);
    const stacked = innerWidth <= 980;
    if (stacked) cx.scale(1, 1.1);
    const centre = cx.createRadialGradient(0, 0, 0, 0, 0, frame.w / 2);
    centre.addColorStop(stacked ? 0.39 : 0.44, 'rgba(0,0,0,0)');
    centre.addColorStop(stacked ? 0.61 : 0.69, '#000');
    cx.fillStyle = centre;
    cx.fillRect(-W * 2, -H * 2, W * 4, H * 4);
    cx.restore();
    // Clear ground under each open picture and its caption.
    cx.globalCompositeOperation = 'destination-out';
    open.forEach(s => {
      rub(s.x, s.y, room(s) * 1.3 * s.z, room(s) * 1.3 * s.z, 0.77, s.push);
      rub(s.box.x + s.box.w / 2, s.box.y + s.box.h / 2, s.box.w * 0.72, s.box.h * 1.25, 0.68, 0.92 * smooth(0.25, 0.6, s.k) * (1 - s.shy));
    });

    cx.globalCompositeOperation = 'source-over';
    if (!separate) foreground(t, open, night, calm, above);
  }

  function foreground(t, open, night, calm, above) {
    open.forEach(s => { const scene = SCENES[s.id]; if (scene.before) scene.before(s, t); });
    if (calm) open.forEach(s => s.lines.forEach((f, i) => pictureLine(s, f, calm(s.taken[i]), above(s))));
    // Lines on their way pass behind the copy.
    const passing = 1 - smooth(0.62, 0.8, Math.min(1, ...open.map(s => s.k)));
    if (open.length && passing > 0) {
      cx.globalCompositeOperation = 'destination-out';
      rub((box.l + box.r) / 2, (box.t + box.b) / 2, (box.r - box.l) * 0.74, (box.b - box.t) * 0.72, 0.74, 0.96 * passing);
      cx.globalCompositeOperation = 'source-over';
    }
    // The amber point is never replaced: it travels to its place in the picture and back.
    (full ? open : finds).forEach(s => {
      // A point under an open caption stays hidden here too.
      if (!s.k && (net || s.hush === Infinity)) return;
      const scene = SCENES[s.id], glow = small ? 20 : 34, size = small ? 3.2 : 4.2;
      if (s.k) scene.after(s, t, cx);
      const to = s.k ? scene.amber(s, t) : [s.x, s.y, size], u = smooth(.34, .9, s.k), h = scene.ball ? 0 : ease(s.hold || 0);
      // Without the mouse the point goes where the scene puts it, or home as the picture closes.
      const X = mix(s.x, to[0], u), Y = mix(s.y, to[1], u), x = mix(X, s.mouse ? s.mouse[0] : X, h), y = mix(Y, s.mouse ? s.mouse[1] : Y, h);
      const ember = ease((s.led && to[4] !== undefined ? to[4] : s.dark) || 0), lit = s.k ? 1 - 0.72 * ember : 1 - 0.6 * night;
      light(x, y, mix(glow, small ? 12 : 17, u), 0.32 * (1 - 0.55 * smooth(0.3, 0.9, s.k)) * lit * (s.led ? 1 - (to[3] || 0) : 1));
      dot(x, y, mix(size, to[2], u) * (1 - 0.35 * ember), 0.95 * (1 - 0.45 * ember) * (1 - (to[3] || 0) * smooth(0.68, 0.8, s.k)));
    });
    // A finger is answered at once, even when the picture has to finish first. A press that
    // missed is answered by a light with a wider, slower ring: q[3] is how long that one lasts.
    if (!full) finds.forEach(({ touch: q }) => {
      const e = q ? clamp((t - q[2]) / (q[3] || 520)) : 1;
      if (e < 1) ring(q[0], q[1], 7 + (q[3] ? 40 : 15) * e * (2 - e), (q[3] ? 0.75 : 0.6) * (1 - e), 1.4);
    });
  }

  /* ---------- running ---------- */

  // Once a picture replaces all its borrowed lines, give it a small canvas.
  // Keep the same drawing coordinates, with room for the glow at the edge.
  let layer, painted = 0;
  function dropLayer() {
    if (layer) { layer.canvas.remove(); layer = null; stale = true; }
  }
  function drawLayer(s, t, scene) {
    if (!layer) {
      const c = el('canvas'), r = Math.ceil(1.75 * s.r), x = Math.floor(s.x) - r, y = Math.floor(s.y) - r;
      c.width = c.height = Math.ceil(2 * r * DPR);
      c.setAttribute('aria-hidden', 'true');
      c.style.cssText = 'position:absolute;pointer-events:none;z-index:-1;left:' + x + 'px;top:' + y + 'px;width:' + 2*r + 'px;height:' + 2*r + 'px';
      layer = c.getContext('2d');
      layer.setTransform(DPR, 0, 0, DPR, -x * DPR, -y * DPR);
      layer.lineJoin = 'round';
      canvas.after(c);
      stale = true;
    }
    // Keep the cats' springs and random events on the original clock. The
    // settled wall can skip simulation too. Always paint a wake immediately.
    const skip = !stale && s.resting && s.dark === 1 && t - painted < scene.restMs;
    if (!skip || scene !== wall) scene.tick(s, t);
    if (skip) return;
    painted = t;
    const field = cx;
    try {
      cx = layer;
      cx.clearRect(s.x - 2 * s.r, s.y - 2 * s.r, 4 * s.r, 4 * s.r);
      foreground(t, [s], ease(s.dark));
    } finally { cx = field; }
  }
  let raf = 0, rest = 0, last = 0, drawnAt = 0, onScreen = true, stale = true;
  function tick(t) {
    raf = 0;
    if ((!full && !onScreen) || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(60, t - last) : 0;
    last = t;
    if (full) {
      drawCourt(t);
      // Keep the zoom and rallies at display speed. The pre-serve breathing
      // needs only occasional frames. Paused and finished games can sleep.
      const { s, start } = full;
      const serving = !s.away && s.game?.serving;
      if (t - start < 340 || (!s.away && !s.game?.over && !serving)) raf = requestAnimationFrame(tick);
      else if (s.waiting || serving) rest = setTimeout(wake, 80);
      return;
    }
    step(dt, t);
    hint(t);
    // At night only the globe's slow drift and the lamps need frames.
    const night = focus?.id === 'travel' && focus.held && focus.k === 1 && focus.dark === 1;
    const s = focus, scene = s && SCENES[s.id];
    const separate = s?.led && scene.restMs && s.k === 1 && !finds.some(o => o !== s && o.k);
    if (separate) drawLayer(s, t, scene);
    else dropLayer();
    const busy = separate ? s.dark > 0 && s.dark < 1 : finds.some(o => o.hold > 0 || o.touch && t - o.touch[2] < (o.touch[3] || 520) || o.k > 0 &&
      (o.k < 1 || (o.id === 'work' && SCENES.work === dial ? t - o.act < 2900 : LOOP || o.led || t - o.act < 4400)));
    const interval = night ? 48 : busy ? 0 : 95;
    // Minimum milliseconds between network paints, including the touch dial.
    const settled = separate ? s.resting : scene === dial && !busy;
    const touchGlobe = !LOOP && s?.id === 'travel' && s.k === 1 && t - s.act >= 4400;
    if (net) net.resting = settled ? 95 : night || touchGlobe || (separate && s.goal) ? 48 : 0;
    if (stale || t - drawnAt >= interval || net?.waves(t).length) { draw(t, separate); drawnAt = t; }
    stale = false;
    // Reduced motion draws once per change and stops.
    if (!still) raf = requestAnimationFrame(tick);
  }
  function wake() {
    if (rest) { clearTimeout(rest); rest = 0; }
    stale = true;
    if (!raf && base.length) raf = requestAnimationFrame(tick);
  }

  intro.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') hand = spot(e); });
  intro.addEventListener('pointerleave', () => { hand = null; });
  // A press in the hero that misses every light is answered by the nearest one still waiting.
  intro.addEventListener('click', e => {
    if (!net || focus || full || e.target.closest('a, button')) return;
    const at = spot(e), far = o => Math.hypot(o.x - at[0], o.y - at[1]);
    const s = finds.filter(o => !o.found).sort((a, b) => far(a) - far(b))[0], p = s && net.at(s.id);
    if (!s) return;
    s.touch = [s.x, s.y, performance.now(), 950];
    if (p) p.threat.hint = s.touch[2];
    wake();
  });
  document.addEventListener('pointerdown', e => {
    pressed = e.pointerType;
    touched = performance.now();
    if ((pressed !== 'mouse' || focus?.keyed) && !e.target.closest('.hero-find, .hero-find__caption')) { asked++; show(null); }
  });
  // Cancel pending reveals but keep the downloaded scenes for a fresh hover.
  function dismiss() {
    asked++;
    clearTimeout(wait);
    clearTimeout(closing);
    finds.forEach(s => {
      s.over = s.keyed = s.held = s.onTag = false;
      s.link.style.cursor = '';
    });
    show(null);
  }
  document.addEventListener('keydown', e => {
    pressed = '';
    if (e.key === 'Escape') {
      if (full) { e.preventDefault(); if (!e.repeat) escapeCourt(true); }
      else dismiss();
    }
  });
  document.addEventListener('visibilitychange', wake);
  // Coming back from a picture's page finds the hero at rest again.
  window.addEventListener('pageshow', e => { if (e.persisted) { exitCourt(); dismiss(); wake(); } });

  function begin() {
    motion.addEventListener('change', build);
    build();
    drawing.after(canvas);
    // A shared link reveals the control without downloading or starting a game.
    if (location.hash === '#squash') finds.find(s => s.play)?.link.click();
    // Two frames in, so the field is drawn before it takes over from the paths.
    requestAnimationFrame(() => requestAnimationFrame(() => intro.classList.add('has-finds')));
    let timer = 0;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(build, 150); });
    if (net?.watch) net.watch(visible => { onScreen = visible; wake(); });
    else new IntersectionObserver(entries => { onScreen = entries[entries.length - 1].isIntersecting; wake(); }).observe(intro);
  }
  // The title and CTA boxes can be measured as soon as their fonts settle.
  document.fonts.ready.then(() => requestAnimationFrame(begin));

  // Dots of land as latitude and longitude in tenths of a degree, evenly spread
  // over the sphere. Written by tools/maps/hero-globe.py from the site's own world map.
  const LAND = [825,-348,817,-673,812,-148,805,-472,799,-797,795,-272,789,-596,784,-921,780,-396,772,-195,767,-520,760,-319,759,1056,758,-1169,748,-443,748,932,742,-242,732,-366,731,1009,730,-1216,725,1209,724,-1016,722,-490,721,885,719,1410,718,-815,716,-290,716,1085,715,-1140,712,761,710,1286,709,-939,707,-414,707,961,705,1487,704,-738,703,-1588,701,1162,701,-1063,699,-538,698,837,696,1363,694,-337,693,1038,692,188,691,1563,690,713,690,-1512,688,1239,686,1764,686,-461,685,914,685,-1311,683,1439,682,589,682,-1636,680,1115,679,265,679,1640,678,790,677,-1435,676,1315,675,-910,674,-1760,674,-384,673,991,672,-1234,672,141,671,1516,671,-709,670,666,670,-1559,668,1191,668,-1034,667,341,667,1716,666,-508,666,867,665,-1358,664,1392,663,542,661,1067,661,-1158,660,217,660,1592,659,-632,659,743,658,-1482,657,1268,656,-957,656,418,655,1793,655,-432,654,943,654,-1282,653,1468,652,-756,652,619,651,-1606,651,-231,650,1144,650,-1081,649,294,648,1669,647,819,647,-1406,646,1344,645,-880,645,495,644,-1730,643,1020,643,-1205,642,170,642,1545,641,-680,641,695,640,-1530,639,1220,639,-1004,638,371,638,1746,637,-479,637,896,636,-1329,635,1421,634,571,633,1097,632,-1128,632,247,631,1622,630,772,630,-1453,629,1297,628,-928,628,447,627,973,626,-1252,626,123,625,1498,624,648,624,-1577,623,1173,622,-1052,622,323,621,1698,620,849,620,-1376,619,1374,618,524,617,1049,616,-1176,615,1574,614,725,614,-1500,613,1250,613,-975,612,400,611,-450,611,925,610,-1300,610,75,609,1450,609,-775,608,601,608,-1624,607,1126,607,-1099,606,276,606,1651,605,801,604,-1424,603,1326,603,477,601,1002,601,-1223,600,152,600,1527,599,-698,599,677,599,-1548,598,1202,597,-1023,597,353,596,878,595,-1347,594,1403,593,553,592,1078,592,-1147,591,1604,590,754,589,1279,588,-946,588,429,587,954,586,-1270,585,-745,584,630,583,1155,583,-1070,582,305,581,830,580,1356,579,506,578,1031,577,-1194,576,-669,576,706,574,1232,574,-993,574,382,572,907,572,-1318,570,582,569,1108,569,-1117,568,258,567,783,566,1308,566,-917,565,458,564,984,564,-1241,563,134,562,-716,562,659,561,1184,560,-1041,560,334,559,860,557,535,556,1060,555,-1165,555,1586,554,-639,554,736,553,1261,552,-964,552,411,551,936,550,-1289,550,86,549,-763,549,612,548,1137,547,-1088,547,287,546,812,545,1338,544,-887,544,488,543,1013,542,-1212,542,163,541,-687,541,688,540,1214,539,-1011,539,364,538,889,536,564,535,1090,534,-1135,534,240,533,-610,533,765,532,-85,532,1290,531,-935,531,440,530,966,530,-1259,529,116,529,-734,528,641,527,1166,527,-1059,526,316,525,842,525,-8,524,1367,524,-858,523,517,522,1042,522,-1183,522,192,521,1567,521,-657,521,718,520,1243,519,-982,519,393,518,918,517,68,516,-781,516,594,515,1119,515,-1106,514,269,513,-581,513,794,512,1319,512,-905,511,470,510,995,510,-1230,510,145,509,-705,509,670,508,1195,507,-1029,507,346,506,871,505,21,505,1396,504,-829,504,546,503,1072,503,-1153,502,222,502,-628,501,747,500,1272,500,-953,500,422,499,948,498,98,497,-752,497,623,496,1148,495,-1077,495,298,494,824,493,1349,493,-876,492,499,491,1024,491,-1201,491,174,490,700,489,1225,488,-1000,488,375,487,900,486,50,486,1425,486,-800,485,576,484,1101,484,-1124,484,251,483,776,482,1301,481,-924,481,452,480,977,479,127,479,-723,478,652,477,1177,477,-1048,477,328,476,853,475,3,475,1378,475,-847,474,528,473,1053,473,-1172,473,204,472,729,471,1254,470,-971,470,404,469,929,468,80,468,-770,467,605,466,1130,466,-1095,466,280,465,805,464,1331,464,-894,463,481,462,1006,462,-1219,462,156,461,-694,461,681,460,1207,459,-1018,458,882,458,32,457,-818,457,557,456,1083,455,-1142,455,233,454,-617,454,758,453,1283,453,-942,453,433,452,959,451,109,450,-741,450,634,449,1159,449,-1066,448,835,447,1360,446,-865,445,1035,445,-1190,444,185,443,711,443,1236,442,-989,441,911,440,61,440,1437,440,-788,440,587,439,1112,438,-1113,438,262,437,787,436,1313,436,-912,436,463,435,988,434,-1237,433,-712,433,663,432,1189,432,-1036,431,864,430,14,429,-836,429,539,428,1065,428,-1160,428,215,427,740,426,1265,426,-960,425,415,424,941,424,91,423,-759,423,616,422,1141,422,-1084,421,817,420,-33,419,-883,418,1017,418,-1208,417,693,416,1218,415,-1007,414,893,413,-806,413,569,412,1094,412,-1131,411,244,411,769,410,-81,410,1294,409,-930,409,445,408,970,407,-730,407,645,406,1170,406,-1054,405,321,404,846,404,-4,403,-854,402,1047,402,-1178,402,197,401,722,400,1247,399,-978,399,397,398,923,397,-777,397,598,396,1123,396,-1102,395,273,395,799,394,-51,393,-901,393,474,392,999,392,-1226,391,675,390,-1025,390,350,389,875,388,1400,388,-825,387,551,386,1076,386,-1149,386,226,385,751,384,1276,384,-949,384,427,383,952,381,627,380,1152,380,-1073,380,303,379,828,379,-22,378,-872,377,1028,377,-1197,375,704,374,-996,374,379,373,904,372,-795,372,580,371,1105,371,-1120,370,780,369,-919,368,456,367,981,366,656,365,1182,365,-1043,365,332,364,857,363,7,363,1382,363,-843,363,532,362,1058,361,-1167,360,733,359,-967,359,408,358,934,358,84,357,-766,357,609,356,1134,356,-1091,355,810,354,1335,354,-890,353,485,352,1010,351,686,350,-1014,350,361,349,886,348,36,348,-813,348,562,347,1087,347,-1138,345,762,344,-937,344,438,343,963,342,638,341,1164,341,-1061,340,839,339,-11,339,-861,339,514,338,1040,336,715,335,-985,335,390,334,916,334,66,333,591,332,1116,332,-1109,331,792,330,-58,330,1317,330,-908,330,467,329,992,327,668,327,1193,326,-1032,325,868,325,18,324,-831,324,544,323,1069,323,-1156,323,219,322,744,321,-955,321,420,320,945,319,95,319,620,318,1145,318,-1079,317,821,316,-29,316,-879,315,496,314,1022,313,697,312,-1003,312,372,311,898,311,48,310,573,309,1098,309,-1127,309,248,308,774,307,-76,307,-926,307,449,306,974,305,124,304,650,304,1175,303,-1050,303,325,302,850,302,0,301,-850,301,526,300,1051,300,201,299,726,298,-974,298,402,297,927,297,77,296,602,295,1127,295,-1098,295,278,294,803,293,-47,293,478,292,1003,291,154,291,679,290,1204,289,-1021,289,354,288,879,288,30,287,-820,287,555,286,1080,286,230,285,755,285,-94,284,431,283,956,283,106,282,631,281,1157,281,-1068,281,307,280,832,279,-18,278,1033,277,183,277,708,276,-992,275,383,275,909,274,59,273,584,273,1109,272,259,272,785,271,-65,270,460,270,985,269,135,268,661,268,1186,267,-1039,267,336,266,861,266,11,264,1062,264,212,263,737,263,-112,262,413,261,938,261,88,260,613,259,1139,259,-1086,259,289,258,814,257,-36,257,489,256,1015,256,165,255,690,254,-1010,253,891,252,41,252,-809,251,1091,250,241,250,767,249,-83,248,442,248,967,247,117,246,1168,246,-1057,245,318,245,843,244,-7,243,1044,242,194,241,719,241,-131,240,-980,240,395,240,920,239,70,238,1120,237,-1104,237,271,236,796,236,-54,235,471,234,997,234,147,232,-1028,232,347,231,873,231,23,230,548,229,1073,229,223,228,749,228,-101,227,424,226,949,226,99,224,300,223,825,223,-25,222,501,221,1026,221,176,220,701,220,-149,219,-999,218,52,217,577,216,1102,216,253,215,778,215,-72,214,453,213,978,213,129,212,-1571,211,-1046,211,329,210,854,210,5,209,530,208,1055,208,205,207,730,207,-119,206,406,205,931,205,81,204,-769,203,282,202,807,202,-43,201,-893,201,482,200,1008,200,158,198,-1017,198,358,197,34,196,559,195,234,194,760,194,-90,193,435,192,960,192,110,190,311,189,836,189,-14,188,512,187,1037,187,187,186,-137,185,-987,184,63,182,264,181,789,181,-61,180,-911,180,464,180,990,179,140,177,340,176,16,175,541,175,1066,174,216,174,742,173,-108,173,-958,171,92,169,293,169,818,168,-32,168,494,167,1019,166,169,165,-156,165,1219,165,370,163,45,162,246,161,771,160,-79,160,-929,160,446,159,122,157,322,156,-2,155,-852,154,1048,154,198,153,-126,152,399,151,74,149,275,148,800,148,-50,147,-900,147,476,146,1001,146,151,144,352,143,27,142,1077,141,228,141,753,140,-97,138,104,136,304,135,-20,135,-870,134,1030,134,180,132,-144,132,381,131,56,129,257,128,782,128,-68,126,133,124,333,123,9,122,-841,122,1059,121,209,120,-115,119,410,118,85,116,286,115,-39,113,162,113,-688,112,363,111,38,109,239,108,764,108,-86,106,115,105,-735,104,315,103,-9,101,191,101,-658,100,-133,99,392,98,67,96,268,95,-57,95,469,94,144,93,-706,92,345,91,20,90,-830,89,221,88,-629,88,-104,87,421,86,97,85,-753,84,297,83,-27,82,498,81,173,81,-677,80,1224,79,374,78,49,77,250,76,-600,75,-75,75,451,74,126,73,-724,72,327,71,2,69,203,69,-647,68,1253,67,403,66,79,66,-771,64,279,64,804,63,-45,63,480,62,1005,61,155,61,-695,60,356,57,232,56,-618,56,-93,55,432,54,958,54,108,54,-742,53,1158,52,308,52,-541,51,-16,49,184,49,-665,48,385,46,60,45,261,44,-589,43,462,42,137,41,-713,40,338,40,-512,37,214,37,-636,35,414,34,-760,33,1140,33,290,32,-559,30,1016,30,166,29,-683,28,367,25,243,25,-607,23,444,22,119,22,-731,21,1169,20,320,20,-530,18,196,17,-654,16,396,14,-778,13,1122,13,272,12,-578,10,998,10,148,10,-702,8,349,5,225,5,-625,4,1275,4,426,3,101,2,-749,1,1151,1,302,0,-548,-2,1027,-2,178,-3,-672,-4,378,-5,-796,-6,1104,-7,254,-7,-596,-10,130,-10,-720,-11,331,-12,-519,-14,207,-15,-643,-16,407,-18,-767,-18,1133,-19,283,-19,-566,-20,1334,-21,1009,-22,159,-22,-690,-23,1210,-23,360,-24,-490,-26,236,-27,-614,-28,1287,-29,-413,-29,112,-30,-738,-31,1163,-31,313,-31,-537,-32,1363,-33,1039,-34,189,-34,-661,-36,389,-36,-460,-37,1440,-37,-785,-38,265,-39,-584,-41,-384,-41,141,-42,1516,-42,-708,-43,342,-44,-508,-44,1392,-46,218,-46,-632,-48,-431,-49,-756,-51,295,-51,-555,-53,-355,-54,171,-54,1546,-54,-679,-55,371,-56,-479,-57,1422,-57,-803,-58,247,-59,-603,-60,-402,-61,123,-61,1498,-61,-727,-63,324,-63,-526,-66,200,-66,-650,-68,-449,-69,1451,-69,-774,-70,1126,-70,277,-71,-573,-73,-373,-73,153,-74,-697,-75,353,-75,-497,-76,1404,-78,229,-78,-621,-80,-420,-81,1480,-81,-745,-83,306,-83,-544,-85,182,-86,-668,-87,382,-88,-467,-89,1433,-90,258,-91,-591,-92,-391,-93,134,-94,-715,-95,335,-95,-515,-98,211,-98,-639,-100,-438,-101,-763,-102,288,-103,-562,-105,164,-106,-686,-107,364,-108,-485,-110,240,-111,-609,-112,-409,-113,-733,-115,317,-115,-533,-118,193,-118,-657,-120,394,-120,-456,-122,270,-123,-580,-124,1320,-125,146,-126,-704,-127,346,-128,-504,-130,222,-131,-628,-132,-427,-134,-752,-135,299,-135,-551,-136,1349,-137,500,-138,175,-138,-675,-140,376,-140,-474,-141,1426,-143,252,-143,-598,-144,1302,-145,-398,-146,128,-146,-722,-147,328,-148,-522,-150,204,-151,-646,-152,1255,-152,405,-153,-445,-155,281,-156,-569,-157,1331,-157,481,-158,157,-159,-693,-160,357,-160,-492,-163,233,-163,-616,-164,1284,-165,-416,-168,310,-168,-540,-169,1361,-171,186,-171,-664,-172,1237,-173,-463,-174,1437,-176,263,-176,-587,-177,1313,-177,463,-179,139,-179,-711,-180,339,-181,-510,-182,1390,-183,215,-184,-634,-185,1266,-186,-434,-188,292,-189,-558,-190,1342,-191,168,-192,-682,-193,1218,-194,-481,-195,1419,-196,245,-197,-605,-198,1295,-198,445,-199,-405,-201,321,-202,-529,-203,1372,-204,197,-205,-653,-206,1248,-207,-452,-208,1448,-209,274,-209,1649,-210,-576,-211,1324,-211,475,-212,150,-213,-700,-214,1200,-214,351,-215,-499,-216,1401,-217,227,-218,-623,-219,1277,-220,-423,-221,1478,-222,1153,-222,303,-223,-547,-224,1354,-225,179,-226,-671,-227,1230,-228,-470,-229,1430,-230,256,-231,-594,-232,1306,-232,456,-234,1507,-235,1182,-235,332,-236,-517,-237,1383,-239,208,-239,-641,-240,1259,-242,1460,-243,1135,-244,285,-244,-565,-245,1336,-247,161,-247,-689,-248,1212,-249,-488,-250,1412,-252,238,-252,-612,-253,1288,-255,1489,-257,1164,-257,314,-257,-535,-258,1365,-260,190,-261,-659,-262,1241,-264,1441,-265,267,-266,-583,-267,1317,-269,1518,-269,-707,-270,1193,-271,-506,-272,1394,-274,220,-274,-630,-275,1270,-277,1471,-278,1146,-279,296,-279,-554,-280,1347,-282,172,-283,-678,-284,1223,-286,1423,-287,249,-288,-601,-289,1299,-291,1500,-292,1175,-293,-524,-294,1376,-296,202,-297,-648,-298,1252,-300,1453,-301,278,-302,-572,-303,1329,-305,1529,-305,-696,-306,1205,-308,1405,-310,231,-311,-619,-312,1281,-314,1482,-315,1157,-316,-542,-317,1358,-319,183,-319,-666,-320,1234,-323,1435,-324,260,-325,-590,-328,1511,-328,-714,-329,1187,-331,1387,-333,213,-334,-637,-337,1464,-339,-560,-343,-684,-346,1416,-348,-608,-352,1493,-358,-655,-361,1446,-363,-579,-367,-703,-370,1398,-373,-626,-376,1475,-382,-673,-384,1752,-386,1428,-392,-721,-398,-644,-408,-691,-418,-739,-424,-662,-434,-709,-436,1716,-451,-680,-462,-728,-464,1698,-479,-698,-491,-746,-510,-716,-529,-687,-550,-658];
})();
