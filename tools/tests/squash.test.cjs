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
  return { game, flight, strike, mine, blocks, call, restitution, place, rebound, move, gesture, run, player, court, power, steer };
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

test('clean drives run down either wall and finish in the back corners', () => {
  for (const side of [-1, 1]) {
    for (const z of [.45, 2, 3.5, 5, 7, 8.5]) {
      for (const x of [.3, 1.5, 2.7]) {
        const p = [3.2 + side * x, .3, z];
        const drive = mine([0, 2.25], p, false, 0);
        const cross = mine([2, 2], p, false, 0);
        for (const [shot, direction] of [[drive, side], [cross, -side]]) {
          assert.equal(shot.fault, undefined);
          const [a, b] = shot.hits.filter(hit => hit.axis === 1);
          assert.ok(a.p[2] < 3 && (a.p[0] - 3.2) * direction > 2.25);
          // A crosscourt kicks farther off the side wall after landing.
          const width = shot === drive ? 1 : 1.4;
          assert.ok(b.p[2] < 1.4 && (b.p[0] - 3.2) * direction > 3.2 - width);
        }
      }
    }
  }
});

test('boasts from the front court still touch a side before reaching the front', () => {
  for (const x of [.4, 2, 3.2, 5.7]) {
    for (const z of [6.5, 7.8, 8.5, 9]) {
      for (const dx of [-4, 4]) {
        const f = mine([dx, 0], [x, .45, z], false, 0);
        assert.equal(f.name, 'Boast');
        assert.equal(f.hits[0].axis, 0);
        assert.ok(f.hits[0].t < f.wall.t && f.wall.t < f.floor.t);
      }
    }
  }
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

function scene(r = 150) {
  const small = { textContent: 'Court bookings in Telegram', firstElementChild: true, children: [{}, {}, {}] };
  const tag = { style: {}, dataset: {}, querySelector: () => small, classList: { add() {}, remove() {} }, toggleAttribute() {} };
  return { x: 0, y: 0, r, box: { w: 180 }, mouse: [0, 0], tag, link: { style: {} }, held: true, k: 1, t0: 0 };
}

// Feed mouse events at 120 Hz and let the game decide when the player can
// reach the serve. Offsets are CSS pixels from the visible landing ring.
function returnServe(hz, offset, radius) {
  const s = scene(radius), g = game(s, 0), serve = g.shot;
  const [x, , z] = serve.floor.p, ring = api.court(s)(x, 0, z);
  for (let i = 1; i <= serve.end * 120 && !g.yours; i++) {
    const t = i / 120;
    if (offset) {
      const [dx, dy] = offset(t - serve.floor.t);
      const p = [Math.round(ring[0] + dx), Math.round(ring[1] + dy)];
      if (p[0] !== s.mouse[0] || p[1] !== s.mouse[1]) {
        s.mouse = p;
        api.move(s, p, t * 1000);
      }
    }
    if (i % (120 / hz) === 0) game(s, t * 1000);
  }
  assert.ok(g.yours, 'the player should reach the serve at ' + hz + ' fps');
  assert.equal(g.shot.fault, undefined);
  return g.shot;
}

test('an early swing keeps its direction through the bounce and automatic return', () => {
  // Finish 230 ms before the bounce, then let the hand rest through contact.
  for (const [name, dx, dy, duration] of [
    ['Drive', 0, 41, .21], ['Crosscourt', 48, 34, .2], ['Lob', 0, -41, .2], ['Boast', 70, 0, .1]
  ]) {
    for (const hz of [30, 60, 120]) {
      const shot = returnServe(hz, t => {
        const remaining = Math.max(0, Math.min(1, (-.23 - t) / duration));
        return [dx * remaining, dy * remaining];
      });
      assert.equal(shot.name, name, name + ' at ' + hz + ' fps');
      if (name === 'Drive') assert.ok(shot.floor.p[2] < 6);
      if (name === 'Crosscourt') assert.ok(shot.floor.p[0] < 3.2);
      if (name === 'Lob') assert.ok(shot.wall.p[1] > 3.5);
      if (name === 'Boast') assert.equal(shot.hits[0].axis, 0);
    }
  }
});

test('a four-pixel correction preserves a gentle crosscourt swing on a small court', () => {
  const shot = returnServe(60, t => {
    // Move left 15 px over 300 ms, then nudge down and right near contact.
    const remaining = Math.max(0, Math.min(15, (-.23 - t) * 50));
    const nudge = Math.max(0, Math.min(4, (t + .18) * 80));
    return [remaining + nudge, nudge];
  }, 80);
  assert.equal(shot.name, 'Crosscourt');
});

test('a neutral return and a steady hold from deep drive, a live upward push volleys', () => {
  const drive = returnServe(60);
  const steady = returnServe(60, t => [Math.sin(30 * t), 0]);
  const volley = returnServe(60, t => [0, 12 - 50 * Math.max(0, Math.min(1, (t + .11) / .16))]);
  assert.equal(drive.name, 'Drive');
  assert.equal(steady.name, 'Drive');
  assert.ok(drive.floor.p[2] < 3 && steady.floor.p[2] < 3);
  assert.equal(volley.name, 'Volley');
});

test('a deliberate tap on the ring can still play a drop from the back', () => {
  const s = focusedGame(), g = s.game, [x, , z] = g.target.p;
  s.mouse = api.court(s)(x, 0, z);
  for (let i = 1; i <= 95 && !g.yours; i++) {
    if (i === 68) api.power(s, true);
    if (i === 73) api.power(s, false);
    game(s, i * 1000 / 60);
  }
  assert.equal(g.shot.name, 'Drop');
  assert.ok(g.shot.floor.p[2] > 8);
});

test('holding for power waits for release and even a short charge increases drive speed', () => {
  const speed = frames => {
    const s = scene(), g = game(s, 0);
    for (let i = 1; i <= 88; i++) {
      if (i === 88 - frames) api.power(s, true);
      game(s, i * 1000 / 60);
    }
    assert.equal(g.shot.name, 'Serve');
    assert.match(s.tag.dataset.call, /Power/);
    api.power(s, false);
    game(s, 89 * 1000 / 60);
    assert.equal(g.shot.name, 'Drive');
    assert.equal(g.power, null);
    const [first, second] = g.shot.path;
    return (second.p[2] - first.p[2]) / second.t;
  };
  assert.ok(speed(5) < speed(15) && speed(15) < speed(36));
});

test('a charged shot keeps the previewed direction through release and contact', () => {
  const s = scene(), g = game(s, 0);
  for (let i = 1; i <= 91; i++) {
    if (i <= 6) api.steer({ s, keys: new Set(['d']) }, 1000 / 60);
    if (i === 6) api.power(s, true);
    if (i === 33) {
      assert.match(s.tag.dataset.call, /Power .*Crosscourt/);
      api.power(s, false);
    }
    game(s, i * 1000 / 60);
  }
  assert.equal(g.shot.name, 'Crosscourt');
  assert.equal(s.tag.dataset.call, 'You · Crosscourt');
});

test('settling on the ring during a charge clears the movement used to get there', () => {
  const s = focusedGame(), g = s.game, [x, , z] = g.target.p;
  const ring = api.court(s)(x, 0, z);
  api.power(s, true);
  for (let i = 1; i < 95 && !g.yours; i++) {
    s.mouse = [ring[0] - Math.max(0, 21 - i) * 10, ring[1]];
    if (i === 28) assert.match(s.tag.dataset.call, /Boast/);
    if (i === 80) {
      assert.match(s.tag.dataset.call, /Power 100% · Drive/);
      api.power(s, false);
    }
    game(s, i * 1000 / 60);
  }
  assert.equal(g.shot.name, 'Drive');
});

test('WASD and arrow aim share a bounded, frame-rate independent speed with a faster Shift swing', () => {
  const aim = (hz, key, fast) => {
    const s = scene(), keys = new Set([key]);
    for (let i = 0; i < hz / 5; i++) api.steer({ s, keys, fast }, 1000 / hz);
    return s.mouse[0];
  };
  assert.ok(Math.abs(aim(30, 'd') - aim(120, 'arrowright')) < .01);
  assert.ok(aim(60, 'a', true) < 2 * aim(60, 'arrowleft'));
});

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

// If we served, let the bot return it before setting up a contested shot.
function interference(s, offset) {
  const g = s.game;
  for (let i = 0; g.yours && i < 200; i++) game(s, g.t + 16);
  assert.ok(!g.yours && !g.pause);
  g.time = g.shot.floor.t + .07;
  const [x, , z] = api.place(g.shot, g.time);
  g.you.p = [x - .8, 0, z];
  g.foe.p = [x + offset, 0, z - .04];
  s.mouse = api.court(s)(...g.shot.floor.p);
  game(s, g.t + 8);
}

test('a let replays the same serve while a stroke awards one point and the next serve', () => {
  for (const [offset, result, points] of [[.9, 'Let · No point, replay', 0], [.58, 'Stroke · You +1', 1]]) {
    const s = scene(), g = game(s, 0), side = g.side;
    interference(s, offset);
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

function focusedGame() {
  const s = scene();
  s.match = true;
  game(s, 0);
  return s;
}

function checkScore(s, you, bot) {
  assert.deepEqual([s.game.points, s.game.bot], [you, bot]);
  const labels = s.tag.querySelector('small').children;
  assert.equal(labels[0].textContent, 'You ' + you);
  assert.equal(labels[2].textContent, 'Bot ' + bot);
}

function checkStance(g) {
  // The server's outside shoe extends from .24 to .37 m out from the hips.
  const [x, , z] = (g.yours ? g.you : g.foe).p;
  const wall = g.side > 0 ? 6.4 - x : x;
  assert.ok(wall > .42 && wall - .24 < 1.55);
  assert.ok(z > 2.71 && z < 4.21);
}

function nextServe(s, yours, side) {
  const g = s.game;
  assert.ok(g.pause && !g.over);
  for (let i = 0; g.pause && i < 300; i++) game(s, g.t + 16);
  assert.ok(!g.pause && g.shot.name === 'Serve');
  assert.equal(g.server, yours);
  assert.equal(g.yours, yours);
  checkStance(g);
  if (side !== undefined) assert.equal(g.side, side);
  assert.equal(Math.sign(g.shot.path[0].p[0] - 3.2), g.side);
}

function checkFinal(s, you, bot) {
  const g = s.game;
  assert.equal(g.over, true);
  checkScore(s, you, bot);
  const positions = [...g.ball, ...g.you.p, ...g.foe.p];
  // Moving after the hover game's restart delay must leave the final score up.
  for (let i = 0; i < 200; i++) {
    s.mouse = [i % 60, 0];
    s.idle = 0;
    game(s, g.t + 16);
  }
  assert.ok(s.game === g && g.over);
  assert.deepEqual([...g.ball, ...g.you.p, ...g.foe.p], positions);
  checkScore(s, you, bot);
}

test('tracking the ring produces straight exchanges and a point within 90 seconds', () => {
  const s = focusedGame(), g = s.game, P = api.court(s);
  let previous, drives = 0;
  for (let frame = 1; frame <= 90 * 30 && !g.points && !g.bot; frame++) {
    if (g.shot !== previous) {
      previous = g.shot;
      if (g.shot.name === 'Drive') drives++;
    }
    if (!g.yours && g.target && !g.pause && g.time > .15) {
      const [x, , z] = g.target.p;
      s.mouse = P(x, 0, z);
    }
    game(s, frame * 1000 / 30);
    assert.ok(Math.hypot(g.you.p[0] - g.foe.p[0], g.you.p[2] - g.foe.p[2]) >= .779);
  }
  assert.ok(drives >= 2);
  assert.equal(g.points + g.bot, 1);
});

test('focused play gives the bot one point per missed serve and alternates boxes to eleven', () => {
  const s = focusedGame(), g = s.game;
  checkScore(s, 0, 0);
  checkStance(g);
  for (let bot = 1; bot <= 11; bot++) {
    const side = g.side;
    s.mouse = [side * 120, 102];
    for (let i = 0; !g.pause && i < 200; i++) game(s, g.t + 16);
    checkScore(s, 0, bot);
    if (bot < 11) nextServe(s, false, -side);
  }
  checkFinal(s, 0, 11);
});

test('a focused let repeats the serve and the player must win by two after ten all', () => {
  const s = focusedGame(), g = s.game, first = g.side;
  g.points = 9;
  g.bot = 10;
  interference(s, .9);
  checkScore(s, 9, 10);
  nextServe(s, false, first);
  interference(s, .58);
  checkScore(s, 10, 10);
  nextServe(s, true);
  const box = g.side;
  interference(s, .58);
  checkScore(s, 11, 10);
  nextServe(s, true, -box);
  interference(s, .58);
  checkFinal(s, 12, 10);
});
