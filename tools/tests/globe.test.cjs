// Use the homepage's coordinates and projection with the actual mouse scene.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const hero = name => fs.readFileSync(path.join(__dirname, '../../assets/js/hero-' + name + '.js'), 'utf8');
const common = hero('finds');
const setup = [
  // Keep the VM's own Math in lexical scope. Resolving a global through
  // the context for every trig call dominated the frame-by-frame test.
  'const Math = globalThis.Math;',
  ...['TAU', 'clamp', 'mix', 'smooth', 'ease'].map(n => common.match(new RegExp('const ' + n + ' = .*;'))[0]),
  common.match(/const HOME = [\s\S]*?const onGlobe = .*;/)[0],
  hero('travel'),
  'window.heroPictures.travel({SCENES, LOOP: true, TAU, RAD, clamp, mix, smooth, ease, lean, HOME, PLACES, angle, arc, projectGlobe, onSphere, turned, onGlobe})'
].join('\n');
const SCENES = {};
vm.runInNewContext(setup, { window: { heroPictures: {} }, SCENES });

test('the plain globe and tour keep even the longest routes above the sphere', () => {
  const result = {};
  vm.runInNewContext(setup + '\nObject.assign(result, { arc, onGlobe, HOME, PLACES });',
    { window: { heroPictures: {} }, SCENES: {}, result });
  const s = { spin: -1.6, tilt: 0.3 };
  for (const place of result.PLACES) for (const tour of [0, 1]) {
    const at = result.arc(s, place, tour);
    for (let i = 1; i < 26; i++) assert.ok(Math.hypot(...at(i / 26)) > 1, 'raised arc to ' + place);
    for (const [f, c] of [[0, result.HOME], [1, place]]) {
      const expected = result.onGlobe(s, c);
      assert.ok(at(f).every((v, k) => Math.abs(v - expected[k]) < 1e-8));
    }
  }
});

