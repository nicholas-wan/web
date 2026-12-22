/* Home's hidden picture for a mouse: The squash court. The ball never stops, and with the mouse in the court it comes back to the mouse.
   hero-finds.js fetches it at the first hover and lends it the drawing tools in HERO. See docs/contracts/home.md. */
window.heroPictures.projects = function (HERO) {
'use strict';
const { AMBER, DARK, PALE, RAD, SCENES, TAU, clamp, court, cx, ease, mix, smooth, still, trace } = HERO;
const was = SCENES.projects;
{
  const { max, min, sin, cos, hypot, abs, exp, sqrt } = Math, G = 9.81, HIT = .6, WALL = 9.75;
  let c = cx;
  const spin = (x, y, turn, a, b) => { c.save(); c.translate(x, y); c.rotate(turn * RAD); c.scale(a, b); };
  const hold = (v, a = -1, b = 1) => max(a, min(b, v));
  const TRAIL = .42;
  const room = P => [P(0, 0, .3), P(0, 2.9, .3), P(0, 4.57, WALL), P(6.4, 4.57, WALL), P(6.4, 2.9, .3), P(6.4, 0, .3)];
  const glow = (g, l, a, b) => { g.addColorStop(0, rgba(l, a)); g.addColorStop(1, rgba(l, b)); return g; };
  const NIGHT = '3,11,30', rgba = (l, a) => `rgba(${l},${a})`, mid = (a, b, k = .5) => a.map((v, i) => mix(v, b[i], k));
  const tone = (l, gold = 0) => `rgb(${DARK.split(',').map((d, i) => mix(+d, mix(PALE[i], +AMBER.split(',')[i], gold), min(1, l)))})`;
  // The ball goes to the front wall, the floor and back, for ever. With the mouse in the court it comes back to the mouse, which is a racket.
  // Else it comes back to places of its own.
  const game = (s, t) => {
    if (s.back) s.back();
    const P = court(s);
    if (!s.game || s.game.t0 !== s.t0 && s.k < .08) s.game = { t, w: 0, dim: 0, in: 0, hit: -9, side: 0, tip: 0, seed: 1234567890, tail: [], touch: [0, 0, 0, -9], at: [s.x, s.y] };
    const g = s.game, dt = min(50, t - g.t) / 1000;
    g.t0 = s.t0;
    if (dt <= 0 && g.spot) return g;
    g.t = t;
    const ease = lag => 1 - exp(-dt / lag), k = s.r * 1.4 / (HIT + 4), old = g.at, any = (a, b) => a + (b - a) * ((g.seed = g.seed * 16807 % 2147483647) / 2147483647);
    // Is the mouse in the court? Near the edge the racket stops.
    g.over = false;
    if (s.held && s.mouse) {
      const a = P(0, 2.9, .3), b = P(0, 4.57, WALL), y = hold(s.mouse[1], b[1] + 6, P(0, 0, .3)[1] - 6), w = s.x - 7 - mix(a[0], b[0], clamp((a[1] - y) / (a[1] - b[1]))), x = hold(s.mouse[0], s.x - w, s.x + w);
      g.over = hypot(x - s.mouse[0], y - s.mouse[1]) < 8;
      if (g.over) g.at = [x, y];
    }
    g.in = hold(g.in + (g.over ? dt : -dt) / .22, 0);
    const off = (g.at[0] - s.x) / s.r;
    g.turn = abs(off) < .04 && g.turn || (off < 0 ? -1 : 1); g.side = g.in > .1 ? mix(g.side, g.turn, ease(.07)) : g.turn;
    g.tip = mix(g.tip, g.in < 1 ? 0 : hold((g.at[0] - old[0]) / (dt + .001) / 900), ease(.08));
    const strings = [3.2 + (g.at[0] - s.x) / k, 5.2 - (g.at[1] - s.y + .83 * s.r) / k, HIT];
    // Where a flight goes is settled as it starts, so the one in the air never turns.
    const start = leg => {
      if (!leg || g.over !== g.mine) g.free = [any(2, 4.9), any(.5, 1.6), HIT];
      g.mine = g.over; g.leg = leg; g.aim = g.mine ? strings : g.free;
      const y = g.aim[1];
      if (!leg) { g.d = [g.mine ? .45 : any(.43, .52)]; g.p = g.ball; g.wall = g.mine ? 0 : any(-1.5, 1.5); }
      if (leg < 2) { g.floor = min(8, 2.9 + y); g.d[1] = .24 + .037 * (WALL - g.floor); }
      if (!leg) g.high = (max(.3, g.p[1]) / g.d[0] + G * (g.d[0] + g.d[1]) / 2) / (1 / g.d[0] + 1 / g.d[1]);
      g.d[2] = .4 + .06 * y;
    };
    if (!g.go) {
      // It waits where it will set off.
      const from = g.over ? strings : [2.6, 1, HIT];
      g.ball = g.ball ? mid(g.ball, from, ease(.05)) : from;
      if (s.k > .9) { g.go = true; g.begun = 0; start(0); }
    } else g.w += dt;
    if (g.go) {
      const left = () => g.begun - g.w + g.d.slice(g.leg).reduce((a, b) => a + b);
      if (g.mine && g.over) g.aim = mid(g.aim, strings, ease(max(.004, left() * .3)));
      const end = () => [[mix(3.2, (g.p[0] + g.aim[0]) / 2, .65) + g.wall, g.high, WALL], [mix(g.p[0], g.aim[0], (WALL - g.floor) / 9.15), 0, g.floor], g.aim][g.leg];
      while (g.w >= g.begun + g.d[g.leg]) {
        if (g.leg > 1 && g.mine && g.over) g.aim = strings;
        g.ball = end(); g.begun += g.d[g.leg];
        if (g.leg < 2) { g.p = g.ball; g.touch = [...g.p, g.begun]; start(g.leg + 1); }
        else { if (g.mine) g.hit = g.w; g.begun = g.w; g.tail = []; start(0); }
      }
      const d = g.d[g.leg], u = (g.w - g.begun) / d;
      g.ball = mid(g.p, end(), u); g.ball[1] += G * d * d / 2 * u * (1 - u);
      g.next = g.mine ? left() : 9;
    }
    g.dim = min(s.dark || 0, g.dim + dt); g.spot = P(...g.ball);
    g.tail = [...g.tail, [...g.spot, g.w]].filter(p => still || g.w - p[2] < TRAIL && s.k === 1);
    return g;
  };
  const pen = (pts, colour, width) => { if (pts) trace(pts); c.strokeStyle = colour; c.lineWidth = width; c.stroke(); };
  // It swings from the end of its grip.
  const racket = (s, g, v, night) => {
    const u = s.r > 100 ? 1.35 : .84, q = g.leg > 1 && g.next < .2 ? -g.next : g.w - g.hit, low = clamp((g.at[1] - s.y) / s.r + .3);
    const swing = q < -.065 ? -26 * ease(clamp((q + .2) / .135)) : q < .09 ? 400 * q : 36 * (1 - ease(clamp((q - .09) / .26)));
    const lit = 1 - .62 * night * (1 - 1 / (1 + g.ball[2] ** 2 * .3)), hoop = () => { c.beginPath(); c.ellipse(0, 0, 11, 14.5, 0, 0, TAU); }, hue = l => tone(l * lit, 1);
    spin(...g.at, g.side * (34 + 34 * low) + 16 * g.tip, u, u);
    c.translate(0, 54); c.rotate(-g.side * swing * RAD); c.translate(0, -54); c.scale(.4 + .6 * abs(g.side), 1);
    c.globalAlpha = v * g.in; c.save(); hoop(); c.clip();
    for (let i = -11; i < 12; i += 3.1) { pen([[i, -15], [i, 15]], hue(.42), .55); pen([[-12, i * 1.25], [12, i * 1.25]], hue(.42), .55); }
    c.restore(); hoop(); pen(0, hue(.92), 1.25);
    // One line round throat, shaft and grip, and the wrap.
    pen([[-6.2, 12], [-1.4, 24], [-1.4, 36], [-2.7, 37], [-2.7, 54], [2.7, 54], [2.7, 37], [1.4, 36], [1.4, 24], [6.2, 12]], hue(.92), 1.15);
    pen([[-3.9, 16.6], [3.9, 16.6]], hue(.7), .9);
    for (let y = 40; y < 53; y += 3.4) pen([[-2.7, y + 1.6], [2.7, y]], hue(.6), .8);
    c.restore();
  };
  const play = (s, t, v) => {
    const g = game(s, t), P = court(s), night = ease(clamp(g.dim * 1.3)), [bx, by, bz] = g.ball, scale = z => s.r * 1.4 / (4 + z), big = s.r > 100;
    // Outside the court the mouse is a mouse again.
    if (s.held && !g.over) s.link.style.cursor = '';
    const walls = room(P), wide = max(big ? 3.5 : 2.8, (34 / (4 + bz) - .4) * (big ? 1 : .7)), near = scale(bz), high = clamp(by / 3.4), [x, y, z, at] = g.touch, old = clamp((g.w - at) / .32);
    const shade = ([x, y], r, colour, a, flat = .36) => {
      spin(x, y, 0, r, r * flat);
      c.fillStyle = glow(c.createRadialGradient(0, 0, .1, 0, 0, 1), colour, a * v, 0); c.fillRect(-1, -1, 2, 2); c.restore();
    };
    c.save();
    if (night) { trace(walls); c.closePath(); c.fillStyle = rgba(NIGHT, .7 * night * v); c.fill(); pen([...walls, walls[0]], rgba(NIGHT, .6 * night * v), 2); }
    trace(walls); c.clip();
    const ellipse = (p, r, a) => { c.beginPath(); c.ellipse(...p, r, r * .36, 0, 0, TAU); pen(0, rgba(AMBER, a * v), 1.2); };
    // In the dark the ball is a lamp. Its shade is a small ring on the floor, which it meets as it bounces.
    if (night) { shade(P(bx, 0, bz), near * 1.8, AMBER, .3 * night * (1 - high)); shade(P(bx, by, WALL), s.r * .34, AMBER, .22 * night * clamp((bz - 4) / 5.5), 1); }
    ellipse(P(bx, 0, bz), near * (.1 + .16 * high), .5 * (1 - .7 * high));
    if (old < 1) { if (y) shade(P(x, y, z), 9, AMBER, (1 - old) ** 2, 1); else ellipse(P(x, 0, z), 4 + scale(z) * .55 * sqrt(old), .85 * (1 - old)); }
    c.restore();
    g.tail.forEach((p, i) => { if (i) pen([g.tail[i - 1], p], rgba(AMBER, .8 * (still ? .7 : 1 - (g.w - p[2]) / TRAIL) * v), 1.3); });
    if (g.in) racket(s, g, v, night);
    if (g.in && min(g.next, g.w - g.hit) < .12) { c.beginPath(); c.arc(...g.spot, 2 + wide, 0, TAU); c.fillStyle = rgba(DARK, .85 * v); c.fill(); }
    g.size = wide;
  };
  // Reduced motion: one frame, the ball on its way back.
  const frame = (s, t) => { if (!still) return t; if (!s.shot) { s.shot = 1; s.t0 = 0; for (let i = 0; i < 74; i++) game(s, i * 16); } return s.game.t; };
  SCENES.projects = Object.assign({}, was, {
    live: true,
    // Nothing is drawn on the front wall.
    make: s => was.make(s).slice(2),
    amber(s, t) {
      const g = game(s, frame(s, t)), real = s.mouse, at = g.spot;
      // For one drawing the engine's point is the ball.
      if (s.led && real) { s.mouse = at; queueMicrotask(s.back = () => { if (s.mouse === at) s.mouse = real; }); }
      return [...at, g.size || 3.5, 0, 0];
    },
    after(s, t) { const v = smooth(.8, 1, s.k); if (v) play(s, frame(s, t), v); }
  });
}
};
