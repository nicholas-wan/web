/* Outside work: Mocha and Latte play with the point. Lights out, they sleep. */
const { cos, sin, hypot, sqrt, tanh, abs, min, max, exp, PI, atan2, tan, random } = Math, PASS = 13.2, START = 3.7, END = 6.14;
// Two colours that go cold when the lights go out.
let ink = INK, pale = PALE, cx;
const assign = Object.assign, times = (length, f) => Array.from({ length }, (_, i) => f(i));
// A smooth curve through points, n steps to a stretch.
function curve(P, shut, n = 6) {
  const o = [], L = P.length, g = i => P[shut ? (i + L) % L : max(0, min(L - 1, i))], far = (p, q) => sqrt(hypot(q[0] - p[0], q[1] - p[1]));
  for (let i = 0; i < (shut ? L : L - 1); i++) {
    const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), h = far(b, c) || 0.001, e = far(a, b) || h, f = far(c, d) || h;
    for (let s = 0; s < n; s++) { const t = s / n, u = t * t, v = u * t; o.push([0, 1].map(j => { const l = c[j] - b[j]; return b[j] + (3 * u - 2 * v) * l + (v - 2 * u + t) * (l + h * ((b[j] - a[j]) / e - (c[j] - a[j]) / (e + h))) + (v - u) * (l + h * ((d[j] - c[j]) / f - (d[j] - b[j]) / (h + f))); })); }
  }
  return shut ? o : [...o, P[L - 1]];
}
// The two sides of a line of changing width: w(i) is half of it.
function sides(o, w) {
  const n = o.length - 1, a = [], b = [];
  o.forEach((p, i) => { const f = o[max(0, i - 1)], t = o[min(n, i + 1)], h = w(i) / (hypot(t[0] - f[0], t[1] - f[1]) || 1), x = (t[1] - f[1]) * h, y = (t[0] - f[0]) * h; a.push([p[0] - x, p[1] + y]); b.push([p[0] + x, p[1] - y]); });
  return [a, b.reverse()];
}
const fill = (p, c, a = 1) => { trace(p); cx.fillStyle = a ? `rgba(${c},${a})` : c; cx.fill(); };
// A mark that swells in the middle; `end` is how much of its width the tips keep.
const mark = (o, w, c, a, end = 0.1) => fill(sides(o, i => w / 2 * (end + (1 - end) * sqrt(max(0, sin(PI * i / (o.length - 1)))))).flat(), c, a);
const edge = (p, w, c) => { trace(p); cx.closePath(); cx.strokeStyle = c; cx.lineWidth = w; cx.stroke(); };
const list = (n, ...a) => (a[2] ? a : a[0].match(/../g).map(v => parseInt(v, 36) / 2 - 200)).reduce((o, v, i) => (i % n ? o[o.length - 1].push(v) : o.push([v]), o), []);
const mid = (a, b, t) => a.map((v, j) => mix(v, b[j], t)), blend = (a, b, t) => a.map((p, i) => mid(p, b[i], t));

/* A head in three dimensions: 50 is half the width across the cheeks; x right, y down,
   z towards us. Skull, cheeks, muzzle and chin melt together into one outline. */
