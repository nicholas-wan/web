// Exercise the same trajectory, decision and input functions as the homepage.
// Keep probes in the test VM, never in the public scene.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createHash } = require('node:crypto');
const hero = name => fs.readFileSync(path.join(__dirname, '../../assets/js/hero-' + name + '.js'), 'utf8');
const common = hero('finds');
const source = hero('projects').replace('  SCENES.projects =', `
  return { game, flight, strike, playerShot, lucky, COURT, R, blocks, call, restitution, place, rebound, run, scoreBar, player, court, keyboard, reply, recover, clearSpot, fold, T, REACH, slip, advise, pace, tire, plantFeet, figure, intercept, stretch, sound, volleyAt, stands, arena, hook, paint, cue, dying, wipe, gauge, counsel, clip, arrive, LAW, EYE, eye, judged, because, stepOff, heeded, choose, risen, hunt, offWall, veil, music, tuned };
  SCENES.projects =`);
const setup = [
  common.match(/const COURT = .*;/)[0],
  ...['clamp', 'mix', 'smooth'].map(n => common.match(new RegExp('const ' + n + ' = .*;'))[0]),
  common.match(/function court\(s\) \{[\s\S]*?\n  \}/)[0],
  source,
  'window.heroPictures.projects({SCENES: {projects: {help: ""}}, COURT, clamp, mix, smooth, court, ease: n => n, TAU: 2 * Math.PI, AMBER: "255,184,84", PALE: [157, 244, 222], cx: pen, rgba: () => "", trace: points => pen.trace(points)})'
].join('\n');
// A canvas that draws nothing.
const stop = { addColorStop() {} };
const pen = new Proxy({}, { get: (own, name) => name in own ? own[name] : () => stop, set: (own, name, value) => (own[name] = value, true) });
const api = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen, performance, devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, matchMedia: () => ({ matches: false }) });
const { game, flight, strike } = api;
// The judge on court sees everything as it was, unless a test says otherwise (misread).
const SIGHT = { ...api.EYE };
for (const key in SIGHT) api.EYE[key] = 0;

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
  assert.equal(front(.5).fault, 'Tin');
  assert.equal(front(.501).fault, undefined);
  assert.equal(front(4.551).fault, 'Out');
  assert.equal(front(4.549).fault, undefined);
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

