/* The hidden squash game. The field supplies its lines, its amber ball and the clock.
   Court coordinates: x across, y up, z from the glass towards the front wall.
   See docs/contracts/home.md for sources, approximations and controls. */
window.heroPictures.projects = function (HERO) {
  'use strict';
  const { AMBER, COURT, PALE, RAD, SCENES, TAU, clamp, court, cx: c, ease, mix, smooth, trace } = HERO;
  const { min, max, abs, hypot, sqrt, exp, sin, cos } = Math;
  const { width: W, length: L, rear, front, tin, service, short } = COURT;
  const C = W / 2, T = [C, .85, short], R = .02, G = 9.81;
  const limit = (n, lo, hi) => min(hi, max(lo, n));
  const between = (a, b, u) => a.map((x, i) => mix(x, b[i], u));
  const distance = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);

  // A warm double yellow dot. Approximate the fall in normal restitution with
  // speed, anchored at the WSF drop test and the high-speed camera measurements.
  const drag = .5 * 1.2 * .47 * Math.PI * R * R / .024;
  const restitution = speed => .18 + .44 / (1 + (speed / 19) ** 1.55);

  // Spin is radius times angular velocity. Limit grip by both sliding friction
  // and the impulse that would stop slip at the contact patch (I = .6 m r²).
  function rebound(v, spin, axis, sign) {
    const i = (axis + 1) % 3, j = (axis + 2) % 3;
    const a = v[i] - sign * spin[j], b = v[j] + sign * spin[i];
    const speed = abs(v[axis]), e = restitution(speed);
    const grip = min(.375, (axis === 1 ? .32 : .23) * speed * (1 + e) / (hypot(a, b) || 1));
    v[axis] *= -e;
    v[i] -= grip * a;
    v[j] -= grip * b;
    spin[i] -= sign * grip * b / .6;
    spin[j] += sign * grip * a / .6;
  }

  // Advance at up to 1/100 s per step. Resolve the time of contact *inside*
  // the step, so a fast shot cannot cut a corner or skip the tin at low fps.
  const low = [R, R, R], high = [W - R, 5.64 - R, L - R];
  function flight(origin, launch, slice = 0, serve = false) {
    const v = launch.slice(), spin = [slice, 0, 0], path = [], hits = [];
    let p = origin, t = 0, wall, floor, fault;
    path.push({ p, t });
    while (t < 4 && hits.length < 16) {
      const k = drag * hypot(...v), a = [-k * v[0], -G - k * v[1], -k * v[2]];
      let dt = .01, axis = -1, sign;
      for (let i = 0; i < 3; i++) {
        const end = p[i] + (v[i] + a[i] * dt / 2) * dt;
        if (end > low[i] && end < high[i]) continue;
        const n = end <= low[i] ? 1 : -1, d = n * (p[i] - (n > 0 ? low[i] : high[i]));
        const approach = -n * v[i], root = sqrt(max(0, approach ** 2 - 2 * n * a[i] * d));
        dt = limit(approach + root > 1e-9 ? 2 * d / (approach + root) : 2 * v[i] / -a[i], 0, dt);
        axis = i;
        sign = n;
      }
      p = p.map((x, i) => x + dt * (v[i] + .5 * a[i] * dt));
      for (let i = 0; i < 3; i++) v[i] += a[i] * dt;
      t += dt;
      const sample = { t, p };
      path.push(sample);
      if (axis < 0) continue;
      p[axis] = sign > 0 ? low[axis] : high[axis];
      const [x, y, z] = p;
      sample.axis = axis;
      hits.push(sample);
      if (axis === 1 && sign > 0) {
        if (!wall) fault = 'Down';
        else if (floor) break;
        else if (serve && (z >= short || (origin[0] - C) * (x - C) >= 0 || abs(x - C) <= .025)) fault = 'Fault';
        floor = sample;
      } else if (axis === 1 || y >= (axis === 0 ? mix(rear, front, z / L) : sign > 0 ? rear : front)) {
        fault = 'Out';
      } else if (axis === 2 && sign < 0) {
        if (y <= tin) fault = 'Tin';
        else if (serve && !wall && (y <= service + .05 || x <= R || x >= W - R)) fault = 'Fault';
        wall = wall || sample;
      } else if (serve && !wall) fault = 'Fault';
      if (fault) break;
      rebound(v, spin, axis, sign);
    }
    return { path, hits, wall, floor, fault, end: t };
  }

  function place(shot, t) {
    const path = shot.path;
    if (t <= 0) return path[0].p;
    if (t >= shot.end) return path[path.length - 1].p;
    let a = 0, b = path.length - 1;
    while (b > a + 1) {
      const i = (a + b) >> 1;
      if (path[i].t <= t) a = i;
      else b = i;
    }
    return between(path[a].p, path[b].p, (t - path[a].t) / (path[b].t - path[a].t));
  }

  // Each gesture chooses one launch, never a sequence of forced waypoints.
  // Forward speed (m/s), intended height, cut (m/s at the surface).
  const shots = {
    Serve: () => [16.8, 3.02, 0],
    Volley: q => [19 + 8 * q, 1.4 - .32 * q, 0],
    Kill: q => [23 + 8 * q, .69 - .08 * q, 1.8],
    Drop: () => [8, .72, 2],
    Lob: () => [11, 3.85, .6],
    Boast: () => [16, 1, 0]
  };
  function strike(name, p, x, q = .5, edge = 0) {
    const d = max(.05, L - R - p[2]);
    if (name === 'Drive' || name === 'Crosscourt') {
      // Aim behind the service box. Estimate the two flight times either
      // side of front-wall contact, allowing for drag and sliding loss.
      // The normal collision integrator still decides every actual bounce.
      const side = name === 'Drive' ? fore(p) : -fore(p);
      const length = L - R - (3 - 1.1 * q + edge);
      const vz = min(18 + 13 * q, 6.5 * d / max(.14, .6 - p[1]));
      const dragIn = exp(-drag * d), e = restitution(vz * dragIn);
      const a = d / vz, b = length / (e * vz * dragIn);
      const loss = n => 1 + .67 * drag * n;
      // Grip removes up to 3/8 of the tangential speed at the front wall.
      const x = C + side * (C - .24 - q * .24 - edge * .65);
      const vx = (x - p[0]) * vz / (d + .625 * length / e);
      const vy = (R - p[1] + .5 * G * (a * a * loss(d) + b * b * loss(length)) + .625 * b * G * a) / (a + .625 * b * dragIn);
      return Object.assign(flight(p, [vx, min(10, vy), vz]), { name });
    }
    const [pace, height, cut] = shots[name](q);
    const bank = name === 'Boast', soft = name === 'Drop', serving = name === 'Serve';
    // Under a low ball near the front wall there is less room for a full
    // drive. Ease off to keep enough elevation to clear the board.
    let vz = soft ? 5.5 + d * .45 : name === 'Lob' ? 10 + d * .45
      : serving ? pace : min(pace, max(6, d * (name === 'Kill' ? 7.5 : 5.5) / max(.4, .86 - p[1])));
    const width = soft ? 2.4 : name === 'Kill' ? 4 : 6;
    let vx = (x - p[0]) * vz / (d + width * 1.56);
    if (bank) {
      // Close to the front, use the nearer wall if the far one would
      // require a glancing angle. Leave room for a real side-wall rebound.
      const side = (x < C ? W - p[0] : p[0]) > 1.45 * d ? fore(p) : x < C ? 1 : -1;
      const gap = side > 0 ? W - R - p[0] : p[0] - R;
      const slope = max((gap + 2.8) / (d + 1.5), gap / (.82 * d));
      vz = min(vz, 28 / slope);
      vx = side * slope * vz;
    }
    // Lower an ambitious, off-centre finish. A clean soft shot clears the tin.
    const h = height - edge * (soft || name === 'Kill' ? .29 : .08);
    const u = d / vz, time = u * (1 + .4 * drag * hypot(d, vx * u));
    let vy = (h - p[1] + G * time ** 2 / 2) / u;
    const ceiling = name === 'Lob' ? 8.8 : name === 'Kill' ? 3.5 : 5.2;
    const shoot = () => flight(p, [vx, limit(vy, -15, ceiling + G * u), vz], cut, serving);
    let f = shoot();
    if (bank && f.wall) {
      vy += (h - f.wall.p[1]) / u;
      f = shoot();
    }
    f.name = name;
    return f;
  }

  // The pointer is the racket aim. Feet move separately, including clearing
  // after striking. All collision tests below are in court space, not pixels.
  const stance = (p, side) => [limit(p[0] - side * .83, .42, W - .42), 0, limit(p[2] - .24, .4, L - .55)];
  const fore = p => p[0] < C ? -1 : 1;
  const player = p => ({ p, vx: 0, vz: 0, step: 0, hit: -4, side: fore(p), next: 9 });
  function gap(p, a, b) {
    const x = b[0] - a[0], z = b[2] - a[2];
    const u = clamp(((p[0] - a[0]) * x + (p[2] - a[2]) * z) / (x * x + z * z || 1));
    return hypot(p[0] - a[0] - x * u, p[2] - a[2] - z * u);
  }
  // Keep both the approach and the fan from the ball to the front wall free.
  function blocks(p, ball, margin = .31) {
    const u = (p[2] - ball[2]) / (L - ball[2]);
    return u > 0 && p[0] > ball[0] * (1 - u) - margin && p[0] < mix(ball[0], W, u) + margin;
  }
  function clearSpot(a, other, ball) {
    let best = Infinity, spot = T;
    for (const z of [short, short - 1.1, short + 1, other[2] - 1]) {
      for (const x of [C, C - 1.2, C + 1.2, 1, W - 1]) {
        const p = [x, 0, max(.5, z)];
        const cost = distance(p, T) + .4 * distance(a, p) + (blocks(p, ball, .63) ? 9 : 0)
          + 5 * max(0, 1.05 - gap(p, other, ball)) + 3 * max(0, 1.4 - distance(p, ball))
          + 3 * max(0, .85 - gap(other, a, p));
        if (cost < best) { best = cost; spot = p; }
      }
    }
    return spot;
  }
  // With a reachable legal return, replay a contested approach. Stop before
  // swinging if the other player prevents the swing or blocks the front wall.
  function call(p, ball, shot) {
    if (shot.fault) return '';
    if (distance(p, ball) < .72 || blocks(p, ball)) return 'Stroke';
    if (distance(p, ball) < .99) return 'Let';
    return '';
  }
  function run(o, goal, other, speed, dt) {
    const p = o.p, d = distance(p, goal), pace = min(speed, sqrt(26 * d)) / (d || 1);
    let x = (goal[0] - p[0]) * pace, z = (goal[2] - p[2]) * pace;
    // Side-step a crossing player instead of walking through them.
    const dx = p[0] - other[0], dz = p[2] - other[2], close = hypot(dx, dz);
    if (close < 1.3 && dx * x + dz * z < 0) {
      const side = dx * z > dz * x ? 1 : -1;
      x += side * dz * (1.3 - close) * 4;
      z -= side * dx * (1.3 - close) * 4;
    }
    const k = min(1, 16 * dt / (hypot(x - o.vx, z - o.vz) || 1));
    o.vx = mix(o.vx, x, k);
    o.vz = mix(o.vz, z, k);
    const step = dt * min(1, speed / (hypot(o.vx, o.vz) || 1));
    const to = [limit(p[0] + step * o.vx, .28, W - .28), 0, limit(p[2] + step * o.vz, .28, L - .28)];
    const sep = distance(to, other);
    const obstructed = sep < .78 && sep < close;
    if (obstructed) {
      const turn = dx * z > dz * x ? .9 : -.9;
      const angle = Math.atan2(to[2] - other[2], to[0] - other[0]) + turn * dt;
      to[0] = other[0] + .78 * cos(angle);
      to[2] = other[2] + .78 * sin(angle);
      if (to[0] < .2 || to[0] > W - .2 || to[2] < .2 || to[2] > L - .2) return false;
    }
    o.step += distance(p, to) * 3.1;
    o.p = to;
    return !obstructed;
  }

  // Keep flicks that start and end between animation frames. A sample at
  // rest still ages the gesture out, even if there is no new mouse event.
  function move(s, point, time) {
    const g = s.game;
    if (!g) return;
    const last = g.path[g.path.length - 1];
    if (last && time - last[2] < 2) g.path.pop();
    g.path.push([...point, time]);
    while (g.path[0][2] < time - 100) g.path.shift();
  }
  // Fit the last 100 ms, in picture radii per second.
  function gesture(g, r) {
    const l = g.path, n = l.length, m = [0, 1, 2].map(i => l.reduce((a, p) => a + p[i], 0) / n);
    let a = 0, b = 0, d = 0;
    for (const p of l) {
      const u = (p[2] - m[2]) / 1000;
      a += u * (p[0] - m[0]); b -= u * (p[1] - m[1]); d += u * u;
    }
    return n > 2 && d ? [a / d / r, b / d / r] : [0, 0];
  }
  // Keep the last purposeful swing until the feet catch up. A slowing
  // follow-through or a few pixels of adjustment must not change its type.
  function prepare(g, hand, r, onRing) {
    const speed = hypot(...hand), last = g.swing;
    g.heldAt = onRing ? (g.heldAt ?? g.w) : null;
    const p = g.path[0], travel = p && max(abs(g.mouse[0] - p[0]), abs(g.mouse[1] - p[1]));
    if (speed > .55 && travel > max(4, r * .04)) {
      const fresh = !last || g.w - last.at > .105 || speed >= last.speed
        || (hand[0] * last.hand[0] + hand[1] * last.hand[1]) < .77 * speed * last.speed;
      if (fresh) g.swing = { hand, speed, at: g.w };
      else last.at = g.w;
    }
    if (g.swing && (g.w - g.swing.at < .48 || !onRing && (g.charge != null || g.power != null))) return g.swing.hand;
    // Settle into length from the back. Take a soft ball short up front.
    return onRing && g.target?.p[2] > short && g.w - g.heldAt > .5 ? [0, 0] : [0, 2.25];
  }
  function choice([w, up], p, early) {
    const wide = abs(w);
    if (early) return 'Volley';
    if (wide > 3 && wide > 1.4 * abs(up)) return 'Boast';
    if (up < -.55 && -up > wide * .85) return 'Lob';
    if (wide > .55 && wide > .45 * up) return 'Crosscourt';
    if (up > 2.8 && p[2] > 3.8) return 'Kill';
    return !up && !w ? 'Drop' : 'Drive';
  }
  function mine(hand, p, early, edge, power = 0) {
    const [w, up] = hand, side = w < 0 ? -1 : 1, name = choice(hand, p, early);
    const x = name === 'Boast' ? C - side * 2.6 : p[0] + fore(p) * .45 + w * .26;
    return strike(name, p, limit(x, .17, W - .17), mix(clamp((up - .55) / 3.2), 1, power || 0), edge);
  }
  // A reachable early interception beats the bounce. If stretched, chase
  // through the first bounce, including returns off the glass.
  function plan(g) {
    const f = g.shot, start = g.foe.p;
    let best = Infinity, target;
    for (const b of f.path) {
      if (b.t < f.wall.t + .13 || b.p[1] > 1.93 || b.t >= f.end - .02 || b.p[2] > L - .45) continue;
      const air = b.t < f.floor.t, cost = distance(start, stance(b.p, fore(b.p))) / g.speed + .32 - b.t;
      if (air && (g.hits < 2 || cost > -.11 || b.p[1] < .45)) continue;
      if (cost < best) { best = cost; target = b; }
      if (cost < -.04 && b.p[1] > .14) break;
    }
    return target || f.floor;
  }
  function reply(g, p) {
    // Build length along the same wall, particularly from the back left.
    // A loose ball or an early volley gives a chance to take it short.
    const deep = p[2] < short, left = p[0] < C, roll = g.random();
    const volley = g.time < g.shot.floor.t;
    const name = roll < (deep ? left ? .7 : .56 : .32) ? 'Drive'
      : roll < (deep ? .85 : .58) ? 'Crosscourt'
      : volley && roll < .72 ? 'Volley' : distance(g.foe.p, p) > 1.2 ? 'Lob'
      : deep ? 'Boast' : g.you.p[2] >= short + .55 ? 'Lob' : roll < .8 ? 'Drop' : 'Kill';
    const q = .22 + .65 * g.random(), x = C - fore(g.you.p) * 2.5;
    const s = strike(name, p, x, q);
    return s.fault ? strike('Drive', p, x, q) : s;
  }

  // Focused mode keeps the same aim, contact window and shot selection.
  // Keyboard movement is expressed in court radii per second.
  function keyboard(full, canvas) {
    const { s, d, keys } = full;
    d.onkeydown = d.onkeyup = e => {
      const key = e.key.toLowerCase(), down = e.type === 'keydown';
      if (e.target !== canvas || down && (e.altKey || e.ctrlKey || e.metaKey)) return;
      if (key === 'shift') { full.fast = down; return; }
      if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd', ' '].includes(key)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (down) { s.waiting = s.away = false; s.idle = 0; }
      if (key === ' ') power(s, down);
      else if (down) { keys.add(key); full.fast = e.shiftKey; steer(full, 15); }
      else keys.delete(key);
    };
  }
  function power(s, down) {
    const g = s.game;
    if (!g || g.yours || g.pause || s.away) return;
    if (down) {
      // Allow a fresh direction when charging from rest.
      if (g.swing && g.w - g.swing.at >= .48) g.swing = null;
      g.charge = g.w;
    } else if (g.charge != null) {
      g.power = clamp((g.w - g.charge) / .6);
      g.charge = null;
    }
  }
  function steer(full, ms) {
    const { s, keys } = full;
    if (!keys.size || s.away) return;
    const has = (a, b) => +(keys.has(a) || keys.has(b));
    const dx = has('arrowright', 'd') - has('arrowleft', 'a'), dy = has('arrowdown', 's') - has('arrowup', 'w');
    const k = ms * (full.fast ? .0045 : .00165) / (hypot(dx, dy) || 1);
    s.mouse = [dx, dy].map((v, i) => {
      const a = i ? s.y : s.x;
      return a + limit(s.mouse[i] - a + v * k * s.r, -s.r, s.r);
    });
    s.idle = 0;
  }

  let best = 0;
  // Stable totals and a separate call. No layout reads during a rally.
  function say(s, text, decision = false) {
    const tag = s.tag, small = tag.querySelector('small'), g = s.game;
    if (!text) {
      if (s.said) small.textContent = s.said;
      tag.classList.remove('is-playing');
      delete tag.dataset.call;
      delete tag.dataset.decision;
      return;
    }
    if (!s.said) { s.said = small.textContent; tag.style.width = s.box.w + 'px'; }
    tag.classList.add('is-playing');
    if (!small.firstElementChild) small.innerHTML = '<span class="court-score"></span><span class="court-rally"></span><span class="court-bot"></span>';
    const stats = ['You ' + g.points, 'Rally ' + (g.rally || 0), s.match ? 'Bot ' + g.bot : 'Best ' + best];
    stats.forEach((label, i) => {
      if (small.children[i].textContent !== label) small.children[i].textContent = label;
    });
    tag.dataset.call = text;
    tag.toggleAttribute('data-decision', decision);
    if (s.note) {
      const high = max(g.points, g.bot);
      const stage = high < 10 ? 'Game to 11' : g.points === g.bot ? 'Win by two'
        : 'Game ball for ' + (g.points > g.bot ? 'you' : 'bot');
      s.note.textContent = g.over ? 'Game over' : stage + (g.server ? ' · You serve' : ' · Bot serves');
      if (decision) s.status.textContent = text + '. ' + stats[0] + ', ' + stats[2];
    }
  }
  const startBall = side => [C + side * 2.1, 1.15, 3.35];
  const serviceStance = side => [C + side * 1.62, 0, 3.12];
  function fresh(s, t, side) {
    let seed = 1731;
    const ball = startBall(side);
    return { t, t0: s.t0, w: 0, time: 0, ball, side, points: 0, bot: 0, hits: 0, gone: 0, path: [],
      you: player([C - side * .85, 0, 3.6]), foe: player(serviceStance(side)),
      random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  }
  function game(s, t) {
    const P = court(s), r = s.r, raw = s.mouse || [s.x, s.y];
    const roof = P(0, front, L), glass = P(0, rear, 0);
    const width = s.x - mix(roof[0], glass[0], clamp((raw[1] - roof[1]) / (glass[1] - roof[1])));
    const mouse = [limit(raw[0], s.x - width, s.x + width), limit(raw[1], roof[1], P(0, 0, 0)[1])];
    const inside = s.held && hypot(raw[0] - mouse[0], raw[1] - mouse[1]) < 10;
    if (!s.game || s.game.t0 !== s.t0 && s.k < .08) s.game = fresh(s, t, mouse[0] < s.x ? 1 : -1);
    const g = s.game, dt = limit((t - g.t) / 1000, 0, .08), { you, foe } = g;
    if (!dt && g.spot) return g;
    g.dt = dt;
    g.t = t;
    g.t0 = s.t0;
    if (s.match && g.over) {
      g.w = min(g.pause + .4, g.w + dt);
      g.dt = 0;
      return g;
    }
    if (s.away && g.active) {
      if (!g.away) {
        g.away = /^(Power|Release)/.test(s.tag.dataset.call) ? 'Meet the ring' : s.tag.dataset.call;
        say(s, s.waiting ? 'Move or press Space to play' : 'Paused · Move back to play');
        g.swing = g.heldAt = null;
        g.path.length = 0;
      }
      g.dt = 0;
      return g;
    }
    if (g.away) { say(s, g.away, !!g.pause); g.away = ''; }
    g.mouse = mouse;
    const over = inside || s.held && g.active;
    move(s, raw, t);
    const hand = gesture(g, r), y = limit(P.depth(mouse[1], .45), .45, 9.2);
    const cursor = [limit(C + (mouse[0] - s.x) / P.scale(y), .15, W - .15), .45, y];
    const score = word => say(s, word, !!g.pause);
    const send = (shot, yours) => {
      const hitter = yours ? you : foe, receiver = yours ? foe : you;
      hitter.hit = g.w;
      hitter.contact = g.ball;
      hitter.side = fore(g.ball);
      g.previous = shot.name !== 'Serve' && { shot: g.shot, time: g.time };
      g.shot = shot;
      g.swing = g.heldAt = g.charge = g.power = g.cue = null;
      g.path.length = 0;
      move(s, raw, t);
      g.rally = shot.name === 'Serve' ? 1 : g.rally + 1;
      g.time = 0;
      g.yours = yours;
      g.blocked = 0;
      // Fatigue slows a long chase. The bot can anticipate a repeated drop.
      if (yours || shot.name === 'Serve') g.drops = shot.name === 'Drop' ? g.drops + 1 : 0;
      g.speed = max(2.6, 3.75 - .1 * g.hits) + (g.drops > 1 ? .5 : 0);
      g.delay = g.drops > 1 ? .11 : shot.name === 'Drop' ? .18 : shot.name === 'Drive' ? .34 : .27;
      g.target = shot.fault ? null : yours ? plan(g) : shot.floor;
      const meeting = g.target && (yours ? g.target.p : place(shot, g.target.t + .07));
      g.clear = meeting ? clearSpot(hitter.p, receiver.p, meeting) : T;

      if (g.active) score(shot.name === 'Serve' ? yours ? 'Your serve' : 'Meet the ring' : (yours ? 'You' : 'Bot') + ' · ' + shot.name);
    };
    const finish = (won, reason) => {
      g.pause = g.w;
      g.let = reason === 'Let';
      if (!g.active) return;
      if (g.let) { score('Let · No point, replay'); return; }
      if (won) g.points++;
      else g.bot++;
      g.side = won === g.server ? -g.side : fore(won ? you.p : foe.p);
      g.server = won;
      // In the dialog every rally counts. The small hover game is still a run.
      if (s.match) {
        if (max(g.points, g.bot) >= 11 && abs(g.points - g.bot) >= 2) {
          g.over = true;
          score(reason + (won ? ' · You win' : ' · Bot wins'));
          if (s.help) s.help.replaceChildren(s.again);
          return;
        }
      } else {
        best = max(best, g.points);
        g.over = !won;
      }
      score(reason + (won ? ' · You +1' : ' · Bot +1'));
    };
    const serve = () => {
      g.ball = startBall(g.side);
      if (s.match) g.hits = 0;
      const width = g.server ? 2.5 : !s.match ? .64 + 1.95 * clamp(abs(cursor[0] - C) / 2.5)
        : g.bot ? 1.2 + 1.35 * g.random() : .64;
      send(strike('Serve', g.ball, C - g.side * width), !!g.server);
    };
    if (!over && g.active) { g.active = false; say(s); }
    if (s.held && (!over || g.over)) s.link.style.cursor = '';
    if (s.k < .95 && !g.shot) { g.spot = P(...g.ball); return g; }
    g.w += dt;
    if (g.over && g.active) {
      if (g.w - g.pause > 2.35 && s.idle < .15) {
        s.game = null;
        return game(s, t);
      }
      if (g.w - g.pause > 2.35 && !g.ended) { g.ended = true; score('Game over · Move to play'); }
      s.idle = 9;
    } else if (!g.shot || g.pause) {
      const wait = g.pause ? g.w - g.pause : 0;
      if (over && !g.active) { g.active = true; g.over = false; g.server = false; g.hits = g.points = 0; }
      if (g.pause) {
        g.gone = smooth(.12, .38, wait) * (1 - smooth(.55, .85, wait));
        const ball = startBall(g.side);
        if (wait > .48) g.ball = ball;
        run(g.server ? you : foe, serviceStance(g.side), (g.server ? foe : you).p, 5.3, dt);
        run(g.server ? foe : you, [C - g.side * 1.2, 0, 3.5], (g.server ? you : foe).p, 5, dt);
      }
      if (!g.pause && s.k === 1 || wait > (g.active ? 2.45 : 1) && distance((g.server ? you : foe).p, serviceStance(g.side)) < .1) {
        g.pause = 0; g.gone = 0; serve();
      }
    } else {
      if (!g.active && over && !g.over) {
        g.active = true;
        score(g.yours ? 'Your shot' : 'Meet the ring');
      }
      const f = g.shot, a = g.yours ? foe : you, b = g.yours ? you : foe;
      const target = g.target || f.path[f.path.length - 1];
      // Follow the ball or its first landing. Only an upward push volleys it.
      const miss = p => {
        const [x, top] = P(...p), bottom = P(p[0], 0, p[2])[1];
        return hypot(x - mouse[0], max(0, top - mouse[1], mouse[1] - bottom)) / r;
      };
      const reach = g.hits ? max(.155, .265 - .008 * g.hits) : .34;
      const auto = g.yours || !g.active;
      const offset = auto ? 0 : miss(target.p), near = offset < reach;
      const swing = auto ? [0, 2] : prepare(g, hand, r, offset < .07);
      const powered = g.charge != null || g.power != null;
      const tap = g.power != null && g.power < .25 && offset < .12;
      const aimed = tap ? [0, 0] : powered && !swing[0] && !swing[1] ? [0, 2.25] : swing;
      if (!auto && !f.fault && (powered || g.time > .3 && target.t - g.time < .6)) {
        const after = g.time > target.t, ready = after ? miss(g.ball) < reach : near;
        const name = choice(aimed, after ? g.ball : target.p);
        const cue = g.charge == null ? ready ? 'Ready · ' + name : 'Meet the ring'
          : name === 'Lob' || name === 'Boast' ? 'Release · ' + name
          : 'Power ' + Math.round(10 * clamp((g.w - g.charge) / .6)) * 10 + '% · ' + name;
        // Settle for a few frames before naming a changing direction.
        if (g.cue !== cue) { g.cue = cue; g.cueAt = g.w; }
        if (s.tag.dataset.call !== cue && (powered || g.w - g.cueAt > .09)) score(cue);
      }
      // Use short substeps for moving bodies and the contact window, even
      // when a frame was delayed. The shot's clock stays in real seconds.
      for (let left = dt; left > .00001 && !g.pause && f === g.shot;) {
        const step = min(left, .012);
        left -= step;
        g.time = min(f.end, g.time + step);
        g.ball = place(f, g.time);
        const p = g.ball, air = !f.floor || g.time < f.floor.t;
        const early = !auto && air && hand[1] > 1.6 && p[1] < 1.95 && p[2] < 7.8 && g.time > f.wall?.t
          && hypot(g.mouse[0] - P(...p)[0], g.mouse[1] - P(...p)[1]) < r * reach;
        const at = auto ? target.t : target.t + .07;
        const aim = g.time > at || early ? p : target.p;
        const through = near && g.time < at + .17;
        const linedUp = auto || through || miss(aim) < reach;
        const commit = auto || linedUp && (early || at - g.time < .55);
        // A tiny movement across centre must not swap the feet by two
        // racket lengths. Follow continuously until preparing a real hit.
        const goal = commit ? stance(aim, fore(aim)) : stance(cursor, limit((cursor[0] - C) * .62, -1, 1));
        a.next = linedUp ? max(0, at - g.time) : 9;
        a.aim = aim;
        if (g.time > .08) {
          let recovery = g.clear;
          if (g.yours && g.active && g.target && g.time > .15) {
            const shift = between(g.clear, cursor, .38);
            if (gap(shift, a.p, target.p) > 1.12 && distance(shift, target.p) > 1.5 && !blocks(shift, target.p, .55)) recovery = shift;
          }
          run(b, recovery, a.p, 4.9, step);
        }
        if (!auto || g.time > g.delay) {
          const free = run(a, goal, b.p, auto ? g.speed : 5.7, step);
          if (!free && distance(a.p, goal) > .35) g.blocked += step;
          else g.blocked = max(0, g.blocked - step);
        }
        if (g.time >= f.end) {
          if (!f.fault && g.blocked > .1 && distance(a.p, p) < 2 && (auto || miss(p) < reach)) finish(false, 'Let');
          else finish(f.fault ? !g.yours : g.yours, f.fault || (g.charge != null ? 'Held too long' : 'Two bounces'));
          break;
        }
        if (f.fault || g.charge != null || (g.time < at && !early) || p[1] > 2.02 || p[2] > L - .42) continue;
        const error = auto ? 0 : min(miss(p), !air && through ? offset : 2) / reach;
        if (error > 1 || distance(a.p, p) > (auto ? 1.31 : 1.43)) continue;
        const shot = g.yours ? reply(g, p) : mine(early ? hand : aimed, p, early, smooth(.65, 1, error), g.power);
        const stop = call(b.p, p, shot);
        if (stop) finish(!g.yours, stop);
        else {
          if (!g.yours) g.hits++;
          send(shot, !g.yours);
        }
      }
    }
    if (g.active && !g.over) s.idle = 0;
    if (g.previous && g.time > .22) g.previous = null;
    g.spot = P(...g.ball);
    return g;
  }

  const mint = PALE.join(','), navy = '4,16,30';
  const ink = (colour, alpha = 1) => 'rgba(' + colour + ',' + alpha + ')';
  function line(points, colour, width) {
    if (points) trace(points);
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.stroke();
  }
  function fill(points, colour) {
    if (points) trace(points);
    c.fillStyle = colour;
    c.fill();
  }
  function fade(a, b, ...colours) {
    const g = c.createLinearGradient(...a, ...b);
    colours.forEach((col, i) => g.addColorStop(i / (colours.length - 1), col));
    return g;
  }
  function glow([x, y], w, h, col, opacity) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, ink(col, opacity));
    g.addColorStop(1, ink(col, 0));
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function oval([x, y], rx, ry, col, width) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (width) line(null, col, width);
    else fill(null, col);
  }

  // A thin band below the borrowed tin line. Everything outside the court
  // stays transparent, including the space above the sloped side lines.
  function glass(s, t) {
    const g = game(s, t), P = court(s), v = smooth(.78, 1, s.k);
    if (!v) return;
    const [x, y, z] = g.ball, back = P(C, 0, 0), wall = P(C, 0, L);
    c.save();
    c.globalAlpha = v * (1 - .64 * (s.dark || 0));
    const band = [P(0, 0, L), P(W, 0, L), P(W, tin, L), P(0, tin, L)];
    fill(band, fade(P(C, tin, L), wall, ink(mint, .26), ink(mint, .03)));
    for (const i of [0, W]) {
      c.save();
      const a = P(i, 0, L), b = P(i, 0, 0), u = P(i, rear, 0), h = P(i, front, L);
      fill([a, b, u, h], fade(a, b, ink(mint, .048), ink(mint, 0)));
      c.clip();
      glow(P(i, y, z), 36, 40, AMBER, .28 * clamp(1 - abs(i - x)));
      c.restore();
    }
    fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, L), P(0, 0, L)],
      fade(wall, back, ink(mint, 0), ink(mint, .06), ink(mint, 0)));
    c.restore();
  }

  // A rear view in court space. The stride advances by distance travelled.
  // The planted lead foot and bent knees carry the lunge. On contact the
  // racket's sweet spot, rather than the hand, meets the actual ball.
  function figure(P, g, o, v) {
    const gold = o === g.you, light = gold ? '255,197,111' : mint;
    const [x, , z] = o.p, k = P.scale(z), running = min(1, hypot(o.vx, o.vz) / 3.8);
    const age = g.w - o.hit, receive = !g.pause && (gold !== g.yours);
    const serving = g.pause && !!g.server === gold && g.w - g.pause > .45;
    const manual = gold && g.active && !g.over && !serving;
    const release = manual ? .12 : .32;
    const aim = age < release ? o.contact : serving || !g.shot ? g.ball : receive && o.aim;
    const strike = age < release ? 1 - smooth(.018, release, age) : serving ? .7
      : receive ? 1 - smooth(0, manual ? .065 : .23, o.next) : 0;
    const offset = g.mouse[0] - P(x, .9, z)[0];
    const turn = manual && age > release && strike < .2 && abs(offset) > k * .18 ? Math.sign(offset)
      : aim ? (aim[0] < x ? -1 : 1) : o.side;
    const side = o.facing = mix(o.facing ?? turn, turn, 1 - exp(-g.dt / (manual ? .035 : .07)));
    const lunge = strike * (aim ? clamp(1 - aim[1]) : 0), stride = sin(o.step) * running;
    const h = .9 - .26 * lunge - .065 * abs(stride);
    const point = (a, b, d = 0) => P(x + a * side, b, z + d);
    const hip = point(.08 * lunge, h), chest = point(.08 + .22 * lunge, h + .44 - .1 * lunge, .09);
    const head = point(.12 + .29 * lunge, h + .72 - .15 * lunge, .16);
    const edge = ink(light), shade = ink(navy, .94), fine = limit(k * .037, .78, 1.23);
    const limb = (points, width, alpha = 1) => {
      line(points, ink(light, alpha), width * k + fine * 1.6);
      line(points, shade, max(.5, width * k));
    };
    c.save();
    c.globalAlpha = v;
    c.lineCap = 'round';
    glow(P(x, 0, z), k * .87, k * .25, light, .13);
    for (const j of [-1, 1]) {
      const step = stride * j, spread = .24 + .32 * lunge + .11 * abs(step);
      const foot = P(x + j * spread + .08 * step, .045 + .16 * max(0, -step), z + .32 * step + j * side * .13 * lunge);
      const knee = P(x + j * (.22 + .25 * lunge), h * .54, z + .15 + .17 * step);
      const hem = between(hip, knee, .6);
      limb([hem, knee, foot], .078, .85);
      limb([hip, hem], .155);
      line([foot, [foot[0] + j * .13 * k, foot[1] - .025 * k]], edge, .08 * k);
    }
    const shoulder = point(.23 + .19 * lunge, h + .42 - .1 * lunge, .07);
    const free = point(-.4 - .15 * lunge, h + .19 + .1 * lunge, -.16);
    const neck = between(chest, head, .62);
    limb([chest, free, point(-.55 - .16 * lunge, h + .34, .02)], .054, .76);
    limb([chest, neck], .098);
    const at = (p, a, b) => [p[0] + a * k, p[1] + b * k];
    c.beginPath();
    c.moveTo(...at(hip, -.16, 0));
    c.quadraticCurveTo(...at(chest, -.18, .24), ...at(chest, -.25, .02));
    c.quadraticCurveTo(...at(chest, 0, -.19), ...at(chest, .25, .02));
    c.quadraticCurveTo(...at(chest, .17, .26), ...at(hip, .16, 0));
    c.quadraticCurveTo(...at(hip, 0, .05), ...at(hip, -.16, 0));
    fill(null, shade);
    fill(null, fade(chest, hip, ink(light, .25), ink(light, .025)));
    line(null, edge, fine);
    line([at(chest, -.15, .085), at(chest, 0, .12), at(chest, .15, .085)], ink(light, .7), fine);
    oval(head, .132 * k, .156 * k, shade);
    oval(head, .132 * k, .156 * k, edge, fine);
    line([at(head, -.13, -.03), at(head, .13, -.039)], ink(light, .74), fine);

    const follow = 1.45 * smooth(0, .15, age);
    const prepare = receive ? -.52 - .28 * (1 - smooth(.11, .27, o.next)) : -.52;
    const swing = mix(follow, prepare, smooth(.15, .46, age));
    const rest = point(.75 - .4 * swing, 1.12 + .34 * abs(swing), .1);
    // Follow the mouse between swings, limited to the arm and racket span.
    // When the feet are still catching up, the small ring stays at the aim.
    const stretch = 1.16 * k / (hypot(g.mouse[0] - shoulder[0], g.mouse[1] - shoulder[1]) || 1);
    const hand = between(shoulder, g.mouse, min(1, stretch));
    const ready = manual ? hand : rest;
    const target = aim ? P(...aim) : ready;
    const centre = between(ready, target, strike * min(1, 1.43 / (distance(o.p, aim || o.p) || 1)));
    const angle = Math.atan2(centre[1] - shoulder[1], centre[0] - shoulder[0]) - side * (.63 - .45 * lunge);
    const grip = [centre[0] - .46 * k * cos(angle), centre[1] - .46 * k * sin(angle)];
    const elbow = between(shoulder, grip, .49);
    elbow[1] += k * (.18 - .12 * lunge);
    limb([shoulder, elbow, grip], .06);
    line([grip, centre], edge, fine * 1.18);
    line([grip, between(grip, centre, .28)], edge, fine * 2.2);
    c.translate(...centre);
    c.rotate(angle);
    const u = max(22, k * 1.12);
    oval([0, 0], u * .195, u * .128, ink(navy, .84));
    oval([0, 0], u * .195, u * .128, edge, max(1.1, .042 * u));
    c.clip();
    for (let i = -2; i <= 2; i++) {
      const j = i * u * .054;
      line([[-u, j], [u, j]], ink(light, .55), .55);
      line([[j, -u], [j, u]], ink(light, .55), .55);
    }
    c.restore();
  }

  function paint(s, t) {
    const g = game(s, t), v = smooth(.81, 1, s.k);
    if (!v) return;
    const P = court(s), [x, y, z] = g.ball, k = P.scale(z), f = g.shot;
    const lit = v * (1 - g.gone), night = ease(s.dark || 0);
    c.save();
    const walls = [P(0, 0, 0), P(0, rear, 0), P(0, front, L), P(W, front, L), P(W, rear, 0), P(W, 0, 0)];
    if (night) fill(walls, ink(navy, night * .65 * v));
    c.globalAlpha = lit;
    glow(P(x, 0, z), k * (.29 + .18 * y), k * (.1 + .07 * y), navy, .9 / (1 + y));
    glow(P(x, 0, z), k * .61, k * .2, AMBER, .44 / (1 + 4 * y));
    glow(P(x, y, L), k * 1.15, k * .85, AMBER, .45 * clamp(1 - (L - z) / 1.65));
    if (f) {
      if (f.fault === 'Tin' && g.pause) {
        const a = 1 - smooth(0, .55, g.w - g.pause);
        line([P(0, tin, L), P(W, tin, L)], ink(AMBER, a), 2);
      }
      for (const hit of f.hits) {
        const age = (g.time - hit.t + (g.pause ? g.w - g.pause : 0)) / .31;
        if (age < 0 || age >= 1) continue;
        const size = (.11 + .59 * sqrt(age)) * P.scale(hit.p[2]);
        const spot = P(...hit.p), floor = hit.axis === 1;
        glow(spot, size * 2, size * (floor ? .65 : 2), AMBER, .62 * (1 - age) ** 2);
        oval(spot, size * (hit.axis ? 1 : .45), size * (floor ? .35 : 1), ink(AMBER, .85 * (1 - age)), 1.25);
      }
      // After the first bounce the ring follows the playable ball.
      if (f.floor && !g.yours && !g.pause && !f.fault) {
        const u = g.time / f.floor.t, [a, , b] = u < 1 ? f.floor.p : g.ball;
        const mark = P(a, 0, b), r = max(6, P.scale(b) * .33);
        glow(mark, r * 2.6, r, AMBER, .29);
        oval(mark, r, r * .47, ink(AMBER, .98), 1.55);
        if (u < 1) {
          oval(mark, r * .22, r * .1, ink(AMBER));
          const d = r * (2 - u);
          oval(mark, d, d * .47, ink(AMBER, .2 + u * .48), 1);
        }
      }
    }
    const players = g.you.p[2] > g.foe.p[2] ? [g.you, g.foe] : [g.foe, g.you];
    for (const o of players) figure(P, g, o, v * (1 - .68 * night));
    // Sample the trajectory itself: even between frames the ribbon turns
    // exactly at every wall. Keep the head visible over either shirt.
    function ribbon(shot, time, tail, fade) {
      const from = time - tail + (g.pause ? g.w - g.pause : 0);
      c.lineCap = 'round';
      let prev;
      for (const e of shot.path) {
        if (e.t < from) continue;
        const end = e.t >= time, here = end ? P(...place(shot, time)) : P(...e.p);
        const a = min(1, (e.t - from) / tail) * fade;
        if (prev) {
          line([prev, here], ink(AMBER, a * .15), 6 * a);
          line([prev, here], ink(AMBER, a * .93), .45 + 2.1 * a);
        }
        if (end) break;
        prev = here;
      }
    }
    if (g.previous) ribbon(g.previous.shot, g.previous.time, .22, .75 * (1 - g.time / .22));
    if (f) ribbon(f, g.time, g.yours ? .39 : .29, 1);
    if (s.held && !g.over) {
      oval(g.mouse, 4, 4, ink(navy, .78), 2.6);
      oval(g.mouse, 4, 4, '#fff1c8', 1.15);
      if (g.charge != null && !g.pause && g.cue?.startsWith('Power')) {
        c.beginPath();
        c.arc(...g.mouse, 7, -TAU / 4, TAU * (clamp((g.w - g.charge) / .6) - .25));
        line(null, ink(AMBER), 1.6);
      }
    }
    g.size = max(2.7, k * .118);
    oval(g.spot, g.size + 1.1, g.size + 1.1, ink(navy, .76));
    glow(g.spot, g.size * 4, g.size * 4, AMBER, .47);
    c.restore();
  }

  SCENES.projects = Object.assign({}, SCENES.projects, {
    live: true, ball: true, move, power, steer, keyboard, before: glass, after: paint,
    help: '<span><strong>Mouse · Arrows · WASD</strong> aim for auto-hit</span><span><strong>Hold click or Space</strong> to charge, release to hit</span>'
      + '<span><strong>Up</strong> drive</span><span><strong>Diagonal</strong> crosscourt</span><span><strong>Back</strong> lob</span><span><strong>Tap on ring</strong> drop</span><span><strong>Shift</strong> faster keys</span>',
    amber(s, t) {
      const g = game(s, t);
      return [...g.spot, g.size || 3.5, g.gone, 0];
    }
  });
};