const BLOBS = list(6, 0, -5, -14, 46, 43, 48, -26, 15, -5, 24, 24, 25, 26, 15, -5, 24, 24, 25, 0, 30, 36, 19, 13, 27, 0, 40, 26, 15, 11, 20);
const EAR = list(3, 11, -42, -8, 25, -58, -8, 43, -76, -12, 55, -84, -16, 61, -82, -18, 63, -68, -20, 58, -42, -22, 42, -6, -18), INNER = list(3, 26, -44, -2, 38, -60, -8, 54, -75, -15, 55, -58, -16, 47, -32, -10);
const UP = list(2, -11.5, 4.5, -7, -3, 0, -7.2, 7, -6.6, 12.3, -3), LOW = list(2, -11.5, 4.5, -6, 7, 1, 7.6, 8, 3.8, 12.3, -3), SHUT = list(2, -11, 3.5, -5.5, 5.3, 0, 5.2, 6, 3.3, 11.5, 0.2);
const BLAZE = list(2, 0, -46, 5, -34, 7, -18, 10, -4, 14, 8, 24, 17, 40, 25, 46, 42, 34, 60, 0, 70), TABBY = list(6, 4, -43, 4, -30, 5, -15, 11, -38, 12, -28, 15, -16, 19, -32, 21, -25, 26, -17, 35, 9, 41, 12, 45, 18);
function shape(h) {
  const s = h.s, z = h.muz || 0, [a, b, c, d, e, f] = [h.yaw, h.pitch, h.roll].flatMap(r => [cos(r), sin(r)]), blobs = BLOBS.map((b, i) => i > 2 ? [b[0], b[1], b[2] + z, ...b.slice(3)] : b);
  const v = p => { const x = p[0] * a + p[2] * b, q = p[2] * a - p[0] * b, y = p[1] * c - q * d; return [s * (x * e - y * f), s * (x * f + y * e), p[1] * d + q * c]; }, P = p => { const q = v(p); return [h.x + q[0], h.y + q[1]]; };
  const E = blobs.map(b => { const o = P(b); let A = 0, B = 0, D = 0; for (const i of [0, 1, 2]) { const q = v([0, 1, 2].map(j => i === j ? b[3 + i] : 0)); A += q[0] * q[0]; B += q[0] * q[1]; D += q[1] * q[1]; } const d = A * D - B * B; return [...o, D / d, -B / d, A / d, sqrt(sqrt(d)) * 0.135 / s]; });
  const within = (x, y) => { let t = 0; for (const e of E) { const u = x - e[0], w = y - e[1]; t += exp(e[5] * (1 - sqrt(e[2] * u * u + 2 * e[3] * u * w + e[4] * w * w))); } return t > 1.49; };
  const o = P([0, 8, 6]), O = [];
  for (let i = 0; i < 40; i++) { const t = i / 40 * TAU - PI / 2, c = cos(t) * s, n = sin(t) * s; let lo = 20, hi = 90; for (let j = 0; j < 8; j++) { const m = (lo + hi) / 2; if (within(o[0] + c * m, o[1] + n * m)) lo = m; else hi = m; } O.push([o[0] + c * lo, o[1] + n * lo]); }
  // An ear swings out and down, most at its tip.
  const ear = (l, m) => curve(l.map(p => { const x = p[0] - 28, y = p[1] + 25, r = (h.ears + m * h.turn + (h.each ? h.each[+(m > 0)] : 0)) * clamp((x * 0.62 - y * 0.78 - 2) / 26), c = cos(r), n = sin(r); return P([m * (28 + x * c - y * n), -25 + x * n + y * c, p[2] - abs(r) * 8]); }), 0, 5);
  return { h, v, P, z, o, O: curve(O, 1, 2), ears: [-1, 1].map(m => [ear(EAR, m), ear(INNER, m), v([m * 30, -30, -14])[2] < -24]),
    skin: (x, y) => { let d = 6; for (const b of blobs) { const q = 1 - ((x - b[0]) / b[3]) ** 2 - ((y - b[1]) / b[4]) ** 2; if (q > 0) d = max(d, b[2] + b[5] * sqrt(q)); } return P([x, y, d]); } };
}
function head(g, c, late) {
  const { h, v, P, O, skin } = g, { px, line, big } = c, s = h.s, latte = h.latte, marks = (l, w, col, a) => l.forEach(k => { for (const m of [-1, 1]) if (v([m * k[2] * 0.6, k[3] * 0.5, 28])[2] > 4) mark(curve(list(2, ...k).map(p => skin(m * p[0], p[1])), 0, 4), w * px, col, a); });
  const ear = ([e, n]) => {
    fill(e, DARK); fill(n, latte ? (pale) : ink, 0.09);
    cx.save(); cx.beginPath(); cx.rect(-99, -99, 600, 600); O.forEach((p, i) => cx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); cx.clip('evenodd'); mark(e, c.w, line, 0, 0.85); cx.restore();
  };
  g.ears.forEach(e => e[2] && ear(e));
  fill(O, DARK); cx.save(); cx.clip();
  if (latte) {
    const n = P([0, 30, 50]), f = cx.createRadialGradient(...n, 8 * s, ...n, 80 * s), q = P([0, 33, 46 + g.z]); [0.3, 0.2, 0.08].forEach((a, i) => f.addColorStop(i / 2, `rgba(${pale},${a})`));
    trace(curve([...BLAZE.map(p => skin(...p)), ...BLAZE.slice(1, -1).reverse().map(p => skin(-p[0], p[1]))], 1, 4)); cx.closePath(); cx.moveTo(q[0] + 19 * s, q[1]); cx.arc(...q, 19 * s, 0, TAU); cx.fillStyle = f; cx.fill();
  }
  cx.restore(); edge(O, c.w, line); g.ears.forEach(e => e[2] || ear(e));
  cx.save(); cx.globalAlpha *= late; cx.save(); trace(O); cx.clip();
  marks(latte ? big ? TABBY.slice(1, 2) : [] : TABBY.slice(0, big ? 4 : 2), latte ? 1.1 : 1.6, ink, 0.8);
  for (const m of [-1, 1]) {
    // The far eye is narrower and sits a little further in.
    const n = v([m * 0.3, -0.06, 0.95])[2], k = mix(0.66, 1, clamp((n - 0.6) / 0.35)), pull = clamp(m * sin(h.yaw) / 0.4) * 4.2; if (n < 0.55) continue;
    const e = (a, b) => P([m * (22.8 - pull + 0.95 * a), 4 + b * k, 27 + pull * 0.5 - 0.3 * a]), lid = l => curve(blend(SHUT, l, h.open).map(p => e(p[0], p[1] + (p[0] + 0.09 * p[0] ** 2) * h.open * (1 - h.open))), 0, 5), up = lid(UP);
    if (h.open > 0.08) {
      const low = lid(LOW), x = (m * h.gx - (h.cross || 0)) * 3.6, y = h.gy * 2.6 - 0.3, disc = (r, t, col, dx = 0) => fill(times(20, i => e(x + dx + cos(i * TAU / 20) * r, y + sin(i * TAU / 20) * t)), col);
      cx.save(); fill([...up, ...low.slice().reverse()], DARK); cx.clip(); disc(10.6, 9.6, ink); disc(7.2 + 2.4 * h.wide, 7.9 + 1.5 * h.wide, '3,9,12'); (!h.each || h.open > 0.5) && disc(1.7, 1.7, '255,255,255', -m * 1.6); cx.restore();
      mark(low, 1.1 * px, line, 0, 0.3);
    }
    h.open < 0.3 ? mark(up, 1.9 * px, ink, 1, 0.35) : mark(up, 1.9 * px, line, 0, 0.35);
  }
  cx.restore();
  const F = p => P([p[0], p[1], p[2] + g.z]), l = h.lick;
  // The tongue comes out of the mouth and lies along the fur.
  if (l > 0.03) { const t = limb([[-1, 37, 53, 9], [-1.5, 37 + 7 * l, 56, 12], [-6 * l - 1, 37 + 14 * l, 55, 10]].map(p => [...F(p), p[3] * s])).out; fill(t, DARK); fill(t, pale, 0.8); }
  const nose = curve(list(3, -6.5, 25, 54, 0, 24, 56.5, 6.5, 25, 54, 4, 29.8, 55.5, 0, 32.8, 56, -4, 29.8, 55.5).map(F), 1, 3); fill(nose, latte ? DARK : ink); if (latte) edge(nose, 0.8 * px, `rgb(${pale})`);
  mark([[0, 32.8, 56], [0, 35, 55], [0, 37, 54]].map(F), 1.1 * px, pale, 0.9, 0.6);
  for (const m of [-1, 1]) {
    mark(curve([[0, 37, 54], [m * 4, 39.6, 53], [m * 8.5, 39, 49]].map(F), 0, 4), 1.2 * px, pale, 0.9);
    if (v([m * 15, 0, 25])[2] > 0) for (const [a, b, d, e, f] of big ? [[31, 36, 28, 61, 22], [34, 37, 33, 63, 34]] : [[33, 36, 31, 58, 29]]) mark(curve([[m * 14, a, 44], [m * b, d, 38], [m * e, f, 26]].map(F), 0, 5), 0.8 * px, pale, 0.6);
  }
  cx.restore();
}
// A leg or tail: a spine of [x, y, width], down one side, round the paw and back.
function limb(A, bow = 0) {
  const o = curve(A), W = curve(A.map((p, i) => [i * 10, p[2]])), [a, b] = sides(o, i => W[i][1] / 2).map(p => {
    // A sharp bend gives one crease, not a loop, and the skin over the joints has no corners.
    if (A[5]) {
      for (let i = 0; i < p.length - 3; i++) for (let j = p.length - 2; j > i + 1; j--) {
        const [x, y] = p[i], [z, w] = p[j], a = p[i + 1][0] - x, b = p[i + 1][1] - y, c = p[j + 1][0] - z, d = p[j + 1][1] - w, k = a * d - b * c, t = ((z - x) * d - (w - y) * c) / k, u = ((z - x) * b - (w - y) * a) / k;
        if (min(t, u) >= 0 && max(t, u) <= 1) { const X = [x + a * t, y + b * t], h = max(0, i - 2), n = min(p.length - 1, j + 3), A = p[h], B = p[n]; for (i = h; i < n; i++) { const t = (i - h) / (n - h); p[i] = mid(mid(A, X, t), mid(X, B, t), t); } break; }
      }
      times(4, () => p = p.map((q, i) => p[i + 1] && i ? mid(q, mid(p[i - 1], p[i + 1], 0.5), 0.6) : q));
    }
    return p;
  }), n = o.length - 1, e = o[n], x = a[n][0] - e[0], y = a[n][1] - e[1];
  // `bow`: the point of the elbow, on the far side; and the toes show.
  if (bow) (bow > 0 ? a : b).forEach((p, i) => { const q = o[bow > 0 ? i : n - i], k = 0.2 * abs(bow) * exp(-(((bow > 0 ? i : n - i) - 13) ** 2) / 5); p[0] += (p[0] - q[0]) * k; p[1] += (p[1] - q[1]) * k; });
  const toe = (u, w) => [e[0] + y * u + x * w, e[1] - x * u + y * w], N = bow ? 24 : 12, z = k => bow ? 1 + 0.16 * abs(bow) * (abs(sin(k / 6 * PI)) - 0.5) : 1;
  return { o, a, b, toe, fan: 1, out: [...a, ...times(N - 1, k => toe(sin((k + 1) / N * PI) * z(k + 1), cos((k + 1) / N * PI))), ...b] };
}
// `cut`: where the two lines begin; `from` draws the lower part alone. Bands are counted from the paw.
function drawLimb(l, c, bands, white, paw, from = 0) {
  const q = l.out, n = q.length - 1, o = q.slice(from + 1, n - from), [f, g] = l.cut || [0, 0];
  fill(o, DARK); if (white) fill(o, white, 0);
  // One round line through the middles of the steps; both ends fade into the body.
  const v = cx.globalAlpha, fade = i => clamp(min(i - f, n - i - g) / 7);
  cx.lineWidth = c.w; cx.strokeStyle = c.line;
  for (let i = from + 1; i < n - from;) { const a = fade(i); cx.globalAlpha = v * a; cx.beginPath(); cx.moveTo(...mid(q[i - 1], q[i], 0.5)); do cx.quadraticCurveTo(...q[i], ...mid(q[i], q[++i], 0.5)); while (a + fade(i) === 2 && i < n - from); cx.stroke(); }
  cx.globalAlpha = v;
  for (const i of bands) { const [q, p] = l.o.slice(-i - 2), g = l.a[l.a.length - 1 - i], b = l.b[i], a = mid(g, b, 0.2); mark(curve([a, [p[0] * 3 - q[0] * 2, p[1] * 3 - q[1] * 2], mid(g, b, 0.75)], 0, 4), 1.4 * c.px, ink, 0.7); }
  if (paw && c.big) for (const k of [-0.5, 0, 0.5]) mark([l.toe(0.42, k), l.toe(0.7, k * l.fan), l.toe(0.94 - k * k * 0.6, k * l.fan)], c.px, ink, 0.7);
}

/* Where everything is: Mocha's back and Latte's, upright and leaning in; Latte's bib;
   Mocha's near foreleg at rest, drawn back, coming down on the point, holding it. */
