/* The match by touch: a stick under the left thumb and four buttons under the right one, Drive, Drop, Lob and Dive.
   Fetched by squash.js on a touch screen only, with the first match. One layer over the match, with its own styles.
   It presses the match's own keys, through the dialog's own handler as the match's Resume button does, and sets the two
   things those keys set: s.dir, where you steer, and s.aim. A slide on a button aims it (sideways) or changes it (up: a
   kill, a boast; down: the back wall). The play is the keyboard's, ball for ball. Contract: docs/contracts/squash.md. */
(function () {
  'use strict';
  const W = 6.4, SHORT = 4.26, BOX = 1.6;
  const ICONS = {
    Drive: 'M3 17L21 5M21 5h-5M21 5v5', Drop: 'M4 6Q13 5 15 17M15 17l-4-3M15 17l3-4', Lob: 'M3 18Q9 -4 20 15M20 15l-5-1M20 15l1-5',
    Kill: 'M3 7L20 16M20 16h-5M20 16l-1-5', Boast: 'M5 19L18 11L7 4M7 4h5M7 4l1 5', 'Back wall': 'M6 5L18 12L7 19M7 19h5M7 19v-5', Dive: 'M3 8Q12 5 20 17M20 17h-5M20 17v-5',
    Serve: 'M3 18L21 6M21 6h-5M21 6v5', Hard: 'M3 13L21 10M21 10l-4-3M21 10l-3 4', Start: 'M8 5L18 12L8 19Z'
  };
  // The match's lines that name a key, said for a thumb.
  const WORDS = [
    [/^Y · Start the match$/, 'Tap Start match when you are ready'], [/^Y starts the match$/, 'Tap Start match'], [/^(Give your opponent a turn) · Hold A, press J$/, '$1 · Slide Drive left'], [/^(Give your opponent a turn) · Hold D, press J$/, '$1 · Slide Drive right'], [/ · Press E to volley$/, ' · stick up to volley'], [/^Paused, you were away.*/, 'Paused, you were away'], [/^Paused · .*/, 'Paused'],
    [/ · Press J to serve$/, ' · Tap a box'], [/ · Press J to start$/, ' · Tap Start'],
    [/^A or D to choose your box, once$/, ''], [/^A\/D picks the box, once · J to queue a serve$/, 'Tap a box to serve from it'],
    [/^J to queue a serve$/, 'Tap Serve when you are ready'], [/ · J to queue a serve$/, ''],
    [/^Press J as the ball comes$/, 'Tap Drive as the ball comes'], [/^Your serve · Press J$/, 'Your serve · Tap Serve'],
    [/^Your serve · A or D picks the box, once · J serves$/, 'Your serve · Tap a box'], [/^Your serve · .*J serve.*/, 'Your serve ·'],
    [/O hits the back wall/, 'Hit the back wall'], [/U boasts it out/, 'Boast it out'],
    [/^A or D to aim · You can still change your mind$/, 'Slide the button to aim'],
    [/, then J or L$/, ', then Drive or Lob'], [/Press again/, 'Tap again'],
    [/^Tap J once when the bot hits/, 'Tap Drive once when the bot hits'],
    [/Space dives for those/, 'Dive for those'], [/^Recover to the T\. Release the move keys$/, 'Recover to the T. Let go of the stick'],
    [/ Let go of the move keys$/, ' Let go of the stick'],
    [/^Coach: J is the safe serve\.\nL and I can miss$/, 'Coach: the plain serve is the safe one.\nLob and hard can miss'],
    [/^J serves safely to length$/, 'The plain serve is the safe one'], [/J (?:drives|sends) it back/, 'Drive it back'], [/ Drive it with J$/, ' Drive it'],
    [/J drives deep/, 'Drive it deep'], [/L buys time/, 'A lob buys time'], [/J is safer/, 'A drive is safer'], [/^Tap O\. /, 'Do not hold it. ']
  ];
  const words = text => text && WORDS.reduce((t, [from, to]) => t.replace(from, to), text);
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; if (tag === 'button') e.type = 'button'; return e; };
  const nudge = n => { try { navigator.vibrate?.(n); } catch {} };
  const put = (e, text) => { if (e.textContent !== text) e.textContent = text; };
  const flag = (e, name, on) => { if (e.classList.contains(name) !== !!on) e.classList.toggle(name, !!on); };
  // Each button: its name and key, and what a slide up and a slide down make of it. While you serve, the serves; in the
  // warm-up, the shots you can hit there.
  // SKIP is the match's key that ends the warm-up: Y since 2.23, so the shots are live in it.
  const SKIP = 'y';
  const NAMES = { i: 'Kill', u: 'Boast', o: 'Back wall', j: 'Drive', k: 'Drop', l: 'Lob' };
  const PICKS = { Drive: 'j', Drop: 'k', Lob: 'l', Kill: 'i', Boast: 'u' };
  const RALLY = { drive: ['Drive', 'j', 'i', 'o'], drop: ['Drop', 'k', 'u'], lob: ['Lob', 'l'], dive: ['Dive', ' '] };
  const SERVE = { drive: ['Serve', 'j'], drop: ['Hard', 'i'], lob: ['Lob', 'l'] }, START = { drive: ['Start', 'j'] }, WARM = SKIP === 'j' ? {} : { drive: ['Drive', 'j', 'i'], drop: ['Drop', 'k'], lob: ['Lob', 'l'] };

  function make() {
    let s, full, d, canvas, layer, svg, chips, raf = 0, upright, hitBy, fresh = 0, drawn = '', woken = false;
    const held = new Map(), buttons = {}, me = { words };

    /* ---------- where things are ---------- */

    // The court is as large as the screen lets it be. Upright it goes from edge to edge, and the camera is raised until the
    // floor fills the height between the score and the buttons. On its side it fills the height, and the thumbs have the margins.
    me.fit = (f, w, h) => {
      full = f;
      d = f.d;
      if (!d.querySelector('.t-probe')) {
        const style = el('', '', 'style');
        style.textContent = CSS;
        d.append(style, el('t-probe'));
        d.classList.add('is-touch');
      }
      const pad = getComputedStyle(d.querySelector('.t-probe')), [st, sr, sb, sl] = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(pad['padding' + k]) || 0), up = h > w;
      // A phone that is turned in a rally pauses it.
      if (upright !== undefined && up !== upright && f.s.game?.shot && !f.s.game.pause && !f.s.away) f.s.rest?.();
      upright = up;
      flag(d, 't-up', up);
      flag(d, 't-side', !up);
      // The match's camera is 6.2 m up. Its court is 2.05 r wide, its front wall .7 r high and its floor .166 r for each metre of the camera.
      let r, high = 6.2, top;
      if (up) {
        top = st + 80;
        r = w / 2.06;
        const room = h - top - sb - 186, rise = n => (n / r - .702) / .1664;
        // With little height Lob may stand on the corner of the glass.
        high = Math.min(12, Math.max(rise(room), Math.min(9, rise(room + 34)), 6.2));
        r = Math.min(r, (room + 34) / (.702 + .1664 * high));
        top += Math.max(0, room - r * (.702 + .1664 * high)) / 2;
      } else {
        top = st + 5;
        // Under the home bar there is only the foot of the glass.
        const foot = Math.min(sb, 12);
        r = Math.min((h - top - foot) / 1.696, (w - sl - sr - 300) / 2.06);
        top += (h - top - foot - 1.696 * r) / 2;
      }
      // Upright the court fills the width as it is. On its side it is seen from farther back through a longer lens, as on a wide screen.
      const lift = 1.1 + .2368 * (high - 6.2), back = up ? 9 : 12;
      me.camera = ['', high, back, .32 * back, lift];
      const mid = top + (lift - .32 * back / (back + 9.75) * (high - 4.57)) * r, bottom = mid + (.32 * high - lift) * r;
      me.size = [2.048 * r, bottom - top];
      f.x = sl + (w - sl - sr) / 2;
      f.y = mid;
      f.scale = r / f.s.r;
      // The lines stand on the foot of the court, clear of Lob.
      d.style.setProperty('--hint', (up ? Math.min(bottom, h - sb - 188) : bottom) + 'px');
      d.style.setProperty('--margin', f.x - 1.03 * r + 'px');
      drawn = '';
    };
    // A point of the floor, in metres, on the screen.
    const at = (x, y, z) => { const p = me.court()(x, y, z); return [full.x + (p[0] - s.x) * full.scale, full.y + (p[1] - s.y) * full.scale]; };

    /* ---------- the match's own keys ---------- */

    const key = (k, down) => d.onkeydown({ key: k, type: down ? 'keydown' : 'keyup', target: canvas, preventDefault() {}, stopPropagation() {} });
    const tap = k => { key(k, true); key(k, false); };
    // Another shot under the same thumb. The power so far is kept.
    const change = (h, k) => { const { press } = s; key(k, true); s.press = press; h.key = k; };
    const open = () => s && s.game && !s.menu && !s.game.over && !s.reel && (!s.away || s.waiting);
    const serving = g => !g.warmup && g.server && (g.serving || g.crossing || s.waiting);
    const coming = g => !!g.shot && !g.pause && !g.yours && !s.away, live = g => !g.warmup && coming(g);
    // The game foresees no contact on foot.
    const beyond = g => live(g) && !g.shot.fault && !g.you.dive && !g.armed && g.pick && g.preview && !g.preview.contact;
    const aim = dir => {
      const g = s.game;
      if (dir && serving(g) && g.choose) s.swap = dir;
      s.heldAim = dir;
      if (!g.pause) s.aim = dir;
    };
    function roles(g) {
      if (g.warmup) return g.warmup.count ? {} : WARM;
      if (s.waiting && !g.server) return START;
      if (serving(g)) return SERVE;
      return live(g) && g.glass?.only ? { ...RALLY, drive: ['Back wall', 'o'] } : RALLY;
    }

    /* ---------- the four buttons ---------- */

    function button(name) {
      const b = buttons[name] = el('t-shot t-' + name, '<span class="t-ring"></span><i class="t-to"></i><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><b></b><i class="t-left">←</i><i class="t-right">→</i>', 'button');
      b.parts = { to: b.children[1], path: b.querySelector('path'), word: b.children[3], left: b.children[4], right: b.children[5] };
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        const role = open() && !held.has(name) && roles(s.game)[name];
        if (!role) return;
        b.setPointerCapture?.(e.pointerId);
        s.keyed = true;
        const h = { role, x: e.clientX, y: e.clientY, key: role[1], serve: serving(s.game) || s.waiting, dir: 0 };
        held.set(name, h);
        if (name === 'dive') { h.key = ''; if (live(s.game)) nudge(12); return tap(' '); }
        key(h.key, true);
      });
      b.addEventListener('pointermove', e => {
        const h = held.get(name);
        if (!h?.key) return;
        const x = e.clientX - h.x, y = e.clientY - h.y, dir = Math.abs(x) > 20 ? Math.sign(x) : 0;
        if (dir !== h.dir) { h.dir = dir; aim(dir); nudge(5); }
        if (h.serve) return;
        const to = y < -24 && h.role[2] || y > 24 && h.role[3] || h.role[1];
        if (to !== h.key) { change(h, to); nudge(5); }
      });
      const up = () => {
        const h = held.get(name);
        if (!h) return;
        held.delete(name);
        if (h.key) { key(h.key, false); s.heldAim = 0; }
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, up);
      return b;
    }

    /* ---------- the stick ---------- */

    // It is where the thumb lands, and its ring follows a thumb that goes too far. It never dives: a thumb that is lifted
    // and set down again on the run is not a wish to throw yourself on the floor.
    function stick() {
      const zone = el('t-stick', '<div class="t-base"><i></i></div><small>Move</small>'), base = zone.firstChild, knob = base.firstChild, R = 46;
      let id = null, o, way;
      const place = on => { const r = zone.getBoundingClientRect(); base.style.translate = on ? (o[0] - r.left) + 'px ' + (o[1] - r.top) + 'px' : ''; flag(zone, 'on', on); };
      zone.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!open() || id !== null) return;
        id = e.pointerId;
        zone.setPointerCapture?.(id);
        s.keyed = true;
        o = [e.clientX, e.clientY];
        way = 0;
        place(true);
        knob.style.translate = '';
      });
      zone.addEventListener('pointermove', e => {
        if (e.pointerId !== id || !open()) return;
        let x = e.clientX - o[0], y = e.clientY - o[1];
        const far = Math.hypot(x, y);
        if (far > R) { x *= R / far; y *= R / far; o = [e.clientX - x, e.clientY - y]; place(true); }
        knob.style.translate = x + 'px ' + y + 'px';
        // Sixteen ways, so that a thumb at rest is one way and not a shake.
        const a = Math.round(Math.atan2(-y, x) / (Math.PI / 8)) * Math.PI / 8;
        s.dir = far < 11 ? [0, 0] : [+Math.cos(a).toFixed(3), +Math.sin(a).toFixed(3)];
        // A new push up once a shot is picked is E on the keys: it volleys the ball. A stick held up
        // since before the pick is no new push: it has to come back, or turn well aside, first. Pulled down it only walks.
        const g = s.game, v = Math.abs(y), h = Math.abs(x), push = y < -26 && v > 1.7 * h;
        if (push && push !== way) {
          way = push;
          if (coming(g) && g.pick && !g.armed && g.time < g.shot.floor?.t) { s.cut = 1; nudge(5); }
        } else if (y > -14 || h > 1.2 * v) way = false;
      });
      const up = e => {
        if (e.pointerId !== id) return;
        id = null;
        if (s) s.dir = [0, 0];
        place(false);
        knob.style.translate = '';
      };
      for (const type of ['pointerup', 'pointercancel']) zone.addEventListener(type, up);
      return zone;
    }

    /* ---------- the court: a box to serve from ---------- */

    function court() {
      const field = el('t-field');
      field.addEventListener('pointerdown', e => {
        const g = s.game;
        e.preventDefault();
        // The last ball of a game: a tap goes to the card, as a key does.
        if (g?.over && !g.card && !s.reel) return key('j', true);
        if (!open() || !serving(g) || e.clientY < at(0, 0, 9.75)[1]) return;
        const side = e.clientX < full.x ? -1 : 1;
        if (side !== g.side) { if (!g.choose) return; s.swap = side; }
        s.keyed = true;
        tap('j');
      });
      return field;
    }

    /* ---------- every frame ---------- */

    function look() {
      raf = requestAnimationFrame(look);
      const g = s.game;
      if (!g) return;
      const on = open(), serves = on && serving(g), offer = on && !s.waiting || g.over && !g.card && !s.menu && !s.reel ? d.querySelector('.court-again')?.dataset.keys || '' : '';
      flag(d, 't-play', on);
      flag(d, 't-paused', s.away && !s.waiting && !g.over && !s.menu && !s.reel);
      flag(d, 't-new', g.points + g.bot < 2 && !g.games[0] && !g.games[1]);
      flag(d, 't-menu', s.menu);
      flag(d, 't-can-pause', on && !s.waiting);
      flag(d, 't-warm', g.warmup);
      flag(d, 't-count', g.warmup?.count);
      const start = layer.querySelector('.t-start'), guest = !!s.duo?.guest;
      if (start.disabled !== guest) { start.disabled = guest; put(start, guest ? 'Host starts the match' : 'Start match'); }
      // The card comes up under thumbs that are still playing: it takes no tap for its first .7 s.
      if (!g.card) fresh = 0;
      else if (!fresh) { fresh = performance.now(); flag(d, 't-fresh', true); }
      if (!fresh || performance.now() - fresh > 700) flag(d, 't-fresh', false);
      flag(chips, 'on', offer);
      flag(chips.lastChild, 'on', offer === 'RV');
      if (!on && held.size) letGo();
      // Your racket on the ball.
      if (g.shot !== hitBy) { if (g.shot && g.yours !== !!g.self && hitBy && !s.reel && g.rally > 1) nudge(Math.round(8 + 14 * (g.force || 0))); hitBy = g.shot; }
      const now = roles(g), choice = s.next || g.pick, armed = choice && (PICKS[choice] || 'o'), power = live(g) && g.pick && g.charge || 0;
      for (const name in buttons) {
        const b = buttons[name], { to, path, word, left, right } = b.parts, h = held.get(name), role = h?.role || now[name];
        // Review takes Dive's place on a narrow phone, and there is nothing to dive for then.
        flag(b, 'gone', !role || name === 'dive' && chips.lastChild.classList.contains('on'));
        if (!role) continue;
        const dive = name === 'dive', mine = !dive && armed && role.slice(1).includes(armed);
        const lit = on && (dive ? !!(g.armed || g.you.dive) && live(g) : serves ? s.next && { Drive: 'j', Kill: 'i', Lob: 'l' }[s.next] === role[1] : mine);
        const text = h?.key && h.key !== role[1] ? NAMES[h.key] : lit && mine && !serves && !h && armed !== role[1] ? NAMES[armed] : role[0];
        put(word, text);
        if (path.getAttribute('d') !== ICONS[text]) path.setAttribute('d', ICONS[text]);
        flag(b, 'lit', lit);
        flag(b, 'down', h);
        flag(b, 'rest', dive && !live(g));
        // Amber: the coach's shot, the only shot left, or a ball you will not reach on foot.
        flag(b, 'hot', dive ? beyond(g) : role[1] === 'o' || (!choice || g.glass?.kept === 1) && live(g) && g.tip?.[0] && role.slice(1).some(k => g.tip[0].includes(k.toUpperCase())));
        b.style.setProperty('--c', lit && !dive ? power.toFixed(2) : 0);
        put(to, NAMES[role[2]] || '');
        flag(left, 'on', lit && !dive && s.aim === -1);
        flag(right, 'on', lit && !dive && s.aim === 1);
      }
      boxes(g, serves);
    }
    // The boxes you may serve from.
    function boxes(g, serves) {
      const sides = serves && !s.next && !g.asked ? g.choose ? [-1, 1] : [g.side] : [], state = sides + '|' + full.scale + '|' + full.x + '|' + full.y;
      if (state === drawn) return;
      drawn = state;
      svg.innerHTML = sides.map(side => {
        const [a, b] = side < 0 ? [0, BOX] : [W - BOX, W], pts = [at(a, 0, SHORT), at(b, 0, SHORT), at(b, 0, SHORT - BOX), at(a, 0, SHORT - BOX)], [x, y] = [0, 1].map(i => pts.reduce((n, p) => n + p[i], 0) / 4);
        return '<path d="M' + pts.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L') + 'Z"/><text x="' + x.toFixed(1) + '" y="' + (y + 5).toFixed(1) + '">Serve</text>';
      }).join('');
    }

    /* ---------- on and off ---------- */

    function letGo() {
      for (const h of held.values()) if (h.key) key(h.key, false);
      held.clear();
      s.heldAim = 0;
    }
    const hide = () => { if (document.hidden && s.game?.shot && !s.away && !s.game.over) s.rest?.(); };
    const stop = e => e.preventDefault();
    // A phone lets sound start at the end of a tap, not at its beginning. The match made its sound at the beginning.
    const wake = () => { if (!woken && s.audio && !s.away) { woken = true; s.audio.mute(s.silent); } };
    me.mount = (stage, f, c) => {
      s = stage;
      canvas = c;
      me.fit(f, d.clientWidth, d.clientHeight);
      layer = el('t-layer');
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 't-draw');
      const pause = el('t-pause', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>', 'button');
      pause.setAttribute('aria-label', 'Pause');
      pause.onclick = () => { if (open() && !s.waiting) s.rest(); };
      chips = el('t-chips', '<button type="button" data-k="r">Replay</button><button type="button" data-k="v">Review</button>');
      chips.onclick = e => { const b = e.target.closest('button'); if (b) tap(b.dataset.k); };
      const start = el('t-start', 'Start match', 'button');
      start.onclick = () => { if (open() && s.game.warmup && !s.game.warmup.count) tap(SKIP); };
      layer.append(court(), svg, stick(), start, ...['dive', 'drop', 'lob', 'drive'].map(button), chips, pause);
      // A button that took the focus from the court would pause the match.
      layer.addEventListener('mousedown', stop);
      d.append(layer);
      // Nothing here is a long press, a selection, a zoom or a pull.
      for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) d.addEventListener(type, stop);
      d.addEventListener('touchmove', e => { if (!e.target.closest?.('.court-pick, .court-sum')) e.preventDefault(); }, { passive: false });
      d.addEventListener('touchend', wake);
      d.addEventListener('click', wake);
      document.addEventListener('visibilitychange', hide);
      raf = requestAnimationFrame(look);
    };
    me.close = () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', hide); held.clear(); };
    return me;
  }
  // squash.js calls this as it does for every file it fetches, and then make() for each match.
  window.heroPictures.touch = () => { window.heroPictures.touch.make = make; };
  const SHADE = ',0 6px 18px #0006!important';
  const CSS = [
    '#intro .is-touch{--st:env(safe-area-inset-top);--sb:max(env(safe-area-inset-bottom),14px);--sl:max(8px,env(safe-area-inset-left) - 30px);--sr:max(8px,env(safe-area-inset-right) - 30px);touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}',
    // Its padding is the notch and the home bar, for fit().
    '.t-probe{position:absolute;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) max(env(safe-area-inset-bottom),14px) env(safe-area-inset-left)}',
    // What is for a keyboard only.
    '#intro .is-touch :is(.court-move,.court-legend,.court-again,.court-hold,.court-key,.court-voice:not([title^=Music]),.court-vol,.court-level,.court-hint,.court-help>span,kbd){display:none!important}',
    // The music has its button in the warm-up, under the others. (It is the match's Voice button, with its strike when off.)
    '#intro .court-focus.is-touch:not(.t-warm) .court-voice,#intro .court-focus.is-touch.t-paused .court-voice{display:none!important}#intro .court-focus.is-touch.t-warm:not(.t-paused) .court-voice[title^=Music]{display:grid!important;position:absolute;top:56px;right:-56px}',
    // The score, smaller, over the stands. The reviews you have left show as the Review button.
    '#intro .court-focus.is-touch .is-playing small{zoom:.8;inset:calc((var(--st) + 8px)/.8) auto auto calc((var(--sl) + 4px)/.8)}#intro .t-up.is-touch .court-left{display:none}',
    // Its buttons, 48 px: sound and pause in play; Exit game before a match and on the card; Full screen with the levels and in the pause.
    '#intro .court-focus.is-touch .hero-find__caption b{z-index:3;top:calc(var(--st) + 8px);right:calc(var(--sr) + 4px);gap:8px;margin:0}#intro .t-can-pause.is-touch .hero-find__caption b{margin-right:56px}',
    '#intro .court-focus.is-touch b .court-play{box-sizing:border-box;display:grid;place-items:center;min-width:48px;height:48px;padding:0 12px;border-radius:24px;background:#04121e99;outline-color:#9df4de66}#intro .court-focus.is-touch b .court-play[hidden],#intro .is-touch.t-can-pause b .court-play:not([aria-label*=ute]),#intro .is-touch.t-paused b .court-play:not([aria-label]),#intro .is-touch:is(.t-play,.t-side.t-menu) b .court-play[aria-label="Full screen"]{display:none}',
    // The match's lines stand on the foot of the court.
    '#intro .court-focus.is-touch :is(.hero-find__caption,.court-line){inset:calc(var(--hint) - 34px) 8px auto!important}',
    '#intro .court-focus.is-touch .is-playing::after,#intro .court-focus.is-touch .court-line{font-size:16px;line-height:21px;text-align:center;text-wrap:balance;white-space:normal;text-shadow:0 0 3px #041423,0 0 6px #041423,0 0 12px #041423}',
    '#intro .is-touch [data-call^="You are"]~.court-help .court-line{display:none}',

    '#intro .t-layer{position:fixed;inset:0;z-index:1;pointer-events:none;font:600 16px/1 Display,Arial,sans-serif;transition:opacity .2s}',
    '#intro .t-field{position:absolute;inset:0;pointer-events:auto;touch-action:none}',
    '#intro .is-touch:is(.t-paused,.t-menu,:has(.court-sum)) .t-layer{visibility:hidden}',
    // Away with a replay, as the score is.
    '#intro .is-touch:has([data-reel]) .t-layer{opacity:0}#intro .is-touch:has([data-reel]) .t-layer *{pointer-events:none}',
    '#intro .t-draw{position:absolute;inset:0;width:100%;height:100%}#intro .t-draw path{fill:#ffca8333;stroke:#ffca83;stroke-width:1.5}#intro .t-draw text{font:600 15px Display,Arial,sans-serif;text-anchor:middle;fill:#ffca83;paint-order:stroke;stroke:#041423;stroke-width:4px;stroke-linejoin:round}',
    '@media(prefers-reduced-motion:no-preference){@keyframes t-box{to{fill:#ffca8314}}#intro .t-draw path{animation:t-box 1.2s ease-in-out infinite alternate}}',

    // The four buttons, in two rows round the corner of the right thumb: Drop and Drive, over them Dive and Lob.
    '#intro .t-shot{all:unset;box-sizing:border-box;position:absolute;z-index:2;right:calc(var(--sr) + var(--x));bottom:calc(var(--sb) + var(--y));display:grid;align-content:center;justify-items:center;gap:3px;width:var(--d);height:var(--d);border-radius:50%;pointer-events:auto;touch-action:none;cursor:pointer;transition:opacity .18s;background:radial-gradient(circle at 50% 30%,#12465580,#06202cd9 72%);box-shadow:inset 0 0 0 1.5px #9df4de80' + SHADE + ';color:#d9fff5!important}',
    '#intro .t-shot :is(b,i){font:650 16px/1.05 Display,Arial,sans-serif;color:inherit!important}#intro .t-shot b{max-width:4.2em;text-align:center}#intro .t-shot svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '#intro .t-shot .t-to{font:600 12px/1 Display,Arial,sans-serif;opacity:.8}#intro .t-to:empty{display:none}#intro .t-to::before{content:"→";display:inline-block;margin-right:4px;rotate:-90deg}',
    '#intro .t-drive{--d:104px;--x:0px;--y:0px}#intro .t-drive b{font-size:20px}#intro .t-drive svg{width:26px;height:26px}#intro .t-shot.t-drive .t-to{font-size:14px}',
    '#intro .t-drop{--d:78px;--x:110px;--y:0px}#intro .t-lob{--d:74px;--x:14px;--y:112px}#intro .t-dive{--d:72px;--x:100px;--y:90px}',
    '#intro .t-dive.rest{opacity:.45}',
    // The site has colours of its own for a button under a pointer, and a finger leaves one there.
    '#intro .t-layer .t-shot{color:#d9fff5!important}#intro .t-layer .t-shot.hot{color:#ffca83!important}#intro .t-layer .t-shot.lit{color:#051923!important}',
    '#intro .t-shot.hot:not(.lit){box-shadow:inset 0 0 0 2px #ffca83' + SHADE + ';color:#ffca83!important}',
    '#intro .t-shot.lit{background:#ffca83;box-shadow:0 0 0 1px #ffca83' + SHADE + ';color:#051923!important}#intro .t-shot.down{scale:.95}',
    '#intro .t-shot.gone,#intro .is-touch:not(.t-play) :is(.t-shot,.t-stick){opacity:0;pointer-events:none}',
    // The power, round the thumb and outside the button, where the thumb does not cover it.
    '#intro .t-ring{position:absolute;inset:-8px;border-radius:50%;background:conic-gradient(#ff7a3d calc(var(--c,0)*100%),#0000 0);-webkit-mask:radial-gradient(closest-side,#0000 calc(100% - 6px),#000 calc(100% - 5px));mask:radial-gradient(closest-side,#0000 calc(100% - 6px),#000 calc(100% - 5px))}',
    '#intro .t-shot :is(.t-left,.t-right){position:absolute;top:50%;margin-top:-13px;font-size:26px;color:#ffca83!important;opacity:0}#intro .t-left{right:calc(100% + 6px)}#intro .t-right{left:calc(100% - 6px)}#intro .t-shot :is(.t-left,.t-right).on{opacity:1}',

    // The stick: all of the lower left corner takes the thumb.
    '#intro .t-stick{position:absolute;z-index:1;left:0;bottom:0;width:calc(100vw - 200px - var(--sr));height:calc(var(--sb) + 186px);pointer-events:auto;touch-action:none}',
    '#intro .t-base{position:absolute;left:0;top:0;width:92px;height:92px;margin:-46px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #9df4de80;background:#06202c99}#intro .t-stick:not(.on) .t-base{left:calc(50% + var(--sl)/2);top:calc(100% - var(--sb) - 56px);opacity:.75}',
    '#intro .t-base i{position:absolute;inset:24px;border-radius:50%;background:#9df4de59;box-shadow:inset 0 0 0 1.5px #9df4de}#intro .t-stick.on .t-base i{background:#9df4de}',
    '#intro .t-stick small{position:absolute;left:var(--sl);right:0;bottom:calc(var(--sb) + 112px);font:500 14px/17px Display,Arial,sans-serif;text-align:center;color:#9cc9bf}#intro .is-touch:not(.t-new) .t-stick small,#intro .t-stick.on small{opacity:0}',
    // Start match, as the button of the keyboard's court: upright in the middle, under the court; on its side under the score.
    '#intro .t-layer .t-start{all:unset;display:none;position:absolute;z-index:3;left:calc(var(--sl) + 8px);top:calc(var(--st) + 84px);padding:0 20px;border-radius:22px;background:#04121ee6;box-shadow:inset 0 0 0 1.5px #ffca83!important;font:600 18px/44px Display,Arial,sans-serif;white-space:nowrap;color:#ffca83!important;pointer-events:auto;cursor:pointer}#intro .t-layer .t-start:disabled{color:#d9b98a!important;opacity:.85!important}#intro .t-up .t-layer .t-start{left:50%;top:calc(var(--hint) + 6px);translate:-50%}@media(prefers-reduced-motion:no-preference){#intro .t-layer .t-start{animation:court-start 1.2s 1s ease-in-out}#intro .court-focus:has(small.swap) .t-layer .t-start{animation-name:court-swap}}#intro .t-warm.t-play:not(.t-count) .t-layer .t-start{display:block}',
    // A replay and a review, over the stick after a point.
    '#intro .t-chips{position:absolute;z-index:3;left:calc(var(--sl) + 4px);bottom:calc(var(--sb) + 134px);display:flex;gap:8px}',
    '#intro .t-chips button{all:unset;display:none;box-sizing:border-box;width:86px;border-radius:24px;background:#04121eee;box-shadow:inset 0 0 0 1.5px #9df4de!important;font:600 16px/48px Display,Arial,sans-serif;text-align:center;color:#9df4de!important;pointer-events:auto;cursor:pointer}#intro .t-chips.on button:first-child,#intro .t-chips button.on{display:block}#intro .t-chips button.on{background:#ffca83;box-shadow:none!important;color:#051923!important}',
    '#intro .t-pause{all:unset;position:fixed;z-index:4;top:calc(var(--st) + 8px);right:calc(var(--sr) + 4px);display:none;width:48px;height:48px;border-radius:50%;background:#04121e99;box-shadow:inset 0 0 0 1px #9df4de66;pointer-events:auto;cursor:pointer}#intro .t-can-pause .t-pause{display:grid;place-items:center}#intro .t-pause svg{width:22px;fill:none;stroke:#9df4de;stroke-width:1.8;stroke-linejoin:round}',

    // On its side: the thumbs have the margins of the court.
    '#intro .t-side .t-drive{--d:92px}#intro .t-side .t-drop{--d:72px;--x:98px}#intro .t-side .t-lob{--d:70px;--x:10px;--y:100px}#intro .t-side .t-dive{--d:66px;--x:88px;--y:82px}',
    '#intro .t-side .t-stick{width:max(var(--margin) + 24px,190px);height:calc(100% - var(--st) - 110px)}',

    '@media(max-width:739px){#intro .court-focus.t-side.is-touch .court-line,#intro .court-focus.t-side.is-touch .is-playing::after{font-size:14px}}',

    // The pause.
    '#intro .court-focus.is-touch .court-rest:not(:empty){top:50%;left:50%;display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(340px,90vw);height:auto;min-height:0;margin:0;padding:22px 20px 20px;box-shadow:0 20px 60px #000a}#intro .court-focus.is-touch .court-rest b{grid-column:1/-1;margin:0 0 4px;text-align:center}',
    '#intro .court-focus.is-touch .court-rest [data-menu]{justify-content:center;min-height:56px;margin:0;border-radius:28px;box-shadow:inset 0 0 0 1.5px #9df4de80;font:600 16px/20px Display,Arial,sans-serif;color:#9df4de!important}',
    '#intro .court-focus.is-touch .court-rest [data-menu=j]{grid-column:1/-1;background:#ffca83;box-shadow:none;font-size:19px;color:#051923!important}#intro .court-focus.is-touch .court-rest [data-menu=g]{grid-column:1/-1}#intro .court-focus.is-touch .court-rest [data-menu=q]{grid-column:1/-1;min-height:48px;box-shadow:none;color:#b9d5d9!important}',
    // The version, in the card's corner: a phone on its side has no height left for a line more.
    '#intro .court-focus.is-touch .court-rest [data-menu=n]{top:8px;right:8px;bottom:auto;left:auto;transform:none;flex-direction:column;gap:0;width:92px;min-height:48px;box-shadow:none;font-size:13px;line-height:17px;color:#8fa9ae!important}',
    // The levels, the length and the colour. The court stays where it is behind them.
    '#intro .court-focus.is-touch .hero-field{translate:none}',
    '#intro .is-touch .court-pick{inset:calc(var(--st) + 64px) 0 var(--sb)}#intro .is-touch .court-span button{min-height:48px;padding:6px 16px}#intro .is-touch .court-hues button{width:44px;height:44px}#intro .is-touch .court-go .court-play{box-sizing:border-box;min-height:52px;padding:13px 24px!important;border-radius:26px}',
    '#intro .t-side.is-touch .court-pick{inset:8px 0 8px;justify-items:start;padding-left:calc(var(--sl) + 8px)}#intro .t-side.is-touch .court-pick>div{width:min(100vw - var(--sl) - var(--sr) - 176px,640px);padding:14px 18px}#intro .t-side.is-touch .court-three{grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:8px}#intro .t-side.is-touch .court-three button{padding:10px 14px;gap:2px}#intro .t-side.is-touch .court-three b{font-size:20px;line-height:23px}#intro .t-side.is-touch .court-three em{top:11px;right:12px;font-size:13px}#intro .t-side.is-touch .court-three small:empty{display:none}#intro .t-side.is-touch .court-head{gap:4px 12px;margin-bottom:10px}#intro .t-side.is-touch .court-head strong{font-size:22px}',
    // The card after a game. It takes no tap at first (t-fresh): the thumbs are still playing.
    '#intro .is-touch.t-fresh .court-help{pointer-events:none!important}#intro .court-focus.is-touch .court-bar{bottom:calc(var(--sb) + 2px)}',
    '#intro .court-focus.is-touch .court-help:has(.court-sum){bottom:calc(19*var(--e) + 24px + var(--sb));max-height:calc(100% - 19*var(--e) - 96px - var(--sb) - var(--st));touch-action:pan-y}#intro .t-up.is-touch .court-go .court-play{grid-column:1/-1;justify-self:stretch;text-align:center}#intro .is-touch .court-sum .court-go .court-play{min-height:52px;box-sizing:border-box;padding:13px 22px;border-radius:26px}',
    '#intro .t-up.is-touch .court-sum section~div,#intro .t-side.is-touch .court-sum :is(section,section~div){display:none}#intro .t-side.is-touch{--b:min(94vw,560px)}#intro .t-side.is-touch .court-help:has(.court-sum){max-height:calc(100% - 19*var(--e) - 36px - var(--sb))}'
  ].join('');
})();
