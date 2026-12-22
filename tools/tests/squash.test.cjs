// Exercise the same trajectory, decision and input functions as the homepage.
// Keep probes in the test VM, never in the public scene.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const hero = name => fs.readFileSync(path.join(__dirname, '../../assets/js/hero-' + name + '.js'), 'utf8');
const common = hero('finds');
const source = hero('projects').replace('  SCENES.projects =', `
  return { game, flight, strike, mine, blocks, call, restitution, place, rebound, move, gesture, run, player, court };
  SCENES.projects =`);
const setup = [
  common.match(/const COURT = .*;/)[0],
  ...['clamp', 'mix', 'smooth'].map(n => common.match(new RegExp('const ' + n + ' = .*;'))[0]),
  common.match(/function court\(s\) \{[\s\S]*?\n  \}/)[0],
  source,
  'window.heroPictures.projects({COURT, clamp, mix, smooth, court, PALE: []})'
].join('\n');
const api = vm.runInNewContext(setup, { window: { heroPictures: {} } });
const { game, flight, strike, mine } = api;

test('a warm double yellow dot returns 25 to 30 percent of a 2.54 m drop', () => {
  // A negligible normal tap at t=0 starts this vertical drop as a legal return.
  const shot = flight([3, 2.56, 9.73], [0, 0, .0001]);
  const apex = Math.max(...shot.path.filter(e => e.t > shot.floor.t).map(e => e.p[1] - .02));
  assert.ok(apex / 2.54 >= .25 && apex / 2.54 <= .30);
  assert.ok(api.restitution(25) < api.restitution(7));
  const v = [7, -4, 16], spin = [0, 0, 0];
  api.rebound(v, spin, 2, -1);
  assert.ok(v[2] < 0 && v[0] < 7 && Math.hypot(...spin) > 0);
  assert.ok(Math.hypot(...v) ** 2 + .6 * Math.hypot(...spin) ** 2 < 321);
});

test('standard tin, service and out lines, floor before front and sloping side limits', () => {
  const front = y => flight([3, y, 9.73], [0, 0, 12]);
  assert.equal(front(.48).fault, 'Tin');
  assert.equal(front(.481).fault, undefined);
  assert.equal(front(4.57).fault, 'Out');
  assert.equal(flight([3, 1.83, 9.73], [0, 0, 18], 0, true).fault, 'Fault');
  assert.equal(flight([2, .1, 4], [0, -1, 6]).fault, 'Down');
  assert.equal(flight([.04, 2.7, .4], [-4, 0, 22]).fault, 'Out');
  assert.equal(flight([.04, 2.7, 7], [-4, 0, 22]).fault, undefined);
  assert.equal(flight([3, 2.13, .02], [0, 0, -10]).fault, 'Out');
});

test('serves clear the service line and land in the opposite quarter on both sides', () => {
  for (const side of [-1, 1]) {
    const p = [3.2 + side * 2.1, 1.15, 3.35];
    for (const spread of [.64, 1.5, 2.59]) {
      const s = strike('Serve', p, 3.2 - side * spread);
      assert.equal(s.fault, undefined);
      assert.equal(s.hits[0], s.wall);
      assert.ok(s.wall.p[1] > 1.83 && s.wall.p[1] < 4.57);
      assert.ok(s.floor.p[2] < 4.26 && (s.floor.p[0] - 3.2) * side < -.025);
      assert.equal(s.hits.filter(e => e.axis === 1).length, 2);
    }
    assert.equal(strike('Serve', p, p[0]).fault, 'Fault');
  }
});

test('gestures change the path and a boast actually meets a side wall first', () => {
  const p = [1.1, .45, 3.35];
  const cases = [['Drive', 0, 2], ['Crosscourt', 2, 2], ['Drop', 0, 0], ['Boast', -4, 0], ['Lob', 0, -2], ['Volley', 0, 2], ['Kill', 0, 4]];
  for (const [name, dx, dy] of cases) {
    const shot = mine([dx, dy], name === 'Kill' ? [2, .45, 5] : p, name === 'Volley', 0);
    assert.equal(shot.name, name);
    assert.equal(shot.fault, undefined, name);
    assert.equal(shot.hits[0].axis, name === 'Boast' ? 0 : 2);
    assert.ok(shot.wall.t < shot.floor.t && shot.floor.t < shot.end);
    assert.deepEqual(api.place(shot, shot.floor.t), shot.floor.p);
    if (name === 'Drop') assert.ok(shot.floor.p[2] > 8);
    if (name === 'Crosscourt') assert.ok(shot.floor.p[0] > 3.2);
    if (name === 'Lob') assert.ok(shot.wall.p[1] > 3.5);
  }
  assert.equal(mine([0, 0], p, false, 1).fault, 'Tin');
  assert.ok(strike('Drive', p, 1, 1).floor.p[2] < strike('Drive', p, 1, .1).floor.p[2]);
});