const MB = [list(2, 108, 206, 92, 234, 62, 239, 32, 264, 15, 308, 22, 356, 120, 370, 204, 360, 211, 322, 203, 286, 184, 252, 172, 210), list(2, 110, 226, 90, 246, 62, 244, 32, 266, 14, 310, 22, 356, 120, 370, 206, 360, 214, 322, 208, 288, 194, 262, 178, 226), list(2, 112, 270, 90, 258, 60, 256, 32, 274, 14, 314, 22, 356, 120, 370, 214, 360, 226, 328, 220, 300, 204, 282, 180, 272)];
const LB = [list(2, 246, 160, 243, 206, 230, 244, 223, 300, 226, 362, 290, 370, 356, 358, 372, 312, 354, 262, 322, 226, 300, 200, 296, 160), list(2, 172, 164, 200, 210, 211, 254, 218, 304, 224, 362, 290, 370, 358, 358, 375, 306, 366, 246, 336, 182, 282, 136, 214, 112), list(2, 176, 262, 190, 288, 204, 312, 216, 336, 228, 362, 290, 370, 366, 360, 390, 328, 382, 288, 346, 256, 292, 236, 238, 214)];
const BIB = [list(2, 240, 180, 300, 180, 311, 226, 332, 268, 326, 306, 306, 304, 291, 286, 276, 304, 256, 304, 247, 266, 235, 226), list(2, 176, 170, 226, 130, 294, 186, 330, 262, 324, 306, 304, 304, 288, 286, 272, 304, 250, 304, 234, 266, 214, 224), list(2, 186, 262, 236, 226, 270, 246, 296, 276, 308, 312, 300, 334, 286, 336, 270, 336, 252, 332, 234, 308, 214, 276)];
const PAW = [[130, 280, 42, 121, 304, 34, 116, 328, 27, 112, 347, 29, 111, 355, 32], [134, 276, 42, 118, 296, 35, 104, 310, 29, 92, 318, 26, 80, 324, 31], [132, 276, 42, 108, 288, 35, 86, 296, 29, 66, 306, 25, 53, 319, 31], [136, 286, 40, 124, 308, 33, 117, 328, 27, 118, 346, 29, 121, 355, 32]].map(a => list(3, ...a));
const LEGS = [[178, 282, 40, 180, 306, 33, 176, 328, 27, 173, 347, 29, 172, 356, 32], [310, 268, 36, 316, 300, 30, 313, 328, 24, 316, 347, 29, 317, 354, 32], [266, 264, 38, 264, 298, 30, 265, 328, 24, 261, 347, 29, 260, 355, 32], [250, 258, 42, 246, 294, 34, 258, 328, 26, 257, 347, 31, 256, 355, 34], [287, 300, 24, 286, 308, 29, 284, 316, 31, 281, 323, 32, 278, 328, 33], [258, 300, 24, 256, 308, 29, 253, 316, 31, 249, 323, 32, 245, 328, 33], [126, 306, 38, 116, 322, 34, 112, 336, 30, 115, 348, 30, 118, 354, 33], [172, 306, 38, 180, 322, 34, 183, 336, 30, 180, 348, 30, 176, 354, 33]].map(a => list(3, ...a));
const TAIL = list(3, 34, 318, 18, 16, 340, 17, 11, 366, 16, 19, 388, 14, 37, 396, 11), HIND = limb(list(3, 46, 342, 30, 62, 346, 26, 78, 349, 25)), HAUNCH = curve(list(2, 40, 284, 66, 266, 96, 276, 108, 304, 98, 332, 78, 338));
// The bed: a low round cushion with a scalloped front.
const PAD = times(84, i => { const a = i * TAU / 84, n = sin(a), e = abs(n) ** 0.6; return [200 + 188 * cos(a), 358 + (n > 0 ? 26 * e + 10 * sqrt(abs(sin(a * 7))) : -32 * e)]; });
// Steps of the near foreleg: second, pose.
const REACH = list(2, 0, 0, 5.05, 0, 5.4, 1, 5.66, 2, 6.14, 3, 12.1, 3, 12.7, 0, PASS, 0);
// The point's flight: second, x, y. Over the ears and round Mocha's face, never across.
const PATH = list(3, 0, 60, 84, 0.45, 68, 66, 0.95, 134, 24, 1.45, 254, 10, 1.95, 350, 54, 2.45, 364, 96, 2.8, 346, 44, 3.1, 240, 6, 3.4, 116, 18, 3.62, 46, 104, 3.82, 38, 196, 3.99, 47, 206, 4.05, 30, 178, 4.22, 18, 98, 4.5, 54, 34, 4.75, 62, 34, 5, 38, 92, 5.25, 20, 196, 5.5, 26, 284, 5.68, 48, 336, 5.84, 96, 351, 6, 138, 350, 6.15, 146, 349, 6.4, 147, 349, 11.6, 147, 349, 11.75, 152, 346, 11.9, 142, 351, 12.05, 151, 352, 12.3, 128, 384, 12.55, 52, 370, 12.75, 14, 280, 12.95, 26, 164);
const span = (T, a, b, c, d) => smooth(a, b, T) * (1 - smooth(c, d, T)), blink = (T, ...at) => 1 - max(...at.map(t => 1 - smooth(0.03, 0.07, abs(T - t))));
// A smooth run through keys [time, ...values], at rest at both ends.
function glide(P, T) {
  let i = 0; while (i < P.length - 2 && P[i + 1][0] <= T) i++;
  const a = P[i - 1], b = P[i], c = P[i + 1], d = P[i + 2], h = c[0] - b[0], t = clamp((T - b[0]) / h), u = t * t, v = u * t;
  return b.slice(1).map((y, j) => { j++; return y + (3 * u - 2 * v) * (c[j] - y) + (a ? (v - 2 * u + t) * h * (c[j] - a[j]) / (c[0] - a[0]) : 0) + (d ? (v - u) * h * (d[j] - y) / (d[0] - b[0]) : 0); });
}
const AIR = [-1, 0, 1].flatMap(k => PATH.map(p => [p[0] + k * PASS, p[1], p[2]]));
function fly(T) {
  T = (T + PASS) % PASS; const w = 3 - 3 * max(span(T, 3.6, 3.8, 4, 4.3), span(T, 5, 5.6, 12.1, 12.8));
  return glide(AIR, T).map((v, j) => v + w * sin(T / PASS * TAU * (j * 3 + 9) + j + 1));
}
// Eyes go first, then ears, then the head.
function watch(h, T, lag) {
  const [now, soon, was] = [0.25, 0.5, 1].map(l => { const d = fly(T - lag * l); return [tanh((d[0] - h.x) / 120), tanh((d[1] - h.y + 14) / 120)]; });
  return assign(h, { yaw: 0.46 * was[0], pitch: -0.3 * was[1], roll: 0.12 * was[0], turn: 0.16 * soon[0], ears: 0, muz: 0, gx: 1.95 * now[0] - 1.2 * was[0], gy: 1.8 * now[1] - 1.2 * was[1] });
}
// One lick: how far the tongue is out, how high the head.
const lick = n => [n < 0.62 ? sin(PI * n / 0.62) ** 0.7 : 0, smooth(0.05, 0.62, n) - smooth(0.62, 1, n)];
const go = (o, a, r, m) => [o[0] + m * sin(a) * r, o[1] + cos(a) * r];
// The story's one swat. Keys of upper arm, its length, forearm, its length, wrist, shoulder: angles from straight down, outwards.
function swipe(stand, t) {
  const rest = [0.193622, 43.655763, 0.193622, 60.286529, 0, 0], tuck = [-0.2, 38, 0.6, 52, -0.4, 0.15], fold = [-0.05, 40, 0.9, 50, -0.5, 0.4], half = [0.262323, 38.572283, 1.768834, 51.130701, -0.25, 1], hit = k => [1.344903, 37.584567, 2.41334, 49.821403, k, 1], Q = [131, 253], S = [120.527803, 242.140556];
  const [a, Y, b, Z, droop, lift] = glide([rest, tuck, fold, half, hit(0), hit(-0.197632), hit(-0.197632), half, fold, tuck, rest].map((k, i) => [[0, 0.08, 0.2, 0.28, 0.36, 0.42, 0.47, 0.57, 0.66, 0.74, 0.81][i], ...k]), t), u = smooth(0, 0.08, t) * (1 - smooth(0.74, 0.81, t));
  const O = mid(Q, S, lift), E = go(O, a, Y, -1), g = min(26, Z / 2), W = go(E, b, Z - g, -1), soft = mid(E, mid(O, W, 0.5), 0.25), up = mid(stand[0], stand[1], -0.8);
  return assign(limb(blend([[up[0], up[1], 9], ...stand], [[...mid(O, [140, 214], 0.5), 50], [...O, 45], [...soft, 40], [...mid(soft, W, 0.5), 33], [...W, 29.5], [...go(W, b + droop, g, -1), 33 + 5 * lift]], u)), { cut: [6 - u * (6 - 5 * lift) + 10 * lift * 0.731200, 6 + u], up: u, fan: 1 + 0.4 * lift, Q, shove: [O[0] - Q[0], O[1] - Q[1]].map(v => v * u) });
}
/* A reach, as cats do it. The body first leans over the other foreleg. The wrist leads, paw hanging; the elbow stays by the ribs,
   a little under the line from the shoulder to the wrist; the shoulder rolls forward and the leg opens towards the point, almost
   straight; the paw flicks up and comes down on it; and home by the same arc. Keys of [second, where the wrist is seen from the
   shoulder: angle from straight down, outwards, and distance; the bend, half of what the elbow lacks to be straight; the angle of
   the paw; the shoulder]. For a near point the shoulder draws back instead, and the leg comes towards us, so it looks shorter.
   kind: 1 at the side or above, 2 a swipe, 3 a press on the cushion, 5 a pat before the chest, the wrist bent down. */