test('the globe follows vertical movement and immediate reversals through a selected route and past the rim', () => {
  for (const hz of [30, 60, 120]) {
    const s = { x: 0, y: 0, r: 150, k: 1, led: true, held: true, idle: 0, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
    let time = s.t0;
    const move = (x, y) => {
      s.mouse = [x * s.r, y * s.r];
      time += 1000 / hz;
      SCENES.travel.tick(s, time);
    };
    // Hold on Tokyo long enough for the route to light up.
    for (let i = 0; i < hz; i++) move(.35, -.31);
    assert.ok(s.globe.near && s.globe.u[s.globe.to] > 1);
    const longitude = s.spin;
    for (let step = 1; step <= 70; step++) {
      const tilt = s.tilt;
      move(.35, -.31 - .02 * Math.min(step, 70 - step));
      assert.ok(step <= 35 ? s.tilt > tilt : s.tilt < tilt, 'tilt must follow the pointer on every frame');
      assert.equal(s.spin, longitude, 'the selected city must not pull the view sideways');
    }
  }
});

test('a drag holds the steering still, letting go does not jump, and the tilt stops short of the poles', () => {
  const s = { x: 0, y: 0, r: 150, k: 1, led: true, held: true, idle: 0, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
  let time = s.t0;
  const frame = (x, y) => { s.mouse = [x * s.r, y * s.r]; SCENES.travel.tick(s, time += 1000 / 60); return [-s.spin, s.tilt].map(v => v * 180 / Math.PI); };
  for (let i = 0; i < 30; i++) frame(.2, 0);
  const start = frame(.2, 0);
  s.grab = { on: true };
  // The hand goes left. Only the drag's own turn may move the view, not the pointer's place.
  for (let i = 1; i <= 20; i++) { s.swing = [2 * i, i / 2]; frame(.2 - i * .035, 0); }
  const held = frame(-.5, 0);
  assert.ok(Math.abs(held[0] - start[0] - 40) < 1e-6 && Math.abs(held[1] - start[1] - 10) < 1e-6);
  s.grab = null;
  const loose = frame(-.5, 0);
  assert.ok(Math.hypot(loose[0] - held[0], loose[1] - held[1]) < 1e-6, 'no jump on letting go');
  assert.ok(frame(-.45, 0)[0] > loose[0], 'the pointer steers again');
  s.grab = { on: true };
  s.swing = [0, 300];
  assert.ok(Math.abs(frame(-.45, 0)[1] - 78) < 1e-6);
  s.swing = [0, -300];
  assert.ok(Math.abs(frame(-.45, 0)[1] + 65) < 1e-6);
});

test('on its caption the globe goes back to the last city it met, unless that was some time ago', () => {
  for (const [wait, kept] of [[20, true], [150, false]]) {
    const s = { x: 0, y: 0, r: 150, k: 1, led: true, held: true, idle: 0, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
    let time = s.t0, last;
    const frame = (x, y) => { s.mouse = [x * s.r, y * s.r]; SCENES.travel.tick(s, time += 1000 / 60); const v = [s.spin, s.tilt], far = last ? Math.hypot(v[0] - last[0], v[1] - last[1]) : 0; last = v; return far; };
    for (let i = 0; i < 60; i++) frame(.35, -.31);
    const city = s.globe.to;
    assert.ok(s.globe.near);
    for (let i = 1; i <= 15; i++) frame(.35 * (1 - i / 15), -.31 + 1.25 * i / 15);
    for (let i = 0; i < wait; i++) frame(0, .94);
    assert.ok(!s.globe.near, 'the sea lets go of the city');
    s.onTag = true;
    let step = 0;
    for (let i = 0; i < 60; i++) step = Math.max(step, frame(0, .94));
    assert.equal(s.globe.near && s.globe.to === city, kept);
    s.onTag = false;
    for (let i = 0; i < 60; i++) step = Math.max(step, frame(0, .94));
    assert.ok(step < .2, 'it eases there and back');
  }
});

// The landmarks (23 Dec 2026). A canvas that only remembers what is drawn with a round pen: the landmark alone.
const landmarks = () => {
  const inked = [], seen = { alpha: 1 };
  const line = [];
  // Reuse the canvas methods and the path buffer instead of allocating
  // functions for every property access and points for unrelated routes.
  function point(x, y) { if (this.lineCap === 'round') line.push([x, y]); }
  const cx = {
    lineCap: 'butt', moveTo: point, lineTo: point,
    beginPath() { line.length = 0; },
    stroke() {
      if (this.lineCap !== 'round') return;
      inked.push(...line);
      seen.alpha += +String(this.strokeStyle).match(/,([^,]+)\)$/)[1];
    },
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 50 }),
    arc() {}, ellipse() {}, fill() {}, fillRect() {}, fillText() {},
    save() {}, restore() {}, scale() {}, translate() {}, setLineDash() {}
  };
  const scenes = { travel: { after() {}, amber: () => [0, 0, 3] } }, out = {};
  vm.runInNewContext(setup.replace('onGlobe})', "onGlobe, cx, land: [], PALE: [157, 244, 222], AMBER: '255,184,84', light() {}, dot() {}, ring() {}, still: false}); out.at = (s, i) => onGlobe(s, PLACES[i]);"),
    { window: { heroPictures: {} }, SCENES: scenes, cx, out, queueMicrotask() {} });
  const draw = (s, time) => {
    // alpha: how strongly the landmark is inked this frame, summed while one fades into another.
    inked.length = seen.alpha = 0;
    scenes.travel.tick(s, time);
    scenes.travel.after(s, time);
    assert.equal(cx.lineCap, 'butt', 'the round pen is put away after every frame');
  };
  return { inked, seen, out, draw };
};

