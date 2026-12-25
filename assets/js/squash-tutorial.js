/* How to play (25 Dec 2026): a few moments of the squash match to try, fetched only when opened.
   Each step is a short moment of real play that plays over and over: a second copy of the match
   (hero-projects.js, untouched) runs on a clock stepped by hand, from a fixed seed, with the keys of a script fed
   to its own keyboard handler. Press the step's key and the same moment starts again with the hands on the
   match instead of the script. Nothing here is drawn or decided by this file but the frame round it.
   squash.js hands over HERO and the stage. The steps and their scripts are data:
   assets/data/squash-lessons.json, recorded from the match itself by a robot player. A change to the match's
   play means recording them again: a replay that no longer ends as recorded is left out, not shown wrong. */
window.heroPictures.how = function (HERO) {
  'use strict';
  const { AMBER, TAU, intro } = HERO, rgba = HERO.rgba;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // One step of the match's clock, in ms. A replay is the same every time because every step is this long,
  // or a whole fraction of it where the script slows down.
  const STEP = 1000 / 60;
  // A moment is shown, and played, a little slower than a match: calmer to read and easier to join.
  const PACE = .8;
  const SHOTS = { j: 'Drive', k: 'Drop', l: 'Lob', u: 'Boast', i: 'Kill', o: 'Back wall' }, SERVES = { j: 'Serve', l: 'Lob', i: 'Hard' };
  const PLAY = ['w', 'a', 's', 'd', ' ', 'j', 'k', 'l', 'u', 'i', 'o'];
  // The sound is never made here. Every call on it is taken and dropped.
  const MUTE = new Proxy({}, { get: () => () => 0 });

  /* ---------- one court: a copy of the match and its clock ---------- */

  function Court(canvas) {
    const cx = canvas.getContext('2d'), own = { projects: {} };
    const trace = pts => { cx.beginPath(); pts.forEach((p, i) => { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); };
    window.heroPictures.projects({ ...HERO, cx, trace, SCENES: own });
    const scene = own.projects;
    let s, full, T, n, sub, at, clip, lit, held, DPR = 1;
    // What the match writes to: its score line, its key legend with the cue and the coach's line. Never on the page.
    const tag = el('div', '', '<small></small>'), help = el('div'), box = el('div');
    const me = { canvas, lit: () => lit, held: () => held, get s() { return s; }, get g() { return s.game; }, get n() { return n; }, get T() { return T; } };

    me.size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      DPR = Math.min(devicePixelRatio || 1, 2);
      if (!w || !h) return;
      canvas.width = Math.round(w * DPR);
      canvas.height = Math.round(h * DPR);
      if (!s) return;
      // The court's radius: 2.1 of them across the back wall, 1.8 from the out line to the glass.
      s.r = Math.min(w / 2.16, h / 1.86);
      s.x = w / 2;
      s.y = h / 2 + .02 * s.r;
    };
    // A new match on this court, frozen before its first key. clip: { seed, botFirst, level, keys: [[step, key, down]], slow: [[from, to, parts]] }.
    me.reset = c => {
      clip = c;
      help.innerHTML = scene.help;
      tag.innerHTML = '<small></small>';
      tag.removeAttribute('data-call');
      s = { id: 'projects', k: 1, x: 0, y: 0, r: 1, tag, help, note: el('div'), status: el('span'), level: c.level || 0, botFirst: !!c.botFirst, seed: c.seed,
        game: null, held: '', aim: 0, heldAim: 0, swap: 0, next: null, dir: null, away: true, waiting: true, silent: true, audio: MUTE, film: [] };
      full = { s, d: box, keys: new Set(), wake() {}, resume() { if (s.game) s.game.t = T; } };
      // With no report the match opens no level popup. It is given one afterwards, so that it speaks as it does in a match.
      scene.keyboard(full, canvas);
      s.report = () => {};
      T = n = sub = at = 0;
      lit = {};
      held = {};
      me.size();
      scene.amber(s, T);
      return me;
    };
    me.key = (key, down) => {
      box['onkey' + (down ? 'down' : 'up')]({ type: down ? 'keydown' : 'keyup', key, target: canvas, repeat: false, preventDefault() {}, stopPropagation() {} });
      lit[key] = down;
      if (down) held[key] = s.game.w; else delete held[key];
    };
    // How many parts this step is cut into: 1, or more where the script slows the picture down.
    const parts = () => { for (const [a, b, k] of clip.slow || []) if (n >= a && n < b) return k; return 1; };
    me.slow = () => parts();
    // One tick of the clock. The script's keys for a step are pressed before it.
    me.tick = () => {
      const k = parts();
      if (!sub) while (at < clip.keys.length && clip.keys[at][0] <= n) { const [, key, down] = clip.keys[at++]; me.key(key, !!down); }
      T += STEP / k;
      scene.amber(s, T);
      if (++sub >= k) { sub = 0; n++; }
    };
    me.to = step => { while (n < step) me.tick(); return me; };
    // A step with no script: the keys are whoever's hands are on them.
    me.free = () => { s.idle = false; T += STEP; scene.amber(s, T); n++; };
    // The match's own picture, and the amber ball the page draws over it.
    me.paint = ring => {
      if (!canvas.width) me.size();
      cx.resetTransform();
      cx.clearRect(0, 0, canvas.width, canvas.height);
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.lineJoin = 'round';
      scene.before(s, T);
      scene.after(s, T);
      const [X, Y, size, hush = 0] = scene.amber(s, T);
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.globalAlpha = 1;
      const glow = cx.createRadialGradient(X, Y, 0, X, Y, 17);
      glow.addColorStop(0, rgba(AMBER, .144 * (1 - hush)));
      glow.addColorStop(1, rgba(AMBER, 0));
      cx.fillStyle = glow;
      cx.fillRect(X - 17, Y - 17, 34, 34);
      cx.fillStyle = rgba(AMBER, .95 * (1 - hush));
      cx.beginPath();
      cx.arc(X, Y, size, 0, TAU);
      cx.fill();
      if (ring) {
        cx.strokeStyle = rgba(AMBER, .9);
        cx.lineWidth = 1.5;
        cx.beginPath();
        cx.arc(X, Y, 15 + 5 * ring, 0, TAU);
        cx.stroke();
      }
      return [X, Y];
    };
    // What the match itself says at this moment: the call, the line on the wall, the coach, the cue.
    me.says = () => {
      const g = s.game, text = q => help.querySelector(q)?.textContent || '';
      return { call: tag.dataset.call || '', wall: g.pause > 0 && g.called ? (g.called[2] || '').replace('|', ' ') : '', coach: g.tip?.[1] || '', cue: text('.court-cue'), won: g.pause > 0 && g.called ? g.called[1] : null, reason: g.pause > 0 && g.called ? g.called[0] : '' };
    };
    // Enough of the state to know that a replay ended as it did when it was written.
    me.mark = () => {
      const g = s.game, q = me.says();
      return [g.points, g.bot, g.rally || 0, q.call, q.coach, g.ball.map(v => Math.round(v * 100)).join(',')].join('|');
    };
    return me;
  }

  /* ---------- the frame: one moment at a time, and it is yours when you press its key ---------- */

  // A step is one short moment of a rally that plays over and over. Press its key at any time and the same moment
  // starts again with your hands on the match; it keeps starting again, so there is no failing it. On screen: the
  // court, one line, the key, the count and Next. The site's own rules colour every button and heading with
  // !important, so the colours here say it too.
  const css = [
    '.how{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:radial-gradient(ellipse 60% 70% at 50% 52%,#0a3040,#051422 70%,#020912);color:#b9d5d9;font:500 16px/1.45 Display,Arial,sans-serif;overflow:hidden}',
    '.how::backdrop{background:#020912}',
    '.how *{box-sizing:border-box}.how button{all:unset;cursor:pointer}.how :focus-visible{outline:2px solid #9df4de;outline-offset:3px}.how [tabindex="-1"]{outline:0}',
    '.how-in{display:grid;grid-template-rows:auto minmax(0,1fr);height:100%;max-width:1180px;margin:0 auto;padding:16px 28px 26px}',
    '.how-top{display:flex;align-items:center;justify-content:space-between;min-height:30px}',
    '.how-count{margin:0;padding:0;font:500 15px/22px Display,Arial,sans-serif;font-style:normal;color:#8da8ad}',
    '.how .how-x{padding:1px 6px 1px 12px;border:1px solid #9df4de4d;border-radius:14px;font:500 13.5px/24px Display,Arial,sans-serif;color:#9cc9bf!important}.how .how-x:hover{border-color:#9df4de;color:#eefbf7!important}',
    '.how kbd{display:inline-block;min-width:22px;padding:0 6px;border:1px solid currentColor;border-radius:5px;background:none;font:600 12.5px/20px Display,Arial,sans-serif;text-align:center;color:inherit}',
    '.how-x kbd,.how-next kbd,.how-play kbd{margin-left:9px;opacity:.75}',
    '.how-step{display:grid;grid-template-rows:auto minmax(0,1fr) auto;justify-items:center;min-height:0}.how-step[hidden],.how-card[hidden]{display:none}',
    '.how-say{margin:4px 0 16px;padding:0;font:580 clamp(28px,3.5vw,44px)/1.15 Display,Arial,sans-serif;letter-spacing:-.035em;text-transform:none;text-align:center;color:#eefbf7!important}',
    '.how-stage{position:relative;width:100%;min-height:0;overflow:hidden}',
    '.how-stage canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:1px solid #9df4de26;border-radius:14px;background:#030d18;transition:border-color .3s}.how-stage.yours canvas{border-color:#ffca83}',
    '.how-foot{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;width:100%;min-height:104px;margin-top:16px}',
    '.how-keys{position:relative;grid-column:2;display:flex;align-items:center;gap:12px}',
    '.how-keys kbd{min-width:68px;padding:0 18px;border:2px solid #9df4de80;border-radius:14px;background:#0b2c3a99;font:700 30px/64px Display,Arial,sans-serif;color:#eefbf7;transition:background .35s .2s,color .35s .2s,border-color .35s .2s}',
    '.how-keys kbd.down{border-color:#ffca83;background:#ffca83;color:#051923;transition:none}',
    '.how-wasd{display:grid;grid-template-columns:repeat(3,auto);gap:6px}.how-wasd kbd{min-width:54px;padding:0;font-size:22px;line-height:46px}.how-wasd kbd:first-child{grid-column:2}.how-wasd kbd:nth-child(2){grid-column:1}',
    // The tick: once the moment has been done, and it stays.
    '.how-keys::after{content:"";position:absolute;left:calc(100% + 16px);top:50%;width:13px;height:24px;border:solid #ffca83;border-width:0 4px 4px 0;transform:translateY(-70%) rotate(45deg) scale(0);transition:transform .25s}.how-keys.ok::after{transform:translateY(-70%) rotate(45deg)}',
    '.how .how-next,.how .how-play,.how .how-other{padding:10px 14px 10px 24px;border-radius:25px;font:600 19px/28px Display,Arial,sans-serif;white-space:nowrap}',
    '.how .how-next{grid-column:3;justify-self:end;outline:1px solid #9df4de4d;color:#8da8ad!important;transition:background .3s,color .3s}.how .how-next.go,.how .how-play{outline:0;background:#ffca83;color:#051923!important;box-shadow:0 0 0 5px #ffca831f}.how .how-next.go:hover,.how .how-play:hover{background:#ffdda8}',
    '.how .how-other{padding:10px 24px;outline:1px solid #9df4de80;color:#9df4de!important}.how .how-other:hover{background:#9df4de22}.how .how-other[hidden]{display:none}',
    '.how-card{display:grid;align-content:center;justify-items:center;gap:8px;min-height:0;text-align:center}',
    '.how-card h3{margin:0 0 22px;padding:0;font:580 clamp(32px,4vw,52px)/1.15 Display,Arial,sans-serif;letter-spacing:-.035em;text-transform:none;color:#eefbf7!important}',
    '.how-acts{display:flex;align-items:center;gap:16px}',
    '@media(max-width:700px){.how-foot{grid-template-columns:1fr;justify-items:center;gap:12px}.how-keys,.how .how-next{grid-column:1;justify-self:center}}',
    '@media(prefers-reduced-motion:reduce){.how *{transition:none!important}}'
  ].join('');

  // What has been done, kept in this browser by the ids of the steps.
  const SEEN = 'squash.how';
  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem(SEEN)) || []); } catch {}
  const cap = k => k === ' ' ? 'Space' : k.toUpperCase();

  // list: the steps on show, the basics or the shots behind More shots (more). mode: demo, or you.
  let d, data, court, opener, raf = 0, run = 0, list = [], at = 0, more = false, card = '', mode = 'demo', won = false, idle = 0, touched = false;
  // The play keys that are down under the hands, whoever has the match.
  const downs = new Set();
  const q = sel => d.querySelector(sel);

  // Has the moment been done? base: the match's last shot when the moment began. held: steps with a move key down.
  function did(s, base, held) {
    const g = court.g, shot = g.shot;
    if (s.need === 'move') return held >= 30;
    if (!shot || shot === base || !g.yours || shot.fault) return false;
    if (s.need === 'power') return (g.swung?.[1] || 0) >= .9;
    if (s.need === 'dive') return /Diving/.test(court.says().call);
    return !s.want || new RegExp(s.want).test(shot.name);
  }

  function build() {
    d = el('dialog', 'how');
    d.setAttribute('aria-label', 'How to play');
    d.innerHTML = '<style>' + css + '</style><div class="how-in"><div class="how-top"><p class="how-count"></p><button type="button" class="how-x">Close <kbd>Esc</kbd></button></div>'
      + '<div class="how-step" tabindex="-1"><h3 class="how-say"></h3><div class="how-stage"><canvas></canvas></div>'
      + '<div class="how-foot"><div class="how-keys"></div><button type="button" class="how-next">Next<kbd>Enter</kbd></button></div></div>'
      + '<div class="how-card" tabindex="-1" hidden><h3></h3><div class="how-acts"><button type="button" class="how-play">Play a game<kbd>Enter</kbd></button><button type="button" class="how-other"></button></div></div></div>';
    court = Court(q('canvas'));
    q('.how-x').onclick = () => d.close();
    q('.how-next').onclick = next;
    q('.how-play').onclick = () => { d.close(); intro.querySelector('.court-play').click(); };
    q('.how-other').onclick = () => card === 'end' ? begin(data.more, true, 0) : begin(data.basics, false, 0);
    // A click leaves the keys with the lesson, not with the button: Space is a key of the match.
    d.onclick = e => { if (e.target.closest('button') && d.open) (card ? q('.how-card') : q('.how-step')).focus({ preventScroll: true }); };
    d.onclose = () => { stop(); downs.clear(); opener?.focus({ preventScroll: true }); };
    d.onkeydown = d.onkeyup = e => {
      const key = e.key.toLowerCase(), down = e.type === 'keydown';
      if (e.altKey || e.ctrlKey || e.metaKey || key === 'escape' || key === 'tab') return;
      // The key of the step, or a move key, takes the moment over. Once it is yours every key of the match is.
      if (!card && PLAY.includes(key) && (mode === 'you' || list[at].keys.includes(key) || 'wasd'.includes(key))) {
        e.preventDefault();
        if (e.repeat) return;
        down ? downs.add(key) : downs.delete(key);
        touched = true;
        if (mode !== 'you') { if (down) { idle = 0; loop(true); } }
        else if (down || court.lit()[key]) court.key(key, down);
        return;
      }
      if (!down || e.repeat || e.target.closest('button')) return;
      if (key === 'enter') card ? q('.how-play').click() : next();
      else if (key === 'arrowright' && !card) next();
      else if (key === 'arrowleft' && !card) back();
      else return;
      e.preventDefault();
    };
    // Outside the stage, so that neither the site's rules for #main nor the match's for #intro reach it.
    document.body.append(d);
    addEventListener('blur', () => { if (mode === 'you') for (const k of downs) court.key(k, false); downs.clear(); });
    new ResizeObserver(fit).observe(q('.how-stage'));
  }
  // The court is as large as the space allows, at its own shape.
  function fit() {
    const stage = q('.how-stage'), c = court.canvas, w = Math.floor(Math.min(stage.clientWidth, stage.clientHeight * 1.16));
    if (w < 40) return;
    c.style.width = w + 'px';
    c.style.height = Math.floor(w / 1.16) + 'px';
    court.size();
    if (court.s) court.paint();
  }
  function stop() { run++; cancelAnimationFrame(raf); raf = 0; }
  function ticks() {
    try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch {}
    // The card on the first screen shows the same ticks.
    intro.querySelectorAll('.squash-learn [data-id]').forEach(li => li.classList.toggle('seen', seen.has(li.dataset.id)));
  }
  // A replay written for another version of the match may no longer end as it did. It is played through unseen
  // first, and its step is left out if it does not: words that no longer fit the picture are worse than none.
  const valid = s => s.ok ??= court.reset(s.clip).to(s.clip.to).mark() === s.clip.mark;
  // The keys follow the script, or the hands: down while held.
  function keys() { const lit = court.lit(); q('.how-keys').querySelectorAll('kbd').forEach(k => k.classList.toggle('down', !!lit[k.dataset.k])); }

  function begin(steps, shots, i) {
    more = shots;
    list = steps.filter(valid);
    if (!list.length) return show('old');
    card = '';
    q('.how-card').hidden = true;
    q('.how-step').hidden = false;
    step(i);
  }
  function step(i) {
    at = Math.max(0, Math.min(list.length - 1, i));
    const s = list[at], key = k => '<kbd data-k="' + k + '">' + cap(k) + '</kbd>';
    q('.how-count').textContent = (at + 1) + ' of ' + list.length;
    q('.how-say').textContent = s.say;
    q('.how-keys').innerHTML = s.keys === 'wasd' ? '<div class="how-wasd">' + [...s.keys].map(key).join('') + '</div>' : [...s.keys].map(key).join('');
    q('.how-keys').classList.remove('ok');
    q('.how-next').classList.remove('go');
    q('.how-step').focus({ preventScroll: true });
    won = false;
    idle = 0;
    fit();
    loop(false);
  }

  // The moment, over and over. yours: the script's keys stop where the moment begins, and the hands have the match.
  function loop(yours) {
    stop();
    const mine = run, s = list[at], c = s.clip;
    mode = yours ? 'you' : 'demo';
    q('.how-stage').classList.toggle('yours', yours);
    court.reset(yours ? { ...c, keys: c.keys.filter(e => e[0] < c.from) } : c).to(c.from);
    if (yours) {
      for (const k in court.lit()) if (court.lit()[k]) court.key(k, false);
      for (const k of downs) court.key(k, true);
    }
    touched = false;
    const base = court.g.shot;
    let last = performance.now(), owed = 0, held = 0, rest = 0, shot = base, hit = 0, over = 0;
    const frame = now => {
      if (mine !== run || !d.open) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(50, now - last);
      last = now;
      if (rest > 0) {
        // A breath, and the moment again. Left alone for two rounds, it is shown again by the script.
        if ((rest -= dt) > 0) return;
        if (!yours && motion.matches) return cancelAnimationFrame(raf);
        if (yours) idle = touched || downs.size ? 0 : idle + 1;
        return loop(yours && idle < 2);
      }
      owed += dt * PACE;
      while (owed >= STEP && !rest) {
        owed -= STEP;
        if (!yours) court.tick();
        else {
          court.free();
          const lit = court.lit(), g = court.g;
          if (lit.w || lit.a || lit.s || lit.d) held++;
          if (g.shot !== shot) { shot = g.shot; if (g.yours) hit = court.n; }
          if (g.pause > 0) over++;
          if (!won && did(s, base, held)) good();
        }
        // Your own shot is seen out before the moment starts again; a point that has ended is not dwelt on.
        if (court.n >= (yours ? Math.min(c.to + 90, Math.max(c.to, hit && hit + 55)) : c.to) || over > 45) rest = yours ? 300 : 650;
      }
      court.paint();
      keys();
    };
    court.paint();
    keys();
    raf = requestAnimationFrame(frame);
  }
  function good() {
    won = true;
    seen.add(list[at].id);
    ticks();
    q('.how-keys').classList.add('ok');
    q('.how-next').classList.add('go');
  }
  function next() { at < list.length - 1 ? step(at + 1) : show(more ? 'all' : 'end'); }
  function back() { if (at) step(at - 1); }

  // The cards: after the basics, after the shots, and when the replays are for another match.
  function show(which) {
    stop();
    card = which;
    mode = 'demo';
    q('.how-step').hidden = true;
    q('.how-card').hidden = false;
    q('.how-count').textContent = '';
    q('.how-card h3').textContent = which === 'end' ? 'That’s the basics.' : which === 'all' ? 'That’s every shot.' : 'These lessons are for another version of the match.';
    q('.how-other').textContent = which === 'end' ? 'More shots' : 'Basics again';
    q('.how-other').hidden = which === 'old';
    q('.how-card').focus({ preventScroll: true });
  }

  async function open(from) {
    opener = from || document.activeElement;
    if (!data) data = await fetch(intro.dataset.lessons).then(r => r.json());
    if (!d) build();
    d.showModal();
    // A newcomer starts at the first of the basics not yet done. Somebody who has done them all gets the choice.
    const first = data.basics.findIndex(s => !seen.has(s.id));
    first < 0 ? show('end') : begin(data.basics, false, first);
  }
  // state: for the check script, what the frame is doing.
  Object.assign(window.heroPictures.how, { open, Court, state: () => ({ n: court.n, mode, won, card, id: list[at]?.id }), did: (s, court2, base, held) => { const mineCourt = court; court = court2; try { return did(s, base, held); } finally { court = mineCourt; } } });
};
