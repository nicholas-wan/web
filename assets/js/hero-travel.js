/* Home's hidden picture for a mouse: The globe of dots. The nearest place lights up and shows its route.
   hero-finds.js fetches it at the first hover and lends it the drawing tools in HERO. See docs/contracts/home.md. */
window.heroPictures.travel = function (HERO) {
'use strict';
const { AMBER, HOME, PALE, PLACES, RAD, SCENES, TAU, angle, arc, clamp, cx, dot, ease, land, lean, light, LOOP, mix, onGlobe, onSphere, projectGlobe, ring, smooth, still, turned } = HERO;
// Keep moving: from the third second the amber point flies trip after trip from Singapore, and the globe turns to face each.
const was = SCENES.travel;
if (LOOP && !still) {
  // Coming back while it closes carries on from where it was.
  const begun = s => { if (s.t0 !== s.seen) { if (s.k < 0.08 || !s.from) s.from = s.t0; s.seen = s.t0; } return s.from; };
  const FIRST = 3, EVERY = 4.1;
  // Where to, and the longitude and latitude the globe faces: both ends on the near side, the route a little to one side. Each trip heads well away from the one before.
  const TRIPS = [[0, 104, 22], [2, 96, 0], [1, 114, 8], [3, 112, -14], [4, 96, 8], [6, 62, 12], [5, 106, 6], [7, 62, 12], [8, 156, 18], [9, 66, 54]];
  const pick = n => TRIPS[n % 10];
  const age = (s, t) => Math.max(0, t - (begun(s) || t)) / 1000;
  const facing = T => {
    const w = Math.max(0, T - FIRST) / EVERY, n = Math.floor(w), a = n ? pick(n - 1) : [0, 86 - 6 * (1 - Math.exp(-T / 2.6)), 14];
    return [1, 2].map(i => mix(a[i], pick(n)[i], smooth(0, 0.8, w - n)));
  };
  // How far along the point is, w seconds into a trip: out, a stop, and home.
  const gone = w => 1 - Math.pow(1 - clamp(w / 1.7), 2.2) - ease(clamp((w - 2.25) / 1.5));
  const trip = T => { const u = T - FIRST, n = Math.floor(u / EVERY), w = u - n * EVERY; return { n: n % 10, to: pick(n)[0], w, at: gone(w), tail: gone(Math.max(0, w - 0.55)), calm: smooth(FIRST, FIRST + 0.8, T) }; };
  // White hot on the way, amber at home.
  const burn = o => smooth(0, 0.12, o.at);
  const NAMES = 'Tokyo,Chengdu,Perth,Sydney,Guangzhou,Seoul,Paris,Düsseldorf,San Francisco,New York,Singapore'.split(',');
  const widths = [];
  // A landmark for each place, from its journal, as pen strokes on a grid 100 wide and 100 tall with the ground at 0.
  // ~ is a curve through the points, @ the same closed, w the same as water, which sways, and o a circle (centre, radius).
  // Then where its one light sits, and a size for the wide ones so that all ten weigh about the same.
  const SIGHTS = [
    // Japan: a torii, and the sun through it.
    ['-30,0 -26,74;30,0 26,74;-36,56 36,56;0,56 0,74;-46,86 -42,74 42,74 46,86;~-46,86 -24,81 0,80 24,81 46,86', 0, 30, 0.86],
    // Chengdu: a panda.
    ['~-27,54 -36,66 -31,78 -19,78 -12,67;~27,54 36,66 31,78 19,78 12,67;o0,38,31;@-9,50 -18,46 -21,36 -13,33 -7,41;@9,50 18,46 21,36 13,33 7,41;-4,27 4,27 0,22 -4,27;~-8,17 -4,14 0,18 4,14 8,17'],
    // Perth: a kangaroo.
    ['~-50,2 -36,5 -22,16 -14,34 -8,54 2,68 11,78 16,86;16,86 15,99 21,89 25,98 27,87;~27,87 36,83 43,77 38,72 29,73;~29,73 25,64 24,52 19,40 23,27;23,27 7,4 35,1;~-13,31 -5,15 7,4;~7,4 -14,5 -32,1 -50,2;24,57 33,50 31,44;o33,81,1', , , 0.86],
    // Sydney: the Opera House.
    ['-50,12 50,12;~-44,12 -41,26 -32,38 -20,45;~-20,45 -18,33 -20,22 -24,12;~-28,12 -22,34 -9,51 7,61;~7,61 9,44 7,27 1,12;~-5,12 4,40 18,63 36,77;~36,77 38,52 34,30 26,12;~50,12 49,26 42,35;~42,35 40,24 40,12;w-50,3 -38,6 -26,3 -14,6 -2,3 10,6 22,3 34,6 46,3', 15, 21, 0.86],
    // Guangzhou: the Canton Tower.
    ['~-16,0 -11,26 -7,50 -7,68 -11,84;~16,0 11,26 7,50 7,68 11,84;~-16,0 0,-3 16,0;~-16,0 -2,30 7,58 11,84;~-4,-2 6,28 8,56 4,82;~8,-2 11,26 2,56 -8,80;~16,0 4,30 -7,58 -11,84;@-11,84 0,81 11,86 0,89;0,89 0,100', 0, 100],
    // Seoul: the tower on Namsan.
    ['~-34,0 -20,9 -8,15 0,16 8,15 20,9 34,0;-8,16 -8,21 8,21 8,16;-4.5,21 -3.5,56;4.5,21 3.5,56;-9,56 9,56 15,62 15,72 -15,72 -15,62 -9,56;-15,67 15,67;-8,72 -4,81 4,81 8,72;-2,81 0,100 2,81', 0, 18.5],
    // Paris: the Eiffel Tower.
    ['~-32,0 -20,22 -10,50 -4,78 -2,92;~32,0 20,22 10,50 4,78 2,92;~-20,0 -13,13 0,18 13,13 20,0;-23,22 23,22;-12,50 12,50;-18,24 9,50;18,24 -9,50;-2,92 2,92;0,92 0,100', 0, 100],
    // Germany: Cologne Cathedral.
    ['-25,0 -25,52 -14,100 -4,52 0,62 4,52 14,100 25,52 25,0 -25,0;-25,52 -4,52;4,52 25,52;-5,0 -5,13 0,22 5,13 5,0;-14,12 -14,40;14,12 14,40;o0,38,4.5', 0, 38],
    // San Francisco: the Golden Gate Bridge.
    ['-50,28 50,28;-32,6 -32,84 -25,84 -25,6;25,6 25,84 32,84 32,6;-32,62 -25,62;25,62 32,62;~-50,40 -40,58 -28.5,84;~-28.5,84 -14,49 0,38 14,49 28.5,84;~28.5,84 40,58 50,40;-14,49 -14,28;14,49 14,28;w-50,2 -38,5 -26,2 -14,5 -2,2 10,5 22,2 34,5 46,2', -28.5, 89, 0.86],
    // New York: the Statue of Liberty, and her torch.
    ['-22,0 22,0;-13,0 -11,24 11,24 13,0;~-9,24 -9,44 -6,60 -12,84;~9,24 10,44 6,60;~6,60 14,50 9,42;~-8,42 0,36 9,42;o1,67,6;-3,72 -8,80;1,73 1,83;5,72 10,80;-16,84 -8,84 -10,91 -14,91 -16,84', -12, 96]
  ];
  // Its strokes as points with the length drawn so far at each, made when first wanted.
  const pens = i => SIGHTS[i].pens || (SIGHTS[i].pens = SIGHTS[i][0].split(';').map(d => {
    const kind = '~@ow'.includes(d[0]) && d[0], n = d.slice(kind ? 1 : 0).split(/[ ,]/).map(Number), p = [];
    if (kind === 'o') for (let k = 0; k <= 20; k++) p.push(n[0] + n[2] * Math.sin(k * TAU / 20), n[1] + n[2] * Math.cos(k * TAU / 20));
    else if (kind) {
      const m = n.length / 2, shut = kind === '@', at = j => { const k = shut ? (j % m + m) % m : Math.max(0, Math.min(m - 1, j)); return [n[k * 2], n[k * 2 + 1]]; };
      for (let j = 0; j < (shut ? m : m - 1); j++) {
        const [a, b, c, e] = [at(j - 1), at(j), at(j + 1), at(j + 2)];
        for (let k = 0; k < 6; k++) { const f = k / 6; [0, 1].forEach(z => p.push(0.5 * (2 * b[z] + (c[z] - a[z]) * f + (2 * a[z] - 5 * b[z] + 4 * c[z] - e[z]) * f * f + (3 * b[z] - a[z] - 3 * c[z] + e[z]) * f * f * f))); }
      }
      p.push(...at(shut ? 0 : m - 1));
    } else p.push(...n);
    const far = [0];
    for (let k = 2; k < p.length; k += 2) far.push(far[far.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
    return { p, far, sways: kind === 'w' };
  }));
  // Landmark i standing on (x, y), h tall. u: how much the pen has drawn. a: how lit it is.
  const sketch = (i, x, y, h, u, a, t, glow = 1) => {
    const all = pens(i), spot = SIGHTS[i], k = h / 100 * (spot[3] || 1), total = all.total || (all.total = all.reduce((sum, o) => sum + o.far[o.far.length - 1], 0));
    let before = 0;
    cx.lineCap = cx.lineJoin = 'round';
    cx.lineWidth = h > 50 ? 1.3 : 1.1;
    cx.strokeStyle = `rgba(${AMBER},${0.92 * a})`;
    cx.beginPath();
    all.forEach(({ p, far, sways }) => {
      const end = far[far.length - 1], reach = ease(clamp((u - 0.7 * before / total) / 0.3)) * end, X = x + (sways && 3 * k * Math.sin(t / 650));
      before += end;
      if (!reach) return;
      cx.moveTo(X + p[0] * k, y - p[1] * k);
      for (let j = 1; j < far.length; j++) {
        const f = far[j] <= reach ? 1 : (reach - far[j - 1]) / (far[j] - far[j - 1]);
        cx.lineTo(X + mix(p[j * 2 - 2], p[j * 2], f) * k, y - mix(p[j * 2 - 1], p[j * 2 + 1], f) * k);
        if (f < 1) break;
      }
    });
    cx.stroke();
    cx.lineCap = 'butt';
    // Its light rises into place as the pen lifts, and breathes.
    const on = smooth(0.82, 1, u) * a * glow;
    if (spot[2] == null || !on) return;
    const lx = x + spot[1] * k, ly = y - (spot[2] - 7 * (1 - smooth(0.82, 1, u))) * k;
    light(lx, ly, h * 0.2, (0.5 + 0.12 * Math.sin(t / 420)) * on);
    // Its core is smaller and lower than a place's, so it is not taken for one.
    cx.fillStyle = `rgba(255,240,212,${0.75 * on})`;
    cx.beginPath();
    cx.arc(lx, ly, h > 50 ? 1.1 : 0.9, 0, TAU);
    cx.fill();
  };
  // Landmark i stands by its place p: above it, or beside or below it where that keeps it on the globe, off its own
  // route (way) and off the other places. o remembers the side. On a change of side one fades as the other comes in,
  // so the drawing never slides across its place. night: how far the routes have gone out.
  // Lays its quiet ground, and returns its ground point, half width, height and the drawing to make.
  const sight = (s, o, i, p, way, u, a, t, night) => {
    // h: the height a full-size one has, less on a globe too small for it.
    const R = s.r, h = Math.min(R * 0.5, 34 + 28 * clamp((R * 0.36 - 34) / 28)), spot = SIGHTS[i], dt = Math.min(50, t - (o.t || t)) / 1000;
    // Its own half width and height.
    const far = spot.far || (spot.far = [0, 1].map(z => Math.max(...pens(i).map(({ p }) => Math.max(...p.filter((v, k) => k % 2 === z).map(Math.abs)))))), size = (spot[3] || 1) * h / 100;
    const w = far[0] * size + 3, H = far[1] * size;
    const on = c => [s.x + c[0] * R, s.y - c[1] * R], route = [0.5, 0.6, 0.7, 0.8, 0.86, 0.91, 0.95, 0.98].map(f => on(way(f)));
    const others = [...PLACES, HOME].filter((c, k) => k !== i).map(c => onGlobe(s, c)).filter(q => q[2] > 0).map(on);
    // Far enough from its place for the ring that spreads there on landing, closer on a small globe.
    const gap = Math.min(1, h / 34), sides = [[0, -16 * gap], [w + 11 * gap, H * 0.5], [-w - 11 * gap, H * 0.5], [0, H + 14 * gap]];
    // How far each corner of its box lies past the rim.
    const past = (x, y) => [[x - w, y - H], [x + w, y - H], [x - w, y], [x + w, y]].map(c => Math.hypot(c[0] - s.x, c[1] - s.y) - R);
    // The rim counts most, then another place in the box, then its own route through it, then another place near it, then the order of the sides. The side it has is kept unless another is clearly better.
    const cost = sides.map(([dx, dy], n) => {
      const x = p[0] + dx, y = p[1] + dy, held = m => c => Math.abs(c[0] - x) < w + m && c[1] > y - H - m && c[1] < y + m;
      return past(x, y).reduce((sum, d) => sum + 2 * Math.max(0, d + 4), 0) + 14 * (1 - night) * route.filter(held(3)).length + 26 * others.filter(held(3)).length + 12 * others.filter(held(14)).length + [0, 4, 4, 10][n] - (o.side === n && 10);
    });
    const side = cost.indexOf(Math.min(...cost));
    if (side !== o.side) { o.turn = o.side >= 0 ? 0 : 1; o.from = o.side; o.side = side; }
    o.turn = Math.min(1, o.turn + dt / 0.3);
    o.t = t;
    // Where it stands on side n. A corner that would touch the rim pulls it towards the middle, a little: never onto its place.
    const at = n => {
      const x = p[0] + sides[n][0], y = p[1] + sides[n][1], over = Math.min(6, Math.max(...past(x, y)) + 4), d = Math.hypot(x - s.x, y - H / 2 - s.y);
      return over > 0 && d ? [x - (x - s.x) / d * over, y - (y - H / 2 - s.y) / d * over] : [x, y];
    };
    const [x, y] = at(side);
    // Quiet ground behind it, so the land and the grid do not run through the drawing.
    cx.save();
    cx.translate(x, y - H / 2);
    cx.scale(w + 14, H / 2 + 14);
    const shade = cx.createRadialGradient(0, 0, 0.4, 0, 0, 1);
    shade.addColorStop(0, `rgba(3,11,30,${0.72 * a * o.turn * smooth(0, 0.3, u)})`);
    shade.addColorStop(1, 'rgba(3,11,30,0)');
    cx.fillStyle = shade;
    cx.fillRect(-1, -1, 2, 2);
    cx.restore();
    // The drawing itself waits for the routes and lights to go down first.
    return [x, y, w, H, () => {
      if (o.turn < 1) sketch(i, ...at(o.from), h, u, a * (1 - o.turn), t, 0);
      // Its light is lower at night, so it is not taken for another place. Hung below its place, a light at its top would sit under the place's own: one is enough.
      sketch(i, x, y, h, u, a * o.turn, t, (1 - 0.45 * night) * !(side === 3 && spot[2] > 84));
    }];
  };
  // A mouse steers the view. Over open sea the unfinished route follows the pointer.
  // a: how lit each is, u: how much is drawn, past 1 since the point met it. last: the last one met.
  const led = (s, t) => {
    const none = () => PLACES.map(() => 0);
    if (s.back) s.back();
    if (!s.globe || s.globe.t0 !== s.t0 && s.k < 0.08) s.globe = { see: [86, 14], t, dt: 0, back: 0, loose: 0, night: 0, wait: 0, bend: [], tags: {}, sights: {}, kept: [], a: none(), n: none(), u: none() };
    const g = s.globe, dt = Math.min(50, t - g.t) / 1000;
    g.t0 = s.t0;
    if (dt <= 0) return g;
    g.t = t;
    // Keep the light on the sphere. Steer with the original axes so that
    // moving north at the rim never adds a sideways turn, even at high tilt.
    if (s.mouse && s.held) {
      const x = (s.mouse[0] - s.x) / s.r, y = (s.mouse[1] - s.y) / s.r, d = Math.max(1, Math.hypot(x, y));
      g.m = [x / d, y / d];
      const far = v => v * (0.42 + 0.58 * Math.abs(v));
      const want = [98 + far(x) * 74, 10 - far(y) * (y < 0 ? 50 : 37)];
      // A drag turns the globe under the hand (s.swing), and the steering waits. Let go, it carries on from that view.
      if (s.grab?.on) g.turned = true;
      else {
        if (g.turned) s.swing = s.swing.map((v, i) => v + g.steer[i] - want[i]);
        g.turned = false;
        g.steer = want;
      }
      s.swing[1] = lean(g.steer[1] + s.swing[1]) - g.steer[1];
      // On the way to the caption the hand crosses the sea. There the globe goes back to the last city it met.
      g.rests = s.onTag && g.keep && (g.rests || t - g.keep.t < 1500);
      g.back += (!!g.rests - g.back) * (1 - Math.exp(-dt / 0.16));
      g.view = g.steer.map((v, i) => mix(v + s.swing[i], g.keep ? g.keep.view[i] : 0, g.back));
      if (g.keep) g.m = g.m.map((v, i) => mix(v, g.keep.m[i], g.back));
    }
    const m = g.m;
    if (!m) return g;
    const dark = ease(s.dark || 0), awake = s.held && s.k > 0.85 && s.idle < 1.3;
    // Ease into the preview and the existing night tour. During play the
    // pointer alone sets the camera, with no momentum on a reversal.
    g.night = dark && g.night + dt;
    const [, lon, lat] = g.last > 5 ? TRIPS[Math.max(7, g.last)] : [0, 113, 5];
    const rest = [lon + 8 * Math.sin(g.night / 7) + 360 * Math.round((g.see[0] - lon) / 360), lat];
    const reveal = smooth(0.25, 0.85, s.k);
    if (s.held) g.see = g.view.map((v, i) => mix(mix(i ? 14 : 86, v, reveal), rest[i], dark));
    const look = { spin: -g.see[0] * RAD, tilt: g.see[1] * RAD };
    // Highlight the route under the pointer without pulling the camera.
    // Keep a small preference for the current pin where cities are close, and for the one
    // about to be chosen: between Paris and Düsseldorf a hand's tremble swapped them every frame, and neither lit.
    if (awake) {
      let best, least = 0.16;
      PLACES.forEach((c, i) => {
        const q = onGlobe(look, c);
        if (q[2] <= 0.1) return;
        const e = Math.hypot(q[0] - m[0], q[1] + m[1]) - (g.near && i === g.to || i === g.best ? 0.03 : 0);
        if (e < least) { least = e; best = i; }
      });
      g.wait = best === g.best ? g.wait + dt : 0;
      g.best = best;
      if (g.wait > 0.06) {
        if (best >= 0 && (!g.near || g.to !== best) && g.a[best] + g.n[best] < 0.1) { g.u[best] = 0.75 * g.loose; if (g.loose) g.bend[best] = g.bend[10]; }
        g.near = best >= 0;
        if (g.near) g.to = best;
      }
    }
    g.loose = clamp(g.loose + (awake && !g.near ? dt / 0.25 : -dt / 0.2));
    const aim = g.near ? onGlobe(look, PLACES[g.to]) : [m[0], -m[1], Math.sqrt(Math.max(0, 1 - m[0] * m[0] - m[1] * m[1]))];
    g.end = g.near && g.end ? g.end.map((v, i) => mix(v, aim[i], 1 - Math.exp(-dt / 0.05))) : aim;
    const landed = g.near && g.best === g.to && g.wait > 0.12, met = landed && !dark;
    if (met) {
      g.last = g.to;
      if (!g.rests) g.keep = { t, m: g.m, view: g.view };
    }
    g.dt = dt;
    PLACES.forEach((c, i) => {
      g.a[i] = clamp(g.a[i] + (dark < 0.3 && i === g.to && g.near ? dt / 0.15 : -dt / 0.45));
      // n: how far the night holds the landmark of the place the hand rests on.
      g.n[i] = clamp(g.n[i] + (dark && i === g.to && g.near ? dt : -dt) / 0.4);
      if (g.u[i] < 1) g.u[i] = Math.min(1, g.u[i] + dt / 0.65);
      else if (g.u[i] > 1 || i === g.to && landed) g.u[i] = Math.min(9, g.u[i] + dt / 0.65);
    });
    return g;
  };
  // The raised arc of route i from home to q, as seen, kept to the globe at its edge. It bends up and outwards.
  const span = (s, g, i, q) => {
    const p = onGlobe(s, HOME), w = Math.max(0.01, Math.min(3.1, angle(p, q))), nx = p[1] - q[1], ny = q[0] - p[0];
    const side = nx * (p[0] + q[0]) + ny * (p[1] + q[1] + 1.2), was = g.bend[i] || 0, want = Math.abs(side) < 0.35 && was ? Math.sign(was) : Math.sign(side);
    g.bend[i] = was ? was + (want - was) * (1 - Math.exp(-g.dt / 0.12)) : want;
    const bow = g.bend[i] * 0.24 * Math.min(1, w);
    return f => {
      const up = Math.sin(f * Math.PI), lift = (1 + up * Math.min(w, 1.5) * 0.1) / Math.sin(w), at = p.map((v, k) => (v * Math.sin((1 - f) * w) + q[k] * Math.sin(f * w)) * lift + up * bow * [nx, ny, 0][k]), h = Math.hypot(at[0], at[1]), k = h > 0.9 ? (0.9 + 0.14 * (1 - Math.exp((0.9 - h) / 0.14))) / h : 1;
      return [at[0] * k, at[1] * k, at[2]];
    };
  };
  SCENES.travel = Object.assign({}, was, {
    live: true,
    tick(s, t) {
      const g = s.led && led(s, t), [lon0, lat0] = g ? g.see : facing(age(s, t));
      s.spin = (-lon0 - (1 - ease(clamp((s.k - 0.4) / 0.6))) * 46) * RAD;
      s.tilt = lat0 * RAD;
      projectGlobe(s);
    },
    amber(s, t) {
      const T = age(s, t), rest = was.amber(s);
      if (s.led) {
        const g = led(s, t), q = onGlobe(s, g.near ? PLACES[g.to] : HOME), real = s.mouse, at = g.m && g.m.map((v, i) => [s.x, s.y][i] + v * s.r);
        // For this one drawing the engine's point is kept to the globe.
        if (real && at) {
          s.mouse = at;
          queueMicrotask(s.back = () => { if (s.mouse === at) s.mouse = real; });
        }
        return [s.x + q[0] * s.r, s.y - q[1] * s.r, 4, 0.4 * ease(s.dark || 0)];
      }
      if (T < FIRST) return rest;
      const o = trip(T), g = arc(s, PLACES[o.to], o.calm)(o.at);
      return [s.x + g[0] * s.r, s.y - g[1] * s.r, rest[2] * (1 + 0.45 * burn(o)), 0.7 * burn(o)];
    },
    after(s, t) {
      const T = age(s, t), t0 = s.t0, R = s.r, big = R > 60;
      // From the first trip on, only its land and the ring round home.
      s.t0 = T < FIRST && !s.led ? begun(s) : t - 1000;
      was.after(s, t);
      s.t0 = t0;
      const v = smooth(0.74, 0.97, s.k);
      if (s.caption && (!s.led || !v) && s.tag.lastElementChild.textContent !== s.caption) s.tag.lastElementChild.textContent = s.caption;
      if (T < FIRST && !s.led || !v) return;
      const xy = g => [s.x + g[0] * R, s.y - g[1] * R];
      const core = (p, r, a) => { cx.fillStyle = `rgba(255,240,212,${a * v})`; cx.beginPath(); cx.arc(p[0], p[1], r, 0, TAU); cx.fill(); };
      const stretch = (at, a, b, n, colour, strength, width) => {
        cx.lineWidth = width;
        let from = xy(at(a)), last = -1;
        for (let i = 1; i <= n; i++) {
          const g = at(mix(a, b, i / n)), p = xy(g), k = Math.round(strength(i / n) * (g[2] < 0 && Math.hypot(g[0], g[1]) < 1 ? 0.5 : 1) * v * 25) / 25;
          if (k !== last) { if (last > 0) cx.stroke(); cx.strokeStyle = `rgba(${colour},${k})`; cx.beginPath(); cx.moveTo(...from); last = k; }
          if (k) cx.lineTo(...p);
          from = p;
        }
        if (last > 0) cx.stroke();
      };
      // Land near the destination brightens.
      const brighten = (place, warm) => {
        const q = onSphere(PLACES[place]);
        cx.fillStyle = `rgb(${PALE})`;
        land.forEach((l, i) => {
          const c = l.reduce((a, b, k) => a + b * q[k], 0);
          if (c < 0.9 || R <= 100 && i % 2) return;
          const g = turned(s, l), p = xy(g);
          cx.globalAlpha = g[2] > 0.02 && warm * smooth(0.9, 0.98, c);
          cx.fillRect(p[0] - 0.7, p[1] - 0.7, 1.4, 1.4);
        });
        cx.globalAlpha = 1;
      };
      if (s.led) {
        const g = led(s, t), dark = s.dark || 0, night = ease(dark), day = 1 - night, h = xy(onGlobe(s, HOME)), f = dark < g.dark && Math.sin(Math.PI * dark);
        PLACES.forEach((c, i) => { if (g.a[i] && day) brighten(i, 0.75 * g.a[i] * smooth(0.4, 1, g.u[i]) * day * v); });
        // Night comes from the right, and leaves a thin edge of day.
        if (dark) for (let i = 0; i < 6; i++) {
          const c = Math.cos(Math.PI * clamp(night * 1.2 - 0.05 * i) * 0.95), a = Math.PI / 2 - 0.3;
          cx.fillStyle = `rgba(3,11,30,${0.155 * v})`;
          cx.beginPath();
          cx.arc(s.x, s.y, R + 1, a - Math.PI, a);
          cx.ellipse(s.x, s.y, Math.abs(c) * (R + 1), R + 1, -0.3, Math.PI / 2, -Math.PI / 2, c > 0);
          cx.fill();
        }
        const stood = [], ways = PLACES.map((c, i) => { const q = onGlobe(s, c); return [xy(q), span(s, g, i, q), q]; });
        // Once the route has met a place, its landmark draws itself there, and goes as the route does. One seen in the last few seconds comes back quickly.
        // At night the one the hand rests on stays, lower, so it can be looked at. Night's hold (n) comes up as the day's goes, with no dip between.
        PLACES.forEach((c, i) => {
          const [p, way, [, , depth]] = ways[i], drawn = clamp((g.u[i] - 1) * 0.65 / (t - g.kept[i] < 6000 ? 0.2 : 0.6));
          // Never on a place that has turned out of sight.
          const lit = Math.max(g.a[i] * day, 0.7 * g.n[i]) * smooth(0.02, 0.14, depth) * v;
          if (lit && drawn === 1) g.kept[i] = t;
          if (lit && drawn) stood[i] = sight(s, g.sights[i] = g.sights[i] || {}, i, p, way, drawn, lit, t, night);
          else delete g.sights[i];
        });
        PLACES.forEach((c, i) => {
          const [p, at, q] = ways[i], near = smooth(0.08, 0.3, q[2]), a = g.a[i], u = ease(clamp(g.u[i])), e = clamp((g.u[i] - 1) / 1.4);
          if (near * day) stretch(at, 0, 1, 26, AMBER, () => 0.2 * near * day, 1.1);
          if (a) stretch(at, 0, u, 26, AMBER, () => 0.85 * a * day, 1.3);
          if (a && u < 1) stretch(at, Math.max(0, u - 0.4), u, 16, '255,226,176', f => f * a * day, 2.2);
          dot(...p, 2, near * mix(0.5, 1, Math.max(a, night)) * v);
          if (a) { dot(...p, 5, 0.28 * a * near * day * v); core(p, 2.4, a * near * smooth(0.9, 1, u)); }
          if (e) ring(...p, 4 + 17 * e * (2 - e), (1 - e) * a * day * v, 1.8);
          // At night each is a small town.
          const lamp = night * near * (0.88 + 0.12 * Math.sin(t / 700 + i * 2.4)) * v;
          if (!lamp) return;
          light(...p, 15, 0.6 * lamp);
          core(p, 1.7, lamp);
          for (let k = 1; k < 8; k++) cx.fillRect(p[0] + (2 + 0.7 * k) * Math.cos(k * 2.4 + i), p[1] + (2 + 0.6 * k) * Math.sin(k * 2.4 + i), 1, 1);
        });
        if (g.loose && g.end) {
          cx.setLineDash([5, 5]);
          cx.lineDashOffset = -t / 45;
          stretch(span(s, g, 10, g.end), 0, 1, 26, AMBER, () => 0.7 * g.loose * day, 1);
          cx.setLineDash([]);
        }
        stood.forEach(o => o[4]());
        // Names, each on the side clearest of the rim and of the marks: home and the place it met, and at night all that fit.
        if (R <= 130 && s.tag) {
          // The caption already has room for the longest name. Keep its hit area fixed.
          const label = s.tag.lastElementChild;
          if (!s.caption) {
            s.caption = label.textContent;
            s.tag.style.width = s.box.w + 'px';
          }
          const name = stood[g.to] ? NAMES[g.to] : s.caption;
          if (name !== label.textContent) label.textContent = name;
        } else if (R > 130 && g.m) {
          cx.font = '600 13px Display,Arial,sans-serif';
          cx.textAlign = 'center';
          cx.textBaseline = 'middle';
          const to = g.to, live = g.a[to] && g.u[to] > 1, at = live && span(s, g, to, onGlobe(s, PLACES[to])), some = (f, list) => list.map(k => xy(f(k)));
          const spots = [...PLACES, HOME].map(c => onGlobe(s, c)), marks = [[g.m[0], -g.m[1]], ...spots.filter(q => q[2] > night - 1)].map(xy);
          if (live) marks.push(...some(at, [0.9, 0.75]));
          stood.forEach(([x, y, w, h]) => { for (let row = y - h + 6; row < y - 6; row += 12) marks.push([x, row, w, 1]); });
          (night > 0.5 ? [...new Set([10, g.last || 0, ...PLACES.keys()])] : live ? [to, 10] : [10]).forEach(i => {
            if (i > 9 && live) marks.push(...some(at, [0.1, 0.2, 0.3]));
            if (i > 9 && g.loose) marks.push(...some(span(s, g, 10, g.end), [0.1, 0.2, 0.3]));
            const p = xy(spots[i]), tag = g.tags[i] = g.tags[i] || {}, w = widths[i] ??= cx.measureText(NAMES[i]).width / 2;
            // By a landmark the name may also sit over it, under it or at either side of it. A landmark's rows keep their day margin at night.
            const by = stood[i], round = [[w + 14, 0], [-w - 14, 0], [0, -20], [0, 20]];
            if (by) [[0, -by[3] - 11], [0, 12], [by[2] + w + 8, -by[3] / 2], [-by[2] - w - 8, -by[3] / 2]].forEach(([x, y]) => round.push([by[0] + x - p[0], by[1] + y - p[1]]));
            const [cost, side, x, y] = round.map(([i, j], n) => {
              const x = p[0] + i, y = p[1] + j;
              return [Math.max(0, Math.hypot(Math.abs(x - s.x) + w, Math.abs(y - s.y) + 7) - R + 10) + marks.reduce((sum, [X, Y, W = 0, own]) => sum + (Math.abs(X - x) < w + W + 6 && Math.abs(Y - y) < 13 + (!own && 6 * night) && 30), 0) - (tag.side === n && 9), n, x, y];
            }).sort((a, b) => a[0] - b[0])[0];
            if (tag.side !== side) Object.assign(tag, { side, a: 0 });
            const shown = cost < 6 && spots[i][2] > (i > 9 ? 0.4 : stood[i] ? 0.02 : 0.2 * night);
            tag.a = clamp(tag.a + (shown ? g.dt : -g.dt) / 0.25);
            cx.fillStyle = `rgba(${PALE},${tag.a * (i > 9 ? mix(0.6, 0.5, night) : Math.max(0.5 * smooth(0.5, 1, night), i === to && g.a[i] * day)) * v})`;
            cx.fillText(NAMES[i], x, y);
            if (shown) marks.push([x, y, w]);
          });
        }
        dot(...h, 2, v);
        if (night) light(...h, 13, 0.4 * night * v);
        // The mouse glows, and flares as the lights come back.
        if (g.m) light(s.x + g.m[0] * R, s.y + g.m[1] * R, 26 + 30 * f, (0.42 * day + 0.3 * f) * ease(s.hold || 0) * v);
        g.dark = dark;
        return;
      }
      const o = trip(T), { n, w, calm } = o, hot = burn(o);
      brighten(o.to, 0.75 * smooth(0.4, 1.4, w) * (1 - smooth(2.5, 3.7, w)) * v);
      // Unused routes stay faint. The next one brightens as the point comes home.
      const back = smooth(2.5, 3.4, w), off = 1 - smooth(3.65, EVERY, w);
      TRIPS.forEach(([i], j) => {
        const at = arc(s, PLACES[i], calm), mine = j === n, g = at(1), p = xy(g);
        // A route is gone before its far end reaches the horizon, so none hooks round the edge.
        const near = mix(1, mine ? 1 : smooth(0.16, 0.42, g[2]), calm);
        const level = 0.2 + 0.25 * (mine ? off : j === (n + 1) % 10 && back) + (mine && 0.35 * hot);
        if (near) stretch(at, 0, 1, 26, AMBER, () => mix(0.8, level, calm) * near, 1.1);
        dot(...p, big ? 2 : 1.6, (g[2] > 0.02 ? 1 : 0.7) * near * mix(1, Math.min(1, 0.25 + level), calm) * v);
        // Where it has been stays lit until all ten are done.
        const lit = near * (j < n || mine && smooth(1.3, 1.7, w)) * (n < 9 || 1 - smooth(2.9, EVERY, w));
        dot(...p, big ? 5 : 3.8, 0.28 * lit * v);
        core(p, big ? 2.2 : 1.8, lit);
        if (!mine) return;
        // Landed: the glow goes, and one ring spreads.
        const e = clamp((w - 1.3) / 1.2), q = xy(at(o.at));
        if (e) ring(...p, (big ? 4 : 3) + (big ? 17 : 10) * e * (2 - e), (1 - e * e) * v, R > 100 ? 2 : 1);
        // The point and its tail.
        if (Math.abs(o.at - o.tail) > 0.002) stretch(at, o.tail, o.at, 16, '255,226,176', f => f, big ? 2.6 : 2);
        if (hot) light(...q, big ? 19 : 13, 0.5 * hot * (1 - 0.7 * smooth(1.3, 1.65, w) * (1 - smooth(2.3, 2.75, w))) * v);
        core(q, (big ? 4.3 : 3.2) * hot, hot);
      });
      // Landed: the place's landmark draws itself, and goes as the point turns for home.
      const drawn = clamp((w - 1.5) / 0.85), stays = (1 - smooth(2.9, 3.6, w)) * v, way = arc(s, PLACES[o.to], calm);
      if (drawn && stays) sight(s, s.sight = s.sight && s.sight.i === o.to ? s.sight : { i: o.to }, o.to, xy(way(1)), way, drawn, stays, t, 0)[4]();
      // Home keeps a mark of its own while the point is away.
      dot(...xy(onGlobe(s, HOME)), big ? 2 : 1.6, v);
    }
  });
}
};