test('cut is backspin: it brings the ball down off the front wall, so kills and drops die short', () => {
  // The same flat ball with and without cut. Speed up the wall just after contact.
  const rise = f => {
    const i = f.path.indexOf(f.wall), a = f.path[i], b = f.path[i + 2];
    return (b.p[1] - a.p[1]) / (b.t - a.t);
  };
  const from = [3.2, 1, 9], flat = flight(from, [0, 0, 8]), cut = flight(from, [0, 0, 8], 2), top = flight(from, [0, 0, 8], -2);
  assert.ok(rise(cut) < rise(flat) - .5 && rise(top) > rise(flat) + .5);
  assert.ok(cut.floor.p[2] > flat.floor.p[2] + .15 && top.floor.p[2] < flat.floor.p[2] - .15);
  assert.ok(cut.end < flat.end && flat.end < top.end);
  // Clean taps. A drop first bounces within a metre of the front wall from
  // anywhere, and a kill from mid-court or deeper within two and a half.
  for (const p of [[1.4, .5, 7.2], [1.6, .6, 4.2], [1, .45, 2], [2.2, 1.3, 5.2]]) {
    for (const side of [0, 3.2]) {
      const at = [side ? 6.4 - p[0] : p[0], p[1], p[2]];
      const drop = api.playerShot('Drop', at, 0, 0, .4), kill = api.playerShot('Kill', at, 0, 0, .4);
      assert.equal(drop.fault || kill.fault, undefined);
      assert.ok(drop.floor.p[2] > 8.75, 'drop ' + at + ' ' + drop.floor.p[2]);
      if (p[2] < 5 && p[1] < 1) assert.ok(kill.floor.p[2] > 7.25, 'kill ' + at + ' ' + kill.floor.p[2]);
      // The second bounce of a kill stays in front of the short line.
      assert.ok(kill.path[kill.path.length - 1].p[2] > 3.4, 'kill end ' + at);
    }
  }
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
  // Only a player standing where the played ball travels gives a stroke.
  const [x, , z] = api.place(shot, shot.wall.t * .6);
  assert.equal(api.call([x + .3, 0, z], p, shot), 'Stroke');
  assert.equal(api.call([3, 0, 7], p, shot), '');
  assert.equal(api.call([x + .3, 0, z], p, { fault: 'Down' }), '');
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
  return { x: 0, y: 0, r, box: { w: 180 }, mouse: [0, 0], tag, link: { style: {} }, k: 1, t0: 0, botFirst: true };
}

function keys(s) {
  const d = {}, target = {};
  api.keyboard({ s, d, keys: new Set() }, target);
  return (key, type = 'keydown', extra = {}) => d['on' + type]({ key, target, type, preventDefault() {}, ...extra });
}

test('a fast shot grazing the opponent between samples counts only below head height', () => {
  const p = [2, .7, 2], foe = [2.44, 0, 4.15];
  function judge(y, h) {
    const path = [p, [2,y,4], [2,h,4.3], [2,2,9.73]].map((p, i) => ({ p, t: i / 100 }));
    return api.call(foe, p, { path, hits: [path[3]], wall: path[3] });
  }
  assert.equal(judge(1, 1), 'Stroke');
  assert.equal(judge(2, 2), '');
  assert.equal(judge(1.88, 2.2), '');
  assert.equal(judge(1.8, 1.95), 'Stroke');
  assert.equal(judge(1.95, 1.8), 'Stroke');
});

test('the five shot keys play their selected strokes across frame rates', () => {
  for (const [key, name] of [['j','Drive'], ['k','Drop'], ['l','Lob'], ['u','Boast'], ['i','Kill']]) {
    for (const hz of [30, 60, 120]) {
      const s = focusedGame(), g = s.game;
      keys(s)(key);
      for (let i = 1; i < 3 * hz && !g.yours && !g.pause; i++) game(s, i * 1000 / hz);
      assert.equal(g.shot.name, name);
      assert.equal(g.pick, null);
      assert.equal(g.shot.fault, undefined, name);
      assert.match(s.tag.dataset.call, new RegExp('^You · (Volley )?' + name + '$', 'i'));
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
  for (const key of ['j','k','l','u','i']) for (const hold of [false, true]) {
    for (const side of [-1,1]) {
      const s = focusedGame(), g = s.game, press = keys(s);
      const aim = side => {
        const letter = side < 0 ? 'a' : 'd';
        press(letter);
        press(letter, 'keyup');
      };
      aim(-side);
      press(key);
      if (!hold) press(key, 'keyup');
      game(s, 16);
      assert.equal(Math.sign(g.preview.landing[0] - 3.2), -side);
      aim(side);
      game(s, 32);
      const { name } = g.preview;
      let { landing } = g.preview;
      assert.equal(Math.sign(landing[0] - 3.2), side);
      // The tap keeps its first target. Compare a held shot to its fully
      // powered target, since the extra pace can change the landing.
      for (let i = 3; i <= 160 && !g.yours && !g.pause; i++) {
        if (hold && g.charge === 1) landing = g.preview.landing;
        game(s, i * 16);
      }
      assert.equal(g.shot.name, name);
      if (key === 'j') assert.equal(name, side < 0 ? 'Crosscourt' : 'Drive');
      if (key === 'u') assert.equal(g.shot.hits[0].axis, 0);
      const [x,,z] = g.shot.floor.p;
      assert.equal(Math.sign(x - 3.2), side);
      assert.ok(Math.hypot(x - landing[0], z - landing[2]) < (key === 'l' ? .45 : .3), name);
      assert.equal(s.aim, 0);
      assert.equal(g.preview, null);
    }
  }
});

test('the guide follows the real contact and clean landing without consuming a random draw', () => {
  for (const hz of [30, 60, 120]) for (const key of ['j','k','i','u','l']) {
    const s = focusedGame(), g = s.game, press = keys(s);
    let draws = 0;
    g.random = () => { draws++; return .5; };
    const step = () => game(s, g.t + 1000 / hz);
    press(key);
    press(key, 'keyup');
    step();
    const { contact, landing } = g.preview;
    assert.ok(contact && landing);
    assert.equal(draws, 0);
    assert.deepEqual([...g.you.aim], [...contact.p]);
    assert.ok(Math.abs(g.you.next - contact.t + g.time) < .00001);
    for (let i = 0; i < hz * 3 && !g.yours && !g.pause; i++) step();
    assert.ok(g.yours);
    assert.ok(Math.abs(contact.t - g.previous.time) < .00001);
    assert.ok(Math.hypot(...landing.map((v,i) => v - g.shot.floor.p[i])) < .001);
  }
});

test('a late chase keeps running without promising a landing after a second bounce', () => {
  const s = focusedGame(), g = s.game;
  g.time = g.shot.end - .18;
  g.you.p = [.4, 0, 8.5];
  keys(s)('j');
  game(s, 16);
  assert.equal(g.preview.landing, undefined);
  assert.equal(s.tag.dataset.call, 'Chasing · Drive');
  assert.ok(g.you.step > 0 && !g.pause);
  for (let i = 0; i < 15 && !g.pause; i++) game(s, g.t + 16);
  assert.equal(s.tag.dataset.call, 'Two bounces · Bot +1');
});

test('a changed swing target cannot snap the planted stance or advance it while paused', () => {
  for (const hz of [30,60,120]) {
    const o = api.player([2,0,2]), target = [2,0,3];
    const pos = api.plantFeet(o, target, 1 / hz);
    assert.ok(pos[2] > 2 && pos[2] <= 2 + 9 / hz);
    assert.deepEqual([...api.plantFeet(o, target, 0)], [...pos]);
    for (let i = 0; i < hz / 4; i++) api.plantFeet(o, target, 1 / hz);
    assert.deepEqual([...o.feet], target);
    assert.deepEqual([...o.p], [2,0,2]);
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
  // Space dives, so it picks no shot by itself, and the arrows move like WASD.
  press(' ');
  assert.equal(s.next, undefined);
  assert.equal(s.dive, true);
  press('ArrowLeft');
  assert.deepEqual([...s.dir], [-1,0]);
  press('ArrowLeft', 'keyup');
  press('ArrowUp');
  assert.deepEqual([...s.dir], [0,1]);
});

test('an arm folds without stretching either part, and a leg lengthens to keep its foot down', () => {
  const length = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
  const shoulder = [1, 1.3, 4];
  for (let i = 1; i < 250; i++) {
    const ball = shoulder.map((n, j) => n + i / 100 * Math.sin(i + j * 2.1));
    const [elbow, hand] = api.fold(shoulder, ball, .36, .33, [0, -1, .4]);
    assert.ok(Math.abs(length(shoulder, elbow) - .36) < 1e-6);
    assert.ok(Math.abs(length(elbow, hand) - .33) < 1e-6);
    const far = length(shoulder, ball);
    if (far > .03 && far < .69) assert.ok(length(hand, ball) < 1e-6);
  }
  const [knee, foot] = api.fold([0, .6, 0], [1, 0, 0], .47, .45, [0, 1, 0], true);
  assert.deepEqual([...foot], [1, 0, 0]);
  assert.ok(Math.abs(length([0, .6, 0], knee) / length(knee, foot) - .47 / .45) < 1e-6);
});

test('both players are right-handed: a ball on the left is a backhand from a body turned to the left wall', () => {
  const spot = [3.2, 0, 4], P = api.court({ x: 0, y: 0, r: 150 });
  const gap = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
  // Half a second of waiting for your shot, then the frame of contact.
  // A late ball is one the feet and the backswing had no warning of.
  const swing = (ball, late) => {
    const o = api.player(spot.slice());
    const g = { you: {}, w: 10, pause: 0, time: 1, server: true, shot: { name: 'Drive' }, dt: 1 / 60, t: 0, yours: true };
    for (let i = 30; i > 0; i--) {
      g.w += g.dt;
      o.aim = ball;
      o.next = late ? 9 : i / 60;
      api.figure(P, g, o, 1);
    }
    Object.assign(o, { hit: g.w, contact: ball });
    g.yours = false;
    g.w += g.dt;
    return { o, g, at: api.figure(P, g, o, 1) };
  };
  for (const x of [2.4, 4]) {
    const ball = [x, .9, 4.1], { o, g, at } = swing(ball);
    assert.ok(gap(at.centre, ball) < 1e-6, 'the sweet spot meets the ball at ' + x);
    assert.ok(Math.abs(gap(at.grip, at.centre) - .46) < 1e-6 && Math.abs(gap(at.shoulder, at.elbow) + gap(at.elbow, at.grip) - .69) < 1e-6, 'nothing stretches at ' + x);
    // The body turns to the wall the ball is on. The racket arm hangs from
    // the right shoulder: the far one in a backhand, the near one in a forehand.
    assert.equal(at.side < -.9, x < 3.2);
    assert.equal(at.side > .9, x > 3.2);
    assert.equal(at.shoulder[2] > o.feet[2], x < 3.2);
    // A second later the player waits square on, racket on the right and the free hand on the left.
    for (let i = 0; i < 60; i++) { g.w += g.dt; api.figure(P, g, o, 1); }
    const rest = api.figure(P, g, o, 1);
    assert.ok(Math.abs(rest.side) < .01 && rest.shoulder[0] > o.feet[0] && rest.elbow[0] > rest.shoulder[0] && rest.palm[0] < o.feet[0], 'ready after ' + x);
  }
  // A late backhand reaches as far as a late forehand.
  for (const x of [2.05, 4.35]) {
    const ball = [x, 1, 4], { at } = swing(ball, true);
    assert.ok(gap(at.centre, ball) < .05, 'a late ball at ' + x);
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
  const games = [undefined, 1, 2, 3].map(level => {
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
    // Your return is as deep at every level. How near the side wall you keep it is the level's (HUGS).
    assert.ok(Math.abs(games[i].landing[2] - games[0].landing[2]) < .1, games[i].landing + ' / ' + games[0].landing);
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

test('the bot attacks a predictable high lob from a balanced position and respects depth', () => {
  const g = focusedGame(1).game;
  g.random = () => .5;
  g.shot = api.playerShot('Lob', [1,.7,5], -1);
  g.yours = true;
  g.foe.p = [1,0,2];
  const ball = [.4,1.6,2];
  g.habit = 2;
  assert.equal(api.reply(g, ball).name, 'Drive');
  g.habit = 3;
  assert.equal(api.reply(g, ball).name, 'Volley');
  g.foe.p[2] = ball[2] = 3.3;
  assert.equal(api.reply(g, ball).name, 'Kill');
  g.foe.p[0] = 2;
  assert.notEqual(api.reply(g, ball).name, 'Kill');
  g.foe.p[0] = 1;
  g.time = g.shot.floor.t;
  assert.notEqual(api.reply(g, ball).name, 'Kill');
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
  // Straight length from a back corner: in to the half-court line first, not up the wall, and not over that line.
  for (const side of [-1, 1]) {
    const out = api.recover(g, g.you, { p: [3.2 + 1.4 * side,0,1.5] }, [3.2 + 2.9 * side,.3,1.2]);
    assert.ok((out[0] - 3.2) * side >= 0 && Math.abs(out[0] - 3.2) < .2 && Math.abs(out[2] - 1.5) < .55, 'side ' + side + ' ' + out);
    // Nor while he waits for the way to open, though clearSpot has picked a place in the other half.
    const wait = api.recover({ yours: true, time: 1.1, clear: [3.2 - 1.2 * side,0,3.2], shot: { name: 'Drive', path: [{ p: [3.2 + 2.6 * side,.4,1.5] }] } },
      { p: [3.2 + .6 * side,0,3.4] }, { p: [3.2 + .2 * side,0,2] }, [3.2 + 2.9 * side,.3,1.2]);
    assert.ok((wait[0] - 3.2) * side >= 0 && Math.abs(wait[0] - 3.2) < .5, 'waiting, side ' + side + ' ' + wait);
  }
  g.time = 1.1;
  assert.equal(api.recover(g, g.you, g.foe, aim), g.clear);
});

test('the waiting player clears a deep ball down the middle on either side of the T', () => {
  // A match played with the same seed can end without a single central drive.
  // Give the real recovery code four known contacts with the receiver in place.
  const g = focusedGame(1).game;
  g.yours = true;
  g.time = .8;
  g.you.p = [...api.T];
  for (const side of [-1, 1]) {
    for (const depth of [1.5, 2.5]) {
      const x = api.COURT.width / 2 + side * .2, ball = [x, .8, depth];
      g.foe.p = [x - side * .6, 0, depth];
      g.clear = api.clearSpot(g.you.p, g.foe.p, ball);
      const target = api.recover(g, g.foe, g.you, ball);
      const label = 'ball ' + ball + ', target ' + target;
      assert.ok(Math.abs(target[0] - x) > .9, label);
      assert.ok(!api.blocks(target, ball), label);
    }
  }
});

test('amber recovers to the T without overriding WASD or an assisted return', () => {
  function waitForServe(key, pick) {
    const s = focusedGame(), press = keys(s);
    if (key) press(key);
    if (pick) press(pick);
    for (let i = 1; i <= 34; i++) game(s, i * 25);
    return s.game.you.p;
  }
  // While the bot's serve is in the air the T is the server's: amber waits where he stood to receive.
  const from = focusedGame().game.you.p, [x,,z] = waitForServe();
  assert.ok(Math.hypot(x - from[0], z - from[2]) < .1);
  assert.ok(waitForServe('a')[0] < 2 && waitForServe('d')[0] > 5);
  assert.deepEqual(waitForServe('a','j'), waitForServe('d','j'));

  const s = focusedGame(2), g = s.game;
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

// The owner, 26 Dec 2026: "when pressing esc i want to see the version number and dev notes".
test('the pause card names the version, and N or a click there asks the page for its notes, with the match still paused', () => {
  for (const page of [true, false]) {
    const s = reviewScene(901), d = { querySelectorAll: () => [] }, canvas = { focus() { s.focused = true; } }, asked = [], rest = { innerHTML: '', style: { setProperty() {} }, get firstChild() { return this.innerHTML || null; } };
    let i = 0;
    s.help = { querySelectorAll: () => [], querySelector: q => q === '.court-rest' || q === '[data-menu=n]' && rest.innerHTML.includes('data-menu="n"') ? rest : null };
    if (page) s.news = from => asked.push(from);
    api.keyboard({ s, d, keys: new Set() }, canvas);
    const step = n => { while (n--) game(s, ++i * 1000 / 60); }, key = (key, repeat = false) => d.onkeydown({ key, repeat, type: 'keydown', target: canvas, preventDefault() {}, stopPropagation() {} });
    step(120);
    key('n');
    assert.equal(asked.length, 0, 'nothing in play');
    s.away = true;
    step(2);
    // A page with no such list has no button, and N is nothing there.
    assert.equal(rest.innerHTML.includes('Version ' + hero('projects').match(/version = '([\d.]+)'/)[1] + '</span> <span>What’s new'), page);
    key('n');
    key('n', true);
    d.onclick({ target: { closest: q => page && q.includes('[data-menu]') ? { dataset: { menu: 'n' }, matches: () => false } : null } });
    assert.equal(asked.length, page ? 2 : 0);
    assert.ok(s.away);
    s.focused = false;
    asked[0]?.focus();
    assert.equal(s.focused, page);
    assert.ok(s.away);
  }
});

test('in a pause a click on Resume does what J does, and a click on Exit game leaves', () => {
  function paused() {
    const s = reviewScene(901), d = { querySelectorAll: () => [] }, canvas = { focus() { s.focused = true; } };
    let i = 0;
    s.left = 0;
    s.play = { click() { s.left++; } };
    api.keyboard({ s, d, keys: new Set() }, canvas);
    const step = n => { while (n--) game(s, ++i * 1000 / 60); };
    step(120);
    s.away = true;
    step(2);
    assert.match(s.tag.dataset.call, /^Paused/);
    return { s, d, canvas, step, click: menu => d.onclick({ target: { closest: q => q.includes('[data-menu]') ? { dataset: { menu }, matches: () => false } : null } }) };
  }
  const a = paused(), b = paused();
  a.click('j');
  for (const type of ['keydown', 'keyup']) b.d['on' + type]({ key: 'j', type, target: b.canvas, preventDefault() {}, stopPropagation() {} });
  assert.deepEqual([a.s.away, a.s.focused, a.s.left], [false, true, 0]);
  a.step(200);
  b.step(200);
  assert.equal(state(a.s.game), state(b.s.game), 'the match goes on as it does after J');
  const c = paused();
  c.click('q');
  assert.deepEqual([c.s.left, c.s.away], [1, true]);
  // Escape goes on too (s.go, which the page calls), once the pause is a third of a second old. It is no shot key.
  const e = paused();
  e.s.game.stopped = performance.now() - 200;
  e.s.go();
  assert.equal(e.s.away, true, 'a double tap stays paused');
  e.s.game.stopped -= 200;
  e.s.go();
  assert.deepEqual([e.s.away, e.s.focused, !!e.s.next, e.s.left], [false, true, false, 0]);
  // Q is the key of Exit game in a pause, and no key at all in play.
  const q = s => s.d.onkeydown({ key: 'q', type: 'keydown', target: s.canvas, preventDefault() {}, stopPropagation() {} });
  q(e);
  assert.equal(e.s.left, 0);
  e.s.away = true;
  e.step(2);
  e.s.game.stopped = performance.now() - 400;
  q(e);
  assert.equal(e.s.left, 1);
});

// The owner, 25 Dec 2026: "resume should have a countdown too".
test('a rally picked up after a pause is held for a count of three, and a pause between points is not', () => {
  const { s, tap, step, rally } = match(901), g = rally(3, false), at = () => JSON.stringify([g.time, g.ball, g.you.p, g.foe.p]);
  s.report = () => {};
  const resume = () => { s.away = true; step(2); assert.equal(g.ready, 0); tap('j'); step(); };
  resume();
  const was = at();
  step(60);
  tap('k');
  tap(' ');
  assert.deepEqual([at(), s.next, !!s.dive], [was, null, false], 'nothing moves and no key plays a shot');
  // Paused again in the count, it starts over.
  resume();
  let n = 1;
  while (at() === was && n < 300) { step(); n++; }
  assert.ok(Math.abs(n / 60 - 1.95) < .05, 'held for ' + n / 60 + ' s');
  // The marker, who speaks at the end of a point, needs a page.
  s.report = null;
  while (!(g.pause > 0)) step();
  s.report = () => {};
  s.away = true;
  step(2);
  tap('w');
  const w = g.w;
  step(2);
  assert.ok(!(g.ready > 0) && g.w > w, 'no count between points');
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
function interference(s, offset, rally = 2) {
  const g = s.game;
  for (let i = 0; g.yours && i < 200; i++) game(s, g.t + 16);
  assert.ok(!g.yours && !g.pause);
  g.time = g.shot.floor.t + .07;
  const [x, , z] = api.place(g.shot, g.time);
  // A ball by the left wall is met from the open side: with his feet against the wall he steps off it before he swings (2.32).
  const tight = x < 1.05;
  g.you.p = [x + (tight ? .8 : -.8), 0, z];
  g.foe.p = tight ? [x + .04, 0, z + offset] : [x + offset, 0, z - .04];
  g.pick = 'Drive';
  // The swing comes here, whether or not he would have let the ball rise.
  g.target = g.base = g.shot.floor;
  g.rally = rally;
  game(s, g.t + 8);
}

test('a let replays the same serve while a stroke awards one point and the next serve', () => {
  for (const [offset, result, points] of [[.9, 'Let', 0], [.58, 'Stroke · You +1', 1]]) {
    const s = scene(), g = game(s, 0), side = g.side;
    interference(s, offset);
    assert.equal(s.tag.dataset.call, result);
    const labels = () => s.tag.querySelector('small').children.map(child => child.textContent);
    assert.deepEqual(labels(), ['You ' + points, 'Rally 2', 'Bot 0']);
    for (let i = 1; i <= 145; i++) game(s, 8 + i * 16);
    assert.equal(s.tag.dataset.call, result);
    for (let i = 146; i <= 170; i++) game(s, 8 + i * 16);
    // The bot serves by itself. Your own serve waits for a key.
    assert.equal(Boolean(g.serving), Boolean(points));
    if (points) {
      assert.match(s.tag.dataset.call, /^Your serve · (A\/D picks the box · )?J serve/);
      keys(s)('j');
      for (let i = 0; i < 30; i++) game(s, g.t + 16);
    }
    assert.equal(g.points, points);
    assert.equal(g.shot.name, 'Serve');
    assert.equal(Boolean(g.yours), Boolean(points));
    if (!points) assert.equal(g.side, side);
    assert.equal(s.tag.dataset.call, points ? 'Your serve' : 'Bot serves');
  }
});

function focusedGame(level) {
  const s = scene();
  s.level = level;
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
  assert.ok(wall > .9 && wall + .24 < 1.55);
  assert.ok(z > 2.71 && z < 4.21);
}

function nextServe(s, yours, side) {
  const g = s.game;
  assert.ok(g.pause && !g.over);
  for (let i = 0; g.pause && i < 300; i++) {
    if (g.serving) keys(s)('j');
    game(s, g.t + 16);
  }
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
  const s = focusedGame(2), g = s.game;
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
  // The bot can miss a serve. Not here.
  g.random = () => .5;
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
  g.appeals[0] = 0;
  interference(s, .58);
  checkScore(s, 11, 10);
  nextServe(s, true, -box);
  interference(s, .58);
  checkFinal(s, 12, 10);
});

// Step until the given side has struck a new ball, or the rally stops.
function untilShot(s, yours, limit = 400) {
  const g = s.game, before = g.shot;
  for (let i = 0; i < limit && (g.shot === before || g.yours !== yours) && !(g.pause > 0); i++) game(s, g.t + 16);
  return g.shot;
}

test('the server keeps a foot down inside the box, bends the free arm one way, and goes one way: from the box to the T', () => {
  const P = api.court({ x: 0, y: 0, r: 150 }), LINE = .1;
  // How far the forearm folds to the front of the body (1) or, against the joint, to its back (-1). 1 for an arm held straight.
  const hinge = ({ shoulder, other, crook, palm }) => {
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => v.map(n => n / (Math.hypot(...v) || 1));
    const F = unit([other[2] - shoulder[2], 0, shoulder[0] - other[0]]), a = unit(crook.map((n, i) => n - other[i])), f = palm.map((n, i) => n - crook[i]);
    const along = f.reduce((sum, n, i) => sum + n * a[i], 0), fold = f.map((n, i) => n - along * a[i]);
    if (Math.hypot(...fold) < .1) return 1;
    const v = [-a[2], 0, a[0]], w = cross(v, F), ww = cross(v, w), d = unit(F.map((n, i) => n + w[i] + ww[i] / (1 - a[1])));
    return unit(fold).reduce((sum, n, i) => sum + n * d[i], 0);
  };
  const inside = ([x, z], side) => { const wall = side > 0 ? 6.4 - x : x; return wall < 1.6 - LINE && z < 4.26 - LINE && z > 2.66 + LINE; };
  for (const bot of [false, true]) for (const side of [1, -1]) for (const key of bot ? ['j'] : ['j', 'l', 'i']) {
    const what = (bot ? 'the bot' : 'you') + (side > 0 ? ' right ' : ' left ') + key, s = scene();
    s.botFirst = s.waiting = bot;
    const g = game(s, 0), press = keys(s), o = bot ? g.foe : g.you;
    const draw = () => { game(s, g.t + 1000 / 60); return api.figure(P, g, o, 1); };
    if (!bot && side > 0) {
      // Before the first key of a match the clock stands still, and the server is in the box all the same.
      s.away = true;
      for (let i = 0; i < 5; i++) assert.ok(draw().legs.every(l => inside([l.fx, l.fz], side)), what + ': waits in the box');
      s.away = false;
    }
    // He walks to the box, and is given time to stand in it.
    g.side = side;
    for (let i = 0; i < 150; i++) draw();
    s.waiting = false;
    if (!bot) press(key);
    for (let i = 0; i < 180 && !(g.wind > -.4 && g.wind < 0); i++) draw();
    let last, strike, was;
    for (let i = 0; i < 100 && !(strike && g.time > .7); i++) {
      const at = draw(), x = o.feet[0], elbow = at.crook.map((n, k) => n - at.other[k]);
      assert.ok(hinge(at) > .5, what + ': the elbow bends forwards, ' + hinge(at).toFixed(2) + ' at ' + i);
      if (last) assert.ok(Math.hypot(...elbow.map((n, k) => n - was[k])) < .2, what + ': the elbow does not jump, at ' + i);
      if (last !== undefined) assert.ok((last - x) * side > -1e-4, what + ': never away from the T, at ' + i);
      if (!g.pause && !strike) {
        strike = at.legs.find(l => l.j === -side);
        assert.ok(inside([strike.fx, strike.fz], side) && strike.lift < .01, what + ': a foot is down inside the box at the strike');
        const near = side > 0 ? 6.4 - x : x;
        assert.ok(near > .9 && near < 1.4, what + ': clear of the side wall, ' + near.toFixed(2));
      }
      last = x;
      was = elbow;
    }
    assert.ok(strike && Math.abs(last - 3.2) < 1.3, what + ': served, and near the T');
  }
});

test('you serve first, and J, L and I give a length, lob and hard serve', () => {
  const speeds = {};
  for (const [key, high] of [['j', false], ['l', true], ['i', false]]) {
    const s = scene();
    s.botFirst = false;
    const g = game(s, 0), press = keys(s);
    assert.ok(g.server && g.serving && !g.shot);
    assert.match(s.tag.dataset.call, /^Your serve · A\/D picks the box · J serve · L lob · I hard$/);
    for (let i = 1; i <= 120; i++) game(s, i * 16);
    assert.ok(g.serving && !g.shot);
    press('w');
    game(s, g.t + 16);
    assert.ok(!g.shot);
    // Drop and boast are not serves, and their keys do nothing here.
    press('k');
    press('u');
    game(s, g.t + 16);
    assert.ok(g.serving && !g.shot && !s.next);
    g.random = () => .5;
    press(key);
    for (let i = 0; i < 30; i++) game(s, g.t + 16);
    assert.ok(g.yours && g.shot.name === 'Serve' && !g.serving);
    assert.equal(g.shot.fault, undefined);
    assert.equal(g.shot.wall.p[1] > 4, high);
    assert.ok(g.shot.floor.p[0] < 3.175 && g.shot.floor.p[2] < 4.26);
    assert.equal(s.tag.dataset.call, 'Your serve');
    speeds[key] = g.shot.kmh;
  }
  assert.ok(speeds.l < speeds.j && speeds.j < speeds.i);
  assert.equal(game({ ...scene(), botFirst: true }, 0).shot.name, 'Serve');
  // The hard serve misses about one in twelve and the lob, the safe one, one in 25 to 50 by level: a roll that
  // faults the hard serve leaves the lob in. The length serve never misses.
  for (const [key, fault, roll] of [['j', undefined, .015], ['l', 'Out', .015], ['i', 'Fault', .015], ['l', undefined, .05], ['i', 'Fault', .05]]) {
    const s = scene();
    s.botFirst = false;
    const g = game(s, 0);
    g.random = () => roll;
    keys(s)(key);
    for (let i = 0; i < 30; i++) game(s, g.t + 16);
    assert.equal(g.shot.fault, fault);
  }
});

test('holding a shot key adds pace without changing the length, and a tap stays soft', () => {
  const [held, tapped] = [false, true].map(tap => {
    const s = focusedGame(), g = s.game, press = keys(s);
    g.random = () => .5;
    for (let i = 0; i < 25; i++) game(s, g.t + 16);
    press('j');
    if (tap) press('j', 'keyup');
    return untilShot(s, true);
  });
  assert.equal(held.name, 'Drive');
  assert.ok(held.kmh > tapped.kmh + 20);
  assert.ok(Math.abs(held.floor.p[2] - tapped.floor.p[2]) < .6);
  assert.ok(held.floor.t < tapped.floor.t - .15);
});

test('a key pressed while the bot is still swinging is kept for the reply', () => {
  const s = scene();
  s.botFirst = false;
  s.level = 2;
  const g = game(s, 0), press = keys(s);
  press('j');
  for (let i = 0; i < 30; i++) game(s, g.t + 16);
  assert.ok(g.yours);
  press('k');
  press('a');
  press('a', 'keyup');
  for (let i = 0; i < 6; i++) game(s, g.t + 16);
  assert.ok(g.yours && s.next === 'Drop' && !g.pick);
  untilShot(s, false);
  assert.equal(g.yours, false);
  assert.equal(untilShot(s, true).name, 'Drop');
  assert.ok(g.shot.floor.p[0] < 3.2);
  assert.deepEqual([...g.breakdown.Drop], [1, 0, 0]);
});

test('a firm drop travels farther and a punched lob goes flatter on either side', () => {
  for (const side of [-1, 1]) for (const name of ['Drop', 'Lob']) {
    const play = q => api.playerShot(name, [3.2 + side * 2, .6, 3.6], side, 0, q);
    const tap = play(.4), held = play(1);
    assert.ok(!tap.fault && !held.fault && held.kmh > tap.kmh);
    assert.ok(held.floor.p[2] < tap.floor.p[2] - .25);
    if (name === 'Lob') assert.ok(held.wall.p[1] < tap.wall.p[1] - .1);
    else assert.ok(held.floor.p[2] > 8);
  }
});

test('running costs legs, a rest returns some, and tired legs are slower and looser', () => {
  const o = api.player([3.2, 0, 4]);
  assert.equal(api.pace(o), 1);
  o.step = 31;
  api.tire(o, 0, .5);
  assert.ok(o.legs > .8 && o.legs < .83);
  const tired = api.pace(o);
  assert.ok(tired < .95 && tired > .93);
  api.tire(o, 31, 5);
  assert.ok(o.legs > .86 && o.legs < .89);
  const g = { random: () => .9 };
  const fresh = api.slip(g, 'Drop', [2, .5, 7], 0, .5, 1), spent = api.slip(g, 'Drop', [2, .5, 7], 0, .5, .2);
  assert.ok(Math.abs(spent[0]) > 1.5 * Math.abs(fresh[0]));
});

test('a kill is a gamble from the back, safer on a loose ball up the court, and Club errs more than Pro', () => {
  let seed = 99;
  const g = { random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  const tins = (p, q, skill) => {
    let n = 0;
    for (let i = 0; i < 500; i++) {
      if (api.playerShot('Kill', p, 0, 0, q, ...api.slip(g, 'Kill', p, 0, q, 1, skill)).fault === 'Tin') n++;
    }
    return n / 500;
  };
  const front = tins([2.2, .8, 7.3], .6, 1), back = tins([2.2, .8, 1.4], .6, 1);
  assert.ok(front < .08, 'front ' + front);
  assert.ok(back > .14 && back < .4, 'back ' + back);
  assert.ok(tins([2.2, .8, 1.4], 1, 1) > back);
  assert.ok(tins([2.2, .25, 4.5], .6, 1) > tins([2.2, .8, 4.5], .6, 1));
  assert.ok(tins([2.2, .8, 4.5], .6, 1.5) > tins([2.2, .8, 4.5], .6, .85));
  // Ripe: a ball that sits up clear of the side wall, the striker standing near the T. A tap all but never finds the
  // tin; a full swing, or a ball taken just off its bounce, still does now and then, far less than it did. On the
  // run, away from the T, off a ball that stays down or tight to the wall, it is the gamble it was.
  const ripe = more => Object.assign([2.2, .8, 4.5], { home: .5, run: .2, rise: .8, ...more });
  assert.ok(tins(ripe(), .6, 1) < .03, 'ripe, tapped');
  const full = tins(ripe(), 1, 1), low = tins(Object.assign(ripe(), { 1: .23 }), .6, 1);
  assert.ok(full < .6 * tins([2.2, .8, 4.5], 1, 1), 'ripe, full power ' + full);
  assert.ok(low > .01 && low < .6 * tins([2.2, .23, 4.5], .6, 1), 'ripe, taken just off the bounce ' + low);
  for (const off of [{ run: 4 }, { home: 3 }, { rise: .3 }]) assert.ok(tins(ripe(off), .6, 1) > .03, 'not ripe ' + JSON.stringify(off));
  assert.ok(tins(Object.assign([.3, .8, 4.5], { home: .5, run: .2, rise: .8 }), .6, 1) > .03, 'tight');
  // Set and in balance on a ball that sits up, taken just off its bounce, on half-tired legs, a kill
  // finds the tin about one time in twelve on a tap and one in seven at full power. Full power is never as safe as a tap.
  const set = (q, legs, more) => {
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      const p = Object.assign([1.4, .24, 4], { home: .75, run: .3, rise: .7, ...more });
      if (api.playerShot('Kill', p, 0, 0, q, ...api.slip(g, 'Kill', p, 0, Math.min(1, q), legs)).fault === 'Tin') n++;
    }
    return n / 1000;
  };
  const tap = set(.4, .5), held = set(1.24, .5);
  assert.ok(tap > .03 && tap < .12, 'ready, tapped ' + tap);
  assert.ok(held > tap && held < .2, 'ready, full power ' + held);
  assert.ok(set(.4, .5, { run: 4 }) > 2 * tap && set(.4, .5, { rise: .3 }) > 2 * tap, 'the run or a dead ball still costs');
  // A lob met overhead behind the T is a gamble; in front of the T, or at the waist, it is not.
  const lob = (y, z) => tins(Object.assign([1.4, y, z], { home: .9, run: .2, rise: y }), .4, 1);
  assert.ok(lob(2.1, 3.25) > .1 && lob(2.1, 3.25) > 3 * lob(1.2, 3.25), 'overhead and deep ' + lob(2.1, 3.25));
  assert.ok(lob(2.1, 5.75) < .03, 'a loose lob in front of the T ' + lob(2.1, 5.75));
});

// The owner, 26 Dec 2026: "front court kills also tend to tin a bit too much". A stretch cost a kill as much from 2 m as from the back.
test('a set kill from the front seldom finds the tin, a stretched or very low one more often, but not most of the time', () => {
  let seed = 99;
  const g = { random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  const tins = (edge, more, q = .4) => {
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      const p = Object.assign([1.8, .4, 7.8], { home: -3, run: edge ? 4 : .5, rise: .7, ...more });
      if (api.playerShot('Kill', p, 0, edge, q, ...api.slip(g, 'Kill', p, edge, q, .7)).fault === 'Tin') n++;
    }
    return n / 1000;
  };
  const set = tins(0), low = tins(0, { 1: .2, rise: .25 }), reaching = tins(.4), full = tins(.9), held = tins(.4, {}, 1);
  assert.ok(set < .08, 'set, sits up ' + set);
  assert.ok(low > .05 && low > 2 * set && low < .4, 'set, very low ' + low);
  assert.ok(reaching > set && reaching < .2, 'reaching ' + reaching);
  assert.ok(full > 1.5 * reaching && full > .1 && full < .45, 'full stretch ' + full);
  assert.ok(held > reaching && held < .4, 'reaching, full power ' + held);
  // The same stretch costs more from further back, and from in front a swing without error clears the tin.
  assert.ok(tins(.4, { 2: 5.2 }) > 1.3 * reaching);
  for (const [z, q] of [[7, .4], [7.8, .4], [7.8, 1], [8.4, 1]]) assert.notEqual(api.playerShot('Kill', [1.8, .4, z], 0, .9, q).fault, 'Tin', z + ' ' + q);
});

// The owner, 26 Dec 2026: "i dont think it should be so easy to find a nick, unless really in a very good position. game might not be that fun if cannot defend".
test('a held kill across the court finds the nick about one time in four from a really good position, one in ten from an ordinary one, hardly ever at a stretch', () => {
  // An even generator (mulberry32): the plain one's draws hang together and put a cell of 9.5% at 11.
  let seed = 99;
  const g = { random: () => { let n = seed = seed + 0x6D2B79F5 | 0; n = Math.imul(n ^ n >>> 15, n | 1); n ^= n + Math.imul(n ^ n >>> 7, n | 61); return ((n ^ n >>> 14) >>> 0) / 4294967296; } };
  const nicks = (edge, more) => {
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      const p = Object.assign([1.8, .9, 7.75], { home: -3, run: .3, rise: .9, hand: .5, ...more });
      if (api.playerShot('Kill', p, 1, edge, 1.24, ...api.slip(g, 'Kill', p, edge, 1, .7, 1, .84)).nick === 'full') n++;
    }
    return n / 4000;
  };
  const best = nicks(0);
  assert.ok(best > .18 && best < .33, 'set, sits up ' + best);
  // No cliff on the way down: an ordinary ball at the knee, then a step short of set, then a reach.
  const plain = nicks(0, { 1: .65, rise: .7 }), barely = nicks(.12);
  assert.ok(plain > .06 && plain < .16 && plain < .7 * best, 'set, an ordinary ball ' + plain);
  assert.ok(barely > .01 && barely < .09 && barely < .7 * plain, 'barely reaching ' + barely);
  for (const z of [6.9, 7.75, 8.15, 8.55]) for (const edge of [.2, .5, .9]) {
    // 1% on average, 4 at most, from close in; the rest is room for 4,000 draws.
    const n = nicks(edge, { 2: z, run: 2 });
    assert.ok(n < .06, 'reaching ' + edge + ' from ' + (9.75 - z) + ': ' + n);
  }
  for (const [name, more] of Object.entries({ low: { 1: .3 }, dead: { rise: .3 }, tight: { 0: .4 }, 'on the run': { run: 3.5 }, deep: { 2: 4.4, home: .35 } })) {
    const n = nicks(0, more);
    assert.ok(n < .06, name + ' ' + n);
  }
});

test('your kill asks how far up the court the ball is, not how near the T you stand', () => {
  const s = focusedGame(1), g = s.game, press = keys(s);
  let seen = 0;
  for (let i = 0; i < 6000 && seen < 5; i++) {
    if (g.serving || !g.yours && !g.pause && !g.pick && g.time > .1) press('i');
    game(s, g.t + 16);
    const c = g.preview?.contact;
    if (!c || c.air) continue;
    seen++;
    assert.ok(Math.abs(c.p.home - (9.75 - c.p[2] - 5)) < 1e-9);
  }
  assert.ok(seen);
});

test('the bot reads a repeated shot: it starts sooner, runs harder and leans where it lands', () => {
  const s = focusedGame(2), g = s.game, press = keys(s), seen = [];
  for (let i = 0; i < 4000 && seen.length < 3; i++) {
    if (!g.yours && !g.pause && !g.pick && g.time > .1) press('j');
    if (g.serving) press('j');
    // On spent legs no drive hugs the wall, which would start the bot sooner too.
    g.you.legs = .15;
    const before = g.shot;
    game(s, g.t + 16);
    if (g.shot !== before && g.yours && g.shot.name === 'Drive') seen.push([g.habit, g.delay, g.speed, g.lean]);
  }
  assert.deepEqual(seen.map(e => e[0]), [1, 2, 3]);
  assert.ok(seen[1][1] < seen[0][1] && seen[2][1] < seen[1][1]);
  assert.ok(seen[1][2] > seen[0][2] && seen[2][2] > seen[1][2]);
  assert.equal(seen[0][3], 0);
  assert.ok(seen[2][3] < 0);
});

test('the coach names the percentage shot for the ball and the bot', () => {
  const g = focusedGame().game, tip = () => api.advise(g)[0];
  g.you.legs = g.foe.legs = 1;
  g.shot = strike('Drop', [3.2, .5, 5], 2);
  g.you.p = [2.2, 0, 7];
  g.foe.p = [3.2, 0, 2];
  assert.equal(tip(), 'K');
  g.foe.p = [3.2, 0, 6];
  assert.equal(tip(), 'JL');
  g.you.p = [5.5, 0, 1];
  assert.equal(tip(), 'L');
  g.shot = strike('Drive', [1, .5, 6], 1);
  g.you.p = [2.2, 0, 3.5];
  g.foe.p = [3.2, 0, 4.26];
  assert.equal(tip(), 'J');
  g.foe.legs = .3;
  assert.equal(tip(), 'JK');
  g.shot = { fault: 'Tin' };
  assert.equal(api.advise(g), null);
});

test('winners, errors and the longest rally are tallied for the summary', () => {
  const s = scene(), g = game(s, 0);
  for (let i = 0; !(g.pause > 0) && i < 300; i++) game(s, g.t + 16);
  assert.deepEqual([...g.stat], [0, 1, 0, 0]);
  assert.equal(g.best, 1);
  g.stat = [0, 0, 0, 0];
  for (let i = 0; g.pause && i < 300; i++) game(s, g.t + 16);
  assert.ok(!g.yours && g.shot.name === 'Serve');
  g.shot.fault = 'Tin';
  g.shot.end = g.time + .02;
  for (let i = 0; !(g.pause > 0) && i < 30; i++) game(s, g.t + 16);
  assert.deepEqual([...g.stat], [0, 0, 0, 1]);
  assert.equal(s.tag.dataset.call, 'Tin · You +1');
  assert.ok(g.you.legs <= 1 && g.foe.legs <= 1);
});

test('a new server picks the box with A or D, and a server who holds serve must alternate', () => {
  const s = scene();
  s.botFirst = false;
  const g = game(s, 0), press = keys(s);
  assert.ok(g.serving && g.choose && g.side === 1);
  press('d');
  game(s, g.t + 16);
  assert.ok(g.serving && g.side === 1);
  press('d', 'keyup');
  // A tap is down and up again before the next frame, and still counts.
  press('a');
  press('a', 'keyup');
  game(s, g.t + 16);
  assert.ok(!g.serving && g.side === -1);
  // The scene's own box, which places the caption, is not touched.
  assert.equal(typeof s.box, 'object');
  assert.ok(!g.choose, 'the one change is spent');
  for (let i = 0; !g.serving && i < 250; i++) game(s, g.t + 16);
  assert.ok(g.serving && g.you.p[0] < 3.2 && g.foe.p[0] > 3.2);
  press('j');
  for (let i = 0; i < 30; i++) game(s, g.t + 16);
  assert.equal(g.shot.fault, undefined);
  assert.ok(g.shot.floor.p[0] > 3.225 && g.shot.floor.p[2] < 4.26);
  // Win the rally on serve: the next serve is from the other box, with no choice.
  g.shot.end = g.time + .02;
  g.target = null;
  for (let i = 0; !(g.pause > 0) && i < 30; i++) game(s, g.t + 16);
  assert.equal(g.points, 1);
  for (let i = 0; !g.serving && i < 400; i++) game(s, g.t + 16);
  assert.ok(g.serving && !g.choose && g.side === 1);
  assert.equal(s.tag.dataset.call, 'Your serve · J serve · L lob · I hard');
  press('a');
  press('a', 'keyup');
  game(s, g.t + 16);
  game(s, g.t + 16);
  assert.ok(g.serving && g.side === 1);
});

test('a fresh serve and a box change during the break preserve the decision until play resumes', () => {
  const s = focusedGame(), g = s.game, press = keys(s);
  interference(s, .58);
  const call = s.tag.dataset.call, side = g.side;
  assert.ok(g.choose && g.server);
  const tap = key => { press(key); press(key, 'keyup'); };
  tap('j');
  assert.ok(!s.next);
  for (let i = 0; i < 50; i++) game(s, g.t + 16);
  tap(side < 0 ? 'd' : 'a');
  tap('l');
  game(s, g.t + 16);
  assert.equal(g.side, -side);
  assert.equal(s.next, 'Lob');
  tap('k');
  assert.equal(s.next, 'Lob');
  tap('j');
  assert.equal(s.next, 'Drive');
  for (let i = 0; i < 95; i++) game(s, g.t + 16);
  assert.equal(s.tag.dataset.call, call);
  assert.ok(g.pause);
  nextServe(s, true, -side);
  assert.equal(g.rally, 1);
  assert.equal(s.next, null);
  assert.equal(g.shot.fault, undefined);
  assert.ok(g.shot.kmh > 55 && g.shot.kmh < 80);
});

test('the same server must replay a let from the same box', () => {
  const s = focusedGame(), g = s.game;
  g.server = true;
  const side = g.side;
  interference(s, .9);
  assert.ok(g.let && !g.choose);
  for (let i = 0; i < 50; i++) game(s, g.t + 16);
  keys(s)(side < 0 ? 'd' : 'a');
  nextServe(s, true, side);
});

test('serve choices survive a box change, including two keys in one frame', () => {
  for (const delay of [0, 1, 20]) {
    const s = scene();
    s.botFirst = false;
    const g = game(s, 0), press = keys(s);
    g.random = () => .5;
    press('a');
    press('a', 'keyup');
    for (let i = 0; i < delay; i++) game(s, g.t + 16);
    press('l');
    press('l', 'keyup');
    press('k');
    for (let i = 0; !g.shot && i < 250; i++) game(s, g.t + 16);
    assert.equal(g.shot?.name, 'Serve');
    assert.ok(g.shot.wall.p[1] > 4 && g.shot.floor.p[0] > 3.2);
    assert.ok(g.you.p[0] < 3.2 && !s.next && !g.crossing);
    assert.deepEqual([...g.breakdown.Serve], [1, 0, 0]);
  }
});

// The owner, 26 Dec 2026: "players shouldnt be get to keep switching, change once and thats it. need to give opponent time to prepare".
test('the box is changed once, at a walk, and the serve waits until the receiver has been in place for a moment', () => {
  for (const early of [true, false]) {
    const s = scene();
    Object.assign(s, { botFirst: false, level: 1 });
    const g = game(s, 0), press = keys(s), tap = key => { press(key); press(key, 'keyup'); };
    const line = () => api.cue(s, true);
    game(s, 16);
    // The box he stands in is no change.
    tap('d');
    game(s, g.t + 16);
    assert.ok(g.choose && g.side === 1 && !g.fixed);
    assert.equal(line(), 'Your serve · A or D picks the box, once · J serves');
    tap('a');
    game(s, g.t + 16);
    assert.ok(!g.choose && g.side === -1 && g.crossing);
    assert.equal(line(), 'Your opponent is getting ready · J to queue a serve');
    // Back again: refused, and said for a moment.
    tap('d');
    game(s, g.t + 16);
    assert.equal(g.side, -1);
    assert.equal(line(), 'Box chosen · One change a serve');
    if (early) { tap('j'); assert.equal(s.next, 'Drive'); }
    let fast = 0, stood = 0, n = 0;
    const from = g.w, at = side => 3.2 - side * 1.5;
    for (; !g.shot && n < 400; n++) {
      const was = [...g.you.p];
      game(s, g.t + 1000 / 60);
      if (g.shot) break;
      fast = Math.max(fast, Math.hypot(g.you.p[0] - was[0], g.you.p[2] - was[2]) / g.dt);
      if (Math.abs(g.foe.p[0] - at(-1)) < .1) stood += g.dt;
      if (n === 100) tap('d');
      if (early && n === 60) { assert.equal(line(), 'Serve queued · Your opponent is getting ready'); }
      if (!early && g.serving && !s.next) { assert.ok(stood > .85, 'asked for after ' + stood); g.fixed = 0; assert.equal(line(), 'Your serve · Press J'); tap('j'); }
    }
    assert.equal(g.shot.name, 'Serve');
    assert.ok(g.side === -1 && g.you.p[0] < 3.2 && g.shot.floor.p[0] > 3.2);
    assert.ok(fast < 2.8, 'a walk: ' + fast);
    assert.ok(stood > .85 && stood < 2.1, 'the receiver stood for ' + stood);
    assert.ok(g.w - from > 2 && g.w - from < 3.6, 'struck after ' + (g.w - from));
    assert.ok(!g.moved && !g.set, 'and the next serve starts afresh');
  }
});

test('no serve is struck before the receiver has stood in his place for a moment, whoever serves', () => {
  let serves = 0;
  for (const seed of [901, 902]) {
    const o = match(seed), { s } = o;
    let stood = 0;
    for (let i = 0; i < 60 * 90 && !s.game.over; i++) {
      const g = s.game, b = g.server ? g.foe : g.you, p = (b.real || b).p;
      stood = g.pause && Math.hypot(p[0] - (3.2 - g.side * 1.5), p[2] - 2.06) < .1 ? stood + g.dt : 0;
      if (g.serving) { o.tap('j'); }
      const was = g.pause > 0;
      o.step();
      if (was && s.game === g && !g.pause && g.shot.name === 'Serve') { serves++; assert.ok(stood > .8, 'stood for ' + stood); }
    }
  }
  assert.ok(serves > 5, serves + ' serves');
});

test('the shot table separates winners, errors and strokes, and Club explains a miss', () => {
  for (const fault of [true, false]) {
    const s = scene();
    s.botFirst = false;
    const g = game(s, 0);
    g.random = () => .05;
    keys(s)(fault ? 'i' : 'j');
    for (let i = 0; i < 30; i++) game(s, g.t + 16);
    if (!fault) g.shot.end = .03;
    for (let i = 0; !g.pause && i < 200; i++) game(s, g.t + 16);
    assert.deepEqual([...g.breakdown.Serve], fault ? [1, 0, 1] : [1, 1, 0]);
    if (fault) assert.match(g.tip[1], /J serves safely/);
  }
  const s = focusedGame();
  interference(s, .58);
  assert.equal(s.game.points, 1);
  assert.deepEqual(Object.keys(s.game.breakdown), []);
});

test('the return of serve is judged like any other: a crowded swing is a let, a prevented one a stroke, and so for the way to the ball', () => {
  // World Squash rules 8.6.5, 8.6.6, 8.9.1 and 8.9.2 have no exception for it.
  const s = scene();
  game(s, 0);
  interference(s, .9, 1);
  assert.equal(s.tag.dataset.call, 'Let');
  for (const [held, call] of [[0, 'Two bounces'], [.35, 'Let'], [.6, 'Stroke']])
    assert.equal(twoBounces(901, false, held, 1.7, g => { g.rally = 1; }).s.game.called[0], call, held + ' s');
  const again = scene();
  game(again, 0);
  interference(again, .58, 1);
  assert.equal(again.tag.dataset.call, 'Stroke · You +1');
});

test('standing in the way of a ball played off a side wall first is a let, never a stroke', () => {
  // World Squash rules 8.11.1 to 8.11.3 and 9.1.2, 9.1.3: only the direct path to the front wall gives a stroke.
  const p = [4.6, .45, 4.2], boast = api.playerShot('Boast', p, 0), drive = strike('Drive', p, 2);
  assert.equal(boast.hits[0].axis, 0);
  assert.ok(!boast.fault && boast.hits[0].t < boast.wall.t);
  // Between the side wall and the front wall, and then between the racket and the side wall.
  for (const t of [(boast.hits[0].t + boast.wall.t) / 2, boast.hits[0].t * .6]) {
    const [x, , z] = api.place(boast, t), spot = [x + .2, 0, z];
    assert.ok(Math.hypot(spot[0] - p[0], spot[2] - p[2]) > .95);
    assert.equal(api.call(spot, p, boast), 'Let');
  }
  // The same distance off a straight drive is still a stroke, and crowding a boast's swing is too.
  const [x, , z] = api.place(drive, drive.wall.t * .5);
  assert.equal(api.call([x + .2, 0, z], p, drive), 'Stroke');
  assert.equal(api.call([p[0] - .5, 0, p[2]], p, boast), 'Stroke');
});

test('crowding the bot gives the bot the stroke', () => {
  const s = focusedGame(), g = s.game;
  g.random = () => .5;
  keys(s)('j');
  for (let i = 0; !g.yours && i < 200; i++) game(s, g.t + 16);
  assert.ok(g.yours && !g.pause);
  // Your ball has bounced, the bot is on it and you stand beside its swing.
  g.time = g.shot.floor.t + .07;
  const [x, , z] = api.place(g.shot, g.time);
  g.foe.p = [x + (x < 3.2 ? .83 : -.83), 0, z - .24];
  g.rally = 2;
  for (let i = 0; i < 150 && !g.pause && g.yours; i++) {
    g.you.p = [g.ball[0], 0, g.ball[2] + .58];
    game(s, g.t + 8);
  }
  assert.equal(s.tag.dataset.call, 'Stroke · Bot +1');
  checkScore(s, 0, 1);
});

test('a ball that dies while the bot blocks your way to it is a let, over half a second lost is a stroke, and an open miss is neither', () => {
  for (const [blocked, result, score, once] of [[.5, 'Let', [0, 0]], [.4, 'Let', [0, 0], true], [.6, 'Stroke · You +1', [1, 0]], [0, 'Two bounces · Bot +1', [0, 1]]]) {
    const s = scene(), g = game(s, 0);
    for (let i = 0; g.yours && i < 200; i++) game(s, g.t + 16);
    assert.ok(!g.yours && !g.pause);
    const [x, , z] = g.shot.path[g.shot.path.length - 1].p;
    g.rally = 2;
    g.pick = 'Drive';
    for (let i = 0; i < 400 && !g.pause; i++) {
      // Held just out of reach of the ball until it has bounced twice.
      g.you.p = [x + (x < 3.2 ? 1.8 : -1.8), 0, z];
      g.you.vx = g.you.vz = 0;
      // The time lost is kept once the way opens again: it is given only at the start here.
      if (!once || !i) g.blocked = blocked;
      g.could = !!blocked;
      g.spare = blocked ? .5 : -.5;
      game(s, g.t + 8);
    }
    assert.equal(s.tag.dataset.call, result);
    assert.deepEqual([g.points, g.bot], score);
  }
});

test('your feet wait a moment to read the shot, and a late choice sprints harder', () => {
  const feet = late => {
    const s = focusedGame(2), g = s.game, press = keys(s);
    let read;
    for (let i = 0; i < 62; i++) {
      if (g.time >= late && !g.pick && !s.next) press('j');
      game(s, g.t + 16);
      if (g.time < .29) read = [...g.you.p];
    }
    return [read, [...g.you.p]];
  };
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const [earlyRead, early] = feet(0), [idleRead, idle] = feet(99), [, late] = feet(.45);
  // A key held from the start moves the feet no sooner than no key at all.
  assert.deepEqual(earlyRead, idleRead);
  assert.ok(apart(early, idle) > .8, 'chase ' + apart(early, idle));
  // A choice made 0.45 s in has made up most of the ground 0.35 s later.
  assert.ok(apart(late, early) < .5 * apart(idle, early), 'late ' + apart(late, early));
});

test('a short ball fed to a bot already up the court is punished, and soft shots pull it forward', () => {
  const s = focusedGame(2), g = s.game, press = keys(s);
  let fed = 0, lean = [];
  for (let i = 0; i < 9000 && lean.length < 3; i++) {
    if (g.serving) press('j');
    if (!g.yours && !g.pause && !g.pick && !s.next && g.time > .1) press('k');
    const before = g.shot;
    game(s, g.t + 16);
    if (g.shot !== before && g.yours && g.shot.name === 'Drop') lean.push(g.lean);
  }
  assert.equal(lean[0], 0);
  assert.ok(lean[1] > .8 && lean[2] > lean[1]);
  g.fed = true;
  g.foe.p = [2, 0, 7.4];
  g.you.p = [3.2, 0, 2];
  g.time = 2;
  g.shot = strike('Drop', [2.2, .5, 4], 2);
  const names = new Set();
  for (let i = 0; i < 30; i++) names.add(api.reply(g, [2, .4, 7.9]).name);
  assert.ok(names.has('Drop') && !names.has('Lob'));
});

test('power costs control: a full swing strays from the wall and from its length', () => {
  const g = focusedGame(2).game;
  const spread = q => {
    let width = 0, length = 0;
    for (let i = 0; i < 400; i++) {
      const [err, drift] = api.slip(g, 'Drive', [1, .4, 3], 0, q, 1);
      width += Math.abs(drift);
      length += Math.abs(err);
    }
    return [width / 400, length / 400];
  };
  const [tapWidth, tapLength] = spread(.4), [fullWidth, fullLength] = spread(1);
  assert.ok(tapWidth < .14 && fullWidth > 1.6 * tapWidth, tapWidth + ' ' + fullWidth);
  assert.ok(fullLength > 2.5 * tapLength);
});

test('the bot returns a serve to length instead of punching it into mid-court', () => {
  const s = scene();
  s.botFirst = false;
  s.level = 2;
  const g = game(s, 0);
  keys(s)('j');
  for (let i = 0; i < 30; i++) game(s, g.t + 16);
  assert.ok(g.yours && g.shot.name === 'Serve');
  g.foe.p = [1.6, 0, 2.6];
  g.time = g.shot.floor.t - .05;
  const names = new Set();
  for (let i = 0; i < 60; i++) names.add(api.reply(g, [1.2, 1, 2.4]).name);
  assert.ok(names.has('Drive') && !names.has('Volley') && !names.has('Kill') && !names.has('Drop'), [...names].join());
});

test('the waiting player floats half a step to the side of a deep ball, and never toward a loose one', () => {
  const W = api.COURT.width, C = W / 2, short = api.COURT.short, near = (a, b) => Math.abs(a - b) < 1e-9;
  // recover(g, striker, waiting, where the striker will meet the ball)
  const wait = (ball, g = {}) => api.recover({ yours: true, time: 1, clear: [C, 0, short], ...g },
    { p: [ball[0] + (ball[0] < C ? .8 : -.8), 0, ball[2] + .2] }, { p: [C, 0, short] }, ball);
  // A ball on either wall, behind the short line: half a step toward it, just behind the line.
  for (const side of [-1, 1]) {
    const spot = wait([C + side * 2.8, .5, 1.2]);
    assert.ok(near(spot[0], C + side * .42) && near(spot[2], short - .3), 'wall ' + spot);
    // A ball less wide draws a smaller step.
    const less = wait([C + side * 2, .5, 1.2]);
    assert.ok(near(less[0], C + side * .32), 'less ' + less);
  }
  // A loose ball in the middle takes the whole lane: never step toward it.
  const loose = wait([C + .3, .5, 2]);
  assert.ok(loose[0] <= C, 'loose ' + loose);
  // A ball in front of the short line: step up and a little across.
  const front = wait([W - .5, .3, short + 2]);
  assert.ok(near(front[0], C + .21) && near(front[2], short + .25), 'front ' + front);
  // The bot floats less, and not at all once you have played two soft shots in a row.
  const bot = wait([W - .4, .5, 1.2], { yours: false });
  assert.ok(bot[0] > C + .15 && bot[0] < C + .3 && near(bot[2], short), 'bot ' + bot);
  assert.ok(near(wait([W - .4, .5, 1.2], { yours: false, soft: 2 })[0], C));
});

test('a mis-hit never posts a silly speed, and the end card counts only shots that were good', () => {
  const { playerShot } = api;
  // A kill that dies on the floor short of the front wall has no bounce to
  // correct, so it keeps the launch it was given. This one used to read 245.
  const dead = playerShot('Kill', [.61, .21, .11], 1, .979, .4, -1.448, .804);
  assert.equal(dead.fault, 'Down');
  assert.ok(dead.kmh > 80 && dead.kmh < 120, 'dead kill ' + dead.kmh);
  // The same for a boast that never reaches the front wall. It read 3375.
  const bank = playerShot('Boast', [3.19, .2, 3], 1, 1, .4, -.3, .5);
  assert.equal(bank.fault, 'Down');
  assert.ok(bank.kmh < 100, 'dead boast ' + bank.kmh);
  // Whatever the contact, aim, power and error, nothing leaves the strings
  // above 160 km/h: the top of what a strong club player hits.
  let top = 0;
  for (const name of ['Drive', 'Kill', 'Drop', 'Lob', 'Boast']) for (const x of [.3, 1.6, 3.19, 4.8, 6.1]) for (const z of [.2, 3, 5.2, 7.5, 8.6])
    for (const y of [.08, .45, 1.3, 2.2]) for (const dir of [-1, 1]) for (const q of [.4, 1]) for (const err of [-1.2, -.6, 0, .6]) for (const drift of [-.5, .5]) {
      top = Math.max(top, playerShot(name, [x, y, z], dir, 1, q, err, drift).kmh);
    }
  assert.ok(top <= 160, 'fastest ' + top);
  // The bot's worst mis-hit crosscourt from the front corner read 187, an
  // over-hit lob from the back 169 and a short drive across the front 183.
  assert.equal(strike('Crosscourt', [.3, 2.2, 8.6], .52, .22, 0, true, 0, -.75, 0).kmh, 160);
  assert.equal(playerShot('Lob', [.3, .08, .2], 1, 0, 1, .6, .5).kmh, 160);
  assert.equal(playerShot('Drive', [.3, 1.3, 8.6], 1, 1, 1, -.6, 0).kmh, 160);
  // Clean shots keep their pace: a full drive and kill from mid-court, and a
  // full kill hit across the court from beside the wall.
  for (const [name, at, dir, err, kmh] of [['Drive', [1.6, .6, 4.2], 0, 0, 114], ['Kill', [1.6, .6, 4.2], 0, 0, 112], ['Kill', [.3, 1.3, 5.2], 1, -.1, 148]]) {
    const shot = playerShot(name, at, dir, 0, 1, err);
    assert.equal(shot.fault, undefined, name);
    assert.equal(shot.kmh, kmh, name);
  }
  // On the end card a hard serve that misses is not your fastest shot. A good one is.
  const serve = (key, roll) => {
    const s = scene();
    s.botFirst = false;
    const g = game(s, 0);
    g.random = () => roll;
    keys(s)(key);
    for (let i = 0; i < 30; i++) game(s, g.t + 16);
    return g;
  };
  const missed = serve('i', .05), good = serve('i', .5);
  assert.equal(missed.shot.fault, 'Fault');
  assert.ok(missed.shot.kmh > 80);
  assert.equal(missed.top, 0);
  assert.equal(good.shot.fault, undefined);
  assert.equal(good.top, good.shot.kmh);
  // The bot's figure follows the same rule.
  const bot = game(scene(), 0);
  assert.equal(bot.fast, bot.shot.fault ? 0 : bot.shot.kmh);
});

test('a run on W with the bot in the way counts as time lost, and a clear run does not', () => {
  for (const near of [true, false]) {
    const s = scene(), g = game(s, 0), press = keys(s);
    for (let i = 0; g.yours && i < 200; i++) game(s, g.t + 16);
    assert.ok(!g.yours && !g.pause && !g.pick);
    press('w');
    for (let i = 0; i < 40 && !g.pause; i++) {
      g.you.p = [3.2, 0, 2];
      g.foe.p = near ? [3.2, 0, 2.5] : [.6, 0, 8.5];
      game(s, g.t + 8);
    }
    assert.equal(g.blocked > .2, near, 'lost ' + g.blocked);
    assert.equal(g.pick, null);
  }
});

test('both players stand still while a serve is waited for', () => {
  const s = scene();
  s.botFirst = false;
  const g = game(s, 0);
  let walked = 0, was;
  for (let i = 1; i < 60 * 6; i++) {
    game(s, i * 1000 / 60);
    const now = [...g.you.p, ...g.foe.p];
    if (i > 60 * 3 && was) walked += Math.hypot(...now.map((n, k) => n - was[k]));
    was = now;
  }
  assert.ok(g.serving);
  assert.ok(walked < 1e-9, 'walked ' + walked);
  assert.deepEqual([g.you.vx, g.you.vz, g.foe.vx, g.foe.vz], [0, 0, 0, 0]);
});

// Replays and reviews. The scene needs the six cells of the board and a dialog that can be searched.
function reviewScene(seed) {
  const cells = Array.from({ length: 6 }, () => ({ textContent: '', animate() {} }));
  const small = { textContent: '', firstElementChild: true, children: cells };
  const tag = { style: {}, dataset: {}, querySelector: () => small, classList: { add() {}, remove() {}, toggle() {} }, toggleAttribute() {} };
  return { x: 0, y: 0, r: 150, box: { w: 180 }, mouse: [0, 0], tag, link: { style: {} }, k: 1, t0: 0, botFirst: seed % 2 > 0, seed, level: 0 };
}
// Everything a point leaves behind, without the page's clock and what only the pictures use.
const state = (g, no = []) => JSON.stringify(g, (k, v) => ['path', 'hits', 'pose', 't', 'dt', 'spot', ...no].includes(k) ? undefined : v);
const tally = g => [g.points, g.bot, g.server, g.side, g.lets, ...g.stat].join();
function match(seed) {
  const s = reviewScene(seed), d = { querySelectorAll: () => [] }, target = {};
  api.keyboard({ s, d, keys: new Set() }, target);
  const press = (key, type = 'keydown') => d['on' + type]({ key, target, type, preventDefault() {}, stopPropagation() {} });
  const tap = key => { press(key); press(key, 'keyup'); };
  let i = 0, g = game(s, 0);
  const o = { s, press, tap, canvas: target,
    step(n = 1) { while (n--) g = game(s, ++i * 1000 / 60); return g; },
    // Until a rally is this long and the ball is yours or the bot's.
    rally(shots, yours) {
      for (let k = 0; k < 40000; k++) {
        if (s.game.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) tap('j');
        o.step();
        if (!s.game.pause && s.game.rally >= shots && !!s.game.yours === yours && s.game.time > .3 && !s.game.shot.fault) return s.game;
      }
      assert.fail('no such rally');
    },
    // Seconds until the replay or review has run out.
    reel() { let n = 0; while (s.reel && n++ < 9000) o.step(); return n / 60; } };
  return o;
}
// What the judge on court makes of the next hold-up is out by this many seconds, once.
function misread(g, by) {
  let error = 1;
  Object.defineProperty(api.EYE, 'held', { configurable: true, enumerable: true, set: n => { error = n; }, get: () => { const now = error; error = 0; return now; } });
  const { held } = api.eye(g, { near: 0, line: 0, held: 0, spare: 0, effort: 0 });
  error = by / held;
}
// A rally staged to end on two bounces: the chaser was held up for so long and ends this far from the ball.
// The judge misses a hold-up of up to .3 s, and reads .55 s as .4,
// so that there is something for a review to find.
function twoBounces(seed, yours, held, far, prep, own = 0) {
  const o = match(seed);
  o.rally(3, yours);
  stage(o, yours, held, far, prep, own);
  o.step();
  return o;
}
function stage(o, yours, held, far, prep, own = 0) {
  const g = o.s.game, f = g.shot, e = f.path[f.path.length - 1], a = yours ? g.foe : g.you, b = yours ? g.you : g.foe;
  prep?.(g);
  // Nobody is run ahead in a staged rally, so whether he could have reached it but for the hold-up is set here (`able: false`: he could not).
  Object.assign(g, { pick: null, own, time: f.end - .001, blocked: held, could: g.able !== false && held > 0 && far < (yours ? 1.31 : 1.56) + 5.5 * held, target: null });
  // By how many metres he would have reached it.
  g.spare = g.able === false ? -.5 : (yours ? 1.31 : 1.56) + 5.5 * held - far;
  o.s.next = null;
  f.dead = undefined;
  a.p = [e.p[0] + (e.p[0] < 3.2 ? far : -far), 0, e.p[2]];
  b.p = [a.p[0], 0, a.p[2] < 5 ? 9 : 1];
  a.vx = a.vz = 0;
  // They have stood there since the last picture: nobody is moving clear, or into the way.
  const last = o.s.film[o.s.film.length - 1];
  if (last) Object.assign(last, { you: { ...g.you }, foe: { ...g.foe } });
  b.vx = b.vz = 0;
  misread(g, held && held <= .3 ? -.2 : held === .55 ? -.15 : 0);
  o.before = tally(g);
}

// On a broadcast the score goes for a replay. The page hides its panels while the tag carries data-reel.
test('the score and the keys are away while a replay runs, both wipes included, and back in a pause', () => {
  const o = twoBounces(901, false, 0, 3), { s } = o;
  let away = false, t;
  s.k = 1;
  s.tag.toggleAttribute = (name, on) => { if (name === 'data-reel') away = on; };
  const draw = n => { while (n--) api.paint(s, t += 1000 / 60); };
  o.step(20);
  t = s.game.t;
  draw(1);
  assert.equal(away, false);
  o.tap('r');
  draw(1);
  assert.ok(s.reel.t < 0 && away, 'away from the first frame of the badge');
  s.away = true;
  draw(2);
  assert.equal(away, false, 'a pause shows its keys');
  s.away = false;
  draw(1);
  for (let n = 0; s.reel && n < 900; n++) { assert.ok(away); draw(1); }
  assert.ok(!s.reel && away, 'still away as the badge opens on the match');
  // A pause now: the page draws one more frame and stops.
  s.away = true;
  draw(1);
  assert.equal(away, false, 'the Paused card shows at once');
  s.away = false;
  draw(1);
  assert.equal(away, false, 'and the wipe does not start again');
});

test('the panels stay away for the whole closing wipe after a replay of the last point, and after one left alone', () => {
  for (const last of [false, true]) {
    const o = twoBounces(901, false, 0, 3, last ? g => Object.assign(g, { points: 6, bot: 10 }) : undefined), { s } = o;
    let away = false, t;
    s.k = 1;
    s.tag.toggleAttribute = (name, on) => { if (name === 'data-reel') away = on; };
    const draw = n => { while (n--) api.paint(s, t += 1000 / 60); };
    o.step(20);
    assert.equal(!!s.game.over, last);
    t = s.game.t;
    draw(1);
    o.tap('r');
    for (let n = 0; s.reel && n < 900; n++) draw(1);
    // The result card leaves the page `away`. That is no pause.
    s.away = last;
    draw(8);
    assert.ok(away);
    draw(10);
    assert.equal(away, false);
  }
});

// The owner, 25 Dec 2026: "reviews and replays cannot skip even in solo". No key ends one or hurries it along.
test('R shows the point again, no key ends it, and it leaves the match exactly as it was', () => {
  const o = twoBounces(901, false, 0, 3), s = o.s;
  o.step(20);
  assert.ok(s.game.pause > 0);
  for (const end of ['', 'j', 'escape']) {
    const was = state(s.game), line = s.tag.dataset.call;
    o.tap('r');
    assert.ok(s.reel, 'the replay runs');
    if (end) { o.step(90); o.tap(end); o.step(2); assert.ok(s.reel, end + ' does not end it'); }
    const secs = o.reel() + (end ? 92 / 60 : 0);
    assert.ok(secs > 3 && secs < 17.2, 'ran ' + secs + ' s');
    assert.equal(state(s.game), was);
    assert.equal(s.tag.dataset.call, line);
    assert.equal(s.next, null);
  }
  const w = s.game.w;
  o.step(500);
  assert.ok(s.game.w > w + 1, 'play goes on');
});

test('V has a call looked at: the video referee overturns or lets it stand, once a point', () => {
  const rulings = [
    // [what happened, yours, held, far, the call on court, the call after the review]
    ['two bounces, held up .1 s, too far', false, .1, 3.2, 'Two bounces'],
    ['two bounces, held up .2 s within reach', false, .2, 2, 'Two bounces', 'Let'],
    ['two bounces, held up .2 s, too far', false, .2, 3.2, 'Two bounces'],
    ['a let to you after .35 s', false, .35, 1.7, 'Let'],
    ['a let to you after .55 s', false, .55, 1.7, 'Let', 'Stroke']
  ];
  rulings.forEach(([name, yours, held, far, called, after], n) => {
    const o = twoBounces(901 + n, yours, held, far), s = o.s, g = s.game;
    assert.equal(g.called[0], called, name);
    const score = tally(g), left = g.reviews[0];
    o.step(60);
    const was = state(g, ['reviews', 'reviewed']);
    o.tap('v');
    assert.ok(s.reel, name + ': the review runs');
    o.reel();
    if (after) {
      assert.deepEqual([...g.reviews], [left, 1, 1, 0], name + ': the review is kept');
      assert.equal(g.called[0], after, name);
      assert.notEqual(tally(g), score, name + ': the score follows');
      if (after === 'Let') assert.equal(g.points + ',' + g.bot, o.before.split(',').slice(0, 2).join(), name + ': the point is undone');
    } else {
      assert.deepEqual([...g.reviews], [left - 1, 1, 0, 0], name + ': the review is spent');
      assert.equal(state(g, ['reviews', 'reviewed']), was, name + ': nothing else changed');
      assert.equal(g.reviewed, 1, name + ': the point is marked as reviewed');
    }
    o.tap('v');
    assert.ok(!s.reel, name + ': a point is reviewed once');
    for (let i = 0; i < 400 && g.pause && !g.serving && !g.over; i++) o.step();
    assert.ok(g.serving || !g.pause || g.over, name + ': play goes on');
  });
});

test('the tab under the score says game ball or match ball, whose it is, and goes when it is over', () => {
  // Yours and the bot's, for the game and for the match; then ten all, which is nobody's, and a score far from it.
  for (const [points, bot, games, yours, text, of] of [[9, 7, [0, 0], true, 'Game ball', 'you'], [9, 7, [1, 0], true, 'Match ball', 'you'], [7, 9, [1, 0], false, 'Game ball', 'bot'], [7, 9, [0, 1], false, 'Match ball', 'bot'], [9, 10, [0, 0], true], [7, 7, [1, 1], true]]) {
    const o = match(908), { s } = o, small = s.tag.querySelector('small'), on = new Set();
    Object.assign(small, { dataset: {}, classList: { toggle: (name, add) => on[add ? 'add' : 'delete'](name) } });
    small.children.forEach(cell => { cell.getBoundingClientRect = () => ({ right: 0, top: 0, height: 0 }); cell.lastChild = cell; });
    o.rally(3, yours);
    stage(o, yours, 0, 3, g => { Object.assign(g, { points, bot, games }); if (!of) on.add('ball'); });
    o.step();
    assert.deepEqual([s.game.points, s.game.bot], [points + yours, bot + !yours]);
    // It waits for the figure to change.
    assert.ok(s.game.due);
    assert.equal(on.has('ball'), !of);
    o.step(60);
    assert.ok(!s.game.due);
    assert.equal(on.has('ball'), !!of);
    if (!of) continue;
    assert.deepEqual({ ...small.dataset }, { ball: text, of });
    // It stays through the rally, and goes with the last point.
    o.rally(3, yours);
    assert.ok(on.has('ball'));
    Object.assign(s.game, yours ? { points: 10 } : { bot: 10 });
    stage(o, yours, 0, 3);
    o.step();
    assert.ok(s.game.over && !on.has('ball'));
  }
});

test('a line call cannot be reviewed, a spent review is gone until ten all, and an overturn takes game ball back', () => {
  let o = match(77);
  o.rally(3, false);
  o.s.game.shot.fault = 'Tin';
  o.s.game.time = o.s.game.shot.end;
  o.step();
  const was = state(o.s.game);
  o.tap('v');
  assert.ok(!o.s.reel && /Nothing to review/.test(o.s.tag.dataset.call));
  assert.equal(state(o.s.game), was);
  o = twoBounces(902, false, .2, 2, g => g.reviews = [0, 1, 0, 0]);
  o.tap('v');
  assert.ok(!o.s.reel && /No review left/.test(o.s.tag.dataset.call));
  o = twoBounces(902, false, 0, 3, g => Object.assign(g, { points: 10, bot: 9, reviews: [0, 1, 0, 0] }));
  assert.equal(o.s.game.reviews.join(), '1,1,0,1');
  assert.ok(!o.s.game.over);
  // Lost 5-11 on a ball you were held up for: the review gives the let and the game goes on at 5-10.
  o = twoBounces(902, false, .2, 2, g => Object.assign(g, { points: 5, bot: 10 }));
  assert.ok(o.s.game.over);
  o.tap('v');
  o.reel();
  assert.ok(!o.s.game.over && !o.s.match);
  assert.deepEqual([o.s.game.points, o.s.game.bot, o.s.game.lets], [5, 10, 1]);
  o.step(400);
  assert.ok(!o.s.game.over && (o.s.game.serving || !o.s.game.pause));
  // The same game ball held up, but out of reach of a clear run too, stands, and the review is spent.
  o = twoBounces(901, false, .2, 3.2, g => Object.assign(g, { points: 5, bot: 10 }));
  o.tap('v');
  o.reel();
  assert.ok(o.s.game.over);
  assert.deepEqual([o.s.game.bot, o.s.game.reviews.join()], [11, '0,1,0,0']);
  // With no hold-up it is a simple miss: nothing to review, and the review is not spent (the owner, 25 Dec 2026).
  o = twoBounces(903, false, 0, 3, g => Object.assign(g, { points: 5, bot: 10 }));
  assert.ok(!o.s.case);
  o.tap('v');
  assert.ok(!o.s.reel && /Nothing to review · You were not held up/.test(o.s.tag.dataset.call), o.s.tag.dataset.call);
  assert.ok(o.s.game.over);
  assert.deepEqual([o.s.game.bot, o.s.game.reviews.join()], [11, '1,0,0,0']);
});

// The owner, 26 Dec 2026: "i noticed some strokes couldnt be reviewed". The bot served 2.45 s after one, V did nothing in a pause, and a late V said nothing.
test('a stroke against you leaves time to ask, V works in a pause, and a V too late says so', () => {
  const stroke = prep => { const o = twoBounces(901, true, .9, 2, prep); assert.deepEqual([...o.s.game.called].slice(0, 2), ['Stroke', false]); return o; };
  const served = o => { const g = o.s.game; let n = 0; while (g.pause && n++ < 600) o.step(); return n / 60; };
  let o = stroke();
  assert.ok(Math.abs(served(o) - 3.9) < .15, 'the bot waits');
  o.tap('v');
  assert.ok(!o.s.reel && /^Too late to review/.test(o.s.tag.dataset.call), o.s.tag.dataset.call);
  // A return queued early goes on at the usual pace, and so does a stroke with no review left.
  o = stroke(); o.step(60); o.tap('j');
  assert.ok(served(o) < 1.7);
  o = stroke(g => g.reviews = [0, 1, 0, 0]);
  assert.ok(served(o) < 2.7);
  o.tap('v');
  assert.doesNotMatch(o.s.tag.dataset.call, /^Too late/);
  // Asked for at the last moment: after a call that stands the bot still winds up before it serves.
  o = stroke(); o.step(210); o.tap('v'); o.reel();
  const left = served(o);
  assert.ok(left > .3 && left < .7, 'serves after ' + left);
  // In a pause: the review runs, and the call it was made on comes back after it.
  o = stroke(); o.step(40); o.s.away = true; o.step(5);
  assert.match(o.s.tag.dataset.call, /^Paused/);
  o.tap('v');
  assert.ok(o.s.reel && !o.s.away);
  o.reel();
  assert.match(o.s.tag.dataset.call, /^Stroke/);
});

// A ball of the bot's that amber misses on foot by about this many metres, with the legs given.
function outOfReach(seed, miss, legs = 1) {
  const o = match(seed);
  o.rally(3, false);
  const g = o.s.game, away = p => g.foe.p[2] < 5 ? [p[0], 0, p[2] + .05] : [p[0], 0, p[2] - .05];
  g.you.legs = legs;
  g.you.vx = g.you.vz = 0;
  g.you.p = [...g.shot.floor.p];
  while (api.intercept({ ...g, pick: 'Lob', at: g.time })) {
    g.you.p = away(g.you.p);
    assert.ok(g.you.p[2] > .2 && g.you.p[2] < 9.5, 'no room behind amber with seed ' + seed);
  }
  for (let i = 0; i < miss / .05; i++) g.you.p = away(g.you.p);
  return o;
}
// Rallies whose third shot leaves room for that.
// Any change to the game moves them, so they are looked for: the first six that a run misses and a dive saves,
// .1 and .4 m out of reach. At least one rally in ten has to be like that.
const WIDE = [];
for (let seed = 901; WIDE.length < 6 && seed < 961; seed++) {
  try {
    if ([.1, .4].every(miss => {
      const run = chase(outOfReach(seed, miss), false), dive = chase(outOfReach(seed, miss), true);
      return !run.back && run.g.pause > 0 && /^Chasing · /.test(run.line) && dive.back && !dive.g.shot.fault;
    })) WIDE.push(seed);
  } catch (e) {
    if (!/no room|no such rally/.test(e.message)) throw e;
  }
}
assert.equal(WIDE.length, 6, 'rallies with room for a dive: ' + WIDE);

// Step until amber has played this ball or the point is over, and say whether it came back.
function chase(o, dive) {
  const g = o.s.game, f = g.shot;
  o.tap('j');
  if (dive) o.tap(' ');
  o.step();
  const line = o.s.tag.dataset.call;
  while (g.shot === f && !g.pause) o.step();
  return { back: g.shot !== f && !!g.yours, line, g };
}

test('Space dives only for a ball of the bot\'s in play: it still serves, and does nothing on your own shot or between points', () => {
  const s = scene();
  s.botFirst = false;
  const g = game(s, 0), press = keys(s);
  press(' ');
  for (let i = 0; i < 30; i++) game(s, g.t + 16);
  assert.ok(g.shot?.name === 'Serve' && g.yours && !g.armed);
  press(' ');
  game(s, 32);
  assert.ok(!g.armed && !g.you.dive, 'your own ball');
  const o = twoBounces(901, false, 0, 3), over = o.s.game;
  o.tap(' ');
  o.step();
  assert.ok(over.pause > 0 && !over.armed && !over.you.dive, 'between points');
  // In a rally the game picks the moment to take off, .3 s before the hit.
  const live = outOfReach(WIDE[0], .1), rally = live.s.game;
  live.tap('j');
  live.tap(' ');
  live.step();
  assert.ok(rally.armed && !rally.you.dive && rally.leap.at > rally.time);
  while (rally.armed) live.step();
  assert.ok(rally.you.dive > 0 && rally.dives === 1 && Math.abs(rally.leap.t - rally.time - .3) < .05);
});

test('a ball just out of reach on foot is lost without a dive and comes back with one', () => {
  for (const [i, seed] of WIDE.entries()) {
    const miss = i % 2 ? .4 : .1;
    const run = chase(outOfReach(seed, miss), false), dive = chase(outOfReach(seed, miss), true);
    assert.ok(!run.back && run.g.pause > 0, 'on foot ' + seed);
    assert.match(run.line, /^Chasing · /);
    assert.ok(dive.back && !dive.g.shot.fault, 'dive ' + seed);
  }
});

test('a shot key chooses the shot of a dive, Space alone lobs and a kill becomes a drive', () => {
  for (const [first, key, name] of [['', '', 'Lob'], ['l', '', 'Lob'], ['', 'j', 'Drive'], ['i', '', 'Drive']]) {
    const o = outOfReach(WIDE[0], .1), g = o.s.game;
    if (first) o.tap(first);
    o.tap(' ');
    if (key) o.tap(key);
    o.step();
    assert.equal(g.pick, name, first + ' Space ' + key);
    assert.equal(o.s.tag.dataset.call, 'Diving · ' + name);
    assert.equal(g.charge, 0);
  }
});

test('a dive for a ball you could have run to is still a dive, and a saved ball is named a great get once in five rallies', () => {
  const near = match(903), { game: g } = (near.rally(3, false), near.s);
  assert.ok(api.intercept({ ...g, pick: 'Drive', at: g.time }), 'within reach on foot');
  assert.equal(chase(near, true).line, 'Diving · Drive');
  assert.equal(g.dives, 1);
  for (const hush of [0, 3]) {
    const o = outOfReach(WIDE[0], .1);
    o.s.hush = hush;
    assert.ok(chase(o, true).back);
    assert.equal(o.s.game.named?.text, hush ? undefined : 'Great get');
  }
});

test('a dive costs half the legs, and on empty legs it reaches less and is marked a tired dive', () => {
  const saved = legs => {
    let back = 0, spent = 0, up = 0;
    for (const seed of WIDE) {
      const { back: got, line, g } = chase(outOfReach(seed, .4, legs), true);
      assert.match(line, legs < .5 ? /^Tired dive · / : /^Diving · /);
      back += got;
      spent += legs - g.you.legs;
      up += g.you.way[5];
    }
    return { share: back / WIDE.length, spent: spent / WIDE.length, pace: up / WIDE.length };
  };
  const fresh = saved(1), tired = saved(.1);
  assert.ok(fresh.spent > .5 && fresh.spent < .65, 'spent ' + fresh.spent);
  assert.ok(tired.share < fresh.share - .3, tired.share + ' against ' + fresh.share);
  assert.ok(tired.pace < .9 && fresh.pace === 1);
});

test('a diver is on his feet about a second after he lands, and tired legs do not slow the getting up a second time', () => {
  // Seconds of the game from the diving hit (the landing) until he is upright again.
  const up = legs => WIDE.map(seed => {
    const o = outOfReach(seed, .4, legs), { back, g } = chase(o, true);
    if (!back) return null;
    let t = 0;
    for (let n = 0; g.you.dive && n < 600; n++) { o.step(); t += g.dt || 0; }
    assert.ok(!g.you.dive, 'still down, seed ' + seed);
    // The pace of the dive's clock once he has landed: brisk off a short dive, stiffer off one at full stretch.
    assert.ok(g.you.way[6] >= 1.3 && g.you.way[6] <= 1.5, 'pace ' + g.you.way[6]);
    return t;
  }).filter(t => t !== null);
  const fresh = up(1), tired = up(.1);
  assert.ok(fresh.length > 2, 'dives that came back: ' + fresh.length);
  for (const t of [...fresh, ...tired]) assert.ok(t > .8 && t < 1.15, 'up after ' + t);
});

test('a chase that fails is drawn with the racket short of the ball, for you and for the bot, and one that succeeds is not', () => {
  const gap = g => Math.hypot(...(g.yours ? g.foe : g.you).aim.map((n, i) => n - g.ball[i]));
  let bot = 0, met = 0;
  for (const seed of WIDE) {
    // On foot, for a ball a step too far.
    const { g } = chase(outOfReach(seed, .1), false);
    assert.ok(g.pause > 0 && gap(g) > .45, 'you ' + gap(g));
    // The bot, slowed down until it cannot get there.
    const p = match(seed), h = (p.rally(3, true), p.s.game), f = h.shot;
    h.speed = .6;
    while (h.shot === f && !h.pause) p.step();
    if (h.pause && h.called[0] === 'Two bounces') {
      assert.ok(gap(h) > .45, 'bot ' + gap(h));
      bot++;
    }
    // A ball you do reach is met by the racket.
    const q = match(seed), k = (q.rally(3, false), q.s.game), b = k.shot;
    q.tap('j');
    let last;
    while (k.shot === b && !k.pause) { last = gap(k); q.step(); }
    if (k.yours && !k.pause) { assert.ok(last < .3, 'met ' + last); met++; }
  }
  assert.ok(bot > 2 && met > 2, [bot, met].join());
});

// The design review of 25 Dec 2026: an ordinary replay was smaller than live play.
test('a replay is never smaller than live play, moves in, stops at the strike, and keeps the ball and the striker in the picture', () => {
  const live = api.court({ x: 0, y: 0, r: 150, k: 1 });
  for (const [n, key] of ['j', 'l', 'l', 'k', 'i', 'u', 'l'].entries()) {
    const o = match(934 + n), { s } = o;
    o.rally(3, false);
    o.tap(key);
    for (let i = 0; i < 900 && !s.game.pause; i++) {
      // The bot is kept away from it.
      const { floor } = s.game.shot;
      if (s.game.yours && floor) Object.assign(s.game.foe, { p: [floor.p[0] > 3.2 ? .9 : 5.5, 0, floor.p[2] > 5 ? 2.5 : 8.8], vx: 0, vz: 0 });
      o.step();
    }
    o.step(20);
    if (!s.reel) o.tap('r');
    assert.ok(s.reel, key);
    const [part] = s.reel.parts, hitter = s.film.findLast(q => q.g.w <= part.hit).g.yours ? 'you' : 'foe', zooms = [];
    let still = 0, w;
    while (s.reel) {
      o.step();
      if (!s.reel || s.reel.t < 0) continue;
      const P = api.court(s), { g } = s.reel, man = g[hitter].p, name = key + ' ' + n + ' at ' + s.reel.t.toFixed(2);
      for (const [x, y] of [g.ball, [man[0] - .3, 0, man[2]], [man[0] + .3, 0, man[2]], [man[0], 1.8, man[2]]].map(p => P(...p))) assert.ok(Math.abs(x) < 1.03 * 150 && y > -.92 * 150 && y < .72 * 150, name + ': ' + x + ', ' + y);
      assert.ok(P.scale(man[2]) > .985 * live.scale(man[2]), name + ' is smaller than live');
      zooms.push(P.scale(5));
      if (g.w === w && g.w < part.b) still++;
      w = g.w;
    }
    assert.ok(zooms.every((k, i) => !i || k >= zooms[i - 1]) && zooms.at(-1) > 1.05 * zooms[0], key + ': it moves in');
    assert.ok(still > 8 && still < 14, key + ': it stops for ' + still + ' pictures');
  }
});

// The owner, 26 Dec 2026, of a badge that opened through a second M: "multiple Ms coming out is very ugly. follow how PSA does it".
test('a wipe is one badge in one motion, and the picture under it is never blank', () => {
  // Stands for a kept picture. The pen has no canvas here, so the badge is drawn as such and not from its bitmaps.
  const sheet = () => ({ getContext: () => ({ drawImage() {} }) });
  let last = 0;
  for (let q = -1; q < 1; q += .01) {
    const [size, strong, , there] = api.wipe(q);
    assert.ok(size >= last && strong >= 0 && strong <= 1 && (q < 0 ? !there : there >= 0), 'one curve at ' + q);
    // Pale by the time it is four times its size, and the next picture whole before it has gone.
    assert.ok(size < 5 || strong < .33, 'a cover at ' + q);
    last = size;
  }
  assert.ok(api.wipe(.7)[3] === 1 && api.wipe(.95)[1] === 0 && last > 20);
  for (const review of [false, true]) {
    const o = twoBounces(912, false, review ? .2 : 0, 3.2), { s } = o, own = ['drawImage', 'fillText', 'fillRect'];
    o.step(60);
    Object.assign(s, { k: 1, last: sheet(), prior: sheet() });
    let marks, old, kept, n = 0, wipes = 0, t = s.game.t;
    try {
      // The card's own badge is a mark too, and so is the M in the replay's tag.
      pen.drawImage = from => { if (from === s.last || from === s.prior) old = pen.globalAlpha; };
      pen.fillText = text => { if (pen.globalAlpha > .01 && ['Squash', 'Replay', 'Review'].includes(text)) marks.push(text); };
      pen.fillRect = () => { if (pen.globalCompositeOperation === 'destination-in') kept = pen.globalAlpha; };
      o.tap(review ? 'v' : 'r');
      for (let more = 30; more; s.reel || more--) {
        marks = [];
        old = kept = undefined;
        api.paint(s, t += 1000 / 60);
        const r = s.reel, name = (review ? 'review ' : 'replay ') + (r ? r.i + ' ' + r.t.toFixed(2) : 'over ' + more);
        assert.ok(marks.length < 2, name + ': ' + marks.join(' and '));
        // Of the new picture so much, and of the old one the rest.
        if (kept !== undefined) { n++; assert.ok(Math.abs(kept + old - 1) < .002, name + ': ' + kept + ' and ' + old); }
        else if (n) { wipes++; assert.ok(n > 8 && n < 13, name + ': dissolves for ' + n + ' pictures'); n = 0; }
      }
      assert.equal(wipes, review ? 3 : 2);
    } finally { for (const name of own) delete pen[name]; pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; }
  }
});

test('the decision card arrives in order, the ruling with the marker, and stays long enough to read', () => {
  const o = twoBounces(912, false, .2, 3.2), { s } = o, first = {};
  o.step(60);
  s.k = 1;
  o.tap('v');
  while (s.reel && s.reel.i < 2) o.step();
  let head, end = 0, t = s.game.t;
  try {
    pen.fillText = text => {
      if (s.reel?.i > 1 && pen.globalAlpha > .5) { first[text] ??= s.reel.t; end = s.reel.t; }
    };
    while (s.reel) api.paint(s, t += 1000 / 60);
  } finally { delete pen.fillText; }
  const at = ['OFFICIAL DECISION', 'LET', 'Point to the bot', 'With a clear run you would still'].map(text => first[text]);
  assert.ok(at.every((n, i) => n > (i ? at[i - 1] + .15 : .1)), at.join());
  assert.ok(at[1] > .5 && at[1] < .65 && at[3] < 1.2, at.join());
  // The badge comes over it .32 s before the end.
  assert.ok(end - .32 - at[1] > 1.4, 'the ruling is up for ' + (end - .32 - at[1]) + ' s');
});

test('a review shows the original decision until its card', () => {
  const o = twoBounces(912, false, .2, 3.2), { s } = o, up = [0, 0, 0];
  o.step(60);
  s.k = 1;
  o.tap('v');
  let t = s.game.t;
  try {
    pen.fillText = text => { if (s.reel && text === 'ORIGINAL DECISION' && pen.globalAlpha > .9) up[s.reel.i]++; };
    while (s.reel) api.paint(s, t += 1000 / 60);
  } finally { delete pen.fillText; }
  assert.ok(up[0] > 60 && up[1] > 60 && !up[2], up.join());
});

test('R plays the shot that decided the point, once', () => {
  for (const seed of [901, 903, 905]) {
    const o = twoBounces(seed, false, 0, 3), s = o.s, { film } = s, end = film[film.length - 1].g;
    o.step(20);
    o.tap('r');
    assert.equal(s.reel.parts.length, 1);
    const [part] = s.reel.parts, hit = film.find(q => q.g.shot === end.shot).g.w;
    assert.ok(part.a <= hit && part.b === film[film.length - 1].g.w, 'from before the hit to the end');
    const secs = o.reel();
    assert.ok(secs > 1.5 && secs < 5, 'ran ' + secs + ' s');
  }
});

test('a review plays once and ends on a decision that says what the call became', () => {
  for (const [yours, held, far, ruling, whose, turned] of [[false, .2, 3.2, 'No let', false, false], [false, .2, 2, 'Yes let', false, true],
    [false, .35, 1.7, 'Yes let', false, false], [false, .55, 1.7, 'Stroke to you', true, true]]) {
    const o = twoBounces(912, yours, held, far), s = o.s;
    o.step(60);
    o.tap('v');
    const { parts } = s.reel;
    assert.equal(parts.length, 3);
    assert.ok(!parts[0].board && !parts[1].board && parts[0].b === parts[1].a && parts[0].tail === 0, 'one pass: the second camera goes on where the first stops');
    assert.deepEqual([parts[0].cam, parts[1].cam], [1, 2], 'the low camera, then the high one');
    assert.equal(parts[2].board[0], ruling);
    assert.equal(!!parts[2].board[1], whose, ruling);
    assert.equal(parts[2].board[2], turned ? 'Call overturned · review kept' : 'Call stands · review used');
    let first = 0, card = 0, line;
    while (s.reel) {
      if (s.reel.i > 1) { card++; line = s.tag.dataset.call; } else first++;
      o.step();
    }
    // No let says whose point it is, so that it cannot be read as the end of a let.
    assert.equal(line, (turned ? 'Overturned' : 'Decision stands') + ' · ' + ruling + (ruling === 'No let' ? ' · Point to ' + (whose ? 'you' : 'the bot') : ''));
    assert.ok(first / 60 < 6.5 && card / 60 > 2.4 && card / 60 < 2.8, first / 60 + ' s, then ' + card / 60);
    // The court agrees with the card.
    const [call, won] = s.game.called;
    assert.equal(call === 'Let' ? 'Yes let' : call === 'Stroke' ? 'Stroke to ' + (won ? 'you' : 'the bot') : 'No let', ruling);
  }
});

test('a review goes to its decision and back to the game by itself, whatever is pressed, and a call that went your way is not reviewed', () => {
  for (const key of ['j', ' ', 'escape', 'v']) {
    const o = twoBounces(901, false, .2, 3.2), s = o.s;
    o.step(60);
    o.tap('v');
    o.step(30);
    assert.equal(s.reel.i, 0);
    o.tap(key);
    o.step(2);
    assert.equal(s.reel?.i, 0, key + ' does not jump to the decision');
    let n = 0;
    while (s.reel?.i < 2 && n++ < 1500) o.step();
    assert.ok(s.reel?.i === 2 && /^Decision stands/.test(s.tag.dataset.call), key + ': ' + s.tag.dataset.call);
    o.tap(key);
    o.step(2);
    assert.ok(s.reel, key + ' does not end it');
    o.reel();
    assert.ok(!s.reel && !s.next, key);
  }
  const o = match(1), { s } = o;
  interference(s, .58);
  assert.equal(s.tag.dataset.call, 'Stroke · You +1');
  o.tap('v');
  assert.ok(!s.reel && /Nothing to review · The call is yours/.test(s.tag.dataset.call));
  assert.equal(s.game.reviews[0], 1);
});

test('a great rally replays by itself, at most once in eight points, and the game is the same without it', () => {
  // A robot at the keys, to eleven. Holding `seen` down keeps the automatic replay away.
  const whole = (seed, replays) => {
    const o = match(seed), s = o.s, log = [], gaps = [];
    s.level = seed % 3;
    let n = 0, reel, last = 0, paused;
    for (let i = 0; i < 60 * 900 && !s.game.over; i++) {
      const g = s.game;
      if (!replays) s.seen = -99;
      if (g.serving) o.tap('j');
      else if (!s.reel && !g.pause && !g.yours && g.time > .35 && !g.pick) o.tap('jjlkiu'[n++ % 6]);
      o.step();
      if (s.reel && !s.reel.bot && s.reel !== reel) {
        reel = s.reel;
        assert.ok(reel.best && reel.parts.length === 1);
        gaps.push(log.length - last);
        last = log.length;
      }
      if (s.game.pause > 0 && !paused) log.push([s.game.called?.[0], s.game.rally, s.game.points, s.game.bot, s.game.time, s.game.played, ...s.game.you.p, ...s.game.foe.p].join(' '));
      paused = s.game.pause > 0;
    }
    assert.ok(s.game.over);
    return { log, gaps };
  };
  let shown = 0;
  // Great rallies are rare and move with every change to the game: play until two have been shown.
  for (let seed = 1; seed < 21 || shown < 2 && seed < 30; seed++) {
    const a = whole(seed, true), b = whole(seed, false);
    assert.deepEqual(a.log, b.log);
    assert.equal(b.gaps.length, 0);
    assert.ok(a.gaps.every(n => n >= 8), a.gaps.join());
    shown += a.gaps.length;
  }
  assert.ok(shown > 1);
});

test('a player who first went the wrong way gets a let at most from a hold-up, and no let if he could not have got there', () => {
  // World Squash rules 8.8.3 and 8.6.2. The same .6 s held up, straight and wrong-footed, for you and for the bot.
  for (const [yours, wrong, call, won, note] of [[false, 0, 'Stroke', true, ''], [false, 1, 'Let', false, 'Wrong-footed, but|could still get there'], [false, 2, 'Two bounces', false, 'Wrong-footed, no let ·|could not get there'],
    [true, 1, 'Let', false, 'Bot wrong-footed, but|could still get there'], [true, 2, 'Two bounces', true, 'Bot wrong-footed, no let ·|could not get there']]) {
    const { s, before } = twoBounces(902, yours, .6, 1.7, g => Object.assign(g, { off: 0, astray: wrong ? 1.2 : .1, able: wrong < 2 }), 1), g = s.game;
    assert.deepEqual([g.called[0], !!g.called[1], g.note], [call, won, note]);
    if (call === 'Let') assert.equal(g.points + ',' + g.bot, before.split(',').slice(0, 2).join());
    // It can be reviewed like any other call against you (the owner, 26 Dec 2026), and it stands.
    if (note && !won) assert.ok(s.case.offer);
  }
});

test('running away from the ball counts as the wrong way, running at it does not', () => {
  const share = way => {
    let n = 0, astray = 0;
    for (let seed = 1; seed < 700 && n < 70; seed += 3) {
      const o = match(seed), g = o.rally(4, false), f = g.shot, p = g.target?.p;
      if (!p || Math.hypot(p[0] - g.you.p[0], p[2] - g.you.p[2]) < 2) continue;
      let most = 0;
      for (let i = 0; i < 90 && g.shot === f && !g.pause; i++) {
        const on = g.time < .75 ? way : 1, dx = (p[0] - g.you.p[0]) * on, dz = (p[2] - g.you.p[2]) * on;
        for (const [key, down] of [['d', dx > .4], ['a', dx < -.4], ['w', dz > .4], ['s', dz < -.4]]) o.press(key, down ? 'keydown' : 'keyup');
        o.step();
        if (g.shot === f) most = g.astray;
      }
      n++;
      astray += most > .7;
    }
    assert.ok(n > 5, 'only ' + n + ' long runs');
    return astray / n;
  };
  const away = share(-1), at = share(1);
  assert.ok(away > .6 && at < .2, away + ' and ' + at);
});

test('O is lit for a ball that will end up deep, and plays it off the back wall to the front', () => {
  let played = 0, good = 0;
  for (let seed = 901; seed < 1000 && played < 12; seed++) {
    const o = match(seed), g = o.rally(3, false), f = g.shot;
    while (g.shot === f && !g.pause && !g.glass?.on) o.step();
    if (g.shot !== f || g.pause) continue;
    o.tap('o');
    o.step();
    assert.equal(g.pick, 'Back wall boast');
    while (g.shot === f && !g.pause) o.step();
    if (g.shot === f) continue;
    const shot = g.shot;
    played++;
    assert.equal(shot.name, 'Back wall boast');
    // Struck near the glass, and into it before anything else but a side wall.
    assert.ok(shot.path[0].p[2] < 1.1, 'struck ' + shot.path[0].p[2] + ' m from the back wall');
    if (shot.fault) continue;
    good++;
    const back = shot.hits.find(h => h.axis === 2 && h.p[2] < 1);
    assert.ok(back && back.t < shot.wall.t && shot.wall.t < shot.floor.t);
    assert.ok(shot.wall.p[1] > .48 && shot.wall.p[1] < 4.57);
  }
  assert.ok(played > 7 && good >= played / 2, good + ' good of ' + played);
});

test('O with nothing to play off the back wall says so and leaves the shot already chosen', () => {
  const o = match(906), g = o.rally(3, false);
  while (g.glass?.on) o.step();
  g.glass = { f: g.shot, pick: null, t: 9, on: false, only: false };
  o.tap('k');
  o.step();
  assert.equal(g.pick, 'Drop');
  g.glass = { f: g.shot, pick: 'Drop', t: 9, on: false, only: false };
  o.tap('o');
  assert.ok(g.nope);
  o.step();
  assert.equal(g.pick, 'Drop');
});

test('nobody volleys a ball within 30 cm of a side wall cleanly, and both play it after the bounce', () => {
  const f = { wall: { t: .5 }, floor: { t: 1.5 } };
  for (const side of [1, -1]) for (const [gap, may] of [[.1, false], [.29, false], [.31, true], [1, true]]) {
    const x = side > 0 ? gap : 6.4 - gap;
    assert.equal(!!api.volleyAt(f, 1, [x, 1, 5], [x + side * .8, 0, 5]), may, gap + ' m');
  }
  // In whole rallies, by whoever hits it.
  let volleys = 0, close = 9;
  for (let seed = 901; seed < 913; seed++) {
    const o = match(seed), { s } = o;
    let shot, time = 0;
    for (let i = 0; i < 60 * 90 && !s.game.over; i++) {
      const g = s.game;
      if (g.serving) o.tap('j');
      else if (!g.pause && !g.yours && g.time > .35 && !g.pick) o.tap('jl'[i % 2]);
      o.step();
      if (shot && g.shot !== shot && g.shot.name !== 'Serve' && time + .02 < shot.floor?.t) {
        const [x] = g.shot.path[0].p;
        volleys++;
        if (!(g.knock?.early && g.w - g.knock.w < .1)) close = Math.min(close, x, 6.4 - x);
      }
      shot = g.pause ? null : g.shot;
      time = g.time;
    }
  }
  assert.ok(volleys > 20 && close > .28, volleys + ' volleys, the tightest ' + close);
});

test('a set player keeps a straight drive and drop on the side wall, more at the higher levels, and nobody else does', () => {
  const gap = p => 3.2 - Math.abs(p[0] - 3.2), box = f => gap(f.path.find(e => e.t > f.wall.t && e.p[2] < 3.46).p);
  // Where the ball passes the service box (a drive) or lands (a drop), struck by you or by the bot.
  const wide = (name, rank, { you = true, run = 0, legs = 1, reach = .8, hand = 1, drift = 0, side = 1 } = {}) => {
    const x = side > 0 ? 1 : 5.4, p = [x, .5, name === 'Drop' ? 6 : 2.4], a = { p: [x + side * reach, 0, p[2]], vx: run, vz: 0, hand, legs };
    const g = { rank, ease: [0, 1, 2, 0][rank], yours: !you, shot: { name: 'Drive', path: [{ t: 0, p }], floor: { t: 0, p }, end: 2 } };
    api.gauge(g, p, .1, a);
    const f = you ? api.playerShot(name, p, 0, 0, .4, 0, drift) : api.strike(name, p, side > 0 ? .52 : 5.88, .4, 0, true, 0, 0, drift);
    assert.ok(!f.fault, f.fault);
    return name === 'Drop' ? gap(f.floor.p) : box(f);
  };
  for (const side of [1, -1]) for (const name of ['Drive', 'Drop']) for (const you of [true, false]) {
    const [pro, competitive, club, champion] = [0, 1, 2, 3].map(rank => wide(name, rank, { you, side })), loose = wide(name, 0, { you, side, run: 4 });
    const less = name === 'Drop' && you ? .02 : .04;
    assert.ok(pro < (name === 'Drop' ? loose - (you ? .03 : .06) : .22) && pro === champion && pro < competitive && competitive < club, [name, you, pro, competitive, club].join());
    assert.ok(you ? club < loose - .02 : Math.abs(club - loose) < .02, [name, you, club, loose].join());
    // On the run, on spent legs, at a stretch or rushed it is as loose as it was.
    for (const how of [{ legs: .1 }, { reach: 1.4 }, { hand: 0 }]) assert.ok(wide(name, 0, { you, side, ...how }) > pro + less, name + JSON.stringify(how));
    // The day's error takes a drive off the wall, never into it.
    if (name === 'Drive') for (const drift of [-.2, .2]) assert.ok(wide(name, 0, { you, side, drift }) > pro + .04, name + drift);
  }
});

test('a volley near the side wall clips it more often the closer the ball, and a full swing sooner than a tap', () => {
  const odds = (room, swing, sure) => { let r = 0; const out = { clean: 0, loose: 0, miss: 0 }; for (let i = 0; i < 1000; i++) { const u = api.clip({ random: () => (r += .001) % 1 }, [room, 1, 4], swing, sure); out[u > 1 ? 'clean' : u > .2 ? 'loose' : 'miss']++; } return out; };
  assert.equal(odds(.6, 1).clean, 1000);
  const tap = [.44, .4, .36, .32].map(room => odds(room, 0).clean), full = [.44, .4, .36, .32].map(room => odds(room, 1).clean);
  for (let i = 0; i < 4; i++) assert.ok(full[i] < tap[i] && (!i || tap[i] < tap[i - 1] && full[i] < full[i - 1]), tap + ' / ' + full);
  // Within the reach of the rule no swing is clean, and the tighter it is the less often there are strings on it.
  const [near, tight] = [odds(.28, 0, true), odds(.08, 0, true)];
  assert.ok(!near.clean && !tight.clean && near.loose > 500 && tight.loose < 200, JSON.stringify([near, tight]));
});

test('a straight shot off a ball on the side wall is scooped: slower and shorter, never a fault for it, and a boast loses nothing', () => {
  for (const x of [.08, 6.32]) for (const z of [2, 5, 7.5]) {
    const side = x < 3.2 ? -1 : 1, tight = api.playerShot('Drive', [x, .5, z], side), free = api.playerShot('Drive', [x < 3.2 ? .5 : 5.9, .5, z], side);
    assert.ok(tight.scoop > .9 && !free.scoop && !tight.fault);
    assert.ok(tight.kmh < free.kmh, tight.kmh + ' against ' + free.kmh);
    assert.ok(tight.floor.p[2] > free.floor.p[2]);
    assert.ok(!api.playerShot('Boast', [x, .5, z], 0).scoop);
  }
});

// The owner, 26 Dec 2026: "character still moves very close to side wall and hits mostly bad shots when its tight".
test('at a ball on a side wall the striker stands a metre off it, however he got there', () => {
  let tight = 0;
  for (const keys of ['none', 'ball', 'wall']) for (const seed of [31, 32]) {
    const o = match(seed), g = o.s.game, down = new Set(), hold = (key, on) => { if (on !== down.has(key)) { o.press(key, on ? 'keydown' : 'keyup'); down[on ? 'add' : 'delete'](key); } };
    let f = g.shot, n = 0;
    for (let i = 0; i < 9000; i++) {
      const g = o.s.game, coming = !g.serving && !g.pause && !g.yours, b = g.shot?.floor?.p;
      if (g.serving && i % 20 === 0) o.tap('j');
      // He walks at the ball, or at the wall behind it, until the ball is about down, and only then asks for the shot.
      const to = coming && b && !g.pick && keys !== 'none' ? keys === 'wall' ? b[0] < 3.2 ? 0 : 6.4 : b[0] : g.you.p[0];
      hold('a', to < g.you.p[0] - .05);
      hold('d', to > g.you.p[0] + .05);
      if (coming && !g.pick && g.time > (keys === 'none' ? .1 : (g.shot.floor?.t || 1) - .1)) o.tap('j');
      o.step();
      if (o.s.game.shot === f) continue;
      f = o.s.game.shot;
      const p = f.path[0].p, a = o.s.game.yours ? o.s.game.you : o.s.game.foe, off = x => 3.2 - Math.abs(x - 3.2);
      if (off(p[0]) > .3 || f.name === 'Serve' || f.name === 'Toss' || a.dive) continue;
      tight++;
      assert.ok(off(a.p[0]) >= .8 && (a.p[0] - p[0]) * (3.2 - p[0]) > 0, keys + ' ' + seed + ': ' + off(a.p[0]).toFixed(2) + ' m off the wall, ball ' + off(p[0]).toFixed(2));
    }
  }
  assert.ok(tight > 60, tight + ' tight balls');
});

test('his own steps stop beside a ball that comes to a side wall, never on it or past it', () => {
  for (const side of [-1, 1]) for (const room of [.15, .7, 1.3]) {
    const o = match(3), g = o.rally(3, false), x = 3.2 + side * (3.2 - room);
    Object.assign(g, { pick: null, target: { p: [x, .5, 2], t: 9 } });
    g.you.p = [3.2 + side * .4, 0, 2.24];
    Object.assign(g.foe, { p: [3.2, 0, 7], vx: 0, vz: 0 });
    const f = g.shot;
    f.end = f.dead = 99;
    o.press(side < 0 ? 'a' : 'd');
    for (let i = 0; i < 90 && g.shot === f && !g.pause; i++) { g.time = .5; o.step(); }
    const off = side * (x - g.you.p[0]);
    assert.ok(off > .75 && off < 1.05, room + ' m: stopped ' + off.toFixed(2) + ' m from the ball');
  }
});

test('from the right distance a drive off a ball on the wall goes back down it to a length, and from too near or in a rush it does not', () => {
  const play = ({ hand = .5, off = 1.05, room = .12, pick = 'Drive' } = {}) => {
    let bad = 0, deep = 0, n = 0;
    for (const side of [-1, 1]) for (let i = 0; i < 100; i++) {
      let r = 1 + 97 * i;
      const random = () => (r = r * 16807 % 2147483647) / 2147483647, w = d => 3.2 + side * (3.2 - d), p = [w(room), .5, 2], a = { p: [w(off), 0, 2.2], vx: 0, vz: 0, hand, legs: 1 };
      const g = { rank: 1, ease: 1, yours: false, random, rally: 4, shot: { name: 'Drive', path: [{ t: 0, p }], floor: { t: 0, p }, end: 2 } };
      api.gauge(g, p, .1, a);
      const f = api.playerShot(pick, p, 0, api.stretch(a, p), .5, ...api.slip(g, pick, p, 0, .5, 1));
      n++;
      // Down, or off the wall by the time it is level with the T.
      if (f.fault || 3.2 - Math.abs(f.path.find(e => e.t > f.wall.t && e.p[2] < 5.2).p[0] - 3.2) > 1.1) bad++;
      else deep += f.floor.p[2] < 3.2;
      assert.ok(f.fault || f.kmh < 90, 'slower than off an open ball ' + f.kmh);
    }
    return [bad / n, deep / n];
  };
  const [bad, deep] = play(), [, hurried] = play({ hand: 0 }), [, jammed] = play({ off: .3 }), [kills] = play({ pick: 'Kill' });
  assert.ok(bad < .25 && deep > .75, 'set: ' + [bad, deep]);
  assert.ok(hurried < .1 && jammed < .1, 'rushed or jammed: ' + [hurried, jammed]);
  assert.ok(kills > bad + .1, 'a kill is still a gamble there: ' + kills);
});

test('your three serves are three different balls, no two of a kind are the same, and the bot mixes its own', () => {
  const wide = f => !!f.hits.find(h => h.axis === 0 && h.t > f.wall?.t && h.t < f.floor?.t);
  const mine = (key, seed) => {
    const o = match(seed);
    o.s.botFirst = false;
    o.s.game = null;
    o.step();
    o.tap(key);
    for (let i = 0; i < 200 && !o.s.game.shot; i++) o.step();
    assert.ok(o.s.game.yours && o.s.game.shot.name === 'Serve');
    return o.s.game.shot;
  };
  const kinds = Object.fromEntries(['j', 'l', 'i'].map(key => [key, Array.from({ length: 20 }, (_, n) => mine(key, 901 + n))]));
  const good = key => kinds[key].filter(f => !f.fault), mean = (key, of) => good(key).reduce((sum, f) => sum + of(f), 0) / good(key).length;
  for (const key of ['j', 'l', 'i']) {
    assert.ok(good(key).length > 13, key + ' misses too often: ' + good(key).length);
    assert.ok(new Set(good(key).map(f => f.floor.p.join())).size > 5, key + ' is always the same ball');
  }
  assert.equal(good('j').length, 20, 'the safe serve is safe');
  // The lob is high and two in three come off the side wall, the hard one is quick and goes straight at the receiver.
  assert.ok(mean('l', f => f.wall.p[1]) > mean('j', f => f.wall.p[1]) + .5);
  assert.ok(mean('l', wide) > .5 && mean('i', wide) < .15);
  assert.ok(mean('i', f => f.kmh) > mean('j', f => f.kmh) + 10 && mean('i', f => f.kmh) > mean('l', f => f.kmh) + 10);
  // The bot, from its second point on.
  const his = [];
  for (let seed = 901; seed < 907; seed += 2) {
    const o = match(seed), g = o.s.game;
    g.bot = 1;
    for (let i = 0; i < 9000 && g.bot < 10; i++) {
      const was = g.shot;
      o.step();
      if (g.shot !== was && g.shot?.name === 'Serve' && g.bot > 1 && !g.yours) his.push(g.shot);
    }
  }
  assert.ok(his.length > 8 && Math.max(...his.map(f => f.wall?.p[1] || 0)) - Math.min(...his.map(f => f.wall?.p[1] || 9)) > .5, his.length + ' serves, all of a height');
});

test('the bot dives for a ball its run will not reach, saves some, and gets up again', () => {
  let dives = 0, saves = 0;
  for (let seed = 901; seed < 921 && !(dives > 1 && saves); seed++) {
    const o = match(seed), { s } = o;
    s.level = 2;
    let down = false, n = 0;
    for (let i = 0; i < 60 * 600 && !s.game.over; i++) {
      const g = s.game;
      if (g.serving) o.tap('j');
      else if (!s.reel && !g.pause && !g.yours && g.time > .35 && !g.pick) o.tap('jjlkiu'[n++ % 6]);
      o.step();
      if (g.foe.dive > 0 && !down) dives++;
      // Slower up than you: 1.3 to 1.5 s after the landing.
      if (g.foe.dive > .4) assert.ok(g.foe.way[6] >= .9 && g.foe.way[6] <= 1.06, 'pace ' + g.foe.way[6]);
      if (down && g.scraped) saves++;
      down = g.foe.dive > 0;
    }
    assert.ok(s.game.over);
    // A match can end with the bot on the floor. On the squash page it gets up on the walk to the result card:
    // the card is a stub here, the sound is off, and the last call is not put to a review.
    Object.assign(s, { report() {}, wake() {}, silent: true, claim: null, finale: () => { s.game.card = 1; } });
    o.step(240);
    assert.ok(!(s.game.foe.dive > 0), 'still on the floor');
  }
  assert.ok(dives > 1 && saves, dives + ' dives, ' + saves + ' saves');
});

// The line under the board, as it reads.
const reviewsLeft = s => (s.tag.querySelector('small').children[5].innerHTML || '').replace(/<[^>]+>/g, '');
// Try rallies until the bot has this call looked at: whether it asks is up to its judgement.
function asks(make) {
  for (let seed = 901; seed < 961; seed++) {
    const o = make(seed), g = o.s.game;
    for (let i = 0; i < 400 && g.pause && !g.serving; i++) {
      if (o.s.reel?.bot) return o;
      o.step();
    }
  }
}
test('the bot can have a call looked at, and the board shows the reviews both have left', () => {
  // Held up .2 s and in reach: no let on court, a let on review, and the review is kept.
  let o = asks(seed => twoBounces(seed, true, .22, 1.9)), s = o.s;
  assert.match(s.tag.dataset.call, /^Bot review/);
  assert.equal(reviewsLeft(s), 'V Reviews You 1 Bot 1');
  assert.ok(o.reel() < 9);
  assert.equal(s.game.called[0], 'Let');
  assert.equal(s.game.points + ',' + s.game.bot, o.before.split(',').slice(0, 2).join());
  assert.equal(reviewsLeft(s), 'V Reviews You 1 Bot 1');
  // Held up, but too far off to have got there: the call stands, and costs it the review.
  o = asks(seed => twoBounces(seed, true, .2, 2.6));
  s = o.s;
  const { points } = s.game;
  o.reel();
  assert.deepEqual([s.game.called[0], s.game.points], ['Two bounces', points]);
  assert.equal(reviewsLeft(s), 'V Reviews You 1 Bot 0');
  // A stroke for a hold-up far over the line looks like one to the bot too, so it is not asked about.
  assert.ok(!asks(seed => twoBounces(seed, false, .95, 1.9)));
  // Never held up, or with none left, it does not ask.
  assert.equal(asks(seed => twoBounces(seed, true, 0, 3)), undefined);
  assert.equal(asks(seed => twoBounces(seed, true, .22, 1.9, g => { g.appeals = [0, 1, 0]; })), undefined);
});

test('amber moved by the guide is let off a long hold-up up to .7 s, and no longer', () => {
  // World Squash rule 8.6.5: not clearing is a stroke. Your own keys have half a second, the guide a little more.
  for (const [held, own, call] of [[.6, 0, 'Let'], [.75, 0, 'Stroke'], [.6, 1, 'Stroke'], [.4, 1, 'Let']]) assert.equal(twoBounces(902, true, held, 1.7, null, own).s.game.called[0], call, held + ' ' + own);
  // Far off, but it could have got there: a stroke all the same. It could not: no let.
  assert.equal(twoBounces(902, false, .6, 3.7).s.game.called[0], 'Stroke');
  assert.equal(twoBounces(902, false, .6, 3.7, g => { g.able = false; }).s.game.called[0], 'Two bounces');
});

test('a striker kept from a winning return has a stroke, on court and on review, however short the hold-up', () => {
  // World Squash rule 8.6.7. `meet` is where he would have hit it, and where the other then stood: at the ball, or stranded at the back.
  const at = (o, more) => g => Object.assign(g, { meet: { t: g.shot.end - .1, p: [1.4, .5, 2.4], pick: 'Kill', edge: 0, o } }, more), back = [5.6, 0, 9.4], front = [1.9, 0, 2.6];
  for (const [yours, spot, more, call] of [[false, front, {}, 'Let'], [false, back, {}, 'Stroke'], [true, front, {}, 'Let'], [true, back, {}, 'Stroke'],
    // Wrong-footed but able to recover: a let, and a stroke for a winner (8.8.3).
    [false, front, { off: 0, astray: 1.2 }, 'Let'], [false, back, { off: 0, astray: 1.2 }, 'Stroke']]) {
    const g = twoBounces(903, yours, .35, 1.7, at(spot, more)).s.game;
    assert.deepEqual([g.called[0], !!g.called[1]], [call, call === 'Stroke' && !yours], yours + ' ' + spot + ' ' + JSON.stringify(more));
  }
  // Too short a hold-up for a call on court: the review gives the stroke, and the card says why.
  const o = twoBounces(902, false, .2, 1.7, at(back)), s = o.s;
  assert.equal(s.game.called[0], 'Two bounces');
  o.step(60);
  o.tap('v');
  assert.deepEqual([s.reel.parts[2].board[0], s.reel.parts[2].board[3]], ['Stroke to you', 'The bot was in the way|of a winning return']);
  o.reel();
  assert.deepEqual([s.game.called[0], !!s.game.called[1]], ['Stroke', true]);
});

// A review of 26 Dec 2026: the call turned into a stroke for the bot, and the card said "review kept" and "Reviews won 1 of 1".
test('a review that turns the call against the one who asked is lost, and one that helps him is won', () => {
  // The bot was held up for .55 s, its stroke. The judge saw .4 s, a let, and you ask.
  const o = twoBounces(902, true, .55, 1.7, null, 1), { s } = o, g = s.game, bot = g.bot;
  Object.assign(s, { claim: null });
  assert.equal(g.called[0], 'Let');
  o.step(60);
  o.tap('v');
  const card = s.reel.parts[2].board;
  assert.deepEqual([card[0], card[2]], ['Stroke to the bot', 'Call overturned · review used']);
  o.reel();
  assert.deepEqual([g.called[0], g.bot, [...g.reviews].slice(0, 3).join()], ['Stroke', bot + 1, '0,1,0']);
  assert.equal(reviewsLeft(s), 'V Reviews You 0 Bot 1');
  // The same call turned your way is won, and kept.
  const mine = twoBounces(902, false, .55, 1.7, null, 1), h = mine.s.game;
  assert.equal(h.called[0], 'Let');
  mine.step(60);
  mine.tap('v');
  assert.equal(mine.s.reel.parts[2].board[2], 'Call overturned · review kept');
  mine.reel();
  assert.deepEqual([h.called[0], [...h.reviews].slice(0, 3).join()], ['Stroke', '1,1,1']);
});

test('your own review closes the point', () => {
  // A let for a short hold-up: you may want the stroke. The bot has nothing to ask.
  const o = twoBounces(902, false, .33, 1.7);
  assert.ok(!o.s.claim);
  o.step(60);
  assert.ok(!o.s.reel);
  o.tap('v');
  assert.ok(o.s.reel && !o.s.reel.bot);
  o.reel();
  for (let i = 0; i < 400 && o.s.game.pause && !o.s.game.serving; i++) { assert.ok(!o.s.reel); o.step(); }
  assert.equal(reviewsLeft(o.s), 'V Reviews You 0 Bot 1');
});

// You reach the ball this many seconds before its second bounce, one short frame ahead, or are a step short of it (below 0).
function scrape(spare) {
  for (let seed = 901; seed < 961; seed++) {
    const o = match(seed), g = o.rally(3, false), f = g.shot, e = f.path[f.path.length - 1].p, dir = e[0] < 3.2 ? 1 : -1;
    if (e[2] > 8) continue;
    f.dead = undefined;
    o.s.next = null;
    Object.assign(g, { pick: 'Lob', lost: null, blocked: 0, time: f.end - (spare > 0 ? spare + .0001 : .0001) });
    g.target = { p: e, t: g.time - .2 };
    g.you.p = [e[0] + dir * (spare > 0 ? .9 : 1.56 - spare * 4), 0, e[2]];
    g.foe.p = [g.you.p[0], 0, e[2] < 5 ? 9 : 1.2];
    if (spare <= 0) Object.assign(g.you, { vx: -dir * 4, vz: 0 });
    o.before = tally(g);
    game(o.s, g.t + .2);
    return o;
  }
  assert.fail('no such ball');
}
test('a ball picked up before its second bounce is good, one after it is not up, and neither is a question for a review', () => {
  const good = scrape(.002).s;
  assert.ok(!good.game.pause && good.game.yours, 'played on');
  const o = scrape(-.002), { s } = o, g = s.game;
  assert.deepEqual([g.called[0], g.called[1]], ['Two bounces', false]);
  assert.ok(!s.case);
  o.step(30);
  o.tap('v');
  assert.ok(!s.reel);
  assert.equal(s.tag.dataset.call, 'Nothing to review · Not up calls are final');
  assert.equal(g.reviews[0], 1);
});

// The marker's voice: the game again, with a sound that only takes notes, and a network that answers at once.
// Seconds, measured: the clips of a review. The rest are given .8.
const LASTS = { 'yes-upheld': 1.886, 'no-upheld': 1.886, 'you-upheld': 2.095, 'bot-upheld': 2.255, 'yes-overruled': 2.205, 'no-overruled': 2.205, 'you-overruled': 2.405, 'bot-overruled': 2.554,
  'left-you-0': 1.357, 'left-you-1': 1.287, 'left-you-2': 1.357, 'left-bot-0': 1.796, 'left-bot-1': 1.656, 'left-bot-2': 1.816, 'ask-you-yes': 2.415, 'ask-you-no': 2.305, 'ask-you-stroke': 2.295, 'ask-bot-yes': 2.983, 'ask-bot-no': 2.933, 'ask-bot-stroke': 2.814 };
function voiced(seed, prep = () => {}, slow = 1) {
  const log = { fetched: [], said: [], heard: [], cut: 0 }, timers = [], clock = { now: 0 }, saved = {};
  const lone = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen, matchMedia: () => ({ matches: false }), performance: { now: () => clock.now },
    document: { hidden: false, addEventListener() {} }, localStorage: { getItem: () => null, setItem: (k, v) => (saved[k] = v) }, setTimeout: (run, ms) => timers.push({ run, at: clock.now + ms }), clearTimeout: id => { if (timers[id - 1]) timers[id - 1].run = null; },
    fetch: url => { log.fetched.push(url); return Promise.resolve({ ok: true, arrayBuffer: () => url }); } });
  const s = reviewScene(seed), d = { querySelectorAll: () => [] }, target = {};
  Object.assign(s, { report() {}, status: { textContent: '' }, wake() {}, rest() {}, finale: () => { s.game.card = 1; } });
  s.audio = new Proxy({ decode: file => Promise.resolve({ duration: (/left-/.test(file) ? slow : 1) * (LASTS[path.basename(file, '.mp3')] || .8), file }), speak: (clips, rest, wait) => {
    const from = clock.now + 1000 * wait, call = { score: [s.game.points, s.game.bot], keys: clips.map(c => path.basename(c.file, '.mp3')), from, to: from + 1000 * clips.reduce((sum, c) => sum + c.duration + rest, -rest) };
    log.said.push(clips.map(c => c.file));
    log.heard.push(call);
    return () => { log.cut++; call.cut = clock.now < call.to; };
  } }, { get: (own, k) => k in own ? own[k] : () => {} });
  prep(s, lone.sound);
  lone.keyboard({ s, d, keys: new Set() }, target);
  const tap = key => { for (const type of ['keydown', 'keyup']) d['on' + type]({ key, target, type, preventDefault() {}, stopPropagation() {} }); };
  let i = 0;
  lone.game(s, 0);
  return { s, log, tap, now: () => clock.now, async step(n = 1) {
    while (n--) { clock.now = ++i * 1000 / 60; for (const q of timers) if (q.run && q.at <= clock.now) { const { run } = q; q.run = null; run(); } lone.game(s, clock.now); await new Promise(setImmediate); }
    return s.game;
  } };
}

// Music before a match: one setting for on or off and one for how loud, and nothing on the slider is off.
test('the music has a level of its own: kept, heard by the next frame, and as it was after off and on', () => {
  const start = (saved = {}) => {
    const asked = [], lone = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen, matchMedia: () => ({ matches: false }), document: { hidden: false, addEventListener() {} },
      localStorage: { getItem: k => saved[k] ?? null, setItem: (k, v) => (saved[k] = String(v)) } }), s = { warmup: 'tune.mp3', audio: { music: (...a) => asked.push(a) } };
    return { saved, tuned: at => lone.tuned(s, at), level: () => { lone.music(s, true); return +asked.at(-1)[1].toFixed(3); } };
  };
  const { saved, tuned, level } = start(), usual = level();
  assert.ok(usual > .2 && usual < .23, 'about twice the .1 it had');
  tuned(1);
  assert.ok(level() / usual > 1.9 && level() / usual < 2.2, 'the top is about twice the default');
  assert.deepEqual(saved, { 'squash.music': '1', 'squash.musicvol': '1' });
  tuned(.4);
  const low = level();
  assert.ok(low > 0 && low < usual / 2);
  // Off by the slider or by the button, and on again where it was. The next visit has the same.
  for (const off of [0, false]) {
    tuned(off);
    assert.deepEqual([level(), saved['squash.music'], saved['squash.musicvol']], [0, '0', '0.4']);
    assert.equal(start({ ...saved }).level(), 0);
    tuned(true);
    assert.equal(level(), low);
  }
  assert.equal(start({ ...saved }).level(), low);
  // Somebody who had turned it off, and levels that are none.
  assert.equal(start({ 'squash.music': '0' }).level(), 0);
  for (const odd of ['', 'x', '0', '-1']) assert.equal(start({ 'squash.musicvol': odd }).level(), usual, odd);
});

// The court as the page opens it, with the warm-up asked for. `until` stops it, and `at` is called on every frame.
function warmed(level, { botFirst = false, until = () => false, at = () => {} } = {}) {
  const s = Object.assign(scene(), { level, botFirst, seed: 1731, warmup: '', status: { textContent: '' } }), press = keys(s);
  s.waiting = s.away = true;
  let t = 0;
  for (let i = 0; i < 12000; i++) {
    const g = game(s, t = i * 1000 / 60);
    if (!g.warmup || until(g, s)) break;
    at(g, s, press);
  }
  return { s, t, press };
}

// A player who taps J, K, L and I in turn, one shot for every ball that comes.
function hits(g, s, press, keys = 'jkli') {
  if (g.pause || !g.rally || g.yours || g.pick || s.next || g.time < .25 || g.warmup.end) return;
  const key = keys[(s.tapped = (s.tapped || 0) + 1) % keys.length];
  for (const type of ['keydown', 'keyup']) press(key, type, { stopPropagation() {} });
}

// The two were told apart by which object was passed, and a forecast works on copies: both were sent to the bot's side.
test('in the warm-up a forecast of you waits on your own side, and nearly every ball fed to you is seen to be in reach', () => {
  let last, balls = 0, lost = 0;
  warmed(1, { at(g, s, press) {
    if (g.shot !== last) {
      last = g.shot;
      if (last && !g.yours && !g.pause && last.name !== 'Toss' && !last.fault) { balls++; lost += !api.intercept({ ...g, pick: 'Drive', clear: api.T, wait: 0 }); }
    }
    hits(g, s, press);
  } });
  assert.ok(balls > 30 && lost < .15 * balls, lost + ' of ' + balls + ' said to be out of reach');
});

test('the warm-up is played with the match\u2019s own keys: J, K, L and I are your shots, the bot answers easily, and nothing is scored', () => {
  for (const level of [0, 1, 2, 3]) {
    const yours = new Set(), best = JSON.stringify(api.best || 0);
    let last = null, balls = 0, bots = 0, easy = 0, own = 0;
    const { s, t } = warmed(level, { at(g, s, press) {
      assert.deepEqual([g.points, g.bot, g.games + '', g.over || false, s.reel || null, s.film.length], [0, 0, '0,0', false, null, 0]);
      hits(g, s, press);
      if (g.pause || !g.shot || g.shot === last) return;
      last = g.shot;
      if (last.name === 'Toss') balls++;
      // A ball that lands on your own half is yours again: g.self, and g.yours is about who hits next.
      else if (g.yours !== !!g.self) {
        yours.add(last.name);
        if (!last.fault) assert.equal(!!g.self, last.floor.p[0] > 3.2 === g.warmup.way > 0, 'your own ball is one on your own side');
        own += !!g.self;
      } else {
        const good = !last.fault && last.kmh > 55 && last.kmh < 125 && last.floor.p[2] < 4.3;
        bots++;
        easy += good;
        assert.ok(good || g.rally > 1, 'a feed is an easy ball, to a length: ' + last.name + ' ' + last.kmh);
      }
    } });
    assert.deepEqual([...yours].sort(), ['Drive', 'Drop', 'Kill', 'Lob'], 'level ' + level);
    assert.ok(balls > 1 && bots >= balls && own > 20, own + ' balls to yourself, from ' + balls + ' feeds');
    assert.ok(easy / bots > .8, 'and so are his answers: ' + easy + ' of ' + bots);
    const over = t / 1000 - (level > 1 ? 80 : 60);
    assert.ok(over > 0 && over < 13, 'the ball in play at 0:00 is finished, or stopped after eight seconds: ' + over);
    assert.deepEqual([s.waiting, s.away, s.game.warmup], [true, true, undefined]);
    assert.equal(JSON.stringify(api.best || 0), best);
  }
});

test('in the warm-up a ball across goes to the bot, who keeps it for two or three hits and crosses it back, each on his own half', () => {
  const runs = [];
  let last = null, n = 0;
  warmed(1, { at(g, s, press) {
    if (!g.pause && g.rally && !g.yours && !g.pick && !s.next && g.time > .25 && !g.warmup.end) {
      const key = g.warmup.way > 0 ? 'a' : 'd';
      press(key, 'keydown', { stopPropagation() {} });
      for (const type of ['keydown', 'keyup']) press('j', type, { stopPropagation() {} });
      press(key, 'keyup', { stopPropagation() {} });
    }
    if (!g.pause && g.rally) assert.ok((g.foe.p[0] - 3.2) * g.warmup.way < .3, 'the bot stays on its own half');
    if (g.pause || !g.shot || g.shot === last) return;
    last = g.shot;
    const mine = g.yours !== !!g.self;
    if (last.name === 'Toss') n = 9;
    else if (!mine) { n++; if (!g.self && n < 9) runs.push(n); }
    else n = 0;
  } });
  assert.ok(runs.length > 5 && runs.every(n => n === 2 || n === 3), 'hits before it crosses: ' + runs);
});

test('a ball left alone goes by and the next is fed: a minute for a player, sides changed half way, and twenty seconds for somebody who only watches', () => {
  for (const botFirst of [false, true]) for (const plays of [false, true]) {
    let balls = 0, last = null, sides = '';
    const { s, t } = warmed(1, { botFirst, at(g, s, press) {
      if (plays && g.w < 4) hits(g, s, press, 'j');
      assert.ok(plays || !g.yours || g.shot.name === 'Toss', 'no press, no stroke');
      if (g.shot && g.shot !== last) { last = g.shot; if (last.name !== 'Toss' && g.rally === 1) { balls++; sides += last.floor.p[0] > 3.2 ? 'R' : 'L'; } }
    } });
    // One goes to the bot: he who played had just had three running, and then let it go.
    assert.match(sides, plays ? /^RL?R{4,}L{4,}$/ : /^R{4,}$/, 'to your forehand side, then to the other: ' + balls);
    assert.ok(plays ? t > 60000 && t < 70000 : t > 20000 && t < 29000, 'took ' + t);
    assert.deepEqual([s.waiting, s.away, s.game.server, s.game.warmup], [true, true, !botFirst, undefined]);
  }
});

test('after a warm-up, watched, played or skipped with Y, the match is the one that would have been without it', () => {
  const plain = Object.assign(scene(), { level: 2, botFirst: false, seed: 1731, waiting: true, away: true });
  const opening = s => { const press = keys2(s), out = []; let last = null;
    for (let i = 0; i < 1500; i++) { const g = game(s, 1e6 + i * 1000 / 60); if (i === 5 || g.serving && i % 40 === 0) { press('j'); press('j', 'keyup'); } if (g.shot !== last) { last = g.shot; if (last) out.push([last.name, last.kmh, last.end, g.w, g.you.p, g.foe.p]); } }
    return JSON.stringify([out, s.game.points, s.game.bot]); };
  const keys2 = s => { const warm = s.warmed, press = keys(s); s.warmed = warm; return press; };
  const without = opening(plain);
  assert.equal(opening(warmed(2).s), without);
  assert.equal(opening(warmed(2, { at: (g, s, press) => hits(g, s, press) }).s), without);
  let count = 0;
  const skipped = warmed(2, { at(g, s, press) {
    if (g.w > 3 && g.w < 4 && !g.warmup.count) for (const key of ['j', 'enter']) press(key, 'keydown', { stopPropagation() {} });
    if (g.w < 4 || g.warmup.count) assert.ok(!s.game.warmup.count || g.warmup.count, 'J and Enter do not skip');
    if (g.w > 4 && !g.warmup.count) press('y', 'keydown', { stopPropagation() {} });
    if (s.game.warmup?.count) count++;
  } });
  assert.ok(count > 110 && count < 125, 'three, two, one takes about two seconds: ' + count + ' frames');
  assert.equal(opening(skipped.s), without);
});

// The owner, 26 Dec 2026: "give a hint to let your opponent have the ball. swapping sides during warmup is messy".
test('in the warm-up three to yourself bring a line that asks you to cross the ball, and it goes when you do', () => {
  const said = /^Give your opponent a turn · Hold A, press J$/;
  let own = 0, last = null, shown = 0, crossed = 0, after = 0;
  warmed(1, { until: g => g.warmup.way < 0 || crossed > 1, at(g, s, press) {
    if (g.pause || !g.rally) { if (g.pause) { if (own >= 3) own = 0; last = null; } return; }
    if (g.shot !== last) {
      last = g.shot;
      if (g.yours !== !!g.self && g.rally > 1) { own = g.self || g.shot.fault ? own + 1 : 0; if (!own && shown) { crossed++; shown = 0; } }
    }
    const line = api.cue(s, false);
    if (own >= 3 && !g.whiff) { assert.match(line, said, own + ' to yourself'); shown++; }
    if (own < 3) { assert.doesNotMatch(line, said, own + ' to yourself'); after += crossed > 0; }
    if (!g.yours && !g.pick && !s.next && g.time > .25) {
      const over = own >= 4;
      if (over) press('a', 'keydown', { stopPropagation() {} });
      for (const type of ['keydown', 'keyup']) press('j', type, { stopPropagation() {} });
      if (over) press('a', 'keyup', { stopPropagation() {} });
    }
  } });
  assert.ok(crossed > 1 && after > 20, crossed + ' crossed');
});

test('in the warm-up the sides change at a walk, one behind the other, and whoever had less of the ball gets the next', () => {
  for (const level of [0, 3]) {
    let near = 9, fast = 0, from = 0, till = 0, gap = 0, ball, fed;
    warmed(level, { until: () => !!fed, at(g, s, press) {
      const k = g.warmup;
      hits(g, s, press, 'j');
      if (k.way > 0 || k.end) return;
      if (g.pause && k.front) {
        from ||= g.w;
        near = Math.min(near, Math.hypot(g.you.p[0] - g.foe.p[0], g.you.p[2] - g.foe.p[2]));
        if (g.dt) fast = Math.max(fast, Math.hypot(g.you.vx, g.you.vz), Math.hypot(g.foe.vx, g.foe.vz));
        // Once caught it is in a hand, or on its way to one: it never jumps.
        if (k.got && ball) gap = Math.max(gap, Math.hypot(...g.ball.map((n, i) => n - ball[i])));
        ball = k.got && [...g.ball];
      } else if (g.shot.name === 'Toss') till ||= g.w;
      else if (g.rally === 1) fed = g.shot.floor.p[0] > 3.2 ? 'bot' : 'you';
    } });
    assert.ok(near > 1.3, 'they pass ' + near + ' m apart');
    assert.ok(fast < 2.6, 'at ' + fast + ' m/s');
    assert.ok(till - from > 2 && till - from < 4.5, 'it takes ' + (till - from));
    assert.ok(gap < .2, 'the ball moves by ' + gap);
    assert.equal(fed, 'bot', 'you had it to yourself');
  }
});

test('a warm-up is for a level newly chosen, stands still in a pause, and is not there unless the page asks', () => {
  const { s } = warmed(1);
  // Rematch and Restart: the same level, a new game.
  s.game = null;
  assert.equal(game(s, 1e6).warmup, undefined);
  s.game = null; s.level = 2;
  assert.ok(game(s, 2e6).warmup, 'another level');
  const bare = Object.assign(scene(), { level: 1, waiting: true, away: true });
  assert.equal(game(bare, 0).warmup, undefined);
  const held = warmed(0, { until: g => g.w > 2 }), at = held.s.game.w;
  held.s.away = true;
  for (let i = 1; i < 30; i++) game(held.s, held.t + i * 17);
  assert.equal(held.s.game.w, at);
  held.press('j', 'keydown', { stopPropagation() {} });
  assert.ok(held.s.game.warmup && !held.s.game.warmup.count && !held.s.away, 'the key that ends a pause does only that');
});

test('the marker calls the score from clips that exist, and a serve does not cut the call', async () => {
  const o = voiced(902), { s, log } = o;
  s.waiting = true;
  await o.step(3);
  s.waiting = false;
  let points = 0, served = 0, paused;
  for (let i = 0; i < 60 * 60 && points < 3; i++) {
    const g = s.game;
    if (g.serving) {
      // Call something, and serve through it.
      const { cut } = log;
      o.tap('j');
      await o.step(2);
      assert.equal(log.cut, cut, 'the serve cut a call');
      served++;
    } else await o.step();
    if (s.game.pause > 0 && !paused) points++;
    paused = s.game.pause > 0;
  }
  assert.ok(points > 2 && served && log.said.length >= points, [points, served, log.said.length].join());
  for (const url of log.fetched) {
    assert.match(url, /^assets\/audio\/(marker|crowd|court)\/[\w-]+\.mp3$/);
    assert.ok(fs.existsSync(path.join(__dirname, '../..', url)), 'no clip ' + url);
  }
  // Only what the next rally can call for, never the whole set, and each once.
  assert.ok(log.fetched.length < 60 && new Set(log.fetched).size === log.fetched.length, log.fetched.length + ' fetched');
});

test('with the voice off, the sound at nothing, the game muted or no match on, the marker is silent and fetches nothing', async () => {
  for (const [name, prep] of [['voice off', (s, sound) => { sound.voice = false; }], ['slider at nothing', (s, sound) => { sound.vol = 0; }], ['muted', s => { s.silent = true; }], ['the court on the homepage', s => { s.report = undefined; }]]) {
    const { s, log, tap, step } = voiced(902, prep);
    s.waiting = true;
    await step(3);
    s.waiting = false;
    for (let i = 0; i < 60 * 20; i++) {
      if (s.game.serving) tap('j');
      await step();
    }
    assert.ok(s.game.points + s.game.bot > 1, name + ': points were played');
    // The applause is not the marker's: with only the voice off, its clips are still fetched.
    assert.deepEqual([log.fetched.filter(url => name !== 'voice off' || !/crowd|court/.test(url)).length, log.said.length], [0, 0], name);
  }
});


test('recorded applause follows a long rally and the end of a game, and nothing else', async () => {
  // A rally said to be `shots` long ends on two bounces with you `far` from the ball, held up for `held` s (a let from .3).
  const rally = async (shots, { held = 0, far = 3, prep, bot = 0, replay } = {}) => {
    const o = voiced(902, prep), { s, log } = o, claps = [];
    s.audio.clap = (clip, wait, gain, under) => { claps.push([clip.file, gain, under > wait]); return () => {}; };
    s.wake = () => {};
    s.waiting = true;
    await o.step(3);
    s.waiting = false;
    s.game.bot = bot;
    for (let i = 0; i < 9000; i++) {
      const g = s.game;
      if (g.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) o.tap('j');
      await o.step();
      if (!s.game.pause && s.game.rally >= 3 && !s.game.yours && s.game.time > .3 && !s.game.shot.fault) break;
    }
    const g = s.game, f = g.shot, e = f.path[f.path.length - 1];
    assert.ok(g.rally >= 3 && !g.pause, 'a rally is on');
    // Nobody is run ahead in a staged rally, so whether he could have reached it but for the hold-up is set here.
    Object.assign(g, { rally: shots, pick: null, own: 0, time: f.end - .001, blocked: held, could: held > 0 && far < 1.56 + 5.5 * held, spare: 1.56 + 5.5 * held - far, target: null });
    s.next = null;
    f.dead = undefined;
    g.you.p = [e.p[0] + (e.p[0] < 3.2 ? far : -far), 0, e.p[2]];
    g.foe.p = [g.you.p[0], 0, g.you.p[2] < 5 ? 9 : 1];
    g.you.vx = g.you.vz = 0;
    await o.step(20);
    assert.ok(s.game.pause > 0, 'the point is over');
    if (replay) { o.tap('r'); assert.ok(s.reel, 'the replay runs'); await o.step(240); }
    return { call: s.game.called[0], claps, files: log.fetched.filter(url => /crowd\/(club|comp|pro)/.test(url)) };
  };
  const club = 'assets/audio/crowd/club.mp3', end = 'assets/audio/crowd/club-end.mp3';
  // 14 shots at Club: one clap, at half under the call, and a replay does not start it again.
  const long = await rally(14, { replay: true });
  assert.deepEqual([long.call, long.claps.map(c => c[0]), long.claps[0]?.[2]], ['Two bounces', [club], true]);
  assert.deepEqual(long.files, [club], 'only the clip the rally can need');
  for (const url of long.files.concat(end)) assert.ok(fs.existsSync(path.join(__dirname, '../..', url)), 'no clip ' + url);
  // One shot fewer: none.
  assert.deepEqual((await rally(13)).claps, []);
  // A let, however long the rally.
  const again = await rally(30, { held: .35, far: 1.7 });
  assert.deepEqual([again.call, again.claps], ['Let', []]);
  // The end of a game has its own, louder, after any rally.
  const over = await rally(4, { bot: 10 });
  assert.deepEqual([over.claps.map(c => c[0]), over.files], [[end], [club, end]]);
  assert.ok(over.claps[0][1] > long.claps[0][1], 'the end of a game is louder');
  // The marker's voice off: still applause. The slider at nothing, the game muted or no match on: none, and nothing fetched.
  assert.equal((await rally(14, { prep: (s, sound) => { sound.voice = false; } })).claps.length, 1);
  for (const prep of [(s, sound) => { sound.vol = 0; }, s => { s.silent = true; }, s => { s.report = undefined; }]) {
    const quiet = await rally(14, { prep });
    assert.deepEqual([quiet.claps, quiet.files], [[], []]);
  }
});

test('O pressed just after a dive has taken off does nothing: the dive goes on and so does the match', () => {
  let tried = 0;
  for (let seed = 901; seed < 1100 && tried < 5; seed++) {
    const o = match(seed), g = o.rally(3, false), f = g.shot;
    while (g.shot === f && !g.pause && !g.glass?.on) o.step();
    if (g.shot !== f || g.pause) continue;
    // Both keys are lit for the same ball. Space goes first, and O before the light is next looked at.
    o.tap(' ');
    while (g.shot === f && !g.pause && !(g.you.dive > 0)) o.step();
    if (!(g.you.dive > 0 && g.glass.on)) continue;
    tried++;
    const { leap } = g;
    o.tap('o');
    o.step(3);
    assert.ok(g.you.dive > .03 && g.leap === leap, 'the dive was dropped, seed ' + seed);
    o.step(120);
  }
  assert.ok(tried > 2, tried + ' dives with O lit');
});

test('V with nothing of yours to review leaves the bot its own review', () => {
  // You won the point on a call the bot is about to have looked at.
  let o, seed = 901;
  do o = twoBounces(seed++, true, .22, 1.9); while (!o.s.claim && seed < 961);
  assert.ok(o.s.claim && !o.s.case);
  o.step(20);
  o.tap('v');
  assert.match(o.s.tag.dataset.call, /^Nothing to review/);
  assert.ok(!o.s.reel && o.s.claim);
  for (let i = 0; i < 300 && !o.s.reel; i++) o.step();
  assert.ok(o.s.reel?.bot, 'the bot no longer asks');
});

// A ball of the bot's that hugs the side wall in the air, amber beside it and a key pressed too early. `luck` is
// the draw that settles whether he keeps his balance.
function whiffed(luck, keep = () => {}) {
  for (let seed = 1000; seed < 1300; seed++) {
    const o = match(seed), g = o.rally(3, false), f = g.shot;
    const near = f.path.find(b => b.t > Math.max(g.time, f.wall.t) + .12 && b.t < f.floor.t - .05 && f.end - b.t < 1.7 && 3.2 - Math.abs(b.p[0] - 3.2) < .28 && b.p[1] > .6 && b.p[1] < 2);
    if (!near) continue;
    g.random = () => luck;
    g.you.p = [near.p[0] + (near.p[0] < 3.2 ? .8 : -.8), 0, near.p[2]];
    g.you.vx = g.you.vz = 0;
    o.tap('j');
    // Told to volley it: left to himself he lets a ball this tight bounce.
    while (g.shot === f && !g.pause && !g.whiff) { if (g.pick) { g.wait = 0; g.cut = 1; g.target = g.base = f.floor; } keep(g); o.step(); }
    if (g.whiff?.f === f) return { o, g, f };
  }
  assert.fail('no swing and miss');
}
// The bot kept this far from the ball, or from you (`me`), on the side of the middle, until you swing.
const crowding = (m, me) => g => {
  const p = me ? g.you.p : g.ball;
  g.foe.p = [p[0] + (g.ball[0] < 3.2 ? m : -m), 0, p[2] - .05];
  g.foe.vx = g.foe.vz = 0;
};
const rest = o => { for (let i = 0; i < 400 && !o.s.game.pause; i++) o.step(); o.step(30); return o.s; };
test('a swing that misses with the bot inside it is called at once, as one that meets the ball is', () => {
  // Set down .5 m from the ball, which flies on for a frame before the swing: inside .72 m, so it is the swing he is in and not only the line.
  const { o, g } = whiffed(.9, g => { g.foe.p = [g.ball[0], 0, g.ball[2] + .5]; g.foe.vx = g.foe.vz = 0; });
  assert.deepEqual([g.called[0], g.called[1]], ['Stroke', true]);
  assert.match(g.called[2], /^The bot was in the way\|of your swing/);
  assert.ok(!o.s.reel);
});
test('a miss with the bot close by is reviewed for the interference, and the card says how close it was', () => {
  const { o, g } = whiffed(.9, g => { const { ball: b, you, foe } = g; foe.p = [b[0] + .8 * (you.p[0] - b[0]), 0, b[2] - .92]; foe.vx = foe.vz = 0; }), s = rest(o), { apart } = g.miss;
  assert.ok(apart < 1.1 && apart > .7, 'the bot is ' + apart + ' m away');
  assert.equal(g.called[0], 'Two bounces');
  assert.ok(s.case.offer);
  const points = g.bot;
  o.tap('v');
  assert.deepEqual([s.reel.parts[2].board[0], s.reel.parts[2].board[3]], ['Yes let', 'The bot was ' + apart.toFixed(2) + ' m away,|inside your swing']);
  o.reel();
  assert.deepEqual([g.called[0], g.called[2], g.bot, g.reviews[0]], ['Let', 'You were crowded on the swing|' + apart.toFixed(2) + ' m apart', points - 1, 1]);
});
test('a miss after a hold-up on the way is a let: at once over .3 s, on review over .15 s', () => {
  const long = whiffed(.9, g => { g.blocked = .4; }).g;
  assert.equal(long.called[0], 'Let');
  assert.match(long.called[2], /^You were held up 0\.4\d s\|before the swing$/);
  const { o, g } = whiffed(.9, g => { g.blocked = .2; g.foe.p = [3.2, 0, .5]; }), s = rest(o);
  assert.equal(g.called[0], 'Two bounces');
  o.tap('v');
  assert.match(s.reel.parts[2].board[3], /^You were held up for 0\.2\d s\|and swung late$/);
  o.reel();
  assert.equal(g.called[0], 'Let');
});
// It was a let on the spot whatever the hold-up, and a review of it could only be lost.
test('a miss after a hold-up is ruled on by how long it was, as any other: a long one is a stroke, on court and on review', () => {
  const held = (s, by) => whiffed(.9, g => { g.blocked = s; g.own = 1; if (by) misread(g, by); g.foe.p = [3.2, 0, .5]; });
  assert.equal(held(.4).g.called[0], 'Let');
  const { g } = held(.8);
  assert.deepEqual([g.called[0], g.called[1], g.called[2]], ['Stroke', true, 'The bot blocked|your way to the ball']);
  // The judge saw a shorter one.
  const { o, g: h } = held(.9, -.3), s = rest(o);
  assert.equal(h.called[0], 'Let');
  assert.ok(s.case.offer);
  o.tap('v');
  assert.equal(s.reel.parts[2].board[0], 'Stroke to you');
  assert.match(s.reel.parts[2].board[3], /^The bot did not clear for 0\.9\d s,\|and you swung late$/);
  o.reel();
  assert.deepEqual([h.called[0], h.reviews[0]], ['Stroke', 1]);
});
// The bot's review was held to this already.
test('a bot near you but clear of the ball is not in the way of your swing that missed', () => {
  const { o, g } = whiffed(.9, g => { crowding(1, true)(g); g.blocked = 0; }), s = rest(o);
  assert.ok(g.miss.apart < 1.1 && g.miss.clear, g.miss.apart + ' m');
  assert.ok(s.case.offer);
  o.tap('v');
  assert.deepEqual([s.reel.parts[2].board[0], s.reel.parts[2].board[3]], ['No let', 'The bot was ' + g.miss.apart.toFixed(2) + ' m away, clear of the ball:|you had room to swing']);
});
test('a swing that misses with the bot in the line of the shot is called as one that meets the ball is', () => {
  const { g } = whiffed(.9, g => { g.foe.p = [g.ball[0] + (g.ball[0] < 3.2 ? .1 : -.1), 0, g.ball[2] + 1.1]; g.foe.vx = g.foe.vz = 0; });
  assert.deepEqual([g.called[0], g.called[1]], ['Stroke', true]);
  assert.match(g.called[2], /^Your shot would/);
});
test('a miss with room to swing stands: no question with the bot far off, a review lost with it near', () => {
  let { o, g } = whiffed(.9, g => { g.foe.p = [3.2, 0, .5]; g.blocked = 0; }), s = rest(o);
  assert.equal(g.called[0], 'Two bounces');
  assert.ok(!s.case);
  o.tap('v');
  assert.ok(!s.reel);
  assert.equal(s.tag.dataset.call, 'Nothing to review · You missed the ball');
  assert.equal(g.reviews[0], 1);
  ({ o, g } = whiffed(.9, g => { crowding(1.3, true)(g); g.blocked = 0; }));
  s = rest(o);
  o.tap('v');
  assert.deepEqual([s.reel.parts[2].board[0], s.reel.parts[2].board[3]], ['No let', 'The bot was ' + g.miss.apart.toFixed(2) + ' m away:|you had room to swing']);
  o.reel();
  assert.deepEqual([g.called[0], g.reviews[0]], ['Two bounces', 0]);
});
test('a ball sent down with the other inside the swing is a stroke, and only the ball itself matters for the front wall', () => {
  const p = [2, 1, 4], tin = { ...api.strike('Drive', p, 2), fault: 'Tin' };
  assert.deepEqual([.6, .8, 1.2].map(m => api.call([2 + m, 0, 4], p, tin)), ['Stroke', 'Let', '']);
  assert.equal(api.call([2, 0, 7], p, tin), '', 'in the line of a ball that was going nowhere');
});

test('a ball too tight to volley is swung at and missed, and sometimes there is time to swing again', () => {
  // Steady: the ball flies on, the key is spent, and a second press plays it after the bounce.
  let { o, g, f } = whiffed(.1);
  assert.ok(g.whiff.steady && !g.pause && g.shot === f && !g.pick && g.time < f.floor.t);
  assert.equal(o.s.tag.dataset.call, 'You · Missed');
  assert.equal(api.cue(o.s, false), 'Still live · Swing again');
  assert.equal(g.whiff.why[0], 'Too tight to volley');
  assert.ok(g.whiff.back > g.whiff.t + .45, 'the arm needs time to come back');
  g.you.p = [f.floor.p[0] < 3.2 ? 1.2 : 5.2, 0, f.floor.p[2] - 1];
  o.tap('j');
  while (g.shot === f && !g.pause) o.step();
  assert.ok(g.shot !== f && g.yours, 'the second swing did not play it');
  // Off balance: a second press comes to nothing and the point is lost.
  ({ o, g, f } = whiffed(.9));
  const bot = g.bot;
  assert.ok(!g.whiff.steady);
  assert.match(api.cue(o.s, false), /^Missed · Too tight to volley( · Off balance)?$/);
  o.tap('j');
  while (g.shot === f && !g.pause) o.step();
  assert.ok(g.shot === f && g.pause > 0 && g.bot === bot + 1, 'played with no swing');
});

// This shot of the bot's, amber standing where he can swing at it, and one key. `draws` settle the miss.
function swungAt(shot, key, draws, ripe) {
  const o = match(901), g = o.rally(3, false), f = shot();
  const near = f.path.find(b => ripe(b, f));
  const put = () => { g.you.p = [near.p[0] + 1.1, 0, near.p[2]]; g.you.vx = g.you.vz = 0; };
  Object.assign(g, { shot: f, time: near.t - .3, impact: 9, wait: 0, late: 0, snug: 0, hug: 0, dying: 0, glass: null, preview: null, pick: null, blocked: 0, target: { p: near.p, t: near.t } });
  o.s.next = null;
  g.foe.p = [4, 0, 4.3];
  put();
  g.random = () => draws.length > 1 ? draws.shift() : draws[0];
  o.tap(key);
  o.step();
  // An early swing at this ball, not one that waits for the bounce: left to himself he lets one this tight go by.
  Object.assign(g, { wait: 0, cut: +(near.t < f.floor.t), target: { p: near.p, t: near.t }, base: { p: near.p, t: near.t } });
  for (let i = 0; i < 200 && g.shot === f && !g.pause && !g.whiff; i++) o.step();
  assert.ok(g.whiff?.f === f, 'no miss');
  return { o, g, f, s: o.s };
}
// A lob straight down the side wall, and a crosscourt that ends on it.
const lofted = () => { const { path, launch } = strike('Lob', [.25, .9, 1.2], .3, .7); return Object.assign(flight(path[0].p, [0, launch[1], launch[2]]), { name: 'Lob' }); }, tightAir = (b, f) => b.t > f.wall.t + .12 && b.t < f.floor.t - .05 && b.p[1] < 1.9 && b.p[1] > .6;
const hugging = () => strike('Crosscourt', [3.2, .3, 1.2], .02, .4), tightLow = (b, f) => b.t > f.floor.t + .06 && b.t < f.end - .1 && b.p[0] < .14;

// 2.25 told a newcomer about O before anything else, and never of J.
test('the warm-up says Press J until the first ball you hit in this visit, and nothing about O until the third', () => {
  const said = new Map(), note = (s, n) => said.set(n, (said.get(n) || new Set()).add(s.help.querySelector('.court-cue').textContent));
  const lines = {}, help = { classList: { toggle() {} }, querySelectorAll: () => [], querySelector: q => lines[q] ||= { textContent: '', dataset: {}, classList: { toggle() {} }, style: { setProperty() {} }, parentNode: { classList: { toggle() {}, contains: () => false } } } };
  const { s } = warmed(1, { until: g => g.warmup.end, at(g, s, press) {
    s.help ||= help;
    // The first two feeds go by.
    if (g.w > 9) hits(g, s, press);
    note(s, Math.min(3, s.struck || 0));
  } });
  assert.ok(said.get(0).has('Press J as the ball comes') && said.has(3), [...said.keys()].join());
  for (const n of [0, 1, 2]) for (const line of said.get(n)) assert.doesNotMatch(line, /\bO\b/, n + ' hit');
  for (const n of [1, 2, 3]) assert.ok(!said.get(n).has('Press J as the ball comes'), n + ' hit');
  assert.ok(s.struck > 3);
});

// Its misses are nearly all at balls on the side wall: "BOT MISSED" took the credit for those from your shot.
test('a tight ball the bot swings at and misses is your winner, and one with room is its error', () => {
  for (const [gap, word, winner] of [[.05, / WINNER$|^PASSED$/, 1], [.18, / WINNER$|^PASSED$/, 1], [.35, /^BOT MISSED$/, 0]]) {
    const o = match(901), g = o.rally(3, true), f = g.shot, was = [...g.stat], wins = g.breakdown[f.name][1];
    g.whiff = { f, name: 'Drive', t: g.time, back: 99, steady: false, p: [gap, .5, 1.5] };
    g.random = () => .5;
    for (let i = 0; i < 400 && !g.pause; i++) { g.foe.p = [.5, 0, .5]; o.step(); }
    assert.match(g.prize.word, word, gap + ' m');
    assert.equal(g.called[2], 'The bot swung and missed|your ' + f.name.toLowerCase());
    assert.deepEqual([g.stat[0] - was[0], g.stat[3] - was[3], g.breakdown[f.name][1] - wins], [winner, 1 - winner, winner], gap + ' m');
  }
});

test('a swing of the bot’s that misses is its error, and no winner of your shot', () => {
  const o = match(901), { g, s } = { g: o.rally(3, true), s: o.s }, f = g.shot, shots = JSON.stringify(g.breakdown), was = [...g.stat];
  g.whiff = { f, name: 'Drop', t: g.time, back: 99, steady: false };
  g.random = () => .5;
  for (let i = 0; i < 400 && !g.pause; i++) { g.foe.p = [.5, 0, .5]; o.step(); }
  assert.deepEqual([g.called[0], g.called[1], g.shot === f], ['Two bounces', true, true]);
  assert.deepEqual([...g.stat], [was[0], was[1], was[2], was[3] + 1]);
  assert.equal(JSON.stringify(g.breakdown), shots);
  assert.deepEqual([g.prize.word, g.called[2]], ['BOT MISSED', 'The bot swung and missed|your ' + f.name.toLowerCase()]);
  assert.doesNotMatch(g.prize.tag, /power|volley|stretch|footed/);
  assert.ok(s.tag.dataset.call);
});

// Lab 28 (seven small faults).
test('good length is met at the back of the service box if it bounces there, and behind it if it bounces deeper', () => {
  let box = 0, deep = 0;
  for (const yours of [false, true]) for (let q = .1; q < 1; q += .05) for (const from of [2, 3, 4]) {
    const f = api.strike('Drive', [1.2, .7, from], .6, q);
    if (f.fault || !(f.floor.p[2] < 4.26)) continue;
    const to = api.risen({ yours }, f), after = to && to.t - f.floor.t, z = f.floor.p[2];
    if (!to) continue;
    // Your swing comes .055 s after that, the bot's on it. Yours waits until the ball is seen to have bounced: about a quarter of a second.
    if (z > 2.7) { box++; assert.ok(yours ? after > .115 && after < .14 : after + .055 > .2 && after < .2, z + ' m: ' + after); }
    else { deep++; assert.ok(after > .1, z + ' m: ' + after); }
  }
  assert.ok(box > 5 && deep > 5, box + ' in the box, ' + deep + ' deeper');
});

test('at Pro and Champion the bot lets good length go by more often than below them, and a ball that lands short no more', () => {
  const cut = (rank, name, land) => {
    let seed = 7, n = 0;
    const path = Array.from({ length: 190 }, (_, i) => ({ t: i / 100, p: [1.2, i < 120 ? 1.2 : .5, 9.7 - 5.5 * i / 120] })), f = { name, kmh: 60, path, wall: { t: .05, p: [1.2, 2, 9.73] }, floor: { t: 1.2, p: [1.2, 0, land] }, end: 1.95, hits: [] };
    for (let i = 0; i < 400; i++) n += api.choose({ shot: f, foe: { p: [3.2, 0, 4.26] }, speed: 3.8, rank, ease: [0, 1, 2, 0][rank], rails: 0, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 }).t < f.floor.t;
    return n / 400;
  };
  const good = [0, 1, 2, 3].map(rank => cut(rank, 'Drive', 2.5)), loose = [0, 1, 2, 3].map(rank => cut(rank, 'Drive', 5));
  assert.ok(good[0] < .5 * good[1] && good[3] < .5 * good[1] && good[1] > .1, good.join());
  assert.ok(loose[0] > loose[1] - .05 && loose[0] < .8 && loose[3] > loose[1] - .05, loose.join());
});

test('the coach’s key for a ball at the wall stays lit with its line while the shot picked would still be played off the wall', () => {
  const f = {}, g = { shot: f, tip: ['U', 'Tight to the wall. Boast it'], pick: null, preview: null }, at = (pick, x, air) => api.heeded({ ...g, pick, preview: { pick, contact: { t: 1, air, p: [x, .4, 2] } } });
  assert.equal(api.heeded(g), 0, 'no shot yet: the tip as it was');
  assert.equal(api.heeded({ ...g, pick: 'Drive' }), 1, 'not looked at yet');
  assert.equal(at('Drive', .05), 1);
  assert.equal(at('Drive', 1.4), 2, 'met clear of the wall');
  assert.equal(at('Boast', .05), 2, 'taken');
  assert.equal(api.heeded({ ...g, pick: 'Drive', tip: ['J', 'Drive deep down the wall'] }), 0, 'the other tips as before');
});

test('at game ball the light goes half down round the court, and the last point of a match puts it out', () => {
  const g = { points: 10, bot: 6, w: 9, pause: 0, lag: 0 }, dark = n => +api.veil({ ...g, ...n });
  assert.equal(dark({ points: 9 }), 0);
  assert.ok(dark() > .3 && dark() < .6);
  const last = w => dark({ over: true, points: 11, done: 0, pause: 1, w: 1 + w });
  assert.ok(Math.abs(last(0) - dark()) < .01 && last(.3) === 1 && last(2) === 0, [last(0), last(.3), last(2)].join());
  assert.ok(Math.abs(dark({ over: true, points: 11, pause: 9 }) - dark()) < .01, 'no jump as a game ends');
});

test('a replay’s camera never leaves a strip of the hall down the edges of the court', () => {
  const r = 150, half = 2.2, edge = near => { const s = { x: 0, y: 0, r, k: 1, view: [half, .72, .92], game: {}, start: true, reel: { i: 0, t: 0, parts: [{ cam: 1, near: [[3.2, 0, 4], near] }] } }; return (api.court(s)(0, 0, 0)[0] + half * r) / (half * r); };
  let short = 0, full = 0;
  for (let k = 1.2; k < 2.6; k += .01) { const gap = edge(k); assert.ok(gap <= 0 || gap > .044, k + ': ' + gap); gap > 0 ? short++ : full++; }
  assert.ok(short > 5 && full > 5);
});

test('every line of the decision card fits a phone held sideways', () => {
  const o = twoBounces(912, false, .2, 3.2), { s } = o;
  o.step(60);
  o.tap('v');
  while (s.reel.i < 2 || s.reel.t < 1.4) o.step();
  for (const [wide, high] of [[844, 390], [667, 375], [390, 844], [1366, 768]]) {
    // A page that knows where it writes.
    let at = { a: 1, d: 1, e: 0, f: 0 }, size = 10;
    const kept = [], said = {}, page = {
      canvas: { width: 0, height: high }, save: () => kept.push({ ...at }), restore() { at = kept.pop() || at; }, getTransform: () => ({ b: 0, c: 0, ...at }),
      translate(x, y) { at.e += at.a * x; at.f += at.d * y; }, scale(x, y) { at.a *= x; at.d *= y; }, measureText: text => ({ width: .55 * +/([\d.]+)px/.exec(pen.font)[1] * String(text).length }),
      fillText(text, x, y) { size = +/([\d.]+)px/.exec(pen.font)[1]; said[text] = [at.d * (y - .75 * size) + at.f, at.d * (y + .22 * size) + at.f]; }
    };
    try {
      Object.assign(pen, page);
      api.paint(Object.assign(s, { x: wide / 2, y: high / 2, r: Math.min(wide / 2.1, high / 1.9), k: 1 }), s.game.t);
    } finally { for (const name in page) delete pen[name]; }
    const lines = ['OFFICIAL DECISION', 'LET', 'Point to the bot', 'Call stands · review used', 'With a clear run you would still', 'have been 0.6 m short of the ball'].map(text => said[text]);
    assert.ok(lines.every(Boolean), wide + ': ' + Object.keys(said).join(' / '));
    assert.ok(lines.every(([top, low], i) => top >= 0 && low <= high - 4 && (!i || top > lines[i - 1][0])), wide + ' x ' + high + ': ' + lines.map(l => l.map(Math.round).join('-')).join(', '));
  }
});

test('a swing that misses names its cause, and a point lost by it gives that cause', () => {
  const lost = m => { for (let i = 0; i < 300 && !m.g.pause; i++) m.o.step(); return m.g.called; };
  // Too tight to volley, balance lost: the ball could have been had after its bounce.
  let m = swungAt(lofted, 'j', [.9], tightAir);
  assert.deepEqual([...m.g.whiff.why], ['Too tight to volley', 'Wait for the bounce']);
  assert.equal(api.cue(m.s, false), 'Missed · Too tight to volley · Off balance');
  const hits = m.g.breakdown.Drive?.[0] || 0;
  assert.equal(lost(m)[2], 'Too tight to volley ·|Wait for the bounce');
  assert.deepEqual([[...m.g.stat], [...m.g.breakdown.Drive]], [[0, 0, 1, 0], [hits + 1, 0, 1]], 'his error, and no winner of the bot’s');
  assert.equal(m.g.prize.word, 'MISSED');
  m.o.tap('v');
  assert.equal(m.s.tag.dataset.call, 'Nothing to review · You missed the ball');
  // On the wall after its bounce. A boast is missed half as often, so it is the better way for any other shot.
  m = swungAt(hugging, 'j', [.001], tightLow);
  assert.deepEqual([...m.g.whiff.why], ['Too tight to the wall', 'Boast it']);
  assert.match(lost(m)[2], /^Too tight to the wall/);
  m = swungAt(hugging, 'u', [.0001], tightLow);
  assert.equal(m.g.whiff.why[0], 'Too tight to the wall');
  assert.notEqual(m.g.whiff.why[1], 'Boast it');
});

test('the second chance is offered only while a key would still play the ball', () => {
  // Every moment it is offered, a key pressed then strikes the ball. When it is not, nothing invites a swing.
  let seen = 0;
  for (const wait of [2, 20, 45, 65]) {
    const { o, g, f, s } = swungAt(lofted, 'j', [.1], tightAir);
    for (let i = 0; i < wait && !g.pause; i++) o.step();
    if (g.pause || api.cue(s, false) !== 'Still live · Swing again') continue;
    seen++;
    assert.ok(g.whiff.on && g.whiff.next.t > g.whiff.t);
    g.random = () => .5;
    o.tap('j');
    while (g.shot === f && !g.pause) o.step();
    assert.ok(g.shot !== f && g.yours, 'offered after ' + wait + ' frames, and nothing struck');
  }
  assert.ok(seen > 2, 'offered ' + seen + ' times');
  // No key: the offer ends with the ball.
  const { o, g, s } = swungAt(lofted, 'j', [.1], tightAir);
  while (!g.pause) o.step();
  assert.equal(api.cue(s, false), '');
  // Balance lost: never offered.
  const off = swungAt(lofted, 'j', [.9], tightAir);
  while (!off.g.pause) { assert.doesNotMatch(api.cue(off.s, false), /live|again/i); off.o.step(); }
});

test('a shot key pressed before the bot serves is kept for the return', () => {
  for (const [key, name] of [['j', 'Drive'], ['l', 'Lob']]) {
    // The bot has just won a point. Once its call has been read, a key is for the return.
    const o = twoBounces(901, false, 0, 3), { s } = o, last = s.game.shot;
    o.step(48);
    assert.ok(!s.game.server && s.game.pause && s.game.shot === last, 'the bot is to serve');
    o.tap(key);
    assert.equal(s.next, name);
    o.step();
    assert.equal(api.cue(s, false), name + ' queued');
    while (s.game.shot === last) o.step();
    o.step(2);
    assert.equal(s.game.shot.name, 'Serve');
    assert.equal(s.game.pick, name, 'lost when the bot struck its serve');
    const serve = s.game.shot;
    while (s.game.shot === serve && !s.game.pause) o.step();
    assert.ok(s.game.yours && s.game.shot.name === name, 'not played');
  }
});

// The player's own colour. The court in a room of its own, so that each colour it uses can be read; `n` is what was picked.
const AMBER = '255,184,84', KIT = '255,197,111', MINT = '157,244,222', BLUE = '92,152,255', LILAC = '210,184,255';
function dressed(n) {
  const log = [], page = { heroPictures: { colour: n } }, note = value => { if (typeof value === 'string') log.push(value); };
  const ink = new Proxy({}, { get: (own, name) => name in own ? own[name] : name === 'getTransform' ? () => ({ a: 1, e: 0, f: 0 }) : name === 'measureText' ? text => ({ width: text.length * 10 }) : () => ({ addColorStop: (at, colour) => note(colour) }), set: (own, name, value) => { own[name] = value; note(value); return true; } });
  const own = vm.runInNewContext(setup.replace('return { game,', 'return { wear, game,').replace('rgba: () => ""', 'rgba: (colour, a = 1) => a + " of " + colour'), { window: page, pen: ink, devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, matchMedia: () => ({ matches: false }) });
  return { own, log, page };
}

test('your colour is remembered, and anything kept that is not one of them is amber', () => {
  const start = (kept, set) => {
    const page = { heroPictures: set === undefined ? {} : { colour: set } };
    vm.runInNewContext(setup, { window: page, pen, matchMedia: () => ({ matches: false }), localStorage: { getItem: key => { if (kept instanceof Error) throw kept; return key === 'squash.colour' ? kept : null; } } });
    return page.heroPictures.colour;
  };
  assert.deepEqual([null, '0', '3', '4', '9', '-1', '1.5', 'length', ''].map(kept => start(kept)), [0, 0, 3, 4, 0, 0, 0, 0, 0]);
  assert.equal(start(new Error('no storage')), 0);
  // The match for two is on the same page: what was picked there counts, not what was kept before.
  assert.equal(start('3', 2), 2);
});

test('all that means you is in your colour, the ball stays amber, and nothing else changes', () => {
  const drawn = n => {
    const { own, log } = dressed(n), s = Object.assign(scene(), { seed: 1824, level: 0, botFirst: false }), d = {}, target = {};
    own.keyboard({ s, d, keys: new Set() }, target);
    let last, won = 0, lost = 0, was = 0;
    for (let i = 1; i < 60 * 60; i++) {
      own.paint(s, i * 1000 / 60);
      const g = s.game;
      if (!was && g.pause > 0) g.called[1] ? won++ : lost++;
      was = g.pause > 0;
      if (last !== g.shot && (g.pause ? g.server : !g.yours) || i % 90 === 0) { last = g.shot; for (const type of ['keydown', 'keyup']) d['on' + type]({ key: i % 4 ? 'j' : 'k', target, type, preventDefault() {}, stopPropagation() {} }); }
    }
    assert.ok(won && lost, 'points both ways: ' + won + ', ' + lost);
    return { log, call: s.tag.dataset.call };
  };
  const { log: amber } = drawn(0), { log: lilac } = drawn(3), has = (log, colour) => log.filter(text => text.includes(colour)).length;
  assert.ok(has(amber, KIT) && has(amber, AMBER) && has(amber, MINT) && !has(amber, LILAC));
  // Not one line of the figure is left in amber, and the ball and its light are.
  assert.equal(has(lilac, KIT), 0);
  assert.ok(has(lilac, LILAC) > has(amber, KIT), 'more than the figure');
  assert.ok(has(lilac, AMBER) > 1000);
  assert.equal(has(lilac, AMBER) + has(lilac, LILAC), has(amber, AMBER) + has(amber, KIT));
  assert.equal(has(lilac, MINT), has(amber, MINT));
  // Line for line the same picture: only you are another colour.
  const plain = log => log.map(text => /^rgb\(/.test(text) ? '' : text.replace(KIT, AMBER).replace(LILAC, AMBER));
  assert.deepEqual(plain(lilac), plain(amber));
});

test('a rival is in the colour they picked, and in mint if it is yours or none', () => {
  const { own, log } = dressed(3), P = own.court({ x: 0, y: 0, r: 150 });
  const set = {}, flags = {}, s = { tag: { closest: () => ({ toggleAttribute: (name, on) => { flags[name] = on; }, style: { setProperty: (name, value) => { set[name] = value; } } }) } };
  for (const [its, colour, hex] of [[undefined, MINT, '#9df4de'], [2, BLUE, '#5c98ff'], [3, MINT, '#9df4de'], [0, AMBER, '#ffca83'], [99, MINT, '#9df4de']]) {
    const foe = own.player([3, 0, 4]), g = { you: {}, foe, w: 10, pause: 0, time: 1, server: true, shot: { name: 'Drive' }, dt: 1 / 60, t: 0, yours: true };
    own.wear(s, its);
    log.length = 0;
    own.figure(P, g, foe, 1);
    assert.ok(log.some(text => text.includes(colour)), its + ' is ' + colour);
    for (const other of [MINT, BLUE, LILAC, AMBER, KIT]) if (other !== colour) assert.ok(!log.some(text => text.includes(other)), its + ' has none of ' + other);
    assert.deepEqual([set['--you'], set['--bot'], flags['data-worn']], ['#d2b8ff', hex, true]);
  }
  // Amber and mint are the panels' own: nothing is laid over them.
  const plain = dressed(0);
  plain.own.wear(Object.assign(s, { worn: null }));
  assert.equal(flags['data-worn'], false);
});

test('the line before the first serve names your colour', () => {
  for (const [n, name] of [[0, 'amber'], [2, 'blue']]) for (const botFirst of [true, false]) {
    const { own } = dressed(n), s = Object.assign(scene(), { botFirst, waiting: true, away: true });
    own.game(s, 0);
    s.game.spot = [0, 0];
    own.game(s, 16);
    assert.match(s.tag.dataset.call, new RegExp('^You are ' + name + '(,| ·)'));
  }
});

test('a nick is called NICK as the ball dies, before the point is over', () => {
  const said = [], o = match(901), g = o.rally(3, true), p = g.shot.path[0].p;
  // The same swing, sent where it dies in the join of floor and side wall.
  let nick;
  for (let vx = -14; vx < 14 && !nick; vx += .1) for (let vy = -2; vy < 5 && !nick; vy += .25) {
    const f = flight(p, [vx, vy, 24]);
    if (f.nick === 'full' && !f.fault) nick = Object.assign(f, { name: g.shot.name });
  }
  assert.ok(nick?.dead < nick?.end, 'a full nick');
  Object.assign(g, { shot: nick, time: 0, target: null });
  Object.assign(o.s, { k: 1 });
  pen.fillText = text => said.push(text);
  let early = 0;
  for (let t = g.t; !g.pause && t < g.t + 9000;) {
    api.paint(o.s, t += 1000 / 60);
    if (!g.pause && said.includes('NICK')) early ||= g.time;
  }
  delete pen.fillText;
  assert.ok(early >= nick.dead && early < nick.end - .2, 'on the wall at ' + early + ', dead at ' + nick.dead);
  assert.ok(g.called[1] && g.prize.word === 'NICK', g.prize.word);
  assert.equal(g.called[2], 'Your ' + nick.name.toLowerCase() + ' died|where wall meets floor');
});

test('the result card names the shot that won the game, and the match when it is won', () => {
  const o = twoBounces(901, true, 0, 3, g => Object.assign(g, { points: 10, bot: 6 })), g = o.s.game;
  assert.ok(g.over && g.points === 11 && g.called[0] === 'Two bounces');
  // Set on the page, where the card is.
  g.clean = true;
  const card = () => api.hook(g).replace(/<[^>]+>/g, '');
  g.games = [1, 0];
  assert.match(card(), /You win 11–6/);
  assert.match(card(), new RegExp('Your ' + g.shot.name.toLowerCase() + '( into the nick| at \\d+ km/h)? finished (it|a \\d+-shot rally)\\.'));
  g.games = [2, 0];
  assert.match(card(), /You win the match 2–0/);
  assert.match(card(), /Last game 11–6\./);
});

test('a match is won by two games, and by three when it is a best of five', () => {
  const won = (to, games) => {
    const { s } = twoBounces(901, true, 0, 3, g => Object.assign(g, { points: 10, bot: 6, games, to })), g = s.game;
    const card = api.hook(g).replace(/<[^>]+>/g, ''), { you, bot } = g.log.at(-1);
    assert.deepEqual([g.log.length, you, bot], [1, 11, 6]);
    s.game = null;
    const next = game(s, 0);
    return [card.match(/You win (the match )?[\d–]+/)[0], card.match(/Best of (three|five)/)[0], next.games.join('-'), next.log.length, next.to];
  };
  assert.deepEqual(won(2, [0, 1]), ['You win 11–6', 'Best of three', '1-1', 1, 2]);
  assert.deepEqual(won(2, [1, 1]), ['You win the match 2–1', 'Best of three', '0-0', 0, 2]);
  assert.deepEqual(won(3, [1, 1]), ['You win 11–6', 'Best of five', '2-1', 1, 3]);
  assert.deepEqual(won(3, [2, 1]), ['You win the match 3–1', 'Best of five', '0-0', 0, 2]);
});

test('Champion strays less than Pro from the same swing, and is the step up from it and the last', () => {
  // Your place, its place and the shot it picks are the same: only the luck of the swing changes.
  const spread = level => {
    const [plain, off] = [.5, .7].map(luck => {
      const g = game({ ...scene(), level }, 0);
      let n = 0;
      g.random = () => n++ < 2 ? .58 : luck;
      g.foe.p = [1.1, 0, 1.8];
      const f = api.reply(g, [.3, .3, 2]);
      assert.equal(f.name, 'Drive');
      return f.launch;
    });
    return Math.hypot(...plain.map((v, i) => v - off[i]));
  };
  assert.ok(spread(3) < .8 * spread(2) && spread(3) > 0, spread(3) + ' against ' + spread(2));
  const card = level => {
    const { s } = twoBounces(901, true, 0, 3, g => Object.assign(g, { points: 10, bot: 6, games: [1, 0], to: 2 }));
    return api.hook(Object.assign(s.game, { level }));
  };
  assert.match(card(1), /data-up="2">Step up to Pro</);
  assert.match(card(2), /data-up="3">Step up to Champion<.*expect to lose/);
  assert.doesNotMatch(card(3), /data-up/);
});

// The end of a match: what the wall says and when, when the bar and the card come, and how far the lamps are down.
function finish(yours, games, press) {
  const o = match(901), said = {}, { s } = o;
  o.rally(3, yours);
  let card = 0, bar = 0, frames = 0;
  page(s);
  Object.assign(s, { k: 1, finale() { card ||= clock(); s.game.card = 1; }, claim: null });
  s.help.insertAdjacentHTML = function () { bar ||= clock(); this.nextSibling = { remove() {} }; };
  stage(o, yours, 0, 3, g => Object.assign(g, yours ? { points: 10, bot: 6 } : { points: 6, bot: 10 }, { games, to: 2 }));
  o.step();
  const g = s.game, clock = () => g.w - g.pause + (g.lag || 0);
  assert.ok(g.over, 'the game is over');
  pen.fillText = text => { if (pen.globalAlpha > .05) said[text] ||= clock(); };
  for (; frames < 400 && !card; frames++) {
    if (press && clock() > press) { o.tap('k'); press = 0; }
    api.paint(s, g.t + 1000 / 60);
  }
  delete pen.fillText;
  const first = api.hook(g).match(/<p class="court-(won|story)[^>]*>([^<]*)/)[2];
  return { said, bar, card, frames, first, hidden: api.hook(g).match(/<strong[^>]*>([^<]*)/)[1] };
}

test('at the end of a match the two are at the T with their right hands out, and a key goes past it to a card with both in full', () => {
  for (const [won, press] of [[true, 0], [false, 0], [true, 2.45]]) {
    const o = match(901), { s } = o;
    let end;
    o.rally(3, won);
    page(s);
    Object.assign(s, { k: 1, finale() { end ||= { ...s.game }; s.game.card = 1; }, claim: null });
    s.help.insertAdjacentHTML = function () { this.nextSibling = { remove() {} }; };
    stage(o, won, 0, 3, g => Object.assign(g, won ? { points: 10, bot: 6 } : { points: 6, bot: 10 }, { games: won ? [1, 0] : [0, 1], to: 2 }));
    o.step();
    for (let i = 0; i < 400 && !end; i++) {
      if (press && s.game.w - s.game.pause + (s.game.lag || 0) > press) o.tap('k');
      o.step();
    }
    const { you, foe } = end;
    assert.equal(end.seen, 1, 'both in full');
    if (press) continue;
    assert.ok(end.clasp && !end.meet && Math.abs(Math.hypot(you.p[0] - foe.p[0], you.p[2] - foe.p[2]) - .8) < .01, 'a handshake apart');
    assert.ok(Math.abs((you.p[0] + foe.p[0]) / 2 - 3.2) < .01, 'at the T');
  }
});

test('the feet come along when the two are set down at the T to shake hands', () => {
  const o = match(901), { s } = o, trail = [];
  o.rally(3, true);
  page(s);
  Object.assign(s, { k: 1, finale() { s.game.card = 1; }, claim: null });
  s.help.insertAdjacentHTML = function () { this.nextSibling = { remove() {} }; };
  stage(o, true, 0, 3, g => Object.assign(g, { points: 10, bot: 6, games: [1, 0], to: 2 }));
  o.step();
  const g = s.game;
  for (let i = 0; i < 400 && !g.card && trail.length < 20; i++) {
    api.paint(s, g.t + 1000 / 60);
    if (g.clasp) for (const q of [g.you, g.foe]) for (const j of [-1, 1]) if (q.sole?.[j]) trail.push(Math.hypot(q.sole[j][0] - q.p[0], q.sole[j][1] - q.p[2]));
  }
  assert.ok(trail.length > 8 && Math.max(...trail) < .6, 'a foot ' + Math.max(...trail).toFixed(2) + ' m from its player');
});

test('a match won has its own ending, a game in mid-match does not, and a play key goes straight to the card', () => {
  const about = (n, want, what) => assert.ok(Math.abs(n - want) < .1, what + ' at ' + n);
  const won = finish(true, [1, 0]);
  assert.ok(won.said.MATCH && !won.said['MATCH TO YOU'], Object.keys(won.said).join());
  about(won.said.MATCH, .45, 'MATCH');
  about(won.said['2–0'], 1.3, 'the games');
  about(won.bar, 2.4, 'the bar');
  about(won.card, 4.8, 'the card, after the handshake');
  assert.deepEqual([won.first, won.hidden], ['You won 2–0', 'You win the match 2–0']);
  // Lost: the same words, and the card a moment sooner.
  const lost = finish(false, [1, 1]);
  about(lost.said.MATCH, .45, 'MATCH');
  about(lost.said['2–1'], 1.3, 'the games');
  assert.ok(lost.card > 4.5 && lost.card < 4.7, 'the card at ' + lost.card);
  assert.deepEqual([lost.first, lost.hidden], ['Bot won 2–1', 'Bot wins the match 2–1']);
  const mid = finish(true, [0, 0]);
  assert.ok(mid.said['GAME TO YOU'] < .3 && mid.said['11–6'] < .7 && !mid.said.MATCH, JSON.stringify(mid.said));
  assert.ok(mid.bar < .7 && mid.card < 3, 'the bar at ' + mid.bar + ', the card at ' + mid.card);
  assert.doesNotMatch(mid.first, /won \d/);
  const quick = finish(true, [1, 0], .6);
  assert.ok(quick.frames < 45 && !quick.said['2–0'], 'the card after ' + quick.frames + ' pictures');
});

test('MATCH waits for the review the bot asks for', () => {
  let o, seed = 901;
  do o = twoBounces(seed++, true, .22, 1.9, g => Object.assign(g, { points: 10, bot: 6, games: [1, 0], to: 2 })); while (!(o.s.claim && o.s.game.over) && seed < 961);
  const { s } = o, g = s.game, said = [];
  // As settled on the page, and a claim that will not be upheld.
  page(s).k = 1;
  s.claim.spare = -1;
  Object.assign(g, { done: 1.25, stay: 5.85 });
  pen.fillText = text => said.push(text);
  const draw = until => { for (let i = 0; i < 3000 && !until(); i++) api.paint(s, g.t + 1000 / 60); };
  draw(() => s.reel);
  assert.ok(s.reel?.bot && !s.reel.turned && !said.includes('MATCH'), 'the bot asks before the word');
  draw(() => !s.reel);
  draw(() => said.includes('2–0') || g.w - g.pause > 5);
  delete pen.fillText;
  assert.ok(g.over && said.includes('MATCH') && said.includes('2–0'), 'said once the call stands');
});

test('the bar between games has a column for each finished game, and an overturned last point takes its own away', () => {
  const bar = g => api.scoreBar(g).replace(/<svg.*<\/svg>/, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const o = twoBounces(901, true, 0, 3, g => Object.assign(g, { points: 10, bot: 6, games: [1, 1], log: [{ you: 11, bot: 8, secs: 200 }, { you: 9, bot: 11, secs: 290 }] })), { s } = o;
  assert.match(bar(s.game), /^Mono Squash · Best of three Match 9′ 3′ 5′ 1′ You 2 11 9 11 Bot \[[A-Z][a-z]+\] 1 8 11 6$/);
  s.game = null;
  assert.equal(game(s, 0).log.length, 0);
  // The bot's last point, played again after your review.
  const p = twoBounces(902, false, .2, 2, g => Object.assign(g, { points: 6, bot: 10 })), g = p.s.game;
  assert.ok(g.over && g.log.length === 1 && p.s.match.log.length === 1);
  Object.assign(p.s, { report() {}, wake() {}, silent: true, finale() {}, help: { querySelector() {}, querySelectorAll: () => [], insertAdjacentHTML() { this.nextSibling = { remove() {} }; } } });
  p.step(40);
  assert.ok(p.s.bar, 'the bar is up');
  p.tap('v');
  assert.ok(p.s.reel && !p.s.bar, 'and away for the review');
  p.reel();
  assert.ok(!g.over && !p.s.bar && !g.log.length && !p.s.match?.log.length && g.bot === 10);
});

// What the page gives a match that has ended, without the page.
const page = s => Object.assign(s, { report() {}, wake() {}, silent: true, finale() {}, help: { querySelector() {}, querySelectorAll: () => [], insertAdjacentHTML() { this.nextSibling = { remove() {} }; } } });

// The break between two games, as the page plays it: the next game is asked for by s.restart(), which clears the game and waits for the first key.
function interval(level, games, yours = true, to = 2) {
  const o = match(901), { s } = o, log = [];
  o.rally(3, yours);
  page(s);
  s.level = level;
  let hints = 0;
  s.finale = () => { log.push('card'); s.game.card = 1; };
  s.help.insertAdjacentHTML = (where, html) => { s.help.nextSibling = { remove() {} }; if (html.includes('court-skip')) hints++; };
  s.restart = () => {
    log.push('next');
    Object.assign(s, { botFirst: s.game.bot > s.game.points, game: null, away: true, waiting: true, seed: 77, aim: 0, heldAim: 0, swap: 0, next: null, dir: null });
  };
  stage(o, yours, 0, 3, g => Object.assign(g, yours ? { points: 10, bot: 6 } : { points: 6, bot: 10 }, { games, to }));
  o.step();
  assert.ok(s.game.over, 'the game is over');
  // One picture on, and what the page's own turn does after it.
  o.on = async (n = 1) => { while (n--) { o.step(); if (s.enter) api.arrive(s, s.game, (o.now = (o.now || 0) + 1000 / 60)); await null; } return s.game; };
  o.till = async (done, most = 1500) => { let n = 0; while (!done() && n++ < most) await o.on(); assert.ok(n < most, 'it never came'); return n / 60; };
  return Object.assign(o, { log, hints: () => hints });
}
// The match as the first serve of a game finds it: who serves, where both stand, the score, and the next numbers of the match's own chance.
const ready = g => [g.server, g.side, g.you.p, g.foe.p, g.points, g.bot, g.games, g.pause, g.w, g.time, g.random(), g.random()].map(n => JSON.stringify(n)).join(' ');

test('a break comes between two games at Pro and Champion only, runs by itself and never follows the last game', async () => {
  for (const level of [2, 3]) {
    const o = interval(level, [0, 0]), { s, log } = o, over = s.game;
    await o.till(() => over.out >= 0);
    const gone = await o.till(() => !over.seen), at = [over.you.p, over.foe.p].join();
    assert.ok(Math.abs(gone - .9) < .1 && over.table && o.hints() === 1, 'out of the picture after ' + gone + ', the bar and the two buttons up');
    const empty = await o.till(() => log.length);
    assert.ok(Math.abs(empty - 1.4) < .1 && at === [over.you.p, over.foe.p].join(), 'the court is empty for ' + empty + ', and nobody walked');
    await o.on(2);
    assert.deepEqual([log.join(), s.enter.ready, s.game.points, s.waiting], ['next', 0, 0, true]);
    const back = await o.till(() => !s.enter);
    assert.ok(back > .4 && back < .6, 'both are back after ' + back);
  }
  // No break: Club and Competitive, and the end of a match.
  for (const [level, games] of [[0, [0, 0]], [1, [0, 0]], [2, [1, 0]], [3, [1, 0]]]) {
    const o = interval(level, games), g = o.s.game;
    await o.on(420);
    assert.deepEqual([o.log.join(), g.out, o.hints(), o.s.game === g], ['card', undefined, 0, true], 'level ' + level + ', games ' + games);
  }
});

test('a break skipped at any moment counts 3, 2, 1, and the next game starts as it does after a card', async () => {
  for (const yours of [true, false]) {
    // As it was: the card, then its button.
    const old = interval(1, [0, 0], yours);
    await old.till(() => old.log.length);
    old.s.restart();
    old.step(2);
    const want = ready(old.s.game);
    const watched = interval(2, [0, 0], yours);
    await watched.till(() => watched.log.length);
    await watched.on(2);
    await watched.till(() => !watched.s.enter);
    assert.equal(ready(watched.s.game), want, 'watched');
    for (const wait of [32, 60, 120]) {
      const o = interval(2, [0, 0], yours), { s } = o;
      await o.till(() => s.game.out >= 0);
      await o.on(wait);
      assert.equal(o.log.length, 0);
      o.press('j');
      assert.equal(o.log.join(), 'next', 'skipped after ' + wait);
      await o.on(3);
      assert.ok(s.enter.ready > 1.7, 'the count runs');
      o.tap('j');
      o.tap('k');
      const count = await o.till(() => !s.enter);
      assert.ok(count > 1.6 && count < 2.1, 'for ' + count);
      assert.ok(s.waiting && !s.game.shot, 'and no key of it serves');
      assert.equal(ready(s.game), want, 'skipped after ' + wait);
    }
  }
});

test('in a break T and Escape open the card, a key still being tapped skips nothing, and nobody at the window means the card waits', async () => {
  for (const key of ['t', 'escape']) {
    const o = interval(2, [0, 0]);
    await o.till(() => o.s.game.out > .1);
    o.tap('j');
    o.tap('w');
    assert.equal(o.log.length, 0);
    o.tap(key);
    // The players still go, and the next game waits for the card's button.
    await o.on(700);
    assert.deepEqual([o.log.join(), o.s.game.seen], ['card', 0], key);
  }
  const o = interval(2, [0, 0]);
  await o.till(() => o.s.game.out > 1.5);
  o.s.away = true;
  await o.on(300);
  assert.ok(!o.log.includes('next'), 'no game starts for nobody');
  o.s.away = false;
  await o.on(300);
  assert.ok(o.log.length === 1, o.log.join());
});

test('a replay in the break holds it, and it goes on after', async () => {
  const o = interval(2, [0, 0]), { s } = o;
  await o.till(() => s.game.out > .7);
  const at = s.game.out;
  o.tap('r');
  if (!s.reel) return;
  o.reel();
  assert.ok(s.game.out - at < .2, 'held at ' + s.game.out);
  await o.till(() => o.log.length);
  assert.equal(o.log[0], 'next');
});

test('the bar comes back after a replay that ends with the result card up', () => {
  const o = twoBounces(901, false, 0, 3, g => Object.assign(g, { points: 6, bot: 10 })), s = page(o.s);
  o.step(40);
  assert.ok(s.game.over && s.bar);
  o.tap('r');
  assert.ok(s.reel && !s.bar);
  s.game.card = 1;
  o.reel();
  o.step(5);
  assert.ok(s.bar);
});

test('the bar numbers the game from the games won, also with a log that misses some or all of them', () => {
  const bar = log => api.scoreBar({ log, games: [1, 2], to: 4, level: 1 });
  for (const log of [[], [{ you: 9, bot: 11, secs: 300 }]]) assert.match(bar(log), /<em>Game 3<\/em>/);
});

test('a last point overturned while the window was away is ruled at once on the way back, with no count', () => {
  const o = twoBounces(902, false, .2, 2, g => Object.assign(g, { points: 6, bot: 10 })), s = page(o.s);
  o.step(40);
  o.tap('v');
  assert.ok(s.reel?.turned);
  o.step(30);
  s.away = true;
  o.reel();
  o.step(5);
  assert.ok(!s.game.over && s.ruled);
  s.away = false;
  o.step(2);
  assert.ok(!s.ruled && !(s.game.ready > 0) && s.game.pause > 0 && s.game.called);
});

test('an overturned call keeps the length of the match chosen since the point', () => {
  const o = twoBounces(903, false, .55, 2), { s } = o;
  o.step(20);
  s.game.to = 3;
  o.tap('v');
  assert.ok(s.reel?.turned);
  o.reel();
  assert.equal(s.game.to, 3);
});

test('V after the last point says why there is nothing to review, as after any other', () => {
  for (const [yours, why] of [[true, 'The call is yours'], [false, 'You were not held up']]) for (const last of [false, true]) {
    const o = match(904);
    page(o.s);
    o.rally(3, yours);
    stage(o, yours, 0, 3, last ? g => Object.assign(g, yours ? { points: 10, bot: 6 } : { points: 6, bot: 10 }) : undefined);
    o.step(40);
    assert.equal(!!o.s.game.over, last);
    o.s.claim = null;
    o.tap('v');
    assert.equal(o.s.tag.dataset.call, 'Nothing to review · ' + why);
  }
});

// A card as the page puts it up, for the last point's own keys: its quiet line is `s.line`.
function carded(o) {
  const { s } = o, go = { prepend() {}, querySelector: () => null, insertAdjacentHTML(_, html) { s.line = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); } };
  const card = { querySelector: q => q === '.court-go' ? go : { textContent: '' } };
  page(s).help.querySelector = q => q === '.court-go' && s.game.card ? go : undefined;
  Object.assign(s, { away: false, status: { textContent: '' }, again: { focus() {}, setAttribute() {}, click() {} } });
  o.canvas.onblur = null;
  s.finale = () => { const g = s.game; g.card = performance.now(); if (s.case?.offer && g.reviews[0]) go.insertAdjacentHTML('', 'V Review the last call'); return card; };
  return s;
}
// A staged point on a page with a card.
function lastBall(seed, yours, held, far, prep) {
  const o = match(seed);
  carded(o);
  o.rally(3, yours);
  stage(o, yours, held, far, g => Object.assign(g, prep));
  o.step();
  return o;
}
// The owner, 26 Dec 2026: "final points should also allowed to be reviewed".
test('the last point of a game or a match can be reviewed until its result is left, card or no card', () => {
  const rest = { points: 6, bot: 10, to: 2 }, one = [{ you: 11, bot: 8, secs: 200 }, { you: 9, bot: 11, secs: 290 }];
  for (const [name, prep] of [['a game', { ...rest, games: [0, 0], log: [] }], ['a match', { ...rest, games: [1, 1], log: one }]]) for (const when of ['at once', 'later', 'a play key first', 'the card is up', 'back from another window']) {
    const o = lastBall(902, false, .2, 2, prep), { s } = o, g = s.game, label = name + ', ' + when;
    assert.ok(g.over && s.case?.offer, label);
    o.step(when === 'at once' ? 6 : when === 'the card is up' ? 400 : 60);
    if (when === 'a play key first') { o.tap('w'); o.step(2); }
    if (when === 'back from another window') s.away = true;
    assert.equal(!!g.card, when === 'the card is up' || when === 'a play key first', label);
    if (g.card) assert.equal(s.line, 'V Review the last call', label);
    o.tap('v');
    assert.ok(s.reel && !s.reel.bot && !g.card && !s.away, label + ': the review runs, and the card is away');
    o.reel();
    // As an overturned call in mid-game: nothing of the ending is left.
    assert.deepEqual([g.points, g.bot, g.games.join(), g.log.length, !!g.over, !!g.card, !!s.bar, g.done, g.reviews.join(), g.lets], [6, 10, prep.games.join(), prep.log.length, false, false, false, undefined, '1,1,1,0', 1], label);
    for (let i = 0; i < 400 && g.pause && !g.serving; i++) o.step();
    assert.ok(g.serving || !g.pause, label + ': the next serve comes');
  }
});

test('a last call that stands gives the card back, and with nothing to review the card says so', () => {
  const last = { points: 6, bot: 10 };
  // Too far off to have got there: the call stands, the card is back, and nothing more is offered.
  let o = lastBall(901, false, .2, 3.2, last), { s } = o, g = s.game;
  o.step(400);
  o.tap('v');
  assert.ok(s.reel && !g.card);
  s.line = '';
  o.reel();
  o.step(5);
  assert.deepEqual([!!g.over, !!g.card, g.bot, g.reviews.join(), s.line], [true, true, 11, '0,1,0,0', '']);
  o.tap('v');
  assert.ok(!s.reel && g.card);
  assert.equal(s.line, 'Nothing to review · This point has been reviewed');
  // No review left, a plain miss, and a point you won.
  for (const [yours, held, prep, why] of [[false, .2, { ...last, reviews: [0, 1, 0, 0] }, 'No review left this game'], [false, 0, last, 'Nothing to review · You were not held up'], [true, 0, { points: 10, bot: 6 }, 'Nothing to review · The call is yours']]) {
    o = lastBall(902, yours, held, 2, prep);
    ({ s } = o);
    s.line = '';
    s.claim = null;
    o.step(400);
    assert.ok(s.game.card && !s.line, why + ': nothing is offered');
    o.tap('v');
    assert.ok(!s.reel && s.game.card, why);
    assert.equal(s.line, why);
  }
});

test('a play key after the last point does not take the review the bot is about to ask for', () => {
  let o, seed = 901;
  do o = lastBall(seed++, true, .22, 1.9, { points: 10, bot: 6, games: [1, 0], to: 2 }); while (!(o.s.claim && o.s.game.over) && seed < 961);
  const { s } = o;
  o.step(40);
  o.tap('w');
  for (let i = 0; i < 30 && !s.reel; i++) o.step();
  assert.ok(s.reel?.bot && !s.game.card);
  o.reel();
  if (s.game.over) { o.tap('w'); o.step(2); assert.ok(s.game.card, 'and then it goes to the card'); }
});

test('H in a pause opens How to play and leaves the match as it is', () => {
  const o = match(907), { s, press, tap } = o, asked = [];
  o.rally(2, false);
  tap('h');
  s.learn = from => asked.push(from);
  tap('h');
  assert.equal(asked.length, 0, 'in play');
  s.away = true;
  o.step(2);
  const was = state(s.game);
  press('h');
  press('h', 'keyup');
  assert.equal(asked.length, 1);
  o.step(300);
  assert.equal(state(s.game), was);
  assert.ok(s.away);
  s.reel = { t: 0 };
  tap('h');
  assert.equal(asked.length, 1, 'in a replay');
});

test('only a ball over 100 km/h makes the front wall light and goes flat on it, and with motion reduced neither', () => {
  for (const [kmh, calm, want] of [[99, false, [0, 0]], [126, false, [1, 1]], [126, true, [0, 0]]]) {
    const drawn = [], own = new Proxy({ canvas: {}, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), trace: points => drawn.push(points) }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
    const a = vm.runInNewContext(setup, { window: { heroPictures: {}, matchMedia: () => ({ matches: calm }) }, matchMedia: () => ({ matches: calm }), pen: own, devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900 });
    const s = Object.assign(reviewScene(5), { x: 720, y: 450, r: 300 }), g = a.game(s, 0);
    Object.assign(g, { shot: Object.assign(a.strike('Drive', [1.1, .45, 3.35], 1.4), { kmh }), pause: 0, yours: true });
    g.time = g.shot.wall.t + .01;
    a.paint(s, 0);
    // The whole front wall, four corners of it.
    const P = a.court(s), wall = [P(0, 0, 9.75), P(6.4, 0, 9.75), P(6.4, 4.57, 9.75), P(0, 4.57, 9.75)].join();
    assert.deepEqual([g.flat, drawn.filter(p => p.join() === wall).length], want, kmh + ' km/h' + (calm ? ', motion reduced' : ''));
  }
});

test('the floor gives back both players, under all that is drawn, at every level', () => {
  for (const level of [0, 1, 2, 3]) {
    let under = 0;
    const own = new Proxy({ canvas: {}, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), stroke() { under += own.globalCompositeOperation === 'destination-over'; }, restore() { own.globalCompositeOperation = 'source-over'; } }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
    const a = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen: own, devicePixelRatio: 1, innerWidth: 1400, innerHeight: 900, matchMedia: () => ({ matches: false }) });
    const s = Object.assign(reviewScene(5), { level, x: 720, y: 450, r: 300 });
    a.game(s, 0);
    a.paint(s, 0);
    assert.equal(under, 2, 'level ' + level);
  }
});

test('Champion has a court of its own: the final of its event on the board, no lamps, and a crowd in the dark all through', () => {
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  let said, laid;
  const sheet = main => () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain, fillText: text => said.add(text), drawImage: from => { if (main) laid.push(from); } }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  own.api = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen: sheet(true)(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet() }), querySelector() {} } });
  const look = (level, over) => {
    [said, laid] = [new Set(), []];
    const s = Object.assign(reviewScene(902), { level, x: 720, y: 450, r: 300 });
    own.api.stands(s, Object.assign(own.api.game(s, 0), over), 1);
    const { edges, lamps } = own.api.arena;
    return [[...said].some(text => / \u00b7 FINAL$/.test(text)), [...said].some(text => / (OPEN|CLASSIC|CUP|MASTERS|TROPHY|SERIES)$/.test(text)), laid.includes(edges?.canvas), laid.includes(lamps?.canvas), laid.length > 5];
  };
  const point = { pause: 1, w: 1.6, prize: {}, called: ['Winner', true] };
  assert.deepEqual(look(2), [false, true, false, true, true], 'Pro');
  assert.deepEqual(look(3), [true, true, true, false, true], 'Champion in play');
  assert.deepEqual(look(3, point).slice(2), [true, false, true], 'Champion at the end of a point');
});

// 2.25 drew two front walls in a replay at Champion: the marks and the glowing edges stayed where the camera had started.
test('in a replay the pictures of the court are laid on by the camera of the moment, at both levels that have them', () => {
  const plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, own = {}, laid = [];
  let at = [1, 0, 0, 1, 0, 0];
  const page = new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain, resetTransform() { at = [1, 0, 0, 1, 0, 0]; }, setTransform(...p) { at = p.length > 1 ? p : [1, 0, 0, 1, 0, 0]; }, drawImage(from) { laid.push([from, at]); } }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  const sheet = () => new Proxy({ canvas: {}, getTransform: () => plain }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  own.api = vm.runInNewContext(setup, { window: { heroPictures: {}, matchMedia: () => ({ matches: false }) }, matchMedia: () => ({ matches: false }), pen: page, devicePixelRatio: 1, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet }), querySelector() {} } });
  for (const level of [2, 3]) {
    const s = Object.assign(reviewScene(902), { level, x: 720, y: 450, r: 300 }), { arena, court } = own.api, g = own.api.game(s, 0);
    s.reel = { i: 0, t: 1.5, parts: [{ cam: 1, a: 0, b: 1, rate: .5, tail: 1, near: [[1, 0, 3], 1.2, 1.8] }] };
    laid.length = 0;
    own.api.stands(s, g, 1);
    const from = court(Object.assign(Object.create(s), { start: true })), to = court(s);
    assert.ok(to.scale(0) > 1.1 * from.scale(0), 'the camera has moved in');
    for (const name of level > 2 ? ['marks', 'edges', 'scene'] : ['marks', 'lamps', 'scene']) {
      const [, [k, , , , x, y]] = laid.find(([o]) => o === arena[name].canvas);
      for (const p of [[0, 4.57, 9.75], [6.4, 0, 9.75], [6.4, 0, 4]]) {
        const [a, b] = from(...p), [d, e] = to(...p);
        assert.ok(Math.hypot(a * k + x - d, b * k + y - e) < .5, name + ' at level ' + level);
      }
    }
  }
});

