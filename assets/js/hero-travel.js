/* Home's hidden picture for a mouse: The globe of dots. The place nearest the mouse turns to it and shows its route.
   hero-finds.js fetches it at the first hover and lends it the drawing tools in HERO. See docs/contracts/home.md. */
window.heroPictures.travel = function (HERO) {
'use strict';
const { AMBER, HOME, PALE, PLACES, RAD, SCENES, TAU, clamp, cx, dot, ease, land, light, LOOP, mix, onGlobe, onSphere, ring, smooth, still, turned } = HERO;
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
  // The arc of route(), higher once the trips have begun.
  const arc = (s, there, calm) => {
    const p = onSphere(HOME), q = onSphere(there), w = Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]));
    return f => { const lift = (1 + Math.sin(f * Math.PI) * mix(w * 0.085, Math.min(w, 1.5) * 0.17, calm)) / Math.sin(w); return turned(s, p.map((v, k) => (v * Math.sin((1 - f) * w) + q[k] * Math.sin(f * w)) * lift)); };
  };
  // How far along the point is, w seconds into a trip: out, a stop, and home.
  const gone = w => 1 - Math.pow(1 - clamp(w / 1.7), 2.2) - ease(clamp((w - 2.25) / 1.5));
  const trip = T => { const u = T - FIRST, n = Math.floor(u / EVERY), w = u - n * EVERY; return { n: n % 10, to: pick(n)[0], w, at: gone(w), tail: gone(Math.max(0, w - 0.55)), calm: smooth(FIRST, FIRST + 0.8, T) }; };
  // White hot on the way, amber at home.
  const burn = o => smooth(0, 0.12, o.at);
  const NAMES = 'Tokyo,Chengdu,Perth,Sydney,Guangzhou,Seoul,Paris,Düsseldorf,San Francisco,New York,Singapore'.split(',');
  // Led by a mouse: the nearest place comes to it and gets the route, which over open sea hangs on the mouse, loose.
  // a: how lit each is, u: how much is drawn, past 1 since the point met it. last: the last one met.
  const led = (s, t) => {
    const none = () => PLACES.map(() => 0);
    if (s.back) s.back();
    if (!s.globe || s.globe.t0 !== s.t0 && s.k < 0.08) s.globe = { see: [86, 14], v: [0, 0], t, loose: 0, night: 0, bend: [], tags: {}, a: none(), u: none() };
    const g = s.globe, dt = Math.min(50, t - g.t) / 1000;
    g.t0 = s.t0;
    if (dt <= 0) return g;
    g.t = t;
    if (s.mouse && s.held) { const m = [(s.mouse[0] - s.x) / s.r, (s.mouse[1] - s.y) / s.r], d = Math.max(1, Math.hypot(...m)); g.m = m.map(v => v / d); }
    const m = g.m;
    if (!m) return g;
    const seen = (c, [lon, lat]) => turned({ spin: -lon * RAD, tilt: lat * RAD }, onSphere(c)), gap = c => { const q = seen(c, g.see); return q[2] > 0.1 ? Math.hypot(q[0] - m[0], q[1] + m[1]) : 9; };
    const dark = ease(s.dark || 0), awake = s.held && s.k > 0.85 && s.idle < 1.3;
    if (awake) {
      let best, least = 0.35;
      PLACES.forEach((c, i) => { const e = gap(c) - (i === g.to ? 0.04 : 0); if (e < least) { least = e; best = i; } });
      g.wait = best === g.best ? g.wait + dt : 0;
      g.best = best;
      if (g.wait > 0.06) {
        if (best >= 0 && (!g.near || g.to !== best || s.idle > 0.25)) g.grab = m;
        if (best >= 0 && (!g.near || g.to !== best) && g.a[best] < 0.1) { g.u[best] = 0.75 * g.loose; if (g.loose) g.bend[best] = g.bend[10]; }
        g.near = best >= 0;
        if (g.near) g.to = best;
      }
    }
    const far = v => v * (0.35 + 0.65 * Math.abs(v)), c = PLACES[g.to];
    let view = [98 + far(m[0]) * 74, 10 - far(m[1]) * (m[1] < 0 ? 60 : 40)];
    if (g.near) {
      view = [...g.see];
      for (let i = 0; i < 5; i++) {
        const q = seen(c, view), z = Math.max(0.4, q[2]) * RAD;
        view[0] += (q[0] - g.grab[0]) / z;
        view[1] += (q[1] + g.grab[1]) / z;
      }
    }
    // At night Singapore comes to the middle, or as near as shows the last place too.
    g.night = dark && g.night + dt;
    const top = g.near && !dark ? 80 : 45, [, lon, lat] = g.last > 5 ? TRIPS[Math.max(7, g.last)] : [0, 113, 5], rest = [lon + 8 * Math.sin(g.night / 7), lat];
    [Math.max(10, Math.min(190, view[0])), Math.max(-35, Math.min(62, view[1]))].forEach((to, i) => {
      g.v[i] = Math.max(-top, Math.min(top, g.v[i] + (16 * (mix(to, rest[i], dark) - g.see[i]) - 8 * g.v[i]) * dt));
      g.see[i] += g.v[i] * dt;
    });
    g.loose = clamp(g.loose + (awake && !g.near ? dt / 0.25 : -dt / 0.2));
    const aim = g.near ? seen(c, g.see) : [m[0], -m[1], Math.sqrt(Math.max(0, 1 - m[0] * m[0] - m[1] * m[1]))];
    g.end = g.near && g.end ? g.end.map((v, i) => mix(v, aim[i], 1 - Math.exp(-dt / 0.05))) : aim;
    const met = g.near && !dark && gap(c) < 0.07;
    if (met) g.last = g.to;
    g.dt = dt;
    PLACES.forEach((c, i) => {
      g.a[i] = clamp(g.a[i] + (dark < 0.3 && i === g.to && g.near ? dt / 0.15 : -dt / 0.45));
      if (g.u[i] < 1) g.u[i] = Math.min(1, g.u[i] + dt / 0.65);
      else if (g.u[i] > 1 || i === g.to && met) g.u[i] += dt / 0.65;
    });
    return g;
  };
  // The raised arc of route i from home to q, as seen, kept to the globe at its edge. It bends up and outwards.
  const span = (s, g, i, q) => {
    const p = onGlobe(s, HOME), w = Math.max(0.01, Math.min(3.1, Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))))), nx = p[1] - q[1], ny = q[0] - p[0];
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
      const R = s.r, [meridians, parallels] = s.wires, g = s.led && led(s, t), [lon0, lat0] = g ? g.see : facing(age(s, t));
      s.spin = (-lon0 - (1 - ease(clamp((s.k - 0.4) / 0.6))) * 46) * RAD;
      s.tilt = lat0 * RAD;
      s.lines.forEach((f, i) => {
        const lon = (i + 0.5) * Math.PI / meridians, lat = (i - meridians - (parallels - 1) / 2) * Math.PI / (parallels + 1), l = Math.cos(lat);
        for (let k = 0; k < HERO.K; k++) {
          const a = k * TAU / HERO.K, c = Math.cos(a), n = Math.sin(a);
          const q = i === s.lines.length - 1 ? [c, -n, 1] : turned(s, i < meridians ? [c * Math.sin(lon), n, c * Math.cos(lon)] : [l * n, Math.sin(lat), l * c]);
          f.p[k * 2] = s.x + q[0] * R;
          f.p[k * 2 + 1] = s.y - q[1] * R;
          f.depth[k] = q[2];
        }
      });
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
        PLACES.forEach((c, i) => {
          const q = onGlobe(s, c), at = span(s, g, i, q), p = xy(q), near = smooth(0.08, 0.3, q[2]), a = g.a[i], u = ease(clamp(g.u[i])), e = clamp((g.u[i] - 1) / 1.4);
          if (near * day) stretch(at, 0, 1, 26, AMBER, () => 0.2 * near * day, 1.1);
          if (a) stretch(at, 0, u, 26, AMBER, () => 0.85 * a * day, 1.3);
          if (a && u < 1) stretch(at, Math.max(0, u - 0.4), u, 16, '255,226,176', f => f * a * day, 2.2);
          dot(...p, 2, near * mix(0.5, 1, Math.max(a, night)) * v);
          if (a) { dot(...p, 5, 0.28 * a * near * day * v); core(p, 2.4, a * near * smooth(0.9, 1, u)); }
          if (e) { ring(...p, 4 + 17 * e * (2 - e), (1 - e) * a * day * v); cx.lineWidth = 1.8; cx.stroke(); }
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
        // Names, each on the side clearest of the rim and of the marks: home and the place it met, and at night all that fit.
        if (R > 130 && g.m) {
          cx.font = '600 13px Display,Arial,sans-serif';
          cx.textAlign = 'center';
          cx.textBaseline = 'middle';
          const to = g.to, live = g.a[to] && g.u[to] > 1, at = live && span(s, g, to, onGlobe(s, PLACES[to])), some = (f, list) => list.map(k => xy(f(k)));
          const spots = [...PLACES, HOME].map(c => onGlobe(s, c)), marks = [[g.m[0], -g.m[1]], ...spots.filter(q => q[2] > night - 1)].map(xy);
          if (live) marks.push(...some(at, [0.9, 0.75]));
          (night > 0.5 ? [...new Set([10, g.last || 0, ...PLACES.keys()])] : live ? [to, 10] : [10]).forEach(i => {
            if (i > 9 && live) marks.push(...some(at, [0.1, 0.2, 0.3]));
            if (i > 9 && g.loose) marks.push(...some(span(s, g, 10, g.end), [0.1, 0.2, 0.3]));
            const p = xy(spots[i]), tag = g.tags[i] = g.tags[i] || {}, w = cx.measureText(NAMES[i]).width / 2;
            const [cost, side, x, y] = [[w + 14, 0], [-w - 14, 0], [0, -20], [0, 20]].map(([i, j], n) => {
              const x = p[0] + i, y = p[1] + j;
              return [Math.max(0, Math.hypot(Math.abs(x - s.x) + w, Math.abs(y - s.y) + 7) - R + 10) + marks.reduce((sum, [X, Y, W = 0]) => sum + (Math.abs(X - x) < w + W + 6 && Math.abs(Y - y) < 13 + 6 * night && 30), 0) - (tag.side === n && 9), n, x, y];
            }).sort((a, b) => a[0] - b[0])[0];
            if (tag.side !== side) Object.assign(tag, { side, a: 0 });
            const shown = cost < 6 && spots[i][2] > (i > 9 ? 0.4 : 0.2 * night);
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
        if (e) {
          ring(...p, (big ? 4 : 3) + (big ? 17 : 10) * e * (2 - e), (1 - e * e) * v);
          if (R > 100) { cx.lineWidth = 2; cx.stroke(); }
        }
        // The point and its tail.
        if (Math.abs(o.at - o.tail) > 0.002) stretch(at, o.tail, o.at, 16, '255,226,176', f => f, big ? 2.6 : 2);
        if (hot) light(...q, big ? 19 : 13, 0.5 * hot * (1 - 0.7 * smooth(1.3, 1.65, w) * (1 - smooth(2.3, 2.75, w))) * v);
        core(q, (big ? 4.3 : 3.2) * hot, hot);
      });
      // Home keeps a mark of its own while the point is away.
      dot(...xy(onGlobe(s, HOME)), big ? 2 : 1.6, v);
    }
  });
}
};
