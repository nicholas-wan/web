/* How to play (25 Dec 2026): a few moments of the squash match to try, fetched only when opened.
   It opens on a list of the steps in three groups, each row a key and a name, beside one court that plays the
   row pointed at. A step picked is one short moment of real play that plays over and over: a second copy of the match (hero-projects.js,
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
  // A newcomer could be put straight into the first step. The list first is what was asked for.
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
      const [w, h, r] = fixed || [canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio || 1, window.heroPictures.low ? 1.25 : 2)];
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
    '.how-top{position:relative;display:flex;align-items:center;justify-content:space-between;min-height:34px}.how-acts{display:flex;align-items:center;gap:14px}',
    '.how[data-view=home] :is(.how-back,.how-snd,.how-step),.how[data-view=step] :is(.how-play,.how-x,.how-home){display:none}',
    '.how-line{margin:0;padding:0;font:600 20px/28px Display,Arial,sans-serif;letter-spacing:-.01em;color:#eefbf7}',
    // How much is done: a count and a thin bar beside the title.
    '.how-lead{display:flex;align-items:center;gap:18px}.how-done{display:flex;align-items:center;gap:10px;margin:0;padding:0;font:500 13.5px/20px Display,Arial,sans-serif;color:#8da8ad}.how-done i{width:96px;height:4px;border-radius:2px;background:linear-gradient(90deg,#9df4de var(--p,0%),#9df4de26 0)}',
    '.how[data-view=step] .how-lead,.how[data-view=home] .how-crumb{display:none}',
    '.how :is(.how-x,.how-back,.how-play){padding:1px 6px 1px 12px;border:1px solid #9df4de4d;border-radius:14px;font:500 13.5px/24px Display,Arial,sans-serif;color:#9cc9bf!important}.how :is(.how-x,.how-back,.how-snd,.how-play):hover{border-color:#9df4de;color:#eefbf7!important}.how .how-play{padding-right:12px}',
    '.how .how-snd{display:grid;place-items:center;width:30px;height:30px;border:1px solid #9df4de4d;border-radius:50%;color:#9cc9bf!important}.how-snd svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}',
    '.how kbd{display:inline-block;min-width:22px;padding:0 6px;border:1px solid currentColor;border-radius:5px;background:none;font:600 12.5px/20px Display,Arial,sans-serif;text-align:center;color:inherit}',
    '.how-x kbd,.how-back kbd,.how-next kbd,.how-try kbd{margin-left:9px;opacity:.75}',
    '.how .how-next,.how .how-try{padding:10px 14px 10px 24px;border-radius:25px;font:600 19px/28px Display,Arial,sans-serif;white-space:nowrap}',
    '.how .how-try{padding:6px 12px 6px 20px;font-size:16px;line-height:26px}',
    '.how .how-next{grid-column:3;justify-self:end;outline:1px solid #9df4de4d;color:#8da8ad!important;transition:background .3s,color .3s}.how .how-next.go,.how .how-try{outline:0;background:#ffca83;color:#051923!important;box-shadow:0 0 0 5px #ffca831f}.how .how-next.go:hover,.how .how-try:hover{background:#ffdda8}',
    // The first view: the steps as a list in three groups, and one court that plays the row pointed at.
    '.how-home{display:grid;grid-template-columns:minmax(290px,370px) minmax(0,1fr);align-content:safe center;align-items:start;gap:clamp(20px,4vw,56px);min-height:0;margin:0 -6px 0 -11px;padding:0 6px 0 11px;overflow:auto}',
    '.how-list{display:grid;gap:2px;margin-left:-11px;padding:4px 0 4px}',
    '.how-group{display:flex;align-items:center;gap:10px;margin:0;padding:0 11px 5px;font:600 12.5px/20px Display,Arial,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#9cc9bf}.how-group~.how-group{margin-top:clamp(8px,2.4vh,24px)}',
    '.how-group small{font:500 13px/20px Display,Arial,sans-serif;letter-spacing:0;text-transform:none;color:#6f8e94}',
    '.how-tiles{display:grid;gap:2px}',
    '.how .how-tile{display:grid;grid-template-columns:62px 92px minmax(0,1fr) 12px;align-items:center;gap:12px;height:clamp(32px,5.2vh,46px);padding:0 14px 0 10px;border:1px solid transparent;border-radius:10px;transition:border-color .2s,background .2s}.how .how-tile[hidden]{display:none}',
    '.how-tile kbd{justify-self:start;font-size:11.5px;line-height:18px;color:#9cc9bf}.how-tile b{font:600 16px/20px Display,Arial,sans-serif;color:#eefbf7}.how-tile span{overflow:hidden;font:500 14px/20px Display,Arial,sans-serif;white-space:nowrap;text-overflow:ellipsis;color:#7f9ba0}',
    '.how .how-tile:is(:focus,:hover){outline:0}.how-tile.on{border-color:#ffca8380;background:#ffca8312}.how-tile.on kbd{color:#ffca83}',
    '.how-tile.seen::after{content:"";grid-column:4;justify-self:center;width:6px;height:11px;margin-top:-3px;border:solid #9df4de;border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}',
    // The court of the list is as wide as the height of the window allows, and what is under it is as wide as the court.
    '.how-view{display:grid;gap:14px;justify-self:end;width:min(100%,(100vh - 196px)*1.16)}',
    '.how-view canvas{display:block;width:100%;height:auto;border:1px solid #9df4de26;border-radius:14px;background:#030d18}',
    '.how-cap{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:16px;min-height:68px}',
    '.how-hint{margin:0;padding:0;font:500 17px/22px Display,Arial,sans-serif;color:#9cc9bf}',
    '.how-caps{display:flex;gap:6px}.how-caps kbd{min-width:46px;padding:0 10px;border:2px solid #9df4de80;border-radius:10px;background:#0b2c3a99;font:700 19px/40px Display,Arial,sans-serif;color:#eefbf7;transition:background .35s .2s,color .35s .2s,border-color .35s .2s}',
    '.how-caps .how-wasd{gap:3px}.how-caps .how-wasd kbd{min-width:30px;padding:0;border-width:1.5px;border-radius:7px;font-size:13px;line-height:22px}',
    '@media(max-width:860px){.how-home{grid-template-columns:minmax(0,420px);justify-content:center}.how-view{display:none}}@media(max-width:560px){.how-done{display:none}.how .how-tile{grid-template-columns:57px 80px minmax(0,1fr) 8px;gap:8px}}',
    // A step: the name of the shot, the court, the keys with what to do under them (and for Move a quieter note), and Next.
    '.how-step{display:grid;grid-template-rows:auto minmax(0,1fr) auto;justify-items:center;min-height:0}',
    // Where a step is: its group and its place in it, in the top row between Back and the sound.
    '.how-crumb{position:absolute;left:50%;margin:0;padding:0;transform:translateX(-50%);font:600 12.5px/18px Display,Arial,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#8da8ad}',
    '.how-name{margin:0 0 14px;padding:0;font:580 clamp(28px,3.5vw,44px)/1.15 Display,Arial,sans-serif;letter-spacing:-.035em;text-transform:none;text-align:center;color:#eefbf7!important}',
    '.how-stage{position:relative;width:100%;min-height:0;overflow:hidden}',
    '.how-stage canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);border:1px solid #9df4de26;border-radius:14px;background:#030d18;transition:border-color .3s}.how-stage.yours canvas{border-color:#ffca83}',
    // Whose turn it is, on the corner of the court, and a way to have the moment shown again.
    '.how-turn{position:absolute;left:calc(50% - var(--w,0px)/2 + 14px);top:calc(50% - var(--h,0px)/2 + 12px);z-index:1;margin:0;padding:1px 10px;border-radius:11px;background:#020912cc;font:600 12.5px/20px Display,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#9cc9bf}.how[data-mode=you] .how-turn{background:#ffca83;color:#051923}',
    '.how .how-again{display:flex;align-items:center;gap:8px;justify-self:start;padding:5px 8px 5px 12px;border:1px solid #9df4de4d;border-radius:17px;font:500 14.5px/22px Display,Arial,sans-serif;color:#9cc9bf!important}.how .how-again:hover{border-color:#9df4de;color:#eefbf7!important}.how-again svg{width:17px;height:17px;fill:none;stroke-width:1.8;pointer-events:none}.how-again kbd{opacity:.75}.how[data-mode=demo] .how-again{visibility:hidden}',
    '.how-foot{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;width:100%;min-height:104px;margin-top:14px}',
    '.how-do{grid-column:2;display:grid;justify-items:center;gap:7px}.how-say{margin:0;padding:0;font:500 17px/22px Display,Arial,sans-serif;color:#9cc9bf}.how-note{margin:-3px 0 0;padding:0;font:500 14px/18px Display,Arial,sans-serif;color:#7f9ba0}.how-note:empty{display:none}',
    '.how-keys{position:relative;display:flex;align-items:center;gap:12px}',
    '.how-keys kbd{min-width:68px;padding:0 18px;border:2px solid #9df4de80;border-radius:14px;background:#0b2c3a99;font:700 30px/60px Display,Arial,sans-serif;color:#eefbf7;transition:background .35s .2s,color .35s .2s,border-color .35s .2s}',
    '.how :is(.how-keys,.how-caps) kbd.down{border-color:#ffca83;background:#ffca83;color:#051923;transition:none}',
    '.how-wasd{display:grid;grid-template-columns:repeat(3,auto);gap:5px}.how-wasd kbd{min-width:48px;padding:0;font-size:20px;line-height:36px}.how-wasd kbd:first-child{grid-column:2}.how-wasd kbd:nth-child(2){grid-column:1}',
    // The tick: once the moment has been done, and it stays.
    '.how-keys::after{content:"";position:absolute;left:calc(100% + 16px);top:50%;width:13px;height:24px;border:solid #ffca83;border-width:0 4px 4px 0;transform:translateY(-70%) rotate(45deg) scale(0);transition:transform .25s}.how-keys.ok::after{transform:translateY(-70%) rotate(45deg)}',
    '@media(max-width:700px){.how-foot{grid-template-columns:1fr;justify-items:center;gap:12px}.how-do,.how .how-next,.how .how-again{grid-column:1;justify-self:center}}',
    '@media(prefers-reduced-motion:reduce){.how *{transition:none!important}}'
  ].join('');

  // What has been done, kept in this browser by the ids of the steps.
  const SEEN = 'squash.how';
  let seen = new Set();
  try { seen = new Set(JSON.parse(localStorage.getItem(SEEN)) || []); } catch {}
  const cap = k => k === ' ' ? 'Space' : k.toUpperCase();
  // The court of the list: drawn at one size and fitted to its place by the page. Its size, and its pixels.
  const SMALL = [720, 621, Math.min(devicePixelRatio || 1, window.heroPictures.low ? 1.25 : 2)];
  // The groups of the list, in order: a name, a few words, the steps. A step that is in none joins the last.
  const GROUPS = [['Basics', 'Start here', 'move serve hit'], ['Attack', 'Win the point', 'aim power drop kill'], ['Defend', 'Buy time', 'lob boast dive']].map(g => [g[0], g[1], g[2].split(' ')]);
  // What a step is for, on its row. A step named "Drop: short, to the front" says it in its name.
  const WHAT = { move: 'Get into place', serve: 'Start the point', hit: 'Before it bounces twice', aim: 'Left or right', power: 'Hold to hit harder', dive: 'Reach a far ball' };
  const short = s => s.tile || s.name.split(':')[0], what = s => WHAT[s.id] || (w => w && w[0].toUpperCase() + w.slice(1))((s.name.split(': ')[1] || ''));

  // all: every step, group by group. view: home (the list) or step. mode: demo, or you.
  let d, data, court, small, probe, opener, raf = 0, run = 0, all = [], at = 0, view = 'home', mode = 'demo', won = false, idle = 0, touched = false, round = 0;
  // The list: the row whose moment is playing, its frames, and whether every step has been played through unseen.
  let on = null, film = 0, reel = 0, ready = false, filling = false, took = 0, escaped = 0, speaker;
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
    // Off a racket that clipped the wall the ball only floats to the front wall, and the match still calls it a boast.
    if (s.want === 'Boast' && !(shot.hits[0]?.axis === 0 && shot.wall)) return false;
    if (s.need === 'aim') return !!aimed;
    if (s.need === 'power') return (g.swung?.[1] || 0) >= .9;
    if (s.need === 'dive') return /Diving/.test(court.says().call);
    return !s.want || new RegExp(s.want).test(shot.name);
  }

  const SPEAKER = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9.3a4 4 0 0 1 0 5.4M18.2 6.5a8 8 0 0 1 0 11"/></svg>';
  function build() {
    d = el('dialog', 'how');
    d.setAttribute('aria-label', 'How to play');
    const row = s => '<button type="button" class="how-tile" data-id="' + s.id + '"><kbd>' + (s.cap || [...s.keys].map(cap).join(' ')) + '</kbd><b>' + short(s) + '</b><span>' + what(s) + '</span></button>';
    const list = GROUPS.map(([name, hint], i) => '<p class="how-group">' + name + '<small>' + hint + '</small></p><div class="how-tiles ' + (i ? 'how-shots' : 'how-basics') + '">' + all.filter(s => s.group === i).map(row).join('') + '</div>').join('');
    d.innerHTML = '<style>' + css + '</style><div class="how-in"><div class="how-top"><div class="how-lead"><p class="how-line">How to play</p><p class="how-done"><i></i><span></span></p></div><button type="button" class="how-back">Back<kbd>Esc</kbd></button><p class="how-crumb"></p>'
      + '<span class="how-acts"><button type="button" class="how-play">Play a game</button><button type="button" class="how-snd"></button><button type="button" class="how-x">Close<kbd>Esc</kbd></button></span></div>'
      + '<div class="how-home"><div class="how-list">' + list + '</div><div class="how-view"><canvas width="' + Math.round(SMALL[0] * SMALL[2]) + '" height="' + Math.round(SMALL[1] * SMALL[2]) + '"></canvas>'
      + '<div class="how-cap"><div class="how-caps"></div><p class="how-hint"></p><button type="button" class="how-try">Try it<kbd>Enter</kbd></button></div></div></div>'
      + '<div class="how-step" tabindex="-1"><h3 class="how-name"></h3><div class="how-stage"><p class="how-turn"></p><canvas></canvas></div>'
      + '<div class="how-foot"><button type="button" class="how-again"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4.6h4.6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>Watch again<kbd>R</kbd></button><div class="how-do"><div class="how-keys"></div><p class="how-say"></p><p class="how-note"></p></div><button type="button" class="how-next">Next<kbd>Enter</kbd></button></div></div></div>';
    court = Court(q('.how-stage canvas'));
    small = Court(q('.how-view canvas'), SMALL);
    // A third court that is never seen: every step is played through on it once, to know that it still ends as recorded.
    probe = Court(el('canvas'), [60, 52, 1]);
    q('.how-try').onclick = () => pick(on);
    q('.how-x').onclick = () => d.close();
    q('.how-back').onclick = () => home(all[at]);
    q('.how-next').onclick = next;
    q('.how-again').onclick = () => loop(false);
    q('.how-play').onclick = () => { d.close(); intro.querySelector('.court-play').click(); };
    const snd = q('.how-snd');
    speaker = () => { snd.innerHTML = SPEAKER; snd.setAttribute('aria-label', sounds() ? 'Mute sound' : 'Unmute sound'); snd.title = snd.getAttribute('aria-label'); };
    snd.onclick = () => { quiet.off = sounds(); speaker(); if (view === 'step') loop(mode === 'you'); };
    const grid = q('.how-list');
    grid.onclick = e => { const t = e.target.closest('.how-tile'); if (t) pick(all.find(s => s.id === t.dataset.id)); };
    // The row that is pointed at, by the mouse or the keys, is the one that plays, and it goes on playing
    // when the pointer leaves the list for the button under the court.
    // A row has to be rested on for a moment, so that crossing the list on the way to the button picks nothing.
    let over, wait;
    grid.onmousemove = e => { const t = e.target.closest('.how-tile'); if (t === over) return; over = t; clearTimeout(wait); if (t) wait = setTimeout(() => { if (over === t && document.activeElement !== t) t.focus({ preventScroll: true }); }, 120); };
    grid.onmouseleave = () => { over = null; clearTimeout(wait); };
    grid.addEventListener('focusin', e => watch(all.find(s => s.id === e.target.closest('.how-tile')?.dataset.id)));
    // A click leaves the keys with the lesson, not with the button: Space is a key of the match.
    d.onclick = e => { if (e.target.closest('button') && d.open && view === 'step') q('.how-step').focus({ preventScroll: true }); };
    d.onclose = () => { stop(); hush(); watch(null); downs.clear(); opener?.focus({ preventScroll: true }); };
    // Esc in a step goes back to the list. In the list it closes.
    d.oncancel = e => { if (view === 'step' || performance.now() - escaped < 300) { e.preventDefault(); if (view === 'step') home(all[at]); } };
    d.onkeydown = d.onkeyup = e => {
      const key = ARROWS[e.key.toLowerCase()] || e.key.toLowerCase(), down = e.type === 'keydown';
      if (e.altKey || e.ctrlKey || e.metaKey || key === 'tab') return;
      if (view === 'home') {
        if (!down) return;
        // The arrows, or the move keys, go from row to row. A key that is one shot's alone opens that shot.
        // Enter opens the row that is playing, when the focus is on no button.
        if (key.length === 1 && 'wasd'.includes(key)) { e.preventDefault(); return move(key); }
        // A key of the row that is playing opens it too (J is three steps' key). A button other than a row keeps its own keys.
        if (e.repeat || e.target.closest('button:not(.how-tile)')) return;
        const its = all.filter(s => s.ok && s.keys === key), mine = on && key.length === 1 && on.keys.includes(key);
        if (mine || its.length === 1) { e.preventDefault(); pick(mine ? on : its[0]); }
        else if (key === 'enter' && !e.target.closest('button')) { e.preventDefault(); pick(on); }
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
      if (!down || e.repeat) return;
      // R has the moment shown once more, as R in a match shows a point again.
      if (key === 'r') { e.preventDefault(); if (d.dataset.mode === 'you') loop(false); return; }
      if (e.target.closest('button') || key !== 'enter') return;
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
    stage.style.setProperty('--w', w + 'px');
    stage.style.setProperty('--h', Math.floor(w / 1.16) + 'px');
    court.size();
    if (court.s) court.paint();
  }
  function stop() { run++; cancelAnimationFrame(raf); raf = 0; }
  function ticks() {
    try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch {}
    // The card on the first screen shows the same ticks, and so do the tiles.
    intro.querySelectorAll('.squash-learn [data-id]').forEach(li => li.classList.toggle('seen', seen.has(li.dataset.id)));
    d?.querySelectorAll('.how-tile').forEach(t => { t.title = t.classList.toggle('seen', seen.has(t.dataset.id)) ? 'Done' : ''; });
    if (!d) return;
    const live = all.filter(s => s.ok !== false), done = live.filter(s => seen.has(s.id)).length;
    q('.how-done span').textContent = done + ' of ' + live.length + ' done';
    q('.how-done i').style.setProperty('--p', 100 * done / (live.length || 1) + '%');
  }

  /* ---------- the list ---------- */

  const caps = s => { const key = k => '<kbd data-k="' + k + '">' + cap(k) + '</kbd>', row = [...s.keys].map(key).join(''); return s.keys === 'wasd' ? '<div class="how-wasd">' + row + '</div>' : row; };
  // The keys follow the script, or the hands: down while held.
  const lights = (c, sel) => { const lit = c.lit(); q(sel).querySelectorAll('kbd').forEach(k => k.classList.toggle('down', !!lit[k.dataset.k])); };
  // A step is played through once, unseen. A replay written for another version of the match may no longer end
  // as it did: its row is left out, because words that no longer fit the picture are worse than none.
  // still: where a single picture of it is taken, just after your shot.
  function prepare(s) {
    const c = s.clip;
    probe.reset(c).to(c.from);
    let shot = probe.g.shot, hit = 0;
    while (probe.n < c.to) { probe.tick(); if (!hit && probe.g.shot !== shot) { shot = probe.g.shot; if (probe.g.yours) hit = probe.n; } }
    s.still = Math.min(c.to, hit ? hit + 9 : s.need === 'move' ? c.from + (c.to - c.from >> 1) : c.to);
    s.ok = probe.mark() === c.mark && (!s.also || probe.reset(s.also).to(s.also.to).mark() === s.also.mark);
    tile(s).hidden = !s.ok;
  }
  // One step a turn of the page, so that the list is there at once.
  function fill() {
    const t0 = performance.now(), s = all.find(s => s.ok === undefined);
    if (s) prepare(s);
    took += performance.now() - t0;
    if (s) return setTimeout(fill);
    ready = true;
    ticks();
    if (!all.some(s => s.ok)) q('.how-line').textContent = 'These lessons are for another version of the match.';
  }
  // The row that plays: its moment over and over on the court beside the list, its keys lit as they are pressed.
  function watch(s) {
    if (s && s.ok === undefined) prepare(s);
    s = s && s.ok && view === 'home' ? s : null;
    if (on === s && (film || !s || motion.matches)) return;
    cancelAnimationFrame(film);
    film = 0;
    reel++;
    tile(on)?.classList.remove('on');
    on = s;
    if (!on) return;
    tile(on).classList.add('on');
    q('.how-hint').textContent = on.say;
    q('.how-caps').innerHTML = caps(on);
    const mine = reel, c = on.clip, again = () => small.reset(c).to(motion.matches ? on.still : c.from);
    let last = performance.now(), owed = 0, rest = 0;
    again();
    small.paint();
    // Nothing moves for a reader who asked for stillness, or where the window has no room for the court.
    if (motion.matches || !small.canvas.offsetWidth) return;
    const frame = now => {
      if (mine !== reel || !d.open) return;
      film = requestAnimationFrame(frame);
      const dt = Math.min(50, now - last);
      last = now;
      if (rest > 0) { if ((rest -= dt) <= 0) again(); return; }
      owed += dt * PACE;
      while (owed >= STEP && !rest) { owed -= STEP; small.tick(); if (small.n >= c.to) rest = 650; }
      small.paint();
      lights(small, '.how-caps');
    };
    film = requestAnimationFrame(frame);
  }
  // From row to row with a move key: W and A go up the list, S and D down.
  function move(key) {
    const tiles = [...d.querySelectorAll('.how-tile:not([hidden])')], i = tiles.indexOf(tile(on));
    const to = tiles[i < 0 ? 0 : i + ('wa'.includes(key) ? -1 : 1)] || tiles[i];
    to?.focus({ preventScroll: true });
    to?.scrollIntoView({ block: 'nearest' });
  }
  function home(s) {
    stop();
    hush();
    view = d.dataset.view = 'home';
    mode = 'demo';
    const t = tile(s?.ok === false ? null : s) || q('.how-tile:not([hidden])');
    (t || q('.how-x')).focus({ preventScroll: true });
    t?.scrollIntoView({ block: 'nearest' });
    watch(t && all.find(s => s.id === t.dataset.id));
  }
  function pick(s) {
    if (!s) return;
    if (s.ok === undefined) prepare(s);
    if (s.ok) step(all.indexOf(s));
  }

  /* ---------- a step ---------- */

  const keys = () => lights(court, '.how-keys');
  function step(i) {
    watch(null);
    at = i;
    view = d.dataset.view = 'step';
    const s = all[at], group = all.filter(x => x.group === s.group && x.ok !== false);
    q('.how-crumb').textContent = GROUPS[s.group][0] + ' · ' + (group.indexOf(s) + 1) + ' of ' + group.length;
    q('.how-name').textContent = s.name;
    q('.how-say').textContent = s.say;
    // A step may add one quieter line: Move says that a shot key runs to the ball by itself.
    q('.how-note').textContent = s.note || '';
    q('.how-keys').innerHTML = caps(s);
    q('.how-keys').classList.remove('ok');
    q('.how-next').classList.remove('go');
    q('.how-step').focus({ preventScroll: true });
    won = false;
    idle = round = 0;
    hush();
    fit();
    loop(false);
  }

  // The moment is shown once by its script, and then it is yours, over and over: the script's keys stop where the
  // moment begins, and the hands have the match. Watch again (R) shows it once more, and so do three rounds left
  // untouched. A step with two scripts (aim: one to each side) shows them in turn.
  function loop(yours) {
    stop();
    const mine = run, s = all[at], c = !yours && s.also && round++ % 2 ? s.also : s.clip;
    mode = d.dataset.mode = yours ? 'you' : 'demo';
    if (!yours) idle = 0;
    q('.how-turn').textContent = yours ? 'Your turn' : 'Watch';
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
        // A breath, and the moment again: yours after it has been shown, and shown once more after three rounds untouched.
        if ((rest -= dt) > 0) return;
        // For a reader who asked for stillness nothing moves again until a key does it.
        if (!yours && motion.matches) { d.dataset.mode = 'you'; q('.how-turn').textContent = 'Your turn'; return cancelAnimationFrame(raf); }
        if (yours) idle = touched || downs.size ? 0 : idle + 1;
        return loop(!yours || idle < 3);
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
  // Next: the following step of the group. After the last of a group, the list, with the next step pointed at.
  function next() {
    const s = all[at], n = all.slice(at + 1).find(x => x.ok !== false);
    n && s.group === n.group ? pick(n) : home(n || all.find(x => x.ok && !seen.has(x.id)) || s);
  }

  async function open(from) {
    opener = from || document.activeElement;
    if (!data) {
      data = await fetch(intro.dataset.lessons).then(r => r.json());
      // Group by group, in the order the groups name their steps.
      const place = s => { const i = GROUPS.findIndex(g => g[2].includes(s.id)), g = i < 0 ? GROUPS.length - 1 : i; return { group: g, order: g * 99 + GROUPS[g][2].indexOf(s.id) }; };
      all = [...data.basics, ...data.more].map(s => ({ name: s.say, ...s, ...place(s) })).sort((a, b) => a.order - b.order);
    }
    if (!d) build();
    d.showModal();
    speaker();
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
