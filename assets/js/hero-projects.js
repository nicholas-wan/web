/* The hidden squash game. The field supplies its lines, its amber ball and the clock.
   Court coordinates: x across, y up, z from the glass towards the front wall.
   See docs/contracts/home.md for sources, approximations and controls. */
window.heroPictures.projects = function (HERO) {
  'use strict';
  const { AMBER, COURT, PALE, RAD, SCENES, TAU, clamp, court, cx: c, ease, mix, rgba: ink, smooth, trace } = HERO;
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

  // Each strike chooses one launch, never a sequence of forced waypoints.
  // Forward speed (m/s), intended height, cut (m/s at the surface).
  const shots = {
    Serve: () => [16.8, 3.02, 0],
    Volley: q => [19 + 8 * q, 1.4 - .32 * q, 0],
    Kill: q => [23 + 8 * q, .69 - .08 * q, 1.8],
    Drop: () => [8, .72, 2],
    Lob: () => [9.2, 4.32, .6],
    Boast: () => [16, 0.79, 0]
  };
  function playerShot(name, p, dir, edge = 0) {
    // Neutral aim follows the contact side except for the diagonal working boast.
    dir ||= name === 'Boast' ? -fore(p) : fore(p);
    if (name === 'Drive' && dir === -fore(p)) name = 'Crosscourt';
    return strike(name, p, C + dir * 2.7, .62, edge, false, dir);
  }
  function strike(name, p, x, q = .5, edge = 0, tight = false, dir = 0) {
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
      const rail = tight && name === 'Drive' ? .09 + q * .12 : .24 + q * .24 + edge * .65;
      const x = C + side * (C - rail);
      const vx = (x - p[0]) * vz / (d + .625 * length / e);
      const vy = (R - p[1] + .5 * G * (a * a * loss(d) + b * b * loss(length)) + .625 * b * G * a) / (a + .625 * b * dragIn);
      return Object.assign(flight(p, [vx, min(10, vy), vz]), { name });
    }
    const [pace, height, cut] = shots[name](q);
    const bank = name === 'Boast', soft = name === 'Drop', serving = name === 'Serve';
    const finish = soft || name === 'Kill', lob = name === 'Lob';
    // Under a low ball near the front wall there is less room for a full
    // drive. Ease off to keep enough elevation to clear the board.
    let vz = soft ? 5.5 + d * .45 : lob ? pace + d * 1.15
      : serving ? pace : min(pace, max(6, d * (name === 'Kill' ? 7.5 : 5.5) / max(.4, .86 - p[1])));
    if (dir && !lob) {
      // Allow time for lift and for a wide finish across the front.
      vz = min(vz, 5.5 * d / max(.1, .75 - p[1]));
      if (finish) vz = min(vz, (soft ? 16 : 38) * d / max(1, abs(x - p[0])));
    }
    const width = soft ? 2.4 : name === 'Kill' ? 4 : lob ? 8.4 : 6;
    let vx = (x - p[0]) * vz / (d + width * 1.56);
    if (bank) {
      // Aim through the nearer wall. The longer virtual offset compensates
      // for losses on that wall, taking a working boast low through the
      // middle of the front. A same-side request clips the nearer corner.
      const side = fore(p), trickle = dir === side;
      const slope = (C - R - abs(p[0] - C) + (trickle ? .55 : 4.4)) / d;
      vz = min(vz, (trickle ? 8 : 14.6) / slope);
      vx = side * slope * vz;
    }
    // Lower an ambitious, off-centre finish. A clean soft shot clears the tin.
    const h = height - edge * (finish ? .29 : .08);
    const u = d / vz, time = u * (1 + .4 * drag * hypot(d, vx * u));
    // Allow extra travel time after the first bank, then refine the
    // vertical velocity with the measured wall height below.
    let vy = (h - p[1] + G * (bank ? time * 1.13 : time) ** 2 / 2) / u;
    // Near the front, let the lob keep climbing after it leaves the wall.
    // From deeper positions, approach the out line with a flatter swing.
    const ceiling = lob ? 12.3 - p[1] - .17 * d + max(0, 1.2 - .42 * d)
      : (name === 'Kill' ? 3.5 : 5.2) + G * u;
    const shoot = () => flight(p, [vx, limit(vy, -15, ceiling), vz], cut, serving);
    let f = shoot();
    if (bank && f.wall) {
      vy += (h - f.wall.p[1]) / u;
      f = shoot();
    } else if (dir && f.floor && dir * (x - f.floor.p[0]) > 0) {
      // Correct for a shorter bounce by refining only the launch angle.
      vx *= abs(x - p[0]) / max(.05, abs(f.floor.p[0] - p[0]));
      f = shoot();
    }
    f.name = name;
    return f;
  }

  function sound() {
    let c, out;
    const clips = {};
    try {
      c = new AudioContext();
      out = c.createGain();
      out.connect(c.destination);
      // A brief noisy attack excites the body and a higher ringing mode.
      // Two quiet reflections put each impact back in the same room.
      for (const [key, [a, b, tail, snap]] of Object.entries({
        racket: [410, 1040, 21, .85],
        wall: [188, 510, 12, .5],
        glass: [272, 1260, 40, .36],
        floor: [133, 345, 9, .22],
        tin: [705, 1740, 80, .7]
      })) {
        const clip = clips[key] = c.createBuffer(1, 9600, 24000);
        const x = clip.getChannelData(0);
        for (let i = 0; i < x.length; i++) {
          const t = i / 24, u = t * .006283;
          x[i] = (Math.random() * 2 - 1) * snap * exp(-t / 3)
            + .5 * sin(a * u + 1 - exp(-t)) * exp(-t / 9)
            + .24 * sin(b * u) * exp(-t / tail)
            + .22 * (x[i - 470] || 0) + .13 * (x[i - 808] || 0);
        }
      }
    } catch {}
    return {
      hit(type, power = 1) {
        if (!out || !out.gain.value || !clips[type]) return;
        const s = c.createBufferSource(), v = c.createGain();
        s.buffer = clips[type];
        s.playbackRate.value = .91 + .1 * power + Math.random() * .06;
        v.gain.value = (.08 + .24 * power) * (type === 'floor' ? .6 : 1);
        s.connect(v).connect(out);
        s.start();
      },
      mute(value) {
        if (out) out.gain.value = value ? 0 : 1;
        if (!value && c?.state === 'suspended') c.resume();
      },
      close() {
        out = null;
        c?.close();
      }
    };
  }

  // Movement, clearance and contact are all in court metres.
  const REACH = 1.56;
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

  // Move around the incoming player before closing back to the T.
  function recover(g, a, b, ball) {
    const p = b.p, other = a.p;
    if (abs(p[0] - C) > .8 && fore(p) === fore(ball) && abs(other[0] - C) < abs(p[0] - C)) {
      if (!g.yours && g.time < .71 && ball[2] < short && p[2] < short) return [p[0], 0, p[2] + 1.9];
      if (g.time < .45 && gap(p, other, ball) < 1.24) {
        return [p[0] - .36 * fore(p), 0, p[2] + (ball[2] < short + .8 ? 1.9 : -1.9)];
      }
    }
    // A deep return can put the T inside the opponent's hitting angle.
    // Hold just off it on the free side until the lane opens.
    const home = g.yours && blocks(T, ball, .52) ? [C - .68 * fore(ball), 0, short - .42] : T;
    if ((g.yours || g.time > .48) && distance(home, ball) > 1.5 && !blocks(home, ball, .52)
        && gap(home, other, ball) > 1 && gap(other, p, home) > .91) {
      return g.yours ? home : between(g.clear, T, .66);
    }
    return g.clear;
  }

  // A reachable early interception beats the bounce. If stretched, chase
  // through the first bounce, including returns off the glass.
  function plan(g) {
    const f = g.shot, start = g.foe.p, read = g.rails >= 2;
    let best = Infinity, target;
    for (const b of f.path) {
      if (b.t < f.wall.t + .13 || b.p[1] > 1.93 || b.t >= f.end - .02 || b.p[2] > L - .45) continue;
      const air = b.t < f.floor.t, cost = distance(start, stance(b.p, fore(b.p))) / g.speed + (read ? .21 : .32) - b.t;
      // A tight rail leaves little room to volley. Hunt the loose ball.
      if (air && (abs(b.p[0] - C) > C - (read ? .33 : .55) || cost > -.1 || b.p[1] < .45)) continue;
      if (cost < best) { best = cost; target = b; }
      if (cost < -.04 && b.p[1] > .14) break;
    }
    return target || f.floor;
  }
  function reply(g, p) {
    const q = .22 + .65 * g.random(), roll = g.random();
    const width = C - abs(p[0] - C), deep = p[2] < short;
    const loose = width > .8 && p[2] > 3.2 && (p[1] > .42 || p[2] > 5.8);
    const behind = g.you.p[2] < short - .5, stretched = distance(g.foe.p, p) > 1.2;
    const air = g.time < g.shot.floor.t;
    let name;
    if (g.rails >= 2 && air && !stretched && roll < .2 - .05 * g.ease) name = 'Kill';
    else if (loose && !stretched && roll < (behind ? .93 : .72) - .18 * g.ease) {
      // Punish a player stranded behind the T. If they have stepped up,
      // punch the volley past them into the open corner instead.
      name = behind ? (p[1] > .85 && roll < .5 ? 'Kill' : 'Drop')
        : g.you.p[2] > short + .55 ? (fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive')
        : air ? 'Volley' : 'Kill';
    } else if (stretched && !deep) name = 'Lob';
    else if (roll < (deep ? p[0] < C ? .71 : .59 : .43)) name = 'Drive';
    else if (roll < (deep ? .9 : .76)) name = 'Crosscourt';
    else name = deep ? 'Boast' : behind ? 'Drop' : 'Drive';
    // Less precise finishes leave more of the front wall within reach.
    const x = C - fore(g.you.p) * (q < .22 + .155 * g.ease ? 1.5 : 2.68);
    const shot = strike(name, p, x, q, 0, !stretched);
    return shot.fault ? strike('Drive', p, x, q) : shot;
  }

  const shotsByKey = { u: 'Boast', i: 'Kill', j: 'Drive', k: 'Drop', l: 'Lob' };
  function keyboard(full, canvas) {
    const { s, d, keys } = full;
    d.onkeydown = d.onkeyup = e => {
      const key = e.key.toLowerCase(), down = e.type === 'keydown';
      if (e.target !== canvas || down && (e.altKey || e.ctrlKey || e.metaKey)) return;
      const pick = shotsByKey[key], aim = key === 'a' ? -1 : key === 'd' ? 1 : 0;
      if (!pick && !['w','a','s','d'].includes(key)) return;
      e.preventDefault();
      if (e.repeat || s.game?.over) return;
      if (!pick) {
        if (down) keys.add(key);
        else keys.delete(key);
        s.help?.querySelector('[data-move="' + key + '"]')?.classList.toggle('down', down);
        s.dir = [keys.has('d') - keys.has('a'), keys.has('w') - keys.has('s')];
        if (aim) {
          s.heldAim = down ? aim : s.dir[0];
          if (s.heldAim && (!s.game?.yours || s.game?.pause)) {
            s.aim = s.heldAim;
            highlight(s);
          }
        }
      }
      if (!down) return;
      if (s.away) {
        full.resume?.();
        if (!s.audio) s.audio = sound();
        s.audio.mute(s.silent);
        if (s.waiting && s.game?.shot) s.audio.hit('racket');
      }
      s.waiting = s.away = false;
      if (pick && !s.game?.pause && !s.game?.yours) s.next = pick;
    };
  }

  function highlight(s) {
    if (!s.help) return;
    const g = s.game;
    s.help.querySelectorAll('kbd[data-shot], kbd[data-aim]').forEach(k => {
      const active = k.dataset.aim ? +k.dataset.aim === s.aim : k.dataset.shot === g?.pick;
      k.classList.toggle('armed', active && !g?.pause);
    });
  }

  const volleyAt = (f, t, p, feet) => t > f.wall?.t && t < f.floor.t
    && p[1] > .48 && p[1] < 1.95 && distance(feet, p) < 1.12;
  const reachAt = (f, t) => f.end - t < .14 ? REACH : 1.37;

  // Estimate a contact only when the choice changes. Run a copy of the
  // receiver towards the bounce, then use the real launch and rebounds.
  function forecast(g, aim) {
    const f = g.shot, runner = { ...g.you }, at = f.floor.t + .055;
    let p = g.ball;
    for (let t = g.time + .012; t < f.end; t += .012) {
      p = place(f, t);
      if (volleyAt(f, t, p, runner.p)) break;
      const goal = t < at ? f.floor.p : p;
      run(runner, stance(goal, fore(goal)), g.foe.p, 5.7, .012);
      if (t >= at && distance(runner.p, p) <= reachAt(f, t)) break;
    }
    const shot = playerShot(g.pick, p, aim);
    return { pick: g.pick, aim, name: shot.name, landing: shot.floor?.p };
  }

  // Stable totals and a separate call. No layout reads during a rally.
  function say(s, text, decision = false) {
    const tag = s.tag, small = tag.querySelector('small'), g = s.game;
    tag.classList.add('is-playing');
    if (!small.firstElementChild) small.innerHTML = '<span class="court-score"></span><span class="court-rally"></span><span class="court-bot"></span>';
    const stats = ['You ' + g.points, 'Rally ' + (g.rally || 0), 'Bot ' + g.bot];
    stats.forEach((label, i) => {
      if (small.children[i].textContent !== label) small.children[i].textContent = label;
    });
    tag.dataset.call = text;
    tag.toggleAttribute('data-decision', decision);
    highlight(s);
    s.report?.(text, decision, stats);
  }
  const startBall = side => [C + side * 2.1, 1.15, 3.35];
  const serviceStance = side => [C + side * 1.46, 0, 3.12];
  function fresh(s, t, side) {
    let seed = s.seed || 1731;
    const ball = startBall(side);
    return { t, w: 0, time: 0, ball, side, points: 0, bot: 0, hits: 0, centre: 0, played: 0, volleys: 0, gone: 0, server: false,
      ease: s.level === 2 ? 0 : s.level === 1 ? 1 : 2,
      you: player([C - side * .85, 0, 3.6]), foe: player(serviceStance(side)),
      random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  }
  function game(s, t) {
    const P = court(s);
    if (!s.game) s.game = fresh(s, t, -1);
    const g = s.game, dt = limit((t - g.t) / 1000, 0, .08), { you, foe } = g;
    if (!dt && g.spot) return g;
    g.dt = dt;
    g.t = t;
    if (g.over) {
      g.w = min(g.pause + .4, g.w + dt);
      g.dt = 0;
      return g;
    }
    if (s.away && g.shot) {
      if (!g.away) {
        g.away = s.tag.dataset.call;
        say(s, s.waiting ? 'Press J to drive or choose a shot' : 'Paused · Press a play key to resume');
      }
      g.dt = 0;
      return g;
    }
    if (g.away) { say(s, g.away, !!g.pause); g.away = ''; }
    const score = word => say(s, word, !!g.pause);
    const send = (shot, yours) => {
      const hitter = yours ? you : foe, receiver = yours ? foe : you;
      // Plant on the striking foot before pushing back out of the lunge.
      hitter.hit = g.w;
      hitter.vx *= .25;
      hitter.vz *= .25;
      hitter.contact = g.ball;
      hitter.side = fore(g.ball);
      if (!s.away) s.audio?.hit('racket', shot.name === 'Drop' ? .4 : 1);
      g.impact = 0;
      g.previous = shot.name !== 'Serve' && { shot: g.shot, time: g.time };
      if (yours) s.aim = 0;
      else if (s.heldAim) s.aim = s.heldAim;
      g.shot = shot;
      g.pick = g.preview = null;
      g.rally = shot.name === 'Serve' ? 1 : g.rally + 1;
      g.time = 0;
      g.yours = yours;
      g.blocked = 0;
      // Fatigue slows a long chase. Read a repeated drop or drive earlier.
      if (yours || shot.name === 'Serve') {
        g.rails = shot.name === 'Drive' ? (g.rails || 0) + 1 : 0;
        g.drops = shot.name === 'Drop' ? g.drops + 1 : 0;
      }
      g.speed = max(2.6, 3.75 - .1 * g.hits - .25 * g.ease) + (g.drops > 1 ? .5 : 0);
      g.delay = g.drops > 1 ? .11 : shot.name === 'Drop' ? .18 : shot.name === 'Drive' ? (g.rails >= 2 ? .2 : .34) : .27;
      if (yours && g.ease && shot.name !== 'Serve') g.delay += .07 * g.ease * g.random();
      g.target = shot.fault ? null : yours ? plan(g) : shot.floor;
      const meeting = g.target && (yours ? g.target.p : place(shot, g.target.t + .07));
      g.clear = meeting ? clearSpot(hitter.p, receiver.p, meeting) : T;

      score(shot.name === 'Serve' ? yours ? 'Your serve' : 'Bot serves' : (yours ? 'You' : 'Bot') + ' · ' + shot.name);
    };
    const finish = (won, reason) => {
      g.pause = g.w;
      s.aim = 0;
      g.let = reason === 'Let';
      if (g.let) { score('Let · No point, replay'); return; }
      if (won) g.points++;
      else g.bot++;
      g.side = won === g.server ? -g.side : fore(won ? you.p : foe.p);
      g.server = won;
      if (max(g.points, g.bot) >= 11 && abs(g.points - g.bot) >= 2) {
        g.over = true;
        score(reason + (won ? ' · You win' : ' · Bot wins'));
        return;
      }
      score(reason + (won ? ' · You +1' : ' · Bot +1'));
    };
    const serve = () => {
      g.ball = startBall(g.side);
      g.hits = 0;
      const width = g.server ? 2.5 : g.bot ? 1.2 + 1.35 * g.random() : .64;
      send(strike('Serve', g.ball, C - g.side * width), g.server);
    };
    g.w += dt;
    if (!g.shot || g.pause) {
      const wait = g.pause ? g.w - g.pause : 0;
      if (g.pause) {
        g.gone = smooth(.12, .38, wait) * (1 - smooth(.55, .85, wait));
        const ball = startBall(g.side);
        if (wait > .48) g.ball = ball;
        run(g.server ? you : foe, serviceStance(g.side), (g.server ? foe : you).p, 5.3, dt);
        run(g.server ? foe : you, [C - g.side * 1.2, 0, 3.5], (g.server ? you : foe).p, 5, dt);
      }
      if (!g.pause || wait > 2.45 && distance((g.server ? you : foe).p, serviceStance(g.side)) < .1) {
        g.pause = 0; g.gone = 0; serve();
      }
      if (s.away) {
        g.away = s.tag.dataset.call;
        say(s, 'Press J to drive or choose a shot');
      }
    } else {
      const f = g.shot, auto = g.yours, a = auto ? foe : you, b = auto ? you : foe;
      const target = g.target || f.path[f.path.length - 1];
      if (s.next) {
        if (!auto) g.pick = s.next;
        s.next = null;
      }
      const dir = s.aim || 0;
      if (!auto && g.pick && !f.fault && (g.preview?.pick !== g.pick || g.preview.aim !== dir)) {
        g.preview = forecast(g, dir);
        score('Ready · ' + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : ''));
      }
      const [dx, dz] = s.dir || [0, 0];
      const manual = (dx || dz) && (auto || !g.pick);
      const steer = [you.p[0] + dx, 0, you.p[2] + dz];
      // Use short substeps for moving bodies and the contact window, even
      // when a frame was delayed. The shot's clock stays in real seconds.
      for (let left = dt; left > .00001 && !g.pause && f === g.shot;) {
        const step = min(left, .012);
        left -= step;
        g.time = min(f.end, g.time + step);
        g.played += step;
        if (distance(you.p, T) < 1) g.centre += step;
        while (f.hits[g.impact]?.t <= g.time) {
          const h = f.hits[g.impact++];
          const kind = h.axis === 1 ? 'floor' : h.axis !== 2 ? 'wall' : h.p[2] < C ? 'glass' : f.fault === 'Tin' ? 'tin' : 'wall';
          s.audio?.hit(kind, max(.25, 1 - h.t * .47));
        }
        g.ball = place(f, g.time);
        const p = g.ball, at = target.t + (auto ? 0 : .055);
        // A shot key commits the feet to the interception, never the ball.
        // No cursor test: a ball within the racket span is playable.
        const volley = !auto && g.pick && !f.fault && volleyAt(f, g.time, p, a.p);
        const aim = g.time > at || volley ? p : target.p;
        const ready = auto || g.pick;
        const goal = ready ? stance(aim, fore(aim)) : manual ? steer : gap(b.p, a.p, T) > .85 ? T : a.p;
        a.next = ready ? max(0, at - g.time) : 9;
        a.aim = aim;
        if (g.time > .045) {
          // If a volley gets past the opponent, clear the deeper contact.
          const meeting = auto && g.time > at ? place(f, g.time + .32) : target.p;
          if (auto && g.time > at && g.time - step <= at) g.clear = clearSpot(b.p, a.p, place(f, at + .55));
          let recovery = recover(g, a, b, meeting);
          if (auto && manual && gap(steer, a.p, meeting) > 1 && !blocks(steer, meeting, .5)) recovery = steer;
          run(b, recovery, a.p, auto ? 5.7 : 4.9, step);
        }
        if (!auto || g.time > g.delay) {
          const free = run(a, goal, b.p, auto ? g.speed : 5.7, step);
          if (ready && !free && distance(a.p, goal) > .35) g.blocked += step;
          else g.blocked = max(0, g.blocked - step);
        }
        if (g.time >= f.end) {
          if (!f.fault && ready && g.blocked > .1 && distance(a.p, p) < 2) finish(false, 'Let');
          else finish(f.fault ? !auto : auto, f.fault || 'Two bounces');
          break;
        }
        const span = distance(a.p, p);
        // Plant for a controlled shot when possible, but allow a full
        // stretch to rescue the ball before the second bounce.
        if (!ready || f.fault || (g.time < at && !volley) || p[1] > 2.02 || p[2] > L - .42 || span > (auto ? 1.31 : reachAt(f, g.time))) continue;
        // If there is time, take a final step instead of clipping a soft
        // shot into the tin at the very edge of the swing.
        if (!auto && (g.pick === 'Drop' || g.pick === 'Kill') && span > 1.29
            && g.time < at + .19 && f.end - g.time > .12) continue;
        const edge = smooth(1.15, REACH, span);
        const shot = auto ? reply(g, p) : playerShot(g.pick, p, dir, edge);
        const stop = call(b.p, p, shot);
        if (stop) finish(!g.yours, stop);
        else {
          if (!g.yours) {
            g.hits++;
            if (volley) g.volleys++;
          }
          send(shot, !g.yours);
        }
      }
    }
    if (g.previous && g.time > .22) g.previous = null;
    g.spot = P(...g.ball);
    return g;
  }

  const mint = PALE.join(','), navy = '4,16,30';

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

  // Solve the two arm segments in screen space so perspective never
  // stretches the forearm when the ball is low against the back glass.
  function racket(shoulder, to, side, k) {
    const dx = to[0] - shoulder[0], dy = to[1] - shoulder[1], span = hypot(dx, dy) / k;
    const centre = span > 1.15 ? between(shoulder, to, 1.15 / span) : to;
    const angle = Math.atan2(dy, dx) - side * max(0, 3.3 - 4 * span);
    const grip = [centre[0] - .46 * k * cos(angle), centre[1] - .46 * k * sin(angle)];
    // Offset the elbow perpendicular to the shoulder-to-grip axis.
    const a = grip[0] - shoulder[0], b = grip[1] - shoulder[1];
    const bend = side * sqrt(max(0, (.345 * k) ** 2 / (a * a + b * b || 1) - .25));
    const elbow = [grip[0] - a / 2 - b * bend, grip[1] - b / 2 + a * bend];
    return { centre, angle, grip, elbow };
  }

  // A rear view in court space. The stride advances by distance travelled.
  // The planted lead foot and bent knees carry the lunge. On contact the
  // racket's sweet spot, rather than the hand, meets the actual ball.
  function figure(P, g, o, v) {
    const gold = o === g.you, light = gold ? '255,197,111' : mint;
    const age = g.w - o.hit, wait = g.pause && g.w - g.pause, receive = g.time && wait < .2 && gold !== g.yours;
    const serve = g.server === gold && smooth(.48, 1.2, wait);
    const aim = age < .28 ? o.contact : serve ? g.ball : receive && o.aim;
    const strike = age < .28 ? smooth(.28, .018, age) : receive ? smooth(.19, 0, o.next + wait) : serve;
    // The server holds the ball out from a wide, planted stance.
    const plant = serve || (g.server === gold && g.shot.name === 'Serve' ? strike : 0);
    // Step into a wide contact. Taper the step beyond reach, and unwind
    // after a miss before the players walk back to their service positions.
    const d = aim && distance(o.p, aim);
    const [x, , z] = d > .5 && !plant ? between(o.p, aim, strike * min(1, d - .5, 4 / d ** 3) / d) : o.p;
    const k = P.scale(z), running = min(1, hypot(o.vx, o.vz) / 3.8);
    const turn = aim ? (aim[0] < x ? -1 : 1) : o.side;
    const side = o.facing = mix(o.facing ?? turn, turn, 1 - exp(-g.dt / .065));
    const lunge = strike * (aim ? clamp(1 - aim[1]) : 0), stride = sin(o.step) * running;
    const h = .9 - .32 * lunge - .065 * abs(stride) + .014 * sin(g.t / 420 + gold * 2);
    const point = (a, b, d = 0) => P(x + (a - .12 * plant) * side, b, z + d);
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
      const step = stride * j, spread = .24 + .12 * plant + .32 * lunge + .11 * abs(step);
      const fx = limit(x + j * spread + .08 * step, .16, W - .16);
      const foot = P(fx, .045 + .16 * max(0, -step), max(.04, z + .32 * step + j * side * .13 * lunge));
      const knee = P(x + j * (.22 + .08 * plant + .25 * lunge), h * .54, z + .15 + .17 * step);
      const hem = between(hip, knee, .6);
      limb([hem, knee, foot], .078, .85);
      limb([hip, hem], .155);
      line([foot, [foot[0] + j * .13 * k, foot[1] - .025 * k]], edge, .08 * k);
    }
    const shoulder = point(.23 + .19 * lunge, h + .42 - .1 * lunge, .07);
    const free = point(-.27 + .22 * lunge, h + .19);
    const neck = between(chest, head, .62);
    limb([chest, free, point(-.49 + .22 * lunge, h + .34)], .054, .76);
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

    const ready = receive ? -.52 - .28 * smooth(.27, .11, o.next) : -.52;
    const swing = mix(1.45 * smooth(0, .15, age), ready, smooth(.15, .46, age));
    const rest = point(.75 - .4 * swing, 1.12 + .34 * abs(swing), .1);
    const to = aim ? between(rest, P(...aim), strike) : rest;
    const { centre, angle, grip, elbow } = racket(shoulder, to, side, k);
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
      // The incoming bounce is round. A red diamond marks the
      // projected return, then settles on its true landing after contact.
      const landing = g.yours ? f.name !== 'Serve' && f.floor?.p : g.preview?.landing;
      if (landing && !g.pause && !f.fault && (!g.yours || g.time < f.floor.t)) {
        const [a, , b] = landing, [u, w] = P(a, 0, b);
        const red = '255,78,83', r = max(10, P.scale(b) * .26), h = .56 * r;
        const diamond = [[u - r, w], [u, w - h], [u + r, w], [u, w + h], [u - r, w]];
        const alpha = g.yours ? 1 - smooth(.2, 1, g.time / f.floor.t) : 1;
        glow([u, w], r * 1.9, r * 1.1, red, .38 * alpha);
        line(diamond, ink(navy, .85 * alpha), 4);
        line(diamond, ink(red, alpha), 2.2);
        oval([u, w], 2.35, 1.7, ink(red, alpha));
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
    if (f) ribbon(f, g.time, f.name === 'Boast' ? .62 : g.yours ? .39 : .29, 1);
    // Use the ball radius in court space with a visible minimum at the far wall.
    g.size = max(2.8, k * R);
    oval(g.spot, g.size + 1.1, g.size + 1.1, ink(navy, .76));
    const halo = k * .22;
    glow(g.spot, halo, halo, AMBER, .68);
    c.restore();
  }

  SCENES.projects = Object.assign({}, SCENES.projects, {
    live: true, ball: true, keyboard, before: glass, after: paint,
    help: '<div><span><kbd data-move="w">W</kbd></span><kbd data-move="a" data-aim="-1">A</kbd><kbd data-move="s">S</kbd><kbd data-move="d" data-aim="1">D</kbd><span>Move · A/D to aim</span></div>'
      + Object.entries(shotsByKey)
        .map(([key, shot]) => '<span><kbd data-shot="' + shot + '">' + key.toUpperCase() + '</kbd> ' + shot + '</span>').join(''),
    amber(s, t) {
      const g = game(s, t);
      return [...g.spot, g.size || 3.5, g.gone, 0];
    }
  });
};