test('before a match the hall fills: they walk in and sit, and the stands are then as they are in play', () => {
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const sheet = () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  const hall = (level, calm) => {
    own.api = vm.runInNewContext(setup, { window: { heroPictures: {}, matchMedia: () => ({ matches: calm }) }, matchMedia: () => ({ matches: calm }), pen: sheet(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet }), querySelector() {} }, clearTimeout() {}, setTimeout() {} });
    const s = Object.assign(reviewScene(902), { level, x: 720, y: 450, r: 300, away: true, menu: {}, fill: { since: { [level]: 1000 } } }), g = own.api.game(s, 0);
    g.shot = null;
    // Not there yet, on the way, in a seat.
    return { s, g, at(ms) { g.t = 1000 + ms; own.api.stands(s, g, 1); const all = own.api.arena.fans[Math.min(2, level)]; return [all.filter(o => o.walk === 0).length, all.filter(o => o.walk).length, all.filter(o => o.walk == null).length]; } };
  };
  for (const [level, all, come] of [[0, 11, 2], [1, 32, 6], [2, 115, 30], [3, 115, 30]]) {
    const h = hall(level, false), [out, , there] = h.at(0);
    assert.equal(out + there, all);
    assert.ok(out >= come, 'level ' + level + ': ' + out + ' still to come');
    let most = 0;
    for (let ms = 100; ms < 7600; ms += 100) most = Math.max(most, h.at(ms)[1]);
    assert.ok(most >= Math.min(come, 6), most + ' at once');
    assert.deepEqual(h.at(7650), [0, 0, all], 'level ' + level + ': everybody sits');
    assert.ok(h.s.fill, 'the light stays up until Start');
    h.s.fill.out = 8700;
    h.at(8700);
    assert.equal(h.s.fill, null, 'then the match has its hall as it always was');
    // Start at once, and the first ball struck: whoever is still on the way is in his seat within half a second.
    const early = hall(level, false);
    early.at(300);
    early.s.fill.out = 1300;
    early.g.shot = {};
    early.at(1500);
    assert.deepEqual(early.at(2050), [0, 0, all]);
    assert.ok(early.at(2300) && !early.s.fill);
    assert.deepEqual(hall(level, true).at(10), [0, 0, all], 'motion reduced: they are all there');
  }
});