const LAND = [0, 0.62, 0.6, 0.6, 0, 0.54];
// Where a paw goes for a point: angle, distance, and by how much it will miss.
function goal(kind, i, P, [x, y]) {
  const m = i ? 1 : -1, u = m * (P[0] - x), T = kind === 5 ? [x + m * clamp(u, -30, 30), max(y + 46, P[1])] : P, a = atan2(m * (T[0] - x), T[1] - y), over = a < -1.5 || a > 2.6, A = over ? 2.6 : max(kind > 2 ? -0.5 : 0.5, a), d = max(over ? 104 : kind < 3 ? 66 : 46, min(120 + 14 * smooth(2.1, 2.6, A), dist(T, [x, y])));
  const tip = go([x, y], A, d, m); return [A, d, dist(tip, P), tip];
}
// The paw for a point, and what it does: the nearest, mostly.
const FACE = [[138, 203, 50], [270, 160, 46]];
const plan = (P, roots, luck, v, c) => roots.map((r, i) => {
  const u = (i ? 1 : -1) * (P[0] - r[0]), h = P[1] - r[1], k = P[1] > 316 ? 3 : h > -52 && u < 30 && u > -44 ? 5 : v > 450 ? 2 : 1, g = goal(k, i, P, r), lim = k === 5 ? 130 : h < -70 && abs(u) < 90 ? u < -8 ? 85 : 130 : 50, bar = k < 3 && dist(P, FACE[c]) < FACE[c][2] || P[1] < 300 && (c ? P[0] < 128 : P[0] > 268 || dist(P, FACE[1]) < 56) || g[2] > 30 && dist(g[3], FACE[1 - c]) < FACE[1 - c][2];
  const inner = (c ? !i : i) && g[0] === 2.6; return { i, k, lim, bar, ok: g[2] < lim && !bar && !inner, cost: (inner && 999) + (k === 5 ? 0.4 : 1) * g[2] + 0.3 * dist(P, r) + luck[i] };
}).sort((a, b) => a.cost - b.cost)[0];
function reach(kind, i, [A, far], [x, y, size], stand, t, taps, from) {
  const m = i ? 1 : -1, Q = [x, y], mocha = size > 1, ang = (p, o) => atan2(m * (p[0] - o[0]), p[1] - o[1]), side = kind < 3;
  const r0 = dist(stand[3], Q), h0 = ang(stand[3], Q), up1 = (mocha ? 14 : 8) * smooth(1.3, 2.2, A), S0 = go([x, y - up1], A, mix(-12, 9, smooth(48, 76, far)), m), B = go(go(Q, A, far, m), A - 0.1, -25, m), R = dist(B, S0), H = ang(B, S0), rest = [h0, r0, 0.05, ang(stand[4], stand[3]), 0];
  const hang = [mix(h0, H, 0.12), 0.86 * r0, 0.25, -0.1, 0.25], tall2 = smooth(1.7, 2.4, A), lift = [mix(h0, H, 0.6), mix(mix(0.74 * r0, R, 0.55), 0.5 * r0, tall2), 0.4 + 0.3 * tall2, 0.45 * A, 0.7], flat1 = side ? exp(-(((A - 1.5) / 0.55) ** 2)) : 0, hit = [H, R, 0.25 + 0.2 * flat1, side ? A - 0.1 - 0.3 * flat1 : 0.05, 1], over = side ? [H + 0.08, R - 2, 0.2, A + 0.35, 1] : [H, R - (kind > 3 ? 9 : 16), 0.3, 0.35, 1];
  const hits = times(taps, j => (from ? 0 : LAND[kind]) + 0.24 * j), h = hits[hits.length - 1] + 0.06, end = h + 0.42;
  // `from`: the point has gone, so the leg goes home from where it is.
  const now = glide([...from ? [[0, ...from]] : [[0, ...rest], [0.12, ...rest], [0.24, ...hang], [0.1 + hits[0] / 2, ...lift], ...hits.flatMap((x, j) => [[x - 0.07, ...j ? mid(hit, over, 0.8) : over], [x, ...hit]]), [h, ...hit]], ...from && from[4] < 0.6 ? [] : [[h + 0.16, ...lift]], [end - 0.1, ...hang], [end, ...rest]], t), [a, d, bend, paw, roll] = now;
  const u = (from ? from.u : smooth(0.12, 0.24, t)) * (1 - smooth(end - 0.1, end, t)), S = mid(Q, S0, roll), W = go(S, a, d, m), E = go(mid(S, W, 0.48), a - PI / 2, d / 2 * tan(bend), m), tip = go(W, paw, 17, m), up = mid(stand[0], stand[1], -0.8);
  return assign(limb(blend([[up[0], up[1], 9], ...stand], [go(S, a, -6, m), mid(S, E, 0.5), mid(E, mid(S, W, 0.5), 0.3), mid(E, W, 0.6), W, tip].map((p, i) => [...p, [mocha ? i ? 28 : 38 : 26, mocha && i ? 30 : 38, 33, 25, 22, 31][i] * size]), u), u && m * u), { up: u, S, W, now, tip, hit: hits, end, fan: 1 + 0.3 * roll, Q, shove: [S[0] - Q[0], S[1] - Q[1]].map(v => v * u), cut: i ? [6 + 5 * u, 6 + 4 * u] : [6 + 4 * u, 6 + 5 * u], high: roll * smooth(1, 2.1, A), lean: from ? 0 : t < 0.3 ? -1 : t < h ? -0.4 : 0, pat: +(kind > 4) * roll, dy: from ? 0 : roll * cos(A) });
}
// The story lasts PASS, told in a second less: the wait at the right is hurried.
function pose(s, transfer) {
  const r = s.run % (PASS - 1), T = r + smooth(1.1, 3.1, r), doze = span(T, 5.72, 6.3, 12.55, 13.1), flat = span(T, 6.32, 6.9, 12.05, 12.4), lean = span(T, 6.1, 7.05, 12.2, 12.8), sleep = span(T, 8.3, 9.1, 12, 12.5), breath = sin(T / PASS * TAU * 5), up = span(T, 3.72, 3.98, 4.1, 4.6), dip = span(T, 3.5, 3.72, 3.76, 3.95) + 0.8 * span(T, 5, 5.5, 5.6, 6);
  // When a mouse takes over the keyboard preview, begin at the same light
  // and sleeping depth. The ordinary springs can then wake the cats in order.
  if (transfer) {
    const L = s.L = initial();
    L.rest = s.d;
    L.dark = s.dark;
    L.nt = s.dark;
    L.br = L.bl = T / PASS * TAU * 5;
    L.ms = [s.m.h.open, 0];
    L.ks = [s.l.h.open, 0];
    L.flat = [flat, 0];
    L.sleep = [sleep, 0];
    L.tuck = [sleep, 0];
    for (const [key, value] of [['doze', doze], ['lean', lean], ['nod', sleep], ['nk', sleep]]) {
      L[key] = [value, 0];
      L[key + 2] = [value, 0];
    }
    return;
  }
  // Two slow licks: the tongue drags up the fur, Latte's head rising with it, then goes in as the head comes down.
  const [l, rise] = lick(clamp((T - 7) / 1.3) * 2 % 1);
  const m = watch({ x: 138 + 4 * dip + 8 * up, y: 200 - 4 * up + 5 * dip, s: 1.15 }, T, 0.16), k = watch({ x: 270, y: 146, s: 1.07, latte: 1 }, T, 0.34);
  m.open = blink(T, 2.6, 4.6) * (1 - span(T, 6.18, 6.45, 11.98, 12.06)); k.open = blink(T, 0.65, 5.3) * (1 - span(T, 6.7, 6.95, 12.25, 12.45)); m.wide = k.wide = T > 11.9 ? exp((11.9 - T) * 3) : 0;
  const flick = 9 * sin(T * 9) * span(T, 2.9, 3.2, 3.8, 4.2) + 7 * span(T, 0.7, 0.95, 1, 1.5) + 6 * span(T, 10, 10.3, 10.4, 11);
  let i = 0; while (REACH[i + 1][0] <= T) i++;
  const near = blend(blend(PAW[REACH[i][1]], PAW[REACH[i + 1][1]], smooth(REACH[i][0], REACH[i + 1][0], T)), LEGS[6], sleep), hit = T - 3.57;
  assign(s, { veil: 0, d: fly(T), hit: max(T > 3.99 ? exp((3.99 - T) * 6) : 0, T > 11.95 ? 0.6 * exp((11.95 - T) * 6) : 0), dusk: still || !LOOP ? 0 : min(clamp((T - 6.2) / 1.5), clamp((12.2 - T) / 0.26), clamp(s.k * 5 - 4)), warm: span(T, 5.9, 6.6, 11.9, 12.2) * (0.88 + 0.12 * breath) });
  put(s, m, k, doze, lean, flat, sleep, breath, flick, l * lean, rise, 0, 0, [limb(blend(LEGS[1], LEGS[4], sleep)), limb(blend(blend(LEGS[2], LEGS[3], lean), LEGS[5], sleep)), limb(blend(LEGS[0], LEGS[7], sleep)), hit > 0 && hit < 0.86 ? swipe(near, hit) : limb(near)]);
}
const toward = (h, o, t) => { for (const k in o) h[k] = mix(h[k], o[k], t); return h; };
// Shoulders follow the head, the back breathes, the tail's tip flicks.
const BELLY = [[14, 8], [16, -6], [-6, -6], [-16, -22], [-10, -8], [-5, 12]];
function put(s, m, k, doze, lean, flat, sleep, breath, flick, l, rise, mq, kq, legs, live) {
  const { nod, nk = nod, sway = [], bk = breath, veer } = live || { nod: sleep }, dip = live ? 1.8 : 1;
  toward(m, { x: 138, y: 230, yaw: -0.08, pitch: -0.34, roll: 0.03, turn: mq }, doze); toward(k, { x: 182, y: 128 - 8 * rise * dip, yaw: -0.55, pitch: -0.3 + 0.12 * rise * dip, roll: -0.2, ears: 0.3, turn: kq, muz: 5 }, lean);
  // Asleep: Mocha's chin on the paws, Latte's head on Mocha.
  toward(m, { x: 140, y: 282 + breath, yaw: -0.16, pitch: -0.2, roll: 0.05 }, nod); toward(k, { x: 208, y: 222 + 1.6 * bk, yaw: -0.4, pitch: -0.3, roll: -0.24, muz: 2, ears: 0.6 }, nk);
  m.x += 8 * flat * (1 - nod); m.y += 4 * l; m.roll += 0.07 * l; m.pitch -= 0.04 * l; m.ears = (0.3 - 0.05 * nod) * flat; m.turn += 0.16 * flat; if (live) { const { up, ear } = live; m.ears = m.ears * (1 - up[0]) + ear[0]; k.ears = k.ears * (1 - up[1]) + ear[1]; m.x += 1.2 * sway[0]; k.x += 1.2 * sway[1]; } k.y -= 10 * sin(PI * clamp(lean)) * (1 - sleep) * (live ? 1 - 0.7 * live.up[1] : 1); k.lick = l;
  const back = (B, t, h, x, y, L, br = breath, w = 0, v = 0) => curve(blend(blend(B[0], B[1], t), B[2], sleep).map((p, i) => { const e = min(i, 11 - i), f = [1, 0.7, 0.25][e] || 0, q = [p[0] + (h.x - x) * f, p[1] + (h.y - y) * f * 0.8 - (e > 1 && e < 5 ? br * (0.9 + sleep) : 0)]; if (live && e > 1) { q[0] += (w - (i > 6 && 9 * v * tall(q))) * tall(q) + (i > 5 ? 1.5 : -1.5) * br * (e < 5); } for (const l of L) if (l.shove) { const g = 2 * exp(-((dist(p, l.Q) / 55) ** 2)); q[0] += g * l.shove[0]; q[1] += (g - (e < 4 && 0.35)) * l.shove[1]; } return q; }), 1);
  assign(s, { atop: lean > 0.02, m: shape(m), l: shape(k), mb: back(MB, doze, m, mix(138 + 8 * flat, 140, sleep), mix(mix(200, 230, doze), 282, sleep), legs.slice(2), breath, sway[0], veer), lb: back(LB, lean, k, mix(mix(270, 182, lean), 208, sleep), mix(mix(146, 128, lean), 222, sleep), legs.slice(0, 2), bk, sway[1]), bib: curve(blend(blend(BIB[0], BIB[1], lean), BIB[2], sleep).map((p, i) => [p[0] - (abs(i - 3.5) < 1 && 30 * (legs[0].up || 0) ** 2), p[1] - (i > 3 && i < 9 && i !== 6 && 36 * (legs[+(i > 5)].up || 0))]).map((p, i) => { if (!live) return p; const d = BELLY[i - 1], u = legs[0].up || 0, [x, y] = d ? BIB[0][i].map((v, j) => mix(p[j], v + d[j], u)) : p; return [x + sway[1] * tall([x, y]), y]; }), 1, 5), legs, tail: limb(TAIL.map((p, i) => [p[0] + flick * (i / 4) ** 2, p[1] - abs(flick) * 0.5 * (i / 4) ** 2, p[2]])) });
}

