/* Home's hidden picture: A control room. Move or tap over the wall of screens and your light reads them, until one row turns amber.
   hero-finds.js fetches it at the first hover or tap and lends it the drawing tools in HERO. See docs/contracts/home.md. */
window.heroPictures.work = function (HERO) {
'use strict';
const { AMBER, DARK, PALE, SCENES, TAU, clamp, dot, ease, light, LOOP, mix, polygon, ring, smooth, still, trace } = HERO;
let cx;
const { sin, cos, min, max, abs, PI, floor, ceil, hypot } = Math;
const HELD = 5.8, AGAIN = 0.6, OUT = 0.26, HALF = 0.93, LOW = 0.66, HIGH = -0.74, RULE = -0.5, LINE = 0.565;
// A query's words and times.
const ASK = [['WHERE NOT baseline', 0.9, 1.2, 1.36, 1.95], ['WHERE hosts == 1', 2, 2.3, 2.3, 2.75]], REPLY = 'verdict: threat';
// Which query drops each row; 0 stays.
const MANY = [2, 1, 1, 2, 1, 2, 0, 1, 1, 1], FEW = [2, 2, 0, 1, 1];
// The screen, turned and seen from a little above. u across, v down, z out of the glass, in radii.
const YAW = 0.5, PITCHED = 0.2, FAR = 3.4, BACKS = [[-0.55, -0.2], [-1.1, -0.4]];
let yaw = YAW, pitch = PITCHED;
const glass = (s, u, v, z = 0) => {
  const x = u * cos(yaw) - z * sin(yaw), deep = z * cos(yaw) + u * sin(yaw), d = FAR / (FAR - deep * cos(pitch) - v * sin(pitch));
  return [s.x + s.r * (x - 0.05) * d, s.y + s.r * (v * cos(pitch) + deep * sin(pitch) * 0.9 + 0.05) * d];
};
const chance = n => { const q = sin(n * 127.1 + 3.7) * 43758.5453; return q - floor(q); };
// An entry: each dash's start, end and brightness. Time and host in columns, then the message.
// wide: 2 on a phone's wall, for half as many dashes of twice the length.
const entry = (n, wide = 1) => {
  const out = [[-0.74, -0.6, 0.5], [-0.55, -0.42, 0.7]];
  for (let u = -0.34, i = 0; i < (2 + 3 * chance(n * 5)) / wide && u < 0.7; i++) { const e = min(0.74, u + (0.08 + 0.24 * chance(n * 11 + i)) * wide); out.push([u, e, 0.55 + 0.45 * chance(n * 7 + i * 5)]); u = e + 0.045; }
  return out;
};
// The one that does not belong: one long run of code.
const STRANGE = [[-0.74, -0.6, 0.6], [-0.55, -0.42, 0.8], ...Array.from({ length: 13 }, (_, i) => [-0.34 + i * 0.074, -0.284 + i * 0.074, 0.95])];
const rowAt = (s, j) => RULE + 0.03 + (0.45 - RULE) * (j + 0.5) / s.drops.length;
function query(s, T) {
  if (!LOOP || still) T = min(T, 4.2);
  const long = HELD + AGAIN, n = max(0, floor((T - HELD) / long) + 1), w = n ? T - HELD - (n - 1) * long : 9, q = n ? w - AGAIN : T;
  const many = s.drops.length, own = rowAt(s, s.odd), ways = [[0.5, RULE + 0.02], [RULE + 0.02, own]], run = q - 3.3;
  const [up, down] = ASK.map(([, , , a, b]) => (1 - cos(PI * clamp((q - a) / (b - a)))) / 2);
  const since = (d, y) => q - mix(ASK[d][3], ASK[d][4], Math.acos(1 - 2 * (y - ways[d][0]) / (ways[d][1] - ways[d][0])) / PI);
  const rows = s.drops.map((d, j) => ({ in: clamp((w - 0.75 - 0.5 * j / many) / 0.3), out: d ? since(d - 1, rowAt(s, j)) : -1 }));
  const left = (rows.reduce((a, r) => a + (r === rows[s.odd] ? 0 : r.in * (1 - clamp(r.out / 0.14))), 0)) / (many - 1), ask = w < 0.5 || run > 0.3 ? 2 : q < ASK[1][1] ? 0 : 1, line = mix(mix(...ways[0], up), own, down), back = 1 - ease(clamp((w - 0.85) / 0.35));
  return {
    T, n, rows, run, ask, left, line,
    warm: max(clamp((q - 2.79) / 0.16), 1 - smooth(0.7, 0.8, w)), get alarm() { return this.warm; }, lift: max(ease(clamp((q - 2.96) / 0.4)), 1 - ease(clamp(w / 0.45))),
    beam: max(...[up, down].map(u => clamp(min(u, 1 - u) * 12))), down: down > 0,
    count: Math.round(1 + 2399 * left * left),
    typed: ask < 2 ? clamp((q - ASK[ask][1]) / (ASK[ask][2] - ASK[ask][1])) : w < 0.5 ? 1 - clamp((w - 0.05) / 0.3) : clamp((run - 0.35) / 0.35),
    x: mix(-HALF, -0.83, max(ease(clamp((q - 2.72) / 0.23)), back)), y: mix(line, own, back),
    read: w < 1 ? 1 : ease(clamp(run / 0.55)), at: max(ease(clamp(run / 0.55)), 1 - ease(clamp((w - 0.35) / 0.5))), wiped: w < 0.9,
    trip: ease(clamp((q - 4.2) / 0.75)) * (1 - ease(clamp((q - 5.25) / 0.55))),
    flow: 8 * (n + ease(clamp((q + 0.3) / 3.2)))
  };
}
// Led by a mouse or a finger: a control room. Fifteen screens (six on a phone) curve round the visitor, whose light sweeps them. One entry, on any
// row of any screen, is the threat: its screen flies to the front and the rest go out in a wave. There the hunt goes
// on: earlier entries from the same host come in from other screens, a chain forms and a signal runs along it.
// Holding still puts the lights out.
const size = s => max(3.6, s.r * 0.032), LENS = 0.7, TOP = -0.6, FLOOR = 0.86;
// After the find, in seconds: the entry is marked, three more come in, the signal runs, the verdict.
const LOCK = 0.8, PIVOT = 1.2, RUN = 2.95, SEAL = 3.45, SENT = 5.2, END = 2.7, RAIL = -0.93, SLOT = 0.058;
// What a hunt sets out to answer.
const ASKS = ['lateral movement?', 'credential access?', 'data exfiltration?', 'privilege escalation?', 'C2 beaconing?'];
const any = list => list[floor(Math.random() * list.length)], shuffled = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
// What each screen shows over its rows: 0 nothing, 1 bars, 2 heat, 3 a trace.
const WALL = [0, 1, 2, 0, 3, 2, 0, 3, 1, 0, 0, 3, 1, 0, 2];
// A phone's wall is small: three screens by two, with four thick rows each, that stand still until something is found.
// bold: how much coarser everything on a screen is drawn. turn and rise: the angle and height from one screen to the next.
let bold = 1, KIND = WALL, cols = 5, lanes = 3, turn = 0.3927, rise = 0.42, wide = 0.182, high = 0.19, cache = [];
function lay(small) {
  [bold, KIND, cols, lanes, turn, rise, wide, high] = small ? [2, [3, 0, 0, 0, 0, 1], 3, 2, 0.6, 0.61, 0.3, 0.29] : [1, WALL, 5, 3, 0.3927, 0.42, 0.182, 0.19];
  cache = KIND.map(() => []);
}
// A screen's place, counted from the middle of the wall.
const across = i => i % cols - (cols - 1) / 2, lane = i => floor(i / cols) - (lanes - 1) / 2, outer = i => i % cols % (cols - 1) === 0;
// Every screen's place just now. P puts (across, down, out of the glass) on the page.
function wall(s, flat) {
  const m = s.m, [ex, ey] = [0.06 * m.lean[0], 0.05 * m.lean[1]];
  return KIND.map((kind, i) => {
    const c = across(i), row = lane(i), own = !flat && !m.clean && i === m.hot, F = own ? m.fly : 0, far = hypot(c - across(m.hot), row - lane(m.hot));
    const from = !flat && m.chain && m.chain.find(c => c.from === i), call = from ? from.call : 0, out = !flat && m.decoys.find(d => d.i === i && d.clear);
    const wave = clamp((m.since - 0.12 - 0.13 * far) / 0.3), again = clamp((m.end - 0.25 - 0.13 * far) / 0.35), gone = m.found && !own && !flat ? wave * (1 - again) * (1 - 0.75 * call) : 0;
    const L = flat ? 0 : m.lit[i] * (1 - F), R = 1 - 0.09 * L + 0.14 * ease(gone), a = c * turn, dx = clamp((m.at[0] - s.x) / s.r - LENS * Math.tan(a) + 0.5) - 0.5, dy = clamp((m.at[1] - s.y) / s.r + 0.08 - LENS * row * rise / cos(a) + 0.5) - 0.5;
    const yaw = mix(a - 0.8 * L * dx, -0.12 * m.lean[0], F) - 0.7 * sin(PI * clamp(F)) * Math.sign(c), tip = mix(0.7 * L * dy, -0.05 + 0.08 * m.lean[1], F);
    const Z = R * cos(a), near = 1 / mix(1 / Z, 4, F), C = [ex * F + mix(R * sin(a) / Z, 0, F) * near, ey * F + mix(row * rise / Z, 0.08, F) * near, near], hw = mix(wide, front(s), F), hh = mix(high, 0.19, F), [sy, cy, sp, cp] = [sin(yaw), cos(yaw), sin(tip), cos(tip)];
    const P = (u, v, z = 0) => {
      u *= hw; v *= hh;
      const d = LENS / (C[2] - u * sy + v * cy * sp - z * cy * cp);
      return [s.x + s.r * (C[0] + u * cy + v * sy * sp - z * sy * cp - ex) * d, s.y + s.r * ((C[1] + v * cp + z * sp - ey) * d - 0.08)];
    };
    const on = clamp((m.up - 0.12 * hypot(c, row)) / 0.3), flash = sin(PI * wave) + sin(PI * again) * 0.6, off = out ? smooth(0.1, 0.6, m.T - out.clear) * (1 - smooth(END - 0.5, END, m.end)) : 0;
    return { i, row, kind, own, F, P, L, call, z: C[2] - own * F, mid: P(0, 0), hush: gone, b: on * (1 - 0.4 * m.clean * sin(PI * clamp(m.end / END))) * mix(1, 0.42, off) * ((own ? mix(mix(0.36, 1, L), 0.8, F) : max(0.8 * call, mix(0.36, 1, L * (1 - 0.8 * off)) * (1 - gone) + (m.found ? 0.5 * flash : 0)))) };
  });
}
// The page's rings straighten into frames, each inside the next: the middle screen, its column, then ever more of the
// wall. The screens come up behind them.
const REACH = [0.2, 0.5, 0.5, 1, 1.5, 1.85, 2.2, 2.5, 2.54];
function frame(all, i) {
  const x = REACH[i] * cols / 5, e = 1 + 0.02 * i, edge = (row, v) => Array.from({ length: cols }, (_, i) => i).flatMap(i => {
    const c = across(i), ends = [-1, 1].map(k => (k * min(x, i % (cols - 1) === 0 && c * k > 0 ? 3 : c * k + 0.5) - c) * 2);
    return abs(c) < x + 0.5 && ends[1] > ends[0] ? ends.map(u => all[row * cols + i].P(u, v)) : [];
  });
  // With two rows the first two frames lie across the gap between them.
  if (i < 2) return lanes === 2 ? [...edge(0, 0.2 - i), ...edge(1, i - 0.2).reverse()] : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => all[7].P(u * x * 2, v * x * 2));
  return [...edge(0, -e), ...edge(lanes - 1, e).reverse()];
}
// Half the width of the screen at the front. On a phone its words need more of the picture.
const front = () => bold > 1 ? 0.3 : 0.262;
const rim = (P, z) => [P(-1, -1, z), P(1, -1, z), P(1, 1, z), P(-1, 1, z)];
// A screen has this many rows. They make room for a chart as it flies. Then its pitch, and where its row j is.
const rows = () => bold > 1 ? 4 : 9, crown = (m, i) => i === m.hot ? mix(TOP, -0.26, m.fly) : TOP, step = (s, m, i) => (FLOOR - crown(m, i)) / rows(s), height = (s, m, i, j) => crown(m, i) + (j - m.pos[i]) * step(s, m, i);
// Rows scroll indefinitely. Keep only a little more than one screenful per
// panel, shared by both brightness passes, reflections and the linked entries.
const dashes = (i, j) => {
  const list = cache[i], k = j & 15;
  if (list[k]?.j !== j) list[k] = { j, data: entry(j * 17 + 1000 * i, bold).map(([a, e, b]) => [a * 1.16, e * 1.16, b]) };
  return list[k].data;
};
// The block a linked entry sits on: at the outer end of its row, which the screen at the front never covers.
const link = (i, j) => { const d = dashes(i, j); return d[i % cols ? d.length - 1 : 1]; };
function hunt(s, t) {
  const to = s.mouse || [s.x, s.y], apart = (p, q) => hypot(p[0] - q[0], p[1] - q[1]) / s.r, fresh = n => ({ n, hot: -1, glow: 0, found: 0, since: 0, hunt: 0, idle: 0, end: 0, alarm: 0, fly: 0, chain: null, decoys: [], clean: 0, done: 0 });
  if (!s.m || s.k < 0.05) s.m = { t, T: 2, up: 0, at: to, pool: 1, go: 0, dark: 0, lean: [0, 0], lit: KIND.map(() => 0), pos: KIND.map((_, i) => bold > 1 ? floor(9 * chance(i)) : 9 * chance(i)), asks: shuffled(ASKS), new: 0, ...fresh(0) };
  const m = s.m, dt = min(0.12, (t - m.t) / 1000), wake = s.dark < m.dark, rest = s.dark > 0.12 && !wake, open = s.held && s.k === 1, go = (k, to, secs) => { m[k] += max(-dt / secs, min(dt / secs, to - m[k])); };
  m.t = t;
  m.T += dt;
  // The first 1.3 seconds of stillness start once all the leads can be seen.
  if ((!m.n || s.goal) && !m.found && (m.hot < 0 || m.T - m.born < 1)) s.idle = 0;
  // A tap leaves no hand on the wall, so the lights also wait for the chain, and for the way back to the next hunt.
  if (s.goal && m.found) s.idle = m.end ? 0 : m.since < SEAL ? min(s.idle, 0.5) : s.idle;
  m.dark = s.dark;
  m.up = s.k > 0.7 ? m.up + dt : 0;
  m.lean = m.lean.map((a, i) => a + ((to[i] - [s.x, s.y][i]) / s.r * s.hold * (1 - ease(s.dark)) - a) * (1 - Math.exp(-dt / 0.22)));
  // A screen that hides something stops scrolling.
  if (bold < 2) KIND.forEach((_, i) => { if (i !== m.hot && !(m.found ? m.chain && m.chain.some(c => c.from === i) : m.decoys.some(d => d.i === i))) m.pos[i] += dt * (0.5 + 0.9 * chance(i * 3 + 1)); });
  let all = wall(s);
  // The entry: a long run on any row of any screen, but not where the light is, nor where the last one was. Two more
  // screens (one to three) each hide a run that only looks like one. All are marked to check, one after another.
  // The second hunt of a visit comes back clean, and about one in three after it: then the entry is one more
  // look-alike. Never the first, never two running.
  if (open && m.hot < 0 && m.up > 0.6) {
    const N = rows(s), pitch = (FLOOR - TOP) / N;
    const hide = p => {
      const runs = [];
      for (let j = ceil(m.pos[p.i] + (p.kind ? (0.08 - TOP) / pitch : 1)); j <= m.pos[p.i] + N - 2; j++) dashes(p.i, j).slice(2).forEach(d => runs.push([j, d]));
      const long = runs.filter(([, d]) => d[1] - d[0] > 0.2);
      return any(long.length ? long : runs);
    };
    const own = any(all.filter(p => p.i !== m.last && apart(p.mid, to) > 0.36)), others = shuffled(all.filter(p => p !== own)).slice(0, 1 + floor(Math.random() * 3 / bold + 0.25 * (bold - 1)));
    const order = [own, ...others].map(p => p.i).sort((a, b) => a - b), wait = p => 0.3 + 0.22 * order.indexOf(p.i);
    m.hot = own.i;
    [m.row, m.dash] = hide(own);
    m.rest = m.pos[m.hot];
    m.born = m.T;
    m.wait = wait(own);
    m.clean = +(m.n === 1 || m.n > 1 && !m.was && Math.random() < 0.36);
    m.decoys = [...others, ...(m.clean ? [own] : [])].map(p => { const [row, dash] = p === own ? [m.row, m.dash] : hide(p); return { i: p.i, row, dash, glow: 0, clear: 0, wait: wait(p) }; });
    all = wall(s);
  }
  const p = all[m.hot], spot = p && (u => p.P(mix(m.dash[0], m.dash[1], u), height(s, m, m.hot, m.row + 0.3))), was = m.at;
  m.target = p && spot(0.5);
  // In the dark the light goes to the entry by itself.
  const alone = rest && p && (m.go || !m.found && s.dark > 0.5);
  m.go = alone ? m.go + dt : m.pool && apart(m.at, to) > 0.01 && m.go;
  m.at = m.go ? m.at.map((c, i) => mix((alone ? m.target : to)[i], c, Math.exp(-dt * (alone ? 6 * m.go : 14)))) : to;
  all.forEach((q, i) => { m.lit[i] += (m.pool * ease(s.hold) * (1 - smooth(0.12, 0.62, apart(q.mid, m.at))) - m.lit[i]) * (1 - Math.exp(-dt / 0.13)); });
  if (p && open && !m.found) {
    if (s.idle < 0.6) m.hunt += dt;
    // It warms as the light nears, and pulses by itself only after a few seconds' search. A touch needs no aim: the
    // reach is never under 13px.
    const age = m.T - m.born, reach = max(0.1, 13 / s.r), gap = q => min(...[0, 0.25, 0.5, 0.75, 1].map(u => apart(q, spot(u)))), hint = smooth(2, 3.2, m.hunt) * (0.68 - 0.3 * cos((m.hunt - 2) * 4.2));
    m.glow = max(0.8 * (1 - smooth(0.08, 0.6, gap(m.at))), hint, m.glow - dt / 0.3);
    // The other two warm as well, and a touch rules them out.
    m.decoys.forEach(d => {
      const far = apart(m.at, all[d.i].P((d.dash[0] + d.dash[1]) / 2, height(s, m, d.i, d.row + 0.3)));
      d.glow = max(d.clear ? 0 : 0.62 * (1 - smooth(0.08, 0.6, far)), d.glow - dt / 0.3);
      if (!d.clear && far < reach && age > 0.95) d.clear = m.T;
    });
    // A visitor who touches nothing still sees the hunt: it goes on by itself.
    const todo = m.decoys.find(d => !d.clear);
    if (m.clean && todo && (m.hunt > 5.5 || alone) && m.T - (m.swept || 0) > 0.5) m.swept = todo.clear = m.T;
    if (m.clean && !m.done && !m.decoys.some(d => !d.clear)) m.done = m.T;
    if (!m.clean && age > 0.95 && (m.hunt > (m.n ? 5.5 : 4) || (alone || m.hunt > 0.3) && [0, 0.2, 0.4, 0.6, 0.8].some(k => gap(m.at.map((c, i) => mix(c, was[i], k))) < reach))) m.found = m.T;
  }
  // A visitor has seen the first hunt, so later ones move faster.
  const pace = m.n ? 1.2 : 1;
  m.since = m.found && (m.T - m.found) * pace;
  if (m.found) { m.glow = 1; if (open && s.idle < 0.6) m.idle += dt * pace; }
  // Waking shows the find again for a moment, once its story has been told.
  if (wake && m.pool < 0.8 && m.since > SEAL) m.idle = max(m.idle, 3.6);
  if (m.end || m.idle > 5 || m.done && m.T - m.done > 0.9) m.end += dt;
  m.fly = m.found ? m.end ? 1 - ease(clamp(m.end / 0.9)) : ease(clamp((m.since - 0.1) / 0.75)) + 0.05 * sin(PI * clamp((m.since - 0.6) / 0.5)) : 0;
  if (m.found) {
    // The hunt goes on. Three earlier entries, each from a screen at the side, and their places on the strip of time.
    if (!m.chain) {
      const N = rows(s), sides = shuffled(KIND.map((_, i) => i).filter(i => outer(i) && i !== m.hot));
      // Never three rows in a block.
      let up;
      if (bold > 1) up = any([[1, 2], [1, 3], [2, 3]]);
      else do up = shuffled([1, 2, 3, 4, 5]).slice(0, 3).sort(); while (up[2] - up[0] < 3);
      m.mid = bold > 1 ? 3 : 6;
      m.spike = max(ceil(9 / bold), min(28 / bold, Math.round(((m.dash[0] + m.dash[1]) / 2 + 0.841) / SLOT / bold)));
      m.chain = up.map((o, k) => ({ row: m.row - o, from: sides[k], far: ceil(m.pos[sides[k]]) + (bold > 1 ? 2 : N - 3), tick: m.spike - max(k + 1, Math.round(m.spike * [0.2, 0.48, 0.8][k])), t: PIVOT + 0.5 * k }));
    }
    // Going back, the screens that held the chain show their entries once more.
    const live = 1 - smooth(0, 0.5, m.end);
    m.back = smooth(0.15, 0.5, m.end) * (1 - smooth(END - 0.5, END - 0.05, m.end));
    m.chain.forEach(c => { c.q = m.since - c.t; c.call = max(smooth(0, 0.2, c.q) * mix(1, 0.35, smooth(1, 1.8, c.q)) * live, m.back); c.lit = smooth(0.5, 0.7, c.q) * live; });
    // Its screen scrolls the entry to a place with room above for the others.
    m.pos[m.hot] = mix(m.rest, m.row - m.mid, ease(clamp(m.fly)));
  }
  go('alarm', +(m.since > 0.35 && !m.end), 0.35);
  go('pool', +!(m.since > 1 && rest), 0.3);
  if (m.end > END) Object.assign(m, fresh(m.n + 1), { last: m.hot, new: m.T, was: m.clean });
  s.gloom = (0.94 - 0.3 * m.pool) * ease(s.dark);
  s.resting = open && s.dark === 1 && !m.end && m.since >= SEAL + 5.8;
  s.wall = wall(s);
  const plain = s.k < 1 && wall(s, 1);
  s.lines.forEach((f, i) => {
    f.a = (1 - s.gloom) * 0.7 * (1 - smooth(0.84, 1, s.k));
    if (plain) f.p = polygon(frame(plain, Math.round(i * 8 / (s.lines.length - 1))));
  });
}
// From mint, which dims and cools in the dark, to amber.
function brushes(s, v, night) {
  const tone = (f, a) => `rgba(${f === DARK ? f : PALE.map((c, i) => Math.round(mix(mix(c, [96, 150, 190][i], night), [255, 184, 84][i], f)))},${a * v * (f === DARK ? 1 : mix(1 - s.gloom, 1, clamp(f)))})`;
  return {
    tone, box: q => { trace(q); cx.closePath(); }, fill: (c, a) => { cx.fillStyle = tone(c, a); cx.fill(); }, pen: (c, a, w) => { cx.strokeStyle = tone(c, a); cx.lineWidth = w; cx.stroke(); },
    words(P, str, u, y, size, c, align, a = 0.95, cursor) {
      if (!v || !a && !cursor) return;
      const o = P(u, y), x = P(u + 0.1, y), d = P(u, y + 0.1);
      cx.save();
      cx.transform((x[0] - o[0]) / 10, (x[1] - o[1]) / 10, (d[0] - o[0]) / 10, (d[1] - o[1]) / 10, o[0], o[1]);
      cx.font = `700 ${size}px Consolas, Menlo, monospace`;
      cx.textAlign = align;
      cx.fillStyle = tone(c, a);
      cx.fillText(str, 0, 0);
      if (cursor) { cx.fillStyle = tone(0, cursor); cx.fillRect((str ? cx.measureText(str).width : 0) + size * 0.12, -size * 0.72, size * 0.5, size * 0.92); }
      cx.restore();
    }
  };
}
function show(s) {
  const m = s.m, v = smooth(0.7, 0.98, s.k), night = ease(s.dark || 0), N = rows(s), least = a => a / (1 - s.gloom), beam = m.pool * ease(s.hold) * v, mixing = w => { cx.globalCompositeOperation = w ? 'lighter' : 'source-over'; };
  const { tone, box, fill, pen, words } = brushes(s, v, night);
  // The hunt after the find. dim: the entries that are not part of it step back. beat: the signal's run along the
  // chain, 0 to 1, then its fading mark; it runs twice more.
  const T = m.since || 0, live = m.found ? 1 - smooth(0, 0.5, m.end) : 0, chain = m.chain || [], dim = (smooth(PIVOT - 0.1, PIVOT + 0.7, T) + 0.3 * smooth(SEAL, SEAL + 0.3, T)) * live;
  const beat = T < RUN ? -1 : T < SEAL + 0.6 ? (T - RUN) / (SEAL - RUN) : T < SEAL + 5.8 ? (T - SEAL - 0.6) % 2.6 / 0.8 : 9, flash = beat < 0 ? 0 : beat < 1 ? smooth(0.8, 1, beat) : max(0, 1 - (beat - 1) / 0.7);
  // Clip a rectangle to the current path. This keeps the same light falloff
  // without Chrome's first-use stall for gradients painted on arbitrary paths.
  const ramp = (a, b, stops, half) => {
    const g = cx.createLinearGradient(...a, ...b);
    stops.forEach(([k, f, a]) => g.addColorStop(k, tone(f, a)));
    cx.save();
    cx.clip();
    cx.fillStyle = g;
    if (half) cx.fillRect(0, -half, b[0], 2 * half);
    else cx.fillRect(s.x - 2 * s.r, s.y - 2 * s.r, 4 * s.r, 4 * s.r);
    cx.restore();
  };
  const glow = (x, y, w, h, f, a) => {
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, 1);
    [[0, 1], [0.25, 0.55], [0.6, 0.14], [1, 0]].forEach(([k, b]) => g.addColorStop(k, tone(f, a * b)));
    cx.save();
    cx.transform(w, 0, 0, h, x, y);
    cx.fillStyle = g;
    cx.fillRect(-1, -1, 2, 2);
    cx.restore();
  };
  // A thread from one place to another, bowed upwards; a short one bows less.
  const bow = (A, B) => u => [0, 1].map(i => (1 - u) * (1 - u) * A[i] + 2 * u * (1 - u) * [(A[0] + B[0]) / 2, min(A[1], B[1]) - min(s.r * 0.16, 0.4 * hypot(A[0] - B[0], A[1] - B[1]))][i] + u * u * B[i]);
  const slab = (P, a, e, y, h) => { [[a, y], [e, y], [e, y + h], [a, y + h]].forEach(([u, w], i) => cx[i ? 'lineTo' : 'moveTo'](...P(u, w))); cx.closePath(); };
  const content = (p, P, paint) => {
    const { i, kind } = p, shut = p.own ? clamp(2 * p.F) : 0, live = bold > 1 ? 0 : m.T, from = kind ? mix(0.02, crown(m, i), shut) : crown(m, i), pitch = step(s, m, i);
    for (const bright of [0, 1]) {
      cx.beginPath();
      for (let j = floor(m.pos[i]); j <= m.pos[i] + N; j++) {
        const y = height(s, m, i, j), y0 = max(y, from), y1 = min(y + pitch * 0.56, FLOOR);
        if (y1 <= y0 || (p.own ? j === m.row || chain.some(c => c.row === j) : !m.found && m.decoys.some(d => d.i === i && d.row === j))) continue;
        dashes(i, j).forEach(([a, e, b]) => { if (b > 0.72 === !!bright) slab(P, a, e, y0, y1 - y0); });
      }
      if (!bright) slab(P, -0.86, -0.5, -0.82, 0.07 * (1 - shut));
      if (kind === 1) for (let k = 0; k < 14 / bold; k++) { if (k % 3 === 0 === !!bright) { const h = (0.12 + 0.4 * chance(k + i * 20) * (0.8 + 0.2 * sin(live * 1.3 + k * 2))) * (1 - shut); slab(P, -0.86 + k * 0.125 * bold, -0.86 + (k * 0.125 + 0.08) * bold, -0.12 - h, h); } }
      if (kind === 2) for (let k = 0, n = 10 / bold; k < 4 / bold * n; k++) if (chance(k * 3 + i) > 0.55 / bold && chance(k + i * 9) > 0.6 === !!bright) slab(P, -0.86 + k % n * 0.175 * bold, -0.86 + (k % n * 0.175 + 0.14) * bold, -0.62 + floor(k / n) * 0.14 * bold, 0.1 * bold * (1 - shut));
      paint(bright ? 0.95 : 0.5);
    }
    // The waveform lies beyond the transparent end of the floor reflection.
    if (kind === 3 && P === p.P && shut < 1) { trace(Array.from({ length: 15 }, (_, k) => P(-0.86 + k * 0.122, -0.34 + 0.2 * (1 - shut) * sin(k * 0.9 + i + live * 0.8) * chance(k + i * 5)))); cx.lineWidth = 1.2 * (1 - shut); cx.strokeStyle = cx.fillStyle; cx.stroke(); }
  };
  const screen = p => {
    const { P, F, b } = p, [q, k] = [0, -0.022].map(z => rim(P, z)), warm = p.own ? m.glow * 0.5 * (1 - F) : 0;
    if (bold < 2 && p.row === 1 && F < 0.2) {
      // On the floor.
      const M = (u, y) => P(u, 2.16 - y), [a, z] = [P(0, 1.12), P(0, 2.1)];
      box([P(-1, 1.12), P(1, 1.12), P(1, 2.2), P(-1, 2.2)]);
      ramp(a, z, [[0, 0, 0.16 * b * (1 - 5 * F)], [1, 0, 0]]);
      if (b > 0.05) content(p, M, x => ramp(a, z, [[0, 0, 0.42 * x * b * (1 - 5 * F)], [0.9, 0, 0]]));
    }
    glow(...p.mid, (q[1][0] - q[0][0]) * 0.95, (q[3][1] - q[0][1]) * 0.95, 0, 0.2 * b * mix(p.L, 1, F));
    box(k);
    fill(DARK, 0.9 - 0.4 * p.hush);
    [0, 1, 2, 3].forEach(i => { box([q[i], q[(i + 1) % 4], k[(i + 1) % 4], k[i]]); fill(0, (i % 2 ? 0.1 : 0.2) * (0.15 + b)); });
    pen(0, 0.2 * (0.2 + b), 1);
    box(q);
    fill(DARK, 0.9 - 0.4 * p.hush);
    ramp(q[0], q[2], [[0, 0, 0.2 * b], [0.5, 0, 0.07 * b], [1, 0, 0.12 * b]]);
    // Only a screen with something to check has a bright edge: the lamp lights what is on a screen, not its frame.
    const mine = m.decoys.find(d => d.i === p.i), cand = m.found || !p.own && (!mine || mine.clear) ? 0 : smooth(0, 0.3, m.T - m.born - (p.own ? m.wait : mine.wait));
    pen(warm, max(0.08, min(0.4, 0.85 * b), 0.85 * b * clamp(3 * F), 0.85 * cand, p.hush * max(0.2, least(0.08)), F > 0.5 && least(0.14)), mix(1, 1.5, max(F, cand)));
    if (b > 0.03) content(p, P, x => fill(0, mix(x * b, max(0.32, least(0.1)), clamp(F)) * (p.own ? 1 - 0.6 * dim : 1)));
    box([P(-0.5, -1), P(0.1, -1), P(-0.5, 1), P(-1, 1), P(-1, 0.6)]);
    fill(0, 0.05 * b);
    const tall = 0.56 * step(s, m, p.i), age = m.T - m.born;
    // The mark on a run to check closes in on it, and breathes.
    const tag = (d, y, on, out) => {
      if (on <= 0 || m.found) return;
      const g = 0.07 + 0.5 * (1 - smooth(0, 0.4, on)), a = smooth(0, 0.25, on) * (0.82 + 0.18 * sin(m.T * 3.2));
      const mid = P((d[0] + d[1]) / 2, y + tall / 2), ping = clamp((on - 1.3) / 0.7), went = out ? m.T - out : -1, off = smooth(0, 0.3, went);
      if (went < 0) glow(...mid, s.r * 0.085, s.r * 0.07, 0, 0.5 * a);
      box([[d[0] - g, y - 1.3 * g], [d[1] + g, y - 1.3 * g], [d[1] + g, y + tall + 1.3 * g], [d[0] - g, y + tall + 1.3 * g]].map(q => P(...q)));
      pen(0, mix(0.95 * a, max(0.4, least(0.2)), off), 1.2);
      // Ruled out, it stays as a struck box. Once, early, it sends out a ring: something to go to.
      if (off) { trace([P(d[0] - g, y + tall / 2), P(mix(d[0] - g, d[1] + g, off), y + tall / 2)]); pen(0, max(0.5, least(0.25)), 1.2); }
      else if (ping && ping < 1) { cx.beginPath(); cx.arc(...mid, s.r * mix(0.04, 0.17, ease(ping)), 0, TAU); pen(0, 0.6 * (1 - ping), 1.2); }
    };
    // A run that only looked like the entry: it warms near the light. A touch rules it out: its row flashes and goes
    // dim, so does its screen, and its mark stays as a dim struck box. (A tick, and a line struck right across the
    // screen, were tried: both read as marking a match.)
    if (!m.found) m.decoys.forEach(d => {
      if (d.i !== p.i || b < 0.05) return;
      const y = height(s, m, d.i, d.row), went = d.clear ? m.T - d.clear : -1, out = went < 0 ? 1 : mix(1.9, 0.18, smooth(0.1, 0.6, went));
      for (const own of [0, 1]) {
        cx.beginPath();
        dashes(d.i, d.row).forEach(q => { if (q[0] === d.dash[0] === !!own) slab(P, q[0], q[1], y, tall); });
        fill(own * d.glow, min(1, max(0.95 * d.glow * own, 0.7 * b * out)));
      }
      tag(d.dash, y, age - d.wait, d.clear);
    });
    // A screen at the side that holds an earlier entry of the same host.
    const sent = chain.find(c => c.from === p.i);
    if (sent && p.call > 0.02) {
      const y = height(s, m, p.i, sent.far), d = link(p.i, sent.far);
      cx.beginPath();
      slab(P, d[0], d[1], y, tall);
      fill(1, p.call);
      mixing(1);
      glow(...P((d[0] + d[1]) / 2, y), s.r * 0.16, s.r * 0.12, 1, 0.5 * p.call);
      mixing(0);
    }
    if (!p.own) return;
    const [a, e] = m.dash, y = height(s, m, p.i, m.row), h = tall, g = m.glow * (1 - smooth(END - 0.6, END - 0.05, m.end)), [x0, y0] = P(a, y), [x1, y1] = P(e, y + h), burn = 0.85 + 0.15 * cos(PI * m.since) + 0.5 * flash, w = x1 - x0, puff = mix(0.12, 0.3, F) * s.r, X = (x0 + x1) / 2, Y = (y0 + y1) / 2;
    const U = k => -0.841 + k * SLOT * bold, bar = 0.017 * bold, middle = j => height(s, m, p.i, j) + h / 2, seen = j => height(s, m, p.i, j) > crown(m, p.i) - 0.01, disc = (q, r) => { cx.beginPath(); cx.arc(...q, r, 0, TAU); };
    tag(m.dash, y, age - m.wait);
    mixing(1);
    glow(X, Y, w / 2 + puff, puff, 1, mix(0.6, 0.36, clamp(F)) * g * burn);
    if (F > 0.5) {
      glow(P(0, 0)[0], Y, s.r * 0.95, s.r * 0.26, 1, 0.3 * burn * m.alarm);
      glow(...P(U(m.spike), -0.5), s.r * 0.12, s.r * 0.16, 1, 0.3 * burn * m.alarm);
    }
    mixing(0);
    // The rest of its row turns with it.
    for (const own of [0, 1]) {
      cx.beginPath();
      dashes(p.i, m.row).forEach(d => { if (d[0] === a === !!own) slab(P, d[0] - 0.012 * F * own, d[1] + 0.012 * F * own, y - 0.02 * F * own, h + 0.04 * F * own); });
      fill(own ? g : m.alarm, mix(0.7 * b, own ? 1 : 0.85, own ? g : m.alarm));
    }
    // The earlier entries. Each wakes when its thread lands: the host in amber, the rest bright and a little warm.
    chain.forEach(c => {
      if (!seen(c.row)) return;
      const yy = height(s, m, p.i, c.row), near = beat >= 0 && beat < 1 ? 1 - clamp(abs(mix(middle(chain.at(-1).row), middle(m.row), ease(beat)) - middle(c.row)) / 0.09) : 0;
      for (const host of [0, 1]) {
        cx.beginPath();
        dashes(p.i, c.row).forEach((d, n) => { if (n === 1 === !!host) slab(P, d[0], d[1], yy, h); });
        fill((host ? 1 : 0.22) * c.lit, mix(mix(0.7 * b, max(0.32, least(0.1)), clamp(F)) * (1 - 0.6 * dim), (host ? 1 : 0.58) + 0.2 * near, c.lit));
      }
    });
    if (F > 0.5) {
      // A strip of time over the rows, with the entry's spike. Each earlier entry lights its own moment.
      cx.beginPath();
      for (let k = 0; k < 30 / bold; k++) if (k !== m.spike && !chain.some(c => c.tick === k)) { const t = 0.03 + 0.1 * chance(k + p.i * 9); slab(P, U(k) - bar, U(k) + bar, -0.36 - t, t); }
      fill(0, max(0.32, least(0.1)) * m.alarm);
      chain.forEach(c => { const t = mix(0.03 + 0.1 * chance(c.tick + p.i * 9), 0.17, c.lit); cx.beginPath(); slab(P, U(c.tick) - bar, U(c.tick) + bar, -0.36 - t, t); fill(c.lit, mix(max(0.32, least(0.1)), 1, c.lit) * m.alarm); });
      const up = 0.08 + 0.18 * smooth(0.45, 0.95, T);
      cx.beginPath();
      slab(P, U(m.spike) - bar, U(m.spike) + bar, -0.36 - up, up);
      fill(1, m.alarm);
      // Corners close on the entry.
      const lock = smooth(LOCK, LOCK + 0.35, T), pad = mix(0.3, 0.035, ease(lock)), tip = 0.05;
      if (lock) [[a - pad, y - pad * 1.2, 1, 1], [e + pad, y - pad * 1.2, -1, 1], [e + pad, y + h + pad * 1.2, -1, -1], [a - pad, y + h + pad * 1.2, 1, -1]].forEach(([u, w, i, j]) => { trace([P(u + tip * i, w), P(u, w), P(u, w + tip * 1.4 * j)]); pen(1, lock * live, 1.4); });
      // The rail at the left joins them into a chain, and the signal runs down it to the entry.
      const node = (j, on, big) => { if (on > 0.01 && seen(j)) { trace([P(RAIL, middle(j)), P(RAIL * 0.935, middle(j))]); pen(1, 0.7 * on, 1.1); disc(P(RAIL, middle(j)), s.r * big * on); fill(1, on); } };
      let top = middle(m.row);
      chain.forEach(c => { top = mix(top, middle(c.row), smooth(0.5, 0.78, c.q)); });
      trace([P(RAIL, middle(m.row)), P(RAIL, top)]);
      pen(1, 0.85 * lock * live, 1.5);
      node(m.row, lock * live, 0.026);
      chain.forEach(c => { node(c.row, c.lit * (1 + 0.45 * sin(PI * clamp((c.q - 0.5) / 0.4))), 0.02); });
      mixing(1);
      if (beat >= 0 && beat < 1 && chain.length) {
        const q = P(RAIL, mix(middle(chain.at(-1).row), middle(m.row), ease(beat)));
        glow(...q, s.r * 0.1, s.r * 0.1, 1, 0.9 * live);
        disc(q, s.r * 0.016);
        fill(0, live);
      }
      // Each thread comes from its screen at the side.
      chain.forEach(c => {
        if (c.q <= 0.1 || !seen(c.row)) return;
        const far = s.wall[c.from], d = link(c.from, c.far), on = bow(far.P((d[0] + d[1]) / 2, height(s, m, c.from, c.far) + 0.05), P(c.from % cols ? dashes(p.i, c.row).at(-1)[1] + 0.02 : RAIL, middle(c.row))), head = clamp((c.q - 0.1) / 0.42), tail = clamp((c.q - 0.3) / 0.42);
        trace(Array.from({ length: 17 }, (_, k) => on(head * k / 16)));
        pen(1, 0.8 * (1 - 0.35 * smooth(1, 1.8, c.q)) * live, 1.6);
        if (tail < 1) { trace(Array.from({ length: 9 }, (_, k) => on(mix(tail, head, k / 8)))); pen(1, 0.95, min(2.2, s.r * 0.015)); glow(...on(head), s.r * 0.09, s.r * 0.09, 1, 0.85 * (1 - tail)); }
      });
      mixing(0);
      // The verdict: the chain's rows and the screen's own edge brighten once. A lead becomes a threat only when the
      // chain is whole, and it is flagged, not closed, so it stays amber.
      const stamp = clamp((T - SEAL) / 1.1);
      if (flash) { mixing(1); chain.forEach(c => seen(c.row) && glow(P(0, 0)[0], P(0, middle(c.row))[1], s.r * 0.6, s.r * 0.07, 1, 0.4 * flash * live)); mixing(0); }
      if (stamp && stamp < 1 && live) { box(q); pen(1, 0.95 * min(1, stamp * 12) * (1 - stamp) ** 1.6, 2.6); }
      // Then it goes to a person: over the wall as the screen goes back, on the screen if it stays (the lights out).
      // No label is larger than the link's own words (16px), nor under 11px.
      const landed = chain.filter(c => c.q > 0.6).length, say = T >= SENT ? 'escalated' : T >= SEAL ? 'possible threat' : landed ? landed + 1 + ' correlated' : '1 anomaly';
      const turn = max(...[SEAL, SENT, ...chain.map(c => c.t + 0.6)].map(t => 1 - clamp(abs(T - t) / 0.09)));
      words((u, y) => P(u / front(s), y / 0.19), say, 0, -0.138, max(4.6, 480 / s.r), 1, 'center', m.alarm * (1 - 0.5 * turn));
    }
  };
  // Over the wall: what the hunt asks, which shows before the wall does (never under 10px); under it, no smaller, how much there is to
  // look through, then how many candidates are left, and at the end where the finding goes.
  const top = (u, y) => [s.x + u * s.r, s.y + y * s.r], young = smooth(0, 0.4, m.T - m.new), left = m.decoys.filter(d => !d.clear).length + !m.clean, sifted = m.hot >= 0 && m.T - m.born > 0.95;
  // The count swells for a moment as it changes, and a hunt that finds nothing says so.
  const swell = max(0, ...[m.born + 0.95, ...m.decoys.map(d => d.clear)].map(t => t ? 1 - clamp(abs(m.T - t - 0.12) / 0.25) : 0)), over = m.found ? 1 - smooth(0, 0.3, m.since) : 1 - smooth(END - 0.3, END, m.end);
  brushes(s, smooth(0.3, 0.6, s.k), night).words(top, m.asks[m.n % 5], 0, -0.72 - max(0.155, 12 / s.r), max(8.6, 1000 / s.r), 0, 'center', 0.75 * young * max(over, m.back || 0));
  if (!v) return;
  glow(s.x, s.y + s.r * 0.36, s.r * 1.1, s.r * 0.2, 0, 0.13 * (1 - m.alarm));
  const wall = [...s.wall].sort((a, b) => b.z - a.z);
  words(top, m.back ? 'escalated to analyst' : m.done ? m.end < 0.9 ? 'no threat found' : 'hunt documented' : sifted ? left + (left === 1 ? ' lead' : ' leads') : (2.4 + 0.7 * (m.n * 2 % 5)).toFixed(1) + 'M events', 0, -0.72, max(12.5, 1000 / s.r) * (1 + 0.12 * swell), +!!m.back, 'center', m.back * smooth(0.5, 0.9, m.end) || clamp(m.up * 2 - 0.4) * young * over * (1 - 0.6 * max(0, 1 - abs(m.end - 0.9) / 0.12)));
  wall.forEach(screen);
  // The chain, drawn across the wall as its screen goes back.
  if (m.back && chain.length) {
    const at = (i, j, d) => s.wall[i].P((d[0] + d[1]) / 2, height(s, m, i, j) + 0.05), home = at(m.hot, m.row, m.dash);
    mixing(1);
    chain.forEach(c => { const q = at(c.from, c.far, link(c.from, c.far)), on = bow(q, home); trace(Array.from({ length: 17 }, (_, k) => on(k / 16))); pen(1, 0.6 * m.back, 1.5); glow(...q, s.r * 0.09, s.r * 0.09, 1, 0.4 * m.back); });
    mixing(0);
  }
  // The lamp's beam, through dust.
  const [x, y] = m.at, x0 = s.x + s.r * 0.12 * m.lean[0], y0 = s.y + s.r * 0.96, long = hypot(x - x0, y - y0) || 1, c = (x - x0) / long, d = (y - y0) / long, lamp = beam * smooth(0.05, 0.4, long / s.r) * (1 - 0.65 * clamp(m.fly));
  mixing(1);
  cx.save();
  cx.transform(c, d, -d, c, x0, y0);
  for (let i = 1; lamp && i < 11; i++) {
    const e = s.r * 0.027 * i, f = e * 0.08;
    box([[0, -f], [long, -e], [long, e], [0, f]]);
    ramp([0, 0], [long, 0], [[0, 1, 0], [0.12, 1, 0.055 * lamp], [0.6, 1, 0.032 * lamp], [1, 1, 0]], e);
  }
  for (let i = 0; bold < 2 && lamp && i < 60; i++) {
    const px = s.x - x0 + s.r * (1.9 * chance(i * 5 + 2) - 0.95 + 0.05 * sin(m.T * 0.3 + i)), py = s.y - y0 + s.r * (0.9 - (chance(i * 7) + m.T * 0.012) % 1 * 1.6), a = (px * c + py * d) / long, w = py * c - px * d, on = (1 - smooth(0.4, 1, abs(w) / s.r / (0.02 + 0.25 * a))) * smooth(0.05, 0.3, a) * clamp(5 - 5 * a);
    if (on > 0.02) { cx.beginPath(); cx.arc(a * long, w, 0.5 + 0.7 * chance(i), 0, TAU); fill(1, 0.75 * on * lamp); }
  }
  cx.restore();
  glow(x, y, s.r * 0.46, s.r * 0.4, 1, 0.36 * beam * (1 - 0.65 * clamp(m.fly)));
  mixing(0);
  const q = m.found && clamp(m.since / 0.8);
  if (q && q < 1) { cx.beginPath(); cx.arc(...m.target, s.r * mix(0.05, 0.9, 1 - (1 - q) ** 2), 0, TAU); pen(1, (1 - q) * 0.9, 2.2); }
  if (m.go) dot(...m.at, size(s) * (1 - 0.35 * night), 0.95 * (1 - 0.45 * night) * m.pool * v);
}
const way = (s, h) => {
  const on = u => glass(s, u, h.y, OUT * h.lift), up = [-0.84, 0].map(y => glass(s, 0.855, y, BACKS[0][0])), p = [on(mix(h.x, 0.66, h.at))];
  if (h.trip) {
    const to = [p[0], cross(p[0], on(0), ...up), up[0], glass(s, 0.67, -0.84, BACKS[0][0])], far = [1, 2, 3].map(i => hypot(to[i][0] - to[i - 1][0], to[i][1] - to[i - 1][1]));
    let go = h.trip * (far[0] + far[1] + far[2]);
    for (let i = 0; i < 3 && go > 0; go -= far[i++]) p.push(p[i].map((c, k) => mix(c, to[i + 1][k], min(1, go / far[i]))));
  }
  return p;
};
// Seconds into the story. Coming back early carries on where it was.
const story = (s, t) => { if (!s.from || s.k < 0.05) s.from = s.t0; return still ? 9 : s.from ? (t - s.from) / 1000 : 0; };
const cross = (a, b, c, d) => { const x = b[0] - a[0], y = b[1] - a[1], u = d[0] - c[0], v = d[1] - c[1], f = ((c[0] - a[0]) * v - (c[1] - a[1]) * u) / (x * v - y * u); return [a[0] + x * f, a[1] + y * f]; };
// The picture's lines, each a ring inside the next.
function shape(s) {
  const rect = (u, top, low, z = 0, up = 0) => [[-u, top], [u, top], [u, low], [-u, low]].map(([x, y]) => glass(s, x, y + up, z)), half = s.drops.length / 2, n = ceil(half);
  const [A, B, C] = s.fronts = [rect(HALF, HIGH, LOW), ...BACKS.map(b => rect(HALF, HIGH, LOW, ...b))], step = (a, b) => [cross(a[0], a[1], b[0], b[3]), cross(a[1], a[2], b[2], b[3])], [up, down] = step(A, B), [up2, down2] = step(B, C);
  return [...Array.from({ length: n }, (_, i) => rect(0.88, rowAt(s, n - 1 - i), rowAt(s, floor(half) + i))), rect(HALF, RULE, LOW), A, [A[0], up, B[0], B[1], B[2], down, A[2], A[3]],
    ...(s.r >= 62 ? [[A[0], up, B[0], up2, C[0], C[1], C[2], down2, B[2], down, A[2], A[3]]] : [])].map(polygon);
}