// The owner, 26 Dec 2026: "during a rally, make the logos a bit less obvious too, all the court decorations - similar to the glass wall".
test('a match is played in the hall its first screen showed, and the marks stand back in a rally', () => {
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, laid = [];
  const sheet = main => () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain, drawImage(from) { if (main) laid.push([from, this.globalAlpha]); } }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  let now = 1e9;
  own.api = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen: sheet(true)(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => now += 42 }, document: { createElement: () => ({ getContext: sheet() }), querySelector() {} } });
  const scene = report => Object.assign(reviewScene(902), { level: 2, x: 720, y: 450, r: 300, menu: report ? null : {}, report }), first = scene(), match = scene(() => {}), { arena } = own.api;
  const see = (s, over) => { const g = own.api.game(s, 0), was = g.seed; laid.length = 0; own.api.stands(s, Object.assign(g, over), 1); assert.equal(g.seed, was, 'the lot is not of the match'); return arena.event[0] + ' ' + arena.worn; };
  const shown = see(first);
  assert.equal(see(match), shown, 'the match');
  match.game = null;
  assert.equal(see(match), shown, 'and its rematch');
  assert.notEqual(see(first), shown, 'back on the first screen');
  const strength = over => { see(match, over); return laid.find(([from]) => from === arena.marks.canvas)[1]; };
  let rest, rally;
  for (let w = 1; w < 3; w += .1) rest = strength({ w, pause: 1 });
  for (let w = 3; w < 5; w += .1) rally = strength({ w, pause: 0, serving: false, rally: 3 });
  assert.ok(Math.abs(rest - 1) < .01 && Math.abs(rally - .6) < .01, [rest, rally].join());
});
// The owner, 26 Dec 2026: "spectators moving too much on side. too distracting".
test('the stands keep still in play, a point brings a few seated hands, and all is still again before the serve', () => {
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const sheet = () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  own.api = vm.runInNewContext(setup, { window: { heroPictures: {}, matchMedia: () => ({ matches: false }) }, matchMedia: () => ({ matches: false }), pen: sheet(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet }), querySelector() {} } });
  for (const level of [1, 2, 3]) for (const [rally, least, most, feet] of [[4, .06, .33, 0], [24, .15, .5, .1]]) {
    const s = Object.assign(reviewScene(902), { level, x: 720, y: 450, r: 300 }), g = own.api.game(s, 0);
    // How many are not as they sit at rest, and how many of them stand, from one second to another.
    const watch = (from, to, over) => {
      const moved = new Set(), up = new Set();
      for (let w = from; w < to; w += 1 / 60) {
        Object.assign(g, { rally, w, ball: [3.2, 1, 5 + 4 * Math.sin(3 * w)] }, over);
        own.api.stands(s, g, 1);
        for (const o of own.api.arena.fans[Math.min(2, level)]) if (o.sign !== '0,0,0') { moved.add(o); if (o.pose[0] > .5) up.add(o); }
      }
      const { length } = own.api.arena.fans[Math.min(2, level)];
      return [moved.size / length, up.size / length];
    };
    const name = 'level ' + level + ', a rally of ' + rally, point = { pause: 14, prize: {}, called: ['Winner', true] };
    assert.deepEqual(watch(10, 14, { pause: 0, serving: false }), [0, 0], name);
    const [hands, stood] = watch(14, 16.4, point);
    assert.ok(hands >= least && hands <= most && stood <= feet, [name, hands, stood].join());
    assert.deepEqual(watch(16.45, 17, point), [0, 0], name + ': still before the serve');
  }
});

