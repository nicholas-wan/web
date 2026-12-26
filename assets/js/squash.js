/* The squash page (/squash, 25 Dec 2026): the first screen, and the frame round the match.
   The match itself is hero-projects.js, which this page alone loads. The frame
   came from hero-finds.js when the game left the homepage, so the match finds
   the same names: s is the court it draws on, full is the open dialog. The
   first screen is the arena of the level that is picked, drawn by the match.
   A match for two is a second file, squash-duo.js, asked for only when somebody
   hosts, joins or opens a match link. It comes with its own copy of the game.
   Contract: docs/contracts/squash.md. */
(function () {
  'use strict';

  const el = tag => document.createElement(tag);
  // Every icon: 24 units, one stroke. squash.css draws it, and strikes it through when it is off.
  const icon = d => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + d + '"/></svg>';
  const intro = document.getElementById('intro');
  const court = intro.querySelector('.squash-court'), poster = court.querySelector('svg');
  const canvas = intro.querySelector('canvas'), cx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // Not fine: a touch screen. The match is the same, played through squash-touch.js, which only this kind of screen fetches.
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // World Squash singles dimensions, in metres. The glass back is z = 0.
  const COURT = { width: 6.4, length: 9.75, front: 4.57, rear: 2.13, tin: 0.48, service: 1.78, short: 4.26, box: 1.6 };
  const TAU = Math.PI * 2;
  const PALE = [157, 244, 222], AMBER = '255,184,84';
  const rgba = (colour, alpha = 1) => 'rgba(' + colour + ',' + alpha + ')';
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  const ease = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const mix = (a, b, t) => a + (b - a) * t;

  const trace = pts => { cx.beginPath(); pts.forEach((p, i) => { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); };
  function dot(x, y, r, a) {
    if (a <= 0) return;
    cx.fillStyle = rgba(AMBER, a);
    cx.beginPath();
    cx.arc(x, y, r, 0, TAU);
    cx.fill();
  }
  function light(x, y, r, a) {
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(AMBER, a));
    g.addColorStop(1, rgba(AMBER, 0));
    cx.fillStyle = g;
    cx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // The court in metres: 6.4 wide, 9.75 long. P gives a point on screen, seen from behind the back wall.
  function lens(s) {
    const scale = z => s.r * 1.97 / (z + 6.15), horizon = s.y - s.r * 1.08;
    const P = (x, y, z) => [s.x + (x - COURT.width / 2) * scale(z), horizon + (6.05 - y) * scale(z)];
    P.scale = scale;
    P.depth = (y, height) => s.r * 1.97 * (6.05 - height) / Math.max(1, y - horizon) - 6.15;
    return P;
  }
  /* ---------- the first screen ---------- */

  // x, y: the middle of the court on the stage. r: its radius. k: how far it has opened, always 1 here.
  const tag = intro.querySelector('.hero-find__caption');
  const s = { id: 'projects', k: 1, tag, play: tag.querySelector('button') };
  let W = 0, H = 0, DPR = 1, onScreen = true;

  // The court takes its size from the drawing already on the page, so nothing moves as it starts.
  function fit() {
    DPR = Math.min(devicePixelRatio || 1, window.heroPictures.low ? 1.25 : 2);
    // A match entered by its link before the page had a size still needs one.
    if (full && s.r > 0) return sizeCourt();
    const o = intro.getBoundingClientRect(), b = poster.getBoundingClientRect();
    s.r = Math.min(b.width / 2.1, b.height / 1.8);
    s.x = b.left - o.left + b.width / 2;
    s.y = b.top - o.top + b.height / 2 + .02 * s.r;
    W = Math.round(o.width);
    H = Math.round(o.height);
    if (full) return sizeCourt();
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    if (look) [look.x, look.y, look.r] = [s.x, s.y, s.r];
    shown = 0;
    wake();
  }

  // The arena of the picked level: the match's own hall and players, with no match on. It fills, and then hardly moves:
  // the match asks for a frame (wake) when it needs one.
  let look, level = 0, shown = 0;
  try { level = Math.max(0, ['0', '1', '2', '3'].indexOf(localStorage['squash.level'])); } catch {}
  function showArena() {
    const box = el('div'), scene = SCENES.game.projects;
    box.innerHTML = '<div></div><div></div><span></span><div><small></small></div>';
    const [help, note, status, tag] = box.children;
    help.innerHTML = scene.help;
    look = { id: 'projects', k: 1, x: s.x, y: s.y, r: s.r, tag, help, note, status, level, seed: 1, menu: {}, film: [], away: true, silent: true, wake };
    settings(scene);
    select(level);
    intro.dataset.arena = '';
    if (fine && intro.dataset.warmup) {
      tune.hidden = false;
      tell = scene.tuner(s, tune, hum);
    }
    if (humming) hum();
  }
  function select(i) {
    level = i;
    keys.querySelectorAll('button').forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    if (look) SCENES.game.projects.tour(look, i);
  }
  // Best of 3 or 5 and your colour, as in the match's own popup, which has them for a match that is on.
  function settings(scene) {
    const radio = (on, more, text) => '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" ' + more + '>' + text + '</button>';
    set.querySelector('.squash-best').innerHTML = [3, 5].map(n => radio(n === scene.best(), 'value="' + n + '"', 'Best of ' + n)).join('') + '<kbd>B</kbd>';
    set.querySelector('.squash-hues').innerHTML = '<span>Your colour</span>' + scene.colours.map(([name, hex], i) => radio(i === scene.colour(), 'value="' + i + '" aria-label="' + name + '" title="' + name + '" style="color:' + hex + '!important"', '')).join('');
  }
  function choose(b, focus) {
    const scene = SCENES.game.projects, group = b.parentNode;
    group.matches('.squash-best') ? scene.best(+b.value) : scene.colour(+b.value);
    for (const o of group.querySelectorAll('button')) { o.setAttribute('aria-checked', o === b); o.tabIndex = o === b ? 0 : -1; }
    if (focus) b.focus({ preventScroll: true });
    wake();
  }

  // The music before a match begins here, with the first tap or key (no browser plays any sooner), and Play carries it on
  // into the warm-up. It is the match's own music, on the match's own s. It rests while the window is not in front, and
  // for the lessons, which have sounds of their own. A page without data-warmup has none.
  const tune = intro.querySelector('.squash-music');
  let humming = false;
  function hum(on = true) {
    const { music } = SCENES.game.projects;
    humming = on;
    if (!music || full || !fine || !intro.dataset.warmup) return;
    s.warmup = intro.dataset.warmup;
    s.silent = muted;
    music(s, on);
  }
  // Shows its button and its slider as they are kept.
  let tell;
  // Not a press that opens the lessons.
  const lessons = e => /^h$/i.test(e.key) || e.target.closest?.('.how') || e.target.closest?.('.squash-learn') && /^(undefined|Enter| )$/.test(e.key);
  const touched = e => { if (!full && !e.altKey && !e.ctrlKey && !e.metaKey && !lessons(e)) hum(); };
  document.addEventListener('keydown', touched, true);
  document.addEventListener('click', touched);
  window.addEventListener('blur', () => { const on = humming; hum(false); humming = on; });
  window.addEventListener('focus', () => { if (humming) hum(); });

  /* ---------- running ---------- */

  let raf = 0, rest = 0;
  function tick(t) {
    raf = 0;
    if (document.hidden) return;
    if (!full) {
      // A page opened in the background is woken before it has been laid out. fit() wakes it again.
      if (!onScreen || !(s.r > 0)) return;
      // Thirty pictures a second are enough for people on the way to their seats.
      if (look && t - shown < 30) raf = requestAnimationFrame(tick);
      else if (look) {
        shown = t;
        cx.resetTransform();
        cx.clearRect(0, 0, canvas.width, canvas.height);
        cx.setTransform(DPR, 0, 0, DPR, 0, 0);
        picture(SCENES.game.projects, look, t);
      }
      return;
    }
    const { start } = full;
    // No size yet: fit() wakes it when there is one.
    if (!(s.r > 0)) return;
    drawCourt(t);
    s.duo?.frame(t);
    // The other player has ended the pause: the notes are not left over a match in play.
    if (news.open && !s.away) news.close();
    // The other player may just have ended the match.
    if (!full) return;
    // Keep the zoom and rallies at display speed. The pre-serve breathing
    // needs only occasional frames. Paused and finished games can sleep.
    const serving = !s.away && s.game?.serving;
    if (s.duo || t - start < 340 || (!s.away && !s.game?.over && !serving)) raf ||= requestAnimationFrame(tick);
    else if (s.waiting || serving) rest = setTimeout(wake, 80);
  }
  function wake() {
    if (rest) { clearTimeout(rest); rest = 0; }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  /* ---------- the match ---------- */

  // What the match may use. It adds itself to SCENES. The match for two is a game of its own, with its own SCENES.
  const HERO = { AMBER, COURT, PALE, TAU, clamp, court: lens, cx, ease, mix, rgba, smooth, trace };
  const SCENES = { game: { projects: {} }, duo: { projects: {} } };
  window.heroPictures = {};
  // Low graphics, for a slow phone or computer (owner, 26 Dec 2026): off until it is asked for, and kept. The match reads heroPictures.low.
  const few = intro.querySelector('.squash-low');
  function lower(on = !window.heroPictures.low) {
    few.setAttribute('aria-pressed', window.heroPictures.low = on);
    try { localStorage['squash.low'] = +on; } catch {}
    fit();
  }
  few.onclick = e => { lower(); home(e); };
  try { if (+localStorage['squash.low']) lower(true); } catch {}
  // The version at the foot is the loaded match's own, so a lab build says so. A click opens the list of changes.
  // A card gives the focus back to where it was as it opened. That is Play game, so that Enter starts, but for somebody who
  // came with Tab: his button has it again, and Enter is that button's. (e.detail: a click with the mouse.)
  const home = e => { if (e.detail || !document.activeElement.matches(':focus-visible')) s.play.focus({ preventScroll: true }); };
  const version = intro.querySelector('.squash-version'), news = intro.querySelector('.squash-news');
  const stamp = () => { if (window.heroPictures.version) version.firstChild.textContent = 'Version ' + window.heroPictures.version; };
  version.onclick = e => { home(e); news.showModal(); };
  // From a pause (s.news) it opens on the developer notes, and closing it gives the keys back to the paused court.
  const notes = from => {
    const was = news.hasAttribute('data-dev');
    lines(true);
    news.onclose = () => { news.onclose = null; lines(was); from.focus(); };
    news.showModal();
    news.scrollTop = 0;
  };
  news.onclick = e => { if (e.target === news) news.close(); };
  // Developer notes: every change of a release in place of the player's few lines.
  const dev = news.querySelector('.squash-dev'), lines = on => dev.setAttribute('aria-pressed', news.toggleAttribute('data-dev', on));
  dev.onclick = () => lines();
  // The mute of the match and of How to play is one.
  const sound = { get off() { return muted; }, set off(v) { if (v !== muted) full ? s.mute.click() : muted = v; } };
  const fetching = {};
  let wanted = false;
  function load(which) {
    return fetching[which] ||= new Promise(done => {
      const script = el('script');
      script.onload = () => { window.heroPictures[which === 'game' ? 'projects' : which]({ ...HERO, SCENES: SCENES[which], intro, sound }); stamp(); if (which === 'game') showArena(); done(true); };
      script.onerror = () => { script.remove(); fetching[which] = null; done(false); };
      script.src = intro.dataset[which];
      document.body.append(script);
    });
  }
  s.play.onclick = () => {
    if (full) return exitCourt();
    if (wanted) return;
    wanted = true;
    // Said only when there is a wait: once the match is here, Play opens it at once.
    const slow = setTimeout(() => { s.play.textContent = 'Loading…'; }, 60);
    load('game').then(ok => ok && !fine ? load('touch') : ok).then(ok => {
      clearTimeout(slow);
      wanted = false;
      s.play.textContent = ok ? 'Play game' : 'Retry game';
      if (ok) play();
    });
  };
  // A level shows its arena and starts nothing (owner, 26 Dec 2026: "this shouldnt start game it should change arena").
  const keys = intro.querySelector('.squash-keys'), set = intro.querySelector('.squash-set');
  keys.onclick = e => { const b = e.target.closest('button'); if (b) select(+b.dataset.level); };
  set.onclick = e => { const b = e.target.closest('[role=radio]'); if (b) choose(b); };
  select(level);
  // How to play (H): the card beside the court. Its lessons are a file of their own, fetched when asked for, after
  // the match they replay. The ticks are the basics already done (kept by that file under squash.how).
  const learn = intro.querySelector('.squash-learn'), how = learn.querySelector('button');
  // The match opens it too (s.learn: H in its pause and its level popup), over the court, which stays paused under it.
  // Not if the match went on, or was left, while the file was on its way.
  const learning = (from, was = full) => load('game').then(ok => ok && load('how')).then(ok => ok && was === full && (!was || s.away) && window.heroPictures.how.open(from));
  how.onclick = e => { hum(false); home(e); learning(document.activeElement); };
  try { JSON.parse(localStorage['squash.how']).forEach(id => learn.querySelector('[data-id=' + id + ']')?.classList.add('seen')); } catch {}
  // Full screen and back, by F or the button, on the first screen and in a match (owner, 25 Dec 2026). Where a
  // browser has no full screen for a page, the button is not shown.
  // In full screen Escape pauses the match and does not leave full screen (owner: "from full screen - esc should
  // pause instead of exiting full screen"). Chrome and Edge let a page keep the key; elsewhere the browser
  // leaves full screen on Escape whatever the page does, and the match is paused at that moment.
  const wide = intro.querySelector('.squash-full');
  let meant = false;
  const widen = () => {
    if (document.fullscreenElement) { meant = true; return document.exitFullscreen(); }
    document.documentElement.requestFullscreen().then(() => navigator.keyboard?.lock?.(['Escape'])).catch(() => {});
  };
  wide.hidden = !document.fullscreenEnabled;
  wide.onclick = widen;
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    wide.setAttribute('aria-pressed', on);
    wide.firstChild.textContent = on ? 'Leave full screen' : 'Full screen';
    s.wide?.setAttribute('aria-pressed', on);
    if (!on) {
      navigator.keyboard?.unlock?.();
      if (!meant && full && !full.s.away && !full.s.game?.over) full.s.rest();
      meant = false;
    }
  });
  // With no match open there is nothing to pause: Escape leaves full screen.
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !full && document.fullscreenElement && !document.querySelector('dialog[open]')) widen(); });
  document.addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'f' || wide.hidden || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, select, textarea') || document.querySelector('dialog[open]:not(.court-focus)')) return;
    e.preventDefault();
    widen();
  });
  // The first screen's keys: Enter or P plays, 1 to 4 and the arrows pick a level, B the length of the match. Not while
  // something else has the key: a box that is open, the menu, a field, or for Enter a button or a link in focus.
  // A card or a setting that was clicked keeps the focus, and Enter plays from there too. Space presses it.
  document.addEventListener('keydown', e => {
    const key = e.key.toLowerCase(), enter = key === 'enter', on = e.target, step = { arrowleft: -1, arrowup: -1, arrowright: 1, arrowdown: 1 }[key];
    if (full || !fine || e.repeat && !step || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if (!enter && !step && !['p', 'h', 'b', '1', '2', '3', '4'].includes(key) || on.closest?.('input, select, textarea, #navPanel' + (enter ? ', a, button:not([data-level], [role=radio])' : ''))) return;
    e.preventDefault();
    const group = step && on.closest?.('[role=radiogroup]'), next = box => { const all = [...box.querySelectorAll('button')], at = all.findIndex(b => b.ariaChecked === 'true'); return all[(at + (step || 1) + all.length) % all.length]; };
    if (key === 'h') how.click();
    else if (enter || key === 'p') s.play.onclick();
    else if (group) choose(next(group), true);
    else if (key === 'b') look && choose(next(set.querySelector('.squash-best')));
    else {
      select(step ? (level + step + 4) % 4 : key - 1);
      if (on.dataset?.level) keys.querySelectorAll('button')[level].focus({ preventScroll: true });
    }
  });

  /* ---------- two players ---------- */

  // The one place for the relay's address is data-relay in squash.html. Empty: nothing below is ever used.
  // Not on a touch screen: a guest's stick and aim are not sent yet.
  const relay = fine && intro.dataset.relay;
  let lobby, busy = false;
  // what: 'host', 'ask' (for a code) or 'join' (with one).
  async function two(what, button, code) {
    if (busy) return;
    busy = true;
    const words = button?.textContent, slow = button && setTimeout(() => { button.textContent = 'Loading…'; }, 60);
    const ok = await load('duo');
    busy = false;
    clearTimeout(slow);
    if (button) button.textContent = ok ? words : 'Try again';
    else if (!ok) { s.tag.querySelector('small').textContent = 'The match did not load. Reload the page.'; s.tag.dataset.said = ''; }
    // A match may have been started in the meantime.
    if (!ok || s.duo || button && full) return;
    lobby ||= window.heroPictures.lobby({ intro, relay, play: duo => { exitCourt(); play(duo); }, exit: exitCourt });
    lobby[what](code);
  }
  // A match link is /squash#CODE. What follows a # is never sent to a server.
  function invited() {
    const [, code] = location.hash.match(/^#([B-DF-HJ-NP-TV-XZ]{4,6})$/i) || [];
    if (code && !s.duo) two('join', null, code);
  }
  // Host and Join, beside the settings.
  function offer() {
    const row = set.querySelector('.squash-two');
    row.innerHTML = '<button type="button">Host a match</button><button type="button">Join a match</button>';
    row.onclick = e => { const n = [...row.querySelectorAll('button')].indexOf(e.target); if (n >= 0) two(n ? 'ask' : 'host', e.target); };
  }
  // Nothing of one kind of match is left on s for the other.
  const OWN = ['id', 'k', 'tag', 'play', 'x', 'y', 'r'];
  function wipe() { for (const key in s) if (!OWN.includes(key)) delete s[key]; }

  /* ---------- on the court ---------- */

  let full, muted = false;
  // duo: this side of a match for two, from squash-duo.js.
  function play(duo) {
    if (full) return;
    // A match for two has a game, and so a sound, of its own.
    if (duo) {
      s.audio?.close();
      wipe();
    }
    s.duo = duo;
    s.news = notes;
    s.learn = !duo && learning;
    s.low = lower;
    // A match opens on a warm-up, with this file as its music ('' for none).
    s.warmup = intro.dataset.warmup;
    // The lessons are keys: no How to play by touch.
    if (!fine) { s.learn = null; s.touch = window.heroPictures.touch.make(); }
    s.caption = s.tag.querySelector('small').textContent;
    if (duo) s.tag.querySelector('small').textContent = '';
    const d = el('dialog'), scene = SCENES[duo ? 'duo' : 'game'].projects;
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

      s.audio?.mute(muted || s.away);
    }
    volume();
    mute.innerHTML = icon('M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9.3a4 4 0 0 1 0 5.4M18.2 6.5a8 8 0 0 1 0 11');
    mute.onmousedown = e => e.preventDefault();
    mute.onclick = () => {
      muted = !muted;
      volume();
      if (!s.game?.over) canvas.focus({ preventScroll: true });
    };
    s.play.before(mute);
    // Full screen has its button here too, beside the sound.
    const big = s.wide = el('button');
    big.type = 'button';
    big.className = 'court-play';
    big.title = 'Full screen (F)';
    big.setAttribute('aria-label', 'Full screen');
    big.setAttribute('aria-pressed', !!document.fullscreenElement);
    big.innerHTML = icon('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
    big.hidden = wide.hidden;
    big.onmousedown = e => e.preventDefault();
    big.onclick = widen;
    mute.before(big);
    canvas.removeAttribute('aria-hidden');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Squash court. Choose a shot to play. Escape pauses and resumes.');
    canvas.setAttribute('aria-describedby', help.id);
    intro.append(d);
    // Restore the shot clock from the input event, excluding time spent paused.
    const stage = intro.getBoundingClientRect();
    full = { s, d, scene, keys: new Set(), start: performance.now() - (motion.matches ? 340 : 0), from: [s.x + stage.left, s.y + stage.top], wake, resume() {
      if (s.game) s.game.t = performance.now();
      wake();
    } };
    d.append(canvas, s.tag, help);
    d.showModal();
    // The game reads its difficulty once, before the first serve.
    // All four levels are open from the first visit.
    const levels = el('div');
    levels.className = 'court-level';
    levels.setAttribute('role', 'group');
    levels.setAttribute('aria-label', 'Difficulty');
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
    levels.append(...choices);
    if (!duo) d.append(levels);
    function selectLevel() {
      choices.forEach((choice, i) => choice.setAttribute('aria-pressed', i === level));
      levels.hidden = false;
    }
    s.report = () => {
      const g = s.game;
      // Out of the way in play and in the warm-up, back for the first serve.
      if (!g.over && levels.hidden === !!s.waiting) levels.hidden = !s.waiting;
      if (!g.over) return;
      selectLevel();
      const summary = el('div');
      summary.className = 'court-sum';
      summary.innerHTML = scene.summary(g, duo);
      help.replaceChildren(summary, again);
      again.focus({ preventScroll: true });
    };
    function startGame() {
      selectLevel();
      s.level = duo ? 1 : level;
      if (!duo) try { localStorage['squash.level'] = level; } catch {}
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
    s.restart = startGame;
    again.onclick = duo?.guest ? () => duo.again() : startGame;
    duo?.open(s, scene.duo);
    startGame();
    sizeCourt();
    d.oncancel = e => { e.preventDefault(); escapeCourt(); };
    // The match takes over the hall as it stands on the first screen, with the people who are on their way in.
    s.fill = duo ? null : { since: { ...look.fill.since } };
    scene.keyboard(full, canvas);
    canvas.onblur = pauseCourt;
    s.rest = () => { pauseCourt(); wake(); };
    s.touch?.mount(s, full, canvas);
  }
  function sizeCourt() {
    const { s, d } = full, w = d.clientWidth, h = d.clientHeight;
    if (!(s.r > 0)) return;
    full.x = w / 2;
    // Leave room above the front wall for difficulty and below the glass for calls.
    full.y = h / 2 - 20;
    full.scale = Math.max(35, Math.min(Math.max(w * .54, w - 366) / 2.1, h / 2, 640)) / s.r;
    s.touch?.fit(full, w, h);
    canvas.width = w * DPR;
    canvas.height = h * DPR;
    wake();
  }

  function pauseCourt(e) {
    if (!full) return;
    const { s, keys } = full, blur = e?.type === 'blur';
    // Against a person the match goes on when this window loses the keyboard.
    s.duo?.drop(!blur);
    if (!s.duo || !blur) s.away = true;
    s.audio?.mute(true);
    s.heldAim = s.swap = 0;
    if (s.held) s.release = s.game?.w;
    s.held = '';
    s.help.querySelectorAll('.down').forEach(k => k.classList.remove('down'));
    keys.clear();
    s.dir = null;
  }
  // Escape pauses, and Escape again goes on (owner, 26 Dec 2026: "pressing esc twice should resume the game").
  // It leaves only from the card of a match that is over: a match still on is left by Exit game, or Q in the pause.
  // A dialog's own cancel event can follow the key press that caused it. One with no key is a phone's Back: it pauses, then leaves.
  let escaped = 0;
  function escapeCourt(key) {
    const now = performance.now(), { s } = full, over = s.game?.over;
    if (key) escaped = now;
    else if (now - escaped < 80) return;
    if (over ? s.duo || s.game.done !== undefined : s.away && !s.waiting) return key && !over ? s.go() : exitCourt();
    // Between two games: on to the next one, which is paused once it is there.
    if (over) {
      level = s.level;
      s.restart();
      return setTimeout(() => full?.s === s && s.waiting && escapeCourt(true), 60);
    }
    // Before a first serve the match stands still already: it is paused all the same, with the card.
    if (s.waiting) {
      s.waiting = false;
      if (s.game) s.game.away = '';
      setTimeout(wake, 80);
    }
    pauseCourt();
    wake();
  }
  function exitCourt() {
    if (!full) return;
    const { d } = full, { duo } = s;
    full = null;
    s.duo = null;
    duo?.leave();
    s.touch?.close();
    s.touch = null;
    s.audio?.close();
    s.audio = null;
    s.mute.remove();
    s.wide.remove();
    s.mute = s.wide = null;
    s.game = null;
    s.tag.querySelector('small').textContent = s.caption;
    s.tag.classList.remove('is-playing');
    delete s.tag.dataset.call;
    delete s.tag.dataset.decision;
    s.waiting = s.away = s.held = false;
    s.play.textContent = 'Play game';
    s.note = s.again = s.help = s.status = s.report = s.rest = null;
    canvas.onblur = null;
    canvas.style.cursor = '';
    canvas.setAttribute('aria-hidden', 'true');
    for (const a of ['tabindex', 'aria-label', 'aria-describedby']) canvas.removeAttribute(a);
    news.close();
    d.close();
    court.after(canvas, s.tag);
    d.remove();
    if (duo) wipe();
    fit();
    // The level may have been changed in the match, and the music switched.
    select(level);
    humming = false;
    tell?.();
    s.play.focus({ preventScroll: true });
  }
  // The court grows from its place on the page to the whole window, and then holds still.
  function drawCourt(t) {
    const { scale, x, y, start, from, scene } = full;
    const u = smooth(0, 1, (t - start) / 340), k = mix(1, scale, u);
    cx.resetTransform();
    cx.clearRect(0, 0, canvas.width, canvas.height);
    cx.setTransform(DPR * k, 0, 0, DPR * k, (mix(from[0], x, u) - k * s.x) * DPR, (mix(from[1], y, u) - k * s.y) * DPR);
    cx.lineJoin = 'round';
    picture(scene, s, t);
  }
  function picture(scene, s, t) {
    cx.lineJoin = 'round';
    scene.before(s, t);
    scene.after(s, t);
    const [X, Y, size, hush = 0] = scene.amber(s, t);
    light(X, Y, 17, .144 * (1 - hush));
    dot(X, Y, size, .95 * (1 - hush));
  }

  window.addEventListener('blur', pauseCourt);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && full && !document.querySelector('.how[open], .squash-news[open]')) { e.preventDefault(); if (!e.repeat) escapeCourt(true); }
  });
  document.addEventListener('visibilitychange', wake);
  motion.addEventListener('change', wake);
  // Coming back through the browser's history finds the first screen.
  window.addEventListener('pageshow', e => { if (e.persisted) { exitCourt(); wake(); } });
  const sizes = new ResizeObserver(fit);
  sizes.observe(intro);
  sizes.observe(court);
  window.addEventListener('resize', fit);
  new IntersectionObserver(entries => { onScreen = entries[entries.length - 1].isIntersecting; wake(); }).observe(intro);
  s.play.disabled = false;
  s.play.textContent = 'Play game';
  // The match draws the arena, so it is fetched straight away, on a phone too once the page is there. A failure waits for the next press.
  if (fine) load('game');
  else {
    const both = () => load('game').then(ok => ok && load('touch'));
    document.readyState === 'complete' ? both() : window.addEventListener('load', both);
  }
  if (fine && relay) {
    offer();
    invited();
    window.addEventListener('hashchange', invited);
  }
})();
