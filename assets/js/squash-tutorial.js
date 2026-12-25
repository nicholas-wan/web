/* How to play (25 Dec 2026): a few moments of the squash match to try, fetched only when opened.
   It opens on a grid: a small court a step, still until it is pointed at, and its name. A step picked is one
   short moment of real play that plays over and over: a second copy of the match (hero-projects.js,
   untouched) runs on a clock stepped by hand, from a fixed seed, with the keys of a script fed to its own
   keyboard handler. Press the step's key and the same moment starts again with the hands on the match
   instead of the script. Nothing here is drawn or decided by this file but the frame round it.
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
  const PLAY = ['w', 'a', 's', 'd', ' ', 'j', 'k', 'l', 'u', 'i', 'o'], ARROWS = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };
  // A newcomer could be put straight into the first step. The grid first is what was asked for.
  const STRAIGHT = false;
  // A court that is never heard: every call on its sound is taken and dropped.
  const MUTE = new Proxy({}, { get: () => () => 0 });

  /* ---------- the sound of a step ---------- */

  // The match makes its own sound object at the first key of a court that has none. The step's court is left
  // without one once, the match's is kept (real), and from then on the court is given `ears`: the ball on
  // racket, wall and floor, the feet and a fall go through, and only while a moment is on screen. The court
  // stays `silent`, which is what the match asks before the marker speaks or the gallery claps, so neither is
  // fetched or heard. The murmur of a long rally is left out by calling every shot the first.
  const HEARD = ['swing', 'hit', 'squeak', 'fall', 'miss', 'knock', 'frame', 'wind'];
  let real = null, way = null, live = false, shut = true;
  // Off in the match (the volume at nothing) is off here. squash.js may hand over its mute button as HERO.sound.
  const quiet = HERO.sound || { off: false };
  const sounds = () => { if (quiet.off) return false; try { const v = localStorage.getItem('squash.vol'); return v === null || +v !== 0; } catch { return true; } };
  const ears = new Proxy({}, { get: (_, k) => (...a) => { if (live && !shut && HEARD.includes(k)) { if (k === 'swing') a[4] = 0; real?.[k]?.(...a); } return 0; } });
  // The key at which the match makes its sound: one more gain is put at its way out, so that a moment that is
  // shown can be half as loud as one that is played. Without it everything is at the match's own level.
  function born(press) {
    const AC = window.AudioContext;
    if (!AC) return press();
    window.AudioContext = class extends AC { get destination() { if (!way) { way = this.createGain(); way.gain.value = 0; way.connect(super.destination); } return way; } };
    try { press(); } finally { window.AudioContext = AC; }
  }
  const loud = v => { try { way?.gain.setTargetAtTime(v, way.context.currentTime, .04); } catch {} };
  // Nothing of a moment is heard after it has left the screen.
  function hush() { live = false; if (real && !shut) { shut = true; try { real.mute(true); } catch {} } loud(0); }
  function sing(yours) {
    if (!real || !sounds()) return hush();
    if (shut) { shut = false; try { real.mute(false); } catch {} }
    loud(yours ? 1 : .5);
  }

  /* ---------- one court: a copy of the match and its clock ---------- */

  // fixed: [width, height, pixels a unit] for a court that is drawn off the page.
  function Court(canvas, fixed) {
    const cx = canvas.getContext('2d'), own = { projects: {} };
    const trace = pts => { cx.beginPath(); pts.forEach((p, i) => { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); };
    window.heroPictures.projects({ ...HERO, cx, trace, SCENES: own });
    const scene = own.projects;
    let s, full, T, n, sub, at, clip, lit, held, DPR = 1;
    // What the match writes to: its score line, its key legend with the cue and the coach's line. Never on the page.
    const tag = el('div', '', '<small></small>'), help = el('div'), box = el('div');
    const me = { canvas, lit: () => lit, held: () => held, get s() { return s; }, get g() { return s.game; }, get n() { return n; }, get T() { return T; } };

    me.size = () => {
      const [w, h, r] = fixed || [canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio || 1, 2)];
      DPR = r;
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
    // audio: what the match's sounds are sent to. None (null), and the match makes its own at the first key.
    me.reset = (c, audio = MUTE) => {
      clip = c;
      help.innerHTML = scene.help;
      tag.innerHTML = '<small></small>';
      tag.removeAttribute('data-call');
      s = { id: 'projects', k: 1, x: 0, y: 0, r: 1, tag, help, note: el('div'), status: el('span'), level: c.level || 0, botFirst: !!c.botFirst, seed: c.seed,
        game: null, held: '', aim: 0, heldAim: 0, swap: 0, next: null, dir: null, away: true, waiting: true, silent: true, audio, film: [] };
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
      const press = () => box['onkey' + (down ? 'down' : 'up')]({ type: down ? 'keydown' : 'keyup', key, target: canvas, repeat: false, preventDefault() {}, stopPropagation() {} });
      if (s.audio) press();
      else {
        born(press);
        if (s.audio) { real = s.audio; s.audio = ears; }
      }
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

  /* ---------- the frame: a grid to pick from, and one moment at a time ---------- */

  // The site's own rules colour every button and heading with !important, so the colours here say it too.
  const css = [
    '.how{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:radial-gradient(ellipse 60% 70% at 50% 52%,#0a3040,#051422 70%,#020912);color:#b9d5d9;font:500 16px/1.45 Display,Arial,sans-serif;overflow:hidden}',
    '.how::backdrop{background:#020912}',
    '.how *{box-sizing:border-box}.how button{all:unset;cursor:pointer}.how :focus-visible{outline:2px solid #9df4de;outline-offset:3px}.how [tabindex="-1"]{outline:0}',
    '.how-in{display:grid;grid-template-rows:auto minmax(0,1fr);height:100%;max-width:1180px;margin:0 auto;padding:16px 28px 26px}',
    '.how-top{display:flex;align-items:center;justify-content:space-between;min-height:34px}.how-acts{display:flex;align-items:center;gap:14px}',
    '.how[data-view=home] :is(.how-back,.how-snd,.how-step),.how[data-view=step] :is(.how-line,.how-play,.how-x,.how-home){display:none}',
    '.how-line{margin:0;padding:0;font:600 20px/28px Display,Arial,sans-serif;letter-spacing:-.01em;color:#eefbf7}',
    '.how :is(.how-x,.how-back){padding:1px 6px 1px 12px;border:1px solid #9df4de4d;border-radius:14px;font:500 13.5px/24px Display,Arial,sans-serif;color:#9cc9bf!important}.how :is(.how-x,.how-back,.how-snd):hover{border-color:#9df4de;color:#eefbf7!important}',
    '.how .how-snd{display:grid;place-items:center;width:30px;height:30px;border:1px solid #9df4de4d;border-radius:50%;color:#9cc9bf!important}.how-snd svg{width:18px;height:18px;fill:none;stroke-width:1.6;pointer-events:none}',
    '.how kbd{display:inline-block;min-width:22px;padding:0 6px;border:1px solid currentColor;border-radius:5px;background:none;font:600 12.5px/20px Display,Arial,sans-serif;text-align:center;color:inherit}',
    '.how-x kbd,.how-back kbd,.how-next kbd{margin-left:9px;opacity:.75}',
    '.how .how-next,.how .how-play{padding:10px 14px 10px 24px;border-radius:25px;font:600 19px/28px Display,Arial,sans-serif;white-space:nowrap}',
    '.how .how-play{padding:4px 18px;font-size:16px;line-height:26px}',
    '.how .how-next{grid-column:3;justify-self:end;outline:1px solid #9df4de4d;color:#8da8ad!important;transition:background .3s,color .3s}.how .how-next.go,.how .how-play{outline:0;background:#ffca83;color:#051923!important;box-shadow:0 0 0 5px #ffca831f}.how .how-next.go:hover,.how .how-play:hover{background:#ffdda8}',
    // The grid: the basics a little larger and first, the shots under them. A tile is a court, a key and a name.
    '.how-home{display:grid;align-content:center;justify-items:center;gap:clamp(4px,1.4vh,14px);min-height:0;overflow:auto}',
    '.how-group{margin:0;padding:0;font:600 13px/20px Display,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#8da8ad}.how-group~.how-group{margin-top:clamp(6px,2vh,20px)}',
    '.how-group small{margin-left:10px;padding:2px 9px;border-radius:10px;background:#ffca8326;font:600 11.5px/16px Display,Arial,sans-serif;letter-spacing:.02em;text-transform:none;color:#ffca83}',
    '.how-tiles{display:flex;flex-wrap:wrap;justify-content:center;gap:14px}',
    '.how .how-tile{display:grid;justify-items:center;gap:7px;--w:clamp(104px,min(10.6vw,20vh),148px)}.how-basics .how-tile{--w:clamp(150px,min(17vw,29vh),260px)}.how .how-tile[hidden]{display:none}',
    '.how-tile canvas{display:block;width:var(--w);height:calc(var(--w)/1.16);border:1px solid #9df4de26;border-radius:10px;background:#030d18;transition:border-color .2s,box-shadow .2s}',
    '.how .how-tile:is(:focus,:hover){outline:0}.how-tile:is(:focus,:hover) canvas{border-color:#ffca83;box-shadow:0 0 0 3px #ffca8326}',
    '.how-tag{display:flex;align-items:center;gap:8px;font:600 15px/20px Display,Arial,sans-serif;color:#eefbf7}.how-basics .how-tag{font-size:17px}.how-tag kbd{font-size:11.5px;line-height:17px;min-width:20px;padding:0 5px;color:#9cc9bf}',
    '.how-tile.seen .how-tag::after{content:"";width:6px;height:11px;margin:-3px 0 0 2px;border:solid #ffca83;border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}',
    // A step: the name of the shot, the court, the keys with what to do under them (and for Move a quieter note), and Next.
    '.how-step{display:grid;grid-template-rows:auto minmax(0,1fr) auto;justify-items:center;min-height:0}',
    '.how-name{margin:0 0 14px;padding:0;font:580 clamp(28px,3.5vw,44px)/1.15 Display,Arial,sans-serif;letter-spacing:-.035em;text-transform:none;text-align:center;color:#eefbf7!important}',
    '.how-stage{position:relative;width:100%;min-height:0;overflow:hidden}',
    '.how-stage canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:1px solid #9df4de26;border-radius:14px;background:#030d18;transition:border-color .3s}.how-stage.yours canvas{border-color:#ffca83}',
    '.how-foot{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;width:100%;min-height:104px;margin-top:14px}',
    '.how-do{grid-column:2;display:grid;justify-items:center;gap:7px}.how-say{margin:0;padding:0;font:500 17px/22px Display,Arial,sans-serif;color:#9cc9bf}.how-note{margin:-3px 0 0;padding:0;font:500 14px/18px Display,Arial,sans-serif;color:#7f9ba0}.how-note:empty{display:none}',
    '.how-keys{position:relative;display:flex;align-items:center;gap:12px}',
    '.how-keys kbd{min-width:68px;padding:0 18px;border:2px solid #9df4de80;border-radius:14px;background:#0b2c3a99;font:700 30px/60px Display,Arial,sans-serif;color:#eefbf7;transition:background .35s .2s,color .35s .2s,border-color .35s .2s}',
    '.how-keys kbd.down{border-color:#ffca83;background:#ffca83;color:#051923;transition:none}',
    '.how-wasd{display:grid;grid-template-columns:repeat(3,auto);gap:5px}.how-wasd kbd{min-width:48px;padding:0;font-size:20px;line-height:36px}.how-wasd kbd:first-child{grid-column:2}.how-wasd kbd:nth-child(2){grid-column:1}',
    // The tick: once the moment has been done, and it stays.
    '.how-keys::after{content:"";position:absolute;left:calc(100% + 16px);top:50%;width:13px;height:24px;border:solid #ffca83;border-width:0 4px 4px 0;transform:translateY(-70%) rotate(45deg) scale(0);transition:transform .25s}.how-keys.ok::after{transform:translateY(-70%) rotate(45deg)}',
    '@media(max-width:700px){.how-foot{grid-template-columns:1fr;justify-items:center;gap:12px}.how-do,.how .how-next{grid-column:1;justify-self:center}}',
    '@media(prefers-reduced-motion:reduce){.how *{transition:none!important}}'
  ].join('');

  // What has been done, kept in this browser by the ids of the steps.
  const SEEN = 'squash.how';
  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem(SEEN)) || []); } catch {}
  const cap = k => k === ' ' ? 'Space' : k.toUpperCase();
  // The small court of the grid: every tile's picture is drawn on it and copied. Its size, and its pixels.
  const SMALL = [184, 158, 2];

  // all: every step, the basics first. view: home (the grid) or step. mode: demo, or you.
  let d, data, court, small, opener, raf = 0, run = 0, all = [], at = 0, view = 'home', mode = 'demo', won = false, idle = 0, touched = false, round = 0;
  // The grid: the tile whose moment is playing, its frames, and whether every tile has its picture.
  let on = null, film = 0, reel = 0, ready = false, filling = false, took = 0, escaped = 0;
  // The play keys that are down under the hands, whoever has the match.
  const downs = new Set();
  const q = sel => d.querySelector(sel);
  const tile = s => s && q('.how-tile[data-id=' + s.id + ']');

  // Has the moment been done? base: the match's last shot when the moment began. held: steps with a move key down.
  // aimed: which way the match was told to aim just before your shot.
  function did(s, base, held, aimed) {
    const g = court.g, shot = g.shot;
    if (s.need === 'move') return held >= 30;
    if (!shot || shot === base || !g.yours || shot.fault) return false;
    if (s.need === 'aim') return !!aimed;
    if (s.need === 'power') return (g.swung?.[1] || 0) >= .9;
    if (s.need === 'dive') return /Diving/.test(court.says().call);
    return !s.want || new RegExp(s.want).test(shot.name);
  }

  const SPEAKER = off => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z ' + (off ? 'M15 9l6 6m0-6-6 6' : 'M15 8q4 4 0 8m3-11q7 7 0 14') + '" stroke="currentColor" stroke-linejoin="round"/></svg>';
  function build() {
    d = el('dialog', 'how');
    d.setAttribute('aria-label', 'How to play');
    const tiles = basic => all.filter(s => !s.basic === !basic).map(s => '<button type="button" class="how-tile" data-id="' + s.id + '"><canvas width="' + SMALL[0] * SMALL[2] + '" height="' + SMALL[1] * SMALL[2] + '"></canvas>'
      + '<span class="how-tag"><kbd>' + (s.cap || [...s.keys].map(cap).join(' ')) + '</kbd>' + (s.tile || s.name.split(':')[0]) + '</span></button>').join('');
    d.innerHTML = '<style>' + css + '</style><div class="how-in"><div class="how-top"><p class="how-line">Pick one to try</p><button type="button" class="how-back">Back<kbd>Esc</kbd></button>'
      + '<span class="how-acts"><button type="button" class="how-play">Play a game</button><button type="button" class="how-snd"></button><button type="button" class="how-x">Close<kbd>Esc</kbd></button></span></div>'
      + '<div class="how-home"><p class="how-group">Basics<small>Start here</small></p><div class="how-tiles how-basics">' + tiles(true) + '</div><p class="how-group">Shots</p><div class="how-tiles how-shots">' + tiles(false) + '</div></div>'
      + '<div class="how-step" tabindex="-1"><h3 class="how-name"></h3><div class="how-stage"><canvas></canvas></div>'
      + '<div class="how-foot"><div class="how-do"><div class="how-keys"></div><p class="how-say"></p><p class="how-note"></p></div><button type="button" class="how-next">Next<kbd>Enter</kbd></button></div></div></div>';
    court = Court(q('.how-stage canvas'));
    small = Court(el('canvas'), SMALL);
    q('.how-x').onclick = () => d.close();
    q('.how-back').onclick = () => home(all[at]);
    q('.how-next').onclick = next;
    q('.how-play').onclick = () => { d.close(); intro.querySelector('.court-play').click(); };
    const snd = q('.how-snd'), speaker = () => { snd.innerHTML = SPEAKER(!sounds()); snd.setAttribute('aria-label', sounds() ? 'Mute sound' : 'Unmute sound'); snd.title = snd.getAttribute('aria-label'); };
    snd.onclick = () => { quiet.off = sounds(); speaker(); if (view === 'step') loop(mode === 'you'); };
    speaker();
    const grid = q('.how-home');
    grid.onclick = e => { const t = e.target.closest('.how-tile'); if (t) pick(all.find(s => s.id === t.dataset.id)); };
    // The tile that is pointed at, by the mouse or the keys, is the one that plays.
    grid.onmousemove = e => { const t = e.target.closest('.how-tile'); if (t && document.activeElement !== t) t.focus({ preventScroll: true }); };
    grid.addEventListener('focusin', e => watch(all.find(s => s.id === e.target.closest('.how-tile')?.dataset.id)));
    grid.addEventListener('focusout', () => watch(null));
    // A click leaves the keys with the lesson, not with the button: Space is a key of the match.
    d.onclick = e => { if (e.target.closest('button') && d.open && view === 'step') q('.how-step').focus({ preventScroll: true }); };
    d.onclose = () => { stop(); hush(); watch(null); downs.clear(); opener?.focus({ preventScroll: true }); };
    // Esc in a step goes back to the grid. In the grid it closes.
    d.oncancel = e => { if (view === 'step' || performance.now() - escaped < 300) { e.preventDefault(); if (view === 'step') home(all[at]); } };
    d.onkeydown = d.onkeyup = e => {
      const key = ARROWS[e.key.toLowerCase()] || e.key.toLowerCase(), down = e.type === 'keydown';
      if (e.altKey || e.ctrlKey || e.metaKey || key === 'tab') return;
      if (view === 'home') {
        if (!down) return;
        // The arrows, or the move keys, go from tile to tile. A key that is one shot's alone opens that shot.
        if (key.length === 1 && 'wasd'.includes(key)) { e.preventDefault(); return move(key); }
        const its = e.repeat ? [] : all.filter(s => s.ok && s.keys === key);
        if (its.length === 1) { e.preventDefault(); pick(its[0]); }
        return;
      }
      if (key === 'escape') { if (down) { e.preventDefault(); escaped = performance.now(); home(all[at]); } return; }
      // The key of the step, or a move key, takes the moment over. Once it is yours every key of the match is.
      if (PLAY.includes(key) && (mode === 'you' || all[at].keys.includes(key) || 'wasd'.includes(key))) {
        e.preventDefault();
        if (e.repeat) return;
        down ? downs.add(key) : downs.delete(key);
        touched = true;
        if (mode !== 'you') { if (down) { idle = 0; loop(true); } }
        else if (down || court.lit()[key]) court.key(key, down);
        return;
      }
      if (!down || e.repeat || e.target.closest('button') || key !== 'enter') return;
      next();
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
    // The card on the first screen shows the same ticks, and so do the tiles.
    intro.querySelectorAll('.squash-learn [data-id]').forEach(li => li.classList.toggle('seen', seen.has(li.dataset.id)));
    d?.querySelectorAll('.how-tile').forEach(t => t.classList.toggle('seen', seen.has(t.dataset.id)));
  }

  /* ---------- the grid ---------- */

  const draw = (s, from) => { const x = tile(s).firstChild.getContext('2d'); x.clearRect(0, 0, from.width, from.height); x.drawImage(from, 0, 0); };
  // A tile's picture: its moment played through unseen on the small court, and stopped just after your shot.
  // A replay written for another version of the match may no longer end as it did: its tile is left out,
  // because words that no longer fit the picture are worse than none.
  function prepare(s) {
    const c = s.clip, mid = c.from + (c.to - c.from >> 1);
    small.reset(c).to(c.from);
    let shot = small.g.shot, hit = 0, drawn = false;
    const snap = () => { drawn = true; small.paint(); s.pic = el('canvas'); s.pic.width = small.canvas.width; s.pic.height = small.canvas.height; s.pic.getContext('2d').drawImage(small.canvas, 0, 0); };
    while (small.n < c.to) {
      small.tick();
      if (!hit && small.g.shot !== shot) { shot = small.g.shot; if (small.g.yours) hit = small.n; }
      if (!drawn && (hit ? small.n >= hit + 9 : s.need === 'move' && small.n >= mid)) snap();
    }
    if (!drawn) snap();
    s.ok = small.mark() === c.mark && (!s.also || small.reset(s.also).to(s.also.to).mark() === s.also.mark);
    draw(s, s.pic);
    tile(s).hidden = !s.ok;
  }
  // One tile a turn of the page, so that the grid is there at once and fills in.
  function fill() {
    const t0 = performance.now(), s = all.find(s => s.ok === undefined);
    if (s) prepare(s);
    took += performance.now() - t0;
    if (s) return setTimeout(fill);
    ready = true;
    if (!all.some(s => s.ok)) q('.how-line').textContent = 'These lessons are for another version of the match.';
    if (view === 'home') watch(all.find(s => tile(s) === document.activeElement));
  }
  // The tile that plays: its moment over and over on the small court, copied to the tile. The others are still.
  function watch(s) {
    if (!ready || on === s && film) return;
    cancelAnimationFrame(film);
    film = 0;
    reel++;
    if (on?.pic) draw(on, on.pic);
    on = s && s.ok && view === 'home' && !motion.matches ? s : null;
    if (!on) return;
    const mine = reel, c = on.clip;
    let last = performance.now(), owed = 0, rest = 0, odd = false;
    small.reset(c).to(c.from);
    const frame = now => {
      if (mine !== reel || !d.open) return;
      film = requestAnimationFrame(frame);
      const dt = Math.min(50, now - last);
      last = now;
      if (rest > 0) { if ((rest -= dt) <= 0) small.reset(c).to(c.from); return; }
      owed += dt * PACE;
      while (owed >= STEP && !rest) { owed -= STEP; small.tick(); if (small.n >= c.to) rest = 650; }
      // A picture this small is drawn every other frame: half the work, and no less calm.
      if (odd = !odd) return;
      small.paint();
      draw(on, small.canvas);
    };
    film = requestAnimationFrame(frame);
  }
  // From tile to tile with a move key: along the row, or to the nearest tile of the row above or below.
  function move(key) {
    const tiles = [...d.querySelectorAll('.how-tile:not([hidden])')], here = document.activeElement.closest?.('.how-tile'), i = tiles.indexOf(here);
    if (i < 0) return tiles[0]?.focus({ preventScroll: true });
    const box = t => t.getBoundingClientRect(), a = box(here), mid = r => r.left + r.width / 2;
    let to = key === 'a' ? tiles[i - 1] : key === 'd' ? tiles[i + 1] : null;
    if (!to && 'ws'.includes(key)) {
      const rows = tiles.filter(t => key === 'w' ? box(t).bottom <= a.top + 2 : box(t).top >= a.bottom - 2);
      const edge = rows.length && (key === 'w' ? Math.max(...rows.map(t => box(t).top)) : Math.min(...rows.map(t => box(t).top)));
      to = rows.filter(t => Math.abs(box(t).top - edge) < 4).sort((x, y) => Math.abs(mid(box(x)) - mid(a)) - Math.abs(mid(box(y)) - mid(a)))[0];
    }
    to?.focus({ preventScroll: true });
  }
  function home(s) {
    stop();
    hush();
    view = d.dataset.view = 'home';
    mode = 'demo';
    (tile(s?.ok === false ? null : s) || q('.how-tile:not([hidden])') || q('.how-x')).focus({ preventScroll: true });
  }
  function pick(s) {
    if (!s) return;
    if (s.ok === undefined) prepare(s);
    if (s.ok) step(all.indexOf(s));
  }

  /* ---------- a step ---------- */

  // The keys follow the script, or the hands: down while held.
  function keys() { const lit = court.lit(); q('.how-keys').querySelectorAll('kbd').forEach(k => k.classList.toggle('down', !!lit[k.dataset.k])); }
  function step(i) {
    watch(null);
    at = i;
    view = d.dataset.view = 'step';
    const s = all[at], key = k => '<kbd data-k="' + k + '">' + cap(k) + '</kbd>';
    q('.how-name').textContent = s.name;
    q('.how-say').textContent = s.say;
    // A step may add one quieter line: Move says that a shot key runs to the ball by itself.
    q('.how-note').textContent = s.note || '';
    q('.how-keys').innerHTML = s.keys === 'wasd' ? '<div class="how-wasd">' + [...s.keys].map(key).join('') + '</div>' : [...s.keys].map(key).join('');
    q('.how-keys').classList.remove('ok');
    q('.how-next').classList.remove('go');
    q('.how-step').focus({ preventScroll: true });
    won = false;
    idle = round = 0;
    hush();
    fit();
    loop(false);
  }

  // The moment, over and over. yours: the script's keys stop where the moment begins, and the hands have the match.
  // A step with two scripts (aim: one to each side) shows them in turn.
  function loop(yours) {
    stop();
    const mine = run, s = all[at], c = !yours && s.also && round++ % 2 ? s.also : s.clip;
    mode = yours ? 'you' : 'demo';
    q('.how-stage').classList.toggle('yours', yours);
    live = false;
    court.reset(yours ? { ...c, keys: c.keys.filter(e => e[0] < c.from) } : c, sounds() ? real && ears : MUTE).to(c.from);
    if (yours) {
      for (const k in court.lit()) if (court.lit()[k]) court.key(k, false);
      for (const k of downs) court.key(k, true);
    }
    sing(yours);
    touched = false;
    const base = court.g.shot;
    let last = performance.now(), owed = 0, held = 0, rest = 0, shot = base, hit = 0, over = 0, aimed = 0;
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
      live = true;
      while (owed >= STEP && !rest) {
        owed -= STEP;
        if (!yours) court.tick();
        else {
          const aim = court.s.aim;
          court.free();
          const lit = court.lit(), g = court.g;
          if (lit.w || lit.a || lit.s || lit.d) held++;
          if (g.shot !== shot) { shot = g.shot; if (g.yours) { hit = court.n; aimed = aim; } }
          if (g.pause > 0) over++;
          if (!won && did(s, base, held, aimed)) good();
        }
        // Your own shot is seen out before the moment starts again; a point that has ended is not dwelt on.
        if (court.n >= (yours ? Math.min(c.to + 90, Math.max(c.to, hit && hit + 55)) : c.to) || over > 45) rest = yours ? 300 : 650;
      }
      live = false;
      court.paint();
      keys();
    };
    court.paint();
    keys();
    raf = requestAnimationFrame(frame);
  }
  function good() {
    won = true;
    seen.add(all[at].id);
    ticks();
    q('.how-keys').classList.add('ok');
    q('.how-next').classList.add('go');
    // The match's own small note for a point on the score.
    if (real && !shut) try { real.land(true); } catch {}
  }
  // Next: the following step. After the last of the basics, and after the last shot, the grid.
  function next() {
    const s = all[at], n = all.slice(at + 1).find(x => x.ok !== false);
    n && s.basic === n.basic ? pick(n) : home(n || all.find(x => x.ok && !seen.has(x.id)) || s);
  }

  async function open(from) {
    opener = from || document.activeElement;
    if (!data) {
      data = await fetch(intro.dataset.lessons).then(r => r.json());
      all = [...data.basics.map(s => ({ name: s.say, ...s, basic: true })), ...data.more.map(s => ({ name: s.say, ...s, basic: false }))];
    }
    if (!d) build();
    d.showModal();
    ticks();
    // The first step not yet done is the one that is pointed at.
    const first = all.find(s => s.ok !== false && !seen.has(s.id)) || all[0];
    home(first);
    if (!ready && !filling) { filling = true; fill(); }
    if (STRAIGHT && !seen.size) pick(first);
  }
  // state: for the check script, what the frame is doing.
  Object.assign(window.heroPictures.how, { open, Court, state: () => ({ n: court?.n ?? 0, mode, won, view, id: all[at]?.id, on: on?.id || '', ready, took: Math.round(took), sound: !!real && !shut, level: way ? way.gain.value : null }),
    did: (s, court2, base, held, aimed) => { const mineCourt = court; court = court2; try { return did(s, base, held, aimed); } finally { court = mineCourt; } } });
};