// The owner, 26 Dec 2026: "can we have a button for reduced graphics / low cpu mode?".
test('Low graphics draws the same match, shot for shot, over one still picture of the court', () => {
  const plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const play = (low, level) => {
    const laid = [], heroPictures = { low }, own = {}, log = [];
    const sheet = main => () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain, drawImage(from) { if (main) laid.push(from); } }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
    own.api = vm.runInNewContext(setup, { window: { heroPictures }, matchMedia: () => ({ matches: false }), pen: sheet(true)(), performance, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 2, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet() }), querySelector() {} } });
    for (const key in SIGHT) own.api.EYE[key] = 0;
    const s = Object.assign(reviewScene(906), { level, x: 720, y: 450, r: 300 }), d = { querySelectorAll: () => [] }, target = {};
    own.api.keyboard({ s, d, keys: new Set() }, target);
    const tap = key => { for (const type of ['keydown', 'keyup']) d['on' + type]({ key, target, type, preventDefault() {}, stopPropagation() {} }); };
    let most = 0;
    for (let i = 0; i < 1400; i++) {
      const g = own.api.game(s, i * 1000 / 60);
      if (g.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) tap('jlk'[i % 3]);
      laid.length = 0;
      own.api.paint(s, i * 1000 / 60);
      if (i > 2) most = Math.max(most, laid.length);
      log.push(state(g, ['size', 'flat', 'seen', 'plain', 'drawn', 'bat', 'shoe']));
      // Switched in the middle of a rally, and back.
      if (low === 'now and then' && i % 90 === 0) heroPictures.low = !(i % 180);
    }
    return { log, most, score: tally(s.game) };
  };
  for (const level of [0, 3]) {
    const full = play(false, level), low = play(true, level);
    assert.ok(/[1-9]/.test(full.score.slice(0, 3)), 'points were played: ' + full.score);
    assert.equal(low.log.findIndex((line, i) => line !== full.log[i]), -1, 'level ' + level);
    if (level) assert.equal(play('now and then', level).log.findIndex((line, i) => line !== full.log[i]), -1, 'switched, level ' + level);
    assert.ok(low.most === 1 && full.most > 4, [low.most, full.most].join());
  }
});

