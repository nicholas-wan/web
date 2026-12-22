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
  return { game, flight, strike, playerShot, COURT, R, blocks, call, restitution, place, rebound, run, player, court, keyboard, reply, recover, racket, T, REACH };
  SCENES.projects =`);
const setup = [
  common.match(/const COURT = .*;/)[0],
  ...['clamp', 'mix', 'smooth'].map(n => common.match(new RegExp('const ' + n + ' = .*;'))[0]),
  common.match(/function court\(s\) \{[\s\S]*?\n  \}/)[0],
  source,
  'window.heroPictures.projects({COURT, clamp, mix, smooth, court, PALE: []})'
].join('\n');
const api = vm.runInNewContext(setup, { window: { heroPictures: {} } });
const { game, flight, strike } = api;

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

test('seven strokes follow distinct physical paths', () => {
  const p = [1.1, .45, 3.35];
  for (const name of ['Drive', 'Crosscourt', 'Drop', 'Boast', 'Lob', 'Volley', 'Kill']) {
    const shot = strike(name, name === 'Kill' ? [2, .45, 5] : p, 1.4);
    assert.equal(shot.name, name);
    assert.equal(shot.fault, undefined, name);
    assert.equal(shot.hits[0].axis, name === 'Boast' ? 0 : 2);
    assert.ok(shot.wall.t < shot.floor.t && shot.floor.t < shot.end);
    assert.deepEqual(api.place(shot, shot.floor.t), shot.floor.p);
    if (name === 'Drop') assert.ok(shot.floor.p[2] > 8);
    if (name === 'Crosscourt') assert.ok(shot.floor.p[0] > 3.2);
    if (name === 'Lob') assert.ok(shot.wall.p[1] > 3.5);
  }
  assert.equal(strike('Drop', p, 1, .5, 1).fault, 'Tin');
  assert.ok(strike('Drive', p, 1, 1).floor.p[2] < strike('Drive', p, 1, .1).floor.p[2]);
});

test('singles court edges, service box and ball match the standard dimensions in metres', () => {
  const c = api.COURT;
  assert.deepEqual([c.length, c.width, c.front, c.rear, c.tin, c.service, c.short, c.box, api.R * 2],
    [9.75, 6.4, 4.57, 2.13, .48, 1.78, 4.26, 1.6, .04]);
});

test('lobs clear a player on the T and drop behind the service boxes', () => {
  for (const z of [.45, 3.5, 6, 8.5, 9.25]) {
    for (const x of [.35, 3.2, 6.05]) {
      for (const aim of [-1, 0, 1]) {
        for (const height of [.08, .85, 1.75]) {
          const f = api.playerShot('Lob', [x, height, z], aim);
          assert.equal(f.fault, undefined);
          const crossing = f.path.find(p => p.t > f.wall.t && p.p[2] <= api.COURT.short);
          assert.ok(crossing.p[1] > 2.02);
          assert.ok(f.floor.p[2] < api.COURT.short - api.COURT.box);
          assert.ok(f.path.every(p => p.p[1] < 5.64));
          if (aim) assert.equal(Math.sign(f.floor.p[0] - 3.2), aim);
        }
      }
    }
  }
});

test('clean drives run down either wall and finish in the back corners', () => {
  for (const side of [-1, 1]) {
    for (const z of [.45, 2, 3.5, 5, 7, 8.5]) {
      for (const x of [.3, 1.5, 2.7]) {
        const p = [3.2 + side * x, .3, z];
        const drive = strike('Drive', p, 1, .53);
        const cross = strike('Crosscourt', p, 1, .45);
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
        const f = strike('Boast', [x, .45, z], dx);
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

function keys(s) {
  const d = {}, target = {};
  api.keyboard({ s, d, keys: new Set() }, target);
  return (key, type = 'keydown', extra = {}) => d['on' + type]({ key, target, type, preventDefault() {}, ...extra });
}

test('the five shot keys play their selected strokes across frame rates', () => {
  for (const [key, name] of [['j','Drive'], ['k','Drop'], ['l','Lob'], ['u','Boast'], ['i','Kill']]) {
    for (const hz of [30, 60, 120]) {
      const s = focusedGame(), g = s.game;
      keys(s)(key);
      for (let i = 1; i < 3 * hz && !g.yours && !g.pause; i++) game(s, i * 1000 / hz);
      assert.equal(g.shot.name, name);
      assert.equal(g.pick, null);
      assert.equal(g.shot.fault, undefined, name);
      assert.equal(s.tag.dataset.call, 'You · ' + name);
    }
  }
});

test('a working boast banks off the near side then crosses the front low to the other half', () => {
  for (const side of [-1, 1]) {
    for (const x of [.25, 1.5, 2.9]) {
      for (const z of [.45, 2.1, 4, 6.5, 8.6]) {
        for (const h of [.1, .8, 1.85]) {
          const p = [3.2 + side * x, h, z];
          const shot = api.playerShot('Boast', p, 0);
          assert.equal(shot.fault, undefined);
          assert.equal(shot.hits[0].axis, 0);
          assert.equal(Math.sign(shot.hits[0].p[0] - 3.2), side);
          assert.equal(shot.hits[1], shot.wall);
          assert.equal(shot.hits[2], shot.floor);
          assert.ok(Math.abs(shot.wall.p[0] - 3.2) < .7);
          assert.ok(shot.wall.p[1] > .55 && shot.wall.p[1] < 1);
          assert.equal(Math.sign(shot.floor.p[0] - 3.2), -side);
          assert.ok(shot.floor.p[2] > 7.5);
          assert.deepEqual(shot.floor.p, api.playerShot('Boast', p, -side).floor.p);
          const trickle = api.playerShot('Boast', p, side);
          assert.equal(Math.sign(trickle.floor.p[0] - 3.2), side);
        }
      }
    }
  }
});

test('neutral drives, drops, lobs and kills stay on the side of contact', () => {
  for (const name of ['Drive', 'Drop', 'Lob', 'Kill']) {
    for (const side of [-1, 1]) {
      for (const z of [1.2, 4, 7]) {
        const p = [3.2 + side * 1.65, .65, z];
        const f = api.playerShot(name, p, 0);
        assert.equal(f.fault, undefined, name);
        assert.equal(Math.sign(f.floor.p[0] - 3.2), side, name);
        assert.deepEqual(f.floor.p, api.playerShot(name, p, side).floor.p);
      }
    }
  }
});

test('a shot can be changed until contact and ignores repeats and shortcuts', () => {
  const s = focusedGame(), press = keys(s);
  press('j');
  game(s, 16);
  assert.equal(s.tag.dataset.call, 'Ready · Drive');
  press('k');
  game(s, 32);
  press('l', 'keydown', { repeat: true });
  press('j', 'keydown', { ctrlKey: true });
  game(s, 48);
  assert.equal(s.game.pick, 'Drop');
});

test('aim and re-aim all five shots with a tap before or after selecting', () => {
  for (const key of ['j','k','l','u','i']) {
    for (const side of [-1,1]) {
      const s = focusedGame(), g = s.game, press = keys(s);
      const aim = side => {
        const letter = side < 0 ? 'a' : 'd';
        press(letter);
        press(letter, 'keyup');
      };
      aim(-side);
      press(key);
      game(s, 16);
      assert.equal(Math.sign(g.preview.landing[0] - 3.2), -side);
      aim(side);
      game(s, 32);
      const { landing, name } = g.preview;
      assert.equal(Math.sign(landing[0] - 3.2), side);
      for (let i = 3; i <= 160 && !g.yours && !g.pause; i++) game(s, i * 16);
      assert.equal(g.shot.name, name);
      if (key === 'j') assert.equal(name, side < 0 ? 'Crosscourt' : 'Drive');
      if (key === 'u') assert.equal(g.shot.hits[0].axis, 0);
      const [x,,z] = g.shot.floor.p;
      assert.equal(Math.sign(x - 3.2), side);
      assert.ok(Math.hypot(x - landing[0], z - landing[2]) < .3, name);
      assert.equal(s.aim, 0);
      assert.equal(g.preview, null);
    }
  }
});

test('WASD movement follows the court axes and releases with a modifier held', () => {
  const s = focusedGame(), press = keys(s);
  press('a');
  assert.equal(s.aim, -1);
  for (const [key, x, z] of [['a',-1,0],['d',1,0],['w',0,1],['s',0,-1]]) {
    press(key);
    assert.deepEqual([...s.dir], [x,z]);
    if (x) assert.equal(s.aim, x);
    press(key, 'keyup', { ctrlKey:true });
    assert.deepEqual([...s.dir], [0,0]);
  }
  press(' ');
  assert.equal(s.next, undefined);
});

test('the elbow folds without stretching either arm segment at any depth', () => {
  for (const side of [-1, 1]) {
    for (const scale of [12, 32, 100]) {
      const shoulder = [120, 80];
      const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) / scale;
      for (let i = 0; i < 250; i++) {
        const ball = shoulder.map((v, j) => v + scale * i / 100 * Math.sin(i + j * Math.PI / 2));
        const { elbow, grip, centre } = api.racket(shoulder, ball, side, scale);
        assert.ok(Math.abs(length(shoulder, elbow) - .345) < 1e-6);
        assert.ok(Math.abs(length(elbow, grip) - .345) < 1e-6);
        assert.ok(Math.abs(length(grip, centre) - .46) < 1e-6);
        if (i <= 115) assert.ok(length(centre, ball) < 1e-6);
      }
    }
  }
});

test('a stretched swing can reach 1.51 metres but not 1.8', () => {
  for (const span of [1.51, 1.8]) {
    const s = focusedGame(), g = s.game;
    g.time = g.shot.end - .1;
    const [x,,z] = api.place(g.shot, g.time);
    g.you.p = [x - span, 0, z];
    keys(s)('j');
    game(s, 1);
    assert.equal(g.yours, span < api.REACH);
  }
});

test('difficulty changes pursuit speed and reaction without changing the opening ball', () => {
  const games = [undefined, 1, 2].map(level => {
    const s = scene();
    s.level = level;
    const g = game(s, 0);
    const serve = g.shot.floor.p;
    keys(s)('j');
    for (let i = 1; i < 140 && !g.yours; i++) game(s, i * 16);
    assert.equal(g.shot.name, 'Drive');
    return { speed: g.speed, delay: g.delay, serve, landing: g.shot.floor.p };
  });
  for (let i = 1; i < games.length; i++) {
    assert.deepEqual(games[i].serve, games[0].serve);
    assert.deepEqual(games[i].landing, games[0].landing);
    assert.ok(games[i].speed > games[i - 1].speed);
    assert.ok(games[i].delay < games[i - 1].delay);
  }
});

test('the Pro bot builds tight length, attacks loose balls and reads the opponent', () => {
  const g = game({ ...scene(), level: 2 }, 0);
  g.random = () => .58;
  g.foe.p = [1.1,0,1.8];
  const rail = api.reply(g, [.3,.3,2]);
  assert.equal(rail.name, 'Drive');
  assert.ok(rail.floor.p[0] < .25 && rail.floor.p[2] < 3);
  g.foe.p = [2,0,5.4];
  g.you.p = [1,0,1.5];
  const loose = [1.35,.92,5.6];
  assert.equal(api.reply(g, loose).name, 'Drop');
  g.you.p = [1,0,6];
  assert.equal(api.reply(g, loose).name, 'Crosscourt');
});

test('T recovery yields when the receiver needs the centre', () => {
  const g = focusedGame().game;
  g.time = .75;
  g.clear = [4.5,0,4.26];
  const aim = [.18,.22,2.1];
  g.you.p = [1.1,0,2];
  const step = api.recover(g, g.you, g.foe, aim);
  assert.ok(Math.abs(step[0] - 3.2) < .5);
  g.you.p = api.T;
  assert.equal(api.recover(g, g.you, g.foe, aim), g.clear);
});

test('amber recovers to the T without overriding WASD or an assisted return', () => {
  function waitForServe(key, pick) {
    const s = focusedGame(), press = keys(s);
    if (key) press(key);
    if (pick) press(pick);
    for (let i = 1; i <= 28; i++) game(s, i * 25);
    return s.game.you.p;
  }
  const [x,,z] = waitForServe();
  assert.ok(Math.hypot(x - 3.2, z - 4.26) < .1);
  assert.ok(waitForServe('a')[0] < 2 && waitForServe('d')[0] > 5);
  assert.deepEqual(waitForServe('a','j'), waitForServe('d','j'));

  const s = focusedGame(), g = s.game;
  keys(s)('j');
  for (let i = 1; i <= 140; i++) {
    game(s, i * 25);
    assert.ok(Math.hypot(g.you.p[0] - g.foe.p[0], g.you.p[2] - g.foe.p[2]) >= .779);
    if (g.rally === 3) break;
  }
  assert.equal(g.rally, 3);
  assert.ok(Math.hypot(g.you.p[0] - 3.2, g.you.p[2] - 4.26) < 1);
});

test('a pause does not advance the rally', () => {
  const s = focusedGame();
  s.away = true;
  for (let i = 1; i <= 60; i++) game(s, i * 16);
  assert.equal(s.game.time, 0);
  assert.match(s.tag.dataset.call, /Paused/);
  s.away = false;
  game(s, 976);
  assert.ok(s.game.time > 0 && s.game.time < .02);
  assert.equal(s.tag.dataset.call, 'Bot serves');
});

test('a missed return ends only on the second bounce and the decision stays readable', () => {
  for (const hz of [30, 60, 120]) {
    const s = scene(), g = game(s, 0);
    const end = g.shot.end;
    for (let i = 1; i <= Math.floor(hz * end); i++) game(s, i * 1000 / hz);
    assert.ok(!g.over);
    game(s, (Math.floor(hz * end) + 1) * 1000 / hz);
    assert.ok(g.pause && !g.over && g.bot === 1);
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
  g.pick = 'Drive';
  game(s, g.t + 8);
}

test('a let replays the same serve while a stroke awards one point and the next serve', () => {
  for (const [offset, result, points] of [[.9, 'Let · No point, replay', 0], [.58, 'Stroke · You +1', 1]]) {
    const s = scene(), g = game(s, 0), side = g.side;
    interference(s, offset);
    assert.equal(s.tag.dataset.call, result);
    const labels = () => s.tag.querySelector('small').children.map(child => child.textContent);
    assert.deepEqual(labels(), ['You ' + points, 'Rally 1', 'Bot 0']);
    for (let i = 1; i <= 145; i++) game(s, 8 + i * 16);
    assert.equal(s.tag.dataset.call, result);
    for (let i = 146; i <= 170; i++) game(s, 8 + i * 16);
    assert.equal(g.points, points);
    assert.equal(g.shot.name, 'Serve');
    assert.equal(Boolean(g.yours), Boolean(points));
    if (!points) assert.equal(g.side, side);
    assert.equal(s.tag.dataset.call, points ? 'Your serve' : 'Bot serves');
  }
});

function focusedGame() {
  const s = scene();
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
  const press = keys(s);
  for (let i = 0; i < 200; i++) {
    press('j');
    game(s, g.t + 16);
  }
  assert.ok(s.game === g && g.over);
  assert.deepEqual([...g.ball, ...g.you.p, ...g.foe.p], positions);
  checkScore(s, you, bot);
}

test('drives produce straight exchanges and a point within 90 seconds', () => {
  const s = focusedGame(), g = s.game;
  let previous, drives = 0;
  for (let frame = 1; frame <= 90 * 30 && !g.points && !g.bot; frame++) {
    if (g.shot !== previous) {
      previous = g.shot;
      if (g.shot.name === 'Drive') drives++;
    }
    if (!g.yours && g.target && !g.pause && g.time > .15) {
      g.pick = 'Drive';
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