test('interference distinguishes a contested swing, a blocked front and a clear path', () => {
  const p = [2, .6, 3], shot = strike('Drive', p, 2);
  assert.equal(api.call([1.1, 0, 3], p, shot), 'Let');
  assert.equal(api.call([2.5, 0, 3], p, shot), 'Stroke');
  assert.equal(api.call([3, 0, 7], p, shot), 'Stroke');
  assert.equal(api.call([3, 0, 7], p, { fault: 'Down' }), '');
  assert.equal(api.call([5, 0, 3], p, shot), '');
  const runner = api.player([1, 0, 4]), other = [3, 0, 4];
  for (let i = 0; i < 180; i++) {
    api.run(runner, [5, 0, 4], other, 5, 1 / 120);
    assert.ok(Math.hypot(runner.p[0] - 3, runner.p[2] - 4) >= .779);
  }
});

function scene() {
  const small = { textContent: 'Court bookings in Telegram', firstElementChild: true, children: [{}, {}, {}] };
  const tag = { style: {}, dataset: {}, querySelector: () => small, classList: { add() {}, remove() {} }, toggleAttribute() {} };
  return { x: 0, y: 0, r: 150, box: { w: 180 }, mouse: [0, 0], tag, link: { style: {} }, held: true, k: 1, t0: 0 };
}

test('a fast flick survives between frames and a pause does not advance the rally', () => {
  const s = scene();
  game(s, 0);
  api.move(s, [5, 0], 5);
  api.move(s, [14, 0], 11);
  assert.ok(api.gesture(s.game, 150)[0] > 3);
  s.away = true;
  for (let i = 1; i <= 60; i++) game(s, i * 16);
  assert.equal(s.game.time, 0);
  assert.match(s.tag.dataset.call, /Paused/);
  s.away = false;
  game(s, 976);
  assert.ok(s.game.time > 0 && s.game.time < .02);
  assert.equal(s.tag.dataset.call, 'Meet the ring');
});

test('a missed return ends only on the second bounce and the decision stays readable', () => {
  for (const hz of [30, 60, 120]) {
    const s = scene(), g = game(s, 0);
    s.mouse = [-120, 102];
    const end = g.shot.end;
    for (let i = 1; i <= Math.floor(hz * end); i++) game(s, i * 1000 / hz);
    assert.ok(!g.over);
    game(s, (Math.floor(hz * end) + 1) * 1000 / hz);
    assert.equal(g.over, true);
    assert.equal(s.tag.dataset.call, 'Two bounces · Bot +1');
    for (let i = 1; i < hz * 2; i++) game(s, g.t + 1000 / hz);
    assert.equal(s.tag.dataset.call, 'Two bounces · Bot +1');
  }
});

test('a let replays the same serve while a stroke awards one point and the next serve', () => {
  for (const [offset, result, points] of [[.9, 'Let · No point, replay', 0], [.58, 'Stroke · You +1', 1]]) {
    const s = scene(), g = game(s, 0), P = api.court(s);
    // Set up one reachable return in the same contact window as mouse play.
    g.time = g.shot.floor.t + .07;
    const [x, , z] = api.place(g.shot, g.time);
    g.you.p = [x - .8, 0, z];
    g.foe.p = [x + offset, 0, z - .04];
    s.mouse = P(...g.shot.floor.p);
    const side = g.side;
    game(s, 8);
    assert.equal(s.tag.dataset.call, result);
    const labels = () => s.tag.querySelector('small').children.map(child => child.textContent);
    assert.deepEqual(labels(), ['You ' + points, 'Rally 1', 'Best ' + points]);
    for (let i = 1; i <= 145; i++) game(s, 8 + i * 16);
    assert.equal(s.tag.dataset.call, result);
    for (let i = 146; i <= 170; i++) game(s, 8 + i * 16);
    assert.equal(g.points, points);
    assert.equal(g.shot.name, 'Serve');
    assert.equal(Boolean(g.yours), Boolean(points));
    if (!points) assert.equal(g.side, side);
    assert.equal(s.tag.dataset.call, points ? 'Your serve' : 'Meet the ring');
  }
});