/* With a mouse: no timeline, only what the cats want now, and springs that take them there. */
const any = (a, b) => a + random() * (b - a), dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1]), tall = p => clamp((345 - p[1]) / 110);
// One spring, critically damped, exact for any step.
function spring(L, k, to, w, dt = L.dt) {
  const a = L[k] || (L[k] = [to, 0]), e = a[0] - to, c = a[1] + w * e, x = exp(-w * dt); a[0] = to + (e + c * dt) * x; a[1] = (a[1] - w * c * dt) * x; return a[0];
}
// Two in a row start and stop softly. A loose one swings past, a little, before it rests.
const ease2 = (L, k, to, w) => spring(L, k + 2, spring(L, k, to, w), w), loose = (L, k, to, w, z = 0.45) => { const a = L[k] || (L[k] = [to, 0]); a[1] += (w * w * (to - a[0]) - 2 * z * w * a[1]) * L.dt; return a[0] += a[1] * L.dt; };
/* Looking, as cats do: the eyes jump to the point and hold; the head follows a moment later, if it is worth the turn; the ears
   swivel one after the other, the near one first; then all is still. Each cat has its own moments. */
function look(L, n, h, D, w) {
  const G = L['G' + n] || (L['G' + n] = { e: D, c: D, o: [D, D], to: [9e9, 9e9], te: 0, th: 0 }), t = L.t, X = p => tanh((p[0] - h.x) / 105), Y = p => tanh((p[1] - h.y - 4) / 105);
  if (t > G.te && dist(D, G.e) > 8) {
    G.e = D; G.te = t + any(0.07, 0.2);
    if (!G.th && dist(D, G.c) > 18) { G.th = t + any(0.08, 0.15); const i = +(D[0] > h.x); G.to[i] = G.th + any(0, 0.06); G.to[1 - i] = G.to[i] + any(0.09, 0.2); }
  }
  if (G.th && t > G.th) { G.c = G.e; G.th = 0; }
  const x = ease2(L, n + 'x', X(G.c), w), y = ease2(L, n + 'y', Y(G.c), w), eye = (k, d, u, v) => clamp((spring(L, n + k, 1.15 * tanh(d / 55) + 0.9 * u, 60) - 0.9 * v) / 2.8 + 0.5) * 2.8 - 1.4;
  return assign(h, { yaw: 0.56 * x, pitch: -0.42 * y, roll: 0.13 * x, turn: 0, ears: 0, muz: 0, gx: eye('u', G.e[0] - h.x, X(G.e), x), gy: eye('v', G.e[1] - h.y - 4, Y(G.e), y), cross: 0.6 * exp(-((dist(G.e, [h.x, h.y]) / 60) ** 2)), x: h.x + 0.4 * w * x, y: h.y + 0.35 * w * y,
    each: G.o.map((p, i) => { if (t > G.to[i]) { G.o[i] = G.e; G.to[i] = 9e9; } return (i ? 0.2 : -0.2) * ease2(L, n + 'o' + i, X(G.o[i]), 26) + spring(L, n + 'q' + i, 0, 20); }) });
}
// Two forelegs of one cat, one at a time. `go`: which, and how; P: where the point is heading. It may miss.
function arms(L, n, roots, stand, D, P, go, ready, calm) {
  const A = L[n], out = stand.map(p => limb(p)), aim = () => goal(A.kind, A.on, P, roots[A.on]);
  A.lean = A.high = A.dy = A.pat = 0;
  if (go && A.on < 0) { assign(A, { on: go.i, kind: go.k, lim: go.lim + 30, at: 0, t: 0, done: 0, q: calm ? any(0.8, 1) : any(0.92, 1.2), taps: go.k === 2 ? 1 : any(1.3, 4) | 0, luck: [any(0, 30), any(0, 30)] }); A.wide = 0; const g = aim(); A.px = [g[0], 0]; A.py = [g[1], 0]; }
  if (A.on >= 0) {
    const i = A.on, g = aim(), o = out[i] = reach(A.kind, i, [A.px[0], A.py[0]], roots[i], stand[i], A.t += L.dt * A.q, A.taps, A.at), next = o.hit[A.done];
    if (!A.at && A.t < o.end - 0.45) { spring(A, 'px', g[0], 16, L.dt); spring(A, 'py', g[1], 16, L.dt); }
    if (A.t > next - 0.02 && (dist(o.tip, D) < 27 ? L.hit = 1 : A.t > next + 0.05)) { if (!A.at && dist(o.tip, D) > 60) { A.taps = A.done + 1; A.wide = 1; } A.done++; }
    // The point has gone, or the light: slow down, and home from there.
    if (!A.at && A.t < o.end - 0.42 && (!ready || g[2] > A.lim)) { A.q *= 1 - 24 * L.dt; if (A.q < 0.5) assign(A, { at: assign(o.now, { u: o.up }), t: 0, q: 1, done: 1, taps: 1 }); }
    const m = i ? 1 : -1; A.lean = o.lean * m; A.high = -o.high * m; A.dy = o.dy; A.pat = o.pat;
    if (A.t > o.end) { A.on = -1; A.cool = L.t + (A.wide ? any(0.7, 1.4) : any(0.05, 0.26)); }
  }
  return out;
}
// Lids: quick blinks, and now and then a slow one.
function lids(L, k, busy) {
  const B = L[k] || (L[k] = { at: L.t + any(1, 4), slow: 0 }), t = L.t - B.at, [a, b, c] = B.slow ? [0.24, 0.4, 0.85] : [0.06, 0.08, 0.18];
  if (busy && t < -0.1) B.at += L.dt; if (t > c) assign(B, { at: L.t + any(1.8, 6), slow: random() < 0.35 });
  return 1 - smooth(0, a, t) * (1 - smooth(b, c, t));
}
const initial = () => ({ t: 0, z: 0, n: 0, licks: 2, hit: 0, ph: 0, br: 0, bl: 2, up: 9, nt: 0, rest: [60, 84], see: [0, 0], join: [-1, 0], m: { on: -1, cool: 0, luck: [0, 9] }, l: { on: -1, cool: 0, luck: [9, 0] }, next: [2, 3.7, 1], dark: 0 });
function play(s, dt) {
  const L = s.L = s.L || initial(), held = s.hold === 1, M = s.mouse ? [(s.mouse[0] - s.x) / s.q + 200, (s.mouse[1] - s.y) / s.q + 208] : L.rest;
  L.dt = dt || 1e-4; L.t += dt;
  // Just opened, they have a moment in the light with whoever found them, however still the mouse: the engine's idle clock waits.
  L.met = s.k === 1 ? (L.met || 0) + dt : 0; if (L.met < 1.9 && s.idle > 1.15) s.idle = 1.15; L.z = s.idle || 0;
  // Left for the caption, the point stays near, or slips between Mocha's paws.
  if (held) L.rest = M[0] < 240 && M[1] > 325 ? [147, 349] : M.map(v => min(385, max(9, v)));
  const D = mid(L.rest, M, ease(s.hold || 0)), v = L.d ? D.map((v, i) => min(2500, max(-2500, (v - L.d[i]) / L.dt))) : [0, 0]; L.d = D;
  spring(L, 'vx', v[0], 28); spring(L, 'vy', v[1], 28); const fast = min(1, spring(L, 'f1', hypot(...v), 9) / 900);
  // Lights: going down, down, or back up.
  // Waking is as deep as the sleep was: from a doze only the eyes come back, and the lamp hardly flares.
  const dark = s.dark || 0, night = dark > L.dark || dark === 1, get = k => (L[k] || [0])[0]; if (L.dark && !night && L.nt) { L.up = max(get('nod2'), get('sleep')) > 0.5 ? 0 : 0.6 - 0.3 * max(get('lean2'), get('doze2')); L.hit = 0.6 * min(1, 3 * L.dark); if (!L.up) L.calm = L.t + 1.5; } L.dark = dark; L.nt = night ? L.nt + dt : 0; L.up += dt;
  const nt = L.nt, E = ease(dark), near = dist(D, [138, 230]) < 125;
  L.ph += dt * 10; L.hit *= exp(-6 * dt); L.br += dt * mix(2.1, 1.5, E) * (1 + 0.15 * sin(L.t * 0.37)); L.bl += dt * mix(1.75, 1.3, E) * (1 + 0.15 * sin(L.t * 0.29));
  const own = spring(L, 'own', +(L.z > 1 && abs(D[0] - 146) < 60 && D[1] > 306 && D[1] < 394), L.z > 1 ? 8 : 25);
  /* To sleep: slow blinks, a look away; Mocha sinks, Latte leans over for a few licks; then chests go down, paws are tucked,
     and last the heads. Awake: ears, eyes, heads, and then the rest. */
  // Woken in the middle of a lick, she finishes it first, or her head would drop at once.
  if (!night) { if (L.n % 1) L.n = min(Math.ceil(L.n), L.n + dt * 2.5); else L.licks = any(2, 4) | 0, L.n = 0; }
  const lean0 = get('lean'), nod0 = get('nod2'), tuck0 = get('tuck'), doze = ease2(L, 'doze', +(nt > 0.7 || lean0 > 0.35), night ? 9 : 14), lean = ease2(L, 'lean', +(nt > 1 && doze > 0.4 || get('sleep') > 0.4), night ? 6.5 : 14), flat = spring(L, 'flat', +(night && lean > 0.1), night ? 8 : 16);
  if (night && lean > 0.9 && L.n < L.licks) L.n = min(L.licks, L.n + dt * 1.5);
  const sleep = spring(L, 'sleep', +(night ? L.n >= L.licks : tuck0 > 0.6 || L.up < 0.4 && get('sleep') > 0.5), night ? 4.5 : 7), tuck = spring(L, 'tuck', +(night ? sleep > 0.5 : nod0 > 0.6 || L.up < 0.5 && tuck0 > 0.5), night ? 7 : 9), nod = ease2(L, 'nod', +(night ? tuck > 0.6 : L.up < 0.58 && nod0 > 0.5), night ? 6 : 10), low = [nod, ease2(L, 'nk', +(night ? nod > 0.35 : L.up < 0.42 && get('nk2') > 0.5), night ? 5 : 11)].map(n => mix(0.4 * sleep, 1, n));
  const [l, rise] = lick(L.n % 1), wet = clamp(spring(L, 'wet', +night, 25)), breath = sin(L.br), bk = sin(L.bl), up = [0, 0.14].map((d, i) => spring(L, 'up' + i, +(!night && L.up > d), night ? 6 : 28));
  // Something small stirs now and then: one ear, or the tip of the tail, more so when the point is near.
  ['m', 'k', 0].forEach((c, i) => { if (L.t > L.next[i]) { L.next[i] = L.t + (c ? any(3, 9) : near && !night ? any(0.3, 1.1) : any(2, 6)) * (night ? 2 : 1); const a = c ? L[c + 'q' + (any(0, 2) | 0)] : L['tip']; if (a) a[1] += c ? any(9, 14) : any(90, near ? 260 : 170) * (random() < 0.5 ? -1 : 1) * (night ? 0.4 : 1); } });
  const flick = loose(L, 'tip', 0, 8, 0.3) + 8 * fast * sin(L.ph);
  // Tired, they look away from the point: Mocha down at the bed, Latte at Mocha.
  const m = look(L, 'm', { x: 138, y: 200, s: 1.15 }, nt > 0.35 ? [70, 320] : D, 20 * (1 + 0.5 * fast)), k = look(L, 'k', { x: 270, y: 146, s: 1.07, latte: 1 }, nt > 0.6 ? [150, 240] : D, 15 * (1 + 0.5 * fast)), ready = s.k > 0.96 && !night && L.t > (L.calm || 0) && L.z < 1.2 && doze < 0.2 && lean < 0.05;
  // The weight: over the other foreleg before a paw leaves the bed, and back, with a little swing.
  // Before he lies down Mocha treads the cushion, as cats do: one forepaw, then the other, toes spread, shoulders rocking.
  const tread = spring(L, 'kn', +(night && nt > 0.3 && L.n < L.licks), 5) * (1 - sleep), kn = [1, -1].map(m => tread * max(0, m * sin(L.kp = (L.kp || 0) + dt * 3.1)) ** 1.5);
  const lm = L.m, lk = L.l, sway = [loose(L, 'sm', 6 * (lm.lean || 0) + 5 * (kn[1] - kn[0]), 15), loose(L, 'sk', 6 * (lk.lean || 0), 11)], drop = [loose(L, 'dm', 4 * (lm.dy || 0), 15), loose(L, 'dk', 4 * (lk.dy || 0), 11)], fold = (a, b) => a.map((p, i) => mid(p, b[i], mix(sleep, tuck, i / 4))), stand = (P, j) => P.map(p => [p[0] + sway[j] * tall(p), p[1] + drop[j] * tall(p), p[2]]);
  // Forelegs at rest close round the point when it lies between them.
  const hx = spring(L, 'hx', min(34, max(-34, D[0] - 147)), 9), hy = spring(L, 'hy', min(8, max(-24, D[1] - 349)), 9), perch = (a, b, z, j) => stand(fold(blend(a, b, own), z).map((p, i) => [p[0] + own * hx * (i / 4) ** 1.3 + (j ? 3 : -3) * kn[j] * (i / 4) ** 2, p[1] + own * hy * (i / 4) ** 1.3 - 15 * kn[j] * (i / 4) ** 1.6, p[2]]), 0);
  // For a point at his side Mocha turns his chest to it, and stretches up if it is high.
  const veer = ease2(L, 'veer', +(lm.on === 0 && !lm.at && lm.kind < 3), 13), tall1 = spring(L, 'tall', max(0, lm.high || 0), 14);
  /* Who reaches: the nearer cat, as soon as it has seen the point, at rest or on the move; only a flick is too fast. About one
     time in three the other joins in. A few taps, a short watch, and again. Their inner paws never cross. */
  const speed = hypot(L.vx[0], L.vy[0]), P = D.map((v, j) => v + min(50, max(-50, 0.1 * [L.vx, L.vy][j][0]))), roots = [stand([[124 - 12 * veer, 266, 1.05], [178, 264, 1.02]], 0), stand([[268, 238, 0.95], [314, 238, 0.95]], 1)], cats = [lm, lk], O = roots.map((r, c) => plan(P, r, cats[c].luck, speed, c));
  O.forEach((o, c) => { L.see[c] = ready && o.ok && speed < 1300 ? L.see[c] + dt : 0; });
  const c0 = +(!O[0].ok || O[1].ok && O[1].cost < O[0].cost), go = O.map((o, c) => L.see[c] > 0.2 && cats[c].on < 0 && L.t > cats[c].cool && (c === c0 || L.join[0] === c && L.t > L.join[1]) && !(o.i !== c && o.k < 3 && cats[1 - c].on === c) && o);
  if (go[c0]) L.join = [random() < 0.4 ? 1 - c0 : -1, L.t + any(0.15, 0.45)]; else if (go[1 - c0]) L.join[0] = -1;
  const mocha = arms(L, 'm', roots[0], [perch(PAW[0], PAW[3], LEGS[6], 0), perch(LEGS[0], LEGS[0], LEGS[7], 1)], D, P, go[0], ready && !O[0].bar), latte = arms(L, 'l', roots[1], [stand(fold(blend(LEGS[2], LEGS[3], lean), LEGS[5]), 1), stand(fold(LEGS[1], LEGS[4]), 1)], D, P, go[1], ready && !O[1].bar, 1); mocha.forEach((l, j) => { if (!l.up) l.fan = 1 + 0.6 * kn[j]; });
  // The head keeps clear of its own raised paw, and draws back from a point in its face.
  const room = spring(L, 'room', L.m.high, 16), rk = spring(L, 'rk', L.l.high, 9), shy = spring(L, 'shy', L.m.on >= 0 ? 0.9 * L.m.pat : clamp(1.6 - dist(D, [138, 205]) / 50), 14), sk = ease2(L, 'shk', max(L.l.pat, clamp(1.7 - dist(D, [270, 170]) / 45)), 12);
  m.x += 13 * room - 3 * veer - 9 * shy * tanh((D[0] - 130) / 20); m.y += drop[0] - 10 * shy - 11 * tall1; m.yaw -= 0.1 * veer; m.roll += 0.05 * room; m.pitch += 0.25 * shy; k.x += 6 * rk; k.y += drop[1] - 6 * sk - 7 * abs(rk); k.roll += 0.06 * rk; k.pitch += 0.2 * sk;
  // Lids. Lights out: a slow blink, a last look, and shut. Lights on: Mocha soon, wide-eyed; Latte later.
  // A paw that comes at a face narrows its eyes and lays its ears back; so does the point, in the face.
  const bop = [[latte, lk, m], [mocha, lm, k]].map(([l, a, h], c) => spring(L, 'bop' + c, +(a.on >= 0 && l[a.on].up > 0.35 && dist(l[a.on].tip, [h.x, h.y]) < 62 * h.s), 22)), nose = [[138, 205, 40], [270, 165, 38]].map((p, c) => spring(L, 'nose' + c, clamp(1.5 - dist(D, p) / p[2]), 14)), hot = cats.map((a, c) => spring(L, 'hot' + c, +(a.on >= 0 && !a.at || L.see[c] > 0), 16)), ear = [0.14 * bop[0] + 0.07 * shy + 0.08 * nose[0] - 0.1 * hot[0], 0.14 * bop[1] + 0.07 * sk + 0.08 * nose[1] - 0.1 * hot[1]];
  m.x -= 4 * bop[0]; m.y += 2 * bop[0]; k.x += 4 * bop[1]; k.y += 2 * bop[1]; if (max(bop[0], bop[1]) > 0.5) L.hit = min(L.hit, 0.5);
  m.open = (1 - max(0.5 * bop[0], 0.3 * nose[0])) * lids(L, 'mb', fast > 0.2 || L.m.on >= 0 || night) * clamp(spring(L, 'ms', night ? nt < 0.4 || nt > 0.95 ? 0 : 0.9 : +(L.up > 0.2), night ? 9 : 26)); k.open = (1 - max(0.5 * bop[1], 0.3 * nose[1])) * lids(L, 'kb', fast > 0.2 || L.l.on >= 0 || night) * clamp(spring(L, 'ks', night ? nt < 0.75 || nt > 1.15 && nt < 2 ? 0.95 : 0 : +(L.up > 0.32), night ? 9 : 20)); // Pupils: wide in the dark and on waking, and they open as a cat fixes on the point and strikes.
  [m, k].forEach((h, c) => { h.wide = max(0.8 * E, exp(-3 * L.up), 0.85 * hot[c]); });
  // On a sleeper the ember goes nearly out, and what is left of it spreads.
  assign(s, { veil: spring(L, 'veil', +(nod > 0.8 && own < 0.5 && D[1] < 326 && D[1] > 200 + ((D[0] - 200) / 185) ** 2 * 75), night ? 2.2 : 20), d: D, hit: L.hit, warm: own * (0.88 + 0.12 * breath) }); put(s, m, k, doze, lean, flat, sleep, breath, flick, l * wet * lean, rise, 0, 0, [latte[1], latte[0], mocha[1], mocha[0]], { nod: low[0], nk: low[1], sway, bk, up, veer, ear });
}
// The lines of the field become these, small ones first. The neck under a head is left out, and the seat runs along the cushion.
function parts(s) {
  const under = (b, { o, O }) => b.filter(([x, y]) => { const u = x - o[0], w = y - o[1], q = O[((atan2(w, u) / TAU + 1.25) * 80 + 0.5 | 0) % 80]; return hypot(u, w) > hypot(q[0] - o[0], q[1] - o[1]); }).map(([x, y]) => [x, min(y, 326 + ((x - 200) / 47) ** 2)]);
  // Head and ears are one line.
  const hull = ({ O, ears }) => { const [l, r] = ears.map(e => e[0]), at = p => O.reduce((b, q, i) => { const d = hypot(q[0] - p[0], q[1] - p[1]); return d < b[0] ? [d, i] : b; }, [999])[1], a = at(r[0]), d = at(l[0]); return [...(a < 40 ? O.slice(0, a) : []), ...r.slice(3, -3), ...O.slice(at(r[35]), at(l[35]) + 1), ...l.slice(3, -3).reverse(), ...(d > 40 ? O.slice(d) : [])]; };
  return [...s.legs.slice(s.big ? 0 : 2).map(l => l.out), s.tail.out, under(s.mb, s.m), under(s.lb, s.l), hull(s.m), hull(s.l), PAD];
}
SCENES.personal = {
  // Keep the actual 1.02 spacing of the original picture and the plain house.
  room: 1.02, square: true, live: true, restMs: 48,
  take(s) { pose(s, true); },
  make(s) {
    s.big = s.r > 100; s.q = s.r / 192; s.run = still ? END : LOOP ? 0 : START; s.rate = s.was = 0; pose(s);
    return parts(s).map(() => ({ p: new Float32Array(HERO.K * 2), depth: new Float32Array(HERO.K).fill(1), w: 1.15 }));
  },
  tick(s, t) {
    const dt = clamp((t - s.was) / 60) * 0.06; s.was = t;
    if (!still) {
      if (s.k < 0.06) { s.run = LOOP ? 0 : START; s.rate = 0; }
      const go = s.k > 0.94 && (s.k === 1 || s.v > 0) ? LOOP ? 1 : clamp((END - s.run) / 0.12) : 0; s.rate += (go - s.rate) * (1 - exp(-dt / 0.1)); s.run += dt * s.rate;
    }
    const v = s.seen = smooth(0.8, 0.98, s.k);
    if (s.led) play(s, dt); else if (s.last !== s.run) pose(s); s.last = s.led ? -1 : s.run;
    if (s.lines && (v < 1 || !s.gone)) parts(s).forEach((p, i, all) => {
      const f = s.lines[i], n = p.length - 1; // Legs and tail dim while they cross the rest.
      f.a = 0.95 * (1 - v ** 3) * (i < all.length - 5 ? smooth(0.7, 0.84, s.k) : i < all.length - 3 ? 1 - 0.9 * span(s.k, 0.42, 0.54, 0.66, 0.8) : 1); if (v === 1) return;
      f.p.set(polygon(p.map(q => this.at(s, q))));
      // All but the heads and the cushion are open at the top.
      if (i < all.length - 3) { let l = 0; for (let j = 0; j < n; j++) l += hypot(p[j + 1][0] - p[j][0], p[j + 1][1] - p[j][1]); f.depth.fill(1).fill(NaN, HERO.K * l / (l + hypot(p[n][0] - p[0][0], p[n][1] - p[0][1]))); }
      if (s.gone && f.turn) f.turn = match(f.p);
    });
    // Let both cats finish grooming and lowering their heads before saving paints.
    s.resting = s.led && s.dark === 1 && s.L.nt > 6.5;
    s.gone = v === 1;
  },
  at: (s, p) => [s.x + (p[0] - 200) * s.q, s.y + (p[1] - 208) * s.q],
  amber(s) { return [...this.at(s, s.led && s.L ? s.L.rest : s.d), s.big ? 4.2 : 2.8, 0.75 * s.veil]; },
  after(s, t, context = HERO.cx) {
    cx = context;
    try { this.paint(s); } finally { cx = HERO.cx; }
  },
  paint(s) {
    const v = s.seen; if (!v) return;
    const E = ease(s.dark || 0), tone = (a, b) => a.map((v, i) => mix(v, b[i], E) | 0); ink = tone(INK, [34, 80, 104]); pale = tone(PALE, [62, 112, 138]);
    const { big, d } = s, px = (big ? 1 : 0.76) / s.q, line = cx.createRadialGradient(...d, 6, ...d, 150), white = cx.createLinearGradient(0, s.l.h.y + 45, 0, 358), late = smooth(0.88, 1, s.k), c = { px, w: 1.45 * px, line, big }, gap = p => edge(p, 7, `rgb(${DARK})`), body = b => { fill(b, DARK); edge(b, c.w, line); };
    [tone([255, 184, 84], mid([176, 116, 56], [88, 96, 96], s.veil)), tone([195, 208, 132], [58, 84, 92]), ink].forEach((a, i) => line.addColorStop([0, 0.35 - 0.05 * E, 1][i], `rgb(${a})`)); [0.24, 0.13, 0.13, 0.24].forEach((a, i) => white.addColorStop([0, 0.55, 0.8, 1][i], `rgba(${pale},${a})`));
    cx.save(); cx.translate(s.x, s.y); cx.scale(s.q, s.q); cx.translate(-200, -208); cx.globalAlpha = v; cx.lineJoin = 'round';
    fill(s.lb, DARK); cx.save(); cx.clip(); fill(s.bib, white, 0); cx.restore(); edge(s.lb, c.w, line);
    if (!s.atop) head(s.l, c, late);
    gap(s.mb); body(s.mb);
    for (const [i, a, b] of [[11, 12, 30], [16, 14, 32], [21, 20, 26]].slice(big ? 0 : 1)) { const p = s.mb[i]; mark(curve([p, [p[0] + a * 0.7, p[1] + b * 0.45], [p[0] + a, p[1] + b]], 0, 4), 1.7 * px, ink, 0.7); }
    fill(PAD, DARK); edge(PAD, c.w, `rgba(${ink},.5)`);
    for (let i = 6; i < 42; i += 6) { const [x, y] = PAD[i], u = (x - 200) / 26; mark(curve([[x - u * 1.5, y - 20], [x + u * 0.4, y - 10], [x, y]]), 1.4 * px, ink, 0.45); }
    drawLimb(HIND, c, [], 0, 1); const busy = s.led ? max(s.legs[3].up || 0, 0) : 0; cx.globalAlpha = v * (1 - 0.5 * busy); mark(HAUNCH, 1.5 * px, line, 0); cx.globalAlpha = v; drawLimb(s.tail, c, big ? [14, 10, 5] : [10]);
    // Mocha's raised foreleg is one solid limb: a little lighter than he is, whole in outline, over every line behind it, and
    // it runs into the shoulder on his chest.
    const arm = (l, from) => {
      const n = l.out.length - 1, g = cx.createLinearGradient(...l.S, ...l.W), m = l === s.legs[3] ? -1 : 1, k = l.up * smooth(0.5, 1.1, l.now[0]), h = smooth(1.5, 2, l.now[0]), f = 6 - 9 * (m < 0 ? l.up : k); [m > 0 ? 0 : 0.02, m > 0 && k < 1 ? 0.05 : mix(0.13, 0.07, h), 0.13, 0.13].forEach((a, i) => g.addColorStop([0, 0.4, 0.75, 1][i], `rgba(${ink},${a * l.up})`));
      if (!from && m < 0) edge(l.out, 7, `rgb(${DARK})`); drawLimb({ ...l, cut: from ? [from, from] : [f, f] }, { ...c, w: c.w * (1 + 0.2 * l.up) }, big ? [13, 9] : [], g, 1, from);
      if (!from && k) { const p = l.out[m < 0 ? n : 0], q = l.out[m < 0 ? n - 3 : 3], x = p[0] - q[0], y = p[1] - q[1]; mark(curve([q, p, [p[0] + x * 0.8, p[1] + y * 0.8 + 7], [p[0] + x * 0.8 - m * 2, p[1] + y + 24]]), c.w * k, line, 0); }
    };
    const leg = (i, from) => i > 1 && s.led && s.legs[i].up > 0.02 ? from && s.legs[i].now[0] < 1.3 && !s.legs[i].pat || arm(s.legs[i], from && 12) : drawLimb(s.legs[i], c, i < 2 ? [] : [13, 9], i < 2 && white, 1, from);
    {
      const q = +(s.legs[1].up > 0 || s.atop), up = s.led && [0, 1].find(i => s.legs[i].up > 0.02); leg(1 - q);
      if (up >= 0) {
        // A raised foreleg of Latte's grows out of the shoulder: no line across, and her outline runs on into it.
        const l = s.legs[up], [x, y] = l.S, clip = (p, r) => { cx.save(); cx.beginPath(); if (r) cx.rect(...r); p.forEach((p, i) => cx[i ? 'lineTo' : 'moveTo'](...p)); cx.closePath(); cx.clip('evenodd'); };
        clip(s.lb); for (const p of [times(24, i => [x + 17 * cos(i / 24 * TAU), y + 17 * sin(i / 24 * TAU)]), l.out]) { fill(p, DARK); fill(p, white, 0); } cx.restore(); leg(up);
        clip(s.lb, [0, 0, 420, 420]); drawLimb({ ...l, cut: [-9, -9] }, c, [], white, 1, 1); cx.restore(); if (!up) { clip(l.out, [0, 0, 420, 420]); clip([[x - 14, 0], [420, 0], [420, 318], [x - 14, 318]]); edge(s.lb, c.w, line); cx.restore(); cx.restore(); } if (!s.atop) head(s.l, c, late);
      } else leg(q);
    } leg(2); leg(3);
    // Latte's left paw comes over Mocha.
    const across = (O, k, x, y) => { cx.save(); cx.beginPath(); O.forEach((p, i) => cx[i ? 'lineTo' : 'moveTo'](x + (p[0] - x) * k, y + (p[1] - y) * k)); cx.clip(); leg(1); cx.restore(); }, paw = s.led && s.legs[1].up > 0.02; if (paw) across(s.mb, 1, 0, 0);
    if (!s.atop) gap(s.m.O); head(s.m, c, late); for (const i of [2, 3]) if (s.legs[i].up > 0.02) leg(i, 18); if (paw && s.legs[1].now[0] > 1) across(s.m.O, 1.08, s.m.h.x, s.m.h.y);
    if (s.atop) { gap(s.l.O); head(s.l, c, late); }
    cx.restore();
    // In flight the point glows; struck, it flares; held, it warms the fur above it.
    const a = this.at(s, d); light(...a, (34 + 26 * s.hit + 56 * s.veil) * s.q, (0.24 + 0.4 * s.hit + 0.16 * s.veil) * (1 - s.warm) * (1 - 0.6 * E) * v); ring(...a, (30 - 22 * s.hit) * s.q, s.hit * v);
    if (s.warm > 0.01) { cx.save(); cx.globalCompositeOperation = 'lighter'; light(a[0], a[1] - 14 * s.q, 100 * s.q, 0.4 * s.warm * (1 - 0.5 * E) * v); cx.restore(); }
  }
};
