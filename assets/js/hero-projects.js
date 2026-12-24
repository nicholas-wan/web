/* The hidden squash game. The field supplies its lines, its amber ball and the clock.
   Court coordinates: x across, y up, z from the glass towards the front wall.
   See docs/contracts/home.md for sources, approximations and controls. */
window.heroPictures.projects = function (HERO) {
  'use strict';
  const { AMBER, COURT, PALE, SCENES, TAU, clamp, court: lens, cx: c, ease, mix, rgba: ink, smooth, trace } = HERO;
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
  // The nick: the floor and a side or back wall touched as good as together,
  // this far apart (m, s). The ball is still pressed into the one when it
  // meets the other, so it cannot spring off either.
  const GAP = .012, LATE = .004;
  function flight(origin, launch, slice = 0, serve = false) {
    const v = launch.slice(), spin = [-slice, 0, 0], path = [], hits = [];
    let p = origin, t = 0, wall, floor, fault, nick, dead;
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
      // Only the first bounce can be a nick. One of the pair is the floor, the
      // other any wall but the front, which has to come first.
      const last = hits[hits.length - 2], side = axis === 1 ? last : sample, i = side?.axis;
      if (!wall || !floor || (axis === 1) === (last.axis === 1) || i === 2 && side.p[2] > C) continue;
      const q = last.p, gap = axis === 1 ? q[1] - R : i ? q[2] - R : min(q[0], W - q[0]) - R;
      const keep = smooth(1, 3, max(gap / GAP, (t - last.t) / LATE));
      if (keep === 1) continue;
      // It loses its bounce, most of its way off the wall and some of its run.
      v[1] *= keep;
      v[0] *= mix(.4, 1, keep);
      v[2] *= mix(.4, 1, keep);
      nick = keep < .17 ? 'full' : 'half';
      if (keep >= .17) continue;
      // Under a tenth of its speed comes back up: it rolls, and nobody can
      // play it. The point ends when it has been seen to.
      for (dead = t; t < dead + .4;) {
        t += .01;
        v[0] *= .965;
        v[2] *= .965;
        p = [limit(p[0] + .01 * v[0], R, W - R), R, max(R, p[2] + .01 * v[2])];
        path.push({ t, p });
      }
      break;
    }
    return { path, hits, wall, floor, fault, nick, dead, end: t, kmh: Math.round(3.6 * hypot(...launch)) };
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
    // A full swing at a kill across the court, from in front of the short
    // line or a step behind it, goes for the nick. From the middle either way is across.
    const nook = name === 'Kill' && dir * (p[0] - C) < .5 && q > 1 && p[2] > short - .9;
    return strike(name, p, C + dir * (nook ? C : 2.7), q, edge, false, dir, err, drift);
  }
  // No two swings are alike. The miss grows from deep in the court, at full
  // stretch, on tired legs and at full power. A kill wants a ball above the
  // knee. err is metres at the front wall, drift metres across the court.
  // push is your hold above a tap (0 to .6): a firm drop, a punched lob and a
  // hard boast are looser too, or their pace would be free.
  function slip(g, name, p, edge, q, legs, skill = 1, push = 0) {
    const z = () => 2 * (g.random() + g.random() + g.random() - 1.5);
    // Past twenty shots a rally asks more of both players with every stroke.
    const d = L - p[2], hard = skill * (1 + 1.6 * edge + .8 * (1 - legs) + .05 * max(0, (g.rally || 0) - 20));
    const base = name === 'Kill' ? .04 + .022 * max(0, d - 2.5) + .2 * max(0, .5 - p[1]) + .06 * max(0, q - .7)
      : name === 'Drop' ? .03 + .02 * max(0, d - 3.5) + .03 * push : name === 'Lob' ? .08 + .08 * push
      : name === 'Boast' ? .05 : .02 + .1 * max(0, q - .6);
    // Power costs control. A full swing strays off the wall and off its
    // length, where it can be cut off. A measured one stays tight.
    return [base * hard * z(), (name === 'Drive' ? .14 * (1 + 2.2 * max(0, q - .6)) : name === 'Boast' || name === 'Kill' ? .18 : .18 * (1 + push)) * hard * z()];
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
      // Caught late at full power, or off the frame, a drive loses its pace and
      // sails over the front line.
      const k = .55;
      return Object.assign(flight(p, cap(err > .3 ? [vx * k, (4.9 - p[1]) / a * k + .5 * G * a / k, vz * k] : [vx, min(10, vy), vz])), { name });
    }
    const [pace, height, cut] = shots[name](q);
    x = name === 'Lob' ? C + limit(x + drift - C, -2.9, 2.9) : x + drift;
    const bank = name === 'Boast', soft = name === 'Drop', serving = name === 'Serve';
    const finish = soft || name === 'Kill', lob = name === 'Lob';
    // Under a low ball near the front wall there is less room for a full
    // drive. Ease off to keep enough elevation to clear the board.
    let vz = soft ? 5.5 + d * .45 : lob ? (pace + d * 1.15) * (1 + 1.5 * max(-.25, err))
      : serving ? pace : min(pace, max(6, d * (name === 'Kill' ? 7.5 : 5.5) / max(.4, .86 - p[1])));
    // On a tap keep the soft drop, the high defensive lob and the working
    // boast. Holding the key swings harder at all three: a firm drop that is
    // on the wall sooner, a lob punched flatter into the back court and a
    // boast that carries further across the front. A drop from the back has
    // the most to gain and one from the front must still fall short. Under
    // the front wall there is no room to flatten a lob: within a metre it
    // eases back to the tap. Only your shots are aimed: the bot's are as before.
    const push = dir ? max(0, q - .4) * (lob ? smooth(.3, 1, d) : 1) : 0;
    vz *= 1 + push * (soft ? .4 + .08 * d : lob ? .7 : bank ? .15 : 0);
    if (dir && !lob) {
      // Allow time for lift and for a wide finish across the front.
      vz = min(vz, 5.5 * d / max(.1, .75 - p[1]));
      if (finish) vz = min(vz, (soft ? 16 * (1 + .6 * push) : 38) * d / max(1, abs(x - p[0])));
    }
    const width = soft ? 2.4 : name === 'Kill' ? 4 : lob ? 8.4 : 6;
    // An over-hit lob flies too high and too wide, and goes over the side line.
    const over = lob ? limit(err - .28 + .07 * push, 0, .25) : 0, dug = d < 2.6;
    let vx = ((dug || !over ? x : C + (x < C ? -1 : 1) * (3.1 + over / 2)) - p[0]) * vz / (d + width * 1.56);
    if (bank) {
      // Aim through the nearer wall. The longer virtual offset compensates
      // for losses on that wall, taking a working boast low through the
      // middle of the front. A same-side request clips the nearer corner.
      const side = fore(p), trickle = dir === side;
      const slope = (C - R - abs(p[0] - C) + (trickle ? .55 : 4.4)) / d;
      // The pace across the court has a limit, and from most of the court a
      // tap is already on it. A held boast may go past, or the hold is lost.
      vz = min(vz, (trickle ? 8 : 14.6) * (1 + .5 * push) / slope);
      vx = side * slope * vz;
    }
    // Lower an ambitious, off-centre finish. A clean soft shot clears the tin.
    const h = height - edge * (finish ? .29 : .08) + err - (lob ? .36 : bank ? .2 : 0) * push;
    // Dug out from under the front wall, it goes over the front line instead.
    const sky = dug && over > .11;
    if (sky) {
      const k = min(1 / (1 + 1.5 * err), 3 * d / vz);
      vz *= k;
      vx *= k;
    }
    const u = d / vz, time = u * (1 + .4 * drag * hypot(d, vx * u));
    // Allow extra travel time after the first bank, then refine the
    // vertical velocity with the measured wall height below.
    let vy = (h - p[1] + G * (bank ? time * 1.13 : time) ** 2 / 2) / u;
    // Near the front, let the lob keep climbing after it leaves the wall.
    // From deeper positions, approach the out line with a flatter swing.
    // A lob nearly always leaves at this ceiling whatever height it aims
    // for, so a held lob lowers the ceiling itself to fly flatter.
    const ceiling = lob ? (12.3 - p[1] - .17 * d + max(0, 1.2 - .42 * d)) * (1 - .2 * push)
      : (name === 'Kill' ? 3.5 : 5.2) + G * u;
    const shoot = () => flight(p, cap([vx, sky ? (4.8 - p[1]) / u + G * u / 2 : limit(vy, -15, ceiling + 10 * over), vz]), cut, serving);
    let f;
    if (name === 'Kill' && abs(x - drift - C) > C - .01) {
      // Look for the clean swing whose first bounce is in the join: too wide
      // and it meets the side wall first, too narrow and it meets the floor.
      // Then swing with the error of the day, which a high ball met in balance
      // cuts down and a low or stretched one does not. The bot's touch is even.
      // No such swing: a plain kill.
      const way = x < C ? -1 : 1, wild = dir ? .6 - .48 * smooth(.2, .8, p[1]) * (1 - edge) : .42, room = abs(x - drift - p[0]), aim = h - err - .06 - p[1];
      // Too close to the front wall for the pace? Take some off.
      for (let w = u; w < 2.3 * u && f?.nick !== 'full'; w *= 1.3) {
        vz = d / w;
        vy = (aim + G * (time * w / u) ** 2 / 2) / w;
        let a = room * vz / (d + 9), b = 6 * a;
        for (let i = 0; i < 12; i++) {
          vx = way * (a + b) / 2;
          f = shoot();
          if (f.nick === 'full' || f.fault) break;
          if (f.hits.find(h => h.axis < 2).axis) a = abs(vx);
          else b = abs(vx);
        }
      }
      if (f.nick !== 'full') return strike(name, p, C + way * 2.7, q, edge, tight, dir, err, drift);
      vy += wild * err * vz / d;
      vx *= 1 + .6 * wild * way * drift / room;
      return Object.assign(shoot(), { name, tried: true });
    }
    f = shoot();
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

  // The volume: a slider beside the speaker, remembered for the next visit. .7 is the level
  // the game is mixed for; the top of the slider is about 6 dB over it.
  // It is kept on sound itself, so sound() still stands alone for the probes that lift it out.
  // A saved level that is not a number would stop the sound, and with it the first serve.
  try { const kept = +(localStorage.getItem('squash.vol') ?? .7); if (Number.isFinite(kept)) sound.vol = clamp(kept); } catch {}
  function dial(s) {
    if (!s.mute || s.vol?.isConnected) return;
    const v = s.vol = document.createElement('input');
    v.type = 'range';
    v.className = 'court-vol';
    v.max = 1;
    v.step = .05;
    v.value = sound.vol ?? .7;
    v.title = 'Volume';
    v.setAttribute('aria-label', v.title);
    v.oninput = () => {
      sound.vol = +v.value;
      try { localStorage.setItem('squash.vol', v.value); } catch {}
      // Before the first key there is no sound yet: moving the slider is a key of its own.
      if (!s.audio) (s.audio = sound()).mute(true);
      s.audio.volume(s.away && !s.silent);
    };
    // A drag must not take the focus from the court, which would pause the game, so
    // the mouse moves the slider here. Tab and the arrow keys reach it as usual.
    const drag = e => {
      const r = v.getBoundingClientRect();
      v.value = clamp((e.clientX - r.left - 8) / (r.width - 16));
      v.oninput();
    };
    v.onmousedown = e => e.preventDefault();
    v.onpointerdown = e => {
      v.setPointerCapture(e.pointerId);
      drag(e);
    };
    v.onpointermove = e => v.hasPointerCapture(e.pointerId) && drag(e);
    s.mute.after(v);
    v.closest('dialog')?.addEventListener('close', () => v.remove(), { once: true });
  }
  function sound() {
    let c, out, bus, off, wound, was = 0, full, loops = {};
    const clips = {}, used = {}, noise = () => Math.random() * 2 - 1;
    const LOUD = 2.5, loud = () => LOUD * ((sound.vol ?? .7) / .7) ** 2;
    // Where each shot sits on a tap, between a touch (0) and a full swing (1),
    // how far holding the key or sheer pace takes it, and its pitch.
    const touch = { Drop: [0, .45, .94], Lob: [.1, .45, 1.16], Boast: [.25, .5, 1], Drive: [.2, .8, 1], Kill: [.45, .55, 1.06] };
    // How loud each surface is at its hardest, and the speed into it (m/s) that counts as hardest.
    const surface = { wall: [.68, 30], glass: [.4, 12], floor: [.55, 12], nick: [.6, 12], tin: [.45, 25] };
    // Every clip is built once, at 24 kHz, from two parts. A decaying sine is a
    // resonator struck once, `at` ms in. With `hiss` a burst of noise that long
    // drives it instead, as a pair of cupped hands does. It runs until it has
    // fallen by 60 dB, or by 40 with hiss, where the next clap hides the rest.
    const ring = (x, at, hz, level, ms, hiss = 0) => {
      const w = hz * TAU / 24000, r = exp(-1 / (ms * 24)), k = 2 * r * cos(w), fall = hiss && exp(-1 / (hiss * 24));
      let a = 0, b = 0, push = level * (hiss ? 1 - r : r * sin(w));
      for (let i = at * 24 | 0, end = min(x.length, i + (ms + hiss) * (hiss ? 110 : 168)); i < end; i++, push *= fall) {
        const y = k * b - r * r * a + push * (hiss ? noise() : 1);
        x[i] += y;
        a = b;
        b = y;
      }
    };
    // Noise dying away over `ms`. A lower `colour` takes the edge off it.
    const burst = (x, level, ms, colour = 1) => {
      const r = exp(-1 / (ms * 24));
      for (let i = 0, n = 0; level > 1e-4 && i < x.length; i++, level *= r) x[i] += level * (n += colour * (noise() - n));
    };
    // Three quiet reflections, each duller than the last, put every sound in the
    // same room. The loudest sample is set to 1, so the gain a clip plays at is its peak.
    // A clip is written down here and built when it is first played or a moment
    // after the first key, one at a time, so that no key press has to wait for
    // all of them. A key named twice has two takes. With `seam` the clip loops:
    // it is built that much longer and its end is folded over its start.
    const clip = (key, ms, fill, room = 1, seam = 0, fat = 0) => (clips[key] ||= []).push(() => {
      const b = c.createBuffer(1, ms * 24, 24000), n = b.length, long = seam ? new Float32Array(n + seam * 24) : 0, x = b.getChannelData(0);
      fill(long || x);
      if (seam) {
        x.set(long.subarray(0, n));
        for (let i = 0; i < seam * 24; i++) x[i] = x[i] * sqrt(i / seam / 24) + long[n + i] * sqrt(1 - i / seam / 24);
        const top = x.reduce((m, v) => max(m, abs(v)), 0);
        for (let i = 0; i < n; i++) x[i] /= top;
        return b;
      }
      let top = 0, dull = 0;
      for (let i = 0; i < x.length; i++) {
        dull += .6 * (.22 * (x[i - 470] || 0) + .13 * (x[i - 808] || 0) + .07 * (x[i - 1291] || 0) - dull);
        top = max(top, abs(x[i] += room * dull));
      }
      // With `fat` the clip is pressed against a soft limit: the first click no longer
      // towers over the body behind it, so the same peak is heard as louder.
      for (let i = 0; i < x.length; i++) x[i] = min(1, (x.length - i) / 480) * (fat ? Math.tanh(fat * x[i] / top) / Math.tanh(fat) : x[i] / top);
      return b;
    });
    // One take of a clip, never the same one twice running.
    const take = key => {
      const set = clips[key], n = set.length;
      let i = Math.random() * n | 0;
      if (n > 1 && i === used[key]) i = (i + 1) % n;
      if (!set[used[key] = i].length) set[i] = set[i]();
      return set[i];
    };
    // Noise through a resonance, for as long as the clip: air in a room, or a voice
    // too far off to be made out. `level` is how loud it is, `ms` in.
    const air = (x, hz, ring, level) => {
      const r = exp(-1 / (ring * 24)), k = 2 * r * cos(hz * TAU / 24000);
      for (let i = 0, a = 0, b = 0, loud; i < x.length; i++) {
        // The level moves slowly, so it is worked out every 5 ms.
        if (!(i & 127)) loud = (1 - r) * level(i / 24);
        const y = k * b - r * r * a + loud * noise();
        x[i] += y;
        a = b;
        b = y;
      }
    };
    // A racket hit of hardness h. As the swing hardens the strings snap louder and
    // brighter, the frame thumps, and the ring climbs and lasts. A kill adds a crack.
    // No two takes meet the ball on the same strings: each has its own pitch, its own
    // share of string, frame and ring, and the ball leaves the bed a little early or late.
    const stroke = (key, h, crack = 0) => {
      for (let n = 0; n < 3; n++) clip(key, 420, x => {
        const off = () => 1 + .3 * noise(), hz = [.93, 1, 1.08][n] * (1 + .015 * noise());
        burst(x, (.06 + 1.1 * h ** 1.5) * off(), 2.2 * off() + crack, .1 + .9 * h);
        ring(x, 0, (370 + 110 * h) * hz, .5, (10 - 4 * crack) * off());
        ring(x, 0, 205 * hz, (.22 + .2 * h) * off(), 14 + 10 * h);
        ring(x, 1, (520 + 90 * h) * hz, .3 * off(), 13 + 9 * h);
        ring(x, 0, (1040 + 500 * h) * (1 + .25 * crack) * hz, (.04 + .45 * h * h) * off(), 10 + 12 * h);
        ring(x, 3 + 2 * n, (690 + 260 * h) * hz, .12 * off(), 7);
        if (crack) ring(x, 0, 3100 * hz, .6 * h, 3);
      }, 1.3, 0, 1.6 + .8 * h);
    };
    // A bounce: a noisy attack on a body and a higher ringing mode. A harder one
    // (h above .5) is sharper and sits on a low thump.
    const knock = (key, a, b, tail, snap, h = .5) => clip(key, 420, x => {
      burst(x, snap * (.25 + 1.5 * h), 3, min(1, .3 + 1.4 * h));
      ring(x, 0, a * (.85 + .3 * h), .5, 9);
      ring(x, 0, b * (.8 + .4 * h), .24 * (.3 + 1.4 * h), tail);
      ring(x, 0, a * .47, max(0, h - .5), 15);
      ring(x, 0, a * 2.6, .3, 22);
    }, 1.3, 0, 2);
    // A struck wooden bar for each note [ms, Hz, level, ring ms]: the note, its
    // overtone two octaves up and a brief knock above that.
    const tune = (key, ms, notes) => clip(key, ms, x => notes.forEach(([at, hz, level = 1, long = 160]) => {
      ring(x, at, hz, level, long);
      ring(x, at, hz * 4, level * .28, long / 5);
      ring(x, at, hz * 9.2, level * .1, long / 16);
    }), .5);
    try {
      c = new AudioContext();
      // The way out. LOUD lifts everything, the compressor leans on what is left over when
      // several sounds meet, and the last curve rounds off a peak before it can clip:
      // whatever goes in, no sample comes out above .72.
      out = c.createGain();
      out.gain.value = loud();
      const press = c.createDynamicsCompressor(), cap = c.createWaveShaper();
      press.threshold.value = -8;
      press.knee.value = 8;
      press.ratio.value = 3;
      press.attack.value = .004;
      press.release.value = .12;
      cap.curve = Float32Array.from({ length: 4097 }, (_, i) => .72 * Math.tanh(1.5 * (i / 2048 - 1)) / Math.tanh(1.5));
      out.connect(press).connect(cap).connect(c.destination);
      (bus = c.createGain()).connect(out);
      for (let i = 0; i < 6; i++) {
        stroke('racket' + i, i / 5);
        if (i > 1) stroke('kill' + i, i / 5, 1);
      }
      for (let i = 0; i < 6; i++) knock('wall' + (i >> 1), i % 2 ? 188 : 176, i % 2 ? 510 : 548, 12, .5, (i >> 1) / 2);
      knock('glass', 272, 1260, 40, .36);
      knock('floor', 133, 345, 9, .22);
      knock('floor', 142, 322, 8, .26);
      clip('nick', 480, x => { burst(x, .35, 4, .25); ring(x, 0, 98, .9, 24); ring(x, 0, 196, .35, 11); air(x, 260, 1.2, t => .5 * exp(-t / 130)); });
      // Under a full swing: a chest-high thump that falls in pitch, with enough above it
      // for a small speaker, and over it the crack of the ball on tight strings.
      clip('thump', 320, x => {
        for (let i = 0, p = 0; i < x.length; i++) {
          const t = i / 24;
          p += (64 + 66 * exp(-t / 22)) * TAU / 24000;
          x[i] = (sin(p) + .4 * sin(2 * p) + .16 * sin(3 * p)) * (1 - exp(-t / 1.5)) * exp(-t / 48);
        }
      }, .4);
      for (const hz of [2500, 2800, 3150]) clip('crack', 160, x => {
        burst(x, .8, .9);
        ring(x, 0, hz, .7, 2.2);
        ring(x, 1, hz * 1.62, .4, 1.4);
        ring(x, 0, 960, .3, 5);
      });
      // Rubber on wood, gripping and slipping many times a second. Four pairs of shoes.
      for (const [hz, ms] of [[980, 70], [1240, 95], [1120, 130], [1480, 80]]) clip('squeak', ms + 90, x => {
        for (let i = 0, p = 0, wander = 0; i < ms * 24; i++) {
          const u = i / ms / 24;
          wander += .004 * noise() - .002 * wander;
          p += hz * (.86 + .3 * u + wander) * TAU / 24000;
          x[i] = (sin(p) + .5 * sin(2 * p + .6) + .3 * sin(3 * p) + .12 * noise()) * sin(Math.PI * min(1, u * 1.6 + .02) ** .7) * (.72 + .28 * sin(i * (74 + 20 * u) * TAU / 24000));
        }
      });
      // The empty hall: low air with a little of it higher up, breathing slowly.
      clip('room', 6000, x => {
        for (const [hz, long, level] of [[96, 5, .5], [210, 3, .7], [410, 1.6, .9], [900, .7, .8]]) {
          const pace = TAU / 6000 * (1 + (hz % 3)), from = hz;
          air(x, hz, long, t => level * (1 + .22 * sin(pace * t + from)));
        }
      }, 0, 500);
      // From the eighth shot of a rally people murmur behind the glass, and from the
      // twelfth a slow double beat comes in under them.
      clip('murmur', 4000, x => {
        for (let i = 0; i < 7; i++) {
          const pace = TAU * (2.4 + 2.2 * Math.random()) / 1000, from = 9 * Math.random(), slow = TAU / 4000 * (1 + i % 3), hz = 240 + 75 * i + 40 * Math.random();
          air(x, hz, 3.5, t => max(0, sin(pace * t + from)) ** 2 * (.55 + .45 * sin(slow * t + from)));
        }
      }, 0, 500);
      clip('pulse', 3440, x => {
        for (let i = 0; i < 4; i++) for (const [at, level] of [[20, 1], [250, .62]]) {
          ring(x, at + 860 * i, 72, .7 * level, 34);
          ring(x, at + 860 * i, 132, .7 * level, 34);
          ring(x, at + 860 * i, 232, .5 * level, 26);
          ring(x, at + 860 * i, 390, .22 * level, 16);
        }
      });
      knock('tin', 705, 1740, 80, .7);
      // An ordinary point ends as it does in a hall: a muted tick, and a breath from the
      // people behind the glass. There is no note in it. A point lost is duller and shorter.
      const tap = (x, at, level = 1) => {
        for (const [hz, ms] of [[236, 7], [410, 5], [655, 3]]) ring(x, at, hz, level * .5, ms);
      };
      const breath = (x, hz, level, rise, fall) => [1, 1.7, 2.6].forEach((step, i) =>
        air(x, hz * step, .5, t => level / (1 + i) * min(1, t / rise) * exp(-max(0, t - rise) / fall)));
      for (const hz of [430, 480, 540]) clip('won', 620, x => {
        tap(x, 0, .5);
        breath(x, hz, 2.4, 90, 130);
      }, .5);
      for (const hz of [300, 340]) clip('lost', 380, x => {
        tap(x, 0, .5);
        breath(x, hz, 1.6, 50, 70);
      }, .5);
      // The referee knocks on wood: once for a line call, twice level for a let, three quick for a stroke.
      clip('call', 260, x => tap(x, 0));
      clip('let', 460, x => [0, 190].forEach(at => tap(x, at)));
      clip('stroke', 480, x => [0, 95, 190].forEach(at => tap(x, at)));
      // Only the end of a game has notes: a short phrase, and never the same one twice running.
      for (const [a, b] of [[523, 784], [587, 880], [440, 659]]) tune('match', 1000, [[0, a, .8, 90], [130, b, 1, 200], [130, a, .5, 200]]);
      for (const [a, b] of [[349, 262], [330, 220]]) tune('beaten', 800, [[0, a, .9, 90], [190, b, 1, 170]]);
      // A gallery, as a ripple, a round of applause and an ovation. Each pair of
      // hands has its own pitch, pace and distance, joins in when it reacts and
      // tires in its own time. The rumble under the claps is taken out. Then the
      // hall answers: six echoes, each of everything before it, so a clap comes
      // back sixty-three times, later, fainter and duller, and fills the gaps
      // between claps. The last third dies away.
      // The round of applause has two takes, so that two long rallies do not end alike.
      [[9, 1000, 0], [18, 1400, 1], [18, 1300, 1], [36, 1700, 2]].forEach(([hands, ms, size]) => clip('crowd' + size, ms, x => {
        for (let hand = 0; hand < hands; hand++) {
          const hz = 900 + 2300 * Math.random(), pace = 180 + 110 * Math.random(), far = .45 + .55 * Math.random();
          for (let t = 350 * Math.random(), end = ms * (.45 + .33 * Math.random()); t < end; t += pace * (.9 + .2 * Math.random())) {
            ring(x, t, hz * (.96 + .08 * Math.random()), far * (1 - .6 * t / end), .35, 7 + 4 * Math.random());
          }
        }
        for (let i = 0, low = 0; i < x.length; i++) x[i] -= low += .1 * (x[i] - low);
        [19, 31, 47, 73, 109, 157].forEach((ms, n) => {
          const late = 24 * ms * (.9 + .2 * Math.random()) | 0, level = (n % 2 ? .28 : -.28) * exp(-ms / 200);
          for (let i = x.length - 1; i > late; i--) x[i] += level * (x[i - late] + x[i - late - 1]);
        });
        for (let i = 0; i < x.length; i++) x[i] *= min(1, 3 - 3 * i / x.length);
      }, 0));
      // The wind-up: a low breath of air that opens a little over the .45 s the power
      // takes to build, and a dull tap when it is full. It stays under every hit and
      // below the band where a rising note grates (it was a whistle up to 2.8 kHz with
      // a tick at 2.1 kHz, which he found annoying).
      clip('wind', 480, x => {
        let top = 0;
        for (let i = 0, a = 0, b = 0; i < 10800; i++) {
          const u = i / 10800, y = 1.76 * cos((230 + 430 * u) * TAU / 24000) * b - .7744 * a + u ** 1.5 * noise();
          top = max(top, abs(x[i] = y));
          a = b;
          b = y;
        }
        for (let i = 0; i < 10800; i++) x[i] /= top;
        ring(x, 450, 540, .5, 5);
      }, 0);
      const rest = Object.values(clips).flatMap(set => set.map((_, i) => [set, i]));
      setTimeout(function next() {
        const one = out && rest.shift();
        if (!one) return;
        const [set, i] = one;
        if (set[i].length) setTimeout(next);
        else {
          set[i] = set[i]();
          setTimeout(next, 20);
        }
      }, 60);
      // A hidden tab makes no sound at all.
      document.addEventListener('visibilitychange', shown);
    } catch {}
    function shown() { document.hidden ? c.suspend() : c.resume(); }
    const play = (key, gain, rate = 1, wait = 0, from = 0) => {
      if (!out || off) return;
      const s = c.createBufferSource(), v = c.createGain();
      s.buffer = take(key);
      s.playbackRate.value = rate;
      v.gain.value = gain;
      s.connect(v).connect(bus);
      s.start(c.currentTime + wait, from);
      return [s, v];
    };
    // What is always there, each at its own level. `quick` is how fast it moves to it, `pace` how fast it plays.
    const level = (key, gain, quick, pace = 1) => {
      if (!out || off || !gain && !loops[key]) return;
      if (!loops[key]) {
        loops[key] = play(key, 0);
        loops[key][0].loop = true;
      }
      const v = loops[key][1].gain, t = c.currentTime;
      v.cancelScheduledValues(t);
      v.setTargetAtTime(gain, t, quick);
      loops[key][0].playbackRate.value = pace;
    };
    const ROOM = .0105;
    // The wind-up plays only while the power is rising. Letting go early, or the
    // swing itself, cuts it off. At full power it runs out to its tick.
    const wind = v => {
      const rising = v > was && v < 1;
      if (wound && !rising) {
        if (v < 1) {
          wound[1].gain.setTargetAtTime(0, c.currentTime, .015);
          wound[0].stop(c.currentTime + .1);
        }
        wound = null;
      } else if (rising && !wound) wound = play('wind', .04, 1, 0, v * .45);
      was = v;
    };
    return {
      wind,
      // `charge` is how long the key was held, 0 to 1, and 0 for the bot. Pace counts
      // as well, so the bot's hard shots and a tapped kill still sound struck.
      // `rally` is the number of this shot in it: the murmur grows from the eighth
      // to the sixteenth and the beat from the twelfth to the twentieth. Both stay well
      // under the softest hit, so past the twelfth it is the beat quickening, from 70 a
      // minute to 91, more than its level that says the rally is long.
      // The room thins to half to leave the beat a place to be heard.
      swing(name, kmh, charge, volley, rally = 0) {
        wind(0);
        if (rally > 7) level('murmur', .0065 + .004 * clamp((rally - 8) / 8), .5);
        if (rally > 11) {
          const late = clamp((rally - 12) / 8);
          level('pulse', .0085 + .0015 * late, .4, 1 + .3 * late);
          level('room', ROOM * (.7 - .2 * late), .6);
        }
        const [from, span, pitch] = touch[name] || touch.Drive;
        const h = name === 'Serve' ? .25 + .65 * clamp((kmh - 45) / 45) : from + span * max(charge, clamp((kmh - 84) / 30));
        play((name === 'Kill' ? 'kill' : 'racket') + (h * 5 + .5 | 0), (.18 + .45 * h ** 1.1) * (name === 'Kill' ? 1.1 : 1),
          (pitch + (volley ? .05 : 0)) * (.97 + .06 * Math.random()));
        // Power has a body under it, and past the red mark a crack over it.
        full = charge >= 2 / 3 && (name === 'Drive' || name === 'Kill' || name === 'Crosscourt');
        if (h > .6) play('thump', .26 * (h - .6) / .4, .96 + .08 * Math.random());
        if (full) play('crack', name === 'Kill' ? .09 : .19, .97 + .06 * Math.random());
      },
      // A shoe that stops or turns hard, 0 to 1. The bot's is further off.
      squeak(hard) {
        play('squeak', .03 + .07 * hard * (.6 + .4 * Math.random()), .9 + .22 * Math.random());
      },
      // A bounce, from the ball's speed into the surface in m/s.
      hit(type, speed) {
        const [loud, top] = surface[type] || surface.wall, h = clamp(speed / top);
        play(type === 'wall' ? type + (h * 2 + .5 | 0) : type, loud * (.12 + .88 * h ** .7), .93 + .1 * h + .06 * Math.random());
        // The first wall a full swing reaches answers with the same crack, lower.
        if (full && type === 'wall') play('crack', .12, .78 + .05 * Math.random());
        if (type === 'wall') full = 0;
      },
      // The end of a point. The referee comes first: a let or a stroke stops
      // play, so it is called at once, and a line call (out, down or a fault)
      // once the last bounce has been heard. The tin and a second bounce speak
      // for themselves. Then the point is won or lost: a breath in the hall, well under
      // the hits of the rally. Only a long rally or the end of a game brings more.
      point(won, reason, g, s = {}) {
        wind(0);
        // Everything that was humming stops with the ball. That short hush is what
        // makes the next sound count. The room comes back after the call.
        level('murmur', 0, .012);
        level('pulse', 0, .012);
        level('room', 0, .012);
        if (loops.room && !g.over) loops.room[1].gain.setTargetAtTime(ROOM, c.currentTime + .7, .5);
        const call = reason === 'Let' ? 'let' : reason === 'Stroke' ? 'stroke' : reason !== 'Two bounces' && reason !== 'Tin' && 'call';
        // The score is settled just after this call, so the game's end is read a moment later.
        Promise.resolve().then(() => {
          // The result card has by then taken the focus from the court, and that mutes
          // the match. The end of a game still sounds, unless the player muted it.
          if (g.over) off = s.silent;
          let t = call && call !== 'call' ? .18 : .22;
          if (g.over) for (const key in loops) level(key, 0, .02);
          if (call) {
            play(call, .08, 1, t);
            t += call === 'stroke' ? .42 : .24;
          }
          if (reason === 'Let') return;
          const some = .95 + .1 * Math.random(), rally = g.rally;
          play(g.over ? won ? 'match' : 'beaten' : won ? 'won' : 'lost', g.over ? won ? .045 : .036 : won ? .034 : .02, some, t);
          // Applause sits behind it and has to be earned: a few hands from the eighth shot,
          // a round from the twelfth, the hall from the twentieth or when the game is won.
          const size = !won ? -1 : g.over || rally > 19 ? 2 : rally > 11 ? 1 : rally > 7 ? 0 : -1;
          if (size >= 0) play('crowd' + size, g.over ? .07 : [.022, .042, .05][size], some, t + .1);
        });
      },
      // The +1 landing on the score, and the low drum at game ball (logic_reward.py calls these).
      land(won, thrill) { play('call', .05, won ? 1.3 : .8); },
      brink() { [0, .3].forEach((wait, i) => play('thump', i ? .03 : .05, .62, wait)); },
      // Whatever is sounding dies away in a few hundredths of a second and stays
      // gone: a cue cut short by a pause does not come back when play does.
      // The slider moved. While the court is paused nothing else sounds, so one knock
      // on the wall is played at the new level.
      volume(sample) {
        if (!out) return;
        out.gain.setTargetAtTime(loud(), c.currentTime, .02);
        if (!sample) return;
        const was = off;
        off = 0;
        play('wall1', .4);
        off = was;
      },
      mute(value) {
        if (!out) return;
        off = value;
        bus.gain.setTargetAtTime(0, c.currentTime, .01);
        for (const key in loops) loops[key][0].stop(c.currentTime + .1);
        loops = {};
        (bus = c.createGain()).connect(out);
        if (value) return;
        if (c.state === 'suspended' && !document.hidden) c.resume();
        level('room', ROOM, .6);
      },
      close() {
        out = null;
        document.removeEventListener('visibilitychange', shown);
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
    // Arrived: stand. The last millimetres were hunted for ever, and the figure shook.
    if (d < .02 && hypot(o.vx, o.vz) < .5) {
      o.vx = o.vz = 0;
      return true;
    }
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
      if (b.t < f.wall.t + .13 || b.p[1] > 2.2 || b.t >= (f.dead || f.end - .02) || b.p[2] > L - .45) continue;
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
    // A loose ball in front and you out of place: now and then it goes for the nick.
    const nook = loose && !stretched && p[2] > short && p[1] > .6 && g.rally > 2 && (behind || abs(g.you.p[0] - C) > 1) && q < .22 + [.17, .02, 0][g.ease];
    if (nook) name = 'Kill';
    const x = nook ? C - fore(p) * C : C - fore(g.you.p) * (q < .22 + .155 * g.ease ? 1.5 : 2.68);
    if (strike(name, p, x, q, 0, !stretched).fault) name = 'Drive';
    // Pressure, tired legs and a lower grade bring loose balls and errors.
    // Now and then the bot simply mishits: more often at Club, at full
    // stretch and on tired legs. A mishit dives at the tin, or sails long
    // off a lob. It is an error or a sitter, never a lucky winner.
    // Soft shots it has read are easy ones: the habit halves its errors.
    const known = g.soft > 1 ? .5 : 1;
    const legs = g.foe.legs, slipped = slip(g, name, p, edge, q, legs, known * [.96, 1.15, 1.5][g.ease]);
    if (g.random() < known * [.005, .008, .013][g.ease] * (1 + 2.5 * edge + 1.5 * (1 - legs))) {
      slipped[0] = name === 'Lob' ? .1 + .3 * g.random() : -(name === 'Drive' || name === 'Crosscourt' ? .25 + .5 * g.random() : .15 + .3 * g.random());
    }
    return strike(name, p, x, q, 0, !stretched, 0, ...slipped);
  }

  const shotsByKey = { u: 'Boast', i: 'Kill', j: 'Drive', ' ': 'Drive', k: 'Drop', l: 'Lob' };
  const arrows = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };
  function keyboard(full, canvas) {
    const { s, d, keys } = full;
    const picks = () => [...d.querySelectorAll('.court-level button')];
    // A new visit starts a new match.
    s.match = null;
    s.wake = full.wake;
    // The end of a game, before the card: any play key, Enter, Escape or a click
    // goes straight to it. The first moment is left alone, because a player is
    // often still pressing for the ball that has just died.
    const skip = () => {
      const g = s.game;
      if (s.reel) return;
      if (g.w - g.pause + (g.lag || 0) > .4) { g.w = max(g.w, g.pause + g.stay); s.wake(); }
    };
    function overKey(e, key, down) {
      const g = s.game, play = key === 'j', press = key === 'enter' || key === ' ';
      if (!down) return;
      if (!g.card) {
        if (!shotsByKey[key] && !['w', 'a', 's', 'd', 'enter', 'escape'].includes(key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) skip();
      } else if (play || press && e.target === s.again) {
        // The card is there to be read, so a key still being tapped does not close it.
        const early = e.repeat || performance.now() - g.card < 500;
        if (play || early) e.preventDefault();
        if (play && !early) s.again.click();
      }
    }
    // The button says what it will start. Another level starts another match.
    const label = () => {
      const g = s.game, level = picks().findIndex(b => b.getAttribute('aria-pressed') === 'true');
      s.again.textContent = (level !== s.level ? 'Play ' + levels[level] : max(...g.games) < 2 ? 'Next game' : 'Rematch') + ' · J';
      s.again.setAttribute('aria-keyshortcuts', 'J');
    };
    s.finale = () => {
      const g = s.game, blur = canvas.onblur;
      // The card takes the focus from the court. That is not the player
      // leaving, so the last cue plays on.
      canvas.onblur = null;
      s.report();
      const card = d.querySelector('.court-sum');
      card.querySelector('.court-go').prepend(s.again);
      s.again.focus({ preventScroll: true });
      canvas.onblur = blur;
      g.card = performance.now();
      s.status.textContent += '. ' + card.querySelector('.court-story').textContent;
      label();
      if (!g.calm) countUp(card);
    };
    d.onclick = e => {
      const g = s.game, up = e.target.closest?.('[data-up]');
      if (!g?.over) return;
      if (!g.card) { if (e.target === canvas) skip(); return; }
      if (up) picks()[up.dataset.up].click();
      label();
      if (up) s.again.click();
    };
    d.onkeydown = d.onkeyup = e => {
      // On the volume slider the arrows set the volume. They are not the court's.
      if (e.target === s.vol && arrows[e.key.toLowerCase()]) return;
      const key = arrows[e.key.toLowerCase()] || e.key.toLowerCase(), down = e.type === 'keydown';
      if (down && (e.altKey || e.ctrlKey || e.metaKey)) return;
      const own = () => { e.preventDefault(); e.stopPropagation(); }, reel = s.reel;
      // The Escape that ended a replay, still held down, does not leave as well.
      if (down && key === 'escape' && e.repeat) return own();
      const press = e.target !== canvas && (key === ' ' || key === 'enter'), play = !press && (!!shotsByKey[key] || ['w', 'a', 's', 'd'].includes(key));
      if (down && reel) {
        // A key pressed during a replay is for the replay and nothing else.
        if (!rolling(s)) {
          if (play) {
            own();
            full.resume?.();
            s.audio?.mute(s.silent);
            s.away = s.idle = false;
            s.wake?.();
            return;
          }
        } else if (play || !press && ['escape', 'enter', 'r', 'v'].includes(key)) {
          own();
          const last = reel.parts.length - 1;
          if (e.repeat || (reel.k ? key !== 'escape' : key === 'enter' || key === 'v')) return;
          // Escape in a review goes to the verdict. Otherwise the reel is over.
          reel.t = reel.k && reel.i < last ? 0 : 99;
          reel.i = last;
          return;
        }
      }
      if (down && (key === 'r' || key === 'v') && !reel && s.game?.pause > 0 && !s.game.card && !s.away) {
        own();
        if (!e.repeat) ask(s, key === 'v');
        return;
      }
      // A double tap on Escape pauses. It takes a second, separate press to leave
      // a match that has points in it.
      if (key === 'escape' && s.away && !s.waiting && !s.game.over && s.game.points + s.game.bot
          && (!s.game.away || performance.now() - s.game.stopped < 500)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const pick = shotsByKey[key], aim = key === 'a' ? -1 : key === 'd' ? 1 : 0;
      if (s.game?.over && s.report) return overKey(e, key, down);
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
      // The key that ends a pause in a rally does only that. It picks no shot.
      const back = s.away && !s.waiting && !g.pause;
      if (s.away) full.resume?.();
      else if (g.serving) full.wake?.();
      if (s.away) {
        if (!s.audio) s.audio = sound();
        s.audio.mute(s.silent);
      }
      s.waiting = s.away = s.idle = false;
      // A key pressed while the bot is still swinging is kept for the reply.
      if (pick && !back && (!g.pause || serving)) {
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
    const again = g.pause > 0 && !s.reel && !g.card && !s.away && s.film.length > 8;
    const box = s.help.querySelector('.court-again'), offer = !again ? '' : s.case && g.reviews[0] ? 'RV' : 'R';
    if (box && box.dataset.keys !== offer) {
      box.dataset.keys = offer;
      box.innerHTML = [...offer].map(k => '<span><kbd>' + k + '</kbd> ' + (k === 'R' ? 'Replay' : 'Review') + '</span>').join('');
    }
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
    if (g.preview.risk) return 'Risky · This could go out';
    if (g.charge >= 2 / 3) return g.pick === 'Drop' ? 'Firm drop · Lands deeper'
      : g.pick === 'Lob' ? 'Attacking lob · Flatter arc'
      : g.pick === 'Boast' ? 'Hard boast · Low over the tin' : 'Power shot · Less control';
    return opening ? 'A or D to aim · Change until contact' : '';
  }

  const volleyAt = (f, t, p, feet) => t > f.wall?.t && t < f.floor.t
    && p[1] > .48 && p[1] < 2.2 && distance(feet, p) < 1.12;
  const reachAt = (f, t) => f.end - t < .14 ? REACH : 1.37;
  // Past half way a held drive or kill swings harder than any
  // shot in the table, at the price of a full one.
  const power = g => .4 + .6 * (g.charge || 0) + (g.pick === 'Drive' || g.pick === 'Kill' ? .48 * max(0, (g.charge || 0) - .5) : 0);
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
    const goal = g.time > f.dead ? a.p : chase ? stance(aim, fore(aim)) : steer || (!g.own && gap(b.p, a.p, T) > .85 ? T : a.p);
    const contact = g.preview?.contact;
    a.next = ready ? max(0, (contact?.t ?? at) - g.time) : 9;
    // A racket that cannot reach the ball is seen to stop short of it.
    const far = distance(a.p, aim);
    a.aim = contact?.p || (far > REACH - .1 ? between(a.p, aim, (REACH - .1) / far).map((n, i) => i === 1 ? max(.06, aim[1]) : n) : aim);
    if (g.time > .045) {
      // If a volley gets past the opponent, clear the deeper contact.
      const meeting = auto && g.time > at ? place(f, g.time + .32) : target.p;
      if (auto && g.time > at && g.time - step <= at) g.clear = clearSpot(b.p, a.p, place(f, at + .55));
      let recovery = recover(g, a, b, meeting);
      // Your own steering comes first wherever it leaves the bot its way to the ball: the whole
      // step, else the part of it along one wall, else the spot amber stands on. Only when
      // standing still is itself in the way does the guide move amber clear.
      if (auto && (steer || g.own)) {
        const clear = q => q && gap(q, a.p, meeting) > 1 && !blocks(q, meeting, .5), p = b.p;
        recovery = [steer, steer && [steer[0], 0, p[2]], steer && [p[0], 0, steer[2]], p].find(clear) || recovery;
      }
      run(b, recovery, a.p, auto ? 5.7 : 4.9, step);
    }
    if (!auto || g.time > g.delay) {
      const free = run(a, goal, b.p, (auto ? g.speed : chase ? dash(g) : 5.7) * pace(a), step);
      // The time the other player has cost the chaser on this shot. It is kept until the
      // next hit: a way that opens again does not give the lost time back.
      if ((ready || steer) && !free && distance(a.p, goal) > .35) g.blocked += step;
    }
    tire(a, walked[0], step);
    tire(b, walked[1], step);
    const span = distance(a.p, p);
    // Plant for a controlled shot when possible, but allow a full
    // stretch to rescue the ball before the second bounce.
    if (!ready || f.fault || g.time >= f.dead || (g.time < at && !volley) || p[1] > 2.25 || p[2] > L - .42 || span > (auto ? 1.31 : reachAt(f, g.time))) return;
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
    // Try the same swing badly over-hit, then worse. If one goes out, the
    // choice is a risk, and paint() glows the line it would break.
    const q = power(g), p = contact?.p;
    const risk = p && [.83, .9].map(n => playerShot(pick, p, aim, contact.edge, q, slip({ ...g, random: () => n }, pick, p, contact.edge, q, g.you.legs, 1, q - .4)[0])).find(w => w.fault === 'Out');
    return { key, pick, aim, contact, retry, risk, name: shot?.name || pick, landing: !shot?.fault && shot?.floor?.p };
  }

  // The coach reads the ball and the bot, and names the percentage shot.
  // Returns the keys to light and a line to show. Club level only.
  function advise(g) {
    const f = g.shot, b = f.floor?.p;
    if (!b || f.fault) return null;
    if (f.name === 'Serve') return ['L', 'Lob the return over the server'];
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
    if (reason === 'Out') return g.shot.name === 'Lob' ? 'Try a lower shot. J drives deep' : 'Too far away for full power. Tap it';
    const name = g.shot.name, [, y, z] = g.shot.path[0].p, hard = g.swung?.[1] >= 2 / 3;
    if (g.edge > .5) return 'Too stretched to go low. L buys time';
    if (name === 'Kill') return z < short ? 'Too deep to kill. J drives it back' : y < .5 ? 'That ball sat too low to kill. Drive it with J'
      : hard ? 'Too much power. Tap the kill' : 'Right idea, a touch low. Kill a higher ball';
    if (name === 'Drop') return z < short ? 'Drop from nearer the front' : 'Right idea, a touch low';
    return hard ? 'Too much power. Tap it' : name === 'Boast' ? 'A boast has little room. J is safer' : 'A touch low. Take the ball higher';
  }

  // One point from the game: 1 for you, -1 for the bot, 2 when level at ten or more.
  const brink = g => g.over || max(g.points, g.bot) < 10 ? 0 : g.points > g.bot ? 1 : g.points < g.bot ? -1 : 2;
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // How a point ended, for the wall: the shot by name, what was special about
  // it, and `thrill`, 0 to 1: a long rally, a game ball and a good shot are
  // each worth more. The hold, the pulse and the lettering all follow it.
  function prize(s, g, won, reason) {
    const f = g.shot, n = g.rally, clean = reason === 'Two bounces', fair = clean || reason !== 'Let' && reason !== 'Stroke';
    const at = g.ball, loser = won ? g.foe : g.you, last = f.hits[g.impact - 1];
    // How much farther you had to reach. Under .4 m it was close.
    const short = clean && !won && g.pick ? distance(loser.p, at) - REACH + .1 : 9;
    const passed = /Drive|Cross/.test(f.name) && loser.p[2] - at[2] > 1.2;
    const name = f.name === 'Crosscourt' ? 'Cross' : f.name;
    const skill = !fair || n < 2 ? '' : clean && f.nick === 'full' ? 'Nick'
      : clean && g.wrong ? 'Wrong-footed'
      : !won ? '' : !clean ? g.edge > .45 ? 'Forced error' : ''
      : g.edge > .6 ? 'At full stretch' : g.air && f.path[0].p[1] > .95 ? 'On the volley' : g.swung?.[1] >= 2 / 3 && !/Drop|Lob/.test(f.name) ? 'Full power' : '';
    const long = n < 12 ? '' : skill ? n + ' shots' : n > g.best ? 'Longest rally yet · ' + n : n + '-shot rally';
    const thrill = clamp(.054 * (n - 3) + (brink(g) ? .4 : 0) + (won && clean ? .1 : 0) + (skill ? .12 : 0));
    const mine = won ? g.points : g.bot, theirs = won ? g.bot : g.points, over = mine > 9 && mine > theirs;
    const cell = reason !== 'Let' && !over && !calm() && s.tag.querySelector('small').children?.[won ? 0 : 2];
    g.prize = {
      word: (!clean ? reason : short < .4 ? 'So close' : n < 2 ? 'Ace' : passed ? 'Passed' : won ? name + ' winner' : 'Bot’s ' + name).toUpperCase(),
      tag: [skill, long].filter(Boolean).join(' · '), thrill, short, at, flat: last?.axis === 1, fair,
      box: cell && cell.getBoundingClientRect?.()
    };
    g.freeze = reason === 'Let' || calm() ? 0 : .08 + (won ? .14 : .06) * thrill;
    g.lag = 0;
    // The number itself changes when the +1 lands on it.
    g.due = g.prize.box ? won ? 1 : -1 : 0;
  }
  function land(s, g) {
    const won = g.due > 0, cell = s.tag.querySelector('small').children[won ? 0 : 2];
    g.due = 0;
    cell.innerHTML = (won ? 'You ' : 'Bot ') + '<i>' + (won ? g.points : g.bot) + '</i>';
    cell.lastChild.animate([{ transform: 'none' }, { transform: 'scale(' + (1.4 + .4 * g.prize.thrill) + ')', textShadow: '0 0 16px currentColor', offset: .3 }, { transform: 'none' }], 420);
    s.audio?.land?.(won, g.prize.thrill);
  }

  // Stable totals and a separate call. No layout reads during a rally.
  const levels = ['Club', 'Competitive', 'Pro'];

  // The figures on the card run up to their values in half a second.
  function countUp(card) {
    const cells = [...card.querySelectorAll('td, .court-marks b')].map(e => [e.firstChild, +e.firstChild.data]).filter(([, n]) => n > 1);
    const start = performance.now();
    card.style.minWidth = card.offsetWidth + 'px';
    (function step() {
      const u = clamp((performance.now() - start) / 500);
      for (const [text, n] of cells) text.data = Math.round(n * (1 - (1 - u) ** 3));
      if (u < 1) requestAnimationFrame(step);
      else card.style.minWidth = '';
    })();
  }

  // Personal bests: the longest rally, the fastest good shot, and the best
  // result at each level as [you, bot]. They are kept in this browser under
  // one key. Without storage they last until the page is reloaded.
  const BEST = 'squash.best';
  let best;
  function bests() {
    try {
      const o = JSON.parse(localStorage.getItem(BEST));
      if (o) best = { rally: +o.rally || 0, speed: +o.speed || 0,
        score: levels.map((_, i) => o.score?.[i]?.length === 2 && o.score[i].every(Number.isFinite) ? o.score[i] : null) };
    } catch {}
    return best ||= { rally: 0, speed: 0, score: [null, null, null] };
  }
  const margin = r => r[0] - r[1];
  // Close the game: count it towards the best of three and keep what it beat.
  function settle(s, g) {
    const old = bests(), level = s.level || 0, result = [g.points, g.bot], was = old.score[level];
    g.games = g.games.map((n, i) => n + (i === +(g.bot > g.points)));
    s.match = { level: s.level, games: g.games };
    const better = !was || margin(result) > margin(was) || margin(result) === margin(was) && g.points > was[0];
    g.level = level;
    g.past = old;
    best = { rally: max(old.rally, g.best), speed: max(old.speed, g.top), score: old.score.map((r, i) => i === level && better ? result : r) };
    g.bests = best;
    try { localStorage.setItem(BEST, JSON.stringify(best)); } catch {}
    if (!s.report) return;
    // The page shows an ending first. The reason for the last point moves under
    // the score, and nobody is about to serve.
    const won = g.points > g.bot;
    g.why = g.called?.[2] || '';
    g.called = false;
    g.server = null;
    g.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The hold on the last point (g.freeze) comes out of the wait for the card.
    g.stay = (won ? 2.4 : 1.9) - .86 * (g.freeze || 0);
    // A game lost on a call you can still have reviewed: the card gives you time to ask.
    if (!won && s.case && g.reviews[0]) g.stay += s.case.wait = 3;
    // Named poses, when the figure has them. A win for the bot is a small one.
    if (typeof act === 'function') {
      act(g.you, won ? 'cheer' : 'knees', g);
      act(g.foe, won ? 'knees' : 'pump', g);
    }
  }

  // After the last point the winner walks to the T and the loser stays where
  // the ball beat them. Then the card.
  function ending(s, g, dt) {
    if (g.card) return;
    const t = g.w - g.pause, won = g.points > g.bot, [a, b] = won ? [g.you, g.foe] : [g.foe, g.you];
    if (t >= g.stay) return s.finale();
    g.gone = max(g.gone, smooth(.3, .7, t));
    run(b, b.p, a.p, 2, dt);
    // Someone else on the T: stop a step to the side of them, on the side you are on.
    if (t > .15) run(a, distance(b.p, T) > 1.1 ? T : [b.p[0] + (a.p[0] < b.p[0] ? -1.25 : 1.25), 0, short], b.p, 2.8, dt);
    // Until the figure has a pose of its own for this, you hold the racket up:
    // the finish of an overhead shot, played backwards and kept at its highest.
    if (won && typeof act !== 'function' && t > .4) {
      const age = .64 * (1 - smooth(.4, .8, t));
      a.struck = a.hit = g.w - age;
      a.contact = [a.p[0] + .22, 2.2 - .2 * abs(sin(3.6 * max(0, t - .85))) * (1 - smooth(1.5, 1.75, t)), a.p[2] + .1];
    }
    s.wake();
  }

  // The wall says GAME and the score in the winner's colour, and why the last
  // ball was won. The game that settles the match says MATCH and the games.
  // A win sends light out along the court lines, twice. A loss dims them.
  function verdict(P, g, v, walls) {
    const t = g.w - g.pause, won = g.points > g.bot, colour = won ? AMBER : mint, done = max(...g.games) > 1;
    const out = 1 - smooth(g.stay - .25, g.stay, t), [x, top] = P(C, front, L), foot = P(C, service, L)[1], wide = 2 * (P(W, 0, L)[0] - x);
    const zoom = c.getTransform().a / min(2, devicePixelRatio || 1);
    c.save();
    c.globalAlpha = 1;
    if (!won) {
      const dim = ink(navy, .45 * v * smooth(.1, .9, t));
      fill(walls, dim);
      line([...walls, walls[0]], dim, 5 / zoom);
    }
    const [mx, my] = P(C, service, L), reach = hypot(P(0, 0, 0)[0] - mx, P(0, 0, 0)[1] - my);
    for (const at of won && !g.calm ? [.25, .8] : []) {
      const u = (t - at) / .85;
      if (u <= 0 || u >= 1) continue;
      const r = reach * 1.15 * u, w = reach * .3, light = c.createRadialGradient(mx, my, max(0, r - w), mx, my, r + w * .4);
      light.addColorStop(0, ink(AMBER, 0));
      light.addColorStop(.7, ink(AMBER, .95 * v * (1 - u * u)));
      light.addColorStop(1, ink(AMBER, 0));
      c.beginPath();
      for (const [a, b] of [...[0, tin, service, front].map(y => [[0, y, L], [W, y, L]]), [[0, 0, short], [W, 0, short]], [[C, 0, 0], [C, 0, short]], [[0, 0, 0], [W, 0, 0]],
        ...[0, W].flatMap(i => [[[i, 0, L], [i, front, L]], [[i, 0, 0], [i, 0, L]], [[i, rear, 0], [i, front, L]], [[i, 0, 0], [i, rear, 0]]])]) {
        c.moveTo(...P(...a));
        c.lineTo(...P(...b));
      }
      line(null, light, 4 / zoom);
    }
    // One line of lettering: it lands a little large and settles.
    const say = (text, y, size, at, a = 1, col = colour) => {
      const u = g.calm ? +(t > at) : smooth(at, at + .16, t);
      if (!u) return;
      c.save();
      c.globalAlpha = v * u * out * a;
      c.translate(x, y);
      c.scale(1.16 - .16 * u, 1.16 - .16 * u);
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = size * .16;
      c.strokeStyle = ink(navy, .85);
      c.strokeText(text, 0, 0);
      c.fillStyle = ink(col);
      c.fillText(text, 0, 0);
      c.restore();
    };
    const pair = (a, b) => max(a, b) + '–' + min(a, b), score = pair(g.points, g.bot), k = (won ? 1 : .84) * min(1, (foot - top) / (.43 * wide));
    const big = .27 * wide * k, small = .115 * wide * k, y = top + small * 1.35;
    if (won) glow([x, y + big * .4], wide * .62, big * 1.5, AMBER, .2 * v * out * smooth(.2, .6, t));
    say(done ? 'MATCH' : 'GAME', y, small, .12);
    say(done ? pair(...g.games) : score, y + big * .93, big, won ? .42 : .3);
    // Too small to read in a narrow window, where the line below the court has it.
    const plain = max(12.5 / zoom, .046 * wide);
    const why = done ? 'Last game ' + score : g.why.replace('|', ' ');
    c.font = '600 ' + plain + 'px Display,Arial,sans-serif';
    if (why && c.measureText(why).width < wide * .97) say(why, max(y + big * .93, foot) + plain * 1.5, plain, .7, .95, '255,244,224');
    c.restore();
  }

  // The card's first line: the shape of the game, then the shot that made it.
  // Every number in it is counted, never guessed.
  const count = (n, word) => (n < 11 ? ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] : n) + ' ' + word + (n === 1 ? '' : 's');
  function story(g) {
    const won = g.points > g.bot, gap = abs(g.points - g.bot), shots = Object.entries(g.breakdown).filter(e => e[0] !== 'Serve');
    const by = i => shots.slice().sort((a, b) => b[1][i] - a[1][i] || a[1][0] - b[1][0])[0] || ['', [0, 0, 0]];
    const [good, [hits, wins]] = by(1), [bad, [tries, , lost]] = by(2), [, , errors, gifts] = g.stat;
    const shot = wins > 1 ? 'Your ' + good.toLowerCase() + ' won ' + (wins > hits / 4 ? wins + ' of ' + hits : wins + ' points') + '.' : '';
    const miss = lost > 1 ? 'Your ' + bad.toLowerCase() + ' missed ' + lost + ' of ' + tries + '.' : '';
    const lead = max(...g.games) > 1 ? (won ? 'You take' : 'The bot takes') + ' the match ' + max(...g.games) + '–' + min(...g.games) + '.' : won
      ? g.down > 3 ? 'You were ' + g.down + ' down and won it.' : g.bot > 9 ? 'Ten all, and you held on.' : g.bot < 4 ? g.bot ? 'The bot took only ' + count(g.bot, 'point').toLowerCase() + '.' : 'The bot never scored.'
        : g.past.rally && g.best > g.past.rally ? 'Your longest rally yet: ' + g.best + ' shots.' : ''
      : gap < 5 ? count(gap, 'point') + ' short.' : g.up > 3 ? 'You led by ' + g.up + '.' : g.stat[1] > 5 ? 'The bot hit ' + g.stat[1] + ' winners.' : '';
    const rest = won ? shot || (gifts > 3 ? 'The bot missed ' + gifts + '. You made it play.' : '') : lost > 3 || lost > wins ? miss || shot : shot || miss;
    const held = Math.round(100 * g.centre / (g.played || 1));
    // A line too long for the card breaks between the sentences.
    return '<span>' + [lead, rest || 'You held the T for ' + held + '% of the play.'].filter(Boolean).join('</span> <span>') + '</span>';
  }
  // Everything above the tables.
  function hook(g) {
    const won = g.points > g.bot, { past: was, bests: now, level } = g, name = levels[level], [mine, its] = g.games, gap = abs(g.points - g.bot);
    const score = (a, b) => max(a, b) + '–' + min(a, b), record = was.score[level];
    const mark = (label, value, unit, old, note) => '<div>' + label + '<b>' + value + '<i>' + unit + '</i></b><small' + (old && value > old ? ' class="best">New best, was ' + old
      : '>' + (note || (!old ? 'The mark to beat' : value === old ? 'Equals your best' : 'Best ' + old))) + '</small></div>';
    // The third mark compares results at this level: your widest win, or until there is one, your closest loss.
    const beat = record && margin(record) > 0, first = 'First game at ' + name;
    const result = won ? mark('Won by', gap, '', beat && margin(record), beat ? '' : record ? 'First win at ' + name : first)
      : mark('Lost by', gap, '', 0, !record ? first : beat ? 'Best win by ' + margin(record) : gap < -margin(record) ? 'Closest yet' : 'Closest ' + record.join('–'));
    const dots = (n, side) => '<i class="' + side + '" data-n="' + n + '"></i>';
    // What is next: a first win at Pro, until there is one.
    const goal = !(now.score[2]?.[0] > now.score[2]?.[1]), near = now.score[2];
    const up = won && mine > 1 && level < 2 ? level + 1 : 0;
    return '<div class="court-top"><strong' + (won ? '>You win ' : ' class="lost">Bot wins ') + score(g.points, g.bot) + '<span> · ' + name + '</span></strong>'
      + '<span class="court-match">Best of three' + dots(mine, '') + dots(its, 'bot') + '<span class="sr-only">' + mine + ' to ' + its + '</span></span></div>'
      + '<p class="court-story">' + story(g) + '</p>'
      + '<div class="court-marks">' + mark('Longest rally', g.best, '', was.rally) + mark('Fastest shot', g.top, ' km/h', was.speed) + result + '</div>'
      + (goal ? '<div class="court-goal"><span>Next: win a game at Pro</span><span>'
        + (!near ? 'Not tried yet' : 'Closest ' + near.join('–')) + '</span><i style="--v:' + (near ? near[0] / max(...near) : 0) + '"></i></div>' : '')
      + '<div class="court-go">' + (up ? '<button type="button" class="court-play" data-up="' + up + '">Step up to ' + levels[up] + '</button>' : '') + '</div>';
  }
  function say(s, text, decision = false) {
    const tag = s.tag, small = tag.querySelector('small'), g = s.game;
    tag.classList.add('is-playing');
    if (!small.firstElementChild) small.innerHTML = '<span class="court-score"></span><span class="court-rally"></span><span class="court-bot"></span><span class="court-pace"></span><span class="court-legs">Your legs<i></i>Bot legs<i></i></span><span class="court-left"></span>';
    g.bars = small.children[4]?.children;
    const stats = ['You ' + g.points, 'Rally ' + (g.rally || 0), 'Bot ' + g.bot, 'Shot ' + (g.shot ? g.shot.kmh + '\u2009km/h' : '–')];
    stats.forEach((label, i) => {
      if (g.due && !s.away && i === 1 - g.due) return;
      const cell = small.children[i];
      if (cell && cell.textContent !== label) cell.textContent = label;
    });
    for (const i of [0, 2]) small.children[i]?.classList?.toggle('ball', brink(g) === 1 - i);
    const left = small.children[5], reviews = 'Reviews ' + g.reviews[0];
    if (left && left.textContent !== reviews) left.textContent = reviews;
    if (s.note) {
      const stage = max(g.points, g.bot) < 10 ? g.games[0] + g.games[1] ? 'Game ' + (g.games[0] + g.games[1] + 1) + ', to 11' : 'Game to 11' : g.points === g.bot ? 'Win by two'
        : (g.games[+(g.bot > g.points)] ? 'Match' : 'Game') + ' ball for ' + (g.points > g.bot ? 'you' : 'bot');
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
    tag.dataset.games = g.games[0] + g.games[1] ? g.games.join('-') : '';
    if (g.over) s.wake?.();
    else s.report?.();
  }
  const startBall = side => [C + (side > 0 ? 2.65 : -2.1), 1.15, 3.35];
  const serviceStance = side => [startBall(side)[0] - .64, 0, 3.12];
  const waits = side => [C - side * 1.2, 0, 3.5];
  // You serve first, from the right box. The winner of a game serves first
  // in the next, so a rematch after a loss opens with the bot's serve.
  function fresh(s, t) {
    const m = s.match;
    let seed = s.seed || 1731;
    s.film = [];
    s.case = s.reel = s.ruled = null;
    s.audio?.mute(true);
    const side = s.botFirst ? -1 : 1, here = player(serviceStance(side));
    return { t, reviews: [1, 0, 0, 0], w: 0, time: 0, ball: startBall(side), side, points: 0, bot: 0, centre: 0, played: 0, volleys: 0, gone: 0,
      server: !s.botFirst, choose: true, pause: -9, since: 0, best: 0, top: 0, fast: 0, up: 0, down: 0,
      games: m && m.level === s.level && max(...m.games) < 2 ? m.games : [0, 0], habit: 0, stat: [0, 0, 0, 0], lets: 0, breakdown: {},
      ease: s.level === 2 ? 0 : s.level === 1 ? 1 : 2,
      you: s.botFirst ? player([C - side * .85, 0, 3.6]) : here, foe: s.botFirst ? here : player(waits(side)),
      random: () => (seed = seed * 16807 % 2147483647) / 2147483647 };
  }
  // How far the picture is behind the game after a hit, in seconds. It stands
  // still for the hold, then leaves faster and eases back to the true time.
  const late = g => {
    const h = g.hold, end = 2.6 * h, u = (g.time - h) / (end - h);
    return !(g.time < end) ? 0 : u < 0 ? g.time : g.time - end * u * (1 + (1 - u) * h / end);
  };
  // Draw the court as it was that long ago: ball, players and their clocks.
  const held = draw => (s, t) => {
    const g = game(s, t), { time, w, dt, ball, you, foe } = g, l = late(g);
    g.now = time;
    if (!l) return draw(s, t);
    const u = (time - l) / time, true_ = [you, foe].map(o => [o.p, o.step]);
    g.time -= l;
    g.w -= l;
    g.ball = place(g.shot, g.time);
    if (time < g.hold) g.dt = 0;
    [you, foe].forEach((o, i) => { o.p = between(g.from[i][0], o.p, u); o.step = mix(g.from[i][1], o.step, u); });
    draw(s, t);
    [you, foe].forEach((o, i) => { [o.p, o.step] = true_[i]; });
    Object.assign(g, { time, w, dt, ball });
  };
  // Replays look through other cameras: height and distance behind the back
  // wall (m), the zoom, and how far above the middle the horizon is.
  const CAMERAS = [['Main camera'], ['Low camera', 2.6, 4.6, 1.65, .2], ['High camera', 13, 9, 1.77, 1.69]];
  const rolling = s => s.reel && (!s.away || s.game?.over);
  function court(s) {
    const [, high, back, zoom, up] = CAMERAS[rolling(s) ? s.reel.parts[s.reel.i].cam : 0];
    if (!high) return lens(s);
    const scale = z => s.r * zoom / (z + back), horizon = s.y - s.r * up;
    const P = (x, y, z) => [s.x + (x - C) * scale(z), horizon + (high - y) * scale(z)];
    P.scale = scale;
    return P;
  }
  // The rally in play, frame by frame. Nothing shows more than its last 4 s.
  function film(s, g) {
    s.film.push({ g: { ...g }, you: { ...g.you }, foe: { ...g.foe } });
    while (g.w - s.film[0].g.w > 6) s.film.shift();
  }
  // What the video referee makes of a call: nothing if it stands, or who
  // takes the point and why. The referee on court only calls what is clear.
  function ruling({ won, reason, mine, held, near, far, dead, swing }) {
    if (reason === 'Two bounces') return !dead && held > .15 && far < REACH + 5.5 * held && (held > .4 ? [true, 'Stroke'] : [false, 'Let']);
    if (reason === 'Let' && !swing) return mine ? held > .4 && [true, 'Stroke'] : held < .36 && [true, 'Two bounces'];
    return reason === 'Stroke' && !won && swing && near > .66 && near < .72 && [false, 'Let'];
  }
  // R shows the last point again, V has the call looked at.
  function ask(s, review) {
    const g = s.game, k = s.case, end = s.film[s.film.length - 1]?.g.w, [left] = g.reviews;
    if (review && !(k && left)) return say(s, k ? 'No review left this game' : 'Nothing to review · Line calls stand', true);
    if (s.film.length < 9) return;
    const clip = (cam, back, rate, tail) => ({ cam, a: max(s.film[0].g.w, end - back), b: end, rate, tail });
    const still = (tail, ...board) => ({ cam: 0, a: end, b: end, rate: 1, tail, board });
    const reel = s.reel = { i: 0, t: 0, was: s.tag.dataset.call, parts: [clip(0, 4, .5, .5), clip(1, 4, .5, .5)] };
    if (review) {
      const call = (won, reason) => reason === 'Let' ? 'Yes let' : reason !== 'Stroke' ? 'No let' : 'Stroke to ' + (won ? 'you' : 'the bot');
      const { won, reason, mine, held, near, dead, swing } = k, turned = reel.turned = ruling(k), to = turned || [won, reason], other = mine ? 'The bot' : 'You';
      k.close = near < (reason === 'Let' ? .95 : .72);
      reel.k = k;
      reel.say = (turned ? 'Overturned' : 'Decision stands') + ' · ' + call(...to);
      reel.parts = [still(1.4, 'PLAYER REVIEW', 'The call: ' + call(won, reason).toLowerCase(), '', '', 1), ...[0, 1, 2].map(cam => clip(cam, 2.2, .4, .7)),
        still(1.8, turned ? 'OVERTURNED' : 'DECISION STANDS', !swing ? dead ? 'The ball was already dead' : (mine ? 'You were' : 'The bot was') + (held ? ' held up|for ' + held.toFixed(2) + ' s' : ' not held up')
          : k.close ? other + (mine ? ' was ' : ' were ') + near.toFixed(2) + ' m|from the ball' : other + (mine ? ' was' : ' were') + ' in the way|of the ball',
        call(...to), '', to[1] === 'Let' ? 2 : to[0] ? 1 : -1)];
    }
    reel.line = review ? 'Player review · Esc skips to the decision' : 'Replay · Any play key ends it';
    say(s, reel.line, review);
    s.wake?.();
  }
  // The stand-in game at this moment of the reel, or nothing once it has run out.
  function roll(s, g, t) {
    const r = s.reel, dt = limit((t - g.t) / 1000, 0, .08);
    if (!dt && r.g) return r.g;
    g.t = t;
    // Back from a pause.
    if (g.away) { g.away = ''; say(s, r.line, !!r.k); }
    r.t += dt;
    const { a, b, rate, tail } = r.parts[r.i];
    if (r.t >= (b - a) / rate + tail) {
      r.t = r.at = 0;
      if (++r.i >= r.parts.length) return;
    }
    const p = r.parts[r.i], w = min(p.b, p.a + r.t * p.rate), all = s.film;
    if (p.board && r.i && !r.told) say(s, r.told = r.say, true);
    // A new part starts from the figures as they stood then.
    const first = r.part !== p;
    r.part = p;
    if (first) r.n = 0;
    while (all[r.n + 1]?.g.w <= w) r.n++;
    const A = all[r.n], B = all[r.n + 1] || A, u = B === A ? 0 : clamp((w - A.g.w) / (B.g.w - A.g.w)), f = A.g.shot, same = f === B.g.shot;
    const time = same ? mix(A.g.time, B.g.time, u) : min(f.end, A.g.time + w - A.g.w);
    const [you, foe] = ['you', 'foe'].map(k => {
      const o = first ? { ...A[k] } : r.g[k], { p, vx, vz, step, hit, contact, aim, next, legs } = A[k], n = B[k];
      return Object.assign(o, { vx, vz, hit, contact, aim, legs, p: between(p, n.p, u), step: mix(step, n.step, u), next: abs(n.next - next) < .1 ? mix(next, n.next, u) : next });
    });
    r.g = Object.assign(r.g || {}, A.g, { you, foe, w, time, dt: first ? 0 : dt * p.rate, ball: place(f, time), charge: same ? mix(A.g.charge, B.g.charge, u) : A.g.charge });
    // Where one player was held against the other on the last shot.
    r.held = f === all[all.length - 1].g.shot ? mix(A.g.blocked, same ? B.g.blocked : A.g.blocked, u) : 0;
    if (r.held && B.g.blocked > A.g.blocked) r.at = between(you.p, foe.p, .5);
    const l = late(r.g);
    r.g.spot = court(s)(...place(f, time - l));
    // Only where the page would let the picture rest: anywhere else this would start a second loop.
    if (g.over || g.serving) s.wake?.();
    return r.g;
  }
  // Put everything back to the moment before the call, as if it had not been made.
  function rewind(s, g, { back }) {
    const over = g.over, put = (o, was) => { for (const key in o) if (!(key in was)) delete o[key]; Object.assign(o, was); };
    put(g.you, back.you);
    put(g.foe, back.foe);
    put(g, { ...back.g, t: g.t });
    s.match = back.match;
    best = back.best;
    if (over) try { back.kept ? localStorage.setItem(BEST, back.kept) : localStorage.removeItem(BEST); } catch {}
  }
  function game(s, t) {
    dial(s);
    if (!s.game) s.game = fresh(s, t);
    const g = s.game, dt = limit((t - g.t) / 1000, 0, .08), { you, foe } = g;
    if (rolling(s)) {
      const shown = roll(s, g, t), { k, turned, was } = s.reel;
      if (shown) return shown;
      s.reel = null;
      if (k) {
        s.case = null;
        if (turned) rewind(s, g, k);
        const [left, asked, won, extra] = g.reviews;
        g.reviews = [left - !turned, asked + 1, won + !!turned, extra];
        if (turned) { s.ruled = turned; s.keyed = true; }
        else if (k.wait) g.stay -= k.wait;
      }
      if (!s.ruled) { say(s, was, true); g.dt = 0; return g; }
    }
    if (!dt && g.spot) return g;
    g.dt = dt;
    g.t = t;
    if (g.over) {
      // The last point is held for a moment like any other (g.freeze: logic_reward.py).
      const lost = .86 * limit(g.freeze || 0, 0, dt);
      g.freeze -= dt;
      g.lag = (g.lag || 0) + lost;
      g.w = min(g.pause + (s.report ? 9 : .4), g.w + dt - lost);
      if (s.report) ending(s, g, dt);
      else g.dt = 0;
      return g;
    }
    // Frozen before the first key and whenever the court loses focus.
    if (s.away && g.spot) {
      if (!g.away) {
        g.away = s.tag.dataset.call || ' ';
        g.stopped = t;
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
      if (!s.away) s.audio?.swing(name, shot.kmh, yours ? g.charge : 0, name !== 'Serve' && g.time < g.shot.floor?.t, name === 'Serve' ? 1 : g.rally + 1);
      g.impact = 0;
      // How hard this hit looks, 0 to 1: your hold, or half as much at most for
      // the pace of the bot's shot and of a serve. It holds the picture still on
      // the strings, for up to 60 ms, and never past a third of the way to a wall.
      g.force = yours && name !== 'Serve' ? g.charge : .5 * clamp((shot.kmh - 60) / 50);
      g.hold = min(.06 * clamp((g.force - .2) / .8), .34 * shot.hits[0].t);
      g.from = [you, foe].map(o => [o.p, o.step]);
      g.previous = name !== 'Serve' && { shot: g.shot, time: g.time };
      g.shot = shot;
      g.swung = yours && g.pick && [g.pick, g.charge];
      g.pick = g.preview = g.tip = null;
      g.charge = g.at = 0;
      g.rally = name === 'Serve' ? 1 : g.rally + 1;
      g.time = 0;
      g.yours = yours;
      g.blocked = 0;
      // Your hit, or a serve, hands amber back to the guide.
      if (yours || name === 'Serve') g.own = 0;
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
      // Wrong-footed: already running, and away from where this ball is going.
      const to = g.target?.p || g.ball, rx = to[0] - receiver.p[0], rz = to[2] - receiver.p[2], speed = hypot(receiver.vx, receiver.vz);
      g.wrong = speed > 1.8 && receiver.vx * rx + receiver.vz * rz < -.5 * speed * hypot(rx, rz);
      if (!yours && !s.level) g.tip = advise(g);
      score(name === 'Serve' ? yours ? 'Your serve' : 'Bot serves' : (yours ? 'You' : 'Bot') + ' · ' + name);
    };
    const finish = (won, reason, swing) => {
      if (!s.ruled) {
        film(s, g);
        const mine = !g.yours, [near, far] = (mine ? [foe, you] : [you, foe]).map(o => distance(o.p, g.ball));
        let kept;
        try { kept = localStorage.getItem(BEST); } catch {}
        s.case = reason === 'Let' || reason === 'Stroke' || reason === 'Two bounces' && !won ? { won, reason, mine, swing, near, far, held: g.blocked, dead: g.time >= g.shot.dead, back: {
          g: { ...g, stat: [...g.stat], breakdown: Object.fromEntries(Object.entries(g.breakdown).map(([k, n]) => [k, [...n]])) },
          you: { ...you }, foe: { ...foe }, match: s.match, best, kept } } : null;
      }
      g.pause = g.w;
      // The call is also written on the front wall, over one plain line that says
      // why. At a stroke or a let the striker is the player who was about to hit,
      // and `near` is how far the other stood from the ball. It is false once the
      // ball has died: the striker never got there, because the way was blocked.
      // The bar in each line marks where it may be set on two lines.
      const f = g.shot, what = f.name.toLowerCase(), mine = !g.yours, soft = reason === 'Let';
      const near = g.time < f.end && distance((mine ? foe : you).p, g.ball), spot = f.hits[f.hits.length - 1];
      g.called = [reason, won, soft || reason === 'Stroke'
        ? near === false ? mine ? 'The bot blocked|your way to the ball' : 'You blocked the bot’s|way to the ball'
          : near < (soft ? .95 : .72) ? (mine ? 'The bot was ' : 'You were ') + (soft ? 'too close|to ' : 'in the way|of ') + (mine ? 'your swing' : 'the bot’s swing')
          : (mine ? 'Your shot ' : 'The bot’s shot ') + (soft ? 'might' : 'would') + '|have hit ' + (mine ? 'the bot' : 'you')
        : reason === 'Two bounces' ? won ? 'The bot did not reach|your ' + what : 'You did not ' + (g.pick ? 'reach' : 'play') + '|the bot’s ' + what
        : (won ? 'The bot’s ' : 'Your ') + what + (reason === 'Tin' ? ' hit|the front wall too low' : reason === 'Out' ? ' went above|the out line'
          : reason === 'Down' ? ' hit the floor|before the front wall'
          : spot.axis === 2 && spot.p[2] > C ? ' hit below|the service line' : ' was not|a good serve')];
      s.aim = 0;
      s.next = null;
      s.held = '';
      g.tip = !s.level && !won && reason !== 'Let' ? ['', review(g, reason)] : null;
      prize(s, g, won, reason);
      g.pick = g.preview = null;
      g.charge = 0;
      g.best = max(g.best, g.rally);
      // A breather between points gives most of the legs back, not all.
      for (const o of [you, foe]) o.rest = [o.legs, mix(o.legs, 1, .6)];
      g.let = reason === 'Let';
      if (g.let && !s.away) s.audio?.point(false, reason, g, s);
      if (g.let) { g.lets++; g.choose = false; score('Let · No point, replay'); return; }
      // Tally clean winners and the loser's own mistakes. A stroke is neither.
      if (reason === 'Two bounces') g.stat[won ? 0 : 1]++;
      else if (reason !== 'Stroke') g.stat[won ? 3 : 2]++;
      if (g.yours && reason !== 'Stroke') g.breakdown[g.shot.name][won ? 1 : 2]++;
      if (won) g.points++;
      else g.bot++;
      // One more review each time a game first reaches 10–10.
      if (g.points === 10 && g.bot === 10 && !g.reviews[3]) g.reviews = [g.reviews[0] + 1, g.reviews[1], g.reviews[2], 1];
      g.up = max(g.up, g.points - g.bot);
      g.down = max(g.down, g.bot - g.points);
      if (!s.away) s.audio?.point(won, reason, g, s);
      g.side = won === g.server ? -g.side : fore(won ? you.p : foe.p);
      // Hold serve and the boxes alternate. Win it back and the box is yours to pick.
      g.choose = won !== g.server;
      g.server = won;
      if (max(g.points, g.bot) >= 11 && abs(g.points - g.bot) >= 2) {
        g.over = true;
        settle(s, g);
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
      g.pause = g.gone = g.rung = 0;
      s.film = [];
      s.case = null;
      for (const o of [you, foe]) if (o.rest) o.legs = o.rest[1];
      you.rest = foe.rest = 0;
      g.serving = false;
      g.ball = startBall(g.side);
      const q = g.server ? kind === 'Lob' ? 0 : kind === 'Kill' ? 1 : .5 : g.bot && g.random() < .2 ? 0 : .5;
      const width = g.server ? q > .7 ? 2.1 : q ? 2.5 : 2.3 : g.bot ? 1.2 + 1.35 * g.random() : .64;
      // Your length serve is safe. The hard one can dip under the service
      // line and the lob can drift over the out line, about one in ten.
      const miss = q !== .5 && (g.server || g.random() < .5) && g.random() < .1 ? (q ? -1 : 1) * (.32 + .2 * g.random()) : 0;
      const wide = miss > .38;
      send(strike('Serve', g.ball, C - g.side * (wide ? 7 : width), q, 0, false, 0, wide ? 0 : miss), g.server);
    };
    // A call overturned on review: the same point, ended the other way.
    if (s.ruled) { finish(...s.ruled); s.ruled = null; g.dt = 0; return g; }
    g.w += dt;
    if (!g.shot || g.pause) {
      // The moment the point is decided is held: time all but stops, then runs on.
      const lost = .86 * limit(g.freeze || 0, 0, dt);
      g.freeze -= dt;
      g.w -= lost;
      g.lag = (g.lag || 0) + lost;
      g.dt = dt - lost;
      const wait = g.w - g.pause, beat = wait + g.lag, a = g.server ? you : foe, b = g.server ? foe : you;
      if (g.due && beat > .78) land(s, g);
      if (!g.rung && beat > 1.55 && brink(g)) s.audio?.brink?.(g.rung = brink(g));
      // Legs come back over the walk, and are what they will be by the serve.
      for (const o of [you, foe]) if (o.rest) o.legs = mix(...o.rest, smooth(.3, 2.2, wait));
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
      // Two players in each other's way step past in the end, or the serve could be stuck for seconds.
      const free = beat > 1.5 && [99, 0, 99];
      run(a, serviceStance(g.side), free || b.p, 5.3, g.dt);
      run(b, waits(g.side), free || a.p, 5, g.dt);
      if (wait > .48) {
        const [x, , z] = a.p;
        g.ball = [x + .64, 1.15, z + .23];
      }
      if (beat > 2.45 + (!g.server && brink(g) ? .35 : 0) && distance(a.p, serviceStance(g.side)) < .1) {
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
        if (!g.pick) {
          g.at = g.time;
          // The keys held on the way to the ball are spent by the shot key.
          g.stale = '' + (s.dir || [0, 0]);
        }
        g.pick = s.next;
        s.next = null;
      }
      const dir = s.aim || 0;
      if (!auto && g.pick && !f.fault) {
        // Power builds while the key is held, counted from the bot's swing.
        g.charge = clamp(((s.held ? g.w : s.release ?? g.w) - max(s.press ?? 0, g.since)) / .45);
        s.audio?.wind(g.charge);
        const key = g.pick + dir + (g.charge * 6 | 0);
        if (g.preview?.key !== key || g.time >= g.preview.retry) {
          g.preview = forecast(g, dir, key);
          score((g.preview.contact ? 'Ready · ' : 'Chasing · ') + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : ''));
        }
      }
      const [dx, dz] = s.dir || [0, 0];
      if (g.stale !== '' + [dx, dz]) g.stale = 0;
      const manual = (dx || dz) && !g.stale && (auto || !g.pick);
      // Once steered, amber is yours until your next hit: the guide to the T stays off.
      if (manual) g.own = 1;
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
          const q = f.path[max(0, f.path.indexOf(h) - 2)];
          if (!(h.t > f.dead - .02)) s.audio?.hit(kind, abs(h.p[h.axis] - q.p[h.axis]) / max(.005, h.t - q.t)); else if (h.t >= f.dead) s.audio?.hit('nick', 12);
        }
        g.ball = place(f, g.time);
        const p = g.ball, hit = pursue(g, a, b, step, manual && steer);
        const ready = auto || g.pick;
        if (g.time >= f.end) {
          if (!f.fault && !f.dead && g.rally > 1 && g.blocked > .3 && distance(a.p, p) < max(2, REACH + 5.5 * g.blocked)) {
            // Held up for long enough to have cost the ball: a let. Held up for over half a
            // second, the other player never got clear: a stroke to the one who was chasing.
            // Amber is only held to that when you were steering it yourself (g.own, logic_move.py):
            // a hold-up while the guide had amber is the guide's doing, and stays a let.
            if (g.blocked > .5 && (!auto || g.own)) finish(!auto, 'Stroke');
            else finish(false, 'Let');
          }
          else finish(f.fault ? !auto : auto, f.fault || 'Two bounces');
          break;
        }
        if (!hit) continue;
        const edge = g.edge = stretch(a, p), q = power(g);
        const shot = auto ? reply(g, p, edge)
          : playerShot(g.pick, p, dir, edge, q, ...slip(g, g.pick, p, edge, min(1, q), you.legs, 1, q - .4));
        // The server has had time to clear: no let on the return of serve.
        const stop = call(b.p, p, shot);
        if (stop && (stop !== 'Let' || g.rally > 1)) finish(!g.yours, stop, shot);
        else {
          g.air = hit === 'volley';
          if (!g.yours && g.air) g.volleys++;
          send(shot, !g.yours);
        }
      }
    }
    if (g.previous && g.time > .22) g.previous = null;
    // Shoes squeak when a player stops or turns hard. The bot's are quieter.
    if (!g.pause) for (const o of [you, foe]) {
      const u = 1 - exp(-dt / .12), was = o.drift || [0, 0], turn = hypot(o.vx - was[0], o.vz - was[1]);
      o.drift = [mix(was[0], o.vx, u), mix(was[1], o.vz, u)];
      if (turn > 3 && hypot(...was) > 2.2 && !(g.w - o.squeaked < .45)) {
        o.squeaked = g.w;
        if (Math.random() < .7) s.audio?.squeak(clamp(turn / 6) * (o === you ? 1 : .55));
      }
    }
    // Move the two legs bars in steps, and only when they change.
    if (g.bars) [you, foe].forEach((o, i) => {
      const v = Math.round(o.legs * 20) / 20;
      if (o.seen !== v) g.bars[i].style.setProperty('--v', o.seen = v);
    });
    const l = late(g);
    g.spot = court(s)(...l ? place(g.shot, g.time - l) : g.ball);
    if (g.shot && !g.pause) film(s, g);
    return g;
  }

  const mint = PALE.join(','), navy = '4,16,30', RED = '255,78,83', HOT = '255,244,224';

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

  // Every line of the court, end to end, for the pulse that follows a point.
  const LINES = [[[C, 0, 0], [C, 0, short]], [[0, 0, short], [W, 0, short]], [[0, 0, 0], [W, 0, 0]], ...[0, tin, service, front].map(y => [[0, y, L], [W, y, L]]),
    ...[0, W].flatMap(x => {
      const e = abs(x - COURT.box), z = short - COURT.box;
      return [[[x, 0, 0], [x, 0, L]], [[x, 0, 0], [x, rear, 0]], [[x, rear, 0], [x, front, L]], [[x, 0, L], [x, front, L]], [[e, 0, short], [e, 0, z]], [[e, 0, z], [x, 0, z]]];
    })];

  // A thin band below the borrowed tin line. Everything outside the court
  // stays transparent, including the space above the sloped side lines.
  function glass(s, t) {
    const g = game(s, t), P = court(s), v = smooth(.78, 1, s.k);
    if (!v) return;
    const [x, y, z] = g.ball, back = P(C, 0, 0), wall = P(C, 0, L);
    c.save();
    c.globalAlpha = v * (1 - .64 * (s.dark || 0));
    // With the last point of a game it fades out.
    const hush = g.over ? 1 - smooth(.1, .9, g.w - g.pause) : brink(g) && (g.pause ? smooth(1.4, 2, g.w - g.pause + (g.lag || 0)) : 1);
    if (hush) {
      trace([P(0, 0, 0), P(0, front, 0), P(0, front, L), P(W, front, L), P(W, front, 0), P(W, 0, 0), P(0, 0, 0)]);
      c.rect(-9999, -9999, 19999, 19999);
      c.fillStyle = ink('1,5,12', .75 * hush);
      c.fill('evenodd');
    }
    const band = [P(0, 0, L), P(W, 0, L), P(W, tin, L), P(0, tin, L)];
    fill(band, fade(P(C, tin, L), wall, ink(mint, .26), ink(mint, .03)));
    for (const i of [0, W]) {
      c.save();
      const a = P(i, 0, L), b = P(i, 0, 0), u = P(i, rear, 0), h = P(i, front, L);
      fill([a, b, u, h], fade(a, b, ink(mint, .048), ink(mint, 0)));
      c.clip();
      glow(P(i, y, z), 36, 40, AMBER, .28 * (1 - g.gone) * clamp(1 - abs(i - x)));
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
    const serve = g.over ? 0 : g.pause ? smooth(.5, .85, g.w - g.pause) : g.rally === 1 ? 1 - smooth(0, .32, g.time) : 0;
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
  // arm swings from the far side of the body.
  // Each stroke is a row of key poses by seconds from the hit, as an
  // animator would draw it. A pose is the racket hand (right, up and
  // forward of the chest, in the shoulders' own frame), the way the racket
  // points, the way the elbow points (right, forward), the free hand, how
  // far the shoulders are turned past the hips, the trunk's lean, the
  // stride and the crouch. The strokes are the forehand and backhand
  // drives, the forehand and backhand volleys above the head, and the
  // backhand at full stretch for a ball near the floor.
  const STROKES = [[
    [-.56, .27, -.02, .36, .06, .99, .05, .5, -.8, -.2, -.5, .5, -.1, .24, .12, -.6],
    [-.38, .32, .04, .28, .1, .98, .1, .6, -.8, -.18, -.52, .38, .05, .28, .15, -.5],
    [-.2, .36, .06, .26, .12, .97, .2, .8, -.8, -.15, -.5, .44, .15, .44, .3, -.4],
    [-.09, .4, -.26, .26, .55, .12, .83, .3, -.6, -.16, -.54, .4, .05, .62, .95, .1],
    [-.045, .32, -.44, .28, .8, -.1, .6, .4, -.4, -.12, -.52, .4, -.08, .74, 1, .3],
    [-.02, .24, -.51, .32, .42, -.2, .88, .4, -.3, -.11, -.51, .39, -.15, .78, 1, .33],
    [0, .15, -.54, .34, -.12, -.25, .96, .4, -.2, -.1, -.5, .38, -.22, .8, 1, .35],
    [.02, .1, -.56, .38, -.5, -.31, .81, .4, -.1, -.18, -.46, .3, -.28, .8, 1, .35],
    [.045, .04, -.56, .4, -.66, -.34, .67, .5, 0, -.28, -.42, .22, -.37, .8, 1, .35],
    [.08, 0, -.5, .36, -.86, -.2, .47, .6, -.1, -.3, -.38, .16, -.5, .77, 1, .35],
    [.13, -.02, -.4, .32, -.86, -.05, .4, .8, -.2, -.3, -.36, .14, -.64, .72, 1, .3],
    [.23, -.22, -.24, .32, -.93, .3, -.2, 1, -.6, -.3, -.36, .14, -.72, .6, .9, .15]
  ], [
    [-.56, -.02, -.02, .46, -.1, .98, .1, .1, .5, -.1, .2, .42, 0, .4, .06, .1],
    [-.38, 0, -.09, .47, -.1, .98, .1, .1, .5, -.1, .26, .38, .1, .44, .18, .25],
    [-.16, .02, -.12, .52, -.15, .97, .12, .1, .5, -.06, .26, .42, .2, .48, .55, .3],
    [-.085, -.1, -.22, .44, -.72, .5, .48, .2, .4, -.1, -.02, .42, .1, .5, .85, .8],
    [-.045, -.14, -.32, .36, -.84, .26, .5, .2, .3, -.14, -.28, .36, .02, .5, 1, 1],
    [-.02, -.05, -.4, .36, -.56, -.02, .82, .25, .25, -.15, -.32, .35, -.06, .48, 1, 1],
    [0, .05, -.44, .34, -.08, -.35, .93, .3, .2, -.16, -.34, .33, -.15, .46, 1, 1],
    [.02, .2, -.43, .33, .5, -.2, .84, .4, .1, -.22, -.35, .3, -.28, .44, 1, 1],
    [.045, .44, -.39, .24, .82, .1, .54, .5, .1, -.34, -.36, .26, -.52, .42, 1, 1],
    [.065, .6, -.34, .12, .93, .3, .16, .6, 0, -.42, -.36, .2, -.7, .41, 1, 1],
    [.13, .6, -.2, .2, .66, .65, .35, .7, -.2, -.55, -.36, .1, -.85, .37, 1, .95],
    [.2, .64, -.13, .25, .3, .93, .2, .8, -.2, -.65, -.4, .1, -1, .33, .95, .8],
    [.32, .6, -.1, .25, .2, .95, .1, .8, -.2, -.6, -.44, .05, -1, .22, .8, .4],
    [.52, .34, -.34, .3, -.1, .7, .7, .7, -.3, -.4, -.5, .08, -.5, .16, .3, -.3]
  ], [
    [-.56, .22, .42, .3, .2, .97, 0, 2, .6, -.2, -.39, .28, .05, .03, .05, -1.3],
    [-.4, .22, .42, .3, .2, .97, 0, 2, .6, -.2, -.39, .28, .1, .03, .06, -1.3],
    [-.15, .36, .4, .4, .4, .9, .15, 2, .6, -.2, -.36, .3, .2, .02, .3, -1.3],
    [-.07, .32, .42, .38, .3, .85, .4, 1.2, .5, -.2, -.34, .3, .15, .03, .36, -1.3],
    [0, .3, .36, .42, -.7, .5, .5, .6, .3, -.18, -.32, .3, 0, .05, .32, -1.3],
    [.07, .28, .45, .34, -.85, .45, .25, 1.2, .2, -.3, -.32, .15, -.25, .05, .32, -1.3],
    [.15, .28, .32, .28, -.68, .72, -.1, 2, 0, -.5, -.36, .05, -.5, .06, .32, -1.3],
    [.32, .28, .12, .3, -.5, .8, .2, 1, -.2, -.4, -.4, .05, -.6, .08, .3, -1.3]
  ], [
    [-.56, -.04, .12, .46, -.15, .98, -.1, 0, .5, -.14, .2, .42, .05, .04, .05, -1.3],
    [-.25, -.04, .12, .46, -.15, .98, -.1, 0, .5, -.14, .22, .42, .05, .04, .08, -1.3],
    [-.08, -.05, .08, .5, -.4, .3, .86, .4, .55, -.28, 0, .36, .05, .04, .22, -1.3],
    [0, .04, .11, .63, -.03, .99, .11, .1, 0, -.28, -.08, .45, -.1, .05, .3, -1.3],
    [.06, .04, .13, .62, .1, .98, .15, .2, 0, -.32, -.1, .42, -.25, .05, .3, -1.3],
    [.12, .06, .16, .6, .15, .97, .2, .3, 0, -.36, -.12, .38, -.4, .06, .3, -1.3],
    [.3, .25, .1, .4, .1, .97, .2, .6, 0, -.36, -.3, .2, -.4, .08, .25, -1.3]
  ], [
    [-.56, -.02, -.02, .46, -.1, .98, .1, .1, .5, -.1, .2, .42, 0, .4, .06, .1],
    [-.38, 0, -.09, .47, -.1, .98, .1, .1, .5, -.1, .26, .38, .1, .46, .2, .3],
    [-.16, .02, -.14, .5, -.12, .97, .15, .1, .5, -.08, .26, .4, .1, .6, .8, .8],
    [-.085, -.1, -.3, .42, -.75, .3, .55, .2, .4, -.12, -.1, .4, .05, .62, 1, 1],
    [-.045, -.12, -.44, .34, -.82, -.05, .54, .2, .3, -.16, -.36, .3, 0, .62, 1, 1],
    [-.02, 0, -.52, .34, -.46, -.4, .78, .25, .25, -.18, -.42, .25, -.05, .61, 1, 1],
    [0, .1, -.55, .32, 0, -.62, .78, .3, .2, -.2, -.46, .2, -.1, .6, 1, 1],
    [.02, .22, -.52, .3, .48, -.5, .72, .4, .15, -.22, -.47, .16, -.15, .58, 1, 1],
    [.045, .36, -.44, .24, .84, -.1, .5, .5, .1, -.24, -.48, .12, -.2, .56, 1, 1],
    [.08, .45, -.32, .16, .9, .4, .1, .6, 0, -.26, -.48, .08, -.3, .5, 1, 1],
    [.15, .6, -.16, .1, .3, .95, 0, .7, -.2, -.26, -.48, .06, -.4, .4, 1, .95],
    [.32, .45, -.12, .2, .1, .97, .1, .7, -.2, -.28, -.48, .06, -.4, .3, .8, .5],
    [.52, .34, -.34, .3, -.1, .7, .7, .7, -.3, -.4, -.5, .08, -.5, .16, .3, -.3]
  ]];
  // Waiting, the racket is held across the front of the body with its head
  // up by the left shoulder. The server stands with the racket up.
  const WAITING = [0, .02, -.36, .26, -.78, .58, .22, .6, -.3, -.32, -.56, .1, 0, .16, 0, -.9];
  const SERVING = [0, .28, .2, .48, .05, .99, .08, .5, -.4, -.2, -.3, .45, .1, .18, .25, -1];
  // A smooth curve through the key poses: every number of the pose at `t`.
  function pose(keys, t) {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], p = keys[i - 1], q = keys[i + 2], h = b[0] - a[0], s = clamp((t - a[0]) / h), s2 = s * s, s3 = s2 * s;
    return a.map((n, c) => (2 * s3 - 3 * s2 + 1) * n + (3 * s2 - 2 * s3) * b[c]
      + (s3 - 2 * s2 + s) * h * (p ? (b[c] - p[c]) / (b[0] - p[0]) : 0) + (s3 - s2) * h * (q ? (q[c] - n) / (q[0] - a[0]) : 0));
  }

  function figure(P, g, o, v) {
    const gold = o === g.you, light = gold ? '255,197,111' : mint;
    const age = g.w - o.hit, wait = g.pause && g.w - g.pause, receive = g.time && wait < .2 && gold !== g.yours;
    const serve = g.server === gold && smooth(.14, .46, wait) || 0;
    // The stroke's clock in seconds from the hit: negative on the way to
    // the ball, positive after it, 9 when no stroke is being played. The
    // first frame of a hit is drawn on the hit, with the racket on the ball,
    // and the next has caught up.
    const fresh = o.struck !== o.hit;
    const due = receive && o.aim && (age > .3 || o.next < .25);
    const t = due ? -o.next - wait : age < .7 ? fresh ? 0 : age : 9;
    // The server holds the ball out here, before and after it is in the hand.
    const hold = [o.p[0] + .64, 1.15, o.p[2] + .23];
    // A ball too high to be struck is followed only as high as one that can be.
    const spot = due ? o.aim : age < .4 ? o.contact : serve ? hold : 0;
    const aim = spot && spot[1] > 2.2 ? [spot[0], 2.2, spot[2]] : spot;
    const into = t < 0 ? smooth(-.62, -.16, t) : t < 9 ? smooth(.44, .24, t) : serve;
    // The server holds the ball out from a planted stance.
    const plant = serve || (g.server === gold && g.shot?.name === 'Serve' ? smooth(.3, .05, age) : 0);
    if (!due) o.struck = o.hit;
    // Step into a wide contact. Taper the step beyond reach, and unwind
    // after a miss before the players walk back to their service positions.
    const d = aim && distance(o.p, aim);
    const step = d > .85 && !plant ? between(o.p, aim, into * min(1, d - .85, 4 / d ** 3) / d) : o.p;
    const [x, , z] = plantFeet(o, step, g.dt);
    const k = P.scale(z), running = min(1, hypot(o.vx, o.vz) / 3.8), tend = n => 1 - exp(-g.dt / n);
    // -1 is turned to the left wall, 1 to the right wall, 0 square on. A
    // ball in line with the body stays on the side already chosen.
    const turn = aim ? aim[0] < x - .1 * (o.facing || 0) ? -1 : 1 : 0;
    const side = o.facing = mix(o.facing ?? turn, turn, tend(.09)), fore = clamp(side), turned = abs(side);
    // How high the ball is met: `up` for a volley above the head, `low`
    // for a ball near the floor.
    const up = o.up = mix(o.up ?? 0, aim ? smooth(1, 1.35, aim[1]) : o.up || 0, tend(.08));
    const low = o.low = mix(o.low ?? 0, aim ? clamp(1 - aim[1]) : 0, tend(.1));
    // How much of the pose is the backhand drive. Its lunge and its contact
    // are shaped apart from the other strokes.
    const bdrive = max(0, -side) * (1 - up), dig = smooth(.64, .82, low);
    const blend = (a, b, n) => a.map((m, i) => mix(m, b[i], n));
    // The pose at a moment of the stroke: the drive or the volley of the
    // side the body is turned to, coming out of waiting and going back to it.
    const at = t => {
      const w = (t < 0 ? smooth(-.85, -.56, t) : smooth(.64, .34, t)) * turned, n = side > 0 ? 0 : 1;
      const drive = pose(STROKES[n], t), dug = n && dig ? blend(drive, pose(STROKES[4], t), dig) : drive;
      const all = blend(blend(WAITING, blend(dug, pose(STROKES[n + 2], t), up), w), SERVING, serve * (1 - w));
      // The racket crosses from one side of the head to the other low in
      // front of the chest, not across the face.
      const dip = 4 * (serve ? serve * (1 - serve) : t * side < 0 ? w * (1 - w) * (t < 0 ? smooth(-.52, -.7, t) : 1) : 0);
      all[2] -= .3 * dip;
      all[5] -= 1.7 * dip;
      return all;
    };
    // Away from the hit the pose eases to where it is going, so a change
    // of mind never jumps. Near the hit it follows the stroke exactly.
    const slack = .07 * smooth(.08, .3, abs(t)), now = at(t), follow = slack ? tend(slack) : 1;
    const q = o.pose = (o.pose || now).map((m, i) => mix(m, now[i], follow));
    // Knees a little bent while the ball is in play.
    const set = o.set = mix(o.set ?? 0, g.pause ? 0 : 1, tend(.15)), stride = sin(o.step) * running;
    // The hips turn with the feet, further round for a ball behind the
    // player. The shoulders coil past them for the backswing and open to
    // the front wall on the follow-through, and the hips give some of the way.
    const deep = aim ? clamp((z - aim[2] + .15) / .6) * into : 0;
    const yaw = -(1.45 + .35 * deep) * side;
    const frame = a => [[cos(a), 0, sin(a)], [-sin(a), 0, cos(a)]];
    const add = (a, b, n = 1) => a.map((m, i) => m + n * b[i]), unit = a => a.map(n => n / (hypot(...a) || 1));
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const [feetR, feetF] = frame(yaw);
    // The trunk of a pose: hips, chest and head in the court, and the
    // shoulders' own directions. The trunk leans over the leading thigh from
    // hips that sit low in the stride, lower the lower the ball. A trunk tipped
    // forward is balanced by a body that stands further back from the ball,
    // and in the backhand lunge the hips sit back between the feet.
    const trunkOf = q => {
      const lean = q[13], open = min(0, q[12] + .1) * .45, st = clamp(q[14]) * turned;
      const h = .86 - .035 * set - .04 * plant - q[15] * (.08 + .2 * low) - .05 * abs(stride) + .014 * sin(g.t / 420 + gold * 2);
      const sat = .42 * sin(lean) * fore, sit = .12 * st * bdrive;
      const [hipsR] = frame(yaw - side * open), [R, F] = frame(yaw - side * q[12]);
      const hip = [x - (sat + sit) * feetF[0], h, z - (sat + sit) * feetF[2]];
      const chest = add(hip, [feetF[0] * sin(lean), cos(lean), feetF[2] * sin(lean)], .5);
      const head = add(chest, [feetF[0] * (.04 + .1 * lean), .2 - .04 * lean, feetF[2] * (.04 + .1 * lean)]);
      return { st, h, sat, sit, hipsR, R, F, hip, chest, head };
    };
    // A direction or a place given as right, up and forward in a trunk's shoulders.
    const world = (b, v) => [v[0] * b.R[0] + v[2] * b.F[0], v[1], v[0] * b.R[2] + v[2] * b.F[2]];
    const inside = (b, v) => [v[0] * b.R[0] + v[2] * b.R[2], v[1], v[0] * b.F[0] + v[2] * b.F[2]];
    // A hand is never in or behind the trunk or the head, or close across
    // the face, and never so near
    // its own shoulder that the elbow folds shut. `j` is 1 for the right arm.
    const reach = (v, j) => {
      // Above the head it stays on its own side.
      const r = max(v[0] * j, -.5 + .78 * smooth(.25, .45, v[1])), face = .22 * smooth(-.06, .1, v[1]) * smooth(.75, .55, v[1]);
      const w = [r * j, v[1], max(v[2], .16 + face - 2.5 * max(0, r - .2) - 3 * max(0, v[1] - .5), .36 * smooth(.3, .45, v[1]) * smooth(.6, .45, r))];
      const from = [w[0] - .2 * j, w[1], w[2]], d = hypot(...from) || 1;
      return d < .29 ? [.2 * j + from[0] * .29 / d, from[1] * .29 / d, from[2] * .29 / d] : w;
    };
    const now2 = trunkOf(q), { st, sat, sit, hipsR, R, F, hip: home } = now2;
    let { chest, head, hip } = now2, hand = q.slice(1, 4), dir = unit(q.slice(4, 7));
    // The racket is placed from the ball backwards: the pose at the hit is
    // solved once, with the sweet spot on the ball and the arm nearly long,
    // and how far that is from the key's own hand and racket is added over
    // the downswing and leaves again after the ball, without stopping the
    // racket's turn.
    const meet = aim && t < 9 ? t < 0 ? smooth(-.3, 0, t) : smooth(.16, 0, t) : 0;
    if (meet) {
      const zero = at(0), b = trunkOf(zero), key = zero.slice(1, 4), swing = unit(zero.slice(4, 7));
      let shift = [0, 0, 0], met, to;
      for (let n = 0; n < 3; n++) {
        // The ball from the racket shoulder, in the shoulders' frame.
        to = inside(b, add(add(aim, b.chest, -1), shift, -1));
        to[0] -= .2;
        // At full stretch the chest goes with the racket. A ball that jams
        // the player: the chest and head give way to it.
        const gap = hypot(...to), move = (limit(gap - 1.06, 0, .45) - max(0, .5 - gap)) / gap;
        shift = add(shift, world(b, to), move);
        to = add(to, to, -move);
        // The hand is one racket length back from the ball along the racket's
        // direction in the key at the hit, as near as the arm allows. For a
        // high ball the arm is longer, and a high forehand's elbow is out to the side.
        const d = hypot(...to), want = hypot(...add(to, swing, -.46));
        const arm = limit(mix(want, d - .25, up), max(.34, d - .42), .67);
        [met] = fold([.2, 0, 0], add(to, [.2, 0, 0]), arm, .46, blend(swing.map(n => -n), [.9, -.3, 0], up * fore * fore));
        const kept = reach(met, 1);
        if (distance(kept, met) + abs(kept[1] - met[1]) < 1e-6) break;
        shift = add(shift, world(b, add(kept, met, -1)), -1);
      }
      chest = add(chest, shift, meet);
      head = add(head, shift, .8 * meet);
      hand = add(add(hand, met, meet), key, -meet);
      // The whole swing is tilted by what tips the key's racket onto the ball.
      const onto = unit(add(add(to, [.2, 0, 0]), met, -1)), axle = cross(swing, onto), most = hypot(...axle);
      if (most > .001) {
        const a = axle.map(n => n / most), tilt = meet * Math.atan2(most, dot(swing, onto)), side = cross(a, dir), keep = dot(a, dir) * (1 - cos(tilt));
        dir = dir.map((n, i) => n * cos(tilt) + side[i] * sin(tilt) + a[i] * keep);
      }
    }
    // A back does not stretch: past a few centimetres the hips go with the
    // chest. The leading foot stays planted and the trailing one is drawn along.
    const spine = add(chest, hip, -1), long = hypot(...spine), pull = long - limit(long, .44, .56);
    hip = add(hip, spine, pull / long);
    hip[1] = max(hip[1], min(home[1], .52));
    const slid = add(hip, home, -1);
    const local = (r, u, f) => world(now2, [r, u, f]), from = (p, r, u, f) => add(p, local(r, u, f));
    const flat = p => P(p[0], p[1], max(.04, p[2]));
    if (t) hand = reach(hand, 1);
    let grip = from(chest, ...hand);
    dir = local(...dir);
    const shoulder = from(chest, .2, 0, 0), other = from(chest, -.2, 0, 0);
    let elbow;
    [elbow, grip] = fold(shoulder, grip, .36, .33, local(q[7], -1, q[8]));
    let centre = add(grip, dir, .46);
    // Where a point is in the body's own frame: right, up and forward of the chest.
    const own = p => [(p[0] - chest[0]) * R[0] + (p[2] - chest[2]) * R[2], p[1] - chest[1], (p[0] - chest[0]) * F[0] + (p[2] - chest[2]) * F[2]];
    // A body can't put its elbow behind its spine, or fold the racket back
    // along its forearm. Where the easy place for the elbow is one of those,
    // it swings round the line from shoulder to hand to the nearest place
    // that is not.
    // An elbow also only bends one way: carry the body's forward direction
    // along with the upper arm, and the forearm folds towards it or to
    // either side of it, never away from it.
    const hinge = (top, e, end) => {
      const u = e.map((n, i) => n - top[i]), ul = hypot(...u) || 1, a = u.map(n => n / ul), f = end.map((n, i) => n - e[i]);
      const along = f[0] * a[0] + f[1] * a[1] + f[2] * a[2], fp = f.map((n, i) => n - along * a[i]), fl = hypot(...fp);
      if (fl < .1) return 1;
      const v = [-a[2], 0, a[0]], c = -a[1], w = cross(v, F), ww = cross(v, w);
      const d = c < -.98 ? F.map(n => -n) : F.map((n, i) => n + w[i] + ww[i] / (1 + c));
      return (fp[0] * d[0] + fp[1] * d[1] + fp[2] * d[2]) / (fl * (hypot(...d) || 1));
    };
    const turned2 = (top, e, end, bad) => {
      if (!bad(e)) return e;
      const v = end.map((n, i) => n - top[i]), d = hypot(...v) || 1, u = v.map(n => n / d);
      const along = e.reduce((sum, n, i) => sum + (n - top[i]) * u[i], 0), mid = top.map((n, i) => n + u[i] * along);
      const out = e.map((n, i) => n - mid[i]), across = cross(u, out);
      for (let n = 2; n < 32; n++) {
        const turn = (n >> 1) * .2 * (n % 2 ? 1 : -1), tried = mid.map((m, i) => m + out[i] * cos(turn) + across[i] * sin(turn));
        if (!bad(tried)) return tried;
      }
      return e;
    };
    elbow = turned2(shoulder, elbow, grip, e => {
      const [r, , f] = own(e), a = e.map((n, i) => n - grip[i]), b = centre.map((n, i) => n - grip[i]);
      return abs(r) < .14 && f < -.18 || (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (hypot(...a) * hypot(...b) || 1) > .17 || hinge(shoulder, e, grip) < -.2;
    });
    // Except on the ball itself, the racket turns aside from the player's own
    // forearm, chest and head.
    if (t) {
      for (let n = 0; n < 4; n++) {
        const back = unit(add(elbow, grip, -1)), bent = dot(back, dir);
        if (bent > .1) dir = unit(add(dir, back, .09 - bent));
        for (const [p, size] of [[head, .2], [chest, .2], [add(chest, add(hip, chest, -1), .5), .19]]) {
          const w = add(p, grip, -1), s = limit(dot(w, dir), .1, .6), q = add(w, dir, -s), d = hypot(...q) || 1;
          if (d < size) dir = unit(add(dir, q, -(size - d) / d / s));
        }
      }
      centre = add(grip, dir, .46);
    }
    // The free hand. The server holds the ball up on it. It is never held
    // so close to its own shoulder that the elbow folds shut.
    const loose = from(chest, q[9], min(q[10], .26 - .5 * deep), q[11]), free = serve && t > 8 ? between(loose, [hold[0], hold[1] - .075, hold[2]], serve) : loose;
    let [crook, palm] = fold(other, from(chest, ...reach(inside(now2, add(free, chest, -1)), -1)), .36, .33, local(-.4 - 2.4 * max(0, -q[12] - .3) * fore, -1, -.5));
    crook = turned2(other, crook, palm, e => hinge(other, e, palm) < -.2);

    // The game view is drawn zoomed in, so line weights are set in screen
    // pixels: about 1 px on a player in a rally, 1.23 px on a large still.
    const zoom = c.getTransform().a || 1;
    const edge = ink(light), fine = limit(k * zoom * .015, .8, 1.23) / zoom;
    // The player's colour laid over the dark body, as one solid colour.
    const tone = a => 'rgb(' + light.split(',').map((n, i) => mix(+navy.split(',')[i], +n, a) | 0) + ')';
    // A limb narrows from `wide` at one joint to `thin` at the next.
    const taperline = ([[a, b], wide, thin], colour, more) => {
      const turn = Math.atan2(b[1] - a[1], b[0] - a[0]), size = n => max(.25, (n * big * k + more) / 2);
      c.beginPath();
      c.arc(...a, size(wide), turn + TAU / 4, turn - TAU / 4);
      c.arc(...b, size(thin), turn - TAU / 4, turn + TAU / 4);
      fill(null, colour);
    };
    // The page's own line art: dark limbs with a lit outline, and a shirt,
    // shorts and cap in tints of the player's colour.
    const skin = tone(.05), big = 1.1, cloth = tone(.2);
    // Outline every part of a group, then fill every part, so the parts
    // join as one silhouette with no seam at a knee or an elbow.
    const body = (parts, alpha = 1) => {
      for (const points of parts) taperline(points, ink(light, alpha), fine * 1.7);
      for (const part of parts) taperline(part, skin, 0);
    };
    c.save();
    c.globalAlpha = v;
    c.lineCap = c.lineJoin = 'round';
    const ground = P(hip[0], 0, hip[2]);
    oval(ground, k * (.58 + .26 * st), k * .12, ink(navy, .48));
    glow(ground, k * .87, k * .25, light, .13);
    // Legs. Turned to a side wall, the far leg strides to the ball and the
    // near leg trails behind. Thighs are thicker than calves and calves
    // than ankles, so the legs read as legs and not as sticks.
    const room = aim ? max(.2, distance([x, 0, z], aim) - .4 + .1 * bdrive) : 9;
    const legs = [-1, 1].map(j => {
      // 1 is the leading leg, -1 the trailing one, 0 either leg square on.
      const lead = 2 * clamp(.5 - j * side) - 1, pace = stride * j, drop = min(hip[1] - .07, .91), lift = .16 * max(0, -pace) * (1 - .8 * st) + hip[1] - .07 - drop, drag = lead > 0 ? -.8 * lead : 0;
      // In a lunge the trailing leg is long behind the hips, up on its toes,
      // and the leading foot is far enough out that its knee stays below the hip.
      const back = sqrt(max(.01, .81 - (drop - .12) ** 2)), out = max(.42 + .14 * bdrive, sqrt(max(0, .44 - drop * drop)));
      // The backhand's leading foot reaches out early in the stride and the body follows it down.
      const along = lead > 0 ? min(lead * mix(.1, out, mix(st, smooth(0, .6, st), bdrive)), room) : lead * mix(.1, back, st), tip = .12 * st * max(0, -lead);
      const wide = j * (mix(.3, .09, turned) + .09 * plant);
      let fx = limit(hip[0] + drag * slid[0] + (along + sat * (1 - st) + sit) * feetF[0] + wide * feetR[0] + .08 * pace, .16, W - .16);
      let fz = max(.04, hip[2] + drag * slid[2] + (along + sat * (1 - st) + sit) * feetF[2] + wide * feetR[2] + .32 * pace);
      const [, toes] = frame(yaw - .42 * j * (1 - turned)), socket = add(hip, hipsR, j * .09);
      // The trailing knee of the backhand lunge points down at the floor ahead of its foot, not out to the side.
      const trail = st * max(0, -lead) * bdrive, splay = j * (.03 + .19 * turned) * (1 - trail);
      const bent = [toes[0] + splay * feetR[0], .3 - .5 * trail, toes[2] + splay * feetR[2]];
      // A foot is never further from its hip than the leg is long.
      const stand = up => {
        const y = .07 + lift + up, far = hypot(fx - socket[0], fz - socket[2]) || 1, n = min(1, sqrt(max(.0001, .845 - (socket[1] - y) ** 2)) / far);
        return [fx = socket[0] + (fx - socket[0]) * n, y, fz = socket[2] + (fz - socket[2]) * n];
      };
      let ankle = stand(tip), [knee] = fold(socket, ankle, .47, .45, bent, true);
      // An ankle only bends so far: under a low shin the heel comes off
      // the floor and the foot stands on its toes.
      let heel = tip;
      for (let n = 0; n < 6; n++) {
        const ahead = (knee[0] - ankle[0]) * toes[0] + (knee[2] - ankle[2]) * toes[2], shin = Math.atan2(knee[1] - ankle[1], max(.01, ahead));
        heel = max(heel, .21 * sin(limit(1.08 - shin, 0, 1.5)));
        [knee] = fold(socket, ankle = stand(heel), .47, .45, bent, true);
      }
      return { fx, fz, lift, heel, toes, knee, ankle, socket, top: flat(socket), far: fz };
    }).sort((a, b) => b.far - a.far);
    for (const { fx, fz, lift } of legs) oval(P(fx, 0, fz), k * .19, k * .045, ink(navy, .8 - 3 * lift));
    legs.forEach(({ fx, fz, lift, heel, toes, top, knee, ankle }, n) => {
      const joint = flat(knee), foot = flat(ankle), away = toes[2] > .5;
      if (away) shoe();
      body([[[top, joint], .15, .1], [[joint, foot], .102, .062]], n ? .95 : .6);
      if (!away) shoe();
      // Bright trainers that point the way the player faces. Seen from behind
      // the shin stands in front of the shoe, so the toes point away.
      function shoe() {
        const at = (n, up) => P(fx + n * toes[0], .04 + lift + up, max(.04, fz + n * toes[2]));
        const back = at(-.06, heel), ball = at(.09, heel * .12), toe = at(.17, 0);
        line([back, ball, toe], edge, .072 * big * k);
        oval(back, .046 * big * k, .046 * big * k, edge);
        line([at(-.09, heel - .028), at(.09, -.028), at(.18, -.028)], ink(navy, .8), fine * 1.2);
      }
    });
    // Shorts: one cut of cloth over both thighs.
    for (const colour of [edge, cloth]) {
      for (const { top, knee } of legs) taperline([[top, between(top, flat(knee), .5)], .175, .15], colour, (colour === edge ? fine * 1.7 : 0));
    }
    const mitt = edge;
    // `part` 1 is the upper arm alone, 2 the forearm and hand, 0 the whole arm.
    const arm = (a, b, e, band, dim, part = 0) => {
      const parts = part === 1 ? [[[a, b], .094, .07]] : part ? [[[b, e], .068, .05]] : [[[a, b], .094, .07], [[b, e], .068, .05]];
      // A near arm is cut out of whatever it crosses by a dark gap, so it
      // can be read against the trunk.
      if (!dim) for (const each of parts) taperline(each, ink(navy), fine * 4.4);
      body(parts, dim ? .55 : 1);
      if (band && part !== 1) line([between(b, e, .7), between(b, e, .9)], edge, .066 * big * k);
      if (part !== 2) taperline([[a, between(a, b, .55)], .094, .086], tone(dim ? .3 : .42), 0);
      if (part !== 1) oval(e, (band ? .04 : .032) * big * k, (band ? .04 : .032) * big * k, mitt);
    };
    // A hand held in front of the chest is on the far side of the body, so
    // the back hides it: that arm is drawn as an upper arm on the near side
    // and a forearm on the far side, never as a hand lying on the back.
    // Each half goes by its own depth: an arm that starts behind the head and
    // comes round in front of the chest does not cross the head.
    const depth = (a, b, e) => [(a[2] + b[2]) / 2 - chest[2], e[2] - chest[2]];
    const limb = (a, b, e, band) => {
      const A = flat(a), B = flat(b), E = flat(e), [m, n] = depth(a, b, e);
      return m * n < 0 && abs(n) > .03 ? [[chest[2] + m, () => arm(A, B, E, band, m > .05, 1)], [e[2], () => arm(A, B, E, band, n > .05, 2)]]
        : [[chest[2] + m, () => arm(A, B, E, band, m > .05)]];
    };
    const trunk = () => {
      const [l, r] = [-.16, .16].map(n => flat(from(chest, n, -.05, 0)));
      const [a, b] = [-.06, .06].map(n => flat(hip.map((m, i) => m + n * hipsR[i] + (i === 1 ? .07 : 0))));
      const shape = [l, r, b, a, l, r], top = flat(chest), low = flat(hip);
      const at = flat(head);
      body([[[top, between(top, at, .55)], .1, .09]]);
      line(shape, edge, .2 * k + fine * 1.7);
      const shirt = fade(top, low, tone(.5), tone(.3));
      line(shape, shirt, .2 * k);
      fill(shape, shirt);
      if (F[2] > .5) line([-.13, .13].map(n => flat(from(chest, n, -.07, 0))), ink(light, (F[2] - .5) * 1.1), fine * 1.6);
      // A head with hair above a headband, and a cap's peak that shows
      // which way the player is looking.
      // The head follows the ball, as far as the neck turns.
      const ball = g.ball || aim, seen = ball ? limit(Math.atan2(head[0] - ball[0], ball[2] - head[2]), yaw - 1.3, yaw + 1.3) : yaw * .9;
      const gaze = o.gaze = mix(o.gaze ?? seen, seen, 1 - exp(-g.dt / .08));
      const drop = ball ? limit(Math.atan2(ball[1] - head[1], hypot(ball[0] - head[0], ball[2] - head[2])), -.45, .2) : 0;
      const nod = o.nod = mix(o.nod ?? drop, drop, 1 - exp(-g.dt / .08));
      const [, look] = frame(gaze), size = 1.1;
      const rx = .105 * size * k, ry = .125 * size * k, brim = at[1] + ry * (.08 + .5 * max(0, look[2]));
      // The peak grows out of the cap's band, on the side the player looks to.
      // A level peak is drawn level.
      const root = [at[0] + .8 * look[0] * rx, brim - .022 * k];
      const peak = () => {
        const tip = [root[0] + .19 * k * cos(nod) * look[0], root[1] - k * (.19 * sin(nod) + .05 * look[2])];
        taperline([[root, tip], .03, 0], tone(1), .06 * size * k);
      };
      if (look[2] > 0) peak();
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
      // A racket pointing at or away from the camera is drawn short, head and all.
      const end = -hypot(b[0] - a[0], b[1] - a[1]), u = max(22, k * 1.12), short = limit(-end / (.46 * k), .42, 1);
      line([[end, 0], [-.2 * u * short, 0]], edge, fine * 1.15);
      line([[end - .07 * k * short, 0], [min(-.2 * u * short, end + .12 * k * short), 0]], edge, fine * 2.5);
      c.scale(short, 1);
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
      line(null, ink(light, .55), .5 / zoom);
      c.restore();
    };
    // Far parts first, so a near arm crosses the body and a far one is
    // hidden by it.
    [...limb(shoulder, elbow, grip, 1), [centre[2], bat], [chest[2], trunk], ...limb(other, crook, palm, 0)].sort((a, b) => b[0] - a[0]).forEach(part => part[1]());
    c.restore();
    return { grip, centre, elbow, shoulder, palm, side, other, crook, chest, head, hip, legs, depth };
  }

  function paint(s, t) {
    const g = game(s, t), v = smooth(.81, 1, s.k);
    if (!v) return;
    const P = court(s), [x, y, z] = g.ball, k = P.scale(z), f = g.shot;
    // The page has drawn the lines of the court for its own camera. Under
    // another one, wipe them and draw the same marks from there.
    if (rolling(s) && s.reel.parts[s.reel.i].cam) {
      c.clearRect(-9999, -9999, 19999, 19999);
      glass(s, t);
      const h = .025, top = front + h, edge = COURT.box + h, near = short + h, back = short - COURT.box;
      for (const [a, wide, ...points] of [
        [1, 1.1, [0, tin - h, L], [W, tin - h, L]], [.65, 1.1, [0, service + h, L], [W, service + h, L]],
        ...[0, W].map(i => [.5, 1.1, [i, 0, back], [abs(i - edge), 0, back], [abs(i - edge), 0, near]]),
        [.85, 1.1, [C, 0, 0], [C, 0, near]], [.85, 1.1, [0, 0, near], [W, 0, near]],
        [.8, 1.1, [W, 0, 0], [0, 0, 0], [0, 0, L], [W, 0, L], [W, 0, 0]],
        [.95, 1.25, [0, 0, 0], [0, rear + h, 0], [0, top, L], [W, top, L], [W, rear + h, 0], [W, 0, 0]],
        ...[0, W].map(i => [.7, 1.1, [i, 0, L], [i, top, L]])
      ]) line(points.map(p => P(...p)), ink(mint, a * v), wide);
    }
    const lit = v * (1 - g.gone), night = ease(s.dark || 0);
    // A swing of yours held into the red, until its ball comes to the floor.
    const hot = g.yours && g.swung?.[1] >= 2 / 3;
    c.save();
    const walls = [P(0, 0, 0), P(0, rear, 0), P(0, front, L), P(W, front, L), P(W, rear, 0), P(W, 0, 0)];
    if (night) fill(walls, ink(navy, night * .65 * v));
    // The court answers a point: a pulse of the winner's colour leaves the last
    // bounce and runs out along every line. A bigger moment sends more of them.
    const prize = g.pause > 0 && g.called && g.prize, beat = g.w - g.pause + (g.lag || 0), still = calm();
    const won = g.called?.[1], hue = won ? AMBER : mint;
    if (prize && g.called[0] !== 'Let' && beat < 1.5) {
      const { at, thrill, flat, fair } = prize, force = won ? .75 + .25 * thrill : .5;
      c.globalAlpha = v;
      if (won && thrill > .3) fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, L), P(0, 0, L)], ink(AMBER, .2 * thrill * (1 - smooth(.05, .6, beat))));
      for (let n = 0; n < (still || !won ? 1 : 1 + 2.4 * thrill | 0); n++) {
        const head = 25 * (beat - .2 * n);
        for (const [a, b] of LINES) {
          const cuts = Math.ceil(hypot(...b.map((m, i) => m - a[i])) / .4);
          for (let i = 0; i < cuts; i++) {
            const mid = between(a, b, (i + .5) / cuts), behind = still ? 0 : head - hypot(...mid.map((m, j) => m - at[j]));
            const glint = still ? .5 * (1 - smooth(.2, .8, beat)) : behind < 0 ? 0 : exp(-behind / 1.5);
            if (glint > .03) line([P(...between(a, b, i / cuts)), P(...between(a, b, (i + 1) / cuts))], ink(hue, glint * force * .8 ** n), 1.5 + 2.6 * glint * force);
          }
        }
      }
      const u = beat / .6;
      if (fair && u < 1) for (const lag of [0, .22]) {
        const w = clamp(u - lag), r = (.12 + (.8 + .5 * thrill) * sqrt(w)) * P.scale(at[2]);
        if (w) oval(P(...at), r, flat ? r * .35 : r, ink(hue, force * (1 - w)), 2.2);
      }
    }
    // From the eighth shot the rally counts itself on the front wall, larger
    // and clearer with each one, in the colour of whoever just played.
    if (g.rally > 7 && !g.pause) {
      const n = g.rally, [mx, my] = P(C, (service + front) / 2, L), wide = P(W, 0, L)[0] - P(0, 0, L)[0];
      const size = wide * .23 * min(1.6, 1.055 ** (n - 8)) * (still ? 1 : 1 + .2 * (1 - smooth(0, .2, g.time)));
      c.globalAlpha = v * min(.62, .24 + .035 * (n - 8)) * (1 + .5 * (1 - smooth(.05, .45, g.time)));
      write(n, mx, my + size * .28, size, ink(g.yours ? AMBER : mint));
      if (wide * c.getTransform().a > 220 * min(2, devicePixelRatio || 1)) write('shots', mx, my + size * .28 + wide * .075, wide * .055, ink(g.yours ? AMBER : mint));
    }
    // A fault lights the line it broke, and the spot, for a moment.
    // Before a risky shot of yours the line it could break glows faintly.
    const risk = !g.pause && g.preview?.risk, bad = risk || f;
    const end = (risk || f?.fault && g.pause > 0) && bad.hits[bad.hits.length - 1], shown = end ? v * (risk ? .45 : 1 - smooth(.8, 1.4, g.w - g.pause)) : 0;
    if (shown > 0) {
      const [hx, hy, hz] = end.p, i = hx < C ? 0 : W, front2 = end.axis === 2 && hz > C;
      const broke = bad.fault === 'Tin' ? [P(0, tin, L), P(W, tin, L)]
        : bad.fault === 'Fault' && front2 ? [P(0, service, L), P(W, service, L)]
        : bad.fault !== 'Out' || end.axis === 1 ? null : end.axis === 0 ? [P(i, rear, 0), P(i, front, L)] : front2 ? [P(0, front, L), P(W, front, L)] : [P(0, rear, 0), P(W, rear, 0)];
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
        if (g.pause && hit.t > g.time + .001) continue;
        const since = g.time - hit.t + (g.pause ? g.w - g.pause : 0);
        if (since < 0 || since >= .8) continue;
        // The harder the ball meets a surface, the wider and longer the ring.
        const q = f.path[max(0, f.path.indexOf(hit) - 2)], floor = hit.axis === 1;
        const hard = clamp(abs(hit.p[hit.axis] - q.p[hit.axis]) / max(.005, hit.t - q.t) / (floor ? 12 : 30));
        const spot = P(...hit.p), k = P.scale(hit.p[2]), wide = hit.axis ? 1 : .45, tall = floor ? .35 : 1;
        const age = since / (.2 + .16 * hard), full = hit === f.wall && hot;
        // What it leaves behind: a scuff on the floor, a dent in the front wall.
        const left = 1 - since / .8;
        if (floor) oval(spot, k * .1, k * .032, ink(AMBER, .5 * left));
        else if (hit === f.wall && hard > .4) {
          const r = k * (.07 + .12 * hard);
          oval(spot, r, r, ink(navy, .6 * left));
          c.beginPath();
          c.arc(...spot, r, .1 * TAU, .4 * TAU);
          line(null, ink(full ? HOT : AMBER, .75 * left * left), 1.4);
        }
        if (age < 1) {
          const size = (.1 + (.32 + .42 * hard) * sqrt(age)) * k;
          glow(spot, size * 2, size * (floor ? .65 : 2), AMBER, .62 * (1 - age) ** 2);
          oval(spot, size * wide, size * tall, ink(full ? HOT : AMBER, .85 * (1 - age)), 1 + 1.1 * hard);
        }
        // A full swing rings the front wall twice.
        const again = (since - .05) / .34;
        if (full && again > 0 && again < 1) {
          const size = (.2 + 1.15 * sqrt(again)) * k;
          oval(spot, size, size, ink(RED, .8 * (1 - again)), 2.2 * (1 - again) + .6);
        }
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
      if (g.time >= f.dead) {
        const lit = 1 - smooth(.25, .9, g.time - f.dead + (g.pause ? g.w - g.pause : 0)), [x, , z] = f.floor.p;
        const back = z < .3, at = n => back ? P(x + n, 0, 0) : P(x < C ? 0 : W, 0, z + n);
        line([at(-.45), at(.45)], ink(AMBER, .35 * lit), 9);
        line([at(-.45), at(.45)], ink('255,244,224', lit), 3);
      } else if (f.floor && !g.yours && !g.pause && !f.fault) {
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
    // Your power is a gauge on the floor round your feet. It fills from left to
    // right while the key is held, and its last third, marked in red, is a full
    // swing: fast and loose. A plain tap shows nothing, and neither does a ball
    // you will not reach. At the hit it opens out and is gone in .15 s.
    const swing = g.pick && !g.yours ? g.preview?.contact ? g.charge : 0 : g.yours && g.swung ? g.swung[1] : 0;
    const gone = g.yours ? smooth(0, .15, g.now) : 0, there = g.pause ? 0 : smooth(.22, .36, swing) * (1 - gone);
    if (there) {
      const [a, , b] = g.you.feet || g.you.p, at = P(a, 0, b), dot = c.getTransform().a / min(2, devicePixelRatio || 1);
      const r = limit(P.scale(b) * .52, 24 / dot, 62 / dot) * (1 + .35 * gone), from = .56 * TAU, sweep = .62 * TAU, thick = r * .13;
      const arc = (u, w, colour, width) => {
        c.beginPath();
        c.ellipse(...at, r, r * .42, 0, from - sweep * u, from - sweep * w, true);
        line(null, colour, width);
      };
      const full = swing >= 2 / 3;
      c.globalAlpha = v * there;
      c.lineCap = 'butt';
      if (full) glow(at, r * 1.7, r * .8, RED, .5);
      arc(0, 1, ink(navy, .85), thick * 2.1);
      arc(0, 1, ink(HOT, .28), thick);
      arc(2 / 3, 1, ink(RED, .6), thick);
      arc(0, swing, ink(full ? RED : HOT), thick);
      arc(.655, .678, ink(full ? HOT : RED), thick * 2.4);
      c.lineCap = 'round';
      c.globalAlpha = lit;
    }
    if (g.over && g.stay) verdict(P, g, v, walls);
    const players = g.you.p[2] > g.foe.p[2] ? [g.you, g.foe] : [g.foe, g.you];
    for (const o of players) o.bat = figure(P, g, o, v * (1 - .68 * night))?.centre;
    // The match is the small court enlarged, so sizes here are in its units. `px`
    // turns screen pixels into them (the field draws at up to two device pixels a
    // pixel), which keeps lettering readable in a narrow window too.
    const m = c.getTransform(), zoom = m.a / min(2, devicePixelRatio || 1), px = n => n / zoom;
    // Lettering on the court keeps a dark edge, so no court line cuts a word.
    function write(text, x, y, size, colour, align = 'center') {
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      c.textAlign = align;
      c.lineJoin = 'round';
      c.lineWidth = size * .22;
      c.strokeStyle = ink(navy, .8);
      c.strokeText(text, x, y);
      c.fillStyle = colour;
      c.fillText(text, x, y);
    }
    // Sample the trajectory itself: even between frames the ribbon turns
    // exactly at every wall. Keep the head visible over either shirt.
    function ribbon(shot, time, tail, fade, heat = 0) {
      // A faster ball draws a wider trail. A full swing's is hot: pale at the
      // core and red at the edge, cooling as it comes off the wall.
      const wide = .75 + .45 * clamp(shot.kmh / 110) + .4 * heat;
      const from = time - tail + (g.pause ? g.w - g.pause : 0);
      c.lineCap = 'round';
      let prev;
      for (const e of shot.path) {
        if (e.t < from) continue;
        const end = e.t >= time, here = end ? P(...place(shot, time)) : P(...e.p);
        const a = min(1, (e.t - from) / tail) * fade;
        if (prev) {
          // Flat ends, so the see-through layers do not bead where two pieces meet.
          c.lineCap = 'butt';
          if (heat) line([prev, here], ink(RED, a * .5 * heat), 5 * wide * a);
          line([prev, here], ink(AMBER, a * (.15 + .3 * heat)), (6 - 3 * heat) * wide * a);
          c.lineCap = 'round';
          line([prev, here], ink(heat > .4 ? HOT : AMBER, a * .93), .45 + 2.1 * a * wide * (1 - .2 * heat));
        }
        if (end) break;
        prev = here;
      }
    }
    if (g.previous) ribbon(g.previous.shot, g.previous.time, .22, .75 * (1 - g.time / .22));
    const heat = hot && f.wall && f.floor ? 1 - smooth(f.wall.t, f.floor.t, g.time) : +!!hot;
    if (f) ribbon(f, g.time, (f.name === 'Boast' ? .62 : g.yours ? .39 : .29) * (1 + .3 * heat), 1, heat);
    if (f && !g.pause) {
      // Off the strings the ball is drawn out along its path for a moment.
      const drawn = (1 - smooth(.1, .22, g.now)) * (g.time > 0);
      if (drawn) {
        const size = max(2.8, k * R);
        line([P(...place(f, g.time - (.007 + .013 * g.force) * drawn)), g.spot], ink(hot ? HOT : AMBER, .9 * drawn), 1.8 * size);
      }
      // A burst at the strings, gone in under a tenth of a second: short lines in
      // a star, more and longer with more power, and in the bot's colour for its hits.
      const u = g.now / (.075 + .02 * g.force);
      if (u < 1) {
        const from = f.path[0].p, at = P(...from), r = P.scale(from[2]) * (.15 + .3 * g.force), n = 5 + g.force * 6 | 0;
        const tone = g.yours ? HOT : mint, out = 1 - (1 - u) ** 2;
        glow(at, r * 1.5, r * 1.5, hot ? HOT : g.yours ? AMBER : mint, .75 * (1 - u));
        for (let i = 0; i < n; i++) {
          const a = (i + .37 * g.rally) / n * TAU, reach = r * (i % 2 ? .75 : 1.15), x = cos(a), y = sin(a);
          line([[at[0] + x * reach * (.35 + .5 * out), at[1] + y * reach * (.35 + .5 * out)], [at[0] + x * reach * (.6 + .5 * out), at[1] + y * reach * (.6 + .5 * out)]],
            ink(tone, 1 - u * u), (1.1 + 1.3 * g.force) * (1 - .6 * u));
        }
      }
    }
    // What the swing was worth: the speed, over the mark your ball leaves on the
    // front wall, for under half a second. Under it for a lob, which climbs, and
    // for a ball high on the wall once the rally count is there (logic_reward.py).
    const told = f?.wall && g.yours && !g.pause && !f.fault ? g.time - f.wall.t : -1;
    if (told > 0 && told < .5) {
      const [a, b] = P(...f.wall.p), size = max(px(12), min(px(hot ? 21 : 15), (P(W, 0, L)[0] - P(0, 0, L)[0]) * (hot ? .12 : .09))), off = P.scale(L) * .5 + size * .4;
      c.globalAlpha = v * smooth(0, .05, told) * (1 - smooth(.34, .5, told));
      write(f.kmh + ' km/h', limit(a, P(0, 0, L)[0] + size * 2.6, P(W, 0, L)[0] - size * 2.6), f.name === 'Lob' || g.rally > 7 && f.wall.p[1] > 1.2 ? b + off + size * .7 : b - off, size, ink(hot ? HOT : AMBER));
      c.globalAlpha = lit;
    }
    // Use the ball radius in court space with a visible minimum at the far wall.
    g.size = max(2.8, k * R);
    oval(g.spot, g.size + 1.1, g.size + 1.1, ink(navy, .76));
    const halo = k * .22;
    glow(g.spot, halo, halo, AMBER, .68);
    // A near miss, measured: from the racket, where it stopped, to the ball.
    const faded = smooth(.7, .95, beat);
    if (prize.short < 1.3 && g.you.bat && faded < 1) {
      const from = prize.from ||= g.you.bat, d = hypot(...from.map((n, i) => n - prize.at[i])), [a, b] = [P(...from), P(...prize.at)];
      const grown = still ? 1 : smooth(0, .14, beat), tip = [mix(a[0], b[0], grown), mix(a[1], b[1], grown)];
      c.globalAlpha = v * (1 - faded);
      line([a, tip], ink(navy, .8), 4);
      c.setLineDash([3, 3.4]);
      line([a, tip], ink(AMBER), 1.8);
      c.setLineDash([]);
      oval(b, 5, 5 * .6, ink(AMBER), 1.5);
      write(max(.1, d).toFixed(1) + ' m short', limit((a[0] + b[0]) / 2, P(0, 0, z)[0], P(W, 0, z)[0]), max(a[1], b[1]) + px(28), px(20), ink(AMBER));
    }
    // The referee's call, written on the front wall between points, where the eye
    // already is: the shot or the call by name, one plain line that says why and,
    // when it was earned, what was special about it. The flying "+1" says who took
    // the point; only when nothing flies is that a line here. In the
    // winner's colour; a let is nobody's and runs from one colour to the other.
    // Each line follows the last by a tenth of a second. Nothing here holds the
    // game up: it is gone before the next serve. The last call of a game stays.
    // In a narrow window the wall is too small for words. There they go in the
    // clear space above it, as wide as the court and below the score.
    function board(word, why, second, tag, who, show, t, swell) {
      const [mx, panel] = P(C, (service + front) / 2, L), wall = 2 * (P(W, 0, L)[0] - mx), tight = wall < px(130);
      const span = tight ? P(W, 0, 0)[0] - P(0, 0, 0)[0] : wall, pop = (from, amount) => {
        const u = clamp((t - from) / .2) - 1;
        return still ? 1 : 1 - amount * (u * u * (-2.7 * u - 1.7));
      };
      const across = (text, size) => (c.font = '600 ' + size + 'px Display,Arial,sans-serif', c.measureText(text).width);
      const fit = (text, size, room, least) => max(least, size * min(1, room / across(text, size)));
      // A great point is written larger, as far as the wall has room.
      const big = fit(word, max(px(26), span * .19 * swell), span * .92, px(20)), small = max(px(14), span * .066);
      const size = max(px(13), small * .86), room = span * .94, lines = across(why, size) > room && why.includes('|') ? why.split('|') : [why.replace('|', ' ')];
      const plain = max(px(12), size * min(1, room / max(...lines.map(text => across(text, size)))));
      const step = plain * 1.2, tall = big * .72 + plain * 1.4 + step * (lines.length - 1) + (second ? small * 1.4 : 0) + (tag ? small * 1.5 : 0);
      const top = tight ? max(P(C, front, L)[1] - px(12) - tall / 2, min(px(238) - m.f / m.a + tall / 2, P(C, tin, L)[1])) : panel;
      const my = max(top - tall / 2, tight ? 0 : P(C, front, L)[1] + px(8)) + big * .72, mid = my + plain * 1.4, low = mid + step * (lines.length - 1) + (second ? small * 1.4 : 0);
      const tone = a => who > 1 ? fade([mx - span * .4, 0], [mx + span * .4, 0], ink(AMBER, a), ink(mint, a)) : ink(who > 0 ? AMBER : mint, a);
      const alpha = from => { c.globalAlpha = v * show * (still ? 1 : smooth(from, from + .12, t)); };
      alpha(0);
      glow([mx, top], span * .66 * swell, tall * .85, who === 1 ? AMBER : mint, (who === 1 ? .2 : .1) * swell);
      write(word, mx, my - big * .36 + big * .36 * pop(0, -.34), big * pop(0, -.34), tone(1));
      alpha(.1);
      lines.forEach((text, i) => write(text, mx, mid + step * i, plain, ink('255,244,224', .96)));
      alpha(.18);
      if (second) write(second, mx, low, small, tone(1));
      // Two fine rules run out from the second line to the edges of the wall.
      const near = across(second, small) / 2 + small * .55, far = span * .45 * (still ? 1 : smooth(.2, .5, t));
      if (second && far > near + small) for (const d of [-1, 1]) line([[mx + d * near, low - small * .34], [mx + d * far, low - small * .34]], tone(.75), px(1.5));
      if (!tag) return;
      // What was special is stamped on last, solid, like a key that is lit.
      alpha(.46);
      const f = fit(tag, plain * .95, span * .88, px(11)), k = pop(.46, -.5), w = (across(tag, f) / 2 + f * .7) * k, y = low + small * 1.08, h = f * .78 * k;
      c.beginPath();
      c.roundRect(mx - w, y - h, 2 * w, 2 * h, h * .5);
      fill(null, tone(1));
      c.font = '600 ' + f * k + 'px Display,Arial,sans-serif';
      c.textAlign = 'center';
      c.fillStyle = ink(navy);
      c.fillText(tag, mx, y + f * k * .35);
    }
    const crit = brink(g), leave = crit ? 1.3 : 1.9, t2 = beat - 1.55;
    if (prize && (g.over || beat < leave + .3)) {
      const [word, , why] = g.called, nobody = word === 'Let';
      board(prize.word, why, nobody ? 'No point · Replay' : g.over ? won ? 'You win' : 'Bot wins' : prize.box ? '' : (won ? 'You' : 'Bot') + ' +1', prize.tag,
        nobody ? 2 : won ? 1 : -1, g.over ? 1 : 1 - smooth(leave, leave + .25, beat), g.over ? 9 : beat, 1 + (won ? .4 : .15) * prize.thrill);
    }
    // One point from the game: said on the wall until the serve is struck.
    if (crit && (g.pause ? t2 > 0 : g.rally === 1 && g.time < .4)) {
      board(crit === 2 ? g.points + '–' + g.bot : (g.games?.[+(crit < 0)] ? 'MATCH' : 'GAME') + ' BALL', crit === 2 ? 'Two points in a row wins it' : crit > 0 ? 'One more point wins it' : 'Save this one to stay in',
        crit === 2 ? 'Win by two' : (crit > 0 ? 'You lead ' : 'Bot leads ') + max(g.points, g.bot) + '–' + min(g.points, g.bot), '', crit,
        g.pause ? 1 : 1 - smooth(.1, .4, g.time), g.pause ? t2 : 9, 1.15);
    }
    // A reel says what it is and from where, and a review marks its evidence.
    const reel = s.reel, part = rolling(s) && reel.parts[reel.i];
    if (part?.board) board(...part.board, 1, reel.t, 1);
    else if (part) {
      c.globalAlpha = v;
      const ring = ([a, , b], r) => line(Array.from({ length: 33 }, (_, i) => P(a + r * cos(i * TAU / 32), 0, max(.04, b + r * sin(i * TAU / 32)))), ink(HOT), 2.4);
      const note = (text, [a, , b]) => { const [u, w] = P(a, 0, b); write(text, u, w + px(34), px(17), ink(HOT)); };
      const k = reel.k, other = k?.mine ? g.foe : g.you;
      if (k && !k.swing && reel.at) {
        ring(reel.at, .75);
        note('Held up ' + reel.held.toFixed(2) + ' s', [reel.at[0], 0, max(.3, reel.at[2] - .75)]);
      } else if (k?.swing && g.w > part.b - .5) {
        if (k.close) {
          // Inside the ring round the ball is too close to the swing.
          ring(g.ball, k.reason === 'Let' ? .95 : .66);
          note(k.near.toFixed(2) + ' m', g.ball);
        } else {
          const { hits, wall, path } = k.swing;
          line([path[0], ...hits.slice(0, hits.indexOf(wall) + 1)].map(e => P(...e.p)), ink(HOT), 2.4);
          ring(other.p, .45);
        }
      }
      const [mx, my] = P(C, front, L), size = px(15), y = my - px(14), label = CAMERAS[part.cam][0] + ' · ' + (k ? '0.4x' : '0.5x'), name = k ? 'REVIEW' : 'REPLAY';
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      const a = c.measureText(name).width + size * 1.2, from = mx - (a + size * .6 + c.measureText(label).width) / 2;
      c.beginPath();
      c.roundRect(from, y - size * 1.12, a, size * 1.55, size * .4);
      fill(null, ink(AMBER));
      c.textAlign = 'left';
      c.fillStyle = ink(navy);
      c.fillText(name, from + size * .6, y);
      write(label, from + a + size * .6, y, size, ink(HOT), 'left');
    }
    // The point itself: a "+1" leaves the wall, dips under the words and flies
    // to the score, which changes as it lands. The score sits in the page, so its place is turned
    // into the court's units.
    if (g.due && beat > .3) {
      const u = clamp((beat - .36) / .42), e = u * u * (3 - 2 * u), { right, top, height } = prize.box, dot = min(2, devicePixelRatio || 1);
      const from = P(C, service - .5, L), goal = [((right - 9) * dot - m.e) / m.a, ((top + height / 2) * dot - m.f) / m.a];
      for (let i = 4; i >= 0; i--) {
        const w = max(0, e - .05 * i * u), size = px(mix(38 + 14 * prize.thrill, 25, w)) * smooth(.3, .4, beat);
        c.globalAlpha = v * (i ? .3 - .06 * i : 1);
        const x = mix(from[0], goal[0], w), y = mix(from[1], goal[1], w) + px(60) * sin(w * TAU / 2) + size * .35;
        if (i) glow([x, y - size * .3], size * .7, size * .5, hue, .7);
        else write('+1', x, y, size, ink(hue));
      }
    }
    c.restore();
  }

  // The match view's own styles travel with the match, so the homepage
  // carries none of them until Play game is pressed.
  const css = [
    '#intro .is-playing small{position:fixed;inset:49px auto auto 3%;display:grid;width:172px;font:600 25px/1.5 Display,Arial,sans-serif;text-align-last:justify;font-variant-numeric:tabular-nums}',
    '#intro .court-level{position:absolute;left:50%;top:5px;transform:translateX(-50%);font:500 13px Display,Arial,sans-serif;color:#b9d5d9;text-align:center}',
    '#intro .court-level .court-play{padding:2px 13px;background:none;border-bottom:2px solid #9df4de55;border-radius:0;color:inherit!important}',
    '#intro .court-level :is([aria-pressed=true],button:enabled:hover){color:#ffca83!important;border-color:currentColor}',
    '#intro .court-vol{width:84px;margin:0;accent-color:#ffca83;cursor:pointer}',
    '#intro .court-score{color:#ffca83}',
    '#intro .court-bot{color:#9df4de}',
    '#intro :is(.court-score,.court-bot) i{display:inline-block;font-style:normal}',
    '@media(prefers-reduced-motion:no-preference){#intro small .ball{animation:court-ball .6s ease-in-out infinite alternate}}',
    '@keyframes court-ball{to{text-shadow:0 0 16px currentColor;opacity:.7}}',
    // The wall has said how the point ended. The line under the court stays empty until the serve.
    '#intro .is-playing:is([data-call$="+1"],[data-call$=win],[data-call$=wins],[data-call^="Let ·"])::after{content:none}',
    '@media(max-width:640px){#intro .court-focus .court-key{top:58px;left:auto;right:3%;max-width:calc(94% - 196px);text-align:right;text-wrap:balance}#intro .court-focus .court-level{top:auto;bottom:240px;width:94%}}',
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
    '#intro .court-focus .court-play{box-shadow:none}',
    '#intro .court-focus .court-play:focus-visible{outline:2px solid #ffca83;outline-offset:2px}',
    '#intro .court-focus:has([data-call$=" win"],[data-call$=" wins"]) .court-help>:not(.court-sum){opacity:0;transition:opacity .3s}',
    '#intro .is-playing[data-games*="-"] :is(.court-score,.court-bot){position:relative}',
    '#intro .is-playing[data-games*="-"] :is(.court-score,.court-bot)::after,#intro .court-match i{--o:radial-gradient(circle,#0000 2.4px,currentColor 3px 4px,#0000 4.6px);--x:radial-gradient(circle,currentColor 4px,#0000 4.6px);content:"";width:26px;height:10px;background:var(--a,var(--o)) 0 0/10px 10px no-repeat,var(--b,var(--o)) 14px 0/10px 10px no-repeat}',
    '#intro .is-playing[data-games*="-"] :is(.court-score,.court-bot)::after{position:absolute;left:calc(100% + 12px);top:15px}',
    '#intro :is([data-games^="1"] .court-score,[data-games$="1"] .court-bot)::after{--a:var(--x)!important}',
    '#intro :is([data-games^="2"] .court-score,[data-games$="2"] .court-bot)::after{--a:var(--x)!important;--b:var(--x)!important}',
    '#intro .court-match i:is([data-n="1"],[data-n="2"]){--a:var(--x)}',
    '#intro .court-match i[data-n="2"]{--b:var(--x)}',
    '#intro .court-focus .hero-field{transition:opacity .2s}',
    '#intro .court-focus .hero-field:focus-visible{outline:none}',
    '#intro .court-focus:has([data-call^=Paused]) .hero-field{opacity:.4}',
    '#intro .court-focus:has(.court-sum) .hero-field{opacity:.5}',
    '#intro .court-focus:has(.court-sum) :is(.court-rally,.court-pace,.court-legs){display:none}',
    '#intro .is-playing[data-call^=Paused]::after{color:#ffe1b4;font-weight:600}',
    '#intro :is(.court-help,.court-move){position:fixed;bottom:4%;display:grid;grid-template-columns:repeat(3,1fr);gap:7px 4px;width:178px}',
    '#intro .court-help{right:3%;font:500 14px Display,Arial,sans-serif;text-align:center;color:#b9d5d9;pointer-events:none}',
    '#intro .court-move{left:3%}',
    '#intro .court-again{position:fixed;left:3%;bottom:calc(4% + 172px);display:flex;gap:18px;opacity:1!important}',
    '#intro .court-left{order:1;font-size:15px;color:#b9d5d9}',
    '#intro .court-focus:has(.court-sum) .court-left{display:none}',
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
    '@keyframes court-card{from{opacity:0;translate:0 40px}}@keyframes court-stamp{from{opacity:0;scale:1.5}}',
    '@media (prefers-reduced-motion:no-preference){#intro .court-help:has(.court-sum){animation:court-card .42s cubic-bezier(.2,.8,.2,1)}#intro .court-marks .best{animation:court-stamp .16s .5s ease-out backwards}}',
    '#intro .court-sum .court-top{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 28px;margin:0}',
    '#intro .court-sum strong{font:600 17px/1.4 Display,Arial,sans-serif;color:#ffca83}',
    '#intro .court-sum strong.lost{color:#9df4de}',
    '#intro .court-sum strong span{color:#b9d5d9;font-weight:500}',
    '#intro .court-match{display:flex;align-items:center;gap:9px;color:#d8ecee}',
    '#intro .court-match i{color:#ffca83}',
    '#intro .court-match i.bot{color:#9df4de}',
    '#intro .court-sum .court-story{margin:8px 0 18px;max-width:21em;text-align:left;font:600 27px/1.22 Display,Arial,sans-serif;letter-spacing:-.005em;text-wrap:balance;color:#fff4e0}',
    '#intro .court-story span{display:inline-block}',
    '#intro .court-sum .court-marks{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 28px;margin:0 0 18px}',
    '#intro .court-sum .court-marks div{margin:0}',
    '#intro .court-marks b{display:block;font:600 30px/1.2 Display,Arial,sans-serif;font-variant-numeric:tabular-nums;color:#d8ecee}',
    '#intro .court-marks b i{font:500 14px Display,Arial,sans-serif;color:#b9d5d9}',
    '#intro .court-marks small{font:500 13px/1.4 Display,Arial,sans-serif;color:#b9d5d9}',
    '#intro .court-marks .best{display:inline-block;padding:1px 8px;margin-left:-8px;border-radius:9px;background:#ffca83;color:#051923;font-weight:600}',
    '#intro .court-sum .court-goal{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 20px;margin:0 0 18px;color:#d8ecee}',
    '#intro .court-goal i{flex:0 0 100%;height:6px;border-radius:3px;background:linear-gradient(#ffca83 0 0) 0/calc(var(--v)*100%) 100% no-repeat,#9df4de40}',
    '#intro .court-sum .court-go{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 20px}',
    '#intro .court-sum [data-up]{background:none;outline:1px solid #9df4de80;color:#9df4de!important}',
    '#intro .court-sum table{flex:auto}',
    '#intro .court-sum section{border-top:1px solid #9df4de33;padding-top:14px}',
    '@media (max-width:660px){#intro .court-focus:has(.court-sum) .is-playing small{visibility:hidden}#intro .court-help:has(.court-sum){padding:16px}#intro .court-sum .court-marks{gap:10px;white-space:nowrap}#intro .court-marks :is(div,small){font-size:12px;letter-spacing:-.01em}#intro .court-marks b{font-size:24px}#intro .court-marks b i{font-size:11px}#intro .court-sum .court-story{font-size:22px}}',
    '#intro .court-sum section{display:flex;flex-wrap:wrap;gap:14px 32px;align-items:start}',
    '#intro .court-sum table{width:auto;margin:0;border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '#intro .court-sum :is(thead,tr){border:0;background:none}',
    '#intro .court-sum :is(th,td){padding:3px 0;font:500 15px/1.4 Display,Arial,sans-serif;letter-spacing:0;text-transform:none;color:#d8ecee;text-align:left}',
    '#intro .court-sum :is(th,td)+:is(th,td){padding-left:18px;font-weight:600;color:#ffca83;text-align:right}',
    '#intro .court-sum :is(th,td):last-child{color:#9df4de}',
    '#intro .court-sum table+table :is(th,td){color:#d8ecee}',
    '#intro .court-sum table+table td:nth-child(3){color:#ffca83}',
    '#intro .court-sum thead tr{border-bottom:1px solid #9df4de55}',
    '#intro .court-sum div{margin:14px 0 0;color:#b9d5d9}'
  ].join('');

  SCENES.projects = Object.assign({}, SCENES.projects, {
    live: true, ball: true, keyboard, before: held(glass), after: held(paint), css, levels,
    help: '<div class="court-again"></div><div class="court-move"><span><kbd data-move="w">W</kbd></span><kbd data-move="a" data-aim="-1">A</kbd><kbd data-move="s">S</kbd><kbd data-move="d" data-aim="1">D</kbd><span>Move · A/D to aim</span><span>Hold a shot for power</span><span>Incoming bounce</span><span>Your target</span></div><div class="court-cue"></div><em class="court-tip"></em>'
      + ['u', 'i', 'j', 'k', 'l']
        .map(key => '<span><kbd data-shot="' + shotsByKey[key] + '">' + key.toUpperCase() + '</kbd> ' + shotsByKey[key] + '</span>').join(''),
    // After the last point: who won the rallies, and who gave them away.
    summary(g) {
      const shots = Object.entries(g.breakdown);
      const row = (label, ...cells) => '<tr><th scope="row">' + label + '</th><td>' + cells.join('</td><td>') + '</td></tr>';
      const table = (head, body) => '<table><thead><tr><th>' + head.join('</th><th>') + '</th></tr></thead><tbody>' + body + '</tbody></table>';
      return hook(g)
        + '<section>' + table(['This game', 'You', 'Bot'], row('Winners', g.stat[0], g.stat[1]) + row('Errors', g.stat[2], g.stat[3])
          + row('Strokes awarded', g.points - g.stat[0] - g.stat[3], g.bot - g.stat[1] - g.stat[2]) + row('Fastest, km/h', g.top, g.fast))
        + (shots.length ? table(['Your shots', 'Hits', 'Winners', 'Errors'], shots.sort((a,b) => b[1][0] - a[1][0]).map(([key, counts]) => row(key, ...counts)).join('')) : '')
        + '</section><div>' + (g.reviews[1] ? 'Reviews\u00a0won\u00a0' + g.reviews[2] + '\u00a0of\u00a0' + g.reviews[1] + ' · ' : '') + 'Lets\u00a0replayed\u00a0' + g.lets + ' · Volleys\u00a0' + g.volleys + ' · Time\u00a0on\u00a0the\u00a0T\u00a0'
        + Math.round(100 * g.centre / (g.played || 1)) + '%</div>';
    },
    amber(s, t) {
      const g = game(s, t);
      return [...g.spot, g.size || 3.5, g.gone, 0];
    }
  });
};
