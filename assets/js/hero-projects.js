/* Home's hidden picture for a mouse: A game of squash against an AI racket. The mouse holds the racket, and how it moves at the hit decides the shot.
   hero-finds.js fetches it at the first hover and lends it the drawing tools in HERO. See docs/contracts/home.md. */
window.heroPictures.projects = function (HERO) {
'use strict';
const { AMBER, DARK, HOME, PALE, RAD, SCENES, TAU, clamp, court, cx, ease, mix, smooth, still, trace } = HERO;
const was = SCENES.projects;
{
const { max, min, sin, cos, hypot, abs, exp, sqrt } = Math, G = 9.81, HIT = .6, WALL = 9.75, LEFT = .04, RIGHT = 6.36, TRAIL = .42, HOME = [3.2, .8, 4.5];
// Speed kept at a bounce: off the wall and the floor, and along them.
const OFF = .48, UP = .54, SLIDE = .85, SKID = .75;
// Seconds from its hit to yours, at first and at the fastest. PACE: a plain drive in real life.
const FIRST = 1.5, LAST = .6, QUICKER = .95, PACE = 1.45;
let c = cx, best = 0;
const spin = (x, y, turn, a, b) => { c.save(); c.translate(x, y); c.rotate(turn * RAD); c.scale(a, b); };
const hold = (v, a = -1, b = 1) => max(a, min(b, v));
const room = P => [P(0, 0, .3), P(0, 2.9, .3), P(0, 4.57, WALL), P(6.4, 4.57, WALL), P(6.4, 2.9, .3), P(6.4, 0, .3)];
const glow = (g, l, a, b) => { g.addColorStop(0, rgba(l, a)); g.addColorStop(1, rgba(l, b)); return g; };
const NIGHT = '3,11,30', rgba = (l, a) => `rgba(${l},${a})`, mid = (a, b, k = .5) => a.map((v, i) => mix(v, b[i], k));
const tone = (l, gold = 0) => `rgb(${DARK.split(',').map((d, i) => mix(+d, mix(PALE[i], +AMBER.split(',')[i], gold), min(1, l)))})`;
// Every bounce of a hit. on: 1 front wall, 2 floor, 3 side, 4 back.
const fly = (p, v) => {
  const out = [];
  for (let i = 0, t = 0, on = 0; i < 18; i++) {
    const [x, y, z] = p, [a, b, d] = v, roll = on === 2 && b < .5;
    out.push({ t, p, v, on, roll });
    if (roll) break;
    const to = [9, d > 0 ? (WALL - z) / d : 9, (b + sqrt(b * b + 2 * G * max(0, y))) / G, a > 0 ? (RIGHT - x) / a : a < 0 ? (LEFT - x) / a : 9, d < 0 ? (.35 - z) / d : 9];
    on = 0;
    for (let n = 1; n < 5; n++) if (to[n] < to[on] && (to[n] > 1e-6 || n === 2 && b < 0)) on = n;
    const s = to[on], e = b - G * s;
    t += s;
    p = [x + a * s, on === 2 ? 0 : y + b * s - G * s * s / 2, z + d * s];
    v = on === 2 ? [a * SKID, -e * UP, d * SKID] : on === 3 ? [-a * OFF, e * SLIDE, d * SLIDE] : [a * SLIDE, e * SLIDE, -d * OFF];
  }
  return out;
};
const place = (f, t) => {
  const { p, v, roll, t: at } = f.findLast(e => e.t <= t) || f[0], s = max(0, t - at), k = roll ? .4 * (1 - exp(-s / .4)) : s;
  return [hold(p[0] + v[0] * k, LEFT, RIGHT), roll ? 0 : max(0, p[1] + v[1] * s - G * s * s / 2), hold(p[2] + v[2] * k, .35, WALL)];
};
// The hit that meets the front wall at a height and lands at x, z. side: that side wall comes first.
const aim = (p, high, x, z, side) => {
  let vx = 9, vy, vz = 14;
  const fall = v => (v + sqrt(v * v + 2 * G * high)) / G;
  if (p[2] > WALL - .01) return [(x - p[0]) / fall(1), 1, (z - WALL) / fall(1)];
  const S = side < 0 ? LEFT : RIGHT, keep = side ? SLIDE : 1;
  for (let i = 0; i < 40; i++) {
    const lead = side ? min(abs(S - p[0]) / vx, .8 * (WALL - p[2]) / vz) : 0;
    const rest = (WALL - p[2] - vz * lead) / (keep * vz);
    vy = (high - p[1] + G * lead * lead / 2 + keep * G * lead * rest + G * rest * rest / 2) / (lead + keep * rest);
    const up = (keep * (vy - G * lead) - G * rest) * SLIDE;
    if (up > 0 && high + up * up / 2 / G > 4.45) high *= .96;
    const down = fall(up);
    vz = mix(vz, (WALL - z) / (OFF * keep * down), .5);
    if (vz > 24) { vz = 24; high *= 1.02; }
    vx = side ? min(24, mix(vx, abs(x - S) / OFF / (rest + SLIDE * down), .5)) : (x - p[0]) / (rest + SLIDE * down);
  }
  return [side ? side * vx : vx, vy, vz];
};
// Height on the front wall and landing place, for a hardness from 0 to 1.
const SHOTS = {
  drive: q => [1.65 + .4 * q, 4.6 - 2.1 * q], cross: q => [1.8 + .35 * q, 4.2 - 1.6 * q], volley: q => [1.35, 4 - .8 * q],
  kill: () => [.64, 6.8], drop: () => [.72, 8.2], lob: () => [3.9, 2.1], boast: () => [.95, 7.9]
};
// How much faster than life a shot runs. Slow ones to you are hurried a little.
const clock = (g, shot, yours) => yours ? min(1.8, PACE / g.tempo) : sqrt(PACE * shot.at) / g.tempo;
const strike = (name, p, x, q = .5, side = 0) => {
  const [h, z] = SHOTS[name](q), f = fly(p, aim(p, h, hold(x, .4, 6), z, side)), n = f.findIndex(e => e.on === 2), floor = f[n];
  // Best met at the top of its first bounce.
  let twice = f.slice(n + 1).find(e => e.on === 2).t, at = floor.t + floor.v[1] / G;
  while (place(f, at)[2] < .75 && at > floor.t + .06) at -= .02;
  return { f, name, q, floor, twice, at, wall: f.find(e => e.on === 1) || f[0], spot: place(f, at) };
};
// How the mouse moved in the last 120 ms: sideways and up, in radii of the picture a second.
const hand = (g, r) => {
  const l = g.path, n = l.length, m = [0, 1, 2].map(i => l.reduce((a, p) => a + p[i], 0) / n);
  let a = 0, b = 0, d = 0;
  for (const p of l) { const u = (p[2] - m[2]) / 1000; a += u * (p[0] - m[0]); b -= u * (p[1] - m[1]); d += u * u; }
  return n > 2 && d ? [a / d / r, b / d / r] : [0, 0];
};
// Up is pace and depth, hardly any a drop, back a lob. Sideways is the angle; very wide goes off the side wall.
const mine = ([w, up], p, early) => {
  const wide = abs(w), side = w < 0 ? -1 : 1, over = wide > 1 && wide > .45 * up;
  if (wide > 3 && wide > 1.4 * abs(up)) return strike('boast', p, 3.2 - side * 2.3, .5, side);
  const name = up < -1 ? 'lob' : early ? 'volley' : up > 2.8 && p[2] > 3.8 ? 'kill' : up < 1 && wide < 1.5 ? 'drop' : over ? 'cross' : 'drive';
  return strike(name, p, p[0] + (over && name !== 'drop' ? side * (1.7 + .8 * wide) : (p[0] < 3.2 ? -.35 : .35) + w * .3), clamp((up - 1) / 3));
};
const say = (s, text) => {
  const small = s.tag && s.tag.querySelector('small');
  if (!small) return;
  if (s.said === undefined) { s.said = small.textContent; s.tag.style.width = s.tag.getBoundingClientRect().width + 'px'; }
  if (small.textContent !== (text || s.said)) small.textContent = text || s.said;
};
const game = (s, t) => {
  if (s.back) s.back();
  const P = court(s), r = s.r;
  if (!s.game || s.game.t0 !== s.t0 && s.k < .08) s.game = { t, w: 0, dim: 0, in: 0, hit: -9, side: 0, tip: 0, seed: 1234567890, tail: [], touch: [0, 0, 0, -9], at: [s.x, s.y], mouse: [s.x, s.y], lean: [0, 0], path: [], mode: 0, gone: 0, out: 1, foe: { p: HOME, in: 0, hit: -9, side: 1, turn: 1, tip: 0 } };
  const g = s.game, dt = min(50, t - g.t) / 1000, foe = g.foe;
  g.t0 = s.t0;
  if (dt <= 0 && g.spot) return g;
  g.t = t;
  const ease = lag => 1 - exp(-dt / lag), old = g.mouse, any = (a, b) => a + (b - a) * ((g.seed = g.seed * 16807 % 2147483647) / 2147483647);
  g.over = false;
  if (s.held && s.mouse) {
    const a = P(0, 2.9, .3), b = P(0, 4.57, WALL), y = hold(s.mouse[1], b[1] + 6, P(0, 0, .3)[1] - 6), w = s.x - 7 - mix(a[0], b[0], clamp((a[1] - y) / (a[1] - b[1]))), x = hold(s.mouse[0], s.x - w, s.x + w);
    g.out = hypot(x - s.mouse[0], y - s.mouse[1]) < 8 ? 0 : g.out + dt;
    // A swing may start a little outside.
    g.over = !g.out || g.mode > 0 && g.out < .4;
    if (g.over) g.mouse = [x, y];
    g.path = [...g.path, [...s.mouse, t]].filter(p => t - p[2] < 115);
  }
  // Where you stand, with the racket .6 m above the floor.
  const depth = hold(r * 1.4 * 4.6 / max(1, g.mouse[1] - s.y + .83 * r) - 4, .5, 8.6), me = 3.2 + (g.mouse[0] - s.x) * (depth + 4) / r / 1.4;
  const start = leg => {
    if (!leg || !g.free) g.free = [any(2, 4.9), any(.5, 1.6), HIT];
    g.leg = leg;
    const y = g.free[1];
    if (!leg) { g.d = [max(.2, any(.43, .52) * (WALL - g.ball[2]) / 9.15)]; g.p = g.ball; g.wall = any(-1.5, 1.5); }
    if (leg < 2) { g.floor = min(8, 2.9 + y); g.d[1] = .24 + .037 * (WALL - g.floor); }
    if (!leg) g.high = (max(.3, g.p[1]) / g.d[0] + G * (g.d[0] + g.d[1]) / 2) / (1 / g.d[0] + 1 / g.d[1]);
    g.d[2] = .4 + .06 * y;
  };
  const alone = () => { g.mode = 0; g.shot = null; g.serve = 0; g.begun = g.w; g.tail = []; g.free = null; start(0); say(s); };
  // T is the shot's own clock, so a faster one keeps its true shape.
  const send = (shot, yours) => {
    g.shot = shot; g.T = 0; g.seen = 0; g.yours = yours; g.tail = []; g.born = g.w; g.air = false; g.next = 9;
    if (yours) plan(shot);
  };
  // The other racket runs to a place it can reach in time, or lunges and misses.
  const plan = ({ f, at, twice, wall, floor }) => {
    const late = .36, away = b => hypot(b[0] - foe.p[0], b[2] - foe.p[2]), speed = min(3.6, 2.5 + .05 * g.hits), gap = u => away(place(f, u)) - .55 - speed * (u - late);
    const times = [at];
    for (let u = at; u < twice - .05; u += .03) times.push(u);
    for (let u = floor.t; u > wall.t + .2 && place(f, u)[1] < 1.9; u -= .04) times.push(u);
    let u = times.find(u => gap(u) <= 0);
    foe.miss = u === undefined;
    foe.stretch = !foe.miss && gap(u) > -.35;
    if (foe.miss) u = twice - .06;
    const b = place(f, u);
    Object.assign(foe, { from: foe.p, to: mid(foe.p, b, foe.miss ? clamp((speed * (u - late) + .1) / away(b)) : 1), late, u });
  };
  // Deep when you are in front, short when you are back, as far from you as is still fair.
  const reply = p => {
    const trip = f => f.at / clock(g, f), far = f => { const q = P(...f.spot); return hypot(q[0] - g.mouse[0], q[1] - g.mouse[1]) / r; };
    const easy = () => [0, 1, 2, 3, 4, 5, 6, 7].map(z => strike('drive', p, me, z / 5 - .7)).reduce((a, b) => far(b) < far(a) ? b : a);
    if (!g.hits || g.fresh) { g.fresh = false; return easy(); }
    const back = depth < 3.4, front = depth > 5.2, away = me < 3.2 ? 1 : -1, spread = min(1, .3 + .09 * g.hits);
    let top = null, gap = 9;
    for (let i = 0; i < 5; i++) {
      const luck = any(0, 1), x = me + away * any(.4, 5) * spread * (any(0, 1) < .75 ? 1 : -1), name = foe.stretch && luck < .6 ? 'lob' : back ? luck < .4 ? 'drop' : luck < .52 ? 'boast' : 'drive' : front ? luck < .25 ? 'lob' : 'drive' : luck < .2 ? 'drop' : luck < .3 ? 'lob' : 'drive';
      const f = name === 'boast' ? strike(name, p, 3.2 + away * 2, .5, -away) : strike(name === 'drive' && abs(x - p[0]) > 2 ? 'cross' : name, p, x, any(.2, 1)), d = far(f), most = min(.6 + .12 * g.hits, 4.2 * (trip(f) - .2));
      if (d < most && abs(d - .8 * most) < gap) { gap = abs(d - .8 * most); top = f; }
    }
    return top || easy();
  };
  const begin = () => { g.mode = 1; g.points = g.hits = 0; g.tempo = FIRST; g.fresh = true; say(s, 'You 0'); };
  if (!g.go) {
    const from = [2.6, 1, HIT];
    g.ball = g.ball ? mid(g.ball, from, ease(.05)) : from;
    if (s.k > .9) { g.go = true; g.begun = 0; start(0); }
  } else g.w += dt;
  if (g.go) {
    if (g.mode && !g.over) {
      if (g.mode === 2 || g.serve || g.T > g.shot.at) { g.serve = 0; g.gone = min(1, g.gone + dt / .2); if (g.gone === 1) { g.ball = [2.6, 1, HIT]; alone(); } }
      else g.mode = -1;
      say(s);
    }
    if (g.mode < 0 && g.T >= g.shot.at) alone();
    if (!g.mode) {
      const end = () => [[mix(3.2, (g.p[0] + g.free[0]) / 2, .65) + g.wall, g.high, WALL], [mix(g.p[0], g.free[0], (WALL - g.floor) / 9.15), 0, g.floor], g.free][g.leg];
      while (!g.mode && g.w >= g.begun + g.d[g.leg]) {
        g.ball = end(); g.begun += g.d[g.leg];
        if (g.leg < 2) {
          g.p = g.ball; g.touch = [...g.p, g.begun]; start(g.leg + 1);
          // The first ball comes off the wall, to the mouse.
          if (g.leg === 1 && g.over && s.k === 1) { begin(); send(reply(g.ball)); }
        } else { g.begun = g.w; g.tail = []; start(0); }
      }
      if (!g.mode) { const d = g.d[g.leg], u = (g.w - g.begun) / d; g.ball = mid(g.p, end(), u); g.ball[1] += G * d * d / 2 * u * (1 - u); }
    }
    if (!g.mode || g.mode > 0 && !g.serve) g.gone = max(0, g.gone - dt / .2);
    if (g.mode && g.shot && !g.serve) {
      const { f, at, twice, floor, wall } = g.shot, rate = clock(g, g.shot, g.yours);
      g.T += dt * rate;
      g.ball = place(f, g.T);
      while (g.seen < f.length - 1 && f[g.seen + 1].t <= g.T) { const e = f[++g.seen]; if (!e.roll) g.touch = [...e.p, g.w]; }
      if (g.mode === 1 && !g.yours) {
        // It swings by itself when nearest, at the ball or its ring. Before the bounce only a push meets it.
        const reach = (g.hits ? max(.18, .32 - .009 * g.hits) : .42) * r, [w, up] = hand(g, r), last = min(at + .34, twice - .04), early = up > 1.6 && g.ball[2] < 7 && g.T > wall.t && g.T < floor.t - .02 && g.ball[1] < 2.1;
        let u = 0, near = reach;
        for (let i = early ? g.T : max(g.T, at - .16); i <= (early ? g.T : last + .001); i += .02) {
          const b = place(f, i), [x, y] = P(...b), [mx, my] = g.mouse, d = hypot(x - mx, max(0, y - my, my - P(b[0], 0, b[2])[1])) + (early ? 0 : abs(i - at) * .8 * r);
          if (d < near) { near = d; u = i; }
        }
        g.next = u ? (u - g.T) / rate : 9;
        g.meet = u ? P(...place(f, u)) : null;
        if (u && u - g.T < .012) {
          g.hits++; g.tempo = max(LAST, g.tempo * QUICKER); g.hit = g.w;
          g.lean = [g.meet[0] - g.mouse[0], g.meet[1] - g.mouse[1]]; g.hand = [w, up];
          send(mine(g.hand, g.ball, early), true);
        } else if (g.T > last && !g.air) {
          g.air = true; g.hit = g.w; g.mode = 2; g.ended = g.w; g.next = 9; best = max(best, g.points);
          say(s, `Game over: ${g.points} point${g.points === 1 ? '' : 's'}. Best ${best}`);
        }
      } else if (g.mode === 1) {
        if (g.T >= foe.u && !g.air) { g.air = true; foe.hit = g.w; if (!foe.miss) send(reply(g.ball)); }
              if (g.air && g.yours && g.T > twice + .12) { g.points++; say(s, 'You ' + g.points); g.serve = .001; g.fresh = true; }
      }
    }
    if (g.mode === 2 && !g.serve && g.over) {
      // The lights stay down until the mouse moves again.
      if (g.w - g.ended > 1.2 && s.idle < 5) { begin(); g.serve = .001; } else s.idle = 9;
    }
    if (g.serve && g.mode === 1) {
      // The ball fades out, and in at the other racket, which serves.
      g.serve += dt;
      g.gone = g.serve < .5 ? min(1, g.gone + dt / .2) : max(0, g.gone - dt / .2);
      if (g.serve > .45) g.ball = foe.p;
      if (g.serve > .85) { g.serve = 0; foe.hit = g.w; send(reply(g.ball)); }
    }
    if (g.mode === 1) s.idle = 0;
  }
  const was = foe.p;
  foe.in = hold(foe.in + (g.mode > 0 ? dt : -dt) / .3, 0);
  if (g.mode === 1 && g.yours && !g.serve && !g.air) foe.p = mid(foe.from, foe.to, smooth(foe.late, foe.u, g.T));
  else if (g.w - foe.hit > .12 && !(g.air && g.yours && !g.serve)) foe.p = mid(was, HOME, min(ease(.3), 3 * dt * PACE / (g.tempo || 1) / (hypot(HOME[0] - was[0], HOME[2] - was[2]) + .001)));
  foe.at = P(...foe.p);
  foe.next = g.mode === 1 && g.yours && !g.air ? (foe.u - g.T) / clock(g, 0, true) : g.serve ? .85 - g.serve : 9;
  if (g.yours && foe.to && abs(foe.to[0] - foe.from[0]) > .3) foe.turn = foe.to[0] < foe.from[0] ? -1 : 1;
  foe.side = mix(foe.side, foe.turn, ease(.09)); foe.tip = mix(foe.tip, hold((foe.p[0] - was[0]) / (dt + .001) / 9), ease(.08));
  // In the last moment yours leans to the ball.
  const lean = g.meet && [g.meet[0] - g.mouse[0], g.meet[1] - g.mouse[1]], near = !g.yours && g.mode === 1 && lean && clamp(1 - g.next / .12);
  g.lean = near ? mid(g.lean, lean, max(near * near, ease(.05))) : mid(g.lean, [0, 0], g.w - g.hit < .02 ? 0 : ease(.07));
  g.at = [g.mouse[0] + g.lean[0], g.mouse[1] + g.lean[1]];
  g.in = hold(g.in + (g.over ? dt : -dt) / .22, 0);
  const off = (g.at[0] - s.x) / r;
  g.turn = abs(off) < .04 && g.turn || (off < 0 ? -1 : 1); g.side = g.in > .1 ? mix(g.side, g.turn, ease(.07)) : g.turn;
  g.tip = mix(g.tip, g.in < 1 ? 0 : hold((g.mouse[0] - old[0]) / (dt + .001) / 900), ease(.08));
  g.z = mix(g.z || depth, depth, ease(.06));
  g.dim = min(s.dark || 0, g.dim + dt); g.spot = P(...g.ball);
  if (g.gone > .9) g.tail = [];
  // Your own trail stays longer.
  const life = g.life = g.mode === 1 && g.yours ? 1.8 : TRAIL;
  g.tail = [...g.tail, [...g.spot, g.w]].filter(p => still || g.w - p[2] < life && s.k === 1);
  return g;
};
const pen = (pts, colour, width) => { if (pts) trace(pts); c.strokeStyle = colour; c.lineWidth = width; c.stroke(); };
// o: whose it is, z: how far away, gold: 1 yours, 0 the other.
const racket = (s, g, o, z, gold, v, night) => {
  const u = (s.r > 100 ? 1.35 : .84) * (4.6 / (z + 4)) ** .7, q = o.next < .2 ? -o.next : g.w - o.hit, low = clamp((o.at[1] - s.y) / s.r + .3);
  const swing = q < -.065 ? -26 * ease(clamp((q + .2) / .135)) : q < .09 ? 400 * q : 36 * (1 - ease(clamp((q - .09) / .26)));
  const lit = 1 - .62 * night * (1 - 1 / (1 + (g.ball[2] - z) ** 2 * .3)), hoop = () => { c.beginPath(); c.ellipse(0, 0, 11, 14.5, 0, 0, TAU); }, hue = l => tone(l * lit, gold);
  spin(...o.at, o.side * (34 + 34 * low) + 16 * o.tip, u, u);
  c.translate(0, 54); c.rotate(-o.side * swing * RAD); c.translate(0, -54); c.scale(.4 + .6 * abs(o.side), 1);
  c.globalAlpha = v * o.in * (gold ? 1 : .8); c.save(); hoop(); c.clip();
  for (let i = -11; i < 12; i += 3.1) { pen([[i, -15], [i, 15]], hue(.42), .55); pen([[-12, i * 1.25], [12, i * 1.25]], hue(.42), .55); }
  c.restore(); hoop(); pen(0, hue(.92), 1.25);
  pen([[-6.2, 12], [-1.4, 24], [-1.4, 36], [-2.7, 37], [-2.7, 54], [2.7, 54], [2.7, 37], [1.4, 36], [1.4, 24], [6.2, 12]], hue(.92), 1.15);
  pen([[-3.9, 16.6], [3.9, 16.6]], hue(.7), .9);
  for (let y = 40; y < 53; y += 3.4) pen([[-2.7, y + 1.6], [2.7, y]], hue(.6), .8);
  c.restore();
};
const play = (s, t, v) => {
  const g = game(s, t), P = court(s), night = ease(clamp(g.dim * 1.3)), [bx, by, bz] = g.ball, scale = z => s.r * 1.4 / (4 + z), big = s.r > 100, lit = v * (1 - g.gone);
  if (s.held && !g.over) s.link.style.cursor = '';
  const walls = room(P), wide = max(big ? 3.5 : 2.8, (34 / (4 + bz) - .4) * (big ? 1 : .7)), near = scale(bz), high = clamp(by / 3.4), [x, y, z, at] = g.touch, old = clamp((g.w - at) / .32);
  const shade = ([x, y], r, colour, a, flat = .36) => {
    spin(x, y, 0, r, r * flat);
    c.fillStyle = glow(c.createRadialGradient(0, 0, .1, 0, 0, 1), colour, a * lit, 0); c.fillRect(-1, -1, 2, 2); c.restore();
  };
  c.save();
  if (night) { trace(walls); c.closePath(); c.fillStyle = rgba(NIGHT, .7 * night * v); c.fill(); pen([...walls, walls[0]], rgba(NIGHT, .6 * night * v), 2); }
  trace(walls); c.clip();
  const ellipse = (p, r, a) => { c.beginPath(); c.ellipse(...p, r, r * .36, 0, 0, TAU); pen(0, rgba(AMBER, a * lit), 1.2); };
  if (night) { shade(P(bx, 0, bz), near * 1.8, AMBER, .3 * night * (1 - high)); shade(P(bx, by, WALL), s.r * .34, AMBER, .22 * night * clamp((bz - 4) / 5.5), 1); }
  ellipse(P(bx, 0, bz), near * (.1 + .16 * high), .5 * (1 - .7 * high));
  if (old < 1) { if (y) shade(P(x, y, z), 9, AMBER, (1 - old) ** 2, 1); else ellipse(P(x, 0, z), 4 + scale(z) * .55 * sqrt(old), .85 * (1 - old)); }
  // The ball is coming to you: this ring grows where it will be.
  if (g.mode === 1 && !g.yours && !g.serve) {
    const [a, , b] = g.shot.spot, u = clamp(g.T / g.shot.at);
    ellipse(P(a, 0, b), scale(b) * mix(.12, .8, u), smooth(0, .12, u) * (.45 + .45 * u));
  }
  c.restore();
  if (g.foe.in) racket(s, g, g.foe, g.foe.p[2], 0, v, night);
  g.tail.forEach((p, i) => { if (i) pen([g.tail[i - 1], p], rgba(AMBER, .8 * (still ? .7 : 1 - (g.w - p[2]) / g.life) * lit), 1.3); });
  if (g.in) racket(s, g, g, g.z, 1, v, night);
  if (g.in && min(g.next, g.w - g.hit) < .12) { c.beginPath(); c.arc(...g.spot, 2 + wide, 0, TAU); c.fillStyle = rgba(DARK, .85 * v); c.fill(); }
  g.size = wide;
};
// Reduced motion: one frame, the ball on its way back.
const frame = (s, t) => { if (!still) return t; if (!s.shot) { s.shot = 1; s.t0 = 0; for (let i = 0; i < 74; i++) game(s, i * 16); } return s.game.t; };
SCENES.projects = Object.assign({}, was, {
  live: true,
  // The front wall stays bare.
  make: s => was.make(s).slice(2),
  amber(s, t) {
    const g = game(s, frame(s, t)), real = s.mouse, at = g.spot;
    if (s.led && real) { s.mouse = at; queueMicrotask(s.back = () => { if (s.mouse === at) s.mouse = real; }); }
    return [...at, g.size || 3.5, g.gone, 0];
  },
  after(s, t) { const v = smooth(.8, 1, s.k); if (v) play(s, frame(s, t), v); else if (s.said !== undefined) say(s); }
});
}
};