// The still picture of Low graphics after everything that can change it, against the same view drawn anew.
test('Low graphics never lays on the picture of another level, size, view or event', () => {
  const own = {}, heroPictures = { low: true }, view = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, laid = [];
  let now = 2;
  // A canvas keeps what was drawn on it, other canvases by what is on them. A new width clears it.
  const sheet = main => {
    const canvas = { on: '', wide: 1440, height: 900, get width() { return this.wide; }, set width(n) { this.wide = n; this.on = ''; } };
    const put = (...a) => { if (a[0] === 'clearRect') canvas.on = ''; if (!main && !/^(create|measure)/.test(a[0])) canvas.on = createHash('md5').update(canvas.on + a.join()).digest('hex'); };
    return new Proxy({ canvas, getTransform: () => ({ ...view }), drawImage(from, ...at) { if (main) laid.push(from); put(from.on, ...at); } },
      { get: (o, n) => n in o ? o[n] : (...a) => { put(n, ...a.map(v => typeof v === 'object' ? '' : v)); return stop; }, set: (o, n, v) => (o[n] = v, put(n, typeof v === 'object' ? '' : v), true) });
  };
  const page = sheet(true);
  own.api = vm.runInNewContext(setup, { window: { heroPictures }, matchMedia: () => ({ matches: false }), pen: page, performance, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, Path2D: class {}, Date: { now: () => now }, document: { createElement: () => ({ getContext: () => sheet() }), querySelector() {} } });
  const { arena } = own.api, s = Object.assign(reviewScene(902), { level: 2, x: 720, y: 450, r: 300 }), seen = {};
  let t = 0;
  const frame = () => { laid.length = 0; own.api.game(s, t += 16); own.api.paint(s, t); };
  const check = name => {
    frame(); frame();
    assert.equal(laid.length, 1, name);
    const used = laid[0].on, event = arena.event.join();
    arena.fixed = '';
    frame();
    assert.equal(used, laid[0].on, name);
    assert.equal(event, arena.event.join(), name);
    return seen[name] = used;
  };
  check('Pro');
  for (const level of [3, 0, 1, 2]) { s.level = level; check('level ' + level); }
  assert.equal(new Set([0, 1, 2, 3].map(n => seen['level ' + n])).size, 3, 'Pro and Champion have a court of their own; Club and Competitive share the plain one');
  // The court alone: no crowd, no stands, no hall and no lamps are ever made ready.
  assert.deepEqual([0, 1, 'still', 'scene', 'key', 'court'].filter(name => arena[name]), []);
  assert.equal(seen.Pro, seen['level 2']);
  page.canvas.width = 1200; s.x = 600;
  assert.notEqual(check('narrower'), seen.Pro);
  view.a = view.d = 1.5;
  assert.notEqual(check('sharper'), seen.narrower);
  view.a = view.d = 1; page.canvas.width = 1440; s.x = 720;
  assert.equal(check('as it was'), seen.Pro);
  // Off, a match and the way back with the next event drawn by lot, and on again.
  heroPictures.low = false;
  s.report = {}; frame(); s.report = null; now = 2 + 42; frame();
  heroPictures.low = true;
  assert.notEqual(check('the next event'), seen.Pro);
  // Two matches for two, one after the other: the event goes by the code, and the marks by who is the guest.
  s.report = {};
  for (const code of ['AAAA', 'AABC']) { s.duo = { code }; check(code); }
  assert.notEqual(seen.AAAA, seen.AABC);
  // With nothing changed it is not drawn again.
  const { on } = arena.plain.canvas;
  arena.plain.canvas.on = 'kept';
  frame();
  assert.equal(arena.plain.canvas.on, 'kept');
  assert.ok(on);
});