SCENES.work = {
  square: true,
  room: 1.06,
  live: true,
  restMs: 95,
  make(s) {
    lay(s.r < 100);
    s.drops = s.r >= 100 ? MANY : FEW;
    s.odd = s.drops.indexOf(0);
    yaw = YAW;
    pitch = PITCHED;
    return shape(s).map((p, i) => ({ p, w: i === ceil(s.drops.length / 2) + 1 ? 1.35 : 1 }));
  },
  tick(s, t) {
    const n = ceil(s.drops.length / 2);
    if (s.led) return hunt(s, t);
    yaw = YAW;
    pitch = PITCHED;
    s.hunt = query(s, story(s, t));
    if (s.m) shape(s).forEach((p, i) => { s.lines[i].p = p; });
    s.m = null;
    s.gloom = 0.62 * ease(s.dark || 0);
    s.lines.forEach((f, i) => { f.a = (1 - s.gloom) * (i < n ? mix(0.6, 0.06, smooth(0.72, 1, s.k)) : [0.6, 0.95, 0.6, 0.4][i - n]); });
  },
  // A finger's tap sends the light to the nearest thing left to check. After the verdict it starts the next hunt.
  tap(s, at) {
    const m = s.m;
    if (!m || m.hot < 0) return;
    if (m.found && m.since > SEAL + 0.6) m.idle = 9;
    if (m.found || m.done) return;
    const near = p => hypot(p[0] - at[0], p[1] - at[1]);
    return [...(m.clean ? [] : [m.target]), ...m.decoys.filter(d => !d.clear).map(d => s.wall[d.i].P((d.dash[0] + d.dash[1]) / 2, height(s, m, d.i, d.row + 0.3)))].sort((a, b) => near(a) - near(b))[0];
  },
  // The engine's point gives way while the light is elsewhere, and in the dark.
  amber(s) { return [...(s.led ? s.m.at : way(s, s.hunt).pop()), s.led ? size(s) : s.r > 60 ? 3 : 2.2, !s.led || s.m.go ? 1 : max(1 - s.m.pool, 0.65 * clamp(s.m.fly))]; },
  after(s, t, context = HERO.cx) {
    cx = context;
    if (s.led) {
      try { return s.m && show(s); }
      finally { cx = HERO.cx; }
    }
    const v = smooth(0.7, 0.98, s.k);
    const h = s.hunt, big = s.r >= 62, few = s.drops === FEW, thick = max(1.4, s.r * (few ? 0.03 : 0.0185)), P = (u, w, z = 0) => glass(s, u, w, z);
    const been = way(s, h), met = smooth(0.94, 1, h.trip), tip = been[been.length - 1], go = ease(clamp((s.k - 0.4) / 0.46)), p = [0, 1].map(i => mix([s.x, s.y][i], tip[i], go)), night = ease(s.dark || 0);
    const { box, fill, pen, words, tone } = brushes(s, v, night);
    const disc = (p, r) => { cx.beginPath(); cx.arc(...p, r, 0, TAU); }, dashes = (list, y, u, z, draw) => list.forEach(([a, e, b]) => { if (u > a) { trace([P(a, y, z), P(min(e, u), y, z)]); draw(b, a); } });
    cx.lineCap = 'butt';
    if (v) {
      cx.save();
      BACKS.slice(0, big ? 2 : 1).forEach(([z, up], m) => {
        box(s.fronts[m]);
        cx.rect(s.x - s.r * 1.6, s.y - s.r * 1.6, s.r * 3.2, s.r * 3.2);
        cx.clip('evenodd');
        const at = h.flow * (1 + m) * 0.5 + 40 * (m + 1), from = floor(at);
        cx.beginPath();
        for (let i = from; i < from + 13; i++) { const y = -0.64 + (i - at) * 0.098; if (y > -0.68 && y < 0.6) (m || i % 4 ? entry(i * 17 + 1000 * m) : STRANGE).forEach(([a, e]) => { cx.moveTo(...P(a, y + up, z)); cx.lineTo(...P(e, y + up, z)); }); }
        pen(0, 0.38 - 0.14 * m, thick * 0.75);
      });
      cx.restore();
      dashes(STRANGE, -0.84, 1, BACKS[0][0], () => pen(1, met, thick));
      box(s.fronts[0]);
      fill(0, 0.035);
      const O = [-0.75, (HIGH + RULE) / 2], arm = 0.098, on = (a, r) => P(O[0] + r * sin(a), O[1] - r * cos(a));
      for (let i = 0; i < 6; i++) {
        const lit = i < 5 ? clamp(5 * (1 - h.left) - i) : h.alarm, a = i * TAU / 6;
        trace(Array.from({ length: 9 }, (_, j) => on(a + 0.12 + j * 0.1, arm)));
        pen(h.alarm, 0.22 + 0.73 * lit, s.r * 0.026);
      }
      box([0, 1, 2, 3].map(i => on(i * TAU / 4, arm * 0.4)));
      fill(h.alarm, 0.3 + 0.7 * h.alarm);
      words(P, h.count.toLocaleString('en'), 0.86, O[1] + 0.055, few ? 19 : 17, h.alarm, 'right');
      h.rows.forEach((r, j) => {
        const own = j === s.odd, on = 1 - smooth(0, 0.22, r.out);
        if (on <= 0 || (own && h.lift)) return;
        const at = rowAt(s, j), flash = h.beam * (1 - clamp(abs(at - h.line) / 0.12)), y = at + (r.out > 0 ? r.out * r.out * 1.6 : 0);
        dashes(own ? STRANGE : entry(h.n * 12 + j), y, own && h.wiped ? mix(-0.8, 0.66, h.at) : mix(-0.8, 0.9, r.in), 0, b => pen(own ? h.warm : 0, min(1, b * 0.8 + 0.4 * flash) * on, thick));
        disc(P(-0.83, y), thick * 0.72);
        fill(0, 0.7 * on * r.in);
      });
      if (h.beam) {
        const y = h.line, y0 = h.down ? max(RULE, y - 0.2) : min(0.5, y + 0.2), fade = (c, a) => {
          const g = cx.createLinearGradient(...P(-HALF, y0), ...P(-HALF, y));
          g.addColorStop(0, `rgba(${c},0)`);
          g.addColorStop(1, `rgba(${c},${a * h.beam * v})`);
          return g;
        };
        box([P(-HALF, y0), P(HALF, y0), P(HALF, y), P(-HALF, y)]);
        cx.fillStyle = fade(PALE, 0.22);
        cx.fill();
        trace([P(-HALF, y), P(HALF, y)]);
        pen(0, h.beam, 1.6);
        trace([P(-HALF, y0), P(-HALF, y)]);
        cx.strokeStyle = fade(AMBER, 0.9);
        cx.lineWidth = thick * 1.3;
        cx.stroke();
      }
      trace([P(-0.86, LINE - 0.036), P(-0.82, LINE), P(-0.86, LINE + 0.036)]);
      pen(0, 0.95, max(1.2, thick * 0.6));
      const say = h.ask < 2 ? ASK[h.ask][0].slice(few ? 6 : 0) : REPLY;
      words(P, say.slice(0, Math.round(say.length * h.typed)), -0.76, LINE + (few ? 0.05 : 0.04), few ? 18.5 : 12, +(h.ask > 1), 'left', 0.95, 0.5 + 0.4 * cos(h.T * PI * 2 / 1.1));
      if (h.lift) {
        const L = h.lift, z = OUT * L, m = rowAt(s, s.odd), hh = mix(0.036, few ? 0.06 : 0.048, L), [face, slot] = [z, 0].map(z => [[-0.88, m - hh], [0.88, m - hh], [0.88, m + hh], [-0.88, m + hh]].map(q => P(...q, z))), on = min(1, L * 4);
        if (night) light((face[0][0] + face[2][0]) / 2, (face[0][1] + face[2][1]) / 2, s.r * 0.8, 0.13 * night * L * v);
        [[[slot[0], slot[1], face[1], face[0]], 0.1, 0.55], [[slot[1], slot[2], face[2], face[1]], 0.2, 0.55], [face, 0.06, 0.95]].forEach(([q, a, l]) => { box(q); fill(DARK, 0.9 * on); fill(1, a * on); pen(1, l * on, 1.2); });
        dashes(STRANGE, m, 1, z, (b, a) => pen(h.warm, mix(b * 0.8, mix(0.76, 1, smooth(a - 0.08, a + 0.08, mix(-0.9, 0.8, h.read))), L), thick * mix(1, 1.25, L)));
      }
      trace(been);
      pen(1, 0.9, 1.8);
      ring(...p, s.r * 0.06, met * v);
      light(p[0], p[1], s.r * 0.18, (0.2 + 0.12 * h.warm) * v);
    }
    dot(p[0], p[1], big ? size(s) : 3, smooth(0.68, 0.8, s.k));
  }
};
};
