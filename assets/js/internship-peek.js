/* Internship peeks: hover or focus previews, click pins, Escape or an outside
   click closes. The desktop card lets the pointer through (so the next chip
   stays hoverable under it) and stays open while the pointer is over the
   chips or the card. On phones and touch a tap opens the card in place, open
   while the page scrolls until a chip or Escape closes it. Scenes replay
   every 10s on screen (longer if needed to hold the final frame for 3s),
   fading before each restart (a card's data-fade sets how long, in ms, for a
   scene that rewinds rather than fades); reduced motion holds the final frame.
   A data-dock peek (the agentic chart) on a screen with a mouse instead opens
   in the page's flow from a click, outside the hover slot, and folds from its
   chip, its close button or Escape; phones and touch treat it like the rest. */
(() => {
  const roots = [...document.querySelectorAll('.internship-demo-peek')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(max-width: 736px), (hover: none)');
  const REPLAY = 10000, HOLD = 3000, FADE = 240, GRACE = 130, TICK = 250;
  const fadeOf = c => +c.dataset.fade || FADE;
  // Phones keep the cards display:none until a tap, so the scenes' faces are
  // warmed once the page has loaded, after the text's fonts.
  const warmFonts = () => { if (document.fonts) ['400 11px Figtree', '500 11px Figtree', '700 11px Figtree', 'italic 900 8px "League Mark"', '8px "League Serif"', 'italic 8px "League Serif"'].forEach(f => document.fonts.load(f)); };
  if (document.readyState === 'complete') warmFonts();
  else addEventListener('load', warmFonts, { once: true });
  let active = null, pinned = null, hovered = null, leaveTimer = null, pointer = { x: -1, y: -1 }, dock = null;
  const isDock = r => 'dock' in r.dataset && !touch.matches;

  const card = r => r.querySelector('.internship-demo-card');
  const chip = r => r.querySelector('button');
  const inside = (el, x, y) => { const b = el.getBoundingClientRect(); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
  const onScreen = el => { const b = el.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
  const inPeek = el => !!(el && el.closest && el.closest('.internship-demo-peek'));
  // Each row's first chip breathes while on screen with none of its charts
  // open (owner, 25 Oct 2026: "keep repeating the pulse ... whenever its closed").
  const breathers = [...new Set(roots.map(r => r.closest('.case-study')))]
    .map(row => roots.find(r => r.closest('.case-study') === row));
  const shown = new Set();
  // They breathe on a .peek-glow span whose layers only fade (custom.css),
  // so the chip never repaints; they take its animation delay.
  breathers.forEach(r => {
    const glow = document.createElement('span');
    glow.className = 'peek-glow';
    glow.setAttribute('aria-hidden', 'true');
    glow.innerHTML = '<i></i>'.repeat(6);
    chip(r).appendChild(glow);
  });
  // All breathing chips share one phase.
  const breathe = () => breathers.forEach(r => {
    const b = chip(r), row = r.closest('.case-study'), on = shown.has(r) && ![active, dock].some(o => o && o.closest('.case-study') === row);
    if (on !== b.classList.contains('is-breathing')) b.style.animationDelay = on ? `${-(performance.now() % 2600)}ms` : '';
    b.classList.toggle('is-breathing', on);
  });
  if (breathers.length) {
    const io = new IntersectionObserver(es => { es.forEach(e => { const r = e.target.closest('.internship-demo-peek'); if (e.isIntersecting) shown.add(r); else shown.delete(r); }); breathe(); }, { threshold: 0.5 });
    breathers.forEach(r => io.observe(chip(r)));
  }

  function setupHandoff(c) {
    const scene = c.querySelector('.ag-scene');
    if (!scene) return;
    const reason = scene.querySelector('.reason'), prompt = reason.textContent;
    const [summary, detail] = scene.querySelectorAll('.ag-copy p');
    function explain(open) {
      reason.setAttribute('aria-expanded', String(open));
      reason.textContent = open ? '← Back to the handoff' : prompt;
      summary.setAttribute('aria-hidden', String(open));
      detail.setAttribute('aria-hidden', String(!open));
    }
    reason.addEventListener('click', () => explain(reason.getAttribute('aria-expanded') !== 'true'));
    // Map the bar and evidence marker into the scene, including SVG letterboxing.
    const [, search, report] = scene.querySelectorAll('svg');
    const dot = scene.querySelector('.transfer');
    function route() {
      const box = scene.getBoundingClientRect();
      if (!box.width) return;
      function point(svg, x, y) {
        const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
        return [p.x - box.left, p.y - box.top];
      }
      const [x,y] = point(search, 271, 79), [u,v] = point(report, 20, 65);
      const edge = box.width - 6;
      const path = phone.matches
        ? 'M' + x + ' ' + y + ' Q' + edge + ' ' + y + ' ' + edge + ' ' + (y+28) + ' V' + (v-70) + ' Q' + edge + ' ' + v + ' ' + u + ' ' + v
        : 'M' + x + ' ' + y + ' C' + (x+32) + ' ' + (y+14) + ' ' + (u-39) + ' ' + (v-8) + ' ' + u + ' ' + v;
      dot.style.offsetPath = 'path("' + path + '")';
    }
    new ResizeObserver(route).observe(scene);
    return () => { explain(false); route(); };
  }

  // All steps share the same clock, including the connector between diagrams.
  function runHunt(r) {
    const c = card(r), control = r.control;
    const tracks = c.querySelector('.ag-scene').getAnimations({subtree: true})
      .filter(a => a.animationName?.startsWith('ag-'));
    if (motion.matches || !tracks.length) { control.hidden = true; return; }
    let paused = false;
    control.hidden = false;
    const ends = tracks.map(a => a.effect.getComputedTiming().endTime);
    const last = tracks[ends.indexOf(Math.max(...ends))];
    tracks.forEach(a => { a.playbackRate = 0.5; });
    const sync = () => {
      const running = !paused && !document.hidden && r.inView;
      for (const a of tracks) {
        if (running && a.playState === 'paused') a.play();
        else if (!running && a.playState === 'running') a.pause();
      }
      control.textContent = paused ? 'Resume' : 'Pause';
    };
    r.sync = sync;
    control.onclick = () => { paused = !paused; sync(); };
    last.onfinish = () => {
      if (r.sync !== sync) return;
      r.sync = null;
      control.textContent = 'Replay';
      control.onclick = () => play(r);
    };
    sync();
  }

  function prepareHunt(r) {
    const c = card(r);
    const control = r.control = document.createElement('button');
    control.type = 'button';
    control.className = 'hunt-control';
    control.hidden = true;
    c.prepend(control);
    // The page can suppress animation until its loading class clears.
    // Wait for the scene itself before collecting all timed tracks.
    c.querySelector('.ag-scene').addEventListener('animationstart', e => {
      if (r.awaitingHunt && e.animationName.startsWith('ag-')) {
        r.awaitingHunt = false;
        runHunt(r);
      }
    });
    new IntersectionObserver(([entry]) => {
      r.inView = entry.intersectionRatio >= 0.35;
      r.sync?.();
    }, {threshold: [0, 0.35]}).observe(c);
    document.addEventListener('visibilitychange', () => r.sync?.());
    // Render in place on wide layouts. Only user-triggered opens may scroll.
    if (isDock(r) && matchMedia('(min-width: 981px)').matches) {
      dock = r;
      c.inert = false;
      r.classList.add('is-featured');
      c.classList.add('is-open');
      chip(r).setAttribute('aria-expanded','true');
      play(r);
    }
    r.classList.add('is-ready');
  }

  function play(r) {
    const c = card(r);
    c.classList.remove('is-playing', 'is-still', 'is-fading');
    if (r.handoff) { r.sync = null; r.handoff(); }
    void c.offsetWidth;
    c.classList.add(motion.matches ? 'is-still' : 'is-playing');
    if (r.handoff) {
      r.awaitingHunt = !motion.matches;
      r.control.hidden = motion.matches;
    }
  }
  function replay(r) {
    if (motion.matches) return;
    card(r).classList.add('is-fading');
    clearTimeout(r.fade);
    r.fade = setTimeout(() => { if (active === r || dock === r) play(r); }, fadeOf(card(r)));
  }
  // Smart zoom (owner, 25 Oct 2026), shared with anomaly-peek.js as
  // window.peekZoom. grow(): a card grows out of its chip (--grow-x); an inline
  // one unfolds the space below; a swap in one slot (`from`, the old height)
  // neither zooms nor fades in blank. shut(): a swap goes at once; an inline
  // card folds away. frame(spans): centres the first [top, bottom] span that
  // fits, else puts the last one's top near the top, in a 700-1000ms ease
  // (touch: native smooth scroll) any scroll, touch or key stops. Hovers wait
  // (lock) until the mouse moves.
  const layoutTop = el => { const p = el.offsetParent; return (p ? p.getBoundingClientRect().top + p.clientTop : 0) + el.offsetTop; };
  const layoutLeft = el => { const p = el.offsetParent; return (p ? p.getBoundingClientRect().left + p.clientLeft : 0) + el.offsetLeft; };
  const box = (el, gap) => { const cs = getComputedStyle(el), m = el.style.minHeight; return [
    { paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', marginTop: `${-gap}px`, ...m && { minHeight: '0px' } },
    { paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, borderTopWidth: cs.borderTopWidth, borderBottomWidth: cs.borderBottomWidth, marginTop: cs.marginTop, ...m && { minHeight: m } }]; };
  const zoom = window.peekZoom = { lock: false, stop() {}, top: layoutTop,
    grow(el, chipEl, inline, from, gap = 0) {
      if (from) {
        el.style.animation = 'none';
        if (!inline) { el.style.transform = 'none'; el.style.transition = 'none'; setTimeout(() => { el.style.transform = el.style.transition = ''; }, 160); }
      }
      const b = chipEl.getBoundingClientRect(), h = el.offsetHeight;
      el.style.setProperty('--grow-x', `${Math.round(b.left + b.width / 2 - layoutLeft(el))}px`);
      if (!inline || motion.matches || !el.animate) return { h };
      const [flat, rest] = from ? [{}, {}] : box(el, gap);
      el.style.overflow = 'hidden';
      const a = el.animate([{ height: `${from}px`, ...flat }, { height: `${h}px`, ...rest }], { duration: 500, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      a.onfinish = () => { el.style.overflow = ''; };
      return { h, a };
    },
    // done(late): late when it runs after the fold, by which time the card
    // may have been opened again.
    shut(el, swap, inline, done, gap = 0) {
      if (swap) { el.style.transition = 'none'; done(); requestAnimationFrame(() => { el.style.transition = ''; }); }
      else if (inline && !motion.matches && el.animate && el.classList.contains('is-open')) {
        const [flat, rest] = box(el, gap);
        el.style.overflow = 'hidden';
        const a = el.animate([{ height: `${el.offsetHeight}px`, opacity: 1, ...rest }, { height: '0px', opacity: 0, ...flat }], { duration: 340, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
        a.onfinish = () => done(true);
        return a;
      } else done();
    },
    frame(spans, native) {
      zoom.stop();
      const vv = window.visualViewport;
      if (vv && vv.scale > 1.05) return;
      const vh = vv ? vv.height : innerHeight, fit = spans.find(([t, b]) => b - t <= vh - 8);
      const by = Math.round(fit ? (fit[0] + fit[1]) / 2 - vh / 2 : spans[spans.length - 1][0] - 16);
      if (Math.abs(by) < 8) return;
      const y = scrollY + by, stops = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
      if (motion.matches) { scrollTo(0, y); return; }
      let raf = 0, again = 0, end = 0;
      const off = () => { cancelAnimationFrame(raf); clearTimeout(again); clearTimeout(end); stops.forEach(e => removeEventListener(e, off)); if (zoom.stop === off) { zoom.stop = () => {}; if (native) scrollTo(0, scrollY); } };
      zoom.stop = off;
      stops.forEach(e => addEventListener(e, off, { passive: true }));
      if (native) {
        // Off the main thread, so it stays smooth while the card grows (a
        // scripted ease stuttered on phones); retried once it has grown.
        scrollTo({ top: y, behavior: 'smooth' });
        if (y > document.documentElement.scrollHeight - innerHeight) again = setTimeout(() => scrollTo({ top: y, behavior: 'smooth' }), 520);
        end = setTimeout(off, 1600);
        return;
      }
      zoom.lock = true;
      const y0 = scrollY, dur = Math.min(1000, Math.max(700, 650 + Math.abs(by)));
      let t0 = null, last = y0;
      const step = t => {
        if (t0 === null) t0 = t;
        if (Math.abs(scrollY - last) > 2) return off();
        const p = Math.min(1, (t - t0) / dur);
        scrollTo(0, Math.round(y0 + by * (1 - Math.cos(Math.PI * p)) / 2));
        last = scrollY; // a page still growing may stop it short
        if (p < 1) raf = requestAnimationFrame(step); else off();
      };
      raf = requestAnimationFrame(step);
    } };
  let at = '';
  addEventListener('mousemove', e => { const k = e.clientX + ' ' + e.clientY; if (k !== at) { at = k; zoom.lock = false; } }, { passive: true });
  if (!roots.length) return;

  // `swap`: another card in the same row is opening in its place.
  function close(r, swap) {
    if (!r) return;
    if (r === active) zoom.stop();
    if (lit === card(r)) unspot();
    chip(r).setAttribute('aria-expanded', 'false');
    const c = card(r);
    if (r.grow) { r.grow.cancel(); r.grow = null; }
    r.grow = zoom.shut(c, swap, touch.matches, late => {
      if (late && active === r) return;
      // A floating card fades out over ~220ms: keep its scene frozen where it
      // was until it has gone, so a close mid-run never flashes the final frame.
      if (!swap && !late && !motion.matches) {
        c.classList.remove('is-open');
        c.getAnimations({ subtree: true }).forEach(a => { if (a.animationName) a.pause(); });
        clearTimeout(r.settle);
        r.settle = setTimeout(() => { if (!c.classList.contains('is-open')) c.classList.remove('is-playing', 'is-still', 'is-fading'); }, 240);
      } else c.classList.remove('is-open', 'is-playing', 'is-still', 'is-fading');
      c.style.overflow = c.style.animation = c.style.minHeight = '';
    });
    c.inert = true;
    clearInterval(r.loop);
    clearTimeout(r.fade);
    r.sync = null;
    if (active === r) active = null;
    breathe();
  }
  // Frame the whole entry (owner, 25 Oct 2026: "bring the whole league
  // section in the center of the screen"), else the call to action, chips
  // and card, else the card, measured at the card's final height.
  function reveal(r) {
    const c = card(r), grow = (r.finalHeight || c.offsetHeight) - c.offsetHeight, cardBottom = layoutTop(c) + c.offsetHeight + grow;
    // A spotlit card's top to the top: 8px under the chip (its margin unfolds).
    if (c.style.minHeight) return zoom.frame([[chip(r).getBoundingClientRect().bottom + 24, 1e5]], true);
    const art = r.closest('.case-study'), hint = art && art.querySelector('.internship-demo-hint');
    const a = (art || chip(r)).getBoundingClientRect();
    const top = c.getBoundingClientRect().top, bottom = Math.max(cardBottom, chip(r).getBoundingClientRect().bottom);
    zoom.frame([[a.top, Math.max(a.bottom + grow, cardBottom)], [Math.min((hint || chip(r)).getBoundingClientRect().top, top), bottom], [top, cardBottom]], touch.matches);
  }
  function open(r) {
    clearTimeout(leaveTimer);
    leaveTimer = null;
    if (active === r) return;
    // Swapping between cards in one shared slot (the League row) grows the
    // new card from the old one's height, so the row below doesn't jump.
    const swapFrom = active && active.closest('.case-study') === r.closest('.case-study') ? card(active).offsetHeight : 0;
    close(active, swapFrom > 0 || touch.matches);
    active = r;
    const c = card(r);
    if (r.grow) { r.grow.cancel(); r.grow = null; }
    c.inert = false;
    c.classList.add('is-open');
    const g = zoom.grow(c, chip(r), touch.matches, swapFrom);
    r.finalHeight = g.h;
    r.grow = g.a;
    chip(r).setAttribute('aria-expanded', 'true');
    breathe();
    play(r);
    loop(r);
  }
  // Phones: a tap makes a data-spotlight card a screen tall (fill), its top
  // framed at the top. The page dims while it is on screen, lifting for good
  // (spent) as it scrolls away or on a tap outside; is-top hides the Menu pill.
  const phone = matchMedia('(max-width: 736px)');
  let lit = null, litRaf = 0, LIT = ['scroll', 'resize'];
  const litCheck = () => {
    litRaf = 0;
    if (!lit) return;
    const b = lit.getBoundingClientRect(), vh = innerHeight, fits = Math.min(b.height, vh);
    const seen = Math.min(b.bottom, vh) - Math.max(b.top, 0);
    lit.classList.toggle('is-top', b.top < 56 && b.bottom > 0);
    if (lit.spent) return;
    if (seen >= fits * 0.92) lit.classList.add('is-spot');
    else if (lit.classList.contains('is-spot') && seen < fits * 0.88) lift();
  };
  const onLitScroll = () => { if (!litRaf) litRaf = requestAnimationFrame(litCheck); };
  const fill = c => { c.style.minHeight = phone.matches && 'spotlight' in c.dataset ? innerHeight + 'px' : ''; };
  const lift = () => { if (lit) { lit.classList.remove('is-spot'); lit.spent = 1; } };
  function unspot() {
    if (!lit) return;
    lift();
    lit.classList.remove('is-top');
    lit = null;
    LIT.forEach(e => removeEventListener(e, onLitScroll));
  }
  // Armed once grown (a half-grown card counts as all on screen), so it
  // lights as the page's glide lands.
  function spotlight(r) {
    const c = card(r);
    unspot();
    if (!('spotlight' in c.dataset)) return;
    lit = c;
    c.spent = 0;
    const arm = () => { if (lit !== c || active !== r) return; LIT.forEach(e => addEventListener(e, onLitScroll, { passive: true })); litCheck(); };
    if (r.grow && r.grow.finished) r.grow.finished.then(arm, () => {});
    else arm();
  }
  // (iOS sends no click for a tap on a plain gutter)
  document.addEventListener('pointerup', e => { if (lit && !lit.contains(e.target)) lift(); }, true);
  // A scene longer than REPLAY allows still holds its final frame for HOLD.
  // Off screen or in a hidden tab the scene and its replay clock both pause.
  function loop(r) {
    if (r.handoff) return;
    const c = card(r), all = () => c.getAnimations({ subtree: true }).filter(a => a.animationName);
    const per = Math.max(REPLAY, HOLD + fadeOf(c) + Math.max(0, ...all().map(a => a.effect.getComputedTiming().endTime).filter(Number.isFinite)));
    let ran = 0, on = true;
    clearInterval(r.loop);
    r.loop = setInterval(() => {
      const now = !document.hidden && onScreen(c);
      if (now !== on) all().forEach(a => { if (now) { if (a.playState === 'paused') a.play(); } else if (a.playState === 'running') a.pause(); });
      on = now;
      if (on && (ran += TICK) >= per) { ran = 0; replay(r); }
    }, TICK);
  }
  // The pointer has left the chip row and the card: after a short grace a
  // pinned card returns, otherwise the preview closes.
  function scheduleLeave() {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => {
      leaveTimer = null;
      if (hovered) return;
      if (pinned) { open(pinned); return; }
      if (active && !inside(card(active), pointer.x, pointer.y)) close(active);
    }, GRACE);
  }

  // Docked: the card unfolds below its chip (its margin with it, so its final
  // top is measured first) and the page eases only as far as its foot needs,
  // never taking the chip above 88px. A fold from past the chip brings it back.
  function dockOpen(r) {
    const c = card(r);
    if (active) { pinned = null; close(active); }
    if (r.grow) r.grow.cancel();
    document.documentElement.style.overflowAnchor = '';
    clearTimeout(r.settle);
    c.inert = false;
    c.classList.add('is-open');
    const top = zoom.top(c), g = zoom.grow(c, chip(r), true, 0);
    r.grow = g.a;
    dock = r;
    chip(r).setAttribute('aria-expanded', 'true');
    breathe();
    play(r);
    loop(r);
    requestAnimationFrame(() => {
      if (dock !== r) return;
      const vv = window.visualViewport, vh = vv ? vv.height : innerHeight;
      const by = Math.min(top + g.h + 24 - vh, chip(r).getBoundingClientRect().top - 88);
      if (by > 8) zoom.frame([[by + vh / 2 - 1, by + vh / 2 + 1]]);
    });
  }
  function dockClose(r) {
    r.sync = null;
    r.classList.remove('is-featured');
    zoom.stop();
    const c = card(r), de = document.documentElement.style, back = chip(r).getBoundingClientRect().top < 72;
    const gone = c.getBoundingClientRect().bottom < 0;
    chip(r).setAttribute('aria-expanded', 'false');
    if (r.grow) r.grow.cancel();
    // (no scroll anchoring while it folds, which read the glide as a scroll
    // and stopped it; next frame, or the Escape that closed it stops it too.
    // A card wholly above the screen goes at once, the page held by anchoring.)
    if (back && !gone) de.overflowAnchor = 'none';
    requestAnimationFrame(() => {
      const t = chip(r).getBoundingClientRect().top;
      if (back && dock !== r) zoom.frame([[t - 121 + innerHeight / 2, t - 119 + innerHeight / 2]]);
    });
    r.grow = zoom.shut(c, false, !gone, late => {
      de.overflowAnchor = '';
      if (late && dock === r) return;
      c.classList.remove('is-open', 'is-playing', 'is-still', 'is-fading');
      c.style.overflow = c.style.animation = '';
    });
    c.inert = true;
    clearInterval(r.loop);
    clearTimeout(r.fade);
    dock = null;
    breathe();
  }

  roots.forEach(r => {
    const b = chip(r), x = card(r).querySelector('.ag-close');
    r.handoff = setupHandoff(card(r));
    if (r.handoff) prepareHunt(r);
    if (x) x.addEventListener('click', () => { if (dock === r) { dockClose(r); b.focus({ preventScroll: true }); } });
    r.addEventListener('mouseenter', () => { if (zoom.lock || isDock(r)) return; hovered = r; if (!touch.matches) open(r); });
    r.addEventListener('mouseleave', () => { if (isDock(r)) return; if (hovered === r) hovered = null; if (!touch.matches) scheduleLeave(); });
    b.addEventListener('focus', () => {
      if (touch.matches || isDock(r)) return;
      // Keyboard focus moves on for good: another chip's pin is dropped, so
      // it cannot pop back open later from a stray hover.
      if (pinned && pinned !== r) pinned = null;
      open(r);
    });
    b.addEventListener('click', () => {
      if (isDock(r)) dock === r ? dockClose(r) : dockOpen(r);
      else if (pinned === r) { pinned = null; close(r); }
      else { pinned = r; fill(card(r)); open(r); requestAnimationFrame(() => { if (active === r) { reveal(r); spotlight(r); } }); }
    });
    r.addEventListener('focusout', e => { if (!isDock(r) && !r.contains(e.relatedTarget) && pinned !== r) close(r); });
  });
  document.addEventListener('mousemove', e => {
    pointer = { x: e.clientX, y: e.clientY };
    if (!active || hovered || touch.matches) return;
    if (inside(card(active), e.clientX, e.clientY)) { clearTimeout(leaveTimer); leaveTimer = null; }
    else if (!leaveTimer) scheduleLeave();
  });
  // Escape closes a floating card first (an anomaly one too: this runs before
  // anomaly-peek.js's handler), then a docked one.
  addEventListener('keydown', e => { if (e.key === 'Escape') { pinned = null; if (active) close(active); else if (dock && !document.querySelector('[data-peek][aria-expanded="true"]')) dockClose(dock); } }, true);
  // Outside presses close a floating (desktop) card. Inline cards (phones,
  // touch) close only from a chip or Escape: a finger's press outside may be
  // the start of a scroll, and closing then collapsed the card mid-read.
  document.addEventListener('pointerdown', e => {
    if (!active || touch.matches || e.pointerType !== 'mouse' || active.contains(e.target)) return;
    // A press on another chip is a swap: its click opens that card.
    if (inPeek(e.target)) return;
    pinned = null;
    close(active);
  });
  motion.addEventListener('change', () => [active, dock].forEach(r => { if (r) { play(r); loop(r); } }));
  // Across 737px (or a mouse arriving) a docked card and its phone form are
  // different layouts: whichever is open closes.
  touch.addEventListener('change', () => { if (dock) dockClose(dock); if (active && 'dock' in active.dataset) { pinned = null; close(active); } });
  // A floating card closes once its chip is well off screen (it watches the
  // chip: a peek in a shared row has no box). Inline cards stay open while the
  // page scrolls (owner: phone charts must not close on scrolling).
  const observer = new IntersectionObserver(entries => entries.forEach(e => {
    const r = e.target.closest('.internship-demo-peek');
    if (!e.isIntersecting && active === r && !touch.matches) { pinned = null; close(active); }
  }), { rootMargin: '220px 0px 0px 0px' });
  roots.forEach(r => observer.observe(chip(r)));
})();
