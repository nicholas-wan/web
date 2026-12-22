// Use the homepage's coordinates and projection with the actual mouse scene.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const hero = name => fs.readFileSync(path.join(__dirname, '../../assets/js/hero-' + name + '.js'), 'utf8');
const common = hero('finds');
const setup = [
  ...['TAU', 'clamp', 'mix', 'smooth', 'ease'].map(n => common.match(new RegExp('const ' + n + ' = .*;'))[0]),
  common.match(/const HOME = [\s\S]*?const onGlobe = .*;/)[0],
  hero('travel'),
  'window.heroPictures.travel({SCENES, LOOP: true, TAU, RAD, clamp, mix, smooth, ease, HOME, PLACES, onSphere, turned, onGlobe})'
].join('\n');
const SCENES = {};
vm.runInNewContext(setup, { window: { heroPictures: {} }, SCENES });

test('the globe follows vertical movement and immediate reversals through a selected route and past the rim', () => {
  for (const hz of [30, 60, 120]) {
    const s = { x: 0, y: 0, r: 150, k: 1, led: true, held: true, idle: 0, t0: 1000, wires: [7, 6], lines: [] };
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