// The cones swayed, and with them everything on their picture was drawn anew in each frame: 71 ms on a slowed phone, 17 without.
test('the lamps, the photographers and the floor keep one picture after a game, as they do in a rally', () => {
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const sheet = () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  own.api = vm.runInNewContext(setup, { window: { heroPictures: {}, matchMedia: () => ({ matches: false }) }, matchMedia: () => ({ matches: false }), pen: sheet(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => 2 }, document: { createElement: () => ({ getContext: sheet }), querySelector() {} } });
  const s = Object.assign(reviewScene(902), { level: 2, x: 720, y: 450, r: 300 }), g = own.api.game(s, 0), pictures = new Set();
  for (let w = 14; w < 17; w += 1 / 60) {
    Object.assign(g, { w, pause: 14, over: true, points: 11, bot: 4, games: [1, 0], to: 2, rally: 4, prize: {}, called: ['Two bounces', true] });
    own.api.stands(s, g, 1);
    pictures.add(own.api.arena.lit);
  }
  assert.equal(pictures.size, 1);
});

test('the crowd grows with the level: a handful, half a house, every seat', () => {
  // The stands are drawn, so this copy of the game has a canvas of a real size.
  const own = {}, plain = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const sheet = () => new Proxy({ canvas: { width: 1440, height: 900 }, getTransform: () => plain }, { get: (o, n) => n in o ? o[n] : () => stop, set: (o, n, v) => (o[n] = v, true) });
  const look = (lot, level) => {
    own.api = vm.runInNewContext(setup, { window: { heroPictures: {} }, pen: sheet(), devicePixelRatio: 1, Path2D: class {}, Date: { now: () => lot }, document: { createElement: () => ({ getContext: sheet }), querySelector() {} } });
    const s = Object.assign(reviewScene(902), { level, x: 720, y: 450, r: 300 });
    own.api.stands(s, own.api.game(s, 0), 1);
    return own.api.arena.rows.flatMap(row => [...row.all]);
  }, watching = [0, 1, 2, 3].map(level => [...look(2, level)].map(o => [o.x, o.y].map(n => n.toFixed(2)).join()));
  assert.deepEqual(watching.map(all => all.length), [11, 32, 115, 115]);
  // Out of doors nobody sits at the sides: they are all behind the front wall.
  const open = look(86, 2);
  assert.ok(open.length > 25 && open.every(o => o.z > 9.75), open.length + ' in the open air');
  assert.deepEqual(watching[3], watching[2], 'Champion is played before the crowd of Pro');
  // Whoever comes to a level is in the same seat at the next.
  assert.ok(watching[0].every(seat => watching[1].includes(seat)) && watching[1].every(seat => watching[2].includes(seat)));
});

test('a second dive, shown again, goes its own way from its first frame, not that of the dive before', () => {
  let shown = 0;
  for (let seed = 1; shown < 3; seed++) {
    assert.ok(seed < 40, 'no seed with two dives in a point');
    const o = match(seed), { s } = o, g = s.game;
    // Serve, then dive for every ball of the bot's until a point with a later dive in it is over.
    let ball, start = -1;
    for (let k = 0; k < 20000 && start < 0 && !g.over; k++) {
      if (g.serving) o.tap('j');
      else if (!g.pause && !g.yours && g.shot !== ball && g.time > .1) { ball = g.shot; o.tap('j'); o.tap(' '); }
      o.step();
      if (g.pause > 0 && g.w - g.pause > .3 && !s.reel) start = s.film.findIndex((q, i) => i && q.you.dive > 0 && s.film[i - 1].you.dive === 0 && s.film[i - 1].you.way + '' !== q.you.way + '');
    }
    if (start < 0) continue;
    const { way } = s.film[start].you, w = s.film[start - 1].g.w;
    o.tap('r');
    if (!s.reel) continue;
    // Slowly, from just before that dive.
    Object.assign(s.reel.parts[0], { a: w - .05, b: w + .1, rate: .2 });
    let air = 0;
    while (s.reel) {
      const { you } = o.step();
      if (s.reel && you.dive > 0 && ++air < 5) assert.equal(you.way + '', way + '', 'frame ' + air + ' of the dive, seed ' + seed);
    }
    assert.ok(air > 4, 'the dive was shown, seed ' + seed);
    shown++;
  }
});


test('a late dive after O and another shot can be shown again without stopping the match', () => {
  let shown = 0;
  for (let seed = 901; shown < 1; seed++) {
    assert.ok(seed < 960, 'no seed with such a dive');
    const o = match(seed), { s } = o;
    // Dive for a ball. Later O while it is lit, then a drive, then Space too late to wait for the leap.
    let ball, dived = false, back = 0, late = false;
    for (let i = 0; i < 3000 && !(late && s.game.pause) && !s.game.over; i++) {
      const g = s.game;
      if (g.serving) o.tap('j');
      else if (!g.pause && !g.yours && g.shot) {
        if (g.shot !== ball) { ball = g.shot; back = 0; }
        const left = g.shot.end - g.time;
        if (!dived) { if (g.time > .1) { o.tap('j'); o.tap(' '); dived = true; } }
        else if (g.you.dive === 0 && !back && g.glass?.on) { o.tap('o'); back = i; }
        else if (back && i === back + 3) o.tap('j');
        else if (back && i > back + 3 && !late && left < .28 && left > .05) { o.tap(' '); late = true; }
        else if (!back && g.time > .5 && !g.pick) o.tap('j');
      }
      o.step();
    }
    const start = s.film.findIndex((q, i) => i && q.you.dive > 0 && s.film[i - 1].you.dive === 0 && s.film[i - 1].g.leap === null && s.film[i - 1].g.pick);
    if (!late || !s.game.pause || start < 0) continue;
    o.step(40);
    if (!s.reel) o.tap('r');
    if (!s.reel) continue;
    // Slowly, across the take-off. Drawing amber then, with no look ahead still in hand, asks how his chase will end.
    const w = s.film[start - 1].g.w;
    Object.assign(s.reel.parts[0], { a: w - .02, b: w + .05, rate: .1 });
    let air = 0;
    while (s.reel) {
      const g = o.step();
      if (!s.reel) break;
      if (!(g.you.dive > 0) || g.leap) continue;
      air++;
      api.figure(api.court({ x: 0, y: 0, r: 100 }), g, g.you, 1);
    }
    assert.ok(air, 'the take-off was shown, seed ' + seed);
    shown++;
  }
});

test('the bot runs a little slower against a player who steers, and never slower than that', () => {
  const run = (level, steer) => {
    const speeds = [];
    for (let seed = 901; speeds.length < 40; seed++) {
      assert.ok(seed < 960);
      const o = match(seed), { s } = o;
      s.level = level;
      s.game = null;
      let was;
      for (let i = 0; i < 60 * 60 && !(s.game?.over); i++) {
        const g = s.game;
        if (g?.serving) o.tap('j');
        else if (g && !s.reel && !g.pause && !g.yours) {
          if (steer) o.press('w', g.time < .3 ? 'keydown' : 'keyup');
          if (g.time > .35 && !g.pick) o.tap('jl'[i % 2]);
        }
        o.step();
        // A bot just up from a dive is slower for a reason of its own.
        if (s.game.yours && !s.game.floored && s.game.shot !== was && s.game.shot?.name !== 'Serve') speeds.push(s.game.speed);
        was = s.game.shot;
      }
    }
    return speeds;
  };
  // Club, Competitive, Pro (level 0 to 2): what the bot runs at, and the most it gives away to a player who steers.
  // 26 Dec 2026 (2.31): each level is quicker than the one below it, steered or not. Pro had been slower than Competitive.
  [[3.57, .55], [3.64, .55], [3.68, .5]].forEach(([dial, gift], level) => {
    const led = run(level, false), own = run(level, true);
    assert.ok(Math.min(...led) >= dial - .001, level + ' guided: ' + Math.min(...led));
    assert.ok(Math.min(...own) >= dial - gift - .001 && Math.min(...own) < dial - .1, level + ' steering: ' + Math.min(...own));
  });
});

test('a length that dies at the back wall is scooped by degree, whatever is hit but a boast', () => {
  // How dead a ball is goes by where its second bounce falls, and only once it has bounced, deep in the court.
  const deep = [], all = [];
  for (let q = 0; q <= 1; q += .02) for (const z of [3, 5, 7]) {
    const f = api.playerShot('Drive', [.5, .5, z], -1, 0, q), last = f.path[f.path.length - 1], k = api.dying(f, last.p, f.end - .01);
    all.push([last.p[2], k]);
    if (last.p[2] > .7) assert.equal(k, 0, 'second bounce ' + last.p[2] + ' m out');
    if (last.p[2] < .14) deep.push(k);
    assert.equal(api.dying(f, last.p, f.floor.t - .05), 0, 'before the bounce');
  }
  assert.ok(deep.length && Math.min(...deep) > .95, all.length + ' drives, ' + deep.length + ' dead');
  // Clear of the side wall, so only the deadness counts.
  for (const x of [.6, 5.8]) {
    const side = x < 3.2 ? -1 : 1, hit = (name, dead) => api.playerShot(name, Object.assign([x, .3, .8], { dead }), name === 'Boast' ? 0 : side);
    const drives = [0, .3, .6, 1].map(dead => hit('Drive', dead));
    assert.ok(!drives[0].scoop);
    for (let i = 1; i < 4; i++) {
      const [a, b] = [drives[i - 1], drives[i]];
      assert.ok((b.scoop || 0) > (a.scoop || 0) && b.kmh < a.kmh && !b.fault, i + ': ' + [a.kmh, b.kmh]);
    }
    assert.ok(Math.abs(drives[3].floor.p[0] - 3.2) < Math.abs(drives[0].floor.p[0] - 3.2) - .3, 'and looser');
    assert.equal(hit('Lob', 1).scoop, .5);
    assert.ok(!hit('Boast', 1).scoop && hit('Boast', 1).kmh === hit('Boast', 0).kmh);
  }
});

