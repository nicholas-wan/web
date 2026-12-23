/* The hidden squash game. The field supplies its lines, its amber ball and the clock.
   Court coordinates: x across, y up, z from the glass towards the front wall.
   See docs/contracts/home.md for sources, approximations and controls. */
window.heroPictures.projects = function (HERO) {
  'use strict';
  const { AMBER, COURT, PALE, SCENES, TAU, clamp, court, cx: c, ease, mix, rgba: ink, smooth, trace } = HERO;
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
  // Cut is backspin. The underside of the ball turns towards the front wall,
  // so the wall drags the ball down and a cut shot dies sooner.
  function flight(origin, launch, slice = 0, serve = false) {
    const v = launch.slice(), spin = [-slice, 0, 0], path = [], hits = [];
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
      } else if (axis === 1 || y + R >= (axis === 0 ? mix(rear, front, z / L) : sign > 0 ? rear : front)) {
        fault = 'Out';
      } else if (axis === 2 && sign < 0) {
        if (y - R <= tin) fault = 'Tin';
        else if (serve && !wall && (y - R <= service + .05 || x <= R || x >= W - R)) fault = 'Fault';
        wall = wall || sample;
      } else if (serve && !wall) fault = 'Fault';
      if (fault) break;
      rebound(v, spin, axis, sign);
    }
    return { path, hits, wall, floor, fault, end: t, kmh: Math.round(3.6 * hypot(...launch)) };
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
    Serve: q => q < .3 ? [13, 4.3, 0] : q > .7 ? [25, 2.1, 0] : [16.8, 3.02, 0],
    Volley: q => [19 + 8 * q, 1.4 - .32 * q, 0],
    Kill: q => [23 + 8 * q, .69 - .08 * q, 1.8],
    Drop: () => [8, .72, 2],
    Lob: () => [9.2, 4.32, .6],
    Boast: q => [13.52 + 4 * q, .79, 0]
  };
  function playerShot(name, p, dir, edge = 0, q = .62, err = 0, drift = 0) {
    // Neutral aim follows the contact side except for the diagonal working boast.
    dir ||= name === 'Boast' ? -fore(p) : fore(p);
    if (name === 'Drive' && dir === -fore(p)) name = 'Crosscourt';
    return strike(name, p, C + dir * 2.7, q, edge, false, dir, err, drift);
  }
  // No two swings are alike. The miss grows from deep in the court, at full
  // stretch, on tired legs and at full power. A kill wants a ball above the
  // knee. err is metres at the front wall, drift metres across the court.
  function slip(g, name, p, edge, q, legs, skill = 1) {
    const z = () => 2 * (g.random() + g.random() + g.random() - 1.5);
    // Past twenty shots a rally asks more of both players with every stroke.
    const d = L - p[2], hard = skill * (1 + 1.6 * edge + .8 * (1 - legs) + .05 * max(0, (g.rally || 0) - 20));
    const base = name === 'Kill' ? .04 + .022 * max(0, d - 2.5) + .2 * max(0, .5 - p[1]) + .06 * max(0, q - .7)
      : name === 'Drop' ? .03 + .02 * max(0, d - 3.5) : name === 'Lob' ? .08 : name === 'Boast' ? .05 : .02 + .1 * max(0, q - .6);
    // Power costs control. A full swing strays off the wall and off its
    // length, where it can be cut off. A measured one stays tight.
    return [base * hard * z(), (name === 'Drive' ? .14 * (1 + 2.2 * max(0, q - .6)) : .18) * hard * z()];
  }
  // No ball leaves the strings faster than a strong club player's hardest
  // drive, however wild the mis-hit: 160 km/h, held here in m/s.
  const TOP = 160 / 3.6;
  const cap = v => { const k = TOP / hypot(...v); return k < 1 ? v.map(n => n * k) : v; };
  function strike(name, p, x, q = .5, edge = 0, tight = false, dir = 0, err = 0, drift = 0) {
    const d = max(.05, L - R - p[2]);
    if (name === 'Drive' || name === 'Crosscourt') {
      // Aim behind the service box. Estimate the two flight times either
      // side of front-wall contact, allowing for drag and sliding loss.
      // The normal collision integrator still decides every actual bounce.
      const side = name === 'Drive' ? fore(p) : -fore(p);
      // Your power buys pace, never length: a held drive reaches the same
      // spot behind the service box sooner. The bot varies its length.
      const length = L - R - (dir ? 2.45 : 3 - 1.1 * q) - edge + 8 * err;
      const vz = min(18 + 13 * q, 6.5 * d / max(.14, .6 - p[1]));
      const dragIn = exp(-drag * d), e = restitution(vz * dragIn);
      const a = d / vz, b = length / (e * vz * dragIn);
      const loss = n => 1 + .67 * drag * n;
      // Grip removes up to 3/8 of the tangential speed at the front wall.
      const rail = (tight && name === 'Drive' ? .09 + q * .12 : dir ? .3 + q * .1 + edge * .65 : .24 + q * .24 + edge * .65) + abs(drift);
      const x = C + side * (C - rail);
      const vx = (x - p[0]) * vz / (d + .625 * length / e);
      const vy = (R - p[1] + .5 * G * (a * a * loss(d) + b * b * loss(length)) + .625 * b * G * a) / (a + .625 * b * dragIn);
      return Object.assign(flight(p, cap([vx, min(10, vy), vz])), { name });
    }
    const [pace, height, cut] = shots[name](q);
    x += drift;
    const bank = name === 'Boast', soft = name === 'Drop', serving = name === 'Serve';
    const finish = soft || name === 'Kill', lob = name === 'Lob';
    // Under a low ball near the front wall there is less room for a full
    // drive. Ease off to keep enough elevation to clear the board.
    let vz = soft ? 5.5 + d * .45 : lob ? (pace + d * 1.15) * (1 + 1.5 * err)
      : serving ? pace : min(pace, max(6, d * (name === 'Kill' ? 7.5 : 5.5) / max(.4, .86 - p[1])));
    // On a tap keep the soft drop and high defensive lob. Holding the key
    // pushes a drop deeper or punches a flatter lob into the back court.
    const push = dir ? max(0, q - .4) : 0;
    if (soft || lob) vz *= 1 + push * (soft ? .45 : .14);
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
    const h = height - edge * (finish ? .29 : .08) + err - (lob ? .36 * push : 0);
    const u = d / vz, time = u * (1 + .4 * drag * hypot(d, vx * u));
    // Allow extra travel time after the first bank, then refine the
    // vertical velocity with the measured wall height below.
    let vy = (h - p[1] + G * (bank ? time * 1.13 : time) ** 2 / 2) / u;
    // Near the front, let the lob keep climbing after it leaves the wall.
    // From deeper positions, approach the out line with a flatter swing.
    const ceiling = lob ? 12.3 - p[1] - .17 * d + max(0, 1.2 - .42 * d)
      : (name === 'Kill' ? 3.5 : 5.2) + G * u;
    const shoot = () => flight(p, cap([vx, limit(vy, -15, ceiling), vz]), cut, serving);
    let f = shoot();
    if (bank && f.wall) {
      vy += (h - f.wall.p[1]) / u;
      f = shoot();
    } else if (dir && f.floor && f.fault !== 'Down' && dir * (x - f.floor.p[0]) > 0) {
      // Correct for a shorter bounce by refining only the launch angle. A ball
      // that died on the floor short of the front wall has no bounce to correct.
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
      tone(up) {
        if (!out || !out.gain.value) return;
        (up ? [523, 784] : [392, 294]).forEach((pitch, i) => {
          const o = c.createOscillator(), v = c.createGain(), t = c.currentTime + .1 * i;
          o.frequency.value = pitch;
          v.gain.setValueAtTime(.0001, t);
          v.gain.exponentialRampToValueAtTime(.06, t + .02);
          v.gain.exponentialRampToValueAtTime(.0001, t + .24);
          o.connect(v).connect(out);
          o.start(t);
          o.stop(t + .26);
        });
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
  const player = p => ({ p, vx: 0, vz: 0, step: 0, hit: -4, next: 9, legs: 1 });
  // Every metre run costs legs and standing gives a little back. Tired legs
  // are slower to the ball and looser on it.
  const pace = o => .7 + .3 * o.legs;
  const tire = (o, from, dt) => { o.legs = limit(o.legs - .019 * (o.step - from) / 3.1 + .012 * dt, 0, 1); };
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
  // The striker always plays the ball, so judge the shot that was played.
  // Crowding the swing, or standing where a ball played straight at the
  // front wall would have hit, is a stroke. Standing in the way of a ball
  // played off a side wall first is only a let, and so is being close
  // enough to distract. Anything else plays on.
  function call(p, ball, shot) {
    if (shot.fault) return '';
    if (distance(p, ball) < .72) return 'Stroke';
    const direct = shot.hits[0] === shot.wall;
    let a = shot.path[0].p;
    for (const e of shot.path) {
      if (e.t > shot.wall.t) break;
      // A fast ball can cross the edge of the opponent between samples.
      // Judge only the part of the segment below head height.
      const b = e.p, low = a[1] < b[1] ? a : b, high = low === a ? b : a;
      if (low[1] < 1.9) {
        const end = high[1] <= 1.9 ? high : between(low, high, (1.9 - low[1]) / (high[1] - low[1]));
        if (gap(p, low, end) < .45) return direct ? 'Stroke' : 'Let';
      }
      a = b;
    }
    return distance(p, ball) < .95 ? 'Let' : '';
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
    // The floating T. Against a ball behind the short line, wait half a step
    // toward the ball's side, where the straight drive is covered, as long
    // as that spot is clear of the striker's lanes: straight up the wall and
    // across through the middle of the front wall. Against a ball in front,
    // step up and across a little.
    const u = (short - ball[2]) / (L - ball[2]), drift = limit(.16 * (ball[0] - C), -.42, .42);
    const cross = mix(ball[0], C + .3 * (C - ball[0]), u), x = C + drift;
    const open = u > 0 ? x > max(ball[0], cross) + .52 || x < min(ball[0], cross) - .52 : ball[2] > short + .5;
    const float = u > 0 ? [x, 0, short - .3] : [C + drift / 2, 0, short + .25];
    const home = g.yours ? open ? float : blocks(T, ball, .52) ? [C - .68 * fore(ball), 0, short - .42] : T
      : [open && !(g.soft > 1) ? mix(C, float[0], .7) : C, 0, short + (g.lean || 0)];
    if ((g.yours || g.time > .48) && distance(home, ball) > 1.5 && (open || !blocks(home, ball, .52))
        && gap(home, other, ball) > 1 && gap(other, p, home) > .91) {
      return g.yours ? home : between(g.clear, home, .66);
    }
    return g.clear;
  }

  // A reachable early interception beats the bounce. If stretched, chase
  // through the first bounce, including returns off the glass.
  function plan(g) {
    const f = g.shot, start = g.foe.p, read = g.rails >= 2;
    let best = Infinity, target;
    for (const b of f.path) {
      if (b.t < f.wall.t + .13 || b.p[1] > 2.2 || b.t >= f.end - .02 || b.p[2] > L - .45) continue;
      const air = b.t < f.floor.t, cost = distance(start, stance(b.p, fore(b.p))) / g.speed + (read ? .21 : .32) - b.t;
      // A tight rail leaves little room to volley. Hunt the loose ball.
      if (air && (abs(b.p[0] - C) > C - (read ? .33 : .55) || cost > -.1 || b.p[1] < .45)) continue;
      if (cost < best) { best = cost; target = b; }
      if (cost < -.04 && b.p[1] > .14) break;
    }
    return target || f.floor;
  }
  function reply(g, p, edge = 0) {
    const q = .22 + .65 * g.random(), roll = g.random();
    const width = C - abs(p[0] - C), deep = p[2] < short;
    const loose = width > .8 && p[2] > 3.2 && (p[1] > .42 || p[2] > 5.8);
    const behind = g.you.p[2] < short - .5, stretched = distance(g.foe.p, p) > 1.2;
    const air = g.time < g.shot.floor.t;
    let name;
    // Return a serve to length. A punched volley into mid-court is a gift.
    if (g.yours && g.shot.name === 'Serve' && !stretched) name = roll < .62 ? 'Drive' : roll < .86 ? 'Crosscourt' : 'Lob';
    else if (g.fed && !stretched && roll < [.9, .78, .66][g.ease]) name = behind ? 'Drop' : fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive';
    else if (g.rails >= 2 && air && !stretched && roll < min(.5, .1 * g.rails) - .05 * g.ease) name = 'Kill';
    // Once the lob is predictable, cut it short from a balanced high volley.
    else if (g.shot.name === 'Lob' && g.habit >= 3 && air && p[1] > 1 && !stretched && roll < .84 - .14 * g.ease)
      name = p[2] > 2.75 ? 'Kill' : 'Volley';
    else if (loose && !stretched && roll < (behind ? .93 : .72) - .18 * g.ease) {
      // Punish a player stranded behind the T. If they have stepped up,
      // punch the volley past them into the open corner instead.
      name = behind ? (p[1] > .85 && roll < .5 ? 'Kill' : 'Drop')
        : g.you.p[2] > short + .55 ? (fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive')
        : air ? 'Volley' : p[1] > .45 ? 'Kill' : 'Drive';
    } else if (stretched && !deep) {
      // At full stretch up the court: lob to recover, unless you are hanging
      // back or keep sending it short. Then it drops straight back.
      name = p[2] > 5.4 && roll < (behind ? [.6, .45, .25][g.ease] : 0) + (g.soft >= 2 ? .3 : 0) ? 'Drop' : 'Lob';
    }
    else if (roll < (deep ? p[0] < C ? .71 : .59 : .43)) name = 'Drive';
    else if (roll < (deep ? .9 : .76)) name = 'Crosscourt';
    else name = deep ? 'Boast' : behind ? 'Drop' : 'Drive';
    // Less precise finishes leave more of the front wall within reach.
    const x = C - fore(g.you.p) * (q < .22 + .155 * g.ease ? 1.5 : 2.68);
    if (strike(name, p, x, q, 0, !stretched).fault) name = 'Drive';
    // Pressure, tired legs and a lower grade bring loose balls and errors.
    // Now and then the bot simply mishits: more often at Club, at full
    // stretch and on tired legs. A mishit dives at the tin, or sails long
    // off a lob. It is an error or a sitter, never a lucky winner.
    // Soft shots it has read are easy ones: the habit halves its errors.
    const known = g.soft > 1 ? .5 : 1;
    const legs = g.foe.legs, slipped = slip(g, name, p, edge, q, legs, known * [.96, 1.15, 1.5][g.ease]);
    if (g.random() < known * [.006, .015, .03][g.ease] * (1 + 2.5 * edge + 1.5 * (1 - legs))) {
      slipped[0] = name === 'Lob' ? .2 + .3 * g.random() : -(name === 'Drive' || name === 'Crosscourt' ? .25 + .5 * g.random() : .15 + .3 * g.random());
    }
    return strike(name, p, x, q, 0, !stretched, 0, ...slipped);
  }

  const shotsByKey = { u: 'Boast', i: 'Kill', j: 'Drive', ' ': 'Drive', k: 'Drop', l: 'Lob' };
  const arrows = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };
  function keyboard(full, canvas) {
    const { s, d, keys } = full;
    d.onkeydown = d.onkeyup = e => {
      const key = arrows[e.key.toLowerCase()] || e.key.toLowerCase(), down = e.type === 'keydown';
      if (down && (e.altKey || e.ctrlKey || e.metaKey)) return;
      const pick = shotsByKey[key], aim = key === 'a' ? -1 : key === 'd' ? 1 : 0;
      if (!pick && !['w','a','s','d'].includes(key)) return;
      // A quick serve can arrive before the zoom has drawn its first frame.
      const g = s.game || game(s, performance.now()), serving = g.serving || g.crossing;
      if (down && pick && serving && !serves[pick]) return;
      if (e.target !== canvas) {
        // After Tab the focus sits on a button. A play key brings it back
        // to the court. Space is left alone there: it presses the button.
        if (!down || key === ' ' || g.over) return;
        canvas.focus({ preventScroll: true });
      }
      e.preventDefault();
      if (e.repeat || g.over) return;
      if (!pick) {
        if (down) keys.add(key);
        else keys.delete(key);
        s.help?.querySelector('[data-move="' + key + '"]')?.classList.toggle('down', down);
        s.dir = [keys.has('d') - keys.has('a'), keys.has('w') - keys.has('s')];
        if (aim) {
          if (down && serving && g.choose) s.swap = aim;
          s.heldAim = down ? aim : s.dir[0];
          if (s.heldAim && !g.pause && (!g.yours || s.next)) {
            s.aim = s.heldAim;
            highlight(s);
          }
        }
      } else if (!down && s.held === key) {
        // Letting go fixes the power. A tap is a soft, safe swing.
        s.held = '';
        s.release = g.w;
      }
      if (!down) return;
      s.keyed = true;
      if (s.away) full.resume?.();
      else if (g.serving) full.wake?.();
      if (s.away) {
        if (!s.audio) s.audio = sound();
        s.audio.mute(s.silent);
      }
      s.waiting = s.away = s.idle = false;
      // A key pressed while the bot is still swinging is kept for the reply.
      if (pick && (!g.pause || serving)) {
        s.next = pick;
        s.held = key;
        s.press = g.w;
        s.release = null;
        if (g.yours && !g.pause && s.heldAim) s.aim = s.heldAim;
        highlight(s);
      }
    };
  }

  const serves = { Drive: 'Serve', Lob: 'Lob', Kill: 'Hard' };
  function highlight(s) {
    if (!s.help) return;
    const g = s.game, tip = g.tip, note = s.help.querySelector('.court-tip');
    // While you serve, the three serve keys carry their serve names.
    const serving = g.server && (g.serving || g.crossing || s.waiting);
    const choice = s.next || g.pick;
    s.help.querySelectorAll('kbd[data-shot], kbd[data-aim]').forEach(k => {
      const shot = k.dataset.shot, active = k.dataset.aim ? +k.dataset.aim === s.aim : shot === choice;
      k.classList.toggle('armed', active && (!g.pause || serving) && !s.away);
      if (!shot) return;
      k.classList.toggle('tip', !!tip && !choice && tip[0].includes(k.textContent));
      const name = ' ' + (serving && serves[shot] || shot);
      if (k.nextSibling.data !== name) k.nextSibling.data = name;
      k.parentNode.classList.toggle('off', serving && !serves[shot]);
    });
    // Before the first serve, say whether this level has the coach.
    const text = tip?.[1] || (s.waiting && s.level && !g.over ? 'No coach at this level' : '');
    if (note && note.textContent !== text) note.textContent = text;
    const hint = s.help.querySelector('.court-cue'), instruction = cue(s, serving);
    if (hint && hint.textContent !== instruction) hint.textContent = instruction;
  }

  // Keep the last shot or referee's call visible. This line explains the
  // next action separately, even when the player picks it before the bot hits.
  function cue(s, serving) {
    const g = s.game;
    if (s.away && !s.waiting || g.over) return '';
    if (s.next && (g.yours || serving)) return (serving ? serves[s.next] : s.next) + ' queued';
    if (serving) return s.waiting ? 'A or D to choose your box' : g.crossing
      ? (g.choose ? 'A/D picks the box · ' : '') + 'J to queue a serve' : 'Serves travel diagonally';
    if (s.waiting || g.pause || g.shot.fault) return '';
    const opening = g.points + g.bot < 2;
    if (g.yours) return opening ? 'Pick your next shot early to queue it' : '';
    if (!g.pick) return opening ? 'Your return · Tap a shot once to run and swing' : 'Your return';
    if (!g.preview?.contact) return '';
    if (g.charge >= 2 / 3) return g.pick === 'Drop' ? 'Firm drop · Lands deeper'
      : g.pick === 'Lob' ? 'Attacking lob · Flatter arc' : 'Power shot · Less control';
    return opening ? 'A or D to aim · Change until contact' : '';
  }

  const volleyAt = (f, t, p, feet) => t > f.wall?.t && t < f.floor.t
    && p[1] > .48 && p[1] < 2.2 && distance(feet, p) < 1.12;
  const reachAt = (f, t) => f.end - t < .14 ? REACH : 1.37;
  const power = g => .4 + .6 * (g.charge || 0);
  // A late choice is helped by a harder sprint, so slow hands still reach the ball.
  const REACT = .3, dash = g => min(7.3, 3.3 / max(.4, 1.1 - max(REACT, g.at || 0)));

  const stretch = (a, p) => smooth(1.15, REACH, distance(a.p, p));
  // Advance both players one step. The landing guide uses this same chase,
  // including clearance, tiring legs, volleys and the last step for a drop.
  function pursue(g, a, b, step, steer) {
    const f = g.shot, auto = g.yours, walked = [a.step, b.step];
    const target = g.target || f.path[f.path.length - 1];
    const p = g.ball, at = target.t + (auto ? 0 : .055);
    // A shot key commits the feet to the interception, never the ball.
    // No cursor test: a ball within the racket span is playable.
    const volley = !auto && g.pick && !f.fault && volleyAt(f, g.time, p, a.p);
    const aim = g.time > at || volley ? p : target.p;
    const ready = auto || g.pick;
    // Your feet need a moment to read the bot's shot, as the bot's do
    // yours. A key pressed early, or before the bot swings, gains nothing
    // on one pressed in that moment.
    const chase = auto || g.pick && g.time > REACT;
    const goal = chase ? stance(aim, fore(aim)) : steer || (gap(b.p, a.p, T) > .85 ? T : a.p);
    const contact = g.preview?.contact;
    a.next = ready ? max(0, (contact?.t ?? at) - g.time) : 9;
    a.aim = contact?.p || aim;
    if (g.time > .045) {
      // If a volley gets past the opponent, clear the deeper contact.
      const meeting = auto && g.time > at ? place(f, g.time + .32) : target.p;
      if (auto && g.time > at && g.time - step <= at) g.clear = clearSpot(b.p, a.p, place(f, at + .55));
      let recovery = recover(g, a, b, meeting);
      if (auto && steer && gap(steer, a.p, meeting) > 1 && !blocks(steer, meeting, .5)) recovery = steer;
      run(b, recovery, a.p, auto ? 5.7 : 4.9, step);
    }
    if (!auto || g.time > g.delay) {
      const free = run(a, goal, b.p, (auto ? g.speed : chase ? dash(g) : 5.7) * pace(a), step);
      if (ready && !free && distance(a.p, goal) > .35) g.blocked += step;
      else g.blocked = max(0, g.blocked - step);
    }
    tire(a, walked[0], step);
    tire(b, walked[1], step);
    const span = distance(a.p, p);
    // Plant for a controlled shot when possible, but allow a full
    // stretch to rescue the ball before the second bounce.
    if (!ready || f.fault || (g.time < at && !volley) || p[1] > 2.25 || p[2] > L - .42 || span > (auto ? 1.31 : reachAt(f, g.time))) return;
    // If there is time, take a final step instead of clipping a soft
    // shot into the tin at the very edge of the swing.
    if (!auto && (g.pick === 'Drop' || g.pick === 'Kill') && span > 1.29
        && g.time < at + .19 && f.end - g.time > .12) return;
    return volley ? 'volley' : 'bounce';
  }

  function intercept(g) {
    const f = g.shot, sim = { ...g }, a = { ...g.you }, b = { ...g.foe };
    // Match the recent frame cadence. Check again near contact in case it changes.
    const frame = max(.008, g.dt);
    let left = frame;
    while (sim.time < f.end) {
      const step = min(left, .012);
      left -= step;
      if (left < .00001) left = frame;
      sim.time += step;
      if (sim.time >= f.end) break;
      const p = sim.ball = place(f, sim.time);
      if (pursue(sim, a, b, step)) return { p, t: sim.time, edge: stretch(a, p) };
    }
  }
  function forecast(g, aim, key) {
    // An aim or power change alters the launch, not the approach.
    const old = g.preview, pick = g.pick;
    const contact = old?.pick === pick && g.time < old.retry ? old.contact : intercept(g);
    const at = contact?.t ?? g.shot.end;
    const retry = at - g.time > .18 ? at - .16 : min(at, g.time + .05);
    const shot = contact && playerShot(pick, contact.p, aim, contact.edge, power(g));
    return { key, pick, aim, contact, retry, name: shot?.name || pick, landing: !shot?.fault && shot?.floor?.p };
  }

  // The coach reads the ball and the bot, and names the percentage shot.
  // Returns the keys to light and a line to show. Club level only.
  function advise(g) {
    const f = g.shot, b = f.floor?.p;
    if (!b || f.fault) return null;
    const bot = g.foe.p[2], rush = distance(g.you.p, b) / max(.3, f.floor.t);
    if (g.you.legs < .4 && rush > 2.6) return ['L', 'Legs are going. Lob to recover'];
    if (rush > 4.3) return ['L', 'At full stretch. Lob to buy time'];
    if (b[2] > 6.3) return bot < short ? ['K', 'Bot is deep. Drop it short'] : ['JL', 'Bot is close. Go deep past it'];
    if (b[2] > 3.4 && abs(b[0] - C) < 2.1 && bot < short - .3) return ['IK', 'Loose ball. Kill it or drop'];
    if (b[2] < 3 && bot < 3.3 && fore(g.foe.p) === fore(b)) return ['UJ', 'Bot hit from deep. Boast it short'];
    if (bot > short + .9) return ['JL', 'Bot is forward. Hit behind it'];
    if (g.foe.legs < .45) return ['JK', 'Bot is tiring. Keep it running'];
    return ['J', 'Drive deep down the wall'];
  }

  // During the break, explain the last miss while the call is still visible.
  function review(g, reason) {
    if (reason === 'Two bounces') {
      if (!g.pick) return 'Tap J once when the bot hits. Your feet follow';
      if (g.at > .6) return 'Pick sooner. You can change before contact';
      if (g.soft > 1 || g.habit > 1) return 'The bot reads repeats. Vary your length';
      return 'Recover to the T. Release the move keys';
    }
    if (reason === 'Stroke') return 'Clear the bot’s swing. Let go of the move keys';
    if (g.shot.name === 'Serve') return 'J serves safely to length';
    if (reason === 'Out') return 'Try a lower shot. J drives deep';
    return 'Too low. Try a lob with L to buy time';
  }

  // Stable totals and a separate call. No layout reads during a rally.
  const levels = ['Club', 'Competitive', 'Pro'];
  function say(s, text, decision = false) {
    const tag = s.tag, small = tag.querySelector('small'), g = s.game;
    tag.classList.add('is-playing');
    if (!small.firstElementChild) small.innerHTML = '<span class="court-score"></span><span class="court-rally"></span><span class="court-bot"></span><span class="court-pace"></span><span class="court-legs">Your legs<i></i>Bot legs<i></i></span>';
    g.bars = small.children[4]?.children;
    const stats = ['You ' + g.points, 'Rally ' + (g.rally || 0), 'Bot ' + g.bot, 'Shot ' + (g.shot ? g.shot.kmh + '\u2009km/h' : '–')];
    stats.forEach((label, i) => {
      const cell = small.children[i];
      if (cell && cell.textContent !== label) cell.textContent = label;
    });
    if (s.note) {
      const stage = max(g.points, g.bot) < 10 ? 'Game to 11' : g.points === g.bot ? 'Win by two'
        : 'Game ball for ' + (g.points > g.bot ? 'you' : 'bot');
      const label = g.pause || s.waiting ? g.server ? 'You serve' : 'Bot serves' : levels[s.level];
      const heading = g.over ? 'Game over' : stage + ' · ' + label;
      if (s.note.textContent !== heading) s.note.textContent = heading;
      if (decision) s.status.textContent = text + '. ' + stats[0] + ', ' + stats[2];
      else if (/^(Paused|You are|Your serve ·)/.test(text)) s.status.textContent = text;
      else if (/^Paused/.test(s.status.textContent)) s.status.textContent = 'Resumed. ' + stats[0] + ', ' + stats[2];
    }
    if (tag.dataset.call !== text) tag.dataset.call = text;
    tag.toggleAttribute('data-decision', decision);
    highlight(s);
    s.report?.();
  }
  const startBall = side => [C + side * 2.1, 1.15, 3.35];
  const serviceStance = side => [C + side * 1.46, 0, 3.12];
  const waits = side => [C - side * 1.2, 0, 3.5];
  // You serve first, from the right box. The winner of a game serves first
  // in the next, so a rematch after a loss opens with the bot's serve.
  function fresh(s, t) {
    let seed = s.seed || 1731;
    const side = s.botFirst ? -1 : 1, here = player(serviceStance(side));
    return { t, w: 0, time: 0, ball: startBall(side), side, points: 0, bot: 0, centre: 0, played: 0, volleys: 0, gone: 0,
      server: !s.botFirst, choose: true, pause: -9, since: 0, best: 0, top: 0, fast: 0, habit: 0, stat: [0, 0, 0, 0], breakdown: {},
      ease: s.level === 2 ? 0 : s.level === 1 ? 1 : 2,
      you: s.botFirst ? player([C - side * .85, 0, 3.6]) : here, foe: s.botFirst ? here : player(waits(side)),
      random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  }
  function game(s, t) {
    if (!s.game) s.game = fresh(s, t);
    const g = s.game, dt = limit((t - g.t) / 1000, 0, .08), { you, foe } = g;
    if (!dt && g.spot) return g;
    g.dt = dt;
    g.t = t;
    if (g.over) {
      g.w = min(g.pause + .4, g.w + dt);
      g.dt = 0;
      return g;
    }
    // Frozen before the first key and whenever the court loses focus.
    if (s.away && g.spot) {
      if (!g.away) {
        g.away = s.tag.dataset.call || ' ';
        say(s, !s.waiting ? (s.idle ? 'Paused, you were away' : 'Paused') + ' · Any play key resumes · Esc exits'
          : g.server ? 'You are amber, on the right · Press J to serve' : 'You are amber · Bot serves first · Press J to start');
      }
      g.dt = 0;
      return g;
    }
    if (g.away) { say(s, g.away, !!g.pause); g.away = ''; }
    const score = word => say(s, word, !!g.pause);
    const send = (shot, yours) => {
      const hitter = yours ? you : foe, receiver = yours ? foe : you, name = shot.name;
      // Plant on the striking foot before pushing back out of the lunge.
      hitter.hit = g.w;
      hitter.vx *= .25;
      hitter.vz *= .25;
      hitter.contact = g.ball;
      if (!s.away) s.audio?.hit('racket', name === 'Drop' ? .4 : .5 + shot.kmh / 220);
      g.impact = 0;
      g.previous = name !== 'Serve' && { shot: g.shot, time: g.time };
      g.shot = shot;
      g.pick = g.preview = g.tip = null;
      g.charge = g.at = 0;
      g.rally = name === 'Serve' ? 1 : g.rally + 1;
      g.time = 0;
      g.yours = yours;
      g.blocked = 0;
      if (yours) {
        if (name === 'Serve') s.keyed = false;
        s.aim = 0;
        if (!shot.fault) g.top = max(g.top, shot.kmh);
        // Count actual contacts, including the serve. A volley is recorded
        // under the shot played, and a changed choice never counts twice.
        (g.breakdown[name] ||= [0, 0, 0])[0]++;
        // Repeat a shot and the bot reads it: it starts sooner, runs
        // harder and waits where that shot lands. Serves do not count.
        if (name !== 'Serve') {
          g.habit = name === g.last ? g.habit + 1 : 1;
          g.last = name;
        }
        const read = name === 'Serve' ? 0 : min(3, g.habit - 1);
        g.rails = name === 'Drive' ? g.habit : 0;
        // Drops and boasts both drag the bot forward, so it counts them together.
        g.soft = name === 'Drop' || name === 'Boast' ? (g.soft || 0) + 1 : name === 'Serve' ? g.soft || 0 : 0;
        g.speed = [3.86, 3.7, 3.3][g.ease] + .2 * read;
        g.delay = (name === 'Drop' ? .18 : name === 'Drive' ? [.23, .26, .34][g.ease] : [.22, .24, .27][g.ease]) - .06 * read;
        if (g.ease && name !== 'Serve') g.delay += .07 * g.ease * g.random();
        // Play it short while the bot already stands up the court and it is
        // on the ball early, with the whole court behind you to hit into.
        g.fed = (name === 'Drop' || name === 'Boast') && foe.p[2] > short + .5;
        if (g.fed) g.delay *= .5;
      } else {
        if (s.heldAim) s.aim = s.heldAim;
        g.since = g.w;
        if (!shot.fault) g.fast = max(g.fast, shot.kmh);
      }
      g.lean = g.soft >= 2 ? min(1.3, .45 * g.soft) : g.habit < 2 ? 0 : g.last === 'Lob' ? -1.1 : g.last === 'Drive' ? -.5 : g.last === 'Crosscourt' ? 0 : .45;
      g.target = shot.fault ? null : yours ? plan(g) : shot.floor;
      const meeting = g.target && (yours ? g.target.p : place(shot, g.target.t + .07));
      g.clear = meeting ? clearSpot(hitter.p, receiver.p, meeting) : T;
      if (!yours && !s.level) g.tip = advise(g);
      score(name === 'Serve' ? yours ? 'Your serve' : 'Bot serves' : (yours ? 'You' : 'Bot') + ' · ' + name);
    };
    const finish = (won, reason) => {
      g.pause = g.w;
      s.aim = 0;
      s.next = null;
      s.held = '';
      g.tip = !s.level && !won && reason !== 'Let' ? ['', review(g, reason)] : null;
      g.pick = g.preview = null;
      g.charge = 0;
      g.best = max(g.best, g.rally);
      // A breather between points gives most of the legs back, not all.
      for (const o of [you, foe]) o.legs = mix(o.legs, 1, .6);
      g.let = reason === 'Let';
      if (g.let) { g.choose = false; score('Let · No point, replay'); return; }
      // Tally clean winners and the loser's own mistakes. A stroke is neither.
      if (reason === 'Two bounces') g.stat[won ? 0 : 1]++;
      else if (reason !== 'Stroke') g.stat[won ? 3 : 2]++;
      if (g.yours && reason !== 'Stroke') g.breakdown[g.shot.name][won ? 1 : 2]++;
      if (won) g.points++;
      else g.bot++;
      if (!s.away) s.audio?.tone(won);
      g.side = won === g.server ? -g.side : fore(won ? you.p : foe.p);
      // Hold serve and the boxes alternate. Win it back and the box is yours to pick.
      g.choose = won !== g.server;
      g.server = won;
      if (max(g.points, g.bot) >= 11 && abs(g.points - g.bot) >= 2) {
        g.over = true;
        score(reason + (won ? ' · You win' : ' · Bot wins'));
        return;
      }
      score(reason + (won ? ' · You +1' : ' · Bot +1'));
      // Two points lost in a row without a key touched: the player has
      // stepped away. Hold the match for them instead of playing it out.
      g.idle = won || s.keyed ? 0 : (g.idle || 0) + 1;
      s.keyed = false;
      if (g.idle > 1) { g.idle = 0; s.idle = true; s.rest?.(); }
    };
    // J serves to a length, L lobs it high and soft, I hits it hard and low.
    const serve = kind => {
      g.pause = g.gone = 0;
      g.serving = false;
      g.ball = startBall(g.side);
      const q = g.server ? kind === 'Lob' ? 0 : kind === 'Kill' ? 1 : .5 : g.bot && g.random() < .2 ? 0 : .5;
      const width = g.server ? q > .7 ? 2.1 : q ? 2.5 : 2.3 : g.bot ? 1.2 + 1.35 * g.random() : .64;
      // Your length serve is safe. The hard one can dip under the service
      // line and the lob can drift over the out line, about one in ten.
      const miss = g.server && q !== .5 && g.random() < .1 ? (q ? -1 : 1) * (.32 + .2 * g.random()) : 0;
      send(strike('Serve', g.ball, C - g.side * width, q, 0, false, 0, miss), g.server);
    };
    g.w += dt;
    if (!g.shot || g.pause) {
      const wait = g.w - g.pause, a = g.server ? you : foe, b = g.server ? foe : you;
      g.gone = smooth(.12, .38, wait) * (1 - smooth(.55, .85, wait));
      // Leave the call alone. Once the old ball fades, a fresh tap can
      // prepare the next serve. A direction held over from play cannot.
      if (g.shot && wait > .55 && g.server && !g.serving && !g.crossing) {
        g.crossing = true;
        highlight(s);
      }
      if (s.swap && s.swap !== g.side) {
        g.side = s.swap;
        g.serving = false;
        g.crossing = true;
        if (wait > 2.45) score('Your serve · ' + (g.side < 0 ? 'Left' : 'Right') + ' box');
      }
      s.swap = 0;
      run(a, serviceStance(g.side), b.p, 5.3, dt);
      run(b, waits(g.side), a.p, 5, dt);
      if (wait > .48) {
        const [x, , z] = a.p;
        g.ball = [x + limit(x - C, -.64, .64), 1.15, z + .23];
      }
      if (wait > 2.45 && distance(a.p, serviceStance(g.side)) < .1) {
        if (!g.server) serve();
        else {
          if (s.next) {
            const pick = s.next;
            s.next = null;
            g.crossing = false;
            serve(pick);
          } else if (!g.serving) {
            g.crossing = false;
            g.serving = true;
            if (!s.level) g.tip = ['J', 'Coach: J is the safe serve.\nL and I can miss'];
            score('Your serve · ' + (g.choose ? 'A/D picks the box · ' : '') + 'J serve · L lob · I hard');
          }
        }
      }
    } else {
      const f = g.shot, auto = g.yours, a = auto ? foe : you, b = auto ? you : foe;
      if (s.next && !auto) {
        if (!g.pick) g.at = g.time;
        g.pick = s.next;
        s.next = null;
      }
      const dir = s.aim || 0;
      if (!auto && g.pick && !f.fault) {
        // Power builds while the key is held, counted from the bot's swing.
        g.charge = clamp(((s.held ? g.w : s.release ?? g.w) - max(s.press ?? 0, g.since)) / .45);
        const key = g.pick + dir + (g.charge * 6 | 0);
        if (g.preview?.key !== key || g.time >= g.preview.retry) {
          g.preview = forecast(g, dir, key);
          score((g.preview.contact ? 'Ready · ' : 'Chasing · ') + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : ''));
        }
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
        const p = g.ball, hit = pursue(g, a, b, step, manual && steer);
        const ready = auto || g.pick;
        if (g.time >= f.end) {
          if (!f.fault && g.rally > 1 && ready && g.blocked > .1 && distance(a.p, p) < 2) finish(false, 'Let');
          else finish(f.fault ? !auto : auto, f.fault || 'Two bounces');
          break;
        }
        if (!hit) continue;
        const edge = stretch(a, p), q = power(g);
        const shot = auto ? reply(g, p, edge)
          : playerShot(g.pick, p, dir, edge, q, ...slip(g, g.pick, p, edge, q, you.legs));
        // The server has had time to clear: no let on the return of serve.
        const stop = call(b.p, p, shot);
        if (stop && (stop !== 'Let' || g.rally > 1)) finish(!g.yours, stop);
        else {
          if (!g.yours && hit === 'volley') g.volleys++;
          send(shot, !g.yours);
        }
      }
    }
    if (g.previous && g.time > .22) g.previous = null;
    // Move the two legs bars in steps, and only when they change.
    if (g.bars) [you, foe].forEach((o, i) => {
      const v = Math.round(o.legs * 20) / 20;
      if (o.seen !== v) g.bars[i].style.setProperty('--v', o.seen = v);
    });
    g.spot = court(s)(...g.ball);
    return g;
  }

  const mint = PALE.join(','), navy = '4,16,30', RED = '255,78,83';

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
      // The side walls stand as high as the front wall, as on a real
      // court. That leaves each sloping out line as a line on a wall, and a
      // ball above it is seen to strike wall, not air.
      const top = P(i, front, 0);
      fill([u, top, h], fade(h, top, ink(mint, .07), ink(mint, .02)));
      line([u, top, h], ink(mint, .34), 1);
    }
    fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, L), P(0, 0, L)],
      fade(wall, back, ink(mint, 0), ink(mint, .06), ink(mint, 0)));
    // Light only the serving box. Let the colour fall away at contact.
    const serve = g.pause ? smooth(.5, .85, g.w - g.pause) : g.rally === 1 ? 1 - smooth(0, .32, g.time) : 0;
    if (serve) {
      const side = g.side < 0 ? 0 : W, edge = side - g.side * COURT.box, z = short - COURT.box;
      const box = [P(side, 0, short), P(edge, 0, short), P(edge, 0, z), P(side, 0, z)];
      const colour = g.server ? AMBER : mint;
      fill(box, ink(colour, .19 * serve));
      line(box.slice(1), ink(colour, serve), 2);
    }
    c.restore();
  }

  // A limb of two parts from `a` towards `end`, folded to the `pole` side.
  // Returns the middle joint and the end it reaches. An arm never
  // stretches. A leg (`give`) straightens and then lengthens, so its foot
  // stays on the floor.
  function fold(a, end, la, lb, pole, give) {
    const v = end.map((n, i) => n - a[i]), d = hypot(...v) || 1e-6, u = v.map(n => n / d);
    const far = d > la + lb, s = far && give ? d / (la + lb) : 1, r = far ? la + lb : max(d, abs(la - lb));
    const along = far ? la * s : (la * la - lb * lb + r * r) / (2 * r), out = sqrt(max(0, la * la * s * s - along * along));
    const dot = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2], q = pole.map((n, i) => n - dot * u[i]), ql = hypot(...q) || 1;
    return [a.map((n, i) => n + u[i] * along + q[i] / ql * out), far && !give || d < r ? a.map((n, i) => n + u[i] * r) : end];
  }

  // A last-second change of contact must not move both feet in one frame.
  function plantFeet(o, step, dt) {
    const from = o.feet || o.p, d = distance(from, step);
    return o.feet = d > 9 * dt ? between(from, step, 9 * dt / d) : step;
  }

  // Both players are right-handed, and each is a jointed body standing in
  // the court, seen from behind. Waiting, it is square to the front wall.
  // For a ball on its right it turns to the right wall and plays a
  // forehand with the near arm. For a ball on its left it turns to the
  // left wall and plays a backhand: the right shoulder leads and the right
  // arm swings from the far side of the body. The feet, the cap's peak and
  // the shoulders all turn with it. The stride advances by distance
  // travelled. On contact the racket's sweet spot meets the actual ball.
  function figure(P, g, o, v) {
    const gold = o === g.you, light = gold ? '255,197,111' : mint;
    const age = g.w - o.hit, wait = g.pause && g.w - g.pause, receive = g.time && wait < .2 && gold !== g.yours;
    const serve = g.server === gold && smooth(.48, 1.2, wait);
    const aim = age < .28 ? o.contact : serve ? g.ball : receive && o.aim;
    const strike = age < .28 ? smooth(.28, .018, age) : receive ? smooth(.19, 0, o.next + wait) : serve;
    // The server holds the ball out from a wide, planted stance.
    const plant = serve || (g.server === gold && g.shot?.name === 'Serve' ? strike : 0);
    // Step into a wide contact. Taper the step beyond reach, and unwind
    // after a miss before the players walk back to their service positions.
    const d = aim && distance(o.p, aim);
    const step = d > .85 && !plant ? between(o.p, aim, strike * min(1, d - .85, 4 / d ** 3) / d) : o.p;
    const [x, , z] = plantFeet(o, step, g.dt);
    const k = P.scale(z), running = min(1, hypot(o.vx, o.vz) / 3.8);
    // -1 is turned to the left wall, 1 to the right wall, 0 square on. A
    // ball in line with the body stays on the side already chosen.
    const turn = aim ? aim[0] < x - .1 * (o.facing || 0) ? -1 : 1 : 0;
    const side = o.facing = mix(o.facing ?? turn, turn, 1 - exp(-g.dt / .09));
    const bend = strike * (aim ? clamp(1 - aim[1]) : 0), last = o.bend || 0;
    const lunge = o.bend = last + limit(bend - last, -2.2 * g.dt, 7 * g.dt), stride = sin(o.step) * running;
    const h = .86 - .3 * lunge - .05 * abs(stride) + .014 * sin(g.t / 420 + gold * 2);
    const ready = receive ? -.52 - .28 * smooth(.27, .11, o.next) : -.52;
    const swing = mix(1.45 * smooth(0, .15, age), ready, smooth(.15, .46, age));
    // The swing in three numbers: how far the racket is taken back, how
    // far it has followed through, and which stroke it is.
    const back = clamp(-swing / .8) * (1 - strike), through = smooth(0, .12, age) * smooth(.6, .34, age), fore = clamp(side), hand = clamp(-side);
    // The hips turn with the feet. The shoulders coil further for the
    // backswing and open to the front wall on the follow-through.
    const yaw = -1.2 * side, coil = yaw * (1 + .3 * back - .8 * through * (1 - strike));
    const frame = a => [[cos(a), 0, sin(a)], [-sin(a), 0, cos(a)]];
    const [hipsR] = frame(yaw), [R, F] = frame(coil);
    // A point given as right, up and forward of `p` in the shoulders' frame.
    const from = (p, r, u, f) => [p[0] + r * R[0] + f * F[0], p[1] + u, p[2] + r * R[2] + f * F[2]];
    const blend = (...pairs) => [0, 1, 2].map(i => pairs.reduce((sum, [w, p]) => sum + w * p[i], 0));
    const flat = p => P(p[0], p[1], max(.04, p[2]));
    const lean = (.22 * lunge - .12 * plant) * side, tip = cos(yaw);
    const hip = [x + (.15 * lunge - .12 * plant) * side, h, z];
    let chest = [x + lean + .04 * side, h + .5 - .16 * lunge, z + .09 * tip];
    let head = [x + lean + (.07 + .16 * lunge) * side, h + .7 - .24 * lunge, z + .16 * tip];
    // Where the racket's sweet spot is when no ball is being met: out to
    // the right while waiting, back over a shoulder before a stroke, and
    // high in front after it.
    // After a stroke the racket comes down to where it waits, not back to
    // the backswing.
    const local = (dx, u, dz) => [dx * R[0] + dz * R[2], u, dx * F[0] + dz * F[2]];
    const idle = 1 - fore - hand, early = smooth(.28, .6, age), spent = (1 - through) * (1 - early), taken = (1 - through) * early;
    const key = blend([idle + (fore + hand) * spent, [.58, .2, .2]],
      [fore * taken, [.4, .56 + .16 * back, -.55]], [fore * through, local(.55, .3, .6)],
      [hand * taken, [-.25, .54 + .12 * back, -.55]], [hand * through, local(-.85, .22, .45)]);
    let to = from(chest, ...key);
    if (aim && strike) {
      // The racket head lags: it stays back until late, then comes round
      // low and behind the ball. After the ball it leaves faster than the
      // body does, out towards the front wall.
      const way = hand - fore, s = strike * strike;
      const round = age < .28 ? between(to, aim, .5) : from(chest, key[0], -.3, key[2]);
      to = to.map((n, i) => (1 - s) * (1 - s) * n + 2 * s * (1 - s) * round[i] + s * s * aim[i]);
      // At full stretch the hitting shoulder goes with the racket.
      const reach = from(chest, .2, 0, 0), gap = hypot(...to.map((n, i) => n - reach[i])), more = min(.45, max(0, gap - 1.1)) / gap;
      chest = chest.map((n, i) => n + (to[i] - reach[i]) * more);
      head = head.map((n, i) => n + (to[i] - reach[i]) * more * .7);
    }
    const shoulder = from(chest, .2, 0, 0), other = from(chest, -.2, 0, 0);
    const span = hypot(...to.map((n, i) => n - shoulder[i]));
    const [grip, centre] = fold(shoulder, to, limit(span - .3, .34, .66), .46, [.7 * F[0], -1, .7 * F[2]]);
    const [elbow] = fold(shoulder, grip, .36, .33, [-.5 * F[0], -1, -.5 * F[2]]);
    // The free hand: forward in a forehand's backswing, behind the body for
    // balance in a backhand, low and loose otherwise.
    const palm = from(chest, ...blend([idle, [-.36, -.3, .16]],
      [fore * (1 - through), [-.3 - .15 * strike, -.25 + .1 * strike, .45 - .8 * strike]], [fore * through, [-.34, -.3, .1]],
      [hand * (1 - through), [-.2 - .3 * strike, -.5 + .4 * strike, .1 - .55 * strike]], [hand * through, [-.5, -.12, -.3]]));
    const [crook] = fold(other, palm, .36, .33, [-.5 * F[0], -1, -.5 * F[2]]);

    const edge = ink(light), fine = limit(k * .037, .78, 1.23);
    // The player's colour laid over the dark body, as one solid colour.
    const tone = a => 'rgb(' + light.split(',').map((n, i) => mix(+navy.split(',')[i], +n, a) | 0) + ')';
    // The page's own line art: dark limbs with a lit outline, and a shirt,
    // shorts and cap in tints of the player's colour.
    const skin = tone(.05), big = 1.1, cloth = tone(.2);
    // Outline every part of a group, then fill every part, so the parts
    // join as one silhouette with no seam at a knee or an elbow.
    const body = (parts, alpha = 1) => {
      for (const [points, width] of parts) line(points, ink(light, alpha), width * big * k + fine * 1.7);
      for (const [points, width] of parts) line(points, skin, max(.5, width * big * k));
    };
    c.save();
    c.globalAlpha = v;
    c.lineCap = c.lineJoin = 'round';
    const ground = P(x, 0, z);
    oval(ground, k * (.58 + .26 * lunge), k * .12, ink(navy, .48));
    glow(ground, k * .87, k * .25, light, .13);
    // Legs. Turned to a side wall, the far leg steps across to the ball
    // and the near leg trails. Thighs are thicker than calves and calves
    // than ankles, so the legs read as legs and not as sticks.
    const legs = [-1, 1].map(j => {
      const lead = lunge * clamp(.5 - j * side), trail = lunge - lead, pace = stride * j;
      const spread = .28 + .15 * plant + .11 * abs(pace), turned = abs(side);
      const fz = max(.04, z + j * spread * sin(yaw) * .5 + .32 * pace + .1 * lead);
      const [, toes] = frame(yaw - .35 * j * (1 - abs(side))), lift = .16 * max(0, -pace) + .07 * trail;
      const socket = hip.map((n, i) => n + j * .09 * hipsR[i]);
      // The trailing foot goes back until its leg is all but straight, so
      // the knee only ever bends forwards. The leading foot stops short of
      // the ball.
      const far = sqrt(max(.01, .8 - (h - .07 - lift) ** 2 - (fz - socket[2]) ** 2)) - side * (socket[0] - x);
      const out = min(.25 + .12 * plant + .5 * lead + max(0, far - .25) * clamp(2 * trail), lead && aim ? max(.25, abs(aim[0] - x) - .42) : 9);
      const fx = limit(x + j * (spread * (1 - turned) - turned * out) + .08 * pace, .16, W - .16);
      const ankle = [fx, .07 + lift, fz];
      const [knee] = fold(socket, ankle, .47, .45, [toes[0] + j * .22 * hipsR[0], .3, toes[2] + j * .22 * hipsR[2]], true);
      return { fx, fz, lift, toes, top: flat(socket), knee: flat(knee), foot: flat(ankle), far: fz };
    }).sort((a, b) => b.far - a.far);
    for (const { fx, fz, lift } of legs) oval(P(fx, 0, fz), k * .19, k * .045, ink(navy, .8 - 3 * lift));
    legs.forEach(({ fx, fz, lift, toes, top, knee, foot }, n) => {
      const calf = between(knee, foot, .42);
      body([[[top, knee], .118], [[knee, calf], .1], [[calf, foot], .076]], n ? .95 : .6);
      // Bright trainers that point the way the player faces.
      const sole = P(fx, .045 + lift, fz), toe = [sole[0] + .14 * toes[0] * k, sole[1] - .045 * toes[2] * k];
      line([[sole[0] - .05 * toes[0] * k, sole[1] + .016 * toes[2] * k], toe], edge, .08 * big * k);
      oval(toe, .052 * big * k, .042 * big * k, edge);
    });
    // Shorts: one cut of cloth over both thighs.
    for (const colour of [edge, cloth]) {
      for (const { top, knee } of legs) line([top, between(top, knee, .42)], colour, .15 * big * k + (colour === edge ? fine * 1.7 : 0));
    }
    const arm = (a, b, e, band, dim) => {
      body([[[a, b], .08], [[b, e], .058]], dim ? .55 : 1);
      if (band) line([between(b, e, .7), between(b, e, .9)], edge, .066 * big * k);
      line([a, between(a, b, .55)], tone(dim ? .3 : .42), .08 * big * k);
      oval(e, (band ? .04 : .032) * big * k, (band ? .04 : .032) * big * k, edge);
    };
    const trunk = () => {
      const [l, r] = [-.16, .16].map(n => flat(from(chest, n, -.05, 0)));
      const [a, b] = [-.06, .06].map(n => flat(hip.map((m, i) => m + n * hipsR[i] + (i === 1 ? .07 : 0))));
      const shape = [l, r, b, a, l, r], top = flat(chest), low = flat(hip);
      line(shape, edge, .2 * k + fine * 1.7);
      const shirt = fade(top, low, tone(.5), tone(.3));
      line(shape, shirt, .2 * k);
      fill(shape, shirt);
      if (F[2] > .5) line([-.13, .13].map(n => flat(from(chest, n, -.07, 0))), ink(light, (F[2] - .5) * 1.1), fine * 1.6);
      // A head with hair above a headband, and a cap's peak that shows
      // which way the player is looking.
      const at = flat(head), [, look] = frame(yaw * .9), size = 1.1;
      const peak = () => line([flat(head.map((n, i) => n + .08 * look[i] + (i === 1 ? .025 : 0))), flat(head.map((n, i) => n + .23 * look[i] + (i === 1 ? .015 : 0)))], tone(1), .06 * size * k);
      body([[[top, between(top, at, .55)], .08]]);
      if (look[2] > 0) peak();
      const rx = .105 * size * k, ry = .125 * size * k, brim = at[1] + ry * .6 * max(0, look[2]);
      oval(at, rx, ry, skin);
      c.save();
      c.beginPath();
      c.ellipse(...at, rx, ry, 0, 0, TAU);
      c.clip();
      c.fillStyle = tone(.8);
      c.fillRect(at[0] - rx, at[1] - ry, 2 * rx, brim - at[1] + ry);
      line([[at[0] - rx, brim], [at[0] + rx, brim]], edge, fine * 1.5);
      c.restore();
      oval(at, rx, ry, edge, fine);
      if (look[2] <= 0) peak();
    };
    // The racket: a wristband, a wrapped handle, a thin shaft and a slim
    // teardrop head that is widest near the tip.
    const bat = () => {
      const a = flat(grip), b = flat(centre);
      c.save();
      c.translate(...b);
      c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      const u = max(22, k * 1.12), end = -hypot(b[0] - a[0], b[1] - a[1]);
      line([[end, 0], [-.2 * u, 0]], edge, fine * 1.15);
      line([[end - .07 * k, 0], [min(-.2 * u, end + .12 * k), 0]], edge, fine * 2.5);
      c.beginPath();
      c.moveTo(-.24 * u, 0);
      c.bezierCurveTo(-.04 * u, -.05 * u, .19 * u, -.19 * u, .17 * u, 0);
      c.bezierCurveTo(.19 * u, .19 * u, -.04 * u, .05 * u, -.24 * u, 0);
      fill(null, ink(navy, .84));
      line(null, edge, max(1.1, .04 * u));
      c.clip();
      // Both sets of strings share the clip, colour and stroke width.
      c.beginPath();
      for (let i = -6; i <= 6; i++) {
        const j = i * u * .036;
        c.moveTo(-u, j);
        c.lineTo(u, j);
        c.moveTo(j, -u);
        c.lineTo(j, u);
      }
      line(null, ink(light, .55), .5);
      c.restore();
    };
    // Far parts first, so a near arm crosses the body and a far one is
    // hidden by it.
    [[elbow[2], () => arm(flat(shoulder), flat(elbow), flat(grip), 1, elbow[2] > chest[2] + .05)], [centre[2], bat], [chest[2], trunk],
      [crook[2], () => arm(flat(other), flat(crook), flat(palm), 0, crook[2] > chest[2] + .05)]].sort((a, b) => b[0] - a[0]).forEach(part => part[1]());
    c.restore();
    return { grip, centre, elbow, shoulder, palm, side };
  }

  function paint(s, t) {
    const g = game(s, t), v = smooth(.81, 1, s.k);
    if (!v) return;
    const P = court(s), [x, y, z] = g.ball, k = P.scale(z), f = g.shot;
    const lit = v * (1 - g.gone), night = ease(s.dark || 0);
    c.save();
    const walls = [P(0, 0, 0), P(0, rear, 0), P(0, front, L), P(W, front, L), P(W, rear, 0), P(W, 0, 0)];
    if (night) fill(walls, ink(navy, night * .65 * v));
    // A fault lights the line it broke, and the spot, for a moment.
    const end = f?.fault && g.pause > 0 && f.hits[f.hits.length - 1], shown = end ? v * (1 - smooth(.8, 1.4, g.w - g.pause)) : 0;
    if (shown > 0) {
      const [hx, hy, hz] = end.p, i = hx < C ? 0 : W, front2 = end.axis === 2 && hz > C;
      const broke = f.fault === 'Tin' ? [P(0, tin, L), P(W, tin, L)]
        : f.fault === 'Fault' && front2 ? [P(0, service, L), P(W, service, L)]
        : f.fault !== 'Out' ? null : end.axis === 0 ? [P(i, rear, 0), P(i, front, L)] : front2 ? [P(0, front, L), P(W, front, L)] : null;
      if (broke) line(broke, ink(RED, .95 * shown), 3);
      glow(P(hx, hy, hz), 26, 26, RED, .75 * shown);
    }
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
        const red = RED, r = max(10, P.scale(b) * .26), h = .56 * r;
        const diamond = [[u - r, w], [u, w - h], [u + r, w], [u, w + h], [u - r, w]];
        const alpha = g.yours ? 1 - smooth(.2, 1, g.time / f.floor.t) : 1;
        glow([u, w], r * 1.9, r * 1.1, red, .38 * alpha);
        line(diamond, ink(navy, .85 * alpha), 4);
        line(diamond, ink(red, alpha), 2.2);
        oval([u, w], 2.35, 1.7, ink(red, alpha));
      }
      // After the bounce the outer ring closes on the moving ball until
      // the second bounce. The last fraction of the chase is still playable.
      if (f.floor && !g.yours && !g.pause && !f.fault) {
        const u = g.time / f.floor.t, [a, , b] = u < 1 ? f.floor.p : g.ball;
        const mark = P(a, 0, b), r = max(6, P.scale(b) * .33);
        glow(mark, r * 2.6, r, AMBER, .29);
        oval(mark, r, r * .47, ink(AMBER, .98), 1.55);
        if (u < 1) {
          oval(mark, r * .22, r * .1, ink(AMBER));
          const d = r * (2 - u);
          oval(mark, d, d * .47, ink(AMBER, .2 + u * .48), 1);
        } else {
          const left = (f.end - g.time) / (f.end - f.floor.t);
          c.beginPath();
          c.ellipse(...mark, r * 1.45, r * .68, 0, -TAU / 4, TAU * (left - .25));
          line(null, ink(AMBER), 1.8);
        }
      }
    }
    if (g.pick && !g.yours && !g.pause) {
      // Your power ring fills while the shot key is held.
      const [a, , b] = g.you.p, at = P(a, 0, b), r = P.scale(b) * .66;
      oval(at, r, r * .36, ink(AMBER, .3), 1.3);
      c.beginPath();
      c.ellipse(at[0], at[1], r, r * .36, 0, -TAU / 4, TAU * (max(.03, g.charge) - .25));
      // Past two thirds the swing is a full one: fast, and loose. The ring says so.
      line(null, ink(g.charge >= 2 / 3 ? RED : '255,244,224', .95), 2.8);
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

  // The match view's own styles travel with the match, so the homepage
  // carries none of them until Play game is pressed.
  const css = [
    '#intro .is-playing small{position:fixed;inset:49px auto auto 3%;display:grid;width:172px;font:600 25px/1.5 Display,Arial,sans-serif;text-align-last:justify;font-variant-numeric:tabular-nums}',
    '#intro .court-level{position:absolute;left:50%;top:5px;transform:translateX(-50%);font:500 13px Display,Arial,sans-serif;color:#b9d5d9;text-align:center}',
    '#intro .court-level .court-play{padding:2px 13px;background:none;border-bottom:2px solid #9df4de55;border-radius:0;color:inherit!important}',
    '#intro .court-level :is([aria-pressed=true],button:enabled:hover){color:#ffca83!important;border-color:currentColor}',
    '#intro .court-level :disabled{opacity:.55;cursor:default}',
    '#intro .court-level div{margin-top:3px}',
    '#intro .court-score{color:#ffca83}',
    '#intro .court-bot{color:#9df4de}',
    '#intro :is(.court-rally,.court-pace,.court-legs){order:1;font-size:15px;color:#b9d5d9}',
    '#intro .court-rally{margin-top:3px;border-top:1px solid #9df4de55;padding-top:6px}',
    '#intro .court-legs{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;align-items:center;text-align-last:left;margin-top:3px}',
    '#intro .court-legs i{height:6px;border-radius:3px;color:#ffca83;background:linear-gradient(currentColor 0 0) 0/calc(var(--v,1)*100%) 100% no-repeat,#9df4de40;transition:background-size .25s}',
    '#intro .court-legs i~i{color:#9df4de}',
    '#intro .is-playing::after{content:attr(data-call);font:500 19px/1.3 Display,Arial,sans-serif;color:#afe5d6}',
    '#intro .is-playing[data-decision]::after{color:#ffe1b4;font-weight:600}',
    'html:has(.court-focus[open]){overflow:hidden;scrollbar-gutter:stable}',
    '#intro .court-key{position:absolute;top:20px;left:3%;z-index:1;font:600 15px Display,Arial,sans-serif;color:#9df4de}',
    '#intro .court-help .court-play{font-weight:600;pointer-events:auto;justify-self:start}',
    '#intro .court-focus{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;padding:0;margin:0;border:0;overflow:hidden;background:radial-gradient(ellipse closest-side,#0a3040,#051422 84%,transparent 145%),repeating-radial-gradient(ellipse 65% 85%,transparent 0 20px,#9df4de0d 21px,transparent 22px),#020912}',
    '#intro .court-focus .hero-field{z-index:0;pointer-events:auto}',
    '#intro .court-focus .hero-find__caption{inset:auto 0 max(36px,5%)!important;pointer-events:none}',
    '#intro .court-cue{position:fixed;inset:auto 0 max(14px,5% - 22px);color:#ffca83;font-size:15px}',
    '#intro .court-focus .hero-find__caption b{position:fixed;top:12px;right:3%;gap:18px;font-size:15px;pointer-events:auto}',
    '#intro .court-focus b .court-play{color:#9df4de!important;background:transparent;outline:1px solid #9df4de80}',
    '#intro .court-focus b .court-play:is(:hover,:focus-visible){background:#9df4de22;outline-color:#9df4de}',
    '#intro .court-focus .court-play:focus-visible{outline:2px solid #ffca83;outline-offset:2px}',
    '#intro .court-focus .hero-field{transition:opacity .2s}',
    '#intro .court-focus .hero-field:focus-visible{outline:none}',
    '#intro .court-focus:has([data-call^=Paused]) .hero-field{opacity:.4}',
    '#intro .court-focus:has(.court-sum) .hero-field{opacity:.5}',
    '#intro .court-focus:has(.court-sum) :is(.court-rally,.court-pace,.court-legs){display:none}',
    '#intro .is-playing[data-call^=Paused]::after{color:#ffe1b4;font-weight:600}',
    '#intro :is(.court-help,.court-move){position:fixed;bottom:4%;display:grid;grid-template-columns:repeat(3,1fr);gap:7px 4px;width:178px}',
    '#intro .court-help{right:3%;font:500 14px Display,Arial,sans-serif;text-align:center;color:#b9d5d9;pointer-events:none}',
    '#intro .court-move{left:3%}',
    '#intro .court-help span.off{opacity:.35}',
    '#intro .court-move span{grid-column:1/-1}',
    '#intro .court-move span:nth-last-child(-n+2){text-align:left;padding-left:18px}',
    '#intro .court-move span:nth-last-child(-n+2):before{content:"";display:inline-block;width:13px;height:7px;border:2px solid #ffb854;border-radius:50%;margin-right:11px;vertical-align:1px}',
    '#intro .court-move span:last-child:before{border-radius:0;border-color:#ff4e53;width:10px;height:10px;transform:rotate(45deg);margin:0 13px 0 1px}',
    '#intro .court-tip{position:absolute;right:0;bottom:100%;width:max-content;max-width:190px;white-space:pre-line;margin-bottom:10px;font-style:normal;font-weight:600;line-height:1.3;color:#ffe1b4;text-align:right}',
    '#intro .court-help>span:nth-of-type(3){grid-column:1}',
    '#intro .court-help kbd{display:block;width:34px;margin:0 auto 2px;border:1px solid #9df4de70;border-radius:6px;color:#9df4de;font:600 16px/1.8 Display,Arial,sans-serif}',
    '#intro .court-help kbd.tip{border-color:#ffca83;color:#ffca83;box-shadow:0 0 0 3px #ffca8338}',
    '#intro .court-help kbd:is(.armed,.down){background:#ffca83;border-color:#ffca83;color:#051923}',
    '#intro .court-help:has(.court-sum){inset:50% auto auto 50%;transform:translate(-50%,-50%);display:block;width:max-content;max-width:94vw;max-height:calc(100% - 148px);overflow:auto;padding:22px 28px;border:1px solid #9df4de55;border-radius:12px;background:#04121ef5;font-size:15px;line-height:1.4;text-align:left;pointer-events:auto}',
    '#intro .court-sum strong{display:block;margin-bottom:14px;font:600 30px/1.2 Display,Arial,sans-serif;color:#ffca83}',
    '#intro .court-sum strong.lost{color:#9df4de}',
    '#intro .court-sum em{display:block;margin:-6px 0 14px;font-style:normal;font-weight:600;color:#ffe1b4}',
    '#intro .court-sum section{display:flex;gap:32px;align-items:start}',
    '#intro .court-sum table{width:auto;margin:0;border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '#intro .court-sum :is(thead,tr){border:0;background:none}',
    '#intro .court-sum :is(th,td){padding:3px 0;font:500 15px/1.4 Display,Arial,sans-serif;letter-spacing:0;text-transform:none;color:#d8ecee;text-align:left}',
    '#intro .court-sum :is(th,td)+:is(th,td){padding-left:18px;font-weight:600;color:#ffca83;text-align:right}',
    '#intro .court-sum :is(th,td):last-child{color:#9df4de}',
    '#intro .court-sum table+table :is(th,td){color:#d8ecee}',
    '#intro .court-sum table+table td:nth-child(3){color:#ffca83}',
    '#intro .court-sum thead tr{border-bottom:1px solid #9df4de55}',
    '#intro .court-sum div{margin:14px 0 18px;color:#b9d5d9}'
  ].join('');

  SCENES.projects = Object.assign({}, SCENES.projects, {
    live: true, ball: true, keyboard, before: glass, after: paint, css, levels,
    help: '<div class="court-move"><span><kbd data-move="w">W</kbd></span><kbd data-move="a" data-aim="-1">A</kbd><kbd data-move="s">S</kbd><kbd data-move="d" data-aim="1">D</kbd><span>Move · A/D to aim</span><span>Hold a shot for power</span><span>Incoming bounce</span><span>Your target</span></div><div class="court-cue"></div><em class="court-tip"></em>'
      + ['u', 'i', 'j', 'k', 'l']
        .map(key => '<span><kbd data-shot="' + shotsByKey[key] + '">' + key.toUpperCase() + '</kbd> ' + shotsByKey[key] + '</span>').join(''),
    // After the last point: who won the rallies, and who gave them away.
    summary(g, unlocked) {
      const won = g.points > g.bot, shots = Object.entries(g.breakdown);
      const row = (label, ...cells) => '<tr><th scope="row">' + label + '</th><td>' + cells.join('</td><td>') + '</td></tr>';
      const table = (head, body) => '<table><thead><tr><th>' + head.join('</th><th>') + '</th></tr></thead><tbody>' + body + '</tbody></table>';
      return '<strong' + (won ? '>You win ' : ' class="lost">Bot wins ') + max(g.points, g.bot) + '–' + min(g.points, g.bot) + '</strong>'
        + (unlocked ? '<em>Pro unlocked. Pick it above the court.</em>' : '')
        + '<section>' + table(['Match', 'You', 'Bot'], row('Winners', g.stat[0], g.stat[1]) + row('Errors', g.stat[2], g.stat[3])
          + row('Strokes won', g.points - g.stat[0] - g.stat[3], g.bot - g.stat[1] - g.stat[2]) + row('Fastest, km/h', g.top, g.fast))
        + (shots.length ? table(['Your shots', 'Hits', 'Winners', 'Errors'], shots.sort((a,b) => b[1][0] - a[1][0]).map(([key, counts]) => row(key, ...counts)).join('')) : '')
        + '</section><div>Longest rally ' + g.best + ' · Volleys ' + g.volleys + ' · Time on the T '
        + Math.round(100 * g.centre / (g.played || 1)) + '%</div>';
    },
    amber(s, t) {
      const g = game(s, t);
      return [...g.spot, g.size || 3.5, g.gone, 0];
    }
  });
};