test('each place draws its landmark beside it, clear of the rim and of the other places, and it stays through dusk into the night', () => {
  const { inked, seen, out, draw } = landmarks();
  // Where a mouse comes to rest on each place, in radii from the middle of the globe.
  const rests = [[.35, -.309], [.057, -.245], [.168, .489], [.435, .512], [.152, -.16], [.251, -.322], [-.585, -.517], [-.547, -.54], [.79, -.525], [-.232, -.96]];
  // 34: the globe in a small desktop window.
  for (const r of [34, 74, 124, 168]) rests.forEach((rest, i) => {
    const s = { x: 600, y: 300, r, k: 1, led: true, held: true, idle: 0, dark: 0, hold: 1, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
    let time = s.t0;
    const frame = (dark, n) => {
      // A resting hand trembles: the pointer is never quite still.
      s.mouse = [s.x + rest[0] * r + (n % 2 ? 1 : -1) * Math.min(1.5, r / 50), s.y + rest[1] * r];
      s.dark = dark;
      // The lights only go out once the hand has rested, and a resting hand picks nothing new.
      s.idle = dark ? 2 : 0;
      draw(s, time += 1000 / 60);
    };
    for (let n = 0; n < 150; n++) frame(0, n);
    const at = k => { const q = out.at(s, k); return [s.x + q[0] * r, s.y - q[1] * r, q[2]]; };
    const p = at(i), where = `place ${i} at radius ${r}`;
    // So small a globe only has to keep whatever it draws on itself: its places are a pixel or two apart.
    if (r < 74) return assert.ok(inked.every(d => Math.hypot(d[0] - s.x, d[1] - s.y) < r + 1), where + ': the landmark stays on a small globe');
    assert.equal(s.globe.to, i, where + ' is the one chosen');
    assert.ok(inked.length > 30, where + ' has a landmark');
    assert.ok(Math.max(...inked.map(d => Math.hypot(d[0] - s.x, d[1] - s.y))) < r - 2, where + ': the landmark stays clear of the rim');
    // On a globe with room, no other place lies inside the drawing.
    const xs = inked.map(d => d[0]), ys = inked.map(d => d[1]);
    if (r > 100) rests.forEach((o, k) => { const q = at(k); assert.ok(k === i || q[2] <= 0 || q[0] < Math.min(...xs) || q[0] > Math.max(...xs) || q[1] < Math.min(...ys) || q[1] > Math.max(...ys), where + `: place ${k} lies in the landmark`); });
    assert.ok(inked.every(d => Math.hypot(d[0] - p[0], d[1] - p[1]) > 5), where + ': the landmark leaves its place uncovered');
    assert.ok(Math.min(...inked.map(d => Math.hypot(d[0] - p[0], d[1] - p[1]))) < 30, where + ': the landmark stands by its place');
    // Dusk: the route goes, and the landmark never dips on its way into the night.
    for (let n = 0; n < 90; n++) {
      frame((n + 1) / 90, n);
      assert.ok(inked.length > 30 && seen.alpha > 0.6, where + ` keeps its landmark through dusk (frame ${n}, ${seen.alpha})`);
    }
    for (let n = 0; n < 60; n++) frame(1, n);
    assert.ok(inked.length > 30, where + ' keeps its landmark at night');
    // Waking: the day comes back in about a third of a second, and the landmark never drops out on the way.
    for (let n = 0, was = seen.alpha; n < 60; n++, was = seen.alpha) {
      frame(Math.max(0, 1 - (n + 1) / 18), n);
      assert.ok(was - seen.alpha < 0.1, where + ` keeps its landmark on waking (frame ${n}, ${was} to ${seen.alpha})`);
    }
    assert.ok(seen.alpha > 0.6, where + ' has its landmark again by day');
  });
});

test('a hidden landmark expires even when another city stays lit', () => {
  const { draw, inked } = landmarks();
  const s = { x: 0, y: 0, r: 150, k: 1, led: true, held: true, idle: 0, dark: 0, hold: 1, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
  let t = s.t0;
  function hold(x, y, ms) {
    for (let i = 0; i < ms; i += 40) {
      s.mouse = [x * s.r, y * s.r];
      draw(s, t += 40);
    }
  }
  hold(.35, -.309, 2000);
  const full = inked.length;
  assert.ok(full > 30);
  hold(.168, .489, 1800);
  const seen = s.globe.kept[0];
  hold(.168, .489, 6800);
  assert.equal(s.globe.kept[0], seen);
  assert.ok(s.globe.kept[2] > seen + 6000);
  hold(.35, -.309, 1040);
  assert.ok(inked.length > 0 && inked.length < full, 'the pen is still drawing on the late return');
  hold(.35, -.309, 1000);
  hold(.168, .489, 1800);
  hold(.35, -.309, 1040);
  assert.equal(inked.length, full, 'the quick return has finished');
});

test('the tour draws a landmark on every trip, on the globe', () => {
  const { inked, draw } = landmarks();
  const s = { x: 600, y: 300, r: 124, k: 1, led: false, idle: 0, dark: 0, hold: 1, t0: 1000, wires: [7, 6], lines: [], swing: [0, 0] };
  draw(s, s.t0);
  for (let n = 0; n < 12; n++) {
    // Each trip starts 4.1 s after the last, the first after 3 s; the point has landed 2.7 s in.
    for (let f = 0; f < 3; f++) draw(s, s.t0 + (3 + 4.1 * n + 2.7) * 1000 + f * 16);
    assert.ok(inked.length > 30, `trip ${n} has a landmark`);
    assert.ok(Math.max(...inked.map(d => Math.hypot(d[0] - s.x, d[1] - s.y))) < s.r - 2, `trip ${n}: the landmark stays clear of the rim`);
  }
});