test('a boast from the corner comes out nearly always with room and time, and a little over half the time with neither', () => {
  let seed = 7;
  const g = { rally: 5, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  // Yours, and the bot's at Competitive.
  const out = (dug, you) => { let good = 0; for (let i = 0; i < 600; i++) { const p = Object.assign([.5, .35, .3 + 1.4 * (1 - dug)], { dug, hand: 1 - dug }); good += !(you ? api.playerShot('Boast', p, 0, 0, .4, ...api.slip(g, 'Boast', p, 0, .4, 1)) : api.strike('Boast', p, 5.9, .4, 0, false, 0, ...api.slip(g, 'Boast', p, 0, .4, 1, 1.15))).fault; } return good / 600; };
  for (const you of [true, false]) {
    const odds = [0, .4, .7, 1].map(dug => out(dug, you));
    assert.ok(odds[0] > .98 && odds[1] > .93 && odds[2] < .9 && odds[3] > .5 && odds[3] < .7, you + ' ' + odds);
  }
  // By the room behind the ball and the time he had.
  const f = { path: [], floor: { t: 0 }, end: 9, fault: 'x' }, dug = (z, hand, dead) => { const p = [.8, .4, z]; api.gauge({ yours: false, rank: 1, ease: 1, shot: f }, p, 1, { p: [1.6, 0, z + .2], hand, legs: 1 }); return p.dug; };
  assert.ok(dug(.2, 0) > .9 && dug(.2, 1) < .4 && dug(.2, 1) > 0 && dug(.6, 0) === 0, [dug(.2, 0), dug(.2, 1), dug(.6, 0)].join());
});

test('the bot has no case after its own error unless you were at the ball it swung at, or had held it up', () => {
  const k = (apart, held, clear) => [...api.judged({ miss: { apart, held, clear }, mine: false, base: [true, 'Tin'] })];
  assert.deepEqual(k(1, 0, true), [true, 'Tin']);
  assert.deepEqual(k(1, 0, false), [false, 'Let']);
  assert.deepEqual(k(1, .2, true), [false, 'Let']);
});

test('whoever waits with the ball behind him turns his shoulders to it, the way it went, and squares up again', () => {
  const o = match(905), { s } = o, P = api.court({ x: 0, y: 0, r: 100 }), seen = { left: 0, right: 0, front: 0 };
  o.rally(3, false);
  for (let i = 0; i < 6000 && Math.min(...Object.values(seen)) < 20 && !s.game.over; i++) {
    const g = s.game;
    if (g.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) o.tap('j');
    o.step();
    const m = s.game, him = m.yours ? m.you : m.foe;
    for (const p of [m.you, m.foe]) if (!p.dive) api.figure(P, m, p, 1);
    if (m.pause || him.dive || !m.shot || m.time < .5) continue;
    const back = him.p[2] - m.ball[2], side = m.ball[0] - him.p[0];
    if (back > 1.5 && Math.abs(side) > 1.5 && m.time > 1) { assert.ok(him.watch * -side > 0 && Math.abs(him.watch) > .3, side + ' ' + him.watch); seen[side < 0 ? 'left' : 'right']++; }
    if (back < -3) { assert.ok(Math.abs(him.watch) < .25, 'square ' + him.watch); seen.front++; }
  }
  assert.ok(Math.min(...Object.values(seen)) >= 20, JSON.stringify(seen));
});

test('time in hand makes a drive land nearer the wall and closer together, on average and never every time', () => {
  let seed = 7;
  const g = { rally: 5, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  const drives = hand => Array.from({ length: 400 }, () => {
    const p = Object.assign([.6, .6, 2.5], { hand }), f = api.playerShot('Drive', p, -1, 0, .3, ...api.slip(g, 'Drive', p, 0, .3, 1));
    return f.floor.p[0];
  });
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length, spread = list => Math.sqrt(mean(list.map(x => (x - mean(list)) ** 2)));
  const [rushed, usual, early] = [0, .5, 1].map(drives);
  assert.ok(mean(rushed) > mean(usual) + .03 && mean(usual) > mean(early) + .03, [rushed, usual, early].map(mean).join());
  assert.ok(spread(rushed) > spread(usual) && spread(usual) > spread(early) && spread(early) > .02, [rushed, usual, early].map(spread).join());
  assert.ok(Math.max(...early) > Math.min(...rushed), 'chance has gone out of it');
});

test('the racket meets the side wall only for a ball that clings to it after the bounce, or one near it in the air', () => {
  let knocks = 0, spoiled = 0;
  for (let seed = 901; seed < 925 && knocks < 8; seed++) {
    const o = match(seed), { s } = o;
    s.level = seed % 3;
    let last, n = 0, f, time = 0;
    for (let i = 0; i < 60 * 600 && !s.game.over; i++) {
      const g = s.game;
      if (g.serving) o.tap('j');
      else if (!s.reel && !g.pause && !g.yours && g.time > .35 && !g.pick) o.tap('jjl'[n++ % 3]);
      [f, time] = [g.shot, g.time];
      o.step();
      if (s.game.knock && s.game.knock !== last) {
        last = s.game.knock;
        knocks++;
        assert.ok(last.p[0] === 0 || last.p[0] === 6.4);
        const x = s.game.shot === f ? s.game.ball[0] : s.game.shot.path[0].p[0];
        assert.ok(Math.abs(last.p[0] - x) < (last.early ? .5 : .26), 'the ball was ' + Math.abs(last.p[0] - x) + ' m from the wall');
        assert.ok(last.early ? time < f.floor.t : time + .03 > f.floor.t, 'not at the time it says');
        spoiled += s.game.whiff?.f === f || s.game.shot.limp || s.game.shot.kmh < 80;
      }
    }
  }
  assert.ok(knocks > 3 && spoiled > knocks / 2, knocks + ' knocks, ' + spoiled + ' spoiled');
});

// The owner, 26 Dec 2026: "lob serves should be slightly less perfect and have slightly lower risks of out".
test('a lob serve seldom goes out, less often the higher the level, and about one in three floats in short of the side wall where they can be hit', () => {
  for (const [level, most] of [[0, .05], [3, .03]]) for (const bot of [false, true]) {
    let out = 0, open = 0, all = 0;
    for (let seed = 1; all < 700; seed++) {
      const s = Object.assign(scene(), { level, seed: 104729 * seed ** 2 % 2147483647, botFirst: bot, match: { level, games: [0, 0], to: 2 } }), g = game(s, 0);
      if (!bot) {
        keys(s)('l');
        for (let i = 1; !g.shot && i < 60; i++) game(s, i * 16);
      }
      if (g.kind !== 0) continue;
      const f = g.shot, wall = f.hits.find(h => h.axis === 0);
      all++;
      if (f.fault) out++;
      else if (!wall || wall.t > f.floor.t) open++;
    }
    assert.ok(out / all > .005 && out / all < most, 'level ' + level + (bot ? ' bot' : ' you') + ' out ' + out / all);
    assert.ok(open / all > .27 && open / all < .45, 'level ' + level + (bot ? ' bot' : ' you') + ' open ' + open / all);
  }
});

// The owner, the same day: "some shots where a drop from the back, held with a bit of power, is a great shot that hits the nick".
test('a drop from the back, held a little by a player set for it, rolls out of the nick about one time in eight, and hardly ever otherwise', () => {
  let seed = 99;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const nicks = (charge, { x = 1, y = .6, z = 2.4, run = 0, reach = .8, hand = 1, bot = false, rank = 0, dir = 0 } = {}) => {
    let n = 0;
    for (let i = 0; i < 1500; i++) {
      const p = [x, y, z], a = { p: [x + reach, 0, z], vx: run, vz: 0, hand, legs: 1 };
      const g = { random, rank, ease: [0, 1, 2, 0][rank], yours: bot, rally: 5, shot: { name: 'Drive', path: [{ t: 0, p }, { t: .2, p: [x, .8, z] }], floor: { t: 0, p }, end: 2 } };
      api.gauge(g, p, .1, a);
      const edge = api.stretch(a, p), q = .4 + .6 * charge, f = bot ? api.strike('Drop', p, .52, .5, 0, true, 0, ...api.slip(g, 'Drop', p, edge, .5, 1)) : api.playerShot('Drop', p, dir, edge, q, ...api.slip(g, 'Drop', p, edge, q, 1, 1, q - .4));
      const w = api.lucky(g, f, bot ? .25 : charge);
      if (w.nick === 'full') {
        n++;
        assert.ok(!w.fault && w.name === 'Drop' && w.dead && w.floor.p[2] > 8, 'in the front corner ' + w.floor.p);
        assert.ok(Math.abs(w.kmh - f.kmh) < 9, 'at its own pace ' + w.kmh + ' ' + f.kmh);
      } else assert.equal(w, f, 'else the drop it was');
    }
    return n / 1500;
  };
  for (const rank of [0, 1, 2, 3]) for (const dir of [-1, 1]) {
    const n = nicks(.45, { rank, dir });
    assert.ok(n > .09 && n < .165, [rank, dir, n].join());
  }
  for (const charge of [0, .13, .2, .7, 1]) assert.ok(nicks(charge) < .01, 'held ' + charge);
  for (const how of [{ reach: 1.5 }, { run: 4 }, { hand: 0 }, { y: .2 }, { x: .1 }, { z: 5 }]) assert.ok(nicks(.45, how) < .01, JSON.stringify(how));
  const bot = [0, 1, 2, 3].map(rank => nicks(0, { bot: true, rank }));
  assert.ok(bot[2] < .01 && [0, 1, 3].every(rank => bot[rank] > .02 && bot[rank] < .06), 'bot ' + bot);
});

test('a good lob from the front passes over a player on the T and dies in the corner, and a held one is flatter', () => {
  for (const x of [.6, 3.2, 5.8]) for (const side of [-1, 1]) for (const z of [7, 7.8]) {
    const lob = q => api.playerShot('Lob', [x, .4, z], side, 0, q), f = lob(.1), over = f => f.path.find(e => e.t > f.wall.t && e.p[2] <= api.COURT.short).p[1];
    assert.ok(!f.fault);
    // Nobody reaches above 2.2 m.
    assert.ok(over(f) > 3, over(f) + ' m over the T');
    assert.ok(f.path[f.path.length - 1].p[2] < .5, 'second bounce ' + f.path[f.path.length - 1].p[2] + ' m out');
    assert.ok(over(lob(1)) < over(f) - .3);
  }
});

test('after a review the marker always says the ruling and the reviews left, and nothing in play cuts a call', async () => {
  // Who asks, held up for so long, this far from the ball, what comes of it, and how slowly the reviews
  // left are read: at eight times the length the line lasts through a serve, shots and the end of the next point
  // (six until the receiver stood further back and rallies grew longer).
  // The bot's call that stands was a stroke to you for a long hold-up. No review can change that one, so it is no longer
  // asked about (2.7): now it is held up on the way to a ball it was too far from to reach, asks for a let and gets none.
  const cases = [[false, false, .1, 3, false], [false, false, .55, 1.7, true], [true, true, .2, 2.6, false], [true, true, .22, 1.9, true]];
  let over = 0, late = 0;
  for (const slow of [1, 8]) for (const [bot, yours, held, far, turned] of cases) {
    const name = (bot ? 'the bot' : 'you') + (turned ? ', overturned' : ', stands') + ', x' + slow;
    let o, s, reel;
    for (let seed = 901; !reel; seed++) {
      assert.ok(seed < 1100, name + ': no such review');
      o = voiced(seed, () => {}, slow);
      s = o.s;
      s.waiting = true;
      await o.step(3);
      s.waiting = false;
      for (let k = 0; k < 9000 && !(!s.game.pause && s.game.rally >= 3 && !!s.game.yours === yours && s.game.time > .3 && !s.game.shot.fault); k++) {
        const g = s.game;
        if (g.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) o.tap('j');
        await o.step();
      }
      stage(o, yours, held, far);
      // As a person would: the call is read first.
      await o.step(90);
      if (!bot) o.tap('v');
      for (let k = 0; k < 200 && !s.reel && s.game.pause; k++) await o.step();
      if (s.reel?.k && !!s.reel.bot === bot && !!s.reel.turned === turned) reel = s.reel;
    }
    while (s.reel) await o.step();
    // Play on at once, for three points more. The first is let go after a few shots, or it can outlast any line (40 shots seen).
    const { log } = o, ruling = h => /-(upheld|overruled)$/.test(h.keys[0]);
    let points = 0, paused = true;
    for (let k = 0; k < 9000 && points < 3; k++) {
      const g = s.game;
      if (g.server && g.pause ? k % 9 === 0 : !g.pause && !g.yours && g.time > .4 && !g.pick && (points || g.rally < 4)) o.tap('j');
      await o.step();
      if (s.game.pause > 0 && !paused) { points++; if (log.heard.some(h => ruling(h) && o.now() < h.to)) late++; }
      if (paused && !s.game.pause && log.heard.some(h => o.now() < h.to)) over++;
      paused = s.game.pause > 0;
    }
    await o.step(60 * 12);
    const said = log.heard.find(ruling);
    assert.ok(said, name + ': no ruling');
    assert.deepEqual([/overruled$/.test(said.keys[0]), said.keys[1], said.keys.length], [turned, 'left-' + (bot ? 'bot' : 'you') + '-' + +turned, 2], name);
    assert.equal(log.cut, 0, name + ': a call was cut');
    log.heard.forEach((h, i) => {
      if (i) assert.ok(h.from >= log.heard[i - 1].to, name + ': ' + h.keys + ' over ' + log.heard[i - 1].keys);
      const score = h.keys.map(k => /^f?(\d+)-(\d+)/.exec(k)).find(Boolean);
      if (score) assert.deepEqual([+score[1], +score[2]].sort(), [...h.score].sort(), name + ': an old score, ' + h.keys);
    });
    // The score was waiting behind it, and comes after the usual rest.
    const next = log.heard[log.heard.indexOf(said) + 1];
    assert.ok(next && next.from - said.to < 200, name + ': the next call did not follow');
  }
  assert.ok(over > 3 && late > 1, over + ' serves and ' + late + ' ends of a point during a call');
});

test('a cheer joins the applause for your own nick and for a rally of 30 shots, and for nothing else: four takes, never one twice running', async () => {
  const TAKES = ['cheer-a', 'cheer-b', 'cheer-b2', 'cheer-c'];
  // A rally said to be `shots` long ends on two bounces: the bot's shot with you `far` from it, or yours (`mine`) with
  // the bot as far. `nick` makes that last shot one that died where wall meets floor. Held up for `held` s (a let from .3).
  // `real` shots are really played first (the takes are fetched one a shot). `on` plays it in an earlier rally's match.
  const rally = async (shots, { mine, nick, held = 0, far = 3, prep, replay, set, on, seed = 902, real = 3 } = {}) => {
    const o = on || voiced(seed, prep), { s, log } = o, played = [];
    s.audio.clap = (clip, wait, gain, under) => { played.push([path.basename(clip.file, '.mp3'), gain, under > wait]); return () => {}; };
    if (!on) {
      s.waiting = true;
      await o.step(3);
      s.waiting = false;
    }
    for (let i = 0; i < 9000; i++) {
      const g = s.game;
      if (!g.pause) set?.(s);
      if (g.serving || !g.pause && !g.yours && g.time > .4 && !g.pick) o.tap('j');
      await o.step();
      if (!s.game.pause && s.game.rally >= real && !s.game.yours === !mine && s.game.time > .3 && !s.game.shot.fault) break;
    }
    const g = s.game, f = g.shot, e = f.path[f.path.length - 1], [loser, other] = mine ? [g.foe, g.you] : [g.you, g.foe];
    assert.ok(g.rally >= real && !g.pause, 'a rally is on');
    // A point that ended on the way here (an ace, a short rally) had its own hands: only this ending's are counted.
    const before = played.splice(0).map(c => c[0]);
    // Nobody is run ahead in a staged rally, so whether he could have reached it but for the hold-up is set here.
    Object.assign(g, { rally: shots, pick: null, own: 0, time: f.end - .001, blocked: held, could: held > 0 && far < (mine ? 1.31 : 1.56) + 5.5 * held, spare: (mine ? 1.31 : 1.56) + 5.5 * held - far, target: null });
    s.next = null;
    f.dead = nick ? f.end - .01 : undefined;
    loser.p = [e.p[0] + (e.p[0] < 3.2 ? far : -far), 0, e.p[2]];
    other.p = [loser.p[0], 0, loser.p[2] < 5 ? 9 : 1];
    loser.vx = loser.vz = 0;
    const [yours, bots] = [g.points, g.bot];
    await o.step(20);
    assert.ok(s.game.pause > 0, 'the point is over');
    if (replay) { o.tap('r'); assert.ok(s.reel, 'the replay runs'); await o.step(240); }
    return { o, call: s.game.called[0], over: !!s.game.over, won: [s.game.points - yours, s.game.bot - bots], played, before, keys: played.map(c => c[0]), crowd: log.fetched.filter(url => /crowd/.test(url)).map(url => path.basename(url, '.mp3')) };
  };
  const cheered = (r, hands) => assert.ok(r.keys.length === 2 && r.keys[0] === hands && TAKES.includes(r.keys[1]), 'not ' + hands + ' and one cheer: ' + r.keys);
  // Your nick in a short rally at Club: the hands and one cheer, the cheer the quieter, both held under the call.
  // A replay starts neither again. The cheers are fetched after the applause, in turn, and they are files that exist.
  const nick = await rally(4, { mine: true, nick: true, replay: true, real: 6 });
  assert.deepEqual([nick.call, nick.won], ['Two bounces', [1, 0]]);
  cheered(nick, 'club');
  assert.ok(nick.played[1][1] < nick.played[0][1] && nick.played.every(c => c[2]), 'under the hands, and under the call');
  assert.deepEqual(nick.crowd, ['club', ...TAKES]);
  for (const key of nick.crowd) assert.ok(fs.existsSync(path.join(__dirname, '../../assets/audio/crowd', key + '.mp3')), 'no clip ' + key);
  // The bot's nick: the hands only.
  const bots = await rally(4, { nick: true });
  assert.deepEqual([bots.won, bots.keys], [[0, 1], ['club']]);
  // 30 shots, whoever wins it. 29: the hands only.
  cheered(await rally(30), 'club');
  cheered(await rally(30, { mine: true }), 'club');
  assert.deepEqual((await rally(29)).keys, ['club']);
  // One long rally after another in one match: never the same take twice running, all four come, and the take that is
  // eight layers deep is played lower than the others.
  const heard = [], level = {};
  for (let at = { o: null }, i = 0; i < 20; i++) {
    at = await rally(30, { on: at.o, real: 6, set: s => { s.game.points = s.game.bot = 0; } });
    cheered(at, 'club');
    // A nick of yours on the way here was cheered too, and counts in the order.
    heard.push(...at.before.filter(key => TAKES.includes(key)), at.keys[1]);
    level[at.keys[1]] = at.played[1][1];
  }
  assert.ok(heard.every((key, i) => key !== heard[i - 1]), 'twice running: ' + heard);
  assert.deepEqual(Object.keys(level).sort(), TAKES, 'not all four in twenty: ' + heard);
  assert.ok(level['cheer-a'] === level['cheer-b'] && level['cheer-b'] === level['cheer-b2'] && level['cheer-c'] < level['cheer-a'], JSON.stringify(level));
  // Pro's end of a game is cut from the recording two of the takes are cut from: there, one of the other two.
  // (A 30-shot rally: a nick that ends a game has no cheer at any level, the game has no server by then.)
  // The point before it, at Pro: the hands and any take.
  const pro = (s, at) => { s.level = 2; s.wake ||= () => {}; if (s.game) s.game.points = at; };
  const ends = [];
  // Seeds whose first point lasts six shots: at 10 up, a point won on the way there ends the match before the staged one.
  for (const seed of [901, 902, 904, 905, 906, 907]) {
    const last = await rally(30, { mine: true, seed, real: 6, prep: s => pro(s, 10), set: s => pro(s, 10) });
    assert.deepEqual([last.won, last.over, last.keys[0], last.keys.length], [[1, 0], true, 'pro-end', 2]);
    ends.push(last.keys[1]);
  }
  assert.ok(ends.every(key => key === 'cheer-a' || key === 'cheer-c'), 'over pro-end: ' + ends);
  const nearly = await rally(4, { mine: true, nick: true, prep: s => pro(s, 5), set: s => pro(s, 5) });
  assert.equal(nearly.over, false);
  cheered(nearly, 'pro');
  // A let, however long the rally: nothing.
  const again = await rally(30, { held: .35, far: 1.7 });
  assert.deepEqual([again.call, again.keys], ['Let', []]);
  // The slider at nothing, the game muted or no match on: no cheer, and nothing fetched.
  for (const prep of [(s, sound) => { sound.vol = 0; }, s => { s.silent = true; }, s => { s.report = undefined; }]) {
    const quiet = await rally(30, { prep });
    assert.deepEqual([quiet.keys, quiet.crowd], [[], []]);
  }
});

test('the page, its list of changes and both builds of the match name one version', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'), page = read('squash.html');
  const [, own] = hero('projects').match(/^window\.heroPictures\.version = '(\d+\.\d+(?:\.\d+)?)';$/m) || [];
  assert.ok(own, 'the match names its version');
  assert.equal(page.match(/class="squash-version"[^>]*><span>Version ([\d.]+)<\/span>/)?.[1], own, 'the top of the first screen');
  const listed = [...page.matchAll(/<h3>([\d.]+) <time datetime="\d{4}-\d\d-\d\d">/g)].map(m => m[1]);
  // A release has an entry; a patch (2.0.1) has one short line under its release, or none.
  assert.equal(listed[0], own.split('.').slice(0, 2).join('.'), 'the newest entry of the list is this release');
  if (own.split('.')[2]) assert.ok(page.includes('<p class="squash-patch"><b>' + own + '</b>'), 'the patch has its line');
  assert.deepEqual(listed, [...listed].sort((a, b) => b.split('.')[0] - a.split('.')[0] || b.split('.')[1] - a.split('.')[1]), 'newest first');
  assert.equal(new Set(listed).size, listed.length, 'each version once');
  assert.ok(read('assets/js/squash-duo.js').includes("window.heroPictures.version = '" + own + "';"), 'the match for two');
  // How to play: its lessons are recorded on one build of the match, and say which.
  assert.equal(JSON.parse(read('assets/data/squash-lessons.json')).game, own, 'the lessons of How to play: record them again, or check that the play did not change');
});

test('a mishit full drive goes over the line from deep only: high off the wall from mid-court, weak from the front', () => {
  const skied = (z, y, dir, err) => api.playerShot('Drive', [1.2, y, z], dir, 1, 1, err, 0);
  for (const y of [.3, 1.2]) for (const dir of [-1, 1]) for (const err of [.31, .36, .5]) {
    assert.equal(skied(1, y, dir, err).fault, 'Out');
    for (const z of [4.5, 5.5, 6.5, 8, 8.7]) {
      const f = skied(z, y, dir, err), [x, up, on] = f.launch;
      assert.notEqual(f.fault, 'Out', z + ' m out, ' + y + ' m up');
      assert.ok(up < .72 * Math.hypot(x, on), 'too steep');
      if (z === 4.5) assert.ok(!f.fault && f.wall.p[1] > 2.5 && f.floor.p[2] > 4 && f.floor.p[2] < 6, 'not a sitter');
    }
  }
});

test('volleys are counted against each player’s strokes, serves left out', () => {
  const o = match(921), { s } = o, n = [0, 0, 0, 0];
  let shot, time = 0;
  for (let k = 0; k < 60 * 60 && !s.game.over; k++) {
    const g = s.game;
    if (g.serving || !g.yours && !g.pause && g.shot !== shot) { shot = g.shot; o.tap('j'); }
    const was = g.shot, mine = !g.yours;
    time = g.time;
    o.step();
    if (g.shot !== was && g.shot.name !== 'Serve') { n[mine ? 2 : 3]++; n[mine ? 0 : 1] += time + .01 < was.floor?.t; }
  }
  const { volleys } = s.game;
  assert.ok(n[2] > 10 && n[3] > 10 && [2, 3].every(i => volleys[i] === n[i]) && [0, 1].every(i => Math.abs(volleys[i] - n[i]) < 2), volleys + ' / ' + n);
});

// The owner, 26 Dec 2026: "i still see J always hitting volleys" and "i didnt even press W".
test('J lets the bot’s drives bounce however it is pressed, and takes them off the back wall when they come off it', () => {
  // The chance of a volley unasked: by how far from the side wall, how far behind the T, and how high.
  const f = { name: 'Drive', kmh: 60, wall: { t: .1 }, floor: { t: 1, p: [1, 0, 2.5] }, path: [{ t: 0, p: [1, 1, 9] }, { t: 1, p: [1, 1, 3] }] }, at = (x, z = 4.6, y = 1.2) => api.hunt({ p: [x, y, z], t: .5 }, f);
  assert.ok(at(.3) === 0 && at(.6) < .1 && at(1) < .2 && at(1.4) < .35 && at(2) > .6 && at(3) > .9, [.3, .6, 1, 1.4, 2, 3].map(x => at(x)).join());
  assert.ok(at(3, 4.6) > at(3, 3.9) && at(3, 3.9) > 0 && at(3, 2.6) === 0 && at(3, 4.6, .4) === 0 && at(3, 4.6, 2) === 0);
  // Whole rallies. `each` is what the player does on every picture while the ball comes to him, `n` pictures after it was struck.
  const played = each => {
    const n = { air: 0, all: 0, glass: 0 };
    for (let seed = 921; seed < 925; seed++) {
      const o = match(seed), { s } = o;
      let shot, time = 0, i = 0;
      for (let k = 0; k < 60 * 100 && !s.game.over; k++) {
        const g = s.game;
        i = g.shot === shot ? i + 1 : 0;
        shot = g.shot;
        if (g.serving) o.tap('j');
        else if (!g.pause && !g.yours) each(o, i);
        const was = g.shot, mine = !g.yours && !g.pause;
        time = g.time;
        o.step();
        if (mine && g.shot !== was && /^(Drive|Crosscourt)$/.test(was.name)) { n.all++; n.air += time + .02 < was.floor.t; n.glass += was.hits.some(h => h.axis === 2 && h.p[2] < 3 && h.t > was.floor.t && h.t < time); }
      }
    }
    return n;
  };
  const once = (o, i) => { if (i === 2) o.tap('j'); };
  const ways = { once, mashed: (o, i) => { if (i % 12 === 2) o.tap('j'); }, walking: (o, i) => { once(o, i); if (i % 15 === 9) o.tap('w'); } };
  for (const [name, each] of Object.entries(ways)) { const { air, all, glass } = played(each); assert.ok(all > 60 && air < .22 * all && glass > .15 * all, `${name}: ${air} volleyed and ${glass} off the back wall, of ${all}`); }
  const asked = played((o, i) => { once(o, i); if (i === 24) o.tap('e'); });
  assert.ok(asked.air > .5 * asked.all, 'asked for: ' + asked.air + ' of ' + asked.all);
});

test('E volleys the ball, by a fresh press after the shot is picked, and walking never does nor undoes it', () => {
  // A drive .36 m from the wall at the T, the shot picked early. `keys` go down in turn, one frame apart.
  const played = (keys, x = .36, seed = 902) => {
    const o = match(seed), g = o.rally(3, false), s = o.s, seen = new Set(), sounds = [];
    s.audio = new Proxy({}, { get: (t, k) => () => { sounds.push(k); } });
    const base = api.playerShot('Drive', [x, .9, 3], 0, 0, .4), f = Object.assign(api.flight([x, .9, 3], [0, base.launch[1], base.launch[2]]), { name: 'Drive' });
    Object.assign(g, { shot: f, time: .02, impact: 0, yours: false, pick: null, preview: null, whiff: 0, knock: 0, wait: 1, at: 0, cut: 0, snug: 0, late: 0, may: 1, easy: 0, glass: null, random: () => .5, target: f.floor, base: f.floor, blocked: 0 });
    Object.assign(g.you, { p: [1.6, 0, 4.4], vx: 0, vz: 0, legs: 1 });
    Object.assign(g.foe, { p: [4.6, 0, 3], vx: 0, vz: 0 });
    s.next = null;
    for (const key of keys) { o.press(key); o.step(); }
    let time = g.time;
    while (g.shot === f && !g.pause && !g.whiff) { time = g.time; seen.add(api.cue(s, false)); o.step(); }
    return { air: time < f.floor.t - .02, met: g.shot !== f || !!g.whiff, seen: [...seen].join(' / '), sounds, g };
  };
  for (const keys of ['j', 'js', 'wj', 'jw', 'jsw', 'jww', 'jwaw']) { const r = played(keys); assert.ok(r.met && !r.air, keys + ' ' + r.seen); }
  // Walking back does not call it off either.
  for (const keys of ['je', 'jse', 'jwe', 'jes', 'jewsad']) { const r = played(keys); assert.ok(r.met && r.air, keys + ' ' + r.seen); }
  // From before the pick it is spent: the plain choice stands.
  assert.ok(!played('ej').air);
  assert.match(played('js', 1.4).seen, /Letting it bounce · Press E to volley/);
  assert.match(played('je', .2).seen, /Too tight to volley/);
  assert.match(played('je', 1.4).seen, /Volleying it/);
  assert.ok(![...'ws'].some(k => new RegExp('\\b' + k + ' ', 'i').test(played('je').seen + played('j').seen)), 'no line names W or S');
  // An easy ball is yours to leave, or to take early.
  assert.ok(!played('jsw', 1.4).air && played('je', 1.4).air);
  // Swung at too tight in the air, the wall is heard and the air is not.
  const { g, sounds } = played('je', .2);
  assert.ok(g.whiff || g.knock);
  assert.ok(sounds.includes('knock') && !sounds.includes('miss'), sounds.join());
});

// The owner, 26 Dec 2026: "by default, let and strokes should always be able to be reviewed".
test('every stroke to the bot and every let can be reviewed, and a call that stands says why in full', () => {
  const words = [];
  // The bot held up for long, held up a little, and wrong-footed; then you, crowded or in its line, where no swing came or one did.
  for (const [yours, held, own] of [[true, .6, 1], [true, .4, 1], [false, .4, 0]]) words.push(twoBounces(902, yours, held, 1.7, null, own));
  for (const [away, along] of [[.5, 0], [.8, 0], [.1, 1.2]]) {
    const o = match(904), g = o.rally(3, true);
    for (let i = 0; i < 900 && !g.pause && g.yours; i++) {
      const [x, , z] = g.ball;
      g.you.p = [x + (x < 3.2 ? away : -away), 0, z + along];
      g.you.vx = g.you.vz = 0;
      o.step();
    }
    words.push(o);
  }
  for (const { s, step, tap, reel } of words) {
    const g = s.game, call = g.called[0];
    assert.ok(call === 'Let' || call === 'Stroke' && !g.called[1], call);
    step(30);
    s.claim = null;
    const left = g.reviews[0];
    tap('v');
    assert.ok(s.reel && !s.reel.bot, call + ': V has it looked at');
    const why = s.reel.parts[2].board[3];
    assert.match(why, /^(You|The bot)\S*( \S+)+\|\S+( \S+)+$/, 'two lines of words');
    assert.ok(!/undefined|NaN/.test(why), why);
    const { turned } = s.reel;
    reel();
    assert.equal(g.reviews[0], left - !turned);
  }
});

// The owner, 26 Dec 2026: the judge "need not always get it correct ... give it to the judge every point with a standard deviation".
test('the judge on court is wrong only near a line of the table, as often for one player as for the other, and a review puts that right', () => {
  const { LAW, judged, eye } = api, k = { mine: true, swing: 1, near: .5, line: 9, held: 0, spare: 0, effort: 0, base: [false, 'Two bounces'] };
  const says = more => judged({ ...k, ...more })[1], way = { swing: 0, spare: .5 };
  // The table: a stroke within so many metres, or after so many seconds, for a player moving clear, standing and moving in.
  for (const [i, effort] of [1, 0, -1].entries()) {
    assert.deepEqual([-.01, .01].map(d => says({ near: LAW.swing[i] + d, effort })), ['Stroke', 'Let']);
    assert.deepEqual([-.01, .01].map(d => says({ ...way, held: LAW.held[i] + d, effort })), ['Let', 'Stroke']);
  }
  assert.deepEqual([says({ near: 1.2, line: .4, effort: 2 }), says({ near: 1.2, line: .5 }), says({ ...way, held: .1 }), says({ ...way, held: .4, spare: -.1 })], ['Stroke', 'Let', 'Two bounces', 'Two bounces']);
  // Amber under the guide is let off as if moving clear.
  assert.equal(says({ ...way, held: .6, guided: true }), 'Let');
  Object.assign(api.EYE, SIGHT);
  let peek = 1;
  const g = { peek: () => (peek = peek * 16807 % 2147483647) / 2147483647, random: () => assert.fail('it draws nothing from the match') };
  const wrong = more => { let n = 0; for (let i = 0; i < 4000; i++) n += judged(eye(g, { ...k, ...more }))[1] !== says(more); return n / 4000; };
  // More than two deviations from every line: never wrong. On a line: half the time. Either side of it: alike.
  for (const clear of [{ near: .5 }, { near: .95 }, { ...way, held: .3 }, { ...way, held: .8 }, { ...way, held: .05 }]) assert.equal(wrong(clear), 0, JSON.stringify(clear));
  const [under, on, over] = [-.04, 0, .04].map(d => wrong({ near: LAW.swing[1] + d }));
  assert.ok(abs(on - .5) < .04 && under > .2 && under < .4 && abs(under - over) < .04, [under, on, over].join());
  for (const key in SIGHT) api.EYE[key] = 0;
  function abs(n) { return Math.abs(n); }
});

test('a good lob passes over the T too high to volley and is let go; a rushed one can be punished', () => {
  // How high it is at the back of the service boxes: nobody volleys a lob behind them, and nobody reaches 2.2 m.
  const over = (z, hand, edge) => { const f = api.playerShot('Lob', Object.assign([.9, .4, z], { hand }), -1, edge, .2); assert.ok(!f.fault); return f.path.find(e => e.t > f.wall.t && e.p[2] <= api.COURT.short - api.COURT.box).p[1]; };
  for (const z of [5, 6, 7, 7.8]) { assert.ok(over(z, .8, 0) > 2.2, z + ' ' + over(z, .8, 0)); assert.ok(over(z, 0, 1) < 1.9, z + ' ' + over(z, 0, 1)); }
  // From the T with E asked for: he says why, waits, and plays it after the bounce.
  let let_ = 0;
  for (let seed = 905; seed < 911; seed++) {
    const o = match(seed), g = o.rally(3, true), f = api.playerShot('Lob', Object.assign([.9, .4, 7], { hand: .8 }), -1, 0, .2);
    Object.assign(g, { shot: f, yours: false, time: f.wall.t, ball: [...f.wall.p], impact: 9, target: f.floor, base: f.floor, pick: 'Drive', at: 0, react: .3, wait: 0, cut: 0, preview: null, glass: null, whiff: null, meets: null, snug: 0, hug: 0, late: 0, dying: 0, blocked: 0 });
    Object.assign(g.you, { p: [3.2, 0, 4.26], vx: 0, vz: 0, legs: 1 });
    Object.assign(g.foe, { p: [3.6, 0, 6.5], vx: 0, vz: 0 });
    o.tap('e');
    let said = 0, met = 0;
    while (g.shot === f && !g.pause) { met = g.time; o.step(); said ||= /^Too high to volley/.test(api.cue(o.s, false)); }
    assert.ok(said, 'why he waits');
    assert.ok(met > f.floor.t, 'volleyed');
    let_ += g.shot !== f;
  }
  assert.ok(let_ > 3, 'came back ' + let_ + ' of 6');
});

test('in the back corner the room behind the ball decides: a drive, a boast, or only the back wall', () => {
  const g = { yours: false, rank: 1, ease: 1, shot: { path: [], floor: { t: 0 }, end: 9, fault: 'x' } }, a = { p: [1, 0, .6], hand: .1, legs: 1 };
  const at = (z, extra) => { const p = api.gauge({ ...g, ...extra }, [.8, .4, z], 1, a); return [p.jam, p.stuck]; };
  assert.deepEqual(at(.5), [0, 0]);
  const [jam, stuck] = at(.22);
  assert.ok(jam > .5 && stuck < .2, jam + ' ' + stuck);
  assert.ok(at(.08)[1] > .9);
  // Not in the warm-up, and not for a volley.
  assert.deepEqual(at(.08, { warmup: {} }), [0, 0]);
  assert.deepEqual(at(.08, { shot: { ...g.shot, floor: { t: 2 } } }), [0, 0]);
  // The line under the court names the shot that is on, until it is the one picked.
  const o = match(906), m = o.rally(3, false), say = (pick, jam, stuck, only = false, told = null) => { Object.assign(m, { pick, told, tip: null, time: m.shot.floor.t + .1, glass: { f: m.shot, on: true, only }, late: 0, snug: 0, hard: 0, dying: 0, preview: { pick, contact: { t: 9, p: Object.assign([.8, .4, .2], { jam, stuck }) } } }); api.counsel(m); return api.cue(o.s, false); };
  assert.equal(say('Drive', .9, .1), 'Too deep · U boasts it out');
  assert.equal(say('Drive', 1, .9), 'Too deep · O hits the back wall');
  assert.doesNotMatch(say('Boast', .9, .1), /^Too deep/);
  assert.doesNotMatch(say('Drive', .2, 0), /^Too deep/);
  // Held once it is given: from the boast to the back wall once, and never back.
  say('Drive', .9, .1);
  assert.equal(say('Drive', .6, 0, false, m.told), 'Too deep · U boasts it out');
  // O is all there is, but no longer has the time to be read and pressed: its key stays lit and nothing is said.
  assert.equal(say('Drive', .9, .1, true, m.told), '');
  assert.equal(m.told.to, 'Back wall boast');
  assert.equal(say('Drive', .9, .1, false, m.told), '');
  // The boast that was in time after all: nothing more is said, and O that is off is not named.
  assert.doesNotMatch(say('Boast', .9, .1, false, m.told), /back wall|boasts/);
  m.glass.on = false;
  m.pick = null;
  assert.doesNotMatch(api.cue(o.s, false), /\bO\b/);
});

test('after a boast from the back the bot follows you up to cover the drop, sooner at Pro than at Club, and not after a drive', () => {
  const ball = [5.2, .3, 8.2], you = { p: [3.4, 0, 5] }, bot = { p: [2, 0, 2.5] };
  const sent = (rank, time, name = 'Boast', from = 1.7) => api.recover({ yours: false, rank, time, edge: 0, clear: [2, 0, 3.2], shot: { name, path: [{ p: [1, .5, from] }] } }, you, bot, ball);
  for (const rank of [0, 1, 2, 3]) {
    const [x, , z] = sent(rank, .5);
    assert.ok(z > 4.8 && z < 5.6 && x > 3.2 && x < 3.8, `rank ${rank}: ${x}, ${z}`);
    assert.ok(sent(rank, .03)[2] < 4.3, 'he first gets over his shot');
    assert.ok(sent(rank, .5, 'Drive')[2] < 4.8, 'a drive sends him to the T');
    assert.ok(sent(rank, .5, 'Boast', 6)[2] < 4.8, 'so does a boast from the front');
  }
  assert.ok(sent(0, .28)[2] > 4.8 && sent(2, .28)[2] < 4.3);
});

test('after a short ball the bot steps off your line sideways, not back along it', () => {
  for (const side of [-1, 1]) {
    const at = x => 3.2 + side * x, you = { p: [3.2, 0, 4] }, bot = { p: [at(.75), 0, 6.6] }, to = [at(1.5), 0, 8];
    const g = { time: .3, yours: false, shot: { end: 2, dead: 3, floor: { t: .8, p: [at(2.3), .02, 8.4] }, path: [{ t: .9, p: [at(2.3), .1, 8.4] }] } };
    const spot = api.stepOff(g, bot, you, [3.2, 0, 4.3], to), x = to[0] - you.p[0], z = to[2] - you.p[2], d = Math.hypot(x, z), go = [spot[0] - bot.p[0], spot[2] - bot.p[2]];
    assert.ok(Math.abs(go[0] * z - go[1] * x) / d > 1, 'off the line');
    assert.ok(Math.abs(go[0] * x + go[1] * z) / d < .8, 'and not along it');
    const clear = { p: [at(-2), 0, 6.6] }, T = [3.2, 0, 4.3];
    assert.equal(api.stepOff({ ...g, yield: undefined }, clear, you, T, to), T);
  }
});

test('a let refused says why: even a clear run would not have got there, whoever was held up', () => {
  for (const yours of [false, true]) {
    const { s } = twoBounces(3, yours, .4, 3, g => { g.able = false; });
    assert.equal(s.game.called[0], 'Two bounces');
    assert.equal(s.game.called[2], 'No let · Even with a clear run|' + (yours ? 'the bot' : 'you') + ' could not have reached it');
  }
});

// The owner, 26 Dec 2026: "is this official squash rule? because i was held up, tats why i was far". Rule 8.6.2 asks what he would have done without the hold-up.
test('a let after a hold-up goes by where a clear run would have got to, never by how far away he ended', () => {
  const { LAW, because } = api, last = g => g.spare;
  for (const yours of [false, true]) {
    // Both end 3 m from the ball, held up .4 s. The clear run gets there in one and is .6 m short in the other.
    for (const [spare, call] of [[.3, 'Let'], [.01, 'Let'], [LAW.doubt - .6, 'Two bounces']]) {
      const o = match(3);
      o.rally(3, yours);
      stage(o, yours, .4, 3);
      Object.assign(o.s.game, { spare, could: +(spare > 0) });
      o.step();
      assert.equal(o.s.game.called[0], call, yours + ' ' + spare);
      assert.equal(last(o.s.game), spare);
    }
  }
  const k = { mine: true, held: .4, near: 9, far: 3, could: 0, spare: LAW.doubt - .6, effort: 0, line: 9 }, says = more => because({ ...k, ...more }, 'Two bounces', false);
  assert.equal(says({}), 'With a clear run you would still|have been 0.6 m short of the ball');
  assert.equal(says({ far: 5 }), says({}));
  assert.equal(says({ mine: false }), 'With a clear run the bot would still|have been 0.6 m short of the ball');
  assert.equal(says({ spare: -8 }), 'Even with a clear run|the ball was out of your reach');
  assert.equal(says({ spare: -9 }), 'You were not going for the ball|when the bot was in the way');
});

test('steering to the ball with the bot in the way counts as going for it before a shot is picked, steering away does not', () => {
  for (const [toward, d] of [[true, 2.2], [true, 4], [false, 2.2]]) {
    const o = match(3), g = o.rally(3, false), f = g.shot, end = f.path[f.path.length - 1].p, to = d > 3 ? end : g.target?.p || end;
    Object.assign(g, { pick: null, blocked: 0, spare: -9, could: 0, free: 0, went: 0 });
    f.dead = undefined;
    // Level with the ball and this far across the court from it, the bot against him on the side he steers to. The far one has half a second left.
    if (d > 3) g.time = f.end - .5;
    const side = to[0] < 3.2 ? -1 : 1, at = [to[0] - side * d, 0, to[2]], way = toward ? side : -side;
    o.press(way > 0 ? 'd' : 'a');
    for (let i = 0; i < 300 && !g.pause; i++) {
      Object.assign(g.you, { p: [...at], vx: 0, vz: 0 });
      Object.assign(g.foe, { p: [at[0] + way * .5, 0, at[2]], vx: 0, vz: 0 });
      o.step();
    }
    assert.ok(g.blocked > .15 && !g.pick, 'held up ' + g.blocked);
    if (toward && d < 3) assert.ok(g.spare > 0 && ['Let', 'Stroke'].includes(g.called[0]), g.spare + ' ' + g.called);
    else assert.deepEqual([g.called[0], g.spare < 0, g.spare < -8.5], ['Two bounces', true, !toward]);
    if (!toward) assert.equal(g.called[2], 'No let ·|you were not going for it');
  }
});

test('the bot goes wrong when pressed and hardly ever on an easy ball, more the lower the level', () => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, wrong = (rank, legs, hand, edge) => {
    let n = 0;
    for (let i = 0; i < 1500; i++) {
      const p = Object.assign([1.3, .8, 2.4], { hand }), f = api.reply({ random, rank, ease: Math.min(rank, 2), time: 1, rally: 4, shot: { name: 'Drive', kmh: 80, floor: { t: .5 } }, you: { p: [3.2, 0, 4.26] }, foe: { p: [2, 0, 2.2], legs } }, p, edge);
      n += !!f.fault;
    }
    return n / 1500;
  };
  const easy = [0, 1, 2].map(rank => wrong(rank, 1, 1, 0)), hard = [0, 1, 2].map(rank => wrong(rank, .3, 0, .8));
  easy.forEach((n, rank) => assert.ok(n < .04, `easy at ${rank}: ${n}`));
  assert.ok(hard[0] > easy[0] && hard[1] > hard[0] && hard[2] > hard[0] && hard[2] < .4, hard.join());
});

test('a rushed full drive clips the side wall early far more often than a set one, and comes out a metre or more', () => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, C = 3.2;
  const hits = (hand, q, rank, yours = false, legs = 1) => { let n = 0, far = 0, wide = 0; for (let i = 0; i < 1000; i++) {
    const p = Object.assign([1.6, .6, 3], { hand }), f = api.playerShot('Drive', p, -1, 0, q, ...api.slip({ rally: 5, rank, yours, random }, 'Drive', p, 0, Math.min(1, q), legs));
    const h = f.hits.find(h => h.axis === 0 && h.t > f.wall?.t && h.t < f.floor?.t);
    if (!h || h.p[2] < 4.26) continue;
    n++;
    assert.ok(h.p[0] < C && f.hits.indexOf(h) > f.hits.indexOf(f.wall), 'the front wall first, then its own side wall');
    const out = Math.max(...f.path.filter(e => e.t > h.t).map(e => e.p[0]));
    far += out;
    wide += out > 1;
  } return { share: n / 1000, far: far / n, wide: wide / n }; };
  const rushed = hits(0, 1, 1), set = hits(1, .4, 1);
  assert.ok(rushed.share > .15 && rushed.share < .4 && set.share < .05, JSON.stringify([rushed, set]));
  assert.ok(rushed.far > 1 && rushed.wide > .5, JSON.stringify(rushed));
  // The bot too, and the better it is the less often. You at Club less often than at Pro.
  const bot = [2, 1, 0, 3].map(rank => hits(0, .9, rank, true).share), you = [2, 0].map(rank => hits(0, 1, rank).share);
  assert.ok(bot[0] > bot[1] && bot[1] > bot[2] && bot[2] > bot[3] && you[0] < you[1], bot + ' / ' + you);
  // Never in the warm-up, nor from a ball already on the wall: there is no angle to miss by.
  assert.ok(api.slip({ rally: 5, rank: 1, warmup: 1, random: () => .01 }, 'Drive', Object.assign([1.6, .6, 3], { hand: 0 }), 1, 1, .3)[1] > 0);
  assert.ok(api.slip({ rally: 5, rank: 1, random: () => .01 }, 'Drive', Object.assign([.12, .6, 3], { hand: 0 }), 1, 1, .3)[1] > 0);
});

test('a ball on the side wall is pushed back down it, slower and shorter, and a poor swing at it still comes out loose', () => {
  for (const x of [.08, 6.32]) for (const z of [1, 2, 5]) {
    const gap = f => 3.2 - Math.abs(f.floor.p[0] - 3.2), hit = (drift, room = x) => api.playerShot('Drive', [room, .5, z], x < 3.2 ? -1 : 1, 0, .4, 0, drift);
    const good = hit(.08), poor = hit(1.2), free = hit(.08, x < 3.2 ? .5 : 5.9);
    assert.ok(gap(good) > .15 && gap(good) < .6 && gap(poor) > .9, [gap(good), gap(poor)].join());
    assert.ok(good.kmh < free.kmh - 10 && good.floor.p[2] > free.floor.p[2] && good.floor.p[2] < 4.6 && !good.fault, [good.kmh, free.kmh, good.floor.p[2], free.floor.p[2]].join());
  }
});
