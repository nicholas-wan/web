/* The hidden squash game. The field supplies its lines, its amber ball and the clock.
   Court coordinates: x across, y up, z from the glass towards the front wall.
   See docs/contracts/home.md for sources, approximations and controls. */
window.heroPictures.version = '2.34';
window.heroPictures.projects = function (HERO) {
  'use strict';
  const { AMBER, COURT, PALE, SCENES, TAU, clamp, court: lens, ease, mix, rgba: ink, smooth } = HERO;
  // Where everything is drawn. The players borrow a sheet of their own when one hides the other.
  let c = HERO.cx;
  const sheets = [], trace = points => {
    if (c === HERO.cx) return HERO.trace(points);
    c.beginPath();
    points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
  };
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
  // snug: how much of that window counts, less for a kill from a poor position.
  function flight(origin, launch, slice = 0, serve = false, snug = 1) {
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
      const keep = smooth(1, 3, max(gap / GAP, (t - last.t) / LATE) / snug);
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
    return { path, hits, wall, floor, fault, nick, dead, end: t, launch, kmh: Math.round(3.6 * hypot(...launch)) };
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
    Serve: q => q < .2 ? [17 + 7 * q, 4.3, 0] : q > .7 ? [18 + 8 * q, 2.15, 0] : [14.4 + 8 * q, 2.42 + 2 * q, 0],
    Volley: q => [19 + 8 * q, 1.4 - .32 * q, 0],
    Kill: q => [23 + 8 * q, .69 - .08 * q, 1.8],
    Drop: () => [8, .72, 2],
    Lob: () => [9.2, 4.32, .6],
    Boast: q => [13.52 + 4 * q, .79, 0]
  };
  // The back wall boast. The ball is struck up into the back wall and one arc carries it the
  // length of the court. A tap goes high and slow. Holding the key swings flatter and harder:
  // it is there sooner, and strays more. Look for the pace whose arc meets the front wall
  // half a metre over the tin, then swing with the error of the day.
  const BACK = 'Back wall boast';
  function offBack(p, x, q, err, drift) {
    const push = clamp((q - .4) / .6), rise = max(.2, min(mix(.8, .52, push), Math.atan2(1.75 - p[1], p[2])));
    let a = 12, b = 44, vx = (x - p[0]) / 2.1, end;
    const swing = (v, up, wide) => flight(p, cap([wide, v * sin(up), -v * cos(up)]));
    for (let i = 0; i < 12; i++) {
      const v = (a + b) / 2, f = swing(v, rise, vx);
      if (f.fault === 'Out' || f.wall?.p[1] > 1.1) b = v;
      else a = v;
      end = f.floor || f.path[f.path.length - 1];
      if (f.wall) vx += .9 * (x - end.p[0]) / end.t;
    }
    const pace = (a + b) / 2 * (1 + .02 * err), up = rise + .015 * err, way = x < C ? -1 : 1;
    let f = swing(pace, up, vx += drift / end.t);
    // Coming down a hand's width from the join of floor and side wall, it is let into the nick.
    const near = !f.fault && min(f.floor.p[0], W - f.floor.p[0]);
    if (near && near < .3 && fore(f.floor.p) === way) for (let i = -12; i <= 12 && f.nick !== 'full'; i++) {
      const tried = swing(pace, up, vx + .02 * i);
      if (tried.nick === 'full') f = tried;
    }
    return Object.assign(f, { name: BACK });
  }
  function playerShot(name, p, dir, edge = 0, q = .62, err = 0, drift = 0) {
    // Neutral aim follows the contact side except for the diagonal working boast.
    dir ||= name === 'Boast' ? -fore(p) : fore(p);
    if (name === 'Drive' && dir === -fore(p)) name = 'Crosscourt';
    if (name === BACK) return offBack(p, C + dir * (dir === fore(p) ? 2.6 : 1.75), q, err, drift);
    // A full swing at a kill across the court, from in front of the short
    // line or a step behind it, goes for the nick. From the middle either way is across.
    const nook = name === 'Kill' && dir * (p[0] - C) < .5 && q > 1 && p[2] > short - .9;
    return strike(name, p, C + dir * (nook ? C : 2.7), q, edge, false, dir, err, drift);
  }
  // No two swings are alike. The miss grows from deep in the court, at full
  // stretch, on tired legs and at full power. A kill wants a ball above the
  // knee, and is far surer off a loose one with the striker set near the T (ripe).
  // err is metres at the front wall, drift metres across the court.
  // push is your hold above a tap (0 to .6): a firm drop, a punched lob and a
  // hard boast are looser too, or their pace would be free.
  // A stretch costs a kill less the nearer the front wall, and in full from UPCOURT m out: the ball has less room to stray.
  // It cost the same everywhere, which aimed a stretched kill from the front under the top of the tin.
  const UPCOURT = 4;
  const strains = (name, p, edge) => name === 'Kill' ? edge * min(1, (L - p[2]) / UPCOURT) ** 2 : edge;
  function slip(g, name, p, edge, q, legs, skill = 1, push = 0) {
    const z = () => 2 * (g.random() + g.random() + g.random() - 1.5);
    // Past twenty shots a rally asks more of both players with every stroke.
    // Off the back wall: best within a foot of it, and worse with every step further out.
    if (name === BACK) {
      const loose = skill * (1 + .2 * edge + .4 * (1 - legs) + (p.stuck || 0) * mix(.8, .2, poise(p))) * (1 + max(0, p[2] - .3)) * (1 + 1.2 * max(0, push));
      return [.28 * loose * z(), .5 * loose * z()];
    }
    const d = L - p[2], hard = skill * (1 + 1.6 * strains(name, p, edge) + .8 * (1 - legs) + .05 * max(0, (g.rally || 0) - 20));
    const base = name === 'Kill' ? (.04 + .022 * max(0, d - 2.5) + .2 * max(0, .5 - p[1]) + .06 * max(0, q - .7) + .16 * lofty(p)) * mix(1, SURE, ripe(p, edge))
      : name === 'Drop' ? (.03 + .02 * max(0, d - 3.5) + .03 * push) * mix(1, [.6, .72, .85, .6][g.rank] || 1, p.sure || 0) : name === 'Lob' ? .08 + .08 * push
      : name === 'Boast' ? .05 : .02 + .1 * max(0, q - .6);
    // Dug out: at worst two in five go down, and the rest sit up or come off the side wall loose.
    if (name === 'Boast' && p.dug) {
      const k = p.dug ** 2;
      return [(base * hard + .4 * k) * z() - .15 * k, .18 * mix(1.35, .65, poise(p)) * hard * (1 + 1.5 * k) * z()];
    }
    // Power costs control. A full swing strays off the wall and off its
    // length, where it can be cut off. A measured one stays tight.
    const off = [base * hard * z(), mix(1.35, .65, poise(p)) * (name === 'Drive' ? .14 * (1 + 2.2 * max(0, q - .6)) : name === 'Boast' || name === 'Kill' ? .18 : .18 * (1 + push)) * hard * z()];
    if (name === 'Drive' && !(off[1] < 0 && clips(g, p, -off[1]))) off[1] = abs(off[1]);
    return off;
  }
  // A straight drive that errs wide (drift below 0) is hit with too much angle: it catches the side wall early, on its way back from
  // the front wall, and comes out loose. It takes an error of EARLY m, which a player who is set all but never makes and one who is
  // rushed, stretched, tired or swinging flat out often does. VEER is how readily a level does it, by g.rank (Pro, Competitive, Club, Champion): yours, then the bot's.
  // A ball already near the wall leaves no angle to err by.
  const VEER = [[1.2, 1.1, .8, 1.2], [.95, 1.15, 1.4, .8]], EARLY = .26;
  const clips = (g, p, off) => !g.warmup && off * (VEER[g.yours && !g.duo ? 1 : 0][g.rank] || 0) * smooth(FREE, .9, C - abs(p[0] - C)) > EARLY;
  // No ball leaves the strings faster than a strong club player's hardest
  // drive, however wild the mis-hit: 160 km/h, held here in m/s.
  const TOP = 160 / 3.6;
  const cap = v => { const k = TOP / hypot(...v); return k < 1 ? v.map(n => n * k) : v; };
  // How tight a ball is: 1 with its middle within NEAR m of a side wall, 0 past FREE m. The racket head
  // cannot get behind it. A straight shot is scraped off the wall: slower, higher and towards the middle.
  // A boast goes into that wall anyway and loses nothing. Your landing guide shows the same shot.
  // Closer than CLOSE m a ball cannot be volleyed at all, serve or rally, by either player: the head is
  // .2 m wide and needs as much again to swing through. It is let go and played after the bounce.
  const NEAR = .08, FREE = .25, CLOSE = .3;
  const glued = p => smooth(FREE, NEAR, C - abs(p[0] - C));
  // Past this it spoils a swing: within 22 cm of the wall. A miss there is the doing of whoever sent it.
  const CLINGS = .1;
  // How much of the head is on the wall in a swing at it, 0 to 1. Only heard.
  const rubs = p => smooth(CLOSE + .02, NEAR, C - abs(p[0] - C));
  // Time in hand, 0 to 1, .5 where nobody has measured it: how long the striker has been set beside the ball.
  const poise = p => p.hand == null ? .5 : smooth(0, 1, p.hand);
  // How dead a ball in the back court is, 0 to 1. Its second bounce is at the foot of the back wall,
  // whether it reached that wall or not, and it is already far back when it is struck.
  function dying(f, p, t) {
    if (f.fault || f.dead || !f.floor || t < f.floor.t) return 0;
    return smooth(f.name === 'Lob' ? .9 : .6, f.name === 'Lob' ? .3 : .15, place(f, f.end)[2]) * smooth(2.7, 1.1, p[2]);
  }
  // When the conditions are right a straight drive or drop is played along the side wall. In the groove, 0 to 1:
  // in balance and nearly standing, set beside the ball, legs left in him, a ball that comes up to the knee (rise, as for
  // the kill) and is not over the shoulder, not dying and not itself on the wall. HUGS is how much of it a level gives, by g.rank: yours,
  // then the bot's. The bot is there at seven tenths of the way and then strays half
  // as far: it is set for less long than you are and hits harder, and yours were twice as often tight as its own.
  const HUGS = [[1, .9, .7, 1], [1, .95, .2, 1]], HUG = .06;
  const groove = (g, p, a) => min(1, (g.yours ? 1.4 : 1) * (planted({ home: 0, run: p.run }, stretch(a, p)) * smooth(0, .5, p.hand) * smooth(.15, .45, a.legs) * smooth(.25, .45, p.rise) * smooth(1.9, 1.5, p[1])
    * smooth(.4, .1, p.dead) * (1 - glued(p))) ** (g.warmup ? 1 : .6)) * HUGS[g.yours ? 1 : 0][g.rank];
  // Set for as long as is usual for you, or for the bot at its level, a shot is what it was before.
  const gauge = (g, p, t, a) => {
    Object.assign(p, { dead: .75 * dying(g.shot, p, t), hand: (a.hand || 0) * (g.yours ? [1, 1.15, 1.6][g.ease] : 2), home: g.yours ? distance(a.p, T) : L - p[2] - 5, run: hypot(a.vx || 0, a.vz || 0),
    rise: g.shot.path.reduce((top, e) => e.t >= t && e.p[1] > top ? e.p[1] : top, p[1]) });
    // At his distance from ball and wall, with a moment to spare: 1. Rushed or cramped: 0.
    const free = 1 - crowded(a.p, p);
    p.hug = groove(g, p, a) * free;
    p.set = g.warmup ? 0 : smooth(0, .5, p.hand) * free * (1 - p.dead);
    p.sure = g.shot.hits?.some(h => h.axis === 2 && h.p[2] < C && h.t > g.shot.floor?.t && h.t < t) ? smooth(.2, .7, p.hand) : 0;
    // Too near the back wall. The racket head is .2 m wide and needs that and a hand's width more to come up behind the ball: with
    // less room a straight swing goes wrong more and more often (jam), and a boast, which comes round from the side, only
    // with less than a head's width (stuck). Time in hand is worth 5 cm either way, and a ball on the side wall costs 5.
    const room = g.warmup || t < g.shot.floor?.t ? 9 : p[2] + .1 * (poise(p) - .5) - .05 * glued(p);
    p.jam = smooth(.34, .14, room);
    p.stuck = smooth(.2, .08, room);
    // How hard a boast is from here, for a ball dying in the corner or one with no room behind it: by the room, the time and the stretch.
    p.dug = room > 8 ? 0 : max(smooth(.1, .4, p.dead), p.jam) * clamp(.65 * smooth(1.1, .2, room) + .45 * (1 - poise(p)) + .15 * stretch(a, p));
    return p;
  };
  // The way out of the corner when the shot asked for is not on: a boast, off the back wall as the last resort, or nothing to change.
  const outOf = (p, name) => name === BACK ? '' : p.stuck > .5 ? BACK : p.jam > .5 && name !== 'Boast' ? 'Boast' : '';
  // Said once a ball and then held (g.told): the boast, or the back wall, which is said only while O is on or a press of it is kept. From the boast to the back wall once, never back.
  // A ball tight to the side wall that comes off the back wall, but not far enough for a racket behind it.
  const shallow = g => g.late && !g.pick && g.late.p[2] < .15;
  // Seconds to read a new line and find its key.
  const READ = .5;
  // Club's tip for a ball at the wall has the line to itself.
  const tightly = g => /^Tight/.test(g.tip?.[1]);
  function counsel(g) {
    const f = g.shot, was = g.told?.f === f ? g.told : g.told = { f, to: '' }, p = g.pick ? g.preview?.pick === g.pick && g.preview.contact?.p : !g.late && g.meets, { on, only } = g.glass || 0;
    if (g.yours || f.fault || was.to === BACK) return;
    // Known as the bot hits, for a ball that will leave no room: O pressed then is kept until the ball is off the front wall.
    const asked = react => intercept({ ...g, pick: BACK, react, armed: false, leap: null }), back = p?.stuck > .5 && (on || early(g) && asked()), tip = g.time > .05 && g.tip?.[0] || '';
    const late = 'Too late to ' + (g.pick || was.to || (tip[0] === 'U' ? 'Boast' : 'Drive')).toLowerCase() + ' · ';
    // The only shot left is said while there is still time to read it and press. After that nothing is.
    if (on && only || back) g.told = { f, to: BACK, say: !(on && only || was.to || g.time > .05 && (tip || g.snug || g.hard)) ? 'Too deep · O hits the back wall' : asked(g.time + READ) ? late + 'O hits the back wall' : '' };
    else if (!was.to && (p && (p.jam > .5 || g.dying && !g.late) || shallow(g))) g.told = { f, to: 'Boast', say: p?.jam > .5 || g.late ? tip || g.pick && g.late ? late + 'U boasts it out' : 'Too deep · U boasts it out' : (f.name === 'Lob' ? 'Dying lob' : 'Dying length') + ' · Boast it' };
  }
  // What it says now: nothing once the shot picked will do.
  const escape = g => {
    const { f, to } = g.told || 0, c = g.preview?.pick === g.pick && g.preview?.contact;
    return !to || f !== g.shot || g.yours || g.pause || to === BACK && !g.glass?.on && !early(g) || g.pick === to || g.pick === BACK || !g.pick && slipped(g)
      || g.pick && c && (c.t < f.floor.t || (g.pick === 'Boast' ? !(c.p.stuck > .5) : !(c.p.jam > .5) && (!g.dying || g.pick === 'Lob'))) ? '' : to;
  };
  // Club's tip on a ball at the wall, against the shot picked: 0 no such tip or no shot yet, 1 still true, 2 done with.
  const heeded = g => {
    const c = g.preview?.pick === g.pick && g.preview?.contact;
    return !g.pick || g.pause || g.yours || !/^Tight/.test(g.tip?.[1]) ? 0 : [...g.tip[0]].some(k => shotsByKey[k.toLowerCase()] === g.pick) || c && !c.air && !(glued(c.p) > .15) ? 2 : 1;
  };
  // A ball coming back off the back wall is worth waiting for: until this moment, when it is far enough out, or as far as it comes.
  const emerges = f => {
    if (f.out === undefined) {
      const b = !f.dead && f.floor && f.hits.find(h => h.axis === 2 && h.p[2] < C && h.t > f.floor.t), e = b ? f.path.filter(e => e.t > b.t && e.t < f.end - .1 && e.p[1] > .1) : [];
      f.out = (e.find(e => e.p[2] >= .4) || e.pop())?.t || 0;
    }
    return f.out;
  };
  // How ripe a ball is for the kill, 0 to 1: a loose ball, and a striker who is near the T and set.
  // Loose: it sits up, and is clear of the side wall, so the racket can come down on it. Sitting up is the height
  // it is at or still rises to before its second bounce (rise), SIT m or more and not at all under LOW: the game
  // takes a ball just off its bounce, at the shin, so the height at the strings would call nearly every ball
  // low. A drop or a boast stays down, a drive that lands short comes up. Clear is its middle CLEAR m off the
  // side wall, and not at all within CRAMPED.
  // Near the T: the bot's feet within HOME m of it (not at all past AWAY). Yours may be anywhere in the front two thirds: home is
  // then how far back the ball is, less 5 m, so a ball within 6.5 m of the front wall counts in full and one past 7.5 m not at all.
  // Set: in balance, a stretch of POISED or less (not at all past REACHING), and standing or nearly, at STEADY m/s
  // or less (not at all at RUNNING). Where nobody has measured where he stands, nothing is ripe and a kill is what it was.
  const LOW = .35, SIT = .55, CRAMPED = .4, CLEAR = .9, HOME = 1.5, AWAY = 2.5, POISED = .1, REACHING = .45, STEADY = 1.5, RUNNING = 3.5;
  const sitter = p => smooth(LOW, SIT, p.rise) * smooth(CRAMPED, CLEAR, C - abs(p[0] - C));
  const planted = (p, edge) => smooth(AWAY, HOME, p.home) * smooth(REACHING, POISED, edge) * smooth(RUNNING, STEADY, p.run);
  // Lofty, 0 to 1: overhead, and at the T or behind it, as a good lob is met. Never ripe: the kill is a gamble.
  const lofty = p => smooth(1.5, 2, p[1]) * smooth(4.6, 6.2, L - p[2]);
  const ripe = (p, edge) => p.home == null ? 0 : sitter(p) * planted(p, edge) * (1 - lofty(p));
  // A ripe kill strays SURE as far as the same kill would otherwise. It still finds the tin now and then, about
  // one in fifteen where it was one in six (owner: one in a hundred, at .4, "is really low"), and a full swing more often than a tap.
  const SURE = .55;
  // Your ripe kill is also aimed higher, by LIFT m times its power: 2 cm for a tap, 6 for a full swing, which else has half a tap's room.
  const LIFT = .05;
  // The nick is for a really good position, yours or the bot's: a ripe ball, no reaching, struck above the knee, near the front. prime is how
  // good, 0 to 1. At 0 a kill that asks for it is a plain one. Above, it strays across the court, not at the tin: by STRAYS, worst to best.
  // And the worse the position the smaller the window that makes a nick (SNUG at 0), so a kill that finds the join by accident seldom dies in it.
  const STRAYS = [1.6, .4], SNUG = .3;
  const prime = (p, edge) => ripe(p, edge) ** 2 * smooth(.2, 0, edge) * smooth(.4, .75, p[1]) * smooth(5.2, 4, L - p[2]);
  // A straight shot at a ball that clings goes back along its own wall: the racket can only push it that way. A drive is slower and shorter for it, down about
  // the back of the service box. How far off the wall it comes is the error of the swing, `stray` m: little for a player who is set and does not swing hard.
  // `set`: from the right distance a short swing still sends it down the wall to a length, and it does not sit up.
  function scrape(f, dead = 0, hug = 0, stray, set = 0) {
    const p = f.path[0].p, along = stray >= 0 && glued(p) >= dead, long = along && f.name === 'Drive';
    // A push is seldom in the tin: a drive that would be is pushed back unless the swing was a poor one.
    const k = f.fault && !(long && glued(p) > .5 && stray < .3) || /Boast|Serve/.test(f.name) ? 0 : max(glued(p), f.name === 'Lob' ? dead / 2 : dead) * (1 - hug);
    if (k < .02) return f;
    const d = L - R - p[2], vz = min(f.launch[2], long ? 10 + .9 * d + 1.6 * set : 7.5 + .7 * d), u = d / vz;
    const x = along ? C + fore(p) * (C - .24 - stray) : C + .5 * (p[0] - C), loose = [(x - p[0]) * vz / (d + (along ? 7.5 : 5)), ((long ? 1.95 + .14 * d + .05 * set : .9 + .22 * d) - p[1]) / u + G * u * .56, vz];
    const poor = [k, 1].map(n => flight(p, f.launch.map((v, i) => mix(v, loose[i], n)))).find(w => !w.fault);
    return poor ? Object.assign(poor, { name: f.name, scoop: long ? k * (1 - .9 * set) : k, limp: k > glued(p) }) : f;
  }
  // The first good place off the back wall: clear of the side wall, or nearly, with time to swing.
  // None if it dies in the corner.
  function wayback(f, p, room = min(.2, .5 * glued(p))) {
    const b = !f.dead && f.floor && f.hits.find(h => h.axis === 2 && h.p[2] < C && h.t > f.floor.t);
    const good = b ? f.path.filter(e => e.t > b.t + .02 && e.t < f.end - .12 && e.p[1] > .1 && glued(e.p) <= room) : [];
    // Out of the corner, where there is a swing, or as far out as it comes.
    return good.find(e => e.p[2] > .5) || good.pop();
  }
  // A boast that ends in the front nick, looked for a little harder and higher than the one played. Or a drop, at the pace it was
  // played: only its line across the court is looked for, to the side wall it was going to.
  // Nothing is found from in front, or where no swing reaches the join: then it stays the shot it was.
  function corner(f, drop) {
    const p = f.path[0].p, [x, y, z] = f.launch, d = L - R - p[2];
    for (const m of drop ? [1, 1.08, .94] : [1.15, 1.3, 1.45, 1.6]) {
      let a = drop ? 0 : .7, b = drop ? 9 : 1.5, lift = y * m + (drop ? 0 : 1.2) - .5 * G * (d / z) * (m - 1 / m);
      for (let i = 0; i < 12; i++) {
        const n = (a + b) / 2, w = flight(p, cap([(drop ? fore(f.floor.p) : x * m) * n, lift, z * m]), drop ? 2 : 0), side = w.wall && w.hits.find(h => (drop || h.t > w.wall.t) && h.axis < 2);
        if (w.nick === 'full' && w.floor.p[2] > short + 2) return Object.assign(w, { name: f.name });
        if (!w.wall || w.fault || side?.axis === 0) b = n;
        else a = n;
      }
    }
    return f;
  }
  // The odds of it, about a tenth at best: a tight ball, played from deep and hit firmly. Bent towards fun.
  // A drop from behind the short line rolls out of the nick ROLLS of the time at best (owner, 26 Dec 2026: "held with a bit of power, is a
  // great shot that hits the nick"): held until the gauge shows and let go before it is red, by a player set for it (p.hug), off a ball
  // that has come up. Any other is the firm drop it was, longer than a tap. The bot has no hold: three in ten of its drops count as one.
  const ROLLS = 1 / 8, rolls = (g, p, firm) => ROLLS * smooth(5, 5.5, L - p[2]) * smooth(.45, .7, p.hug || 0) * smooth(.25, .45, p[1]) * (g.yours && !g.duo ? .3 : smooth(.2, .3, firm) * smooth(.67, .6, firm));
  const lucky = (g, f, firm) => {
    const p = f.path[0].p, k = glued(p), drop = f.name === 'Drop', odds = drop ? rolls(g, p, firm) : (.008 + .1 * k) * (.4 + .35 * smooth(4, 8, L - p[2]) + .25 * firm);
    return (drop && !f.frame || f.name === 'Boast') && odds && !f.fault && !f.nick && g.random() < odds ? corner(f, drop) : f;
  };
  const strike = (...how) => {
    const p = how[1], drive = how[0] === 'Drive';
    // The wall guides a straight drive beside it: a smaller error across the court.
    if (drive) how[8] = (how[8] || 0) * mix(1, .6, smooth(.4, .15, C - abs(p[0] - C)));
    return scrape(swing(...how), p.dead, drive ? p.hug : 0, drive || fore([how[2]]) === fore(p) ? min(1.6, 1.2 * abs(how[8] || 0)) : -1, p.set);
  };
  // Taken in the air near the side wall, the head clips the plaster: never with the ball ROOM m clear of it, more often the
  // closer it is, always within CLOSE, and a full swing (1) sooner than a tap (0). A draw like `luck` in game():
  // .25 it clips the wall and still gets strings on the ball, which comes off loose, .12 it clips the wall and misses,
  // .04 it misses both, 9 nothing touched.
  const ROOM = .46;
  const clip = (g, p, swing, sure) => {
    const room = C - abs(p[0] - C) - .05 * swing, odds = sure ? 1 : smooth(ROOM, .2, room), u = odds ? g.random() / odds : 1;
    return u >= 1 ? 9 : u < .15 ? .04 : u < .15 + mix(.15, .6, smooth(NEAR, CLOSE, room)) ? .25 : .12;
  };
  // How badly a ball is placed where it would be met (`c`, from intercept): in the air the odds that the head clips the side wall,
  // 3 where it always does. After the bounce how it clings, and 1 more dying in the corner or at full stretch.
  const cramp = (c, f) => c.air ? 3 : c.t < f.floor.t ? smooth(ROOM, .2, C - abs(c.p[0] - C) - .025) : .34 * glued(c.p) * mix(1.4, .6, poise(c.p)) + (c.p.dead > .4) + (c.edge > .8);
  // A queued stroke lets a tight ball bounce, if it can still be reached then and is the better ball.
  const patient = (now, later, f) => now && later && now.t < f.floor?.t && later.t >= f.floor.t && cramp(now, f) > cramp(later, f) + .1;
  // A volley unasked: in front of the T or within half a metre behind it (1.6 m if it is loose), and the likelier the further the ball is from the side wall and the more
  // comfortable its height. A ball with no length counts as half a metre looser. Never at a stretch or off a hard ball. Decided once a ball, by its own flight, so that a replay and both
  // screens of a match for two agree. Set so that he volleys a tenth to a seventh of the drives that come to him.
  const hunt = ({ p, t, edge = 0 }, f) => {
    const wide = C - abs(p[0] - C) + (f.floor?.p[2] > short ? .5 : 0), loose = smooth(.3, 1.4, wide);
    return gamble(f, t, p) > .05 ? 0 : (.1 * loose + .85 * smooth(1.1, 2.3, wide)) * smooth(short - mix(.5, 1.6, loose), short, p[2]) * smooth(.5, .75, p[1]) * smooth(1.9, 1.4, p[1]) * smooth(.6, .3, edge);
  };
  const taste = f => f.end * 1e4 % 1, gift = (c, f) => !c.air && (f.name === 'Serve' ? comfy(f, c.t, c.p) : hunt(c, f) > taste(f));
  const letBy = (now, later, f) => now && !now.air && now.t < f.floor?.t && !gift(now, f) && later?.t >= f.floor.t && later.edge < .8;
  // A ball that comes off the back wall with a racket's room behind it, loose or not: worth waiting for.
  const ROOMY = .3, offWall = f => { const e = /^(Drive|Crosscourt|Lob)$/.test(f.name) && wayback(f, 0, .5); return e && e.p[2] > ROOMY && e.p[1] > .15 ? e : 0; };
  const brisk = f => f.path.find(e => e.t > f.floor.t + .08 && e.p[1] > .25);
  // Where to cut a ball off in the air: a place he can be at in time, off the wall, between the thigh and the shoulder, and early.
  function cutoff(g, a) {
    const f = g.shot, from = max(g.time, g.react || REACT);
    let best = Infinity, spot;
    for (const { p, t } of f.path) {
      if (t < g.time || t < f.wall?.t + .08 || t >= f.floor.t || p[1] < .5 || p[1] > 2.1 || past(f, p)) continue;
      const cost = 4 * max(0, distance(a.p, stance(p, fore(p))) / dash(g) / pace(a) - t + from) + smooth(ROOM, .2, C - abs(p[0] - C)) + .2 * abs(p[1] - 1.2) + .15 * t;
      if (cost < best) [best, spot] = [cost, { p, t: t - .055 }];
    }
    return spot;
  }
  // The chance that a volley comes off the frame, 0 to about a third: how fast the ball is at the racket (km/h, the
  // front wall has taken most of it) times how little time there was since that wall, more at full stretch,
  // above the shoulder or at the feet. A lob, a serve to length or a medium ball with time costs nothing.
  function gamble(f, t, p, edge = 0, q = place(f, t)) {
    const pace = 180 * hypot(...place(f, t - .02).map((n, i) => n - q[i])), hard = smooth(35, 38.5, pace) * mix(.3, 1, smooth(.95, .6, t - f.wall.t));
    return min(.45, .36 * max(0, hard - .15) / .85 * (1 + .6 * edge + .4 * max(smooth(1.6, 2, p[1]), smooth(.7, .5, p[1]))));
  }
  // A ball worth taking in the air: off the side wall, between the thigh and the shoulder, not hard, and not
  // so deep that letting it go costs nothing. Anything else is better after its bounce or off the back wall.
  const past = (f, p) => f.name === 'Lob' && p[2] < short - 1.6;
  const comfy = (f, t, p) => !past(f, p) && C - abs(p[0] - C) > .8 && p[1] > .6 && p[1] < (f.name === 'Lob' ? 2 : 1.9) && p[2] > short - (f.name === 'Lob' ? 1.8 : 1.2) && f.kmh < 100 && gamble(f, t, p) < .02;
  // Off the frame it has no pace: half dive at the tin, half float loose into the middle.
  const framed = (g, f, edge, c = 0) => {
    const p = f.path[0].p, late = !(g.time < g.shot.floor?.t), r = f.fault || f.name === BACK ? 0 : late ? (f.name === 'Boast' ? max(0, c.stuck - .5) : .5 * c.jam) || 0 : gamble(g.shot, g.time, p, edge);
    if (!r || g.random() >= r) return f;
    const d = L - R - p[2], low = g.random() < .5, vz = low ? 11 : 6.5 + .5 * d, u = d / vz, y = low ? .1 + .25 * g.random() : 1.5 + .8 * g.random();
    const w = flight(p, [(C + 1.6 * (g.random() - .5) - p[0]) * vz / (d + 3), (y - p[1]) / u + G * u * .56, vz]);
    return low || !w.fault ? Object.assign(w, { name: f.name, frame: late ? c.stuck > .5 ? 3 : 2 : 1 }) : f;
  };
  function swing(name, p, x, q = .5, edge = 0, tight = false, dir = 0, err = 0, drift = 0) {
    const d = max(.05, L - R - p[2]);
    if (name === 'Drive' || name === 'Crosscourt') {
      // Aim behind the service box. Estimate the two flight times either
      // side of front-wall contact, allowing for drag and sliding loss.
      // The normal collision integrator still decides every actual bounce.
      const side = name === 'Drive' ? fore(p) : -fore(p);
      // Your power buys pace, never length: a held drive reaches the same
      // spot behind the service box sooner. The bot varies its length.
      const length = L - R - (dir ? 2.45 : 3 - 1.1 * q) - edge + 8 * err - .35 * (1 - 2 * poise(p));
      const vz = min(18 + 13 * q, 6.5 * d / max(.14, .6 - p[1]));
      const dragIn = exp(-drag * d), e = restitution(vz * dragIn);
      const a = d / vz, b = length / (e * vz * dragIn);
      const loss = n => 1 + .67 * drag * n;
      // Grip removes up to 3/8 of the tangential speed at the front wall.
      // In the groove it is at the wall by the service box, where it would be cut off, and not only at its bounce.
      const hug = name === 'Drive' && p.hug || 0;
      const rail = mix((tight && name === 'Drive' ? .09 + q * .12 : dir ? .3 + q * .1 + edge * .65 : .24 + q * .24 + edge * .65) + .06 * (1 - 2 * poise(p)), HUG + .02 * q, hug) + abs(drift) * (1 - (dir ? .6 : .65) * hug);
      // Wide: aimed to be at the wall itself, from 4 m off the front wall for a small error to 1 m for a gross one. The walls do the rest.
      const wide = name === 'Drive' && drift < 0, x = C + side * (C - (wide ? R : rail));
      const vx = (x - p[0]) * vz / (d + .625 * (wide ? mix(4, 1, smooth(.2, .7, -drift)) : length - 1.2 * hug) / e);
      const vy = (R - p[1] + .5 * G * (a * a * loss(d) + b * b * loss(length)) + .625 * b * G * a) / (a + .625 * b * dragIn);
      // Caught late at full power, or off the frame, a drive loses its pace and is skied, by STEEP (35 degrees) at most.
      // From deep that is over the front line. Nearer it has less pace and sits up, and the least bad
      // of them from the front stay low, at times into the tin.
      const STEEP = .7, k = mix(.28, .55, smooth(4.2, 7, d));
      // Your drive clears the tin when you reach the ball in time; at full stretch less of the lift is left.
      const over = (tin + R + .08 - p[1] + .5 * G * a * a) / a, lift = dir && vy < over ? (1 - .7 * smooth(.6, 1, edge)) * (over - vy) : 0;
      return Object.assign(flight(p, cap(err > .3 ? [vx * k, min((4.9 - p[1]) / a * k + .5 * G * a / k, STEEP * mix(smooth(.27, .4, err), 1, smooth(2.5, 5, d)) * vz * k), vz * k] : [vx, min(10, vy + lift), vz])), { name });
    }
    const [pace, height, cut] = shots[name](q);
    // A straight drop goes part of the way there: right on the wall it was a winner too often.
    if (name === 'Drop' && p.hug && fore([x]) === fore(p) && abs(x - C) > 2) x = mix(x + drift, C + fore(p) * (C - .2 - abs(drift)), (dir ? .2 + .45 * (p.sure || 0) : .4) * p.hug);
    else x = name === 'Lob' ? C + limit(x + drift - C, -2.9, 2.9) : x + drift;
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
    // A lob taken in front, and not at full stretch, goes higher and further: over the T out of reach, down
    // steeply beside the wall, and dead on its second bounce in the corner.
    const high = lob ? smooth(3.4, 6, p[2]) * (1 - .7 * edge) * mix(.5, 1, smooth(0, .35, poise(p))) * (1 - push / .6) : 0, free = smooth(8.6, 7.6, p[2]);
    vz += mix(2.2, 1.4, free) * high;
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
    const lift = dir && name === 'Kill' ? LIFT * q * ripe(p, edge) : 0, h = height + lift - strains(name, p, edge) * (finish ? .29 : .08) + err - (lob ? .36 : bank ? .2 : 0) * push;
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
    const ceiling = lob ? (12.3 - p[1] - .17 * d + mix(max(0, 1.2 - .42 * d) + .4 * high, 1.4 * high, free)) * (1 - .2 * push)
      : (name === 'Kill' ? 3.5 : serving ? 8 : 5.2) + G * u;
    const good = name === 'Kill' ? prime(p, edge) : 0, snug = name === 'Kill' ? mix(SNUG, 1, good) : 1;
    const shoot = () => flight(p, cap([vx, sky ? (4.8 - p[1]) / u + G * u / 2 : limit(vy, -15, ceiling + 10 * over), vz]), cut, serving, snug);
    let f;
    if (name === 'Kill' && abs(x - drift - C) > C - .01) {
      // Look for the clean swing whose first bounce is in the join: too wide
      // and it meets the side wall first, too narrow and it meets the floor.
      // Then swing with the error of the day, which a high ball met in balance
      // cuts down and a low or stretched one does not. The bot's touch is even.
      // No such swing: a plain kill.
      const way = x < C ? -1 : 1, wild = dir ? .6 - .48 * smooth(.2, .8, p[1]) * (1 - edge) : .42, room = abs(x - drift - p[0]), aim = h - lift - err - .06 - p[1];
      // Too close to the front wall for the pace? Take some off.
      if (good) for (let w = u; w < 2.3 * u && f?.nick !== 'full'; w *= 1.3) {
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
      if (f?.nick !== 'full') return swing(name, p, C + way * 2.7, q, edge, tight, dir, err, drift);
      // The nick has its own odds, set for fun: the surer swing of a ripe kill is not counted a second time.
      vy += wild * err / mix(1, SURE, ripe(p, edge)) * vz / d;
      vx *= 1 + mix(...STRAYS, good) * way * drift / room;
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
  // The marker. World Squash rule 3.5 and Appendix 2: what decided the rally, then "hand out" when the server
  // changes, the score with the server's first, and game or match ball. Each phrase is one recording, and a
  // call is a list of their names: hand, 10-8r, gameball is "Hand out, | ten eight, | game ball." They are
  // fetched just ahead of need, in a match with the sound on. One that is not here in time is not said.
  const REST = .11, COUNTED = 15, WORDS = 'down out notup fault yes no you bot hand ask-you-yes ask-you-no ask-you-stroke'.split(' ');
  const voice = {
    now: null, until: 0, queue: [], clips: {}, coming: {},
    where: key => ("assets/audio/marker/" + key + '.mp3'),
    get: (s, keys) => Promise.all(keys.map(key => voice.clips[key] || (voice.coming[key] ||= fetch(voice.where(key))
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(file => s.audio.decode(file)).then(clip => { voice.clips[key] = clip; })
      .catch(() => { delete voice.coming[key]; })))),
    lasts: keys => keys.reduce((sum, k) => sum + voice.clips[k].duration + REST, -REST),
    // Still speaking, or in the short rest after it.
    busy: () => voice.now && performance.now() < voice.until,
    say(s, keys) {
      const id = voice.now = { stop: s.audio.speak(keys.map(k => voice.clips[k]), REST, 0, 0.6) }, long = 1000 * (voice.lasts(keys) + REST);
      voice.until = performance.now() + long;
      id.wait = setTimeout(() => { if (voice.now === id) { voice.now = null; while (voice.queue.length && !tell(voice.queue.shift())); } }, long);
    }
  };
  // Only for the sound or the voice turned off, a hidden page and leaving the match. Nothing in play stops a call.
  const hush = sound.hush = () => {
    voice.queue = [];
    if (!voice.now) return;
    clearTimeout(voice.now.wait);
    voice.now.stop();
    voice.now = null;
  };
  try { sound.voice = localStorage.getItem('squash.voice') !== '0'; } catch { sound.voice = true; }
  try { window.heroPictures.music ??= localStorage.getItem('squash.music') !== '0'; } catch { window.heroPictures.music = true; }
  // How loud the music is, 0 to 1 and never 0, which is off. It keeps the level while it is off.
  try { window.heroPictures.tune ??= clamp(+localStorage.getItem('squash.musicvol')) || .7; } catch { window.heroPictures.tune = .7; }
  const heard = s => s.report && sound.voice && sound.vol !== 0 && !s.silent && !document.hidden;
  // The first of the `ways` to say it whose clips are here.
  function tell({ s, ways }) {
    const keys = heard(s) && s.audio && ways.map(way => way.flat().filter(Boolean)).find(way => way.length && way.every(k => voice.clips[k]));
    if (keys) voice.say(s, keys);
    return keys;
  }
  // A call waits for the one being said, which is never cut. One still waiting is out of date once
  // there is a newer one, unless that comes `after` it: so the marker is never far behind play.
  function speak(s, ways, after) {
    if (!heard(s) || !s.audio || s.away && !s.waiting) return;
    if (!after) voice.queue = [];
    if (voice.busy()) voice.queue.push({ s, ways });
    else tell({ s, ways });
  }
  const whose = you => you ? 'you' : 'bot', standing = ([x, y]) => max(x, y) > 1 ? x === y ? '' : 'two' + min(x, y) : x === y ? 'level' : 'lead' + whose(x > y);
  // The score, or the end of the game, as phrases. `games` counts this one if it is over, and `to` wins the match.
  // There is no recording of three games to anything, or of two all: they are not said.
  function tally(points, bot, server, games, to, again) {
    const [a, b] = server ? [points, bot] : [bot, points], hi = max(a, b), lo = min(a, b), won = points > bot, end = max(...games) >= to, crit = brink({ points, bot });
    if (hi > 10 && hi - lo > 1) return [hi <= COUNTED && 'f' + hi + '-' + lo + (end ? 'm' : 'g') + whose(won), end && to > 2 ? '' : standing(games)];
    if (hi > COUNTED) return [];
    return !crit || crit === 2 ? [a + '-' + b + (a === 10 && b === 10 && !again ? 'w' : '')] : [a + '-' + b + 'r', games[+(crit < 0)] === to - 1 ? 'matchball' : 'gameball'];
  }
  // Fetch what the next rally can call for: a point to either side, or a let.
  function ahead(s, g) {
    if (!s.audio || !heard(s)) return;
    const next = [tally(g.points, g.bot, g.server, g.games, g.to, true)];
    for (const won of [true, false]) {
      const p = g.points + won, b = g.bot + !won, over = max(p, b) > 10 && abs(p - b) > 1;
      next.push(tally(p, b, won, g.games.map((n, i) => n + (over && i === +!won)), g.to));
    }
    // Ten all also in its short form, for when another call is waiting.
    if (g.points + g.bot === 19) next.push('10-10');
    voice.get(s, next.flat().filter(Boolean));
  }
  // Before the first serve of a game.
  function hail(s, g) {
    if (g.hailed || !s.waiting || !heard(s)) return;
    // As with the slider: the sound may start before the first key, and is muted until it.
    if (!s.audio) (s.audio = sound()).mute(true);
    const who = whose(g.server), keys = g.games[0] + g.games[1] ? [standing(g.games), 'serve' + who].filter(Boolean) : ['start' + who];
    if (!g.sought) {
      g.sought = true;
      voice.get(s, keys).then(() => s.game && hail(s, s.game));
      voice.get(s, WORDS);
      ahead(s, g);
    }
    if (!keys.every(k => voice.clips[k])) return;
    g.hailed = true;
    speak(s, [keys], true);
  }
  // The end of a rally. `first` is what decided it. After a review the ruling has been said, and this follows it.
  function mark(s, g, first, after) {
    const score = tally(g.points, g.bot, g.server, g.games, g.to, g.let), hand = score.length && g.choose && 'hand';
    // The bot is about to have the last point looked at: no result yet.
    if (g.over) speak(s, [!s.claim && [first, score], [first]].filter(Boolean), after);
    else {
      // Behind play, or with the bot's review to come, "hand out" is left out, and ten all is short.
      const short = s.claim || voice.busy() && !after;
      speak(s, [short ? [first, score[0] === '10-10w' ? '10-10' : score] : [first, hand, score], [first, score], [score], [first]], after);
      ahead(s, g);
    }
    // What a review of this call could need, so that even one skipped through has its line.
    const may = [s.case && g.reviews, s.claim && g.appeals].flatMap((has, i) => has && has[0] ? [0, 1].map(n => 'left-' + whose(!i) + '-' + min(2, has[0] - n)) : []);
    if (may.length && heard(s) && s.audio) voice.get(s, [...may, ...['yes', 'no', 'you', 'bot'].flatMap(k => [k + '-upheld', k + '-overruled'])]);
    if (s.claim && heard(s)) voice.get(s, [asked(s.claim, true)]);
  }
  // Appendix 3.1.5: who asks, and about which call.
  const asked = (k, bot) => 'ask-' + whose(!bot) + '-' + (k.reason === 'Stroke' ? 'stroke' : k.reason === 'Let' ? 'yes' : 'no');
  // Appendix 3.1.7: the ruling and whether the call stood, then the reviews left.
  const ruled = (g, r) => {
    const [call, yours] = r.parts[r.parts.length - 1].board;
    return [(/^Stroke/.test(call) ? whose(yours) : /^No/.test(call) ? 'no' : 'yes') + (r.turned ? '-overruled' : '-upheld'), 'left-' + whose(!r.bot) + '-' + min(2, (r.bot ? g.appeals : g.reviews)[0] - !r.gain)];
  };
  // It starts with the card and is always said whole, over the next serve if need be.
  function rule(s, g, r) {
    const keys = ruled(g, r);
    speak(s, [keys, [keys[0]]]);
  }
  // One word for how the rally ended. A clean winner needs none: "not up" is for a ball just missed (the wall's SO CLOSE).
  function ended(g, won, reason) {
    if (/no let/.test(g.note)) return 'no';
    if (reason === 'Let') return 'yes';
    if (reason === 'Stroke') return whose(won);
    if (reason === 'Two bounces') return distance((won ? g.foe : g.you).p, g.ball) < REACH + .3 && 'notup';
    return g.shot.name === 'Serve' || reason === 'Fault' ? 'fault' : reason === 'Out' ? 'out' : 'down';
  }
  // Applause is a recording, one for each level's gallery (about 10, 25 and 50 people): after a long rally,
  // whoever wins it, and a longer one at the end of a game. Never for a let, and a review does not bring it
  // back. The clips come as the marker's do, in a match with the sound on: the rally's with the first shot,
  // the game's once a player has 9. One that is not here in time is not played.
  const EARNED = [14, 18, 18], HANDS = [.108, .152, .191], ENCORE = 1.41, TRAIL = .32;
  // Champion is played on Pro's court, before Pro's crowd.
  const grade = s => min(2, s.level || 0);
  const gallery = {
    clips: {}, coming: {},
    where: key => ("assets/audio/" + (key.includes('/') ? '' : 'crowd/') + key + '.mp3'),
    get: (s, key) => gallery.clips[key] || (gallery.coming[key] ||= fetch(gallery.where(key))
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(file => s.audio.decode(file)).then(clip => { gallery.clips[key] = clip; })
      .catch(() => { delete gallery.coming[key]; })),
    key: (s, end) => ['club', 'comp', 'pro'][grade(s)] + (end ? '-end' : '')
  };
  const aloud = s => s.report && s.audio && sound.vol !== 0 && !s.silent && !document.hidden;
  // With every shot: what the end of this rally may need.
  function warm(s, g) {
    if (!aloud(s) || s.away) return;
    gallery.get(s, gallery.key(s));
    // The back wall's bang is a recording too: `sound.boom` is the clip once it is here, and till then the built glass sounds.
    sound.boom = gallery.get(s, 'court/back-wall');
    if (max(g.points, g.bot) > 8) gallery.get(s, gallery.key(s, true));
    const due = gallery.clips[gallery.key(s)] && Object.keys(SHOUTS).find(key => !gallery.clips[key]);
    if (due) gallery.get(s, due);
  }
  // The hands start just after the call does, and are held down until the marker has finished.
  function applaud(s, g) {
    const tier = grade(s), clip = gallery.clips[gallery.key(s, g.over)];
    if (!clip || !aloud(s) || s.away || s.ruled || !g.over && g.rally < EARNED[tier] && !(g.shot?.dead && g.rally > 1)) return;
    gallery.stop?.();
    const under = voice.now ? (voice.until - performance.now()) / 1000 : 0, hands = s.audio.clap(clip, TRAIL, HANDS[tier] * (g.over ? ENCORE : 1), under);
    const ready = (g.rally >= ROUSING || g.server && g.yours && g.shot?.dead && g.rally > 1) ? Object.keys(SHOUTS).filter(key => gallery.clips[key] && key !== gallery.shout && !(g.over && tier === 2 && PROS.includes(key))) : [];
    const take = gallery.shout = ready[g.peek() * ready.length | 0] || gallery.shout;
    const voices = ready.length && s.audio.clap(gallery.clips[take], TRAIL, VOICES[tier] * SHOUTS[take], under);
    gallery.stop = voices ? () => { hands(); voices(); } : hands;
  }
  // Pause, Exit, the mute button and a hidden tab stop them as they stop the marker. So does the next serve.
  const quiet = sound.hush;
  sound.hush = () => {
    quiet();
    gallery.stop?.();
    gallery.stop = null;
  };
  // A cheer joins the hands for your own nick, and for a rally of 30 shots whoever wins it: quieter than the
  // hands and quietest in the smallest gallery. Four takes, each with its own level, never the same one twice
  // running. Two of them are the first seconds of the recording Pro's end of a game is cut from: not over that.
  const ROUSING = 30, VOICES = [.061, .102, .143], SHOUTS = {'cheer-a': 1, 'cheer-b': 1, 'cheer-b2': 1, 'cheer-c': .79}, PROS = ['cheer-b', 'cheer-b2'];
  // A slider, 0 to 1. Its styles are in squash.css: the first screen has one too.
  function slide(name, moved) {
    const v = document.createElement('input');
    v.type = 'range';
    v.className = 'court-vol';
    v.max = 1;
    v.step = .05;
    v.title = name;
    v.setAttribute('aria-label', name);
    v.show = at => v.style.setProperty('--v', v.value = at);
    v.oninput = () => {
      v.show(v.value);
      moved(+v.value);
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
    return v;
  }
  // Makes `b` the Music button and puts its level beside it. The two show one state, and the answer shows it again.
  function tuner(s, b, moved) {
    const has = window.heroPictures, now = () => has.music ? has.tune : 0;
    const v = slide('Music level', at => set(at)), tell = () => {
      const at = now(), word = !at ? 'off' : at < .55 ? 'low' : at < .85 ? 'mid' : 'high';
      v.show(at);
      b.dataset.at = word;
      b.setAttribute('aria-pressed', has.music);
      b.setAttribute('aria-label', 'Music ' + word);
      b.title = 'Music before the match: ' + word;
    };
    const set = at => { tuned(s, at); moved?.(); tell(); };
    b.onmousedown = e => e.preventDefault();
    // Without room for the slider the button goes round: off, low, mid and high.
    b.onclick = () => set(v.getClientRects().length ? !has.music : [.5, .7, 1].find(at => at > now() + .01) || 0);
    b.after(v);
    tell();
    return tell;
  }
  function dial(s) {
    if (!s.mute || s.vol?.isConnected) return;
    const v = s.vol = slide('Volume', at => {
      sound.vol = at;
      if (!at) hush();
      try { localStorage.setItem('squash.vol', at); } catch {}
      // Before the first key there is no sound yet: moving the slider is a key of its own.
      if (!s.audio) (s.audio = sound()).mute(true);
      s.audio.volume(s.away && !s.silent);
    });
    v.show(sound.vol ?? .7);
    const b = document.createElement('button'), show = () => { b.setAttribute('aria-pressed', sound.voice); b.title = 'Marker’s voice ' + (sound.voice ? 'on' : 'off'); };
    b.type = 'button';
    b.className = 'court-play court-voice';
    b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 4.5h12a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2h-6l-4 3.8V16H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2zM8.5 9v2.5M12 7.8v5M15.5 9v2.5"/></svg>';
    b.setAttribute('aria-label', 'Voice');
    b.onmousedown = e => e.preventDefault();
    b.onclick = () => {
      sound.voice = !sound.voice;
      hush();
      show();
      try { localStorage.setItem('squash.voice', +sound.voice); } catch {}
      if (s.game) { hail(s, s.game); ahead(s, s.game); if (sound.voice && s.audio) voice.get(s, WORDS); }
    };
    show();
    // The music before a match has a button and a level of its own, where there is any. They are at the head of the row
    // and go with the warm-up: nothing else moves then.
    const m = document.createElement('button');
    m.type = 'button';
    m.className = 'court-play court-voice';
    m.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9.5 17.2a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0V6L20 4v11.2a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0"/></svg>';
    s.mute.addEventListener('click', hush);
    s.mute.after(v, b);
    if (s.warmup) {
      s.mute.parentNode.prepend(m);
      tuner(s, m);
    }
    v.closest('dialog')?.addEventListener('close', () => { hush(); for (const o of [v, b, m.nextSibling, m]) o?.remove(); }, { once: true });
  }
  function sound() {
    let c, out, bus, gate, near, front, off, wound, track, wish, was = 0, loops = {};
    // The same noise on every visit: SEED picks which strings and which plaster you hear.
    const SEED = 1992618669, clips = {}, used = {}, noise = () => (seed = Math.imul(seed, 69069)) / 2147483648;
    let seed = SEED, made = 0;
    const LOUD = 3.1, PURE = 1.4, loud = () => LOUD * ((sound.vol ?? .7) / .7) ** 2;
    // Where each shot sits on a tap, between a touch (0) and a full swing (1),
    // how far holding the key or sheer pace takes it, and its pitch.
    const touch = { Drop: [0, .45, .94], Lob: [.1, .45, 1.16], Boast: [.25, .5, 1], [BACK]: [.45, .5, 1.02], Drive: [.2, .8, 1], Kill: [.45, .55, 1.06] };
    // How loud each surface is at its hardest, and the speed into it (m/s) that counts as hardest.
    const surface = { wall: [0.9, 30], glass: [0.24, 12], boom: [0.42, 21], floor: [0.17, 12], nick: [0.12, 12], tin: [0.3, 25] };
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
    // The loudest sample of a clip is set to 1, so the gain it plays at is its peak.
    // A clip is written down here and built when it is first played or a moment
    // after the first key, one at a time, so that no key press has to wait for
    // all of them. A key named twice has two takes. With `seam` the clip loops:
    // it is built that much longer and its end is folded over its start.
    const clip = (key, ms, fill, seam = 0, fat = 0, mark = ++made) => (clips[key] ||= []).push(() => {
      seed = mark * SEED | 1;
      const b = c.createBuffer(1, ms * 24, 24000), n = b.length, long = seam ? new Float32Array(n + seam * 24) : 0, x = b.getChannelData(0);
      fill(long || x);
      if (seam) {
        x.set(long.subarray(0, n));
        for (let i = 0; i < seam * 24; i++) x[i] = x[i] * sqrt(i / seam / 24) + long[n + i] * sqrt(1 - i / seam / 24);
        const top = x.reduce((m, v) => max(m, abs(v)), 0);
        for (let i = 0; i < n; i++) x[i] /= top;
        return b;
      }
      const top = x.reduce((m, v) => max(m, abs(v)), 0);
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
    // One part of an impact, `level` loud whatever its shape: a short mode of the thing struck, or with `hiss`
    // the slap itself, that many ms of noise in a wide band.
    const part = (x, [hz, ms, hiss, level], pitch = 1, at = 0) => {
      const y = new Float32Array(x.length);
      ring(y, at, hz * pitch, level, ms, hiss);
      const e = sqrt(y.reduce((s, v) => s + v * v, 0)) / level;
      for (let i = 0; i < y.length; i++) x[i] += y[i] / e;
    };
    // An impact is over in a few ms. The rest of what is heard is the court. Both lists were fitted to
    // recordings of a real court: frame and strings under a slap, plaster under a harder one.
    // A hard hit has a little more of its top and a soft one less, by `edge`.
    const strike = (key, parts, edge = 1, takes = 3) => {
      for (let n = 0; n < takes; n++) clip(key, 60, x => parts.forEach(([hz, ms, hiss, level]) =>
        part(x, [hz, ms, hiss, level * (hz > 1e3 ? edge : 1) * (1 + .15 * noise())], .95 + .1 * n / (takes - 1))));
    };
    const strings = [[330, 5, 0, .65], [540, 4, 0, .8], [830, 4, 0, .9], [1180, 4, 0, .6], [1600, 3, 0, .5], [2800, .3, 1.5, 1], [5200, .15, 1, .8]];
    const plaster = [[330, 6, 0, .63], [530, 4, 0, .84], [870, 3, 0, .4], [1350, 2.5, 0, .5], [240, 1.5, 4, .5], [1500, .3, 1.5, .5], [2900, .3, 1, .7], [5200, .15, .8, 1]];
    // A struck wooden bar for each note [ms, Hz, level, ring ms]: the note, its
    // overtone two octaves up and a brief knock above that.
    const tune = (key, ms, notes) => clip(key, ms, x => notes.forEach(([at, hz, level = 1, long = 160]) => {
      ring(x, at, hz, level, long);
      ring(x, at, hz * 4, level * .28, long / 5);
      ring(x, at, hz * 9.2, level * .1, long / 16);
    }));
    // The court is a box of 6.4 x 5.64 x 9.75 m, heard from near the back wall. A hit at `from` has a mirror image
    // behind every wall, and one behind each of those: every image within 23 m is an echo at its own time and side.
    // Past that the echoes run together into a tail. Its level follows from the size of the box, and it falls by
    // 60 dB in the time measured on a real court. Low and high notes (the two halves of `tail`) go their own ways.
    // `wet` is how much of the sound takes the long way: all of it from a racket, behind its player, and less
    // from the front wall, which slaps straight back down the court.
    const court = (rate, tail, from, wet) => {
      const b = c.createBuffer(2, tail[0].length / 2, rate), ear = [3.2, 1.9, 8.6], box = [6.4, 5.64, 9.75], far = hypot(...from.map((v, a) => v - ear[a])), last = (23 - far) / 343 * rate | 0;
      tail.forEach((t, side) => {
        const p = new Float32Array(t.length), x = b.getChannelData(side);
        for (let i = last * 2; i < p.length; i++) p[i] = wet * far * t[i];
        for (let i = -4; i < 5; i++) for (let j = -4; j < 5; j++) for (let k = -3; k < 4; k++) {
          const at = [i, j, k].map((n, a) => (n & 1 ? (n + 1) * box[a] - from[a] : n * box[a] + from[a]) - ear[a]), d = hypot(...at), hits = abs(i) + abs(j) + abs(k), one = ((d - far) / 343 * rate | 0) * 2;
          if (hits && d < 23) for (const high of [0, 1]) p[one + high] += wet * far / d * (high ? 0.91 : 0.93) ** hits * (1 + (side - .5) * at[0] / d);
        }
        for (let i = 0, low = 0, slow = 0, dull = 0; i < x.length; i++) {
          low += .16 * (p[2 * i] - low);
          dull += .16 * (p[2 * i + 1] - dull);
          x[i] = low - (slow += .015 * (low - slow)) + p[2 * i + 1] - dull;
        }
        x[0] = 1;
      });
      return b;
    };
    const tail = rate => [0, 1].map(() => {
      const t = new Float32Array(2 * (.8 * rate | 0)), a = exp(-6.9 / 1.25 / rate), b = exp(-6.9 / 0.85 / rate);
      for (let i = 0, low = 1.6 * 0.032, high = 0.032; i < t.length; low *= a, high *= b) {
        t[i++] = low * noise();
        t[i++] = high * noise();
      }
      return t;
    });
    // What is struck is heard in the court: at the front wall, or near where it is played. What is already
    // air, or a note, goes past it. This opens new ways in; the old ones are shut, and their echo with them.
    const past = 'room murmur pulse wind won lost match beaten thump call let stroke';
    const open = () => {
      gate = c.createGain();
      gate.connect(out);
      bus = [near, front].map(b => {
        const v = c.createConvolver();
        v.normalize = false;
        v.buffer = b;
        v.connect(gate);
        return v;
      });
    };
    try {
      c = new AudioContext();
      // The way out. LOUD lifts everything and the last curve rounds off a peak before it
      // can clip: whatever goes in, no sample comes out above .72. Only a full swing or
      // several sounds at once reach the bend, so soft and hard stay apart.
      out = c.createGain();
      out.gain.value = loud();
      const cap = c.createWaveShaper();
      cap.curve = Float32Array.from({ length: 4097 }, (_, i) => .72 * Math.tanh(1.5 * (i / 2048 - 1)) / Math.tanh(1.5));
      out.connect(cap).connect(c.destination);
      const rate = c.sampleRate, both = tail(rate);
      near = court(rate, both, [2.4, .6, 5.2], 0.85);
      front = court(rate, both, [2.6, 1.6, .02], 0.19);
      open();
      for (let i = 0; i < 6; i++) {
        strike('racket' + i, strings, .85 + .05 * i);
        if (i > 1) strike('kill' + i, strings, 1.05 + .05 * i);
      }
      for (let i = 0; i < 3; i++) strike('wall' + i, plaster, .8 + .2 * i);
      // Neither of these could be told apart on a recording. Glass is the same blow a little lower, and the
      // floor the same soft ball at a lower speed, on wood: less top.
      strike('glass', plaster.map(([hz, ...r]) => [hz * .85, ...r]), .8);
      strike('floor', plaster.map(([hz, ...r]) => [hz * .8, ...r]), .4);
      // The same hit off the edge of the head: lower, shorter, next to nothing of the strings, and a faint rattle.
      for (let n = 0; n < 3; n++) clip('frame', 60, x => [0, 12, 21].forEach((at, i) => strings.forEach(([hz, ms, hiss, level]) =>
        part(x, [hz * .78, ms * .6, hiss, level * (hz > 1e3 ? .2 : 1) * [1, .2, .1][i]], 1 + .04 * n, at))), 0, 0, 53 + n);
      // The racket on the side wall: a dry knock on plaster, and the bare frame's short ring.
      for (let n = 0; n < 3; n++) clip('knock', 90, x => [[210, 5, 0, .8], [640, 3, 0, .7], [1500, .4, 1.5, .8], [1130, 14, 0, .5], [2350, 9, 0, .3]].forEach(o => part(x, o, 1 + .04 * n)), 0, 0, 56 + n);
      // And the head dragged along the plaster, a rough breath after the knock.
      for (let n = 0; n < 2; n++) clip('scuff', 130, x => { air(x, 1700 + 150 * n, .5, t => exp(-t / 34)); air(x, 3300, .3, t => .6 * exp(-t / 22)); }, 0, 0, 59 + n);
      clip('nick', 480, x => { burst(x, .35, 4, .25); ring(x, 0, 98, .9, 24); ring(x, 0, 196, .35, 11); air(x, 260, 1.2, t => .5 * exp(-t / 130)); });
      // Under a full swing: a chest-high thump that falls in pitch, with enough above it
      // for a small speaker, and over it the crack of the ball on tight strings.
      clip('thump', 320, x => {
        for (let i = 0, p = 0; i < x.length; i++) {
          const t = i / 24;
          p += (64 + 66 * exp(-t / 22)) * TAU / 24000;
          x[i] = (sin(p) + .4 * sin(2 * p) + .16 * sin(3 * p)) * (1 - exp(-t / 1.5)) * exp(-t / 48);
        }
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
      }, 500);
      // From the eighth shot of a rally people murmur behind the glass, and from the
      // twelfth a slow double beat comes in under them.
      clip('murmur', 4000, x => {
        for (let i = 0; i < 7; i++) {
          const pace = TAU * (2.4 + 2.2 * Math.random()) / 1000, from = 9 * Math.random(), slow = TAU / 4000 * (1 + i % 3), hz = 240 + 75 * i + 40 * Math.random();
          air(x, hz, 3.5, t => max(0, sin(pace * t + from)) ** 2 * (.55 + .45 * sin(slow * t + from)));
        }
      }, 500);
      clip('pulse', 3440, x => {
        for (let i = 0; i < 4; i++) for (const [at, level] of [[20, 1], [250, .62]]) {
          ring(x, at + 860 * i, 72, .7 * level, 34);
          ring(x, at + 860 * i, 132, .7 * level, 34);
          ring(x, at + 860 * i, 232, .5 * level, 26);
          ring(x, at + 860 * i, 390, .22 * level, 16);
        }
      });
      // The one surface that is metal: a sheet that is hit and then rattles on its fixings.
      for (const k of [1, 1.07]) clip('tin', 200, x => [0, 13, 29, 52].forEach((at, i) => {
        for (const hz of [340, 1130, 1870, 2900]) part(x, [hz, 2.5, 6, .8 ** i * (i ? .5 : 1)], k, at);
      }));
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
      });
      for (const hz of [300, 340]) clip('lost', 380, x => {
        tap(x, 0, .5);
        breath(x, hz, 1.6, 50, 70);
      });
      // The referee knocks on wood: once for a line call, twice level for a let, three quick for a stroke.
      clip('call', 260, x => tap(x, 0));
      clip('let', 460, x => [0, 190].forEach(at => tap(x, at)));
      clip('stroke', 480, x => [0, 95, 190].forEach(at => tap(x, at)));
      // Only the end of a game has notes: a short phrase, and never the same one twice running.
      for (const [a, b] of [[523, 784], [587, 880], [440, 659]]) tune('match', 1000, [[0, a, .8, 90], [130, b, 1, 200], [130, a, .5, 200]]);
      for (const [a, b] of [[349, 262], [330, 220]]) tune('beaten', 800, [[0, a, .9, 90], [190, b, 1, 170]]);
      // The applause is a recording (see `gallery`). The four clips that were built here are still counted, so
      // that every clip after them keeps the noise it had.
      made += 4;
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
      });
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
    function shown() { if (document.hidden) { sound.hush?.(); lower(0); } document.hidden ? c.suspend() : c.resume(); }
    // The music goes down over `secs`, and then stops where it is.
    const fade = (level, secs) => {
      const v = track.v.gain, t = c.currentTime;
      v.cancelScheduledValues(t);
      v.setValueAtTime(v.value, t);
      v.linearRampToValueAtTime(level, t + secs);
    };
    const lower = (secs, back) => {
      const was = track;
      if (!was || !was.on && was.gone <= c.currentTime + secs) return;
      was.on = false;
      was.gone = c.currentTime + secs;
      fade(0, secs);
      setTimeout(() => {
        if (was.on || c.currentTime < was.gone - .02) return;
        was.el.pause();
        was.last?.pause();
        if (back) was.el.currentTime = 0;
      }, 1000 * secs);
    };
    const play = (key, gain, rate = 1, wait = 0, from = 0) => {
      if (!out || off) return;
      const s = c.createBufferSource(), v = c.createGain();
      s.buffer = take(key);
      s.playbackRate.value = rate;
      v.gain.value = gain;
      s.connect(v).connect(past.includes(key) ? gate : bus[+/wall|tin|nick/.test(key)]);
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
    const ROOM = .022;
    // The head on the side wall: `rub`, how tight the ball was, and `hard`, how full the swing, 0 to 1 each.
    const rap = (rub, hard) => {
      play('knock', .22 * (.55 + .45 * rub) * (.75 + .5 * hard), .95 + .1 * Math.random());
      play('scuff', .11 * rub * (.6 + .4 * hard), .92 + .16 * Math.random(), .012);
    };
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
      swing(name, kmh, charge, volley, rally = 0, rub = 0) {
        wind(0);
        if (rally > 7) level('murmur', .0065 + .004 * clamp((rally - 8) / 8), .5);
        if (rally > 11) {
          const late = clamp((rally - 12) / 8);
          level('pulse', .0085 + .0015 * late, .4, 1 + .3 * late);
          level('room', ROOM * (.7 - .2 * late), .6);
        }
        const [from, span, pitch] = touch[name] || touch.Drive;
        const h = name === 'Serve' ? .25 + .65 * clamp((kmh - 45) / 45) : from + span * max(charge, clamp((kmh - 84) / 30));
        play((name === 'Kill' ? 'kill' : 'racket') + (h * 5 + .5 | 0), 0.6 * 0.19 ** (1 - h), (pitch + (volley ? .05 : 0)) * (.97 + .06 * Math.random()));
        if (rub > 0) rap(rub, h);
      },
      // A shoe that stops or turns hard, 0 to 1. The bot's is further off.
      squeak(hard) {
        play('squeak', .012 + .028 * hard * (.6 + .4 * Math.random()), .9 + .22 * Math.random());
      },
      // A body on a wooden floor, under the level of a tap.
      fall() { play('thump', .16, .72); },
      // The ball on the edge of the racket.
      miss() { wind(0); play('wind', .07, 1.7, 0, .12); },
      // The ball is still on: two light ticks, the second higher.
      again() { play('call', .06, 1.8, .1); play('call', .06, 2.4, .2); },
      knock(rub = 1, hard = .5) { wind(0); rap(rub, hard); },
      frame() { wind(0); play('frame', .2, .95 + .1 * Math.random()); },
      // A bounce, from the ball's speed into the surface in m/s.
      hit(type, speed) {
        // Struck straight into the back wall, never just coming off it (6 m/s at most): the bang of a big pane.
        if (type === 'glass' && speed > 9 && sound.boom?.length) clips[type = 'boom'] = [sound.boom];
        const [loud, top] = surface[type] || surface.wall, h = clamp(speed / top);
        play(type === 'wall' ? type + (h * 2 + .5 | 0) : type, loud * (.12 + .88 * h), .97 + .06 * Math.random());
      },
      // The end of a point. The referee comes first: a let or a stroke stops
      // play, so it is called at once, and a line call (out, down or a fault)
      // once the last bounce has been heard. The tin and a second bounce speak
      // for themselves. Then the point is won or lost: a breath in the hall, well under
      // the hits of the rally. Only a long rally or the end of a game brings more: recorded applause (`applaud`).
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
          const some = .95 + .1 * Math.random();
          play(g.over ? won ? 'match' : 'beaten' : won ? 'won' : 'lost', g.over ? won ? .045 : .036 : won ? .034 : .02, some, t);
        });
      },
      // The +1 landing on the score, and the low drum at game ball.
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
      // `keep`: all but the music.
      mute(value, keep) {
        if (!out) return;
        off = value;
        if (value && !keep) lower(.05);
        gate.gain.setTargetAtTime(0, c.currentTime, .01);
        for (const key in loops) loops[key][0].stop(c.currentTime + .1);
        loops = {};
        open();
        if (value) return;
        if (c.state === 'suspended' && !document.hidden) c.resume();
        level('room', ROOM, .6);
      },
      // Music from the file `src`, up to `level` over `secs` once it can be heard, and at 0 down again and back to its start.
      // It may be asked for in every frame. The file is fetched here and never before. One that is missing, or that the browser
      // will not play, is silence. The track ends in a fade: it begins again under that, by its own clock, so it goes round without a gap.
      // Another level while it plays is heard at once. Past the default volume a loud track is held at PURE, where the last curve
      // of the way out still leaves it clean.
      music(src, level, secs) {
        if (!level) return lower(secs, true);
        level = min(level, PURE / loud());
        if (!out || document.hidden || track?.el.error || track?.on && level === wish) return;
        wish = level;
        if (track?.on) return fade(wish, .1);
        if (c.state === 'suspended') c.resume();
        const add = last => {
          const el = new Audio(src), v = track?.v || c.createGain();
          if (!last) {
            v.gain.value = 0;
            v.connect(out);
          }
          c.createMediaElementSource(el).connect(v);
          el.ontimeupdate = () => {
            if (track?.el !== el || !track.on || !(el.duration - el.currentTime < 2.5)) return;
            add(el);
            track.on = true;
            track.el.play().catch(() => {});
          };
          track = { el, v, last };
        };
        if (!track) add();
        const now = track;
        now.on = true;
        now.el.play().then(() => now.on && out && fade(wish, secs)).catch(() => {});
      },
      decode: file => c.decodeAudioData(file),
      // Clips one after another, `rest` apart, `wait` seconds from now. The answer is how to stop.
      speak(clips, rest, wait, gain) {
        if (!out) return () => {};
        const v = c.createGain();
        let t = c.currentTime + wait;
        v.gain.value = gain;
        v.connect(out);
        const all = clips.map(clip => {
          const s = c.createBufferSource();
          s.buffer = clip;
          s.connect(v);
          s.start(t);
          t += clip.duration + rest;
          return s;
        });
        return () => {
          v.gain.setTargetAtTime(0, c.currentTime, .01);
          all.forEach(s => s.stop(c.currentTime + .06));
        };
      },
      // A recording behind everything else, `wait` seconds from now, held down for the `under` seconds the marker
      // still has to speak. The answer is how to stop it: the hands die away, they are not cut.
      clap(clip, wait, gain, under) {
        if (!out) return () => {};
        const s = c.createBufferSource(), v = c.createGain(), t = c.currentTime;
        s.buffer = clip;
        v.gain.value = under > wait ? gain * .5 : gain;
        if (under > wait) v.gain.setTargetAtTime(gain, t + under + .1, .15);
        s.connect(v).connect(gate);
        s.start(t + wait);
        return () => {
          v.gain.cancelScheduledValues(c.currentTime);
          v.gain.setTargetAtTime(0, c.currentTime, .12);
          s.stop(c.currentTime + .7);
        };
      },
      close() {
        sound.hush?.();
        track?.el.pause();
        track?.last?.pause();
        out = track = null;
        document.removeEventListener('visibilitychange', shown);
        c?.close();
      }
    };
  }

  // Movement, clearance and contact are all in court metres.
  const REACH = 1.56;
  // A swing wants room. OFF: how near a side wall anyone goes for a ball, and his own steps take him: an arm and a racket.
  const OFF = 1.05, stance = (p, side, deep) => [limit(p[0] - side * .83, OFF, W - OFF), 0, deep ? max(.62, p[2] + .35) : limit(p[2] - .24, .4, L - .55)];
  // crowded: how cramped a player's feet leave him, 0 to 1: on top of the ball, or up against the wall. Guided feet never are.
  const crowded = (a, p) => max(smooth(.65, .35, distance(a, p)), smooth(.75, .45, C - abs(a[0] - C)));
  // Where a ball can be dug off the back wall: after its bounce, a foot or so from the glass, below
  // the chest, and as late as it can be left. A ball that comes well off the glass is not one:
  // that is played forwards. Null if there is no such place.
  // The racket trails BEHIND the player for it, further than it reaches for a swing up the court,
  // and nobody has to brake for it: you run to the corner HASTE times as fast.
  const BEHIND = 2.1, HASTE = 1.2;
  function rescue(f) {
    if (f.deep !== undefined) return f.deep;
    let best = Infinity, spot = null;
    for (const b of f.fault || !f.floor || f.path[f.path.length - 1].p[2] > 1.5 ? [] : f.path) {
      if (b.t < f.floor.t + .05 || b.t > (f.dead || f.end) - .05 || b.p[2] > 1 || b.p[2] < .1 || b.p[1] > 1.45) continue;
      const cost = abs(b.p[2] - .25) + .6 * max(0, b.p[1] - .9) - .2 * b.t;
      if (cost < best) { best = cost; spot = b; }
    }
    return f.deep = spot;
  }
  const fore = p => p[0] < C ? -1 : 1;
  const player = p => ({ p, vx: 0, vz: 0, step: 0, hit: -4, next: 9, legs: 1 });
  // Every metre run costs legs and standing gives a little back. Tired legs
  // are slower to the ball and looser on it.
  const pace = o => .7 + .3 * o.legs;
  // Space: a dive. AIR seconds in the air, at up to LEAP m/s over the running speed, with
  // the racket out to SPAN metres. Then down, and up again when the clock reads AIR + RISE. `dive`
  // is the player's clock from take-off, 0 when upright; `way` is where the dive goes: the
  // direction, its speed, the ball it is for, how far the hips lead the feet, whether the legs
  // were tired, and how fast the clock runs once he has landed.
  // A dive costs TOLL of the legs, and the bot runs HUNT m/s faster to the shot it gives.
  const AIR = .3, LEAP = 2.6, SPAN = 2.05, RISE = 1.35, SLIDE = .5, TOLL = .5, HUNT = 2.5, SAFE = .5;
  // Getting up: after the landing the clock runs BRISK times as fast off a short dive and STIFF times off one at
  // full stretch, so he is up in .9 to 1.05 s. From PUSH on that clock, on hands and knees, his feet answer again.
  // The bot takes 1 / SORE times as long.
  const BRISK = 1.5, STIFF = 1.3, PUSH = .8, SORE = .7;
  // Legs that cannot pay the TOLL leap at down to WEAK of the speed. SLOW only marks the dive as a tired one (way[5]).
  const WEAK = .5, SLOW = .8, spent = o => min(1, o.legs / TOLL), leap = o => LEAP * mix(WEAK, 1, spent(o));
  const leaping = o => o.dive > 0 && o.dive <= AIR + .06;
  const spring = o => o.dive ? smooth(AIR + PUSH, AIR + RISE, o.dive) : 1;
  const glide = (o, other, speed, dt) => {
    const [x, z] = o.way, n = o.step;
    o.vx = x * speed;
    o.vz = z * speed;
    const free = run(o, [o.p[0] + 9 * x, 0, o.p[2] + 9 * z], other, speed, dt);
    o.step = n;
    return free;
  };
  const getUp = (o, other, dt) => {
    if (!o.dive) return;
    const up = o.dive > AIR ? o.way[6] || 1 : 1, u = ((o.dive += dt * up) - AIR) / .4;
    if (u > 0 && u < 1) glide(o, other, 2 * SLIDE * (1 - u) / .4 * up, dt);
    if (o.dive >= AIR + RISE) o.dive = 0;
  };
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
  // A swing that missed (`shot` is the one he meant) or sent the ball down or out was crowded all the same: only the line to the
  // front wall needs a good ball.
  function call(p, ball, shot) {
    if (distance(p, ball) < .72) return 'Stroke';
    if (!shot.fault && lane(p, shot) < LAW.line) return shot.hits[0] === shot.wall ? 'Stroke' : 'Let';
    return distance(p, ball) < .95 ? 'Let' : '';
  }
  // How far he stands from the ball's flight to the front wall, below head height, in m.
  function lane(p, shot) {
    let a = shot.path[0].p, best = 9;
    for (const e of shot.path) {
      if (e.t > shot.wall.t) break;
      // A fast ball can cross the edge of the opponent between samples.
      // Judge only the part of the segment below head height.
      const b = e.p, low = a[1] < b[1] ? a : b, high = low === a ? b : a;
      if (low[1] < 1.9) {
        const end = high[1] <= 1.9 ? high : between(low, high, (1.9 - low[1]) / (high[1] - low[1]));
        best = min(best, gap(p, low, end));
      }
      a = b;
    }
    return best;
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

  // A boast or a drop from the back is answered at the front. He comes up through the T, UP m past the short line and toward the
  // ball's side, to be there for the drop: both by g.rank. The way there is the striker's own way in, so he follows him: behind him he is in nobody's way. He sets off AFTER s after he has hit it, and later still if he hit it at a stretch.
  const UP = [.7, .7, .65, .7], AFTER = [.26, .27, .3, .26];
  const cover = (g, p, other, ball) => {
    const spot = [C + limit(.3 * (ball[0] - C), -.55, .55), 0, short + UP[g.rank]];
    return !g.yours && !g.warmup && /oast|Drop/.test(g.shot?.name) && g.shot.path[0].p[2] < short && ball[2] > short + 1.5 && g.time > AFTER[g.rank] + .35 * (g.edge || 0)
      && (gap(spot, other, ball) > .95 || distance(other, ball) + .6 < distance(p, ball)) && distance(spot, ball) > 1.5 && spot;
  };
  // Straight length to a ball behind the short line: its side of the court (-1 or 1), else 0. After it the striker
  // comes in to the half-court line and up to the T, and never over that line into the other half (owner, 26 Dec 2026).
  const rail = (f, ball) => {
    const from = f?.name !== 'Serve' && f?.path?.[0].p;
    return from && from[2] < short + 1 && ball[2] < short && fore(from) === fore(ball) ? fore(ball) : 0;
  };
  // Move around the incoming player before closing back to the T.
  function recover(g, a, b, ball) {
    if (g.warmup) return corner2(g, g.yours);
    const p = b.p, other = a.p, up = cover(g, p, other, ball);
    if (up) return up;
    // Straight length from a back corner: in to the half-court line first, then up to the T. The wall side is the other player's.
    const x0 = C + .15 * fore(ball), to = stance(ball, fore(ball));
    if (g.time < 1 && ball[2] < short && fore(p) === fore(ball) && abs(p[0] - C) > .6 && p[2] < other[2] - .8) return [x0, 0, p[2] + (p[2] > ball[2] ? -.3 : .5)];
    // After any other shot his place to wait was chosen when he struck. The other player has moved since: chosen again if it now stands in his way.
    if (!rail(g.shot, ball) && abs(g.time - (g.swept || 0)) > .1 && distance(other, to) > 1 && gap(g.clear, other, to) < .9) {
      g.swept = g.time;
      g.clear = clearSpot(p, other, ball);
    }
    // There he waits for the way up to open, clear of the line the other player runs on: he moves up once it leaves 1.2 m, and gives ground only if it leaves less than .95.
    const way = rail(g.shot, ball) ? [x0, 0, short - .3] : g.clear;
    if (way !== g.clear) {
      const open = z => gap([x0, 0, z], other, to) >= (z > p[2] ? 1.2 : .95);
      // Down the half-court line, or just past the short line when that is nearer: the other player may come from the far half.
      let k = 0;
      while (k < 3.3 && !open(short - .3 - k) && !(k <= .6 && open(short - .3 + k))) k += .1;
      way[2] = k < 3.3 && open(short - .3 - k) ? short - .3 - k : k <= .6 ? short - .3 + k : .6;
    }
    // After a serve the server walks to the T and waits there for the return.
    if (g.shot?.name === 'Serve' && gap(T, other, ball) > 1 && !blocks(T, ball, .52)) return T;
    if (abs(p[0] - C) > .8 && fore(p) === fore(ball) && abs(other[0] - C) < abs(p[0] - C)) {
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
        && gap(home, other, ball) > 1 && gap(home, other, to) > .9 && gap(other, p, home) > .91) {
      return g.yours ? home : between(way, home, .66);
    }
    return way;
  }

  // Where good length is met: about .2 s after its bounce, behind the service box; but if it bounces in the box or by its back edge, there, as it comes up.
  const boxed = f => f.floor.p[2] > 2.7;
  const risen = (g, f) => !g.warmup && !f.fault && (!g.yours || g.duo) && /^(Drive|Crosscourt|Lob)$/.test(f.name) ? f.path.findLast(e => e.t > f.floor?.t + .04 && e.t < f.floor.t + .2 && e.t < f.end - .2 && e.p[2] > 1.2 && dying(f, e.p, e.t) < .3) : !g.warmup && !f.fault && /^(Drive|Crosscourt)$/.test(f.name) && f.floor?.p[2] < short
    && f.path.findLast(e => e.t > f.floor.t + (boxed(f) ? .04 : .1) && e.t < f.floor.t + (boxed(f) ? .13 : .2) && e.t < f.end - .2 && e.p[2] > 1.5 && dying(f, e.p, e.t) < .3);
  // How often a ball it could volley to length is still cut off, against one that lands short: Pro and Champion turn and let good length come.
  const lets = (g, f) => g.warmup || f.name === 'Serve' ? 1 : g.rank % 3 || f.floor.p[2] > short ? f.name === 'Drive' ? .4 : 1 : { Drive: .06, Lob: .3 }[f.name] ?? .6;
  // A reachable early interception beats the bounce. If stretched, chase
  // through the first bounce, including returns off the glass.
  function choose(g) {
    const f = g.shot, start = g.foe.p, read = g.rails >= 2, turns = g.rank % 3 === 0 && !g.warmup;
    let best = Infinity, target, keen, shy, spare;
    for (const b of f.path) {
      if (b.t < f.wall.t + .13 || b.p[1] > 2.2 || b.t >= (f.dead || f.end - .02) || b.p[2] > L - .45 || f.name === BACK && b.t > f.floor.t && b.t < f.floor.t + .3 && b.p[1] < .6) continue;
      const air = b.t < f.floor.t, cost = distance(start, stance(b.p, fore(b.p))) / g.speed + (read ? .21 : .32) - b.t;
      // A tight rail leaves little room to volley. Hunt the loose ball.
      if (air && (past(f, b.p) || abs(b.p[0] - C) > C - (g.warmup ? .55 : read ? .4 : .65) || cost > -.1 || b.p[1] < .45)) continue;
      // Decided once for the balls worth a volley and once for the rest. Club is too eager with those.
      if (air && !(turns && f.name !== 'Serve' ? .75 * hunt(b, f) > (keen ??= g.random()) : comfy(f, b.t, b.p) ? keen ??= g.random() < lets(g, f) * (read ? .9 : KEEN[g.rank] * (f.name === 'Serve' ? .6 : 1)) : shy ??= g.random() < min(1, 2.5 * lets(g, f)) * (read ? .05 : [.03, .1, .12][g.ease]))) { spare ||= b; continue; }
      if (cost < best) { best = cost; target = b; }
      if (cost < -.04 && b.p[1] > .14) break;
    }
    // Let go, it is met off the back wall if it comes back playable, else after the bounce; in the air after all if neither can be reached.
    const soon = target || f.floor, wait = spare && soon.t >= f.floor.t, off = turns && soon.t >= f.floor.t && offWall(f);
    if (off && distance(start, stance(off.p, fore(off.p))) / g.speed + .21 < off.t) return off;
    const late = (wait || glued(soon.p) > .15) && wayback(f, soon.p, wait ? .1 : undefined);
    if (late && distance(start, stance(late.p, fore(late.p))) / g.speed + .21 < late.t && (wait && best > -.04 || g.random() < (wait ? [.6, .5, .4] : [.95, .85, .7])[g.ease])) return late;
    return wait && best > -.02 ? spare : soon.t >= f.floor.t && soon.t < f.floor.t + .25 && risen(g, f) || soon;
  }
  // Below Pro it now and then swings at a ball glued to the wall, misses, and goes after it again.
  function plan(g) {
    const f = g.shot, to = choose(g), b = f.path.find(b => snug(f, b.t, b.p, stance(b.p, fore(b.p))) && distance(g.foe.p, stance(b.p, fore(b.p))) / g.speed + .32 < b.t);
    g.duff = b && to.t > f.floor.t && g.random() < (f.name === 'Serve' ? [0, .05, .06] : [0, .1, .18])[g.ease] ? to : 0;
    return g.duff ? b : to;
  }
  // How hard pressed the bot is as it hits, 0 to 1: at a stretch, not set, tired. On an easy ball it is 0 and none of this happens. TINS: how often
  // a short shot then goes into the tin (a drive less than half as often), LOOSE: how often the ball comes off loose into the middle. By g.rank.
  const TINS = [.17, .18, .19, .03], LOOSE = [.14, .14, .14, .03];
  const pressed = (p, edge, legs) => smooth(.45, 1, .5 * edge + .35 * (1 - poise(p)) + .6 * (1 - legs));
  function reply(g, p, edge = 0) {
    if (g.warmup) return easy(g, p, false, keeps(g));
    const q = (.22 + .65 * g.random()) * (g.vim || 1), roll = g.random();
    const width = C - abs(p[0] - C), deep = p[2] < short;
    const loose = width > .8 && p[2] > 3.2 && (p[1] > .42 || p[2] > 5.8);
    const behind = g.you.p[2] < short - .5, stretched = distance(g.foe.p, p) > 1.2;
    const air = g.time < g.shot.floor.t;
    let name;
    // The bot's own way out, when nothing else would reach the ball.
    const dig = () => offBack(p, C + fore(p) * (roll < .7 ? 2.42 : -1.75), .4, ...slip(g, BACK, p, edge, .4, g.foe.legs, .85));
    if (g.scrape) return dig();
    // Return a serve to length. A punched volley into mid-court is a gift.
    if (g.yours && g.shot.name === 'Serve' && !stretched) name = roll < .62 ? 'Drive' : roll < .86 ? 'Crosscourt' : 'Lob';
    // Yours off the back wall. In the open it is a gift. Tight to a side wall it has to be scraped out.
    else if (g.shot.name === BACK) {
      name = width < .5 ? roll < .5 ? 'Lob' : 'Drive' : roll < .9 - .1 * g.ease ? 'Kill' : fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive';
      if (width < .5) edge = max(edge, 1 - width);
    }
    else if (g.got && p[1] < 1.9 && (!stretched || p[1] > .25)) name = p[1] > .25 ? 'Kill' : fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive';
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
    }
    // A ball pushed back slow and short is the time to go short. So is a long spell of length, once he has time on the ball and you are back: the drop, or the boast from beside the wall.
    else if (g.shot.scoop > .5 && !stretched && roll < [.5, .4, .25, .6][g.rank]) name = 'Drop';
    else if (g.rally > 16 && behind && !stretched && roll < [.4, .35, .2, .5][g.rank] * smooth(16, 40, g.rally)) name = width < .45 && deep ? 'Boast' : 'Drop';
    else if (stretched && !deep) {
      // At full stretch up the court: lob to recover, unless you are hanging
      // back or keep sending it short. Then it drops straight back.
      name = p[2] > 5.4 && roll < (behind ? [.6, .45, .25][g.ease] : 0) + (g.soft >= 2 ? .3 : 0) ? 'Drop' : 'Lob';
    }
    else if (roll < (deep ? p[0] < C ? .71 : .59 : .43)) name = 'Drive';
    else if (roll < (deep ? .9 : .76)) name = 'Crosscourt';
    // Champion finds length even from there: a boast lets you in with a drop.
    else name = deep ? g.rank > 2 ? 'Lob' : 'Boast' : behind ? 'Drop' : 'Drive';
    // Less precise finishes leave more of the front wall within reach.
    // A loose ball in front and you out of place: now and then it goes for the nick.
    const nook = loose && !stretched && p[2] > short && p[1] > .6 && g.rally > 2 && (behind || abs(g.you.p[0] - C) > 1) && q < .22 + [.17, .02, 0][g.ease];
    if (nook) name = 'Kill';
    // A lob met overhead and deep is volleyed to length, and only now and then killed.
    if (name === 'Kill' && air && q > 1 - .5 * lofty(p)) name = fore(p) === fore(g.you.p) ? 'Crosscourt' : 'Drive';
    const pinned = glued(p);
    if (pinned > .25 && g.random() < [.6, .3, .2, .3][g.rank] * pinned) name = 'Boast';
    if (p.dead > .25 && g.random() < p.dead * (g.shot.name === 'Lob' ? [1.4, 1.2, .5, 1] : [.8, .6, .3, .5])[g.rank]) {
      name = 'Boast';
      if (p[2] < 1.7 && g.random() < (g.shot.name === 'Lob' ? [.45, .4, .2] : [.35, .25, 0])[g.ease]) {
        const f = dig();
        if (!f.fault) return f;
      }
    }
    if (p.jam > .1 && g.random() < [.8, .7, .5, .95][g.rank]) {
      if (p.stuck > g.random()) {
        const f = dig();
        if (!f.fault) return f;
      }
      if (p.jam > .35) name = 'Boast';
    }
    const x = nook && name === 'Kill' ? C - fore(p) * C : C - fore(g.you.p) * (!g.got && q < .22 + .155 * g.ease ? 1.5 : 2.68);
    if (strike(name, p, x, q, 0, !stretched).fault) name = 'Drive';
    // Pressure, tired legs and a lower grade bring loose balls and errors.
    // Now and then the bot simply mishits: more often at Club, at full
    // stretch and on tired legs. A mishit dives at the tin, or sails long
    // off a lob. It is an error or a sitter, never a lucky winner.
    // Soft shots it has read are easy ones: the habit halves its errors.
    const known = g.shot.name === 'Serve' && g.shot.kmh > 90 ? 4 : g.got ? .15 : g.soft > 1 ? .5 : 1;
    const legs = g.foe.legs, slipped = slip(g, name, p, edge, q, legs, known * STRAY[g.rank]);
    const strain = pressed(p, edge, legs), luck = g.random(), down = known * (MISHIT[g.rank] * (1 + 2.5 * edge + 1.5 * (1 - legs)) + TINS[g.rank] * strain * (/Drive|Cross|Lob/.test(name) ? .4 : 1));
    if (luck >= down && luck < down + known * LOOSE[g.rank] * strain) {
      // Late on it: short of its length and a metre or two off the wall, or a drop that sits up. One in eight is off the frame.
      const wide = 1 + g.random(), long = /Drive|Cross/.test(name);
      slipped[0] = long ? -.12 : name === 'Lob' ? -.15 : .2;
      slipped[1] = long ? wide : -fore([x]) * wide;
      if (wide < 1.125) return Object.assign(strike(name, p, x, q, 0, !stretched, 0, ...slipped), { frame: 1 });
    }
    if (luck < down) {
      slipped[0] = name === 'Lob' ? .1 + .3 * g.random() : -(name === 'Drive' || name === 'Crosscourt' ? .25 + .5 * g.random() : .15 + .3 * g.random());
    }
    return strike(name, p, x, q, 0, !stretched, 0, ...slipped);
  }

  const shotsByKey = { u: 'Boast', i: 'Kill', o: BACK, j: 'Drive', ' ': 'Drive', k: 'Drop', l: 'Lob' };
  const arrows = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };
  const early = g => !g.yours && !g.pause && g.time < g.shot?.wall?.t + .15 && !!rescue(g.shot);
  function keyboard(full, canvas) {
    const { s, d, keys } = full;
    const picks = () => [...d.querySelectorAll('.court-level button')];
    // A new visit starts a new match.
    s.match = s.worn = null;
    s.wake = full.wake;
    // The layer of buttons on a touch screen (squash-touch.js) asks where the court is drawn.
    if (s.touch) s.touch.court = () => court(s);
    // The first match of a visit is warmed up for.
    s.warmed = null;
    // The end of a game, before the card: any play key, Enter, Escape or a click
    // goes straight to it. The first moment is left alone, because a player is
    // often still pressing for the ball that has just died.
    const skip = () => {
      const g = s.game;
      if (s.reel) return;
      if (g.out >= 0) return s.finale();
      if (g.w - g.pause + (g.lag || 0) > .4) { g.w = max(g.w, g.pause + g.stay); s.wake(); }
    };
    function overKey(e, key, down) {
      const g = s.game, play = key === 'j', press = key === 'enter' || key === ' ';
      if (!down) return;
      if (g.out >= 0 && !g.card && !s.duo) {
        // The break. A button of the page keeps its own Enter.
        if (press && e.target !== canvas || !shotsByKey[key] && !['w', 'a', 's', 'd', 't', 'enter', 'escape'].includes(key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (key === 't' || key === 'escape') s.finale();
        // A key still being tapped for the last ball does not skip it.
        else if ((play || key === 'enter') && g.out > .5) s.restart?.();
        return;
      }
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
      s.again.textContent = (level !== s.level ? 'Play ' + levels[level] : max(...g.games) < g.to ? 'Next game' : 'Rematch') + (s.touch ? '' : ' · J');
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
      if (s.case?.offer && g.reviews[0]) aside(s, '<button type="button" data-recall><kbd>V</kbd> Review the last call</button>');
      s.again.focus({ preventScroll: true });
      canvas.onblur = blur;
      g.card = performance.now();
      s.status.textContent += '. ' + card.querySelector('.court-story').textContent;
      label();
    };
    // The level popup. It opens before the first serve, and from the pause with C.
    // `s.menu` is { panel, at: the choice lit, paused, ask: the level you are being asked about }.
    const buttons = q => [...s.menu.panel.querySelectorAll(q)], cost = () => {
      const m = s.menu, line = m.panel.querySelector('.court-cost'), lost = line && stake(s.game);
      if (line) line.textContent = !lost ? '' : m.at !== s.level ? 'Switching ends ' + lost : s.game.to * 2 - 1 !== bestOf ? 'Best of ' + bestOf + ' from the next match' : '';
    }, light = i => {
      s.menu.at = i;
      buttons('[data-level]').forEach((b, n) => { b.setAttribute('aria-pressed', n === i); b.tabIndex = n === i ? 0 : -1; if (n === i) b.focus({ preventScroll: true }); });
      cost();
      if (!s.menu.paused) visit(i);
    };
    // Before a match the court behind the choice becomes that level's at once. Its hall goes on filling while you look at another.
    const visit = i => {
      const names = buttons('[data-level] :is(span,small)').slice(2 * i, 2 * i + 2).map(e => e.textContent).filter(Boolean);
      s.menu.panel.querySelector('.court-said').innerHTML = '<b>' + levels[i] + '</b> <span>' + names.join(' · ') + '</span>';
      tour(s, i);
    };
    // The length of a match, three games or five. One being played keeps its own, unless nothing is at stake in it yet.
    const size = n => {
      const g = s.game;
      window.heroPictures.bestOf = bestOf = n;
      if (s.menu.paused && !stake(g)) g.to = (n + 1) / 2;
      buttons('[data-best]').forEach(b => b.setAttribute('aria-checked', +b.dataset.best === n));
      cost();
    };
    // Your colour. The court behind the popup wears it at once.
    const dress = n => {
      SITE.colour = n;
      try { localStorage.setItem(PICK, n); } catch {}
      buttons('[data-hue]').forEach((b, i) => b.setAttribute('aria-checked', i === n));
      s.wake?.();
    };
    const open = paused => {
      const panel = document.createElement('div'), old = bests().score;
      panel.className = paused ? 'court-pick' : 'court-pick court-arena';
      if (!paused) s.fill = null;
      panel.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="court-pick"><div class="court-head"><strong id="court-pick">Choose a level</strong><div class="court-span" role="radiogroup" aria-label="Match length">'
        + [3, 5].map(n => '<button type="button" role="radio" aria-checked="' + (n === bestOf) + '" tabindex="-1" data-best="' + n + '">Best of ' + n + '</button>').join('') + '<kbd>B</kbd></div><div class="court-hues" role="radiogroup" aria-labelledby="court-hue"><span id="court-hue">Your colour</span>'
        + COLOURS.map(([name, , hex], i) => '<button type="button" role="radio" aria-checked="' + (i === SITE.colour) + '" tabindex="-1" data-hue="' + i + '" aria-label="' + name + '" title="' + name + '" style="color:' + hex + '!important"></button>').join('') + '</div></div><div class="court-three">'
        + levels.map((name, i) => '<button type="button" data-level="' + i + '"><b>' + name + '</b><kbd>' + (i + 1) + '</kbd>' + (i > 2 ? '<em>Very hard</em>' : '') + '<span>' + ABOUT[i] + '</span><small>'
          + [paused && i === s.level && 'Playing', old[i] && (margin(old[i]) > 0 ? 'Best ' : 'Closest ') + old[i].join('–')].filter(Boolean).join(' · ') + '</small></button>').join('')
        + '</div>' + (paused ? '<p class="court-cost" role="status"></p>' : '<button type="button" class="court-play" data-start>Start match <kbd>Enter</kbd></button><p class="court-said" role="status"></p>') + '<p class="court-hint">' + (paused ? '<kbd>←</kbd><kbd>→</kbd> Choose <kbd>Enter</kbd> Select <kbd>Esc</kbd> Back' : 'Click a level, or press its number <kbd>Esc</kbd> Leave') + (s.learn ? '<button type="button" data-how>How to play <kbd>H</kbd></button>' : '') + '</p></div>';
      s.menu = { panel, paused };
      d.append(panel);
      light(s.level || 0);
    };
    const close = () => { s.menu.panel.remove(); s.menu = null; canvas.focus({ preventScroll: true }); s.game.stopped = performance.now(); };
    // A game left for another level is abandoned, not lost: no card, and nothing is written to the best scores.
    const begin = i => {
      close();
      hush();
      s.match = null;
      s.botFirst = s.idle = s.dive = false;
      s.waiting = true;
      picks()[i].onclick();
    };
    // A level taken in a pause: that match is over, and its hall is shown before the next one starts.
    const anew = i => {
      if (i === s.level) return begin(i);
      begin(i);
      s.waiting = false;
      open();
    };
    const choose = i => {
      if (!s.game) return;
      const m = s.menu, lost = stake(s.game);
      if (!m.paused) {
        if (s.fill) s.fill.out = performance.now();
        return begin(i);
      }
      if (i === s.level) {
        close();
        full.resume?.();
        s.audio?.mute(s.silent);
        s.away = s.idle = false;
        return s.wake?.();
      }
      lost ? sure(i, 'Switch to ' + levels[i], 'Switch', lost) : anew(i);
    };
    const sure = (i, what, word, lost) => {
      const m = s.menu;
      m.ask = i;
      m.asked = performance.now();
      m.panel.firstChild.innerHTML = '<strong id="court-pick">' + what + '?</strong><p class="court-cost">T' + lost.slice(1).replace(' · ', ' ends · ') + ' is lost</p>'
        + '<div class="court-go"><button type="button" class="court-play" data-go="1">' + word + (s.touch ? '' : ' · Enter') + '</button><button type="button" class="court-play" data-go="0">Keep playing' + (s.touch ? '' : ' · Esc') + '</button></div>';
      m.panel.querySelector('button').focus({ preventScroll: true });
    };
    // R in the pause: the same level again, as a new match.
    const restart = () => {
      const lost = stake(s.game);
      open(true);
      lost ? sure(s.level, 'Restart the match', 'Restart', lost) : begin(s.level);
    };
    // How to play, over the match, which stays as it is. After it the keys are back where they were.
    const regain = { focus() {
      if (!s.game) return;
      s.menu ? light(s.menu.at) : canvas.focus({ preventScroll: true });
      s.game.stopped = performance.now();
    } }, learn = () => s.learn?.(regain);
    // Q in the pause leaves, and asks first like the two above. For two it leaves: the other may go on at any moment, under a question.
    const quit = () => {
      const lost = !s.duo && stake(s.game);
      if (!lost) return s.play.click();
      open(true);
      sure(-1, 'Exit the match', 'Exit', lost);
    };
    // A pause a third of a second old. Until then a key was for what came before it: a double tap on Escape stays
    // paused, and so does the Escape that closed a box, or that took the browser out of full screen.
    const lower = () => { s.low(); s.help.querySelector('.court-rest').innerHTML = ''; highlight(s); canvas.focus({ preventScroll: true }); };
    const rested = () => s.game?.away && performance.now() - s.game.stopped > 300;
    // Escape in a pause (squash.js) goes on as J does, but it is no shot key: it neither serves nor picks one.
    s.go = () => {
      if (!rested() || s.menu) return;
      canvas.focus({ preventScroll: true });
      full.resume?.();
      (s.audio ||= sound()).mute(s.silent);
      s.away = s.idle = false;
      s.wake?.();
    };
    // The second click of a double click is not an answer.
    const answer = yes => {
      const to = s.menu.ask;
      if (performance.now() - s.menu.asked < 400) return;
      if (yes && to >= 0) return anew(to);
      close();
      if (yes) s.play.click();
    };
    function menuKey(e, key, own) {
      const m = s.menu, b = e.target.closest?.('button,input,a'), press = key === 'enter' || key === ' ', step = { a: -1, w: -1, d: 1, s: 1, tab: e.shiftKey ? -1 : 1 }[key];
      if (b && !m.panel.contains(b) && press) return;
      if (!press && !step && !shotsByKey[key] && !['escape', '1', '2', '3', '4', ...m.ask == null ? 'bh' : ''].includes(key)) return;
      own();
      if (e.type !== 'keydown' || e.repeat && !step) return;
      if (m.ask != null) {
        const pair = buttons('button');
        if (key === 'tab') pair[+(document.activeElement === pair[0])].focus();
        else if (key === 'enter') answer(b !== pair[1]);
        else if (!(key > '0' && key < '5')) close();
      } else if (key === 'escape') m.paused ? close() : s.play.click();
      else if (key === 'tab') {
        // Round the popup: the length, the levels, the page's row for two players if it is there, and How to play.
        const all = buttons('[aria-checked=true],[data-level],[data-start],.court-two button,[data-how]'), i = all.indexOf(document.activeElement), to = all[((i < 0 ? m.at + 2 : i) + step + all.length) % all.length];
        to.dataset.level ? light(+to.dataset.level) : to.focus({ preventScroll: true });
      } else if (key === 'h' || press && b?.matches('[data-how]')) learn();
      else if (key === 'b' || step && b?.dataset.best) {
        size(8 - bestOf);
        if (key !== 'b') buttons('[aria-checked=true]')[0].focus({ preventScroll: true });
      }
      else if (step && b?.dataset.hue) {
        dress((SITE.colour + step + COLOURS.length) % COLOURS.length);
        buttons('[data-hue]')[SITE.colour].focus({ preventScroll: true });
      }
      else if (step) light((m.at + step + levels.length) % levels.length);
      else if (key > '0' && key < '5') m.paused ? choose(key - 1) : light(key - 1);
      else if (press || key === 'j') choose(m.at);
    }
    s.menu = null;
    if (s.fill) s.fill.out = performance.now();
    else if (s.report && d.append) { s.waiting = false; open(); }
    // The court keeps the focus: without it the warm-up would pause.
    d.onmousedown = e => { if (e.target.closest?.('.court-start')) e.preventDefault(); };
    d.onclick = e => {
      const hit = e.target.closest?.('.court-pick button, [data-menu]');
      if (hit?.dataset.hue) return dress(+hit.dataset.hue), light(s.menu.at);
      if (hit?.dataset.best) return size(+hit.dataset.best), light(s.menu.at);
      if (hit?.matches('[data-how]')) return learn();
      if (hit?.dataset.menu === 'n') return s.news(regain);
      // Exit game in the pause leaves, and Resume does what J does.
      if (hit?.dataset.menu === 'q') return s.play.click();
      if (hit?.dataset.menu === 'g') return lower();
      if (/^[jy]$/.test(hit?.dataset.menu)) {
        canvas.focus({ preventScroll: true });
        return ['keydown', 'keyup'].forEach(type => d.onkeydown({ key: hit.dataset.menu, type, target: canvas, preventDefault() {}, stopPropagation() {} }));
      }
      if (hit?.matches('[data-start]')) return choose(s.menu.at);
      if (hit) return hit.dataset.level ? s.menu.paused ? choose(+hit.dataset.level) : light(+hit.dataset.level) : hit.dataset.go ? answer(+hit.dataset.go) : hit.dataset.menu ? restart() : open(true);
      const rest = e.target.closest?.('[data-break]');
      if (rest) return rest.dataset.break ? s.finale() : s.restart?.();
      const g = s.game, up = e.target.closest?.('[data-up]');
      if (!g?.over) return;
      if (!g.card) { if (e.target === canvas) skip(); return; }
      if (e.target.closest?.('[data-recall]')) return d.onkeydown({ key: 'v', type: 'keydown', target: canvas, preventDefault() {}, stopPropagation() {} });
      if (up) picks()[up.dataset.up].click();
      label();
      if (up) s.again.click();
    };
    d.onkeydown = d.onkeyup = e => {
      // On a slider the arrows are the slider's, not the court's.
      if (e.target?.type === 'range' && arrows[e.key.toLowerCase()]) return;
      const key = arrows[e.key.toLowerCase()] || e.key.toLowerCase(), down = e.type === 'keydown';
      if (down && (e.altKey || e.ctrlKey || e.metaKey)) return;
      const own = () => { e.preventDefault(); e.stopPropagation(); }, reel = s.reel;
      if (s.menu) return menuKey(e, key, own);
      // Coming back in from the break: J or Enter puts both in their places and starts the count, Escape goes without it.
      // The other keys of the court wait for the serve.
      if (down && s.enter && !s.duo && (shotsByKey[key] || ['w', 'a', 's', 'd', 'enter', 'escape'].includes(key)) && (e.target === canvas || key !== ' ' && key !== 'enter')) {
        own();
        if (e.repeat) return;
        if (key === 'escape') s.enter = null;
        else if ((key === 'j' || key === 'enter') && !s.enter.ready) s.enter.ready = 3 * COUNT;
        return s.wake?.();
      }
      if (down && (key === 'c' || key === 'r' || key === 'h' && s.learn) && choosing(s)) { own(); return key === 'c' ? open(true) : key === 'r' ? restart() : e.repeat || learn(); }
      // Wherever the pause card is up, and nowhere else.
      if (down && (key === 'q' || key === 'g' && s.low) && s.away && !s.waiting && !s.game?.over) { own(); return !e.repeat && (key === 'g' ? lower() : rested() && quit()); }
      // N, while the pause card has its button: the page's list of changes, over the paused match (owner, 26 Dec 2026: "when pressing esc i want to see the version number and dev notes").
      if (down && key === 'n' && s.help.querySelector('[data-menu=n]')) { own(); return e.repeat || s.news(regain); }
      // No key ends a replay or a review, or hurries one along: each plays to its end.
      // An Escape held down is one press.
      if (down && key === 'escape' && e.repeat) return own();
      const press = e.target !== canvas && (key === ' ' || key === 'enter'), play = !press && (!!shotsByKey[key] || ['w', 'a', 's', 'd'].includes(key));
      // In the warm-up the court's keys are the match's own, and Y goes to the count. Once the last ball is over they only end a pause.
      const k = s.game?.warmup;
      if (k && down && (key === 'y' || k.end && play)) {
        own();
        if (e.repeat) return;
        if (e.target !== canvas) canvas.focus({ preventScroll: true });
        if (s.away) {
          full.resume?.();
          s.audio?.mute(s.silent);
          s.away = s.idle = false;
        }
        if (key === 'y' && !k.count) count3(s, s.game.t);
        return s.wake?.();
      }
      if (down && reel) {
        // A key pressed during a replay is for the replay and nothing else.
        if (!rolling(s) && !(reel.beg > 0 && !s.away)) {
          if (play) {
            own();
            full.resume?.();
            s.audio?.mute(s.silent);
            s.away = s.idle = false;
            s.wake?.();
            return;
          }
        } else if (play || !press && ['escape', 'enter', ' ', 'r', 'v'].includes(key)) {
          own();
          return;
        }
      }
      // After the last point V works until its result is left, card or no card. Being away is no pause there.
      if (down && (key === 'r' || key === 'v') && !reel && !k && s.game?.pause > 0 && (s.game.over ? key === 'v' || !s.game.card : !s.away || key === 'v' && !s.waiting && !s.duo && s.case?.offer && s.game.reviews[0])) {
        own();
        if (s.away) { full.resume?.(); s.audio?.mute(s.silent); s.away = s.idle = false; if (e.target !== canvas) canvas.focus({ preventScroll: true }); }
        if (!e.repeat) { keep(s); ask(s, key === 'v'); }
        return;
      }
      // A moment too late: the next serve has been struck. Say so, or V seems not to work.
      if (down && key === 'v' && !e.repeat && !reel && !k && !s.away && s.game && !s.game.pause && s.game.w - s.game.shut < 1.5) { own(); return say(s, 'Too late to review · Press V before the serve', true); }
      const pick = shotsByKey[key], aim = key === 'a' ? -1 : key === 'd' ? 1 : 0;
      if (s.game?.over && s.report) return overKey(e, key, down);
      if (!pick && !['w','a','s','d','e'].includes(key)) return;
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
      s.help?.querySelector(key === ' ' ? '[data-dive]' : pick ? '[data-shot="' + pick + '"]' : '[data-move=' + key + ']')?.classList.toggle('down', down);
      if (!pick) {
        if (down) keys.add(key);
        else keys.delete(key);
        s.dir = [keys.has('d') - keys.has('a'), keys.has('w') - keys.has('s')];
        if (aim) {
          if (down && serving && g.choose) s.swap = aim;
          else if (down && serving && g.server && aim !== g.side) { g.fixed = g.w; highlight(s); }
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
      // The key that ends a pause in a rally does only that. It picks no shot, nor does one pressed in the count.
      const back = (s.away || g.ready > 0) && !s.waiting && !g.pause;
      if (s.away) full.resume?.();
      else if (g.serving) full.wake?.();
      if (s.away) {
        if (!s.audio) s.audio = sound();
        s.audio.mute(s.silent);
      }
      s.waiting = s.away = s.idle = false;
      if (!back && key === 'e') s.cut = 1;
      // So is one pressed while the bot gets ready to serve.
      if (/[ijklu]/.test(key) && !back && soon(g)) {
        s.next = pick;
        s.held = key;
        s.press = g.w;
        s.release = null;
        highlight(s);
      }
      // A key pressed while the bot is still swinging is kept for the reply.
      if (key === ' ' && !serving) s.dive = !back && !g.pause && !g.yours;
      else if (pick === BACK && !back && !g.pause && !g.glass?.on) {
        // Nothing to play off the back wall: say so, and leave the shot already chosen alone.
        if (early(g)) { s.next = pick; s.held = ''; s.press = s.release = g.w; }
        else g.nope = g.w;
        highlight(s);
      } else if (pick && !back && (!g.pause || serving)) {
        s.next = pick;
        s.held = key;
        s.press = g.w;
        s.release = null;
        if (g.yours && !g.pause && s.heldAim) s.aim = s.heldAim;
        highlight(s);
      }
    };
  }

  // The bot is about to serve: the last call has been read.
  const soon = g => g.pause && !g.server && !g.over && (!g.shot || g.w - g.pause > .55);
  // How the levels differ: the bot's first step, speed and accuracy, and the coach.
  const ABOUT = ['A slower bot, and a coach to help you', 'A quicker, steadier bot and no coach', 'A fast bot that makes few mistakes', 'Expect to lose. Faster than Pro, and it hardly ever misses'];
  // One beat of the count back into a rally, in seconds. There are three.
  const COUNT = .65;
  const choosing = s => s.away && !s.waiting && !s.reel && s.game?.away && !s.game.over;
  // What a change of level would throw away.
  const stake = g => (g.games[0] + g.games[1] ? ['this match · ' + g.games.join('–')] : []).concat(g.points + g.bot ? [(g.games[0] + g.games[1] ? '' : 'this game · ') + g.points + '–' + g.bot] : []).join(', ');
  const serves = { Drive: 'Serve', Lob: 'Lob', Kill: 'Hard' };
  // Since both stood in their places the receiver has had this long, in seconds, before a serve is struck (rule 5.6: not before the
  // receiver is ready). A box changed is a walk at STROLL m/s for both, and only one change is given: `choose` is spent and `moved` is set.
  const GRACE = .9, STROLL = 2;
  function spaceCap(s) {
    const g = s.game, k = s.help?.querySelector('[data-dive]'), on = !g.pause && !s.away && diving(g), serving = g.server && (g.serving || g.crossing);
    k?.classList.toggle('armed', !!on);
    k?.parentNode.classList.toggle('off', !!(s.reel && !s.reel.best || !on && !serving && !s.waiting && !s.away && !g.over && (g.pause > 0 || g.yours)));
    k?.classList.toggle('tip', !!g.warmup && !g.warmup.end && !k.parentNode.classList.contains('off'));
  }
  function highlight(s) {
    if (!s.help) return;
    spaceCap(s);
    const g = s.game, kept = heeded(g), tip = s.reel || kept > 1 || !g.pause && g.told?.to && g.told.f === g.shot ? null : g.tip, note = s.help.querySelector('.court-tip');
    // While you serve, the three serve keys carry their serve names.
    const serving = g.server && (g.serving || g.crossing || s.waiting);
    const choice = s.next || g.pick, way = g.told?.say && escape(g);
    s.help.querySelectorAll('kbd[data-shot], kbd[data-aim]').forEach(k => {
      const shot = k.dataset.shot, active = k.dataset.aim ? +k.dataset.aim === s.aim : shot === choice;
      k.classList.toggle('armed', active && (!g.pause || serving) && !s.away);
      if (!shot) return;
      k.classList.toggle('tip', !!tip && (!choice || kept && choice !== shot) && tip[0].includes(k.textContent) || shot === way && choice !== shot && !g.pause);
      const name = ' ' + (serving && serves[shot] || (shot === BACK ? 'Back wall' : shot));
      if (k.nextSibling.data !== name) k.nextSibling.data = name;
      k.parentNode.classList.toggle('off', !!g.warmup?.end || s.reel && !s.reel.best || (serving ? !serves[shot] : g.pause > 0 && !g.warmup && !s.waiting && !s.away && !g.over || shot === BACK && !g.glass?.on && !s.away && way !== BACK && choice !== BACK));
      if (g.warmup && !k.parentNode.classList.contains('off')) k.classList.add('tip');
    });
    if (s.next && soon(g)) s.help.querySelectorAll('[data-shot="' + s.next + '"]').forEach(k => { k.classList.add('armed'); k.parentNode.classList.remove('off'); });
    s.help.classList?.toggle('quiet', g.points + g.bot > 0 && !s.away);
    const rest = s.help.querySelector('.court-rest'), paused = s.away && !s.waiting && !g.over;
    if (rest && paused === !rest.firstChild) rest.innerHTML = paused ? '<b>Paused</b><button type="button" data-menu="j"><kbd>J</kbd><kbd>Esc</kbd><span>Resume</span></button>' + (choosing(s) ? '<button type="button" data-menu><kbd>C</kbd><span>Change level</span></button><button type="button" data-menu="again"><kbd>R</kbd><span>Restart</span></button>' + (s.learn ? '<button type="button" data-menu data-how><kbd>H</kbd><span>How to play</span></button>' : '') : '') + (s.low ? '<button type="button" data-menu="g" aria-pressed="' + !!SITE.low + '"><kbd>G</kbd><span>Low graphics: ' + (SITE.low ? 'on' : 'off') + '</span></button>' : '') + '<button type="button" data-menu="q"><kbd>Q</kbd><span>Exit game</span></button>' + (s.news ? '<button type="button" data-menu="n"><kbd>N</kbd><span>Version ' + SITE.version + '</span> <span>What’s new</span></button>' : '') : '';
    if (paused) {
      // Low on the court, on the front wall or between: the first place that covers neither the ball nor its landing ring.
      // A small court may have none: then above it, or if that has no room, clear of the ball alone.
      const P = court(s), k = min(max(innerWidth * .54, innerWidth - 366) / 2.1, innerHeight / 2, 460), seen = list => list.filter(Boolean).map(p => P(...p)).map(([x, y]) => [(x - s.x) / s.r, (y - s.y) / s.r]), marks = seen([g.ball, g.shot?.floor?.p]), both = seen([g.you.p, g.foe.p].map(p => [p[0], .9, p[2]])), [wide, tall] = innerWidth > 640 && innerWidth < 1021 && s.learn && choosing(s) ? [180, 125] : [310, 101];
      const spot = list => [.64, -.5, .1].find(y => list.every(m => abs(m[0]) > wide / k || abs(m[1] - y - 16 / k) > tall / k));
      rest?.style.setProperty('--y', spot([...marks, ...both]) ?? spot(marks) ?? (innerHeight / 2 - .87 * k > 285 ? -.87 - 60 / k : spot(marks.slice(0, 1)) ?? .64));
    }
    // Before the first serve, say whether this level has the coach.
    let text = (g.pause || !g.hard || tightly(g)) && tip?.[1] || (s.waiting && s.level && !g.over ? 'The coach picks shots at Club only' : '');
    if (s.touch) text = s.touch.words(text);
    const line = s.enter && !s.duo ? '' : text;
    if (note && note.textContent !== line) note.textContent = line;
    const again = g.pause > 0 && !s.reel && !g.card && !s.away && s.film.length > 8;
    const box = s.help.querySelector('.court-again'), offer = !again ? '' : s.case && g.reviews[0] ? 'RV' : 'R';
    if (box && box.dataset.keys !== offer) {
      box.dataset.keys = offer;
      box.innerHTML = [...offer].map(k => '<span><kbd>' + k + '</kbd> ' + (k === 'R' ? 'Replay' : 'Review') + '</span>').join('');
    }
    // Nothing about O to somebody who has hit fewer than three balls.
    const said = cue(s, serving), now = g.warmup && !s.duo && !(s.struck > 2) && /\bO\b/.test(said) ? '' : said;
    const hint = s.help.querySelector('.court-cue'), instruction = s.touch ? s.touch.words(now) : now;
    if (hint && hint.textContent !== instruction) hint.textContent = instruction;
    // A second chance: the line and the keys that can take it, in your colour.
    const on = /^Still live/.test(instruction) && g.whiff.on;
    hint?.classList?.toggle('again', !!on);
    s.help.querySelectorAll('kbd[data-shot]').forEach(k => k.classList.toggle('again', !!on && on > 1 === (k.dataset.shot === BACK)));
  }

  // After your swing and miss with your balance kept: can a second press still get there? The swing's own chase
  // answers, as it does for the back wall key: a drive asked for a quarter of a second from now, about as soon
  // as a hand can follow the words, and not before the arm is back. Asked ten times a second. Once it is offered it
  // stays until a press at that very moment would be late, and does not come back. 1: any shot. 2: only O, off the back wall.
  const AGAIN = .5, retry = (g, pick, t) => intercept({ ...g, pick, react: t, at: t, wait: 0, whiff: { ...g.whiff, back: max(g.whiff.steady ? g.whiff.back : 0, t) }, armed: false, leap: null });
  function second(g) {
    const w = g.whiff, t = g.time + .25;
    if (w.on !== 0 && !(g.time < w.ask - 1e-6)) {
      const at = w.on ? g.time : t, any = w.steady && retry(g, 'Drive', at), met = any || w.steady && rescue(g.shot) && retry(g, BACK, at);
      // The ring keeps its place until the ball has been there.
      Object.assign(w, { ask: g.time + .1, on: any ? 1 : met ? 2 : 0, next: met && (w.next?.t > g.time ? w.next : { p: [...met.p], t: met.t }) });
    }
    return w.on;
  }
  // Keep the last shot or referee's call visible. This line explains the
  // next action separately, even when the player picks it before the bot hits.
  function cue(s, serving) {
    const g = s.game;
    if (g.warmup && !s.duo && !s.struck && !(g.warmup.end || s.away || s.next || g.pick || g.ready > 0 || slipped(g))) return 'Press J as the ball comes';
    if (g.warmup && !g.warmup.end && !g.pause && !s.away && !(g.ready > 0) && hogs(g, true) && !slipped(g)) return 'Give your opponent a turn · Hold ' + (g.warmup.way > 0 ? 'A' : 'D') + ', press J';
    if (g.warmup && (g.warmup.end || g.pause || !g.rally || g.yours || !g.pick && !slipped(g) && !g.glass?.only)) return s.away || g.warmup.end || g.ready > 0 ? '' : s.next ? s.next + ' queued' : '';
    if (s.away && !s.waiting || g.over || s.reel || g.ready > 0 || s.enter && !s.duo) return '';
    if (s.next && soon(g)) return s.next + ' queued';
    const slow = g.moved && g.crossing;
    if (serving && g.fixed && !s.next && g.w - g.fixed < 1.5) return g.moved ? 'Box chosen · One change a serve' : g.let ? 'A let is served from the same box' : 'Hold serve and the boxes alternate';
    if (s.next && (g.yours || serving)) return (serving ? serves[s.next] : s.next) + ' queued' + (serving && slow ? ' · Your opponent is getting ready' : '');
    if (serving) return s.waiting ? 'A or D to choose your box, once' : g.crossing
      ? (g.choose ? 'A/D picks the box, once · ' : slow ? 'Your opponent is getting ready · ' : '') + 'J to queue a serve' : g.choose ? 'Your serve · A or D picks the box, once · J serves' : g.tip ? '' : 'Your serve · Press J';
    if (s.waiting || g.pause || g.shot.fault) return '';
    const opening = g.points + g.bot < 2;
    if (g.nope) return 'Back wall boast · Only from the back';
    // With no second chance nothing tells you what to do: that is for the wall, once the point is over.
    const miss = !g.yours && slipped(g);
    if (miss && !(miss.steady && g.pick)) {
      const on = miss === g.whiff && second(g);
      return on ? 'Still live · ' + (on > 1 ? 'O hits the back wall' : 'Swing again') : saying(miss === g.flub ? miss.why : ['Missed', miss.why[0], miss.lost && 'Off balance']);
    }
    if (escape(g) || !g.pick && !g.yours && g.told?.f === g.shot && g.told.to === BACK) return g.glass?.on || early(g) ? g.told.say : '';
    if (g.pick === BACK && !g.yours) return !g.preview?.contact ? '' : g.preview.risk ? 'Risky · This could go out'
      : g.charge >= 2 / 3 ? 'Hard off the glass · Sooner, less control' : opening ? 'A or D to aim · You can still change your mind' : '';
    if (g.yours && g.knock?.own && g.knock.early && g.w - g.knock.w < 1) return 'Too tight to volley';
    if (g.yours) return opening ? 'Pick your next shot early to queue it' : '';
    const f = g.shot, meets = g.preview?.contact, coming = g.pick && g.pick !== BACK && g.time < f.floor?.t;
    if (coming && g.cut) return !(meets?.t < f.floor.t) ? f.name === 'Lob' ? 'Too high to volley · Let it drop' : 'Too far to volley' : cramp(meets, f) > .3 ? 'Too tight to volley' : 'Volleying it';
    // Said the first three times.
    if (coming && g.may && g.wait && !g.snug && g.pick !== 'Boast' && ((s.taught ||= []).includes(f) || s.taught.length < 3 && s.taught.push(f))) return (g.easy ? 'Let it come off the back wall' : 'Letting it bounce') + ' · Press E to volley';
    if (g.easy) return '';
    if (g.late) return g.tip || g.told?.to ? '' : 'Too tight · Wait for the rebound';
    if (g.snug && !g.dying && !g.tip && g.time < f.floor.t) return 'Tight · Let it bounce';
    if (g.hard && !tightly(g) && (!g.pick || g.time < f.floor.t) && !(g.pick && g.wait && (g.at || 0) <= g.shot.wall.t)) return g.hard > 1 ? 'Hard ball · Wait for the rebound' : 'Hard ball · Safer after the bounce';
    if (!g.pick) return opening ? 'Your return · Tap a shot once to run and swing' : '';
    if (!g.preview?.contact) return '';
    if (g.preview.risk) return 'Risky · This could go out';
    if (g.charge >= 2 / 3) return g.pick === 'Drop' ? 'Firm drop · Lands deeper'
      : g.pick === 'Lob' ? 'Attacking lob · Flatter arc'
      : g.pick === 'Boast' ? 'Hard boast · Low over the tin' : 'Power shot · Less control';
    return opening && heeded(g) !== 1 ? 'A or D to aim · You can still change your mind' : '';
  }

  const snug = (f, t, p, feet, near = 1.12) => t > f.wall?.t && t < f.floor?.t && C - abs(p[0] - C) <= CLOSE && p[1] > .48 && p[1] < 2.2 && distance(feet, p) < near && !past(f, p);
  const beside = p => [p[0] + .28 * (p[0] < C ? 1 : -1), p[1], p[2]];
  // The bot's own numbers, by g.rank: Pro, Competitive, Club, Champion. SPEED is its run in m/s and GIFT what it gives up of that
  // to a player who steers. FIRST scales the wait before its first step, STRAY its error, MISHIT is how often a shot goes wrong
  // altogether, KEEN how often it volleys a ball it can, and READS how much a shot you repeat helps it: some players only drive, and are not to be beaten for that alone. Yours are the same at every level.
  const SPEED = [3.68, 3.64, 3.57, 4.05], GIFT = [.5, .55, .55, .4], FIRST = [1, 1, 1, .8], STRAY = [1.05, 1.1, 1.2, .7], MISHIT = [.007, .008, .013, .002], KEEN = [.75, .7, .65, .85], READS = [.65, .65, .65, .75], STEERED = .1, OWNED = .08;
  const holds = (g, f) => g.wait > 1 || g.wait && (g.at || 0) <= f.wall?.t;
  const volleyAt = (f, t, p, feet) => C - abs(p[0] - C) > CLOSE && t > f.wall?.t && t < f.floor.t
    && p[1] > .48 && p[1] < 2.2 && distance(feet, p) < 1.12 && !past(f, p);
  const reachAt = (f, t) => f.end - t < .14 ? REACH : 1.37;
  // Past half way a held drive or kill swings harder than any
  // shot in the table, at the price of a full one.
  const power = g => diving(g) ? .2 : g.easy && g.pick === 'Boast' && !(g.time > g.easy.t - .1) ? max(.85, .6 + .4 * (g.charge || 0)) : .4 + .6 * (g.charge || 0) + (g.pick === 'Drive' || g.pick === 'Kill' ? .48 * max(0, (g.charge || 0) - .5) : 0);
  // A late choice is helped by a harder sprint, so slow hands still reach the ball.
  const REACT = .3, dash = g => min(7.3, 3.3 * (g.vim ? .6 + .6 * g.vim : 1) / max(.4, 1.1 - max(REACT, g.at || 0)));

  // The bot dives (g.sprung: armed) for a ball it cannot run to and is on the way to, when the rally is
  // worth it: a long one, late in a game, or your game ball. DARE is how often, by g.rank. It will go for
  // one up to HOPE metres beyond its reach, and miss. A second dive in a rally is rare.
  const DARE = [.75, .22, .12, .9], HOPE = .5, TARDY = .3;
  const dares = (g, { short, speed }) => {
    const last = brink(g) > 0, worth = .3 + .05 * min(10, g.rally) + (max(g.points, g.bot) > 7 ? .2 : 0) + (last ? .5 : 0);
    return !g.warmup && (g.rally > 2 || last) && short < HOPE && speed > 1.5 && g.foe.legs > .3 && g.random() < DARE[g.rank] * worth * (g.plunged ? .3 : 1);
  };
  const diving = g => g.armed || leaping(g.you);
  // 0 a dive at a ball close by, 1 one at the very end of what a dive can do.
  const strain = (g, a) => {
    const d = distance(a.p, a.way[3]), rest = d - a.way[2] * max(0, g.leap.t - g.time);
    return clamp(.55 * smooth(1.5, 3.8, d) + .45 * smooth(1.45, SPAN, rest) + .25 * (1 - spent(a)));
  };
  // Of the dives that get there at all, how many miss: from an easy one (NEARLY) to a hard one (BARELY). The same odds for you and the bot.
  const NEARLY = .03, BARELY = .37;
  // Off a hard dive the ball floats: slower, a little higher, and shorter. It keeps its line, so it does not come back to where he lies.
  const buoy = (f, k) => {
    const p = f.path[0].p, [x, y, z] = f.launch, u = (L - R - p[2]) / z, v = u / (1 - .3 * k);
    const soft = !f.fault && flight(p, [x * u / v, y * u / v + .56 * G * (v - u * u / v) + .5 * k / v, z * u / v]);
    return soft && !soft.fault ? Object.assign(soft, { name: f.name }) : f;
  };
  function timing(g) {
    const f = g.shot, sim = { ...g, leap: { at: 99 } }, [a, b] = (g.yours ? [g.foe, g.you] : [g.you, g.foe]).map(o => ({ ...o })), run = [[g.time, a.p, hypot(a.vx, a.vz)]];
    const from = g.yours ? f.floor?.t ?? 9 : (g.target?.t ?? 0) + .055;
    let best = Infinity, speed = 0, t = f.end - .02;
    while ((sim.time += .012) < min(f.end - .01, f.dead || 99)) {
      const p = sim.ball = place(f, sim.time);
      pursue(sim, a, b, .012);
      run.push([sim.time, a.p, hypot(a.vx, a.vz)]);
      if (sim.time < from || p[1] > 1.9 || p[2] > L - .42) continue;
      const [t0, p0, v] = run[max(0, run.length - 1 - AIR / .012 | 0)];
      const short = max(-.1, distance(p0, p) - (v + leap(a)) * (sim.time - t0) - SPAN) + max(0, p[1] - .8);
      if (short < best - .001) { best = short; speed = v; t = sim.time; }
    }
    return { t, at: t - AIR, again: g.time + .05, short: best, speed };
  }
  const stretch = (a, p) => leaping(a) ? 1 : max(smooth(1.15, REACH, distance(a.p, p)), .85 * smooth(1.85, 2.2, p[1]));
  // Wrong-footed: before anyone held him up, the chaser went ASTRAY metres further from the ball's place
  // than he was when it was hit. Amber's is longer: the guide's own step to the T while you read the
  // shot is up to .6 m. 1: he could still have got there but for the other player (g.could), so a let at
  // most (rule 8.8.3). 2: he could not, so no let (rule 8.6.2).
  const ASTRAY = [.7, .3];
  // A winning return is one the other, at `o` when it is struck, could not reach (rule 8.6.7).
  const wins = (f, o) => !f.fault && !f.path.some(e => e.t > f.wall.t && !(e.t >= f.dead) && e.p[1] < 2.25 && distance(o, e.p) < REACH + 3.9 * max(0, e.t - REACT));
  // Held up on the way to the ball, he would have met it at g.meet: was his shot a winner? The bot's is its usual one from there.
  const bested = (g, auto, aim) => {
    const m = g.could > 0 && g.meet;
    return !!m && (auto || m.pick) && wins(auto ? reply({ ...g, time: m.t, random: () => .5 }, m.p, m.edge) : playerShot(m.pick, m.p, aim, m.edge, power({ ...g, pick: m.pick })), m.o);
  };
  const misread = g => !(g.astray > ASTRAY[+g.yours]) ? 0 : g.could ? 1 : 2;
  const footed = (mine, wrong) => (mine ? 'W' : 'Bot w') + 'rong-footed' + (wrong > 1 ? ', no let ·|could not get there' : ', but|could still get there');
  // What makes a let and what a stroke, in one table. The three columns are the effort of the player in the way (rule 8.6.5):
  // moving clear, standing, moving into it. A stroke: he was nearer than `swing` m to the ball as it was struck, or than `line` m to
  // its straight way to the front wall (then no effort helps, rule 8.11.1), or had held the striker up for over `held` s. A let: a hold-up
  // of over `let` s that cost him the ball; and any swing stopped for the other player, who was within .95 m or in the way of an angled ball.
  // `doubt`: a clear run that ends this many metres short may still have got there, so it counts as one that did.
  // `effort`: m/s away from the ball and its line, over the last CLEARS s.
  const LAW = { swing: [.66, .72, .78], held: [.7, .5, .35], line: .45, let: .15, doubt: .1, effort: .5 }, CLEARS = .4;
  // The judge on court applies the same table to what he sees: each measurement with an error of this standard deviation (m, m, s, m, m/s),
  // never of more than two of them, so that a clear case is never called wrong. The same at every level.
  const EYE = { near: .08, line: .08, held: .04, spare: .06, effort: .2 };
  // Amber was under the game's guide, not your keys (`guided`): let off as if moving clear.
  const column = k => k.guided || k.effort > LAW.effort ? 0 : k.effort < -LAW.effort ? 2 : 1;
  const called = k => {
    // Held up over .3 s and then missed: a let at least, and a stroke for as long a hold-up as any other.
    if (k.miss) return k.miss.held > .3 && !k.wrong && k.held > LAW.held[column(k)] ? 'Stroke' : foiled(k.miss) && 'Let';
    if (k.swing) return k.win || k.near < LAW.swing[column(k)] || k.line < LAW.line ? 'Stroke' : 'Let';
    return k.spare > 0 && k.held > LAW.let && (k.win || !k.wrong && k.held > LAW.held[column(k)] ? 'Stroke' : 'Let');
  };
  // As [won, reason]. No let: the point as the ball left it (`base`).
  const judged = k => { const call = called(k); return call === 'Stroke' ? [k.mine, call] : call ? [false, call] : k.base; };
  // His errors come from where the match's own random stream stands, read and not drawn from: nothing after them shifts.
  function eye(g, k) {
    const at = g.peek ? g.peek() : .5, seen = { ...k };
    Object.keys(EYE).forEach((key, i) => {
      const [u, v] = [2 * i, 2 * i + 1].map(n => at * [977, 1511, 2711, 3109, 4001, 5227, 6311, 7489, 8221, 9341][n] % 1);
      seen[key] += EYE[key] * limit(sqrt(-2 * Math.log(1 - u)) * cos(TAU * v), -2, 2);
    });
    return seen;
  }
  // How fast the other player was getting out of the way, from the film: for a swing, off the ball and its line to the front wall
  // over the last CLEARS s; before one, off the striker's line to the ball while he was held up.
  function effort(s, { swing, mine }) {
    const all = s.film, end = all[all.length - 1].g, [a, b] = mine ? ['you', 'foe'] : ['foe', 'you'];
    let moved = 0, time = 0;
    all.forEach((q, i) => {
      const next = all[i + 1], dt = next && next.g.w - q.g.w;
      if (!(dt > 0) || !(swing ? q.g.w > end.w - CLEARS : q.g.shot === end.shot && next.g.shot === end.shot && next.g.blocked > q.g.blocked)) return;
      const line = swing ? [end.ball, swing.hits[0]?.p || [end.ball[0], 0, L]] : [q[a].p, q.g.target?.p || end.ball];
      moved += gap(next[b].p, ...line) - gap(q[b].p, ...line);
      time += dt;
    });
    // A twitch at the last moment is no effort.
    return moved / max(time, .15);
  }
  // What the referee saw, for the card, in two lines (rule 8). `mine`: you had the ball to play.
  const because = (k, call, bot) => {
    const { miss, mine, swing, held, near, far, wrong, dead, could, reason, win, line } = k, moved = !k.guided && k.effort > LAW.effort ? 1 : !k.guided && k.effort < -LAW.effort ? -1 : 0;
    const [me, it] = mine ? ['You', 'The bot'] : ['The bot', 'You'], My = me + (mine ? 'r' : '’s'), my = My.toLowerCase(), its = it.toLowerCase(), yes = call === 'Let', was = me + (mine ? ' were ' : ' was '), slow = was + 'held up for ', s = held.toFixed(2) + ' s';
    return miss && call !== 'Stroke' ? [it + (mine ? ' was ' : ' were ') + miss.apart.toFixed(2) + ' m away' + (miss.clear && miss.apart <= 1.1 ? ', clear of the ball' : '') + ':|' + me.toLowerCase() + ' had room to swing',
      it + (mine ? ' was ' : ' were ') + miss.apart.toFixed(2) + ' m away,|inside ' + my + ' swing',
      was + 'held up for ' + miss.held.toFixed(2) + ' s|and swung late'][foiled(miss)]
      : win && call === 'Stroke' ? it + (mine ? ' was' : ' were') + ' in the way|of a winning return'
      : yes && !swing && wrong ? me + ' went the wrong way first,|but could still get to the ball'
      : swing && moved && near >= LAW.swing[0] && near < LAW.swing[2] && yes === moved > 0 && !(line < LAW.line) ? it + (mine ? ' was ' : ' were ') + near.toFixed(2) + ' m away|' + (yes ? 'and moving clear: a let' : 'and moving into ' + my + ' swing')
      : swing && (yes ? near >= .95 : line < LAW.line && near >= LAW.swing[1]) ? My + ' shot would have hit ' + its + (yes ? ', but was|not going' : '|on its way') + ' straight to the front wall'
      : swing ? it + ' stood ' + near.toFixed(2) + ' m from the ball:|' + (yes ? my + ' swing was crowded, not prevented' : 'no room for ' + my + ' swing')
      : call === 'Stroke' && moved < 0 ? it + ' moved into ' + my + ' way|for ' + s
      : call === 'Stroke' ? it + ' did not clear for ' + s + ',|and ' + me.toLowerCase() + (miss ? ' swung late' : ' could have reached the ball')
      : yes && moved > 0 && held > LAW.held[2] ? slow + s + ',|but ' + its + (mine ? ' was' : ' were') + ' moving clear'
      : yes ? slow + s + '|and could have reached the ball'
      : k.spare > 0 && held > 0 && held <= LAW.let ? 'Held up for only ' + s + ':|too little to count'
      : dead ? 'The ball died in the nick:|no one could have returned it' : held < .005 ? 'Nothing held ' + me.toLowerCase() + ' up|on the way to the ball'
      : wrong > 1 ? me + ' went the wrong way first|and could not have got there' : could < 0 || far < 1.3 ? me + ' got to the ball all the same:|the hold-up did not cost it'
      // Never how far he ended from the ball: the hold-up itself may have put him there. Only what a clear run would have done.
      : k.spare < -8.5 ? me + (mine ? ' were' : ' was') + ' not going for the ball|when ' + its + (mine ? ' was' : ' were') + ' in the way' : k.spare < -7.5 ? 'Even with a clear run|the ball was out of ' + my + ' reach'
      : 'With a clear run ' + me.toLowerCase() + ' would still|have been ' + (LAW.doubt - k.spare).toFixed(1) + ' m short of the ball';
  };
  // Where a player is sent to go round another: 2 m along the tangent, on `side`, to a circle of r m about him.
  // Not to a point on it: `run` slows a player into the place he is sent to. Their bodies meet at .78 m.
  const skirt = (p, o, side, r) => {
    const x = o[0] - p[0], z = o[2] - p[2], c = hypot(x, z) || 1, turn = side * (c > r ? Math.asin(r / c) : TAU / 4);
    return [limit(p[0] + 2 * (x * cos(turn) - z * sin(turn)) / c, .3, W - .3), 0, limit(p[2] + 2 * (x * sin(turn) + z * cos(turn)) / c, .3, L - .3)];
  };
  // Held up for ROUND s, a chaser stops pushing and steps round the other player, WIDE m from him, and runs
  // straight on once his own line to his spot passes BESIDE m from him. The side is picked once a ball (g.round):
  // the shorter way, less LEAD s of the other player's own movement (the side he is leaving is the open one), and
  // never a side with no room between him and a wall. Nothing to go round when the other player is not on the
  // line, is behind, or stands on the spot itself: then the chaser runs straight, and is held up as before.
  const ROUND = .08, WIDE = .9, BESIDE = .85, LEAD = .4;
  function around(g, a, b, goal) {
    const p = a.p, o = b.p, x = goal[0] - p[0], z = goal[2] - p[2], d = hypot(x, z);
    if (!(g.blocked >= ROUND) || d < WIDE || (o[0] - p[0]) * x + (o[2] - p[2]) * z <= 0 || gap(o, p, goal) >= BESIDE || distance(o, goal) < WIDE) return goal;
    // Beside the other player, on either side of the chaser's line.
    const spot = side => [o[0] - side * WIDE * z / d, 0, o[2] + side * WIDE * x / d], shut = q => q[0] < .3 || q[0] > W - .3 || q[2] < .3 || q[2] > L - .3;
    if (!g.round) {
      const cost = side => { const q = spot(side); return shut(q) ? 99 : distance(p, q) + distance(q, goal) + LEAD * side * ((b.vx || 0) * -z + (b.vz || 0) * x) / d; };
      const left = cost(-1), right = cost(1);
      // No room on either side: he is cornered, and stays held up.
      if (min(left, right) > 98) return goal;
      g.round = left < right ? -1 : 1;
    }
    // The side he took has closed against a wall since: held up again.
    return shut(spot(g.round)) ? goal : skirt(p, o, g.round, WIDE);
  }
  // The player who has just hit gives the striker his way. If his own run to `spot` crosses the striker's line to
  // the ball and he would not be over it AHEAD m before the striker is there, he goes round behind the striker,
  // ASIDE m from him, instead of across his front. The side is the one that turns away from where the striker
  // is going, kept for that ball (g.aside). Standing on that line already, he steps off it the short way.
  const AHEAD = 1.2, ASIDE = 1.1;
  // On the line to a ball at the front he does not back off along it: he steps out sideways until he is LANE m clear, on the side that is
  // open and soonest reached, not across the front wall from the ball and not into a corner. The side is kept for that ball (g.yield).
  const LANE = 1.1;
  // For the bot only at a ball you meet up there: a kill may come well out from the front wall. Amber under the guide clears so for every ball.
  function stepOff(g, b, a, spot, to) {
    if (g.warmup) return spot;
    const f = g.shot, p = b.p, o = a.p;
    // Chosen again if the other player's line has moved: a later ball, or one off the back wall.
    if (g.yield?.f !== f || distance(g.yield.to, to) > .8) {
      const e = f.floor && !f.fault && (f.path.find(e => e.t >= f.floor.t && distance(o, e.p) < 1.2 + 4.5 * max(0, e.t - .3)) || f.floor);
      g.yield = { f, on: g.yours || e && e.p[2] > short + .5 || !!rail(f, to), to };
    }
    const x = to[0] - o[0], z = to[2] - o[2], d = hypot(x, z), s = rail(f, to), far = s && (o[0] - C) * s < -.01;
    if (!g.yield.on || g.time > f.dead || d < 1 || gap(p, o, to) > LANE || (p[0] - o[0]) * x + (p[2] - o[2]) * z < 0) return spot;
    const at = ((p[0] - o[0]) * z - (p[2] - o[2]) * x) / d;
    if (!g.yield.side) {
      const cost = side => {
        const go = LANE - side * at, q = [p[0] + side * go * z / d, 0, p[2] - side * go * x / d];
        return max(0, go) + .4 * distance(q, spot) + (blocks(q, to, .4) ? far ? .5 : 2 : 0) + (far && (q[0] - C) * s < 0 ? 2 : 0) + (q[0] < .35 || q[0] > W - .35 || q[2] > L - .5 ? 4 : 0);
      };
      g.yield.side = cost(-1) < cost(1) ? -1 : 1;
    }
    const side = g.yield.side, out = [limit(p[0] + 2 * side * z / d, .3, W - .3), 0, limit(p[2] - 2 * side * x / d, .3, L - .3)];
    // After straight length no farther in than .4 m short of the half-court line: his run carries him the rest.
    if (s && (out[0] - C) * s < .4) out[0] = C + .4 * s;
    if (s) out[2] = max(out[2], p[2] - .7);
    return between(spot, out, smooth(LANE, .7, side * at));
  }
  function giveway(g, b, a, spot, to) {
    if (g.warmup) return spot;
    const p = b.p, o = a.p, rx = spot[0] - p[0], rz = spot[2] - p[2], sx = to[0] - o[0], sz = to[2] - o[2], den = rx * sz - rz * sx, far = hypot(sx, sz);
    if (far < .5 || hypot(rx, rz) < .5 || abs(den) < 1e-6 || gap(p, o, to) < BESIDE) return spot;
    // Where the two lines cross: u of the way along his own, v along the striker's.
    const u = ((o[0] - p[0]) * sz - (o[2] - p[2]) * sx) / den, v = ((o[0] - p[0]) * rz - (o[2] - p[2]) * rx) / den;
    if (!(u > 0 && u < 1 && v > 0 && v < 1) || !g.aside && u * hypot(rx, rz) + AHEAD < v * far) return spot;
    if (!g.aside) {
      const turned = side => { const q = skirt(p, o, side, ASIDE); return (q[0] - p[0]) * sx + (q[2] - p[2]) * sz; };
      g.aside = turned(-1) < turned(1) ? -1 : 1;
    }
    return skirt(p, o, g.aside, ASIDE);
  }
  // Advance both players one step. The landing guide uses this same chase,
  // including clearance, tiring legs, volleys and the last step for a drop.
  function pursue(g, a, b, step, steer) {
    const f = g.shot, auto = g.yours, walked = [a.step, b.step];
    const deep = (auto ? g.scrape : g.pick === BACK) && rescue(f);
    a.glass = !!deep;
    const target = deep || g.target || f.path[f.path.length - 1];
    if (steer) {
      // His own steps stop where he will swing from: on the open side of a ball that will be met near a side wall, never on top of it or between it and the wall.
      const way = fore(target.p), off = auto || C - abs(target.p[0] - C) > 1.6 ? OFF : C - abs(stance(target.p, way)[0] - C);
      steer = [limit(steer[0], way < 0 ? off : OFF, W - (way > 0 ? off : OFF)), 0, steer[2]];
    }
    getUp(a, b.p, step);
    getUp(b, a.p, step);
    if ((auto ? g.sprung : g.armed) && g.leap && !a.dive && !f.fault && g.time >= g.leap.at + (auto && g.sprung - 1)) {
      const to = place(f, g.leap.t), d = distance(a.p, to) || 1, left = max(.05, g.leap.t - g.time);
      const speed = limit((d - 1.5) / left, 2.5, hypot(a.vx, a.vz) + leap(a)), rest = d - speed * left;
      a.dive = .001;
      a.fell = a.fumble = a.met = 0;
      a.way = [(to[0] - a.p[0]) / d, (to[2] - a.p[2]) / d, speed, to, rest > SPAN || g.leap.t > f.dead ? max(-.7, min(.5, rest - 2.15)) : limit(rest - 1.6, -.7, .5), mix(SLOW, 1, spent(a))];
      a.legs = max(0, a.legs - TOLL);
      a.way[6] = mix(BRISK, STIFF, strain(g, a)) * (auto ? SORE : 1);
      if (auto) { g.sprung = 0; g.plunged = (g.plunged || 0) + 1; }
      else { g.armed = false; g.dives = (g.dives || 0) + 1; }
    }
    const air = leaping(a), p = g.ball, at = target.t + (deep ? -.03 : auto ? 0 : .055);
    // A shot key commits the feet to the interception, never the ball.
    // No cursor test: a ball within the racket span is playable.
    const volley = !auto && !deep && g.pick && !f.fault && !holds(g, f) && volleyAt(f, g.time, p, a.p);
    const aim = g.time > at || volley ? p : target.p;
    const ready = auto || g.pick;
    // Your feet need a moment to read the bot's shot, as the bot's do
    // yours. A key pressed early, or before the bot swings, gains nothing
    // on one pressed in that moment.
    const chase = auto || g.pick && g.time > (g.react || REACT);
    const goal = g.time > f.dead ? a.p : chase || !auto && !steer && g.whiff?.f === f && g.whiff.on ? stance(aim, fore(aim), deep) : g.warmup && !steer ? corner2(g, !g.yours) : steer || (!g.own && gap(b.p, a.p, T) > .85 && f.name !== 'Serve' ? T : a.p);
    const contact = g.preview?.contact;
    a.next = ready ? max(0, (contact?.t ?? at) - g.time) : 9;
    // A racket that cannot reach the ball is seen to stop short of it.
    // You are known to miss when no contact is foreseen, the bot by g.lost.
    const far = distance(a.p, aim), tip = max(.4, min(REACH - .1, far - ((auto ? g.lost?.miss : !contact) ? .5 : 0)));
    a.aim = contact?.p || air && a.way[3] || (far > tip ? between(a.p, aim, tip / far).map((n, i) => i === 1 ? max(.06, aim[1]) : n) : aim);
    if (g.time > .045) {
      // If a volley gets past the opponent, clear the deeper contact.
      const meeting = auto && g.time > at ? place(f, g.time + .32) : target.p;
      if (auto && g.time > at && g.time - step <= at) g.clear = clearSpot(b.p, a.p, place(f, at + .55));
      let recovery = recover(g, a, b, meeting);
      const calm = recovery;
      // Your own steering comes first wherever it leaves the bot its way to the ball: the whole
      // step, else the part of it along one wall, else the spot amber stands on. Only when
      // standing still is itself in the way does the guide move amber clear.
      if (auto && (steer || g.own)) {
        const clear = q => q && gap(q, a.p, meeting) > 1 && !blocks(q, meeting, .5), p = b.p;
        recovery = [steer, steer && [steer[0], 0, p[2]], steer && [p[0], 0, steer[2]], p].find(clear) || recovery;
      }
      else if (!b.dive) recovery = stepOff(g, b, a, giveway(g, b, a, recovery, g.time > f.dead ? a.p : stance(aim, fore(aim), deep)), stance(aim, fore(aim), deep));
      run(b, recovery, a.p, (auto ? 5.7 : 4.9) * spring(b) * (f.name === BACK ? mix(.3, 1, smooth(.5, 1.4, g.time)) : f.name === 'Serve' && recovery === calm ? TREK / 5.3 : 1), step);
    }
    if (!auto || g.time > g.delay) {
      const from = distance(a.p, target.p), leg = (auto ? g.speed : chase ? dash(g) * (deep ? HASTE : 1) : 5.7) * pace(a), quick = leg * spring(a);
      const via = chase && !a.dive ? around(g, a, b, goal) : goal, start = { ...a };
      const free = a.dive && a.dive < AIR ? glide(a, b.p, a.way[2], step) : run(a, via, b.p, quick, step);
      // Set: within a step of where he will hit it from.
      if (g.time < at) a.hand = distance(a.p, stance(aim, fore(aim), deep)) < .9 ? (a.hand || 0) + step : 0;
      // The time the other player has cost the chaser on this shot. It is kept until the
      // next hit: a way that opens again does not give the lost time back.
      if ((ready || steer) && !free && distance(a.p, goal) > .35) {
        g.blocked += step;
      }
      else if (via !== goal) g.blocked += step * (1 - max(0, ((via[0] - a.p[0]) * (goal[0] - a.p[0]) + (via[2] - a.p[2]) * (goal[2] - a.p[2])) / (distance(a.p, via) * distance(a.p, goal) || 1)));
      // The same chase with nobody in the way, from where his way was first bent: could he have reached the ball?
      // 1: yes. -1: he did get there, so the hold-up did not cost him the ball (rule 8.6.4). Not going for it is no let (8.8.1):
      // your shot key says that you are, and so do the keys that steer you to the ball while you are held up (g.went): the copy then runs to it.
      const bent = (ready || steer) && distance(start.p, b.p) < 1.3 && (start.p[0] - b.p[0]) * (goal[0] - start.p[0]) + (start.p[2] - b.p[2]) * (goal[2] - start.p[2]) < 0;
      const keen = !chase && steer && (steer[0] - a.p[0]) * (target.p[0] - a.p[0]) + (steer[2] - a.p[2]) * (target.p[2] - a.p[2]) > 0;
      if (g.blocked && (ready || keen)) g.went = 1;
      const room = q => (ready || g.went) && g.time >= at && g.time < f.end && !(g.time >= f.dead) && p[1] < 2.25 ? (deep ? BEHIND : auto ? 1.31 : reachAt(f, g.time)) - distance(q.p, p) : -9, got = q => room(q) > 0;
      if (g.blocked || g.free || bent) {
        run(g.free = { ...g.free || start }, chase ? goal : keen && g.went ? stance(aim, fore(aim), deep) : g.free ? [g.free.p[0] + goal[0] - a.p[0], 0, g.free.p[2] + goal[2] - a.p[2]] : goal, [99, 0, 99], leg, step);
        const known = g.could;
        g.spare = max(g.spare, g.went ? -8 : -9, room(g.free) + LAW.doubt);
        g.could = got(a) ? -1 : known || +(g.spare > 0);
        if (!known && g.could > 0) g.meet = { t: g.time, p: [...p], pick: g.pick, edge: stretch(g.free, p), o: [...b.p] };
      }
      // Only the start of the chase: not once he is half a metre nearer, beside the ball, or held up.
      if (!g.blocked && g.off > -.5 && from > REACH) g.astray = max(g.astray, g.off += distance(a.p, target.p) - from);
    }
    tire(a, walked[0], step);
    tire(b, walked[1], step);
    const span = distance(a.p, p);
    // An armed ball waits for the dive, and nobody plays a shot off the floor.
    if ((auto ? g.sprung : g.armed) || a.dive && (air ? a.fumble || g.time < (g.leap?.t ?? 0) - .006 : spring(a) < .6)) return;
    // The arm is still coming back from a swing that missed.
    const missed = g.whiff?.f === f;
    if (missed && g.time < g.whiff.back) return;
    if (!missed && !f.fault && !air && (auto ? g.duff && g.time >= at && span < 1.31 : g.pick && g.cut && snug(f, g.time, p, a.p))) return 'air';
    // Plant for a controlled shot when possible, but allow a full
    // stretch to rescue the ball before the second bounce.
    if (deep && (p[2] > 1 || p[1] > 1.5)) return;
    if (!deep && !air && p[2] < .4 && g.time > f.floor?.t && g.time < emerges(f)) return;
    if (!ready || f.fault || g.time >= f.dead || (g.time < at && !volley && !(auto && air)) || p[1] > 2.25 || p[2] > L - .42 || span > (deep ? BEHIND : air ? SPAN : auto ? 1.31 : reachAt(f, g.time))) return;
    // If there is time, take a final step instead of clipping a soft
    // shot into the tin at the very edge of the swing.
    if (!auto && !air && (g.pick === 'Drop' || g.pick === 'Kill') && span > 1.29
        && g.time < at + .19 && f.end - g.time > .12) return;
    // Cramped, with the ball still there in a moment: he steps off it first and has room to swing.
    if (!volley && !air && !deep && crowded(a.p, p) > .1 && f.end - g.time > .25 && distance(a.p, place(f, g.time + .06)) < 1.05) return;
    return volley ? 'volley' : 'bounce';
  }

  function intercept(g) {
    const f = g.shot, sim = { ...g }, [a, b] = (g.yours ? [g.foe, g.you] : [g.you, g.foe]).map(o => ({ ...o }));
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
      const hit = pursue(sim, a, b, step);
      // Only the drawing asks to see a miss coming (`see`). To everyone else that ball is met later.
      if (hit === 'air' && g.see) return { p: beside(p), t: sim.time, edge: 0, air: 1 };
      if (hit && hit !== 'air') return { p: gauge(g, p, sim.time, a), t: sim.time, edge: stretch(a, p) };
    }
  }
  function forecast(g, aim, key) {
    // An aim or power change alters the launch, not the approach.
    const old = g.preview, pick = g.pick;
    const contact = old?.pick === pick && g.time < old.retry ? old.contact : intercept({ ...g, see: 1 });
    const at = contact?.t ?? g.shot.end;
    const retry = at - g.time > .18 ? at - .16 : min(at, g.time + .05);
    const shot = contact && playerShot(pick, contact.p, aim, contact.edge, power(g));
    // Try the same swing badly over-hit, then worse. If one goes out, the
    // choice is a risk, and paint() glows the line it would break.
    const q = power(g), p = contact?.p;
    const risk = p && [.83, .9].map(n => playerShot(pick, p, aim, contact.edge, q, slip({ ...g, random: () => n }, pick, p, contact.edge, q, g.you.legs, diving(g) ? SAFE : 1, q - .4)[0])).find(w => w.fault === 'Out');
    return { key, pick, aim, contact, retry, risk, name: shot?.name || pick, landing: !contact?.air && !shot?.fault && shot?.floor?.p };
  }

  // The coach reads the ball and the bot, and names the percentage shot.
  // Returns the keys to light and a line to show. Club level only.
  function advise(g) {
    const f = g.shot, b = f.floor?.p;
    if (!b || f.fault) return null;
    const way = escape(g);
    if (way) return way === BACK ? ['O', 'No room to swing. Use the back wall'] : ['U', 'No room to swing. Boast it'];
    if (g.easy) return ['KJ', 'Loose. Let it come off the back wall'];
    if (g.late) return ['JL', 'Tight. Wait for the rebound, then J or L'];
    if (g.snug && !g.dying) return ['U', 'Tight. Boast it after the bounce'];
    if (g.hug) return ['J', 'Tight. J sends it back down the wall'];
    if (g.dying) return ['U', 'Dying in the corner. Boast it'];
    if (f.name === 'Serve') return ['L', 'Lob the return over the server'];
    if (g.foe.dive) return [b[2] > 3.4 ? 'IJ' : 'KJ', 'Bot is down. Hit away from it'];
    const bot = g.foe.p[2], rush = distance(g.you.p, b) / max(.3, f.floor.t);
    if (g.you.legs < .4 && rush > 2.6) return ['L', 'Legs are going. Lob to recover'];
    // Said only when the chase, run ahead from here, ends in a full lunge.
    if (rush > 3.4 && (intercept({ ...g, pick: 'Lob' })?.edge ?? 1) > .8) return ['L', 'At full stretch. Lob to buy time'];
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
      const miss = slipped(g);
      if (miss) return miss === g.flub ? 'A shorter dive misses less often' : /volley/.test(miss.why[0]) ? 'No room for the racket. Take it later' : 'The boast misses half as often there. Tap U';
      if (!g.pick) return 'Tap J once when the bot hits. Your feet follow';
      if (!g.you.dive && distance(g.you.p, g.ball) < REACH + 1.2) return 'Just short. Space dives for those';
      if (g.at > .6) return 'Pick sooner. You can change before contact';
      if (g.soft > 1 || g.habit > 1) return 'The bot reads repeats. Vary your length';
      return 'Recover to the T. Release the move keys';
    }
    if (reason === 'Stroke') return 'Clear the bot’s swing. Let go of the move keys';
    if (g.shot.name === 'Serve') return 'J serves safely to length';
    if (g.shot.frame > 1) return 'No room to swing there. ' + (g.shot.frame > 2 ? 'O hits the back wall' : 'U boasts it out');
    if (g.shot.frame) return 'Too hard to volley. Let it reach the back';
    if (g.shot.name === BACK && (reason === 'Out' || reason === 'Tin' || reason === 'Down')) return g.swung?.[1] > .5 ? 'Tap O. A full swing strays' : 'Off the back wall it is a rescue. Get there sooner';
    if (reason === 'Out') return g.shot.name === 'Lob' ? 'Try a lower shot. J drives deep' : 'Too far away for full power. Tap it';
    const name = g.shot.name, [, y, z] = g.shot.path[0].p, hard = g.swung?.[1] >= 2 / 3;
    if (g.edge > .5) return 'Too stretched to go low. L buys time';
    if (name === 'Kill') return z < short ? 'Too deep to kill. J drives it back' : y < .5 ? 'That ball sat too low to kill. Drive it with J'
      : hard ? 'Too much power. Tap the kill' : 'Right idea, a touch low. Kill a higher ball';
    if (name === 'Drop') return z < short ? 'Drop from nearer the front' : 'Right idea, a touch low';
    return hard ? 'Too much power. Tap it' : name === 'Boast' ? z < 2.2 ? 'Right shot, hard ball. Get there sooner' : 'A boast has little room. J is safer' : 'A touch low. Take the ball higher';
  }

  // One point from the game: 1 for you, -1 for the bot, 2 when level at ten or more.
  const brink = g => g.over || max(g.points, g.bot) < 10 ? 0 : g.points > g.bot ? 1 : g.points < g.bot ? -1 : 2;
  const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Low graphics: no sway of the hall or of a replay's camera, and fewer pixels. Of the drawing only: calm() has a say in the match's own clock.
  const steady = () => calm() || SITE.low, dots = () => min(SITE.low ? 1.25 : 2, devicePixelRatio || 1);
  // The end of a match, in seconds from its last point (`g.done`: how long the bot's own review of that point is waited for).
  // finalCue() is a change of the light between two of its moments. With reduced motion it is a cut.
  const finalBeat = g => g.w - g.pause + (g.lag || 0) - g.done;
  const finalCue = (g, a, b) => g.calm ? +(finalBeat(g) >= a) : smooth(a, b, finalBeat(g));
  const isFinal = g => g.over && g.done !== undefined;
  // How a point ended, for the wall: the shot by name, what was special about
  // it, and `thrill`, 0 to 1: a long rally, a game ball and a good shot are
  // each worth more. The hold, the pulse and the lettering all follow it.
  function prize(s, g, won, reason) {
    const f = g.shot, n = g.rally, clean = reason === 'Two bounces', fair = clean || reason !== 'Let' && reason !== 'Stroke';
    const at = g.ball, loser = won ? g.foe : g.you, last = f.hits[g.impact - 1];
    // How much farther you had to reach. Under .4 m it was close.
    const short = clean && !won && g.pick && !(g.time >= f.dead) ? distance(loser.p, at) - REACH + .1 : 9;
    const passed = /Drive|Cross/.test(f.name) && loser.p[2] - at[2] > 1.2;
    const name = f.name === 'Crosscourt' ? 'Cross' : f.name;
    const gift = clean && won && erred(g), skill = !fair || n < 2 ? '' : clean && f.nick === 'full' ? 'Nick'
      : clean && g.wrong ? 'Wrong-footed'
      : !won ? '' : !clean ? g.edge > .45 ? 'Forced error' : ''
      : g.edge > .6 ? 'At full stretch' : g.air && f.path[0].p[1] > .95 ? 'On the volley' : g.swung?.[1] >= 2 / 3 && !/Drop|Lob/.test(f.name) ? 'Full power' : '';
    const long = n < 12 ? '' : skill && !gift ? n + ' shots' : n > g.best ? 'Longest rally yet · ' + n : n + '-shot rally';
    const thrill = clamp(.054 * (n - 3) + (brink(g) ? .4 : 0) + (won && clean ? .1 : 0) + (skill ? .12 : 0));
    const mine = won ? g.points : g.bot, theirs = won ? g.bot : g.points, over = mine > 9 && mine > theirs;
    const cell = reason !== 'Let' && !over && !calm() && s.tag.querySelector('small').children?.[won ? 0 : 2];
    g.prize = {
      word: (!clean ? reason : gift ? 'Bot missed' : !won && slipped(g) ? 'Missed' : short < .4 ? 'So close' : n < 2 ? 'Ace' : skill === 'Nick' ? won ? skill : 'Bot’s nick' : passed ? 'Passed' : won ? name + ' winner' : 'Bot’s ' + name).toUpperCase(),
      tag: [skill === 'Nick' || gift ? '' : skill, long].filter(Boolean).join(' · '), thrill: skill === 'Nick' ? max(thrill, .7) : thrill, short, at, flat: last?.axis === 1, fair,
      box: cell && cell.getBoundingClientRect?.()
    };
    g.freeze = reason === 'Let' || calm() ? 0 : .08 + (won ? .14 : .06) * thrill;
    g.lag = 0;
    g.tap = g.bob = g.wind = g.wound = g.cock = 0;
    g.still = calm();
    // What the two do about it: [the winner, the loser, who won, was the ball not reached].
    // The fist is for a rally of 14 or more, a dive that won the point, and the game.
    const react = BODY.reactions && !g.still && reason !== 'Let';
    g.mood = [react && (n > 13 || won && g.got || over) && 'pump', react && fair && (reason === 'Tin' ? 'strings' : n > 4 && 'droop'), won, clean];
    // The number itself changes when the +1 lands on it.
    g.due = g.prize.box ? won ? 1 : -1 : 0;
  }
  // GAME BALL or MATCH BALL, under the score. Its words and colour stay while it slides back.
  function tab(g, small) {
    const lead = brink(g) % 2;
    if (lead && small.dataset) Object.assign(small.dataset, { ball: (g.games[+(lead < 0)] === g.to - 1 ? 'Match' : 'Game') + ' ball', of: lead > 0 ? 'you' : 'bot' });
    small.classList?.toggle('ball', !!lead);
  }
  function land(s, g) {
    const won = g.due > 0, small = s.tag.querySelector('small'), cell = small.children[won ? 0 : 2];
    g.due = 0;
    tab(g, small);
    cell.innerHTML = (won ? 'You ' : 'Bot ') + '<i>' + (won ? g.points : g.bot) + '</i>';
    cell.lastChild.animate([{ transform: 'none' }, { transform: 'scale(' + (1.4 + .4 * g.prize.thrill) + ')', textShadow: '0 0 16px currentColor', offset: .3 }, { transform: 'none' }], 420);
    s.audio?.land?.(won, g.prize.thrill);
  }

  // Stable totals and a separate call. No layout reads during a rally.
  const levels = ['Club', 'Competitive', 'Pro', 'Champion'];

  // Personal bests: the longest rally, the fastest good shot, and the best
  // result at each level as [you, bot]. They are kept in this browser under
  // one key. Without storage they last until the page is reloaded.
  const BEST = 'squash.best';
  let best, bestOf = 3;
  function bests() {
    try {
      const o = JSON.parse(localStorage.getItem(BEST));
      if (o) best = { rally: +o.rally || 0, speed: +o.speed || 0,
        score: levels.map((_, i) => o.score?.[i]?.length === 2 && o.score[i].every(Number.isFinite) ? o.score[i] : null) };
    } catch {}
    return best ||= { rally: 0, speed: 0, score: levels.map(() => null) };
  }
  const margin = r => r[0] - r[1];
  // Close the game: count it towards the match and keep what it beat.
  function settle(s, g) {
    const old = bests(), level = s.level || 0, result = [g.points, g.bot], was = old.score[level];
    g.games = g.games.map((n, i) => n + (i === +(g.bot > g.points)));
    g.log = [...g.log, { you: g.points, bot: g.bot, secs: Math.round(g.w) }];
    s.match = { level: s.level, games: g.games, to: g.to, log: g.log };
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
    g.clean = g.called?.[0] === 'Two bounces';
    g.final = g.called;
    g.called = false;
    g.server = null;
    g.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    g.done = max(...g.games) < g.to ? undefined : s.claim ? 1.25 : 0;
    if (isFinal(g) && !g.calm) g.freeze = .25;
    // The hold on the last point (g.freeze) comes out of the wait for the card.
    g.stay = (isFinal(g) ? (won ? 4.8 : 4.6) + g.done : won ? 2.8 : 2.3) - .86 * (g.freeze || 0);
    // A game lost on a call you can still have reviewed: the card gives you time to ask.
    if (!won && s.case && g.reviews[0]) g.stay += s.case.wait = .5;
    // A win for the bot is a small one.
    act(g.you, won ? 'cheer' : 'knees', g);
    act(g.foe, won ? 'knees' : 'pump', g);
  }

  // The break between two games at Pro and above, as television cuts it, in seconds: the players ease into a relaxed stand (EASE),
  // dissolve (FADE), and the court stands empty (EMPTY) before they dissolve in at their places for the next game.
  const EASE = .4, FADE = .5, EMPTY = 1.4;
  const grand = s => s.level > 1 || !!s.duo, rests = (s, g) => g.over && !isFinal(g) && grand(s);
  // Out of the picture, then the empty court, and by itself the next game (s.out, read by fresh() and played by arrive()).
  // Skipped, the players are in their places and the count runs. `g.seen` is how much of the players shows.
  function leave(s, g, dt) {
    if (!(g.out >= 0)) {
      g.out = 0;
      s.out = s.duo ? '' : 'count';
      if (!s.duo && s.status) s.status.textContent += '. The next game follows. J starts it now, T shows the statistics.';
    }
    g.out += dt;
    g.dusk = smooth(EASE, EASE + .8, g.out);
    g.seen = 1 - smooth(EASE, EASE + FADE, g.out);
    g.table ||= g.out > EASE;
    if (g.card && !g.seen) return;
    s.wake();
    // For two the card waits for the host. Nobody at the window: the card waits too.
    if (g.card || g.out < EASE + FADE + (s.duo ? .8 : EMPTY)) return;
    if (s.duo || !s.away) s.out = 'cut';
    if (s.duo || s.away || !s.restart) return s.finale();
    // Once this frame is drawn.
    Promise.resolve().then(() => s.game === g && s.restart?.());
  }
  // The next game as it is drawn until it is ready: `s.enter` is { seen, ready: what is left of the count, or 0 without one }.
  // The match itself stands as it does before any first serve (g) and none of this touches it.
  function arrive(s, g, t) {
    const E = s.enter, dt = E.at === undefined ? 0 : limit((t - E.at) / 1000, 0, .08);
    E.at = t;
    E.seen = min(1, E.seen + dt / FADE);
    // The table goes once they are half in.
    if (s.bar && E.seen >= .5) clear(s);
    if (g.shot || !s.waiting || (E.ready ? (E.ready -= dt) <= 0 : E.seen === 1)) { s.enter = null; return g; }
    s.wake?.();
    const seen = smooth(0, 1, E.seen);
    return { ...g, ready: E.ready, seen, dusk: 1 - seen, gone: max(g.gone, 1 - seen) };
  }
  const onCourt = (s, t) => { const g = game(s, t); return s.enter ? arrive(s, g, t) : g; };
  // The score table slides away as they come in. After a card or a skip it is cut.
  function clear(s) {
    const bar = s.bar;
    s.bar = undefined;
    s.hint = s.hint?.remove();
    if (bar?.animate && s.enter && !s.enter.ready && !calm()) bar.animate([{}, { opacity: 0, translate: '0 24px' }], 240).onfinish = () => bar.remove();
    else bar?.remove();
  }

  // After the last point the winner walks to the T and the loser stays where
  // the ball beat them. At the end of a match they dissolve, and MEET s after it (g.clasp) are at the T, shaking hands. Then the card.
  const MEET = 2.5, FAINT = .3;
  function ending(s, g, dt) {
    const t = g.w - g.pause, won = g.points > g.bot, [a, b] = won ? [g.you, g.foe] : [g.foe, g.you];
    if (g.table && !g.card && !s.duo && !s.hint) {
      s.help?.insertAdjacentHTML?.('afterend', '<div class="court-skip"><button type="button" data-break="1"><kbd>T</kbd>Stats</button><button type="button" data-break=""><kbd>J</kbd>Next game</button></div>');
      s.hint = s.help?.nextSibling;
    }
    if ((isFinal(g) ? finalBeat(g) >= 2.4 : rests(s, g) ? g.card || g.table : t >= .4) && !s.bar) {
      s.help?.insertAdjacentHTML?.('afterend', scoreBar(g));
      s.bar = s.help?.nextSibling;
    }
    if (t >= g.stay && rests(s, g)) return leave(s, g, dt);
    if (g.card) {
      // Behind the numbers of a card the players are faint.
      if (!((g.seen ??= 1) > FAINT)) return;
      g.seen = g.calm ? FAINT : max(FAINT, g.seen - 1.8 * dt);
      return s.wake();
    }
    if (t >= g.stay) {
      s.wake(); if (isFinal(g)) g.seen = 1; return s.finale(); }
    if (isFinal(g)) {
      const u = finalBeat(g);
      g.seen = g.calm ? 1 : u < MEET ? 1 - smooth(MEET - .3, MEET, u) : smooth(MEET + .05, MEET + .35, u);
      if (u >= MEET && !g.clasp) {
        // Each on the side he was on, and nothing left of the pose he had.
        const way = g.you.p[0] < g.foe.p[0] ? -1 : 1;
        [g.you, g.foe].forEach((o, i) => {
          Object.assign(o, { p: [C + (i ? -way : way) * .4, 0, short], vx: 0, vz: 0, dive: 0 });
          for (const key of ['feet', 'pose', 'facing', 'about', 'up', 'low', 'set', 'idle', 'lifted', 'sunk', 'tread', 'sole', 'slip']) delete o[key];
        });
        g.mood = 0;
        g.clasp = g.w;
      }
      if (g.clasp) return s.wake();
    }
    g.gone = max(g.gone, smooth(.3, .7, t));
    getUp(a, b.p, dt);
    getUp(b, a.p, dt);
    run(b, b.p, a.p, 2, dt);
    // Someone else on the T: stop a step to the side of them, on the side you are on.
    if (t > .15) run(a, distance(b.p, T) > 1.1 ? T : [b.p[0] + (a.p[0] < b.p[0] ? -1.25 : 1.25), 0, short], b.p, 2.8, dt);
    s.wake();
  }

  // The wall says GAME and the score in the winner's colour, and why the last
  // ball was won. The game that settles the match says MATCH alone, then the games.
  // A win sends light out along the court lines, twice. A loss dims them.
  function verdict(P, g, v, walls) {
    const done = isFinal(g), t = done ? finalBeat(g) : g.w - g.pause, won = g.points > g.bot, colour = won ? YOURS : THEIRS;
    const out = 1 - smooth(g.stay - .25, g.stay, g.w - g.pause), [x, top] = P(C, front, L), foot = P(C, service, L)[1], wide = 2 * (P(W, 0, L)[0] - x);
    const zoom = c.getTransform().a / dots();
    c.save();
    c.globalAlpha = 1;
    if (done || !won) {
      const dim = ink(navy, v * (done ? .55 * finalCue(g, 0, .2) * (1 - (won ? 1 : .6) * finalCue(g, .9, 1.6)) : .45 * smooth(.1, .9, t)));
      fill(walls, dim);
      line([...walls, walls[0]], dim, 5 / zoom);
    }
    // From the front wall, or at the end of a match from the winner's feet, in a pool of light.
    const feet = (won ? g.you : g.foe).p, [mx, my] = done ? P(feet[0], 0, feet[2]) : P(C, service, L), reach = max(...[P(0, 0, 0), P(W, 0, 0), P(0, front, L)].map(p => hypot(p[0] - mx, p[1] - my)));
    if (done) glow([mx, my], 1.5 * P.scale(feet[2]), .5 * P.scale(feet[2]), HOT, .3 * v * finalCue(g, .9, 1.6));
    for (const at of won && !g.calm ? done ? [.9, 1.45] : [.25, .8] : []) {
      const u = (t - at) / .85;
      if (u <= 0 || u >= 1) continue;
      const r = reach * 1.15 * u, w = reach * .3, light = c.createRadialGradient(mx, my, max(0, r - w), mx, my, r + w * .4);
      light.addColorStop(0, ink(YOURS, 0));
      light.addColorStop(.7, ink(YOURS, .95 * v * (1 - u * u)));
      light.addColorStop(1, ink(YOURS, 0));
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
      const u = g.calm ? +(t > at) : done ? 1 - (1 - clamp((t - at) / .22)) ** 3 : smooth(at, at + .16, t), more = done ? .12 : .16;
      if (!u) return;
      c.save();
      c.globalAlpha = v * u * out * a;
      c.translate(x, y);
      c.scale(1 + more - more * u, 1 + more - more * u);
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
    const big = (done ? .25 : .27) * wide * k, small = (done ? .15 : .115) * wide * k, y = top + small * (done ? 1.15 : 1.35);
    if (won) glow([x, y + big * .4], wide * .62, big * 1.5, YOURS, .2 * v * out * (done ? finalCue(g, 1.3, 1.7) : smooth(.2, .6, t)));
    say(done ? 'MATCH' : 'GAME' + (won ? ' TO YOU' : ' TO BOT'), y, small, done ? .45 : .12, 1, done ? HOT : colour);
    say(done ? pair(...g.games) : score, y + big * .93, big, done ? 1.3 : won ? .42 : .3);
    // Too small to read in a narrow window, where the line below the court has it.
    const plain = max(12.5 / zoom, .046 * wide);
    const why = done ? '' : g.why.replace('|', ' ');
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
    const f = g.shot, last = won && g.clean && 'Your ' + f.name.toLowerCase() + (f.dead ? ' into the nick' : g.rally < 12 && /Drive|Cross|Kill/.test(f.name) ? ' at ' + f.kmh + ' km/h' : '')
      + ' finished ' + (g.rally > 11 ? 'a ' + g.rally + '-shot rally.' : 'it.');
    const lead = max(...g.games) >= g.to ? 'Last game ' + max(g.points, g.bot) + '–' + min(g.points, g.bot) + '.' : won
      ? g.down > 3 ? 'You were ' + g.down + ' down and won it.' : g.bot > 9 ? 'Ten all, and you held on.' : g.bot < 4 ? g.bot ? 'The bot took only ' + count(g.bot, 'point').toLowerCase() + '.' : 'The bot never scored.'
        : g.past.rally && g.best > g.past.rally ? 'Your longest rally yet: ' + g.best + ' shots.' : ''
      : gap < 5 ? count(gap, 'point') + ' short.' : g.up > 3 ? 'You led by ' + g.up + '.' : g.stat[1] > 5 ? 'The bot hit ' + g.stat[1] + ' winners.' : '';
    const rest = won ? last || shot || (gifts > 3 ? 'The bot missed ' + gifts + '. You made it play.' : '') : lost > 3 || lost > wins ? miss || shot : shot || miss;
    const held = Math.round(100 * g.centre / (g.played || 1));
    // A line too long for the card breaks between the sentences.
    return '<span>' + [lead, rest || 'You held the T for ' + held + '% of the play.'].filter(Boolean).join('</span> <span>') + '</span>';
  }
  // The bar between games, with room for five.
  function scoreBar(g) {
    const mins = g.log.map(e => max(1, Math.round(e.secs / 60))), cell = (n, up) => up ? '<b>' + n + '</b>' : '<i>' + n + '</i>', [mine, its] = g.games;
    const row = (name, won, lost, me, it) => '<span>' + name + '</span>' + cell(won, won >= lost) + '<i></i>' + g.log.map(e => cell(e[me], e[me] > e[it])).join('');
    return '<div class="court-bar" aria-hidden="true"><p>Mono Squash · Best of ' + (g.to > 2 ? 'five' : 'three') + '</p><svg viewBox="-32 -32 64 64"><rect x="-30" y="-30" width="60" height="60" rx="13"/><path d="M-17 18V-16L0 5 17-16V18"/><circle cy="-12.5" r="5"/></svg><div><em>'
      + (max(mine, its) < g.to ? 'Game ' + (mine + its) : 'Match') + '</em>' + [mins.reduce((a, b) => a + b, 0), ...mins].map(n => '<em>' + n + '′</em>').join('').replace('</em>', '</em><i></i>')
      + row('You', mine, its, 'you', 'bot') + row('Bot <small>[' + levels[g.level] + ']</small>', its, mine, 'bot', 'you') + '</div></div>';
  }
  // The first line of the card of a match that is over: who won it. The headline that is only read out says the same.
  const victor = g => max(...g.games) < g.to ? '' : '<p class="court-won' + (g.points > g.bot ? '" aria-hidden="true">You' : ' lost" aria-hidden="true">Bot') + ' won ' + max(...g.games) + '–' + min(...g.games) + '</p>';
  // Everything above the tables.
  function hook(g) {
    const won = g.points > g.bot, { past: was, bests: now, level } = g, name = levels[level], [mine, its] = g.games, gap = abs(g.points - g.bot);
    const score = (a, b) => max(a, b) + '–' + min(a, b), record = was.score[level];
    const mark = (label, value, unit, old, note) => '<div>' + label + '<b>' + value + '<i>' + unit + '</i></b><small' + (old && value > old ? ' class="best">New best, was ' + old
      : '>' + (note || (!old ? '' : value === old ? 'Equals your best' : 'Best ' + old))) + '</small></div>';
    // The third mark compares results at this level: your widest win, or until there is one, your closest loss.
    const beat = record && margin(record) > 0, first = 'First game at ' + name;
    const result = won ? mark('Won by', gap, '', beat && margin(record), beat ? '' : record ? 'First win at ' + name : first)
      : mark('Lost by', gap, '', 0, !record ? first : beat ? 'Best win by ' + margin(record) : gap < -margin(record) ? 'Closest yet' : 'Closest ' + record.join('–'));
    const up = won && mine >= g.to && level < 3 ? level + 1 : 0;
    // What is next: a first win at this level, then at the one above. The button to step up says it by itself.
    const aim = levels.findIndex((_, i) => i >= level && !(now.score[i]?.[0] > now.score[i]?.[1])), goal = max(mine, its) >= g.to && !up && aim >= 0;
    return '<div class="court-top"><strong' + (won ? '>You win ' : ' class="lost">Bot wins ') + (max(mine, its) >= g.to ? 'the match ' + score(mine, its) : score(g.points, g.bot)) + '</strong>'
      + '<span class="court-match">Best of ' + (g.to > 2 ? 'five' : 'three')  + '<span class="sr-only">' + mine + ' to ' + its + '</span></span></div>'
      + victor(g) + '<p class="court-story">' + story(g) + '</p>'
      + '<div class="court-marks">' + mark('Longest rally', g.best, '', was.rally) + mark('Fastest shot', g.top, ' km/h', was.speed) + result + '</div>'
      + '<div class="court-go">' + (up ? '<button type="button" class="court-play" data-up="' + up + '">Step up to ' + levels[up] + '</button>' : '') + (goal || up > 2 ? '<span class="court-goal">' + (goal ? 'Next: win at ' + levels[aim] : 'Champion is very hard: expect to lose') + '</span>' : '') + '</div>';
  }
  function say(s, text, decision = false) {
    if (s.demo) return;
    if (s.touch) text = s.touch.words(text);
    const tag = s.tag, small = tag.querySelector('small'), g = s.game;
    tag.classList.add('is-playing');
    if (!g.over) s.enter && !s.enter.ready && s.enter.seen < .5 ? s.hint = s.hint?.remove() : clear(s);
    if (!small.firstElementChild) small.innerHTML = '<span class="court-score"></span><span class="court-rally"></span><span class="court-bot"></span><span class="court-pace"></span><span class="court-legs"><i></i><i></i></span><span class="court-left"></span>';
    g.bars = small.children[4]?.children;
    const stats = ['You ' + g.points, 'Rally ' + (g.rally || 0), 'Bot ' + g.bot, ''];
    stats.forEach((label, i) => {
      if (g.due && !s.away && i === 1 - g.due) return;
      const cell = small.children[i];
      if (!cell || cell.textContent === label) return;
      cell.textContent = label;
      if (cell.dataset && i !== 1) cell.innerHTML = label.replace(i > 1 && i & 1 ? 'Shot ' : /\d+/, i & 1 ? '<s>$&</s>' : '<i>$&</i>');
    });
    for (const i of [0, 2]) {
      const cell = small.children[i];
      if (cell?.dataset) cell.dataset.n = g.games[i / 2];
    }
    if (!g.due || s.away) tab(g, small);
    plate(g, small);
    // Reviews left, yours and the bot's. One just lost is gone as soon as the decision shows.
    const left = small.children[5], lost = s.reel?.told && s.reel.k && !s.reel.gain, mine = g.reviews[0] - !!(lost && !s.reel.bot), its = g.appeals[0] - !!(lost && s.reel.bot), count = mine + '-' + its;
    if (left && left.count !== count) {
      left.count = count;
      left.innerHTML = '<kbd>V</kbd> Reviews <i data-n="' + mine + '">You ' + mine + '</i> <i data-n="' + its + '">Bot ' + its + '</i>';
    }
    if (s.note) {
      const stage = max(g.points, g.bot) < 10 ? g.games[0] + g.games[1] ? 'Game ' + (g.games[0] + g.games[1] + 1) + ', to 11' : 'Game to 11' : g.points === g.bot ? 'Win by two'
        : (g.games[+(g.bot > g.points)] === g.to - 1 ? 'Match' : 'Game') + ' ball for ' + (g.points > g.bot ? 'you' : 'bot');
      const label = s.waiting || g.pause && !s.away ? g.server ? 'You serve' : 'Bot serves' : levels[s.level];
      const heading = g.over ? 'Game over' : stage + ' · ' + label;
      const under = g.warmup && !g.warmup.end ? '' : heading;
      if (s.note.textContent !== under) s.note.textContent = under;
      if (decision) s.status.textContent = text + '. ' + stats[0] + ', ' + stats[2];
      else if (/^(Paused|You are|Your serve ·)/.test(text)) s.status.textContent = text;
      else if (/^Paused/.test(s.status.textContent)) s.status.textContent = 'Resumed. ' + stats[0] + ', ' + stats[2];
    }
    text = text.replace(/^(You are .*?)amber/, (_, you) => you + COLOURS[SITE.colour][0].toLowerCase());
    if (tag.dataset.call !== text) tag.dataset.call = text;
    if (g.card && /^No(thing to)? review/.test(text)) aside(s, text);
    tag.toggleAttribute('data-decision', decision);
    // The wall, a card or the key line says these. The line under the court stays empty.
    tag.toggleAttribute('data-hush', /(\+1| wins?)$|^(Let ·|Paused|Your serve ·)/.test(text));
    tag.dataset.serve = g.over ? '' : +!!g.server;
    highlight(s);
    tag.dataset.to = g.to;
    tag.dataset.games = g.games[0] + g.games[1] ? g.games.join('-') : '';
    if (g.over) s.wake?.();
    else s.report?.();
  }
  const startBall = side => [C + (side > 0 ? 1.75 : -1.46), 1.15, 3.35];
  // In the box, clear of the side wall: a forehand's length left of the ball, or from the right box a backhand's length right of it.
  const serviceStance = side => [startBall(side)[0] + (side > 0 ? .53 : -.64), 0, 3.12 + .16 * (side > 0)];
  const waits = side => [C - side * (C - COURT.box - .1), 0, short - COURT.box - .6];
  // You serve first, from the right box. The winner of a game serves first
  // in the next, so a rematch after a loss opens with the bot's serve.
  function fresh(s, t) {
    const m = s.match, on = m && m.level === s.level && max(...m.games) < (m.to || 2);
    let seed = s.seed || 1731;
    s.film = [];
    s.case = s.claim = s.reel = s.ruled = s.star = null;
    s.audio?.mute(true, true);
    const side = s.botFirst ? -1 : 1, here = Object.assign(player(serviceStance(side)), { got: 1 });
    // After a break: dissolved in, and with the count running if it was skipped.
    s.enter = on && s.out && s.report ? { seen: 0, ready: s.out === 'count' ? 3 * COUNT : 0 } : null;
    s.out = '';
    return { t, reviews: [1, 0, 0, 0], appeals: [1, 0, 0], w: 0, time: 0, ball: startBall(side), side, points: 0, bot: 0, centre: 0, played: 0, volleys: [0, 0, 0, 0], gone: 0,
      server: !s.botFirst, choose: true, set: -9, pause: -9, since: 0, best: 0, top: 0, fast: 0, up: 0, down: 0,
      games: on ? m.games : [0, 0], to: on && m.to || (bestOf + 1) / 2, log: on && m.log || [], habit: 0, stat: [0, 0, 0, 0], lets: 0, breakdown: {},
      ease: max(0, 2 - (s.level || 0)), rank: s.level > 2 ? 3 : 2 - (s.level || 0),
      you: s.botFirst ? player(waits(side)) : here, foe: s.botFirst ? here : player(waits(side)),
      random: () => (seed = seed * 16807 % 2147483647) / 2147483647, peek: () => seed * 16807 % 2147483647 / 2147483647 };
  }
  // How far the picture is behind the game after a hit, in seconds. It stands
  // still for the hold, then leaves faster and eases back to the true time.
  const late = g => {
    const h = g.hold, end = 2.6 * h, u = (g.time - h) / (end - h);
    return !(g.time < end) ? 0 : u < 0 ? g.time : g.time - end * u * (1 + (1 - u) * h / end);
  };
  // Draw the court as it was that long ago: ball, players and their clocks.
  const TEE = .09, TOSS = .46, WINDUP = .4;
  const held = draw => (s, t) => {
    const g = game(s, t), { time, w, dt, ball, you, foe } = g, l = late(g);
    // A serve is struck on the key. The picture of it waits TEE seconds for the racket to come round.
    const tee = BODY.serve && !g.pause && g.shot?.name === 'Serve' && g.tee || 0;
    g.swing = min(0, time - tee);
    g.now = tee && time < tee ? 9 : time - tee;
    if (!l) return draw(s, t);
    const u = (time - l) / time, true_ = [you, foe].map(o => [o.p, o.step]);
    g.time -= l;
    g.w -= l;
    g.ball = place(g.shot, g.time);
    // It leaves the hand and drops back to the strings meanwhile.
    if (g.swing < 0) g.ball = g.ball.map((n, i) => n - (i === 1 ? .4 * g.swing * (tee + g.swing) / tee ** 2 : 0) - g.low * g.swing / tee * (HELD[+(g.side > 0)][i] - STRIKE[+(g.side > 0)][i]));
    if (time < g.hold) g.dt = 0;
    [you, foe].forEach((o, i) => { o.p = between(g.from[i][0], o.p, u); o.step = mix(g.from[i][1], o.step, u); });
    draw(s, t);
    [you, foe].forEach((o, i) => { [o.p, o.step] = true_[i]; });
    Object.assign(g, { time, w, dt, ball });
  };
  // Replays look through other cameras: height and distance behind the back
  // wall (m), the zoom, and how far above the middle the horizon is.
  const CAMERAS = [['Main camera', 6.2, 12, 3.84, 1.1], ['Low camera', 2.6, 4.6, 1.65, .2], ['High camera', 13, 9, 1.77, 1.69]];
  const rolling = s => s.reel && (s.reel.beg > 0 ? null : !s.away || s.game?.over);
  // A screen held upright: a replay of the rally looks through the match's own raised camera.
  const upright = s => !s.duo && s.touch?.camera && s.view?.[0] < 1.05 && s.view[1] + s.view[2] > 2;
  // The part of the picture, out from its middle, that the ball ends a replay in.
  const MIDDLE = .7, CLOSE2 = 1.15;
  function court(s) {
    const cam = rolling(s) ? s.reel.parts[s.reel.i].cam : 0, tall = cam === 1 && upright(s), [, high, back, zoom, up] = cam && !tall ? CAMERAS[cam] : s.touch?.camera || CAMERAS[0];
    // The game's own camera grows out of the page's as the court opens.
    const on = rolling(s) ? 1 : smooth(.8, 1, s.k), scale = z => s.r * mix(1.97, zoom, on) / (z + mix(6.15, back, on)), horizon = s.y - s.r * mix(1.08, up, on);
    const P = (x, y, z) => [s.x + (x - C) * scale(z), horizon + (mix(6.05, high, on) - y) * scale(z)];
    P.scale = scale;
    const near = rolling(s) && s.reel.parts[s.reel.i].near;
    if (!near) return P;
    // Centred on that, as far as the court still fills the frame. The camera of a replay moves in from the first figure to the
    // second (`start`: before it does), and for a nick from the strike to the nick.
    // A move that starts or ends all but filling the picture's width with the court is so much closer: no strip of the hall is left down the edges.
    const [half, under] = s.view || [1.03, .72], fills = 1.004 * half * s.r / (W / 2 * scale(0)), lift = n => n < fills && n > .955 * fills ? fills / n : 0;
    const [at, from, to = from, first, free = 0] = near, i = s.start || from === to || steady() ? 0 : smooth(0, lasts(s.reel.parts[s.reel.i]), s.reel.t), k = min(tall ? CLOSE2 : 99, (lift(from) || lift(to) || 1) * mix(from, to, i)), [u, w] = P(...(first && from !== to ? between(first, at, i) : at)), past = (1 - MIDDLE) * (from === to ? free : free * i);
    const side = max(0, W / 2 * scale(0) - half * s.r / k) + past * half * s.r / k, x = s.x + limit(u - s.x, -side, side), edge = P(C, 0, 0)[1], y = tall ? (edge + P(C, front, L)[1]) / 2 - s.view[3] * s.r / k : min(w, edge + (past * under - under + .06) * s.r / k);
    const Q = (...p) => { const [a, b] = P(...p); return [s.x + (a - x) * k, s.y + (b - y) * k]; };
    Q.scale = z => k * scale(z);
    return Q;
  }
  // In and out of a replay, and on to a review's card and off it, as on television: one badge stands in the picture for a beat
  // and flies through the viewer, ever paler, and the next picture dissolves in under it. The reel waits GROW seconds for
  // the first (reel.t starts at -GROW); the others begin over the still end of a part. With reduced motion the badge stands there
  // as long and the picture cuts. `s.last` is the picture from before the replay, `s.prior` the end of a part.
  const GROW = .32, OPENS = .28, TILE = '9,44,58';
  // At q (-1 to 0 over the old picture, 0 to 1 over the new one): how many times its first size the badge is, how strong, how
  // blurred, and how much of the new picture is there. It stands for .1 s and then comes on at a steady speed, as a thing does that passes you.
  const wipe = q => {
    const t = q < 0 ? (1 + q) * GROW : GROW + q * OPENS, n = (1 - clamp((t - .1) / (GROW + OPENS - .09))) ** -1.5;
    return [n * mix(.92, 1, smooth(0, .08, t)), smooth(0, .05, t) * mix(1, .32, smooth(1.4, 4.5, n)) * smooth(GROW + .25, GROW + .15, t), smooth(1.3, 3.2, n), smooth(GROW, GROW + .18, t)];
  };
  // The badge as two bitmaps, sharp and with the blur of its flight, so that it can be drawn pale and large at no cost. `k` px to a unit.
  function plates(k) {
    if (plates.k === k) return plates.all;
    const page = c, make = n => { const o = c.canvas.cloneNode?.(); if (!o) return; o.width = 84 * n; o.height = 96 * n; return o.getContext('2d'); };
    const sharp = make(2 * k), soft = sharp && make(k);
    if (!soft) return;
    c = sharp;
    badge(84 * k, 96 * k, 2 * k);
    c = page;
    soft.globalCompositeOperation = 'lighter';
    soft.globalAlpha = 1 / 16;
    for (let i = 0; i < 16; i++) { const n = 1.045 - .006 * i; soft.drawImage(sharp.canvas, 42 * k * (1 - n), 48 * k * (1 - n), 84 * k * n, 96 * k * n); }
    plates.k = k;
    return plates.all = [soft.canvas, sharp.canvas];
  }
  // The M and its ball, `z` to a unit of the icon's box.
  function emblem(x, y, z) {
    c.lineCap = c.lineJoin = 'round';
    line([[-18, 17.5], [-18, -17.5], [0, 4.5], [18, -17.5], [18, 17.5]].map(([a, b]) => [x + a * z, y + b * z]), ink(PALE), 4 * z);
    c.beginPath();
    c.arc(x, y - 13.5 * z, 5 * z, 0, TAU);
    fill(null, ink(AMBER));
  }
  // The badge: the mark standing on a court's floor, over the name. 76 by 88 units; x, y is the middle of the M's gate.
  function badge(x, y, k) {
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    c.beginPath();
    c.roundRect(-38, -44, 76, 88, 12);
    fill(null, ink(TILE));
    c.clip();
    for (const p of [[[-40, 26], [-18, 5], [18, 5], [40, 26]], [[-28.5, 15], [28.5, 15]], [[0, 15], [0, 26]]]) line(p, ink(PALE, .55), 1.2);
    c.fillStyle = ink(PALE);
    c.fillRect(-38, 26, 76, 18);
    c.fillStyle = ink('4,16,30');
    c.textBaseline = 'alphabetic';
    c.letterSpacing = '0px';
    for (const [text, at, weight, align] of [['Mono', -7, 400, 'right'], ['Squash', -4.5, 750, 'left']]) {
      c.font = weight + ' 10px Display,Arial,sans-serif';
      c.textAlign = align;
      c.fillText(text, at, 37.6);
    }
    emblem(0, -12.5, 1);
    c.beginPath();
    c.roundRect(-38, -44, 76, 88, 12);
    line(null, ink(PALE), 4);
    c.restore();
  }
  function sweep(s, t) {
    // The page draws the ball itself, over everything: not on the card, nor on the old picture.
    const part = rolling(s) && s.reel.parts[s.reel.i], { spot: at, size: r = 3 } = s.reel?.g || {};
    s.veil = +!!part?.board;
    const reel = rolling(s) && s.reel;
    // A pause ends the wipe at once: no more frames come, and its card must show. (After the last point `away` is no pause.)
    const held = s.away && !s.game.over;
    if (!s.reel && (s.cam || held)) s.swept = held ? -1e3 : t;
    // The score and the keys are away while it runs, both wipes included.
    const flag = (name, on) => s.tag?.toggleAttribute?.('data-' + name, on);
    flag('reel', !!reel || !s.reel && t - s.swept < 1e3 * OPENS);
    if (s.reel && !reel) { flag('wipe', false); return s.reel.beg > 0 && !s.away ? keep(s) : undefined; }
    s.cam = !!reel;
    // From -1, the badge appears, through 0, the screen is covered, to 1, it is gone.
    const [been, left] = reel ? ends(reel) : [], q = !reel ? (t - s.swept) / 1e3 / OPENS : been < 0 ? been / GROW : left < GROW ? -left / GROW : been / OPENS;
    // The controls are away until it has opened.
    flag('wipe', q < 1 && !calm());
    if (q < 1) {
      const { width, height } = c.canvas, soft = calm(), k = .0046 * min(width, height), [n, strong, blur, there] = soft ? [1, 1, 0, q < 0 ? 0 : 1] : wipe(q);
      let x = width / 2, y = height / 2, size = k * n;
      // The ball belongs to the picture for now: it goes with the old one and comes with the new one.
      if (q < 0 && reel.t >= 0 && at && !s.veil) { c.globalAlpha = 1; c.beginPath(); c.arc(...at, r, 0, TAU); fill(null, ink(AMBER)); }
      s.veil = max(s.veil, 1 - there);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      if (reel?.t < 0 && s.last) {
        c.clearRect(0, 0, width, height);
        c.drawImage(s.last, 0, 0);
      }
      if (q < 0 && reel.t >= 0) { keep(s, 'prior'); s.fades = true; }
      const old = q < 0 || soft ? 0 : reel && !reel.i ? s.last : s.fades && s.prior;
      if (old && there < 1) {
        // So much of the one and the rest of the other. The canvas is clear where the page shows through it.
        c.globalCompositeOperation = 'destination-in';
        c.globalAlpha = there;
        c.fillStyle = ink(TILE);
        c.fillRect(0, 0, width, height);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 1 - there;
        c.drawImage(old, 0, 0, width, height);
        c.globalCompositeOperation = 'source-over';
      }
      if (soft ? q < 0 : strong > .004) {
        // Off the card it is the card's own badge that comes, from where it stood.
        const [a, b, own] = !soft && s.lockup && (reel ? q < 0 && part.board : s.fades) ? s.lockup : [], u = smooth(1, 2.6, n), all = !soft && plates(max(3, k + 1 | 0));
        if (own) { x = mix(a, x, u); y = mix(b, y, u); size = n * mix(own, k, u); }
        c.globalAlpha = own && q < 0 ? 1 - (1 - strong) * u : strong;
        if (all) {
          const full = c.globalAlpha;
          for (const [i, one] of all.entries()) if (i ? blur < 1 : blur > 0) { c.globalAlpha = full * (i ? 1 - blur : 1); c.drawImage(one, x - 42 * size, y - 48 * size, 84 * size, 96 * size); }
        } else badge(x, y, size);
      }
      c.restore();
      if (s.game.over || s.game.serving) s.wake?.();
    } else {
      s.fades = false;
      if (!reel) s.lockup = 0;
      if (s.star) keep(s);
    }
  }
  function keep(s, name = 'last') {
    const { canvas } = c, { width, height } = canvas, copy = s[name] ||= canvas.cloneNode?.();
    if (!copy) return;
    if (copy.width !== width || copy.height !== height) Object.assign(copy, { width, height });
    const pen = copy.getContext('2d');
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(canvas, 0, 0);
  }
  // How long a part of a reel runs. Its clock: it stands still for FREEZE s at the strike (`hit`), which its `tail` allows for.
  const FREEZE = .18, lasts = p => (p.b - p.a) / p.rate + p.tail;
  // How long a part has been on and what is left of it, for the badge: from one camera of a review to the other there is only a cut.
  const ends = r => { const p = r.parts[r.i], n = r.parts[r.i + 1]; return [r.i && !p.board ? 9 : r.t, n && !n.board ? 9 : lasts(p) - r.t]; };
  const clock = (p, t) => min(p.b, p.a + max(0, t - (p.hit ? limit(t - (p.hit - p.a) / p.rate, 0, FREEZE) : 0)) * p.rate);
  // The middle and the zooms of a replay: as close as ZOOMS while the ball and whoever strikes it stay in the frame.
  const ZOOMS = [1.25, 1.6], FIXED = 1.4, room = s => s.view && !s.duo ? max(1, min(s.view[0] / 1.03, (s.view[1] + s.view[2]) / 1.64)) : 1;
  function framing(s, part, hitter, bounce, zooms = ZOOMS, till = part.b) {
    const tall = upright(s), view = near => court({ r: 1, x: 0, y: 0, k: 1, touch: s.touch, view: tall && s.view, reel: { i: 0, t: 0, parts: [{ cam: 1, near }] } }), P = view(), still = steady(), foot = part.near[0], n = room(s), [half, under, over] = tall ? [1.03, 9, 9] : n > 1 ? s.view : [1.03, .72, .92], bottom = P(C, 0, 0)[1];
    zooms = tall ? [1, CLOSE2] : zooms.map(k => k * n);
    // Never smaller than in live play: a little closer from the start for a strike far up the court.
    const near = tall ? 1 : max(zooms[0], court({ r: 1, x: 0, y: 0, k: 1 }).scale(foot[2]) / P.scale(foot[2]));
    // What must be seen, at every other picture of the film, the last one too: the ball, and a player from the feet to over the head, his racket too.
    const seen = s.film.filter((q, i) => ((s.film.length - i) % 2) && q.g.w > part.a - .02 && q.g.w <= till).flatMap(q => {
      const o = q[hitter].p, all = [q.g.ball, [o[0] - .75, 0, o[2]], [o[0] + .75, 0, o[2]], [o[0], 1.95, o[2]]].map(p => P(...p)), [x, y] = [0, 1].map(i => all.map(p => p[i]));
      const u = still ? 0 : smooth(part.a, part.b, q.g.w), f = q.g.shot;
      return [{ u, box: [min(...x), max(...x), min(...y), max(...y)] }, f.floor && q.g.time >= f.floor.t && { u, end: 1, box: [x[0], x[0], y[0], y[0]] }].filter(Boolean);
    });
    const [x, y] = P(...between([foot[0], 1, foot[2]], [bounce[0], 1, bounce[2]], .5)), DEEP = 4;
    // It moves in less for that, but is not smaller than live for it: then the ball may be a little further out.
    for (let to = still ? FIXED * n : zooms[1], keep = tall ? .85 : MIDDLE; ;) {
      const from = min(still ? to : near, to), lim = [-9, 9, -9, 9];
      for (const { u, end, box: [a, b, c, d] } of seen) {
        // .05 inside the frame.
        const k = mix(from, to, u) / (end ? keep : 1);
        lim[0] = max(lim[0], b - (half - .05) / k); lim[1] = min(lim[1], a + (half - .05) / k); lim[2] = max(lim[2], d - (under - .03) / k); lim[3] = min(lim[3], c + (over - .06) / k);
      }
      if ((lim[0] > lim[1] || lim[2] > lim[3]) && to > 1.01) {
        if (zooms[0] < zooms[1] && to < 1.12 * near && keep < 1) keep += .05;
        else to -= .05;
        continue;
      }
      // The place on the court, DEEP m from the back wall, that is seen there.
      const n = P.scale(DEEP), [, top] = P(C, 0, DEEP), side = max(0, W / 2 * P.scale(0) - half / to), mx = limit(limit(x, -side, side), lim[0], lim[1]), my = limit(min(y, bottom - (under - .06) / to), lim[2], lim[3]);
      return [[C + mx / n, (top - my) / n, DEEP], from, to, , 1];
    }
  }
  // The shot that decided the point, from `lead` s before it was hit to where the ball died, in about 3.5 s.
  // A shot that failed is shown with the one that forced it.
  function decisive(s, lead) {
    const all = s.film, b = all[all.length - 1].g.w, start = f => all.findIndex(q => q.g.shot === f), { shot } = all[all.length - 1].g;
    let n = start(shot);
    if (shot.fault && n && shot.name !== 'Serve') n = start(all[n - 1].g.shot);
    const a = max(all[0].g.w, min(all[n].g.w - lead, b - 1.2));
    const { g, you, foe } = all[n], hitter = g.yours ? 'you' : 'foe', f = g.shot, still = calm(), rate = limit((b - a) / 3.5, .33, .8);
    const part = { cam: 1, a, b, rate, tail: (shot.dead ? .7 : .45) + (still ? 0 : FREEZE), near: [(g.yours ? you : foe).p] };
    if (!still) part.hit = g.w + (f.name === 'Serve' && g.tee || 0) + .025;
    const bounce = (f.floor || f.path[f.path.length - 1]).p;
    // A nick is seen from closer still: first the strike, then across to the nick.
    if (shot.dead && globalThis.innerWidth > 660 && !upright(s)) {
      part.near = [between([shot.floor.p[0], 0, shot.floor.p[2]], [C, 1, 4], .36), 1.6 * room(s)];
      if (!still) part.near = [...part.near, 1.8 * room(s), framing(s, { ...part, near: [(g.yours ? you : foe).p] }, hitter, bounce, [1.6, 1.6], part.hit + .1)[0], 1];
    } else part.near = framing(s, part, hitter, bounce);
    return part;
  }
  // What was judged, slowly: from .7 s before one player held the other up to .3 s after, or the last
  // second before the swing. The low camera shows two players, close; the end of it, longer where they stand in line with
  // that or a distance or the line of the ball is judged, is seen from the high one, over the floor.
  // For a swing that missed: up to the swing itself and no further, on the floor, where the room he had is seen.
  function evidence(s, k) {
    if (k.miss) {
      const { w } = k.miss, all = s.film, q = all.filter(q => q.g.w <= w + .001).pop() || all[0], b = min(all[all.length - 1].g.w, w + .02);
      return { cam: 2, a: max(all[0].g.w, b - 1.2), b, rate: .33, tail: 1.1, near: [between(q.you.p, q.foe.p, .5), 1.4 * room(s)] };
    }
    const all = s.film, end = all[all.length - 1], bars = k.swing ? [] : all.filter((q, i) => i && q.g.shot === end.g.shot && q.g.shot === all[i - 1].g.shot && q.g.blocked > all[i - 1].g.blocked);
    const from = bars[0] || end, to = bars[bars.length - 1] || end, b = min(end.g.w, to.g.w + .3), other = k.mine ? to.foe : to.you, held = bars.length;
    const [p, q] = held ? [to.you.p, to.foe.p] : [to.g.ball, other.p], deep = CAMERAS[1][2], across = ([x, , z]) => (x - C) / (z + deep);
    const apart = abs(across(p) - across(q)) * (max(p[2], q[2]) + deep), cam = k.swing || held && apart < .7 ? 2 : 1, [x, , z] = between(p, q, .5);
    return { cam, a: max(all[0].g.w, min(b - 1.3, max(from.g.w - .7, b - 1.7))), b, rate: .33, tail: 1.1, near: [[x, cam > 1 ? 0 : 1, z], 1.4 * room(s)] };
  }
  // The way there from the low camera, the moment itself from the high one.
  const angles = p => { const [[x, , z], zoom] = p.near, at = p.b - (p.cam > 1 ? .7 : .42); return [{ ...p, cam: 1, b: at, tail: 0, near: [[x, 1, z], zoom] }, { ...p, cam: 2, a: at, near: [[x, 0, z], zoom] }]; };
  // The rally in play, frame by frame. Nothing shows more than its last 4 s.
  function film(s, g) {
    if (g.warmup) return;
    // One picture on the first screen: the referee reads the last, and nothing is shown again.
    if (s.demo) s.film = [];
    s.film.push({ g: { ...g }, you: { ...g.you }, foe: { ...g.foe } });
    while (s.film[0].g.w < g.w - 6) s.film.shift();
  }
  // The bot asks when a call that went against it looks wrong to it. It misjudges by up to SLIP seconds
  // held up (half that in metres), mostly in its own favour, and lets some go (NERVE is how often it asks). Pro first.
  const SLIP = [.02, .14, .25], NERVE = [.8, .7, .45];
  // Yours: every let, and every stroke against you. A lost ball only if you were held up on the way to it.
  // The bot (`bot`) asks of any of them, if its own view of it (contests) is another.
  // A swing that missed, or sent the ball down or out, is asked about if the other was near it or had held him up.
  const open = ({ reason, won, held, miss }, bot) => miss && reason !== 'Let' ? !won === !bot && (miss.apart < 1.5 || miss.held > HURRIED) : reason === 'Let' || !won === !bot && (reason === 'Stroke' || held > .05);
  // What a call is worth to you, or to the other one (`bot`). A review is won if the ruling is worth more to the one who asked than the call was.
  const worth = ([won, reason], bot) => reason === 'Let' ? 0 : !won === !!bot ? 1 : -1, gained = (k, to, bot) => !!to && worth(to, bot) > worth([k.won, k.reason], bot);
  function contests(g, k) {
    if (!k || !g.appeals[0] || !open(k, true)) return;
    const luck = n => (g.time + k.far) * n % 1, e = SLIP[g.ease] * (1.3 * luck(977) - .3) * (k.mine ? -1 : 1), { held, near, spare, miss } = k;
    return luck(1511) < NERVE[g.ease] && worth(judged({ ...k, spare: spare + e, held: held + e, near: near - e / 2, miss: miss && { ...miss, apart: miss.apart - e / 2, held: miss.held + e } }), true) > worth([k.won, k.reason], true);
  }
  // What the video referee makes of a call, whoever asks: nothing if it stands, or who takes the point
  // and why. He has the true measurements, so he overturns the judge's errors and nothing else.
  // A swing that missed, or sent the ball down or out: 1, the other was inside it. 2, held up on the way, he swung late. Either is a let.
  const HURRIED = .15, foiled = ({ apart, held, clear }) => apart <= 1.1 && !clear ? 1 : held > HURRIED ? 2 : 0;
  function ruling(k) {
    const [won, reason] = judged(k);
    return (reason !== k.reason || !won !== !k.won) && [won, reason];
  }
  // A point worth seeing again: a rally of LONG shots, a full nick, a point won off a dive
  // (g.got). Not the point that ends a game: the card comes at once. After one is
  // shown, at least APART points pass before the next. The clip is the replay's own,
  // or from just before the dive.
  const LONG = 14, APART = 8;
  const standout = (g, won, reason) => reason !== 'Let' && reason !== 'Stroke' && g.rally > 1
    && (g.rally >= LONG || reason === 'Two bounces' && g.shot.nick === 'full' || won && g.got && g.rally > 2);
  function encore(s, g) {
    const pick = s.star && !s.next && !s.away && !s.reel;
    s.star = false;
    if (!pick) return;
    s.seen = 0;
    ask(s, false, (g.shot.dead ? 'Nick' : g.shot.name) + ' · ' + g.shot.kmh + ' km/h');
  }
  // A very good shot of yours is named where it happened. Then none is for HUSH rallies.
  const HUSH = 5, praise = (s, g, text) => { if (!(s.hush > 0)) { s.hush = HUSH; g.named = { text, at: g.ball, w: g.w }; } };
  // Why a swing missed, in two parts: the cause, and what would have done better if there was such a thing. `hit` is 'air' for a
  // ball too tight to volley; else it hugged the wall after its bounce and the draw went against him, less often for a boast and
  // for one who is set. The better way is asked of the same chase that moves the feet.
  function faulted(g, hit, knock, p) {
    const could = pick => !!intercept({ ...g, target: g.base || g.target, pick, wait: 9, armed: false, leap: null });
    return hit === 'air' ? ['Too tight to volley', could(g.pick) ? 'Wait for the bounce' : rescue(g.shot) && could(BACK) ? 'O hits the back wall' : '']
      : [knock ? 'Hit the wall' : 'Too tight to the wall', g.pick !== 'Boast' && g.pick !== BACK ? 'Boast it' : poise(p) < .5 ? 'Get set sooner' : ''];
  }
  // The miss of the ball in play that has a reason: a swing (g.whiff) or a dive (g.flub).
  // The bot's is its own error only if the ball did not cling to the wall (CLINGS): else the shot has earned it.
  const erred = g => g.yours && g.whiff?.f === g.shot && !(g.whiff.p && glued(g.whiff.p) > CLINGS);
  const slipped = g => [g.whiff, g.flub].find(m => m?.why && m.f === g.shot);
  // A swing that missed, among the shots of the one who made it: a try and an error.
  const missed = (g, all) => { const n = all[g.whiff.name] ||= [0, 0, 0]; n[0]++; n[2]++; };
  const saying = (why, by = ' · ') => why.filter(Boolean).join(by);
  // Why there is nothing to review: the call went your way, a rule settled it, nobody held you up, or it was a line call.
  const moot = (g, yours = c => c[1]) => {
    const c = g.called || g.final || [];
    return 'Nothing to review · ' + (yours(c) ? 'The call is yours' : g.note || /^[SL]/.test(c[0]) ? 'This call is settled' : c[0] === 'Two bounces' && g.short && !slipped(g) ? 'Not up calls are final' : c[0] === 'Two bounces' ? slipped(g) ? 'You missed the ball' : 'You were not held up' : 'Line calls stand');
  };
  // The decision card stays CARD s, and the ruling comes on it with the marker's word, RULED s in.
  const CARD = 2.6, RULED = .52;
  // Seconds from a stroke against you to the bot's serve, while you have a review.
  const THINK = 3.9;
  // The quiet line of the result card, in the place of what to aim for next.
  function aside(s, html) {
    const go = s.help?.querySelector('.court-go');
    go?.querySelector('.court-goal')?.remove();
    go?.insertAdjacentHTML('beforeend', '<span class="court-goal">' + html + '</span>');
  }
  // From the result card back to the court, for the last point. A level picked on the card is let go. After the reel the card
  // comes again, or the game goes on.
  function reopen(s, g) {
    s.help.parentNode?.querySelectorAll?.('.court-level button')[s.level]?.click();
    g.card = 0;
    s.help.innerHTML = SCENES.projects.help;
    c.canvas?.focus?.({ preventScroll: true });
  }
  // R shows the last point again, V has the call looked at.
  function ask(s, review, best, bot) {
    const g = s.game, k = bot ? s.claim : s.case, end = s.film[s.film.length - 1]?.g.w, [left] = bot ? g.appeals : g.reviews;
    // One review a point, whoever asks first (g.reviewed: 1 you, 2 the bot or the other player).
    // (A guest of a match for two only shows the host's review: the host is the one who refuses.)
    if (review && g.reviewed && !s.duo?.guest) { if (bot) s.claim = null; return bot ? undefined : say(s, 'Nothing to review · This point has been reviewed', true); }
    if (review && (bot || (k && left))) s.claim = null;
    if (review && !(k && left)) return say(s, k ? 'No review left this game' : moot(g), true);
    if (s.film.length < 9) return;
    if (review) speak(s, [[asked(k, arguments[3])]]);
    if (g.card) reopen(s, g);
    clear(s);
    const reel = s.reel = { i: 0, t: -GROW, was: g.away || s.tag.dataset.call, parts: [decisive(s, .3)] };
    if (best) { reel.best = best; if (g.got) reel.parts = [decisive(s, .9)]; }
    if (review) {
      const call = (won, reason) => reason === 'Let' ? 'Yes let' : reason !== 'Stroke' ? 'No let' : 'Stroke to ' + (won ? 'you' : 'the bot');
      const { won, reason, near } = k, turned = reel.turned = ruling(k), to = turned || [won, reason];
      reel.gain = gained(k, turned, bot);
      k.close = near < LAW.swing[1] || near < .95 && !(k.line < LAW.line);
      reel.k = k;
      g.reviewed = bot ? 2 : 1;
      reel.say = (turned ? 'Overturned' : 'Decision stands') + ' · ' + call(...to) + (to[1] !== 'Let' && to[1] !== 'Stroke' ? ' · Point to ' + (to[0] ? 'you' : 'the bot') : '');
      const shown = angles(evidence(s, k));
      reel.parts = [...shown, { ...shown[1], a: shown[1].b, rate: 1, tail: CARD, board: [call(...to), to[0], 'Call ' + (turned ? 'overturned' : 'stands') + ' · review ' + (reel.gain ? 'kept' : 'used')] }];
    }
    if (review) reel.parts[2].board[3] = because(k, (reel.turned || [0, k.reason])[1], bot);
    if (reel.bot = bot) reel.parts[2].board[2] = reel.parts[2].board[2].replace('review', 'Bot’s review');
    reel.line = bot ? 'Bot review' : review ? 'Player review' : best ? '' : 'Replay';
    if (review) { reel.beg = BEG.s; BEG.o = reel.bot ? g.foe : g.you; BEG.u = 0; }
    say(s, reel.line, review);
    if (review && s.audio && heard(s)) voice.get(s, ruled(g, reel));
    if (!best) s.wake?.();
  }
  // The stand-in game at this moment of the reel, or nothing once it has run out.
  function roll(s, g, t) {
    const r = s.reel, dt = limit((t - g.t) / 1000, 0, .08);
    if (!dt && r.g) return r.g;
    g.t = t;
    // Back from a pause.
    if (g.away) { g.away = ''; say(s, r.line, !!r.k); }
    r.t += dt;
    if (r.t >= lasts(r.parts[r.i])) {
      r.t = 0;
      if (++r.i >= r.parts.length) return;
    }
    const p = r.parts[r.i], w = clock(p, r.t), all = s.film;
    if (p.board && r.i && !r.told) say(s, r.told = r.say, true);
    if (p.board && !r.ruled && r.t >= (calm() ? 0 : RULED)) { r.ruled = true; rule(s, g, r); }
    // A new part starts from the figures as they stood then.
    const first = r.part !== p;
    r.part = p;
    if (first) r.n = 0;
    while (all[r.n + 1]?.g.w <= w) r.n++;
    const A = all[r.n], B = all[r.n + 1] || A, u = B === A ? 0 : clamp((w - A.g.w) / (B.g.w - A.g.w)), f = A.g.shot, same = f === B.g.shot;
    const time = same ? mix(A.g.time, B.g.time, u) : min(f.end, A.g.time + w - A.g.w);
    const [you, foe] = ['you', 'foe'].map(k => {
      const o = first ? { ...A[k] } : r.g[k], { p, vx, vz, step, hit, contact, aim, next, legs, dive, way, glass } = A[k], n = B[k];
      return Object.assign(o, { vx, vz, hit, contact, aim, legs, way: n.dive > dive ? n.way : way, fumble: n.fumble, met: n.met, glass, dive: n.dive > dive ? mix(dive, n.dive, u) : dive, p: between(p, n.p, u), step: mix(step, n.step, u), next: abs(n.next - next) < .1 ? mix(next, n.next, u) : next });
    });
    r.g = Object.assign(r.g || {}, A.g, { you, foe, w, time, dt: first ? 0 : max(0, w - r.g.w), ball: place(f, time), charge: same ? mix(A.g.charge, B.g.charge, u) : A.g.charge });
    // Where one player was held against the other on the last shot.
    r.held = f === all[all.length - 1].g.shot ? mix(A.g.blocked, same ? B.g.blocked : A.g.blocked, u) : 0;
    if (r.held && B.g.blocked > A.g.blocked) r.at = [...between(you.p, foe.p, .5), w];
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
    put(g, { ...back.g, t: g.t, to: g.to });
    s.match = back.match;
    best = back.best;
    if (over) try { back.kept ? localStorage.setItem(BEST, back.kept) : localStorage.removeItem(BEST); } catch {}
  }
  // The warm-up: practice, each on his own side of the court, by the match's own rules, so your keys do what they do in the match.
  // A ball down your own wall is yours again, and one across is the other's. The bot plays easily (PACE is a swing's power, by g.rank), keeps the ball
  // for two or three hits (`keep`) and crosses it. A ball that is over is only over: the next is fed to whoever missed it (`to`: you).
  // `warmup` marks it, and holds the seconds left, who feeds (`mine`), who has hit how many running (`by`, `hits`), who has kept the ball to himself for how many (`who`, `kept`), how many each has hit (`had`: the other, you), the side you are on (`way`, changed half way) and `end` once the
  // last ball is over: the ball in play at 0:00 is finished first. Somebody who only watches (no shot asked for in WATCHED seconds) has a short one. The match is then made as it would have been without one.
  const LASTS = [60, 60, 80, 80], PACE = [.5, .4, .3, .6], MUSIC = .44, OVERTIME = 8, WATCHED = 20;
  function warmUp(s, t) {
    const g = fresh(s, t), left = LASTS[s.level || 0];
    s.warmed = s.level;
    s.waiting = s.away = false;
    if (s.report && !s.audio) s.audio = sound();
    s.audio?.mute(s.silent);
    Object.assign(g, { warmup: { left, all: left, way: 1, mine: false, to: true, by: null, hits: 0, keep: 2, kept: 0, had: [0, 0], at: .01, first: g.server, box: g.side }, w: .01, pause: .01, called: 0, hold: 0, lag: 0, charge: 0, choose: false, server: false, side: -1, kind: -1 });
    for (const o of [g.you, g.foe]) o.p = corner2(g, o === g.you);
    if (s.status) s.status.textContent = 'Warm-up. J, K, L, I and U are your shots. Y starts the match';
    return g;
  }
  // The match as it opens without a warm-up: before its first key.
  const ready = s => { s.game = s.next = s.dir = s.press = s.release = null; s.held = ''; s.aim = s.heldAim = s.swap = s.hush = 0; s.dive = false; s.waiting = s.away = true; };
  // Skipped: the court as the match opens on it, and three, two, one on the front wall.
  function count3(s, t) {
    music(s, false, 3 * COUNT);
    s.next = null;
    s.game = Object.assign(fresh(s, t), { warmup: { count: true, end: true }, ready: 3 * COUNT });
    s.audio?.mute(s.silent);
    say(s, '');
    if (s.status) s.status.textContent = 'The match starts in three, two, one';
  }
  function counting(s, g, t) {
    const dt = Math.round(limit((t - g.t) / 1000, 0, .08) * 1e6) / 1e6, a = g.server ? g.you : g.foe;
    if (!dt && g.spot) return g;
    g.t = t;
    g.dt = dt;
    if (s.away && g.spot) {
      if (!g.away) {
        g.away = ' ';
        g.stopped = t;
        say(s, 'Paused · Any play key or Esc resumes · C changes level · R restarts · Q exits');
      }
      g.dt = 0;
      return g;
    }
    if (g.away) {
      g.ready = 3 * COUNT;
      g.away = '';
      say(s, '');
    }
    g.ball = HELD[+(g.side > 0)].map((n, i) => i === 1 ? n : n + a.p[i]);
    g.spot = court(s)(...g.ball);
    g.ready -= dt;
    return g.ready > 0 ? g : ready(s);
  }
  // Where a player waits, behind the service box on the side of the court that is his just now.
  const corner2 = (g, mine) => [C + (mine ? 1 : -1) * g.warmup.way * 1.75, 0, 2.3];
  // Does the ball come back to the one who hits it? It lands on his own half.
  const again = (g, f, mine) => !!g.warmup && !f.fault && !!f.floor && fore(f.floor.p) === (mine ? 1 : -1) * g.warmup.way;
  // The bot's next one is its own while it has the ball for less than `keep` hits.
  const keeps = ({ warmup: k }) => (k.by === false ? k.hits : 0) + 1 < k.keep;
  // Who struck the ball in play.
  const byYou = g => g.yours !== !!g.self;
  // Kept for three hits: it is the other one's turn (rule 4.2, an equal share of the ball). The line says so until the ball is across.
  const HOG = 3, hogs = (g, mine) => g.warmup.kept >= HOG && g.warmup.who === mine;
  // The change of sides is a walk on two arcs, one behind the other: whoever is further up the court goes in front.
  function walkRound(g, q) {
    const to = corner2(g, q === g.you), dx = to[0] - q.p[0];
    return abs(dx) < .5 ? to : [q.p[0] + .8 * Math.sign(dx), 0, 2.3 + (g.warmup.front === q ? 1.9 : -1.4) * sin(TAU / 2 * min(1, abs(dx) / 3.5))];
  }
  // An easy ball, to himself or to where the other one plays: a drive a metre off the wall.
  function easy(g, p, mine, own) {
    const way = (mine === !!own ? 1 : -1) * g.warmup.way, near = () => g.random() - .5, hit = (name, n) => playerShot(name, [...p], way, 0, PACE[g.rank] + .1 * n * near(), .05 * n * near(), (name === 'Drive' ? 1 : -way) * (.5 + .5 * n * near()));
    const good = f => !f.fault && !f.nick, f = hit('Drive', 1);
    return good(f) ? f : [hit('Drive', 0), hit('Lob', 0)].find(good) || f;
  }
  // The ball is over, whoever let it go and however.
  function lost(s, g) {
    const k = g.warmup;
    k.to = g.shot.fault ? byYou(g) : !g.yours;
    // Who had it to himself does not get the next one too.
    if (k.kept >= HOG) { k.to = !k.who; k.kept = 0; }
    k.by = k.got = null;
    Object.assign(g, { pause: g.w, hold: 0, lag: 0, server: g.warmup.mine, side: -1, kind: -1, pick: null, preview: null, tip: null, armed: false, sprung: 0, charge: 0 });
    s.next = null;
    s.held = '';
    s.aim = 0;
    highlight(s);
  }
  // Between two balls: a walk back, the ball tossed up and fed. False while one is in play, which is the match's own business.
  function feeding(s, g, send) {
    const k = g.warmup, { you, foe, dt } = g, both = [you, foe];
    music(s, !k.end);
    if (!k.end) k.left -= dt;
    if (Math.ceil(k.left) !== k.n) { k.n = Math.ceil(k.left); plate(g, s.tag.querySelector('small')); }
    k.tried ||= g.rally > 1 || !!g.pick;
    // A ball is not played on for ever past half time or 0:00: whoever it comes to catches it, and OVERTIME seconds later it is over anyway.
    const late = k.way > 0 ? k.all / 2 - k.left : -k.left, to = g.yours ? foe : you;
    const caught = g.time > g.shot?.wall?.t && g.ball[1] < 1.6 && distance(to.p, g.ball) < 1.2;
    if (late > (k.way > 0 ? 1 : 5) && g.rally && !g.pause && (late > OVERTIME || caught)) {
      lost(s, g);
      if (caught) {
        k.got = { o: to, p: g.ball };
        // With two people whoever caught it feeds it.
        if (g.duo) k.mine = to === you;
      }
      // Nobody missed it: the next one is yours.
      k.to = true;
    }
    if (g.rally && !g.pause) return false;
    const o = k.mine ? you : foe, beat = g.pause && g.w - g.pause, turn = g.pause && k.front && !k.end;
    for (let left = dt; left > .00001;) {
      const step = min(left, .012);
      left -= step;
      both.forEach((q, i) => {
        const goal = k.end ? (q === you) === k.first ? serviceStance(k.box) : waits(k.box) : turn ? walkRound(g, q) : g.pause || q !== o ? corner2(g, q === you) : [k.p[0] - fore(k.p) * .84, 0, k.p[2] - .2];
        getUp(q, both[1 - i].p, step);
        // Two in each other's way step past in the end.
        if (!q.dive) run(q, goal, turn || beat > 2 ? [99, 0, 99] : both[1 - i].p, turn ? 2.4 * smooth(.5, .9, beat) : g.pause ? 4 * smooth(0, .3, beat) : 3.6, step);
      });
    }
    if (g.pause) {
      const hand = k.end && k.first ? you : k.end ? foe : o;
      g.gone = k.end ? 1 - smooth(.3, .6, beat) : g.shot ? smooth(.12, .38, beat) * (1 - smooth(.55, .85, beat)) : 0;
      if (g.gone === 1 || k.end || !g.shot || beat > .5) g.ball = HELD[+(g.side > 0)].map((n, i) => i === 1 ? n : n + hand.p[i]);
      const got = k.way < 0 && !k.end && k.got;
      if (got) {
        // Caught: into the hand, across the court, and handed over on the way if the other one feeds.
        const at = q => HELD[0].map((n, i) => i === 1 ? n : n + q.p[i]), over = got.o !== o && smooth(0, .5, beat - (got.w ||= abs(you.p[0] - foe.p[0]) < 1.4 && beat));
        g.gone = 0;
        g.server = (over > .5 ? o : got.o) === you;
        g.ball = between(between(got.p, at(got.o), smooth(0, .35, beat)), at(o), got.w ? over : 0);
        if (got.w) g.ball[1] += 1.6 * over * (1 - over);
      }
      if (turn && !k.set && both.every(q => distance(q.p, corner2(g, q === you)) < .12)) k.set = beat;
      if (k.end) k.done = beat > 2.3 && distance(hand.p, serviceStance(k.box)) < .1 || beat > 4;
      else if ((k.left <= 0 || !k.tried && k.left < k.all - WATCHED) && beat > .4) {
        Object.assign(g, { pause: g.w, server: k.first, side: k.box, kind: k.first ? -1 : 1 });
        k.end = true;
        s.next = null;
        say(s, '');
      } else if (k.way > 0 && k.left < k.all / 2) {
        // Half time: the sides are called, both walk round, and then the ball goes to whoever has had less of it.
        k.way = -1;
        k.at = g.w;
        k.front = you.p[2] > foe.p[2] ? you : foe;
        if (abs(k.had[1] - k.had[0]) >= HOG) k.to = k.had[0] > k.had[1];
      } else if (turn ? beat > k.set + .35 || beat > 6 : beat > .9 && distance(o.p, corner2(g, k.mine)) < .5 || beat > 4) {
        k.front = null;
        // Tossed up from the hand, and met half a second later. The drawing reads the stroke from `fate`, as it does the bot's in play.
        const way = fore(o.p), shot = Object.assign(flight([o.p[0] + way * .5, 1, o.p[2] + .3], [way * .55, 2.4, 0]), { name: 'Toss' }), p = place(shot, .5);
        Object.assign(g, { shot, yours: !k.mine, pause: 0, rally: 0, time: 0, impact: 0, gone: 0, fate: { f: shot, pick: g.pick, t: .5, p, again: 9, end: p, from: p } });
        o.aim = k.p = p;
        for (const q of both) q.legs = 1;
        highlight(s);
      }
    } else {
      g.ball = place(g.shot, g.time = min(.5, g.time + dt));
      o.next = .5 - g.time;
      if (!o.next) {
        const own = k.mine === k.to;
        send(easy(g, g.ball, k.mine, own), k.mine, own);
        g.previous = null;
      }
    }
    return true;
  }
  // The score's plate while there is no score: WARM-UP, and how long until the match.
  function plate(g, small) {
    const k = g.warmup, on = !!k && !k.end, n = on && max(0, Math.ceil(k.left));
    if (on && small.dataset) small.dataset.clock = n ? 'Match in ' + (n / 60 | 0) + ':' + ('0' + n % 60).slice(-2) : 'Last ball';
    for (const [name, is] of [['warm', on], ['swap', on && k.way < 0], ['soon', on && n < 11]]) small.classList?.toggle(name, is);
  }
  // The music before a match, on or off, always with a fade. music(s, true) may be called in every frame, by whatever comes
  // before the match, and the next to call it carries it on. music(s, false) ends it. Nothing is fetched while it would not be heard.
  function music(s, on, secs = on ? .8 : .9) {
    if (!on || !s.warmup || !window.heroPictures.music || sound.vol === 0 || s.silent || document.hasFocus?.() === false) return s.audio?.music?.('', 0, secs);
    if (!s.audio) {
      if (navigator.userActivation?.hasBeenActive === false) return;
      s.audio = sound();
      // On the page's first screen the hall itself is silent.
      s.audio.mute(s.silent || !s.game);
    }
    s.audio.music?.(s.warmup, MUSIC * window.heroPictures.tune ** 2, secs);
  }
  // The Music button and its level, both kept: true or false for on or off, a number for the level. 0 is off.
  function tuned(s, at) {
    const has = window.heroPictures;
    has.music = !!at;
    if (at && at !== true) has.tune = at;
    try {
      localStorage.setItem('squash.music', +has.music);
      localStorage.setItem('squash.musicvol', has.tune);
    } catch {}
    if (!at) music(s, false, .25);
    // In a paused warm-up it is heard for two seconds, as a knock on the wall is for the volume.
    else if (s.away && s.game?.warmup && !s.game.warmup.end) {
      music(s, true, .1);
      clearTimeout(s.taste);
      s.taste = setTimeout(() => s.away && s.game?.warmup && music(s, false), 2000);
    }
  }
  // Behind the page's first screen two bots play on, at the level that is picked: no score, no call, no sound (s.demo). The one
  // in your place is moved as you are and chooses as the bot does. With reduced motion or behind a dialog they stand still.
  function exhibit(s, g) {
    s.help = s.claim = s.case = s.star = g.tip = null;
    g.points = g.bot = 1;
    g.rank = s.level > 2 ? 3 : 2 - s.level;
    g.ease = max(0, 2 - s.level);
    g.vim = [.3, .7, 1, 1.6][s.level];
    s.release = 0;
    s.away = steady() || !!document.querySelector('dialog[open]');
    if (s.away) return;
    s.wake();
    if (g.pause ? g.server : !g.yours && !g.pick && g.time > .15) s.next ||= g.pause && g.peek() < .4 ? 'Lob' : 'Drive';
  }
  function game(s, t) {
    dial(s);
    if (!s.game && s.warmup != null && s.waiting && s.warmed !== s.level && !calm()) s.game = warmUp(s, t);
    // Without a warm-up the music of the first screen ends here.
    else if (!s.game) music(s, false);
    if (s.game?.warmup?.done) count3(s, t);
    if (s.game?.warmup?.count) {
      const shown = counting(s, s.game, t);
      if (shown) return shown;
    }
    if (!s.game) s.game = fresh(s, t);
    const g = s.game, dt = Math.round(limit((t - g.t) / 1000, 0, .08) * 1e6) / 1e6, { you, foe } = g;
    if (s.demo && (dt || !g.spot)) exhibit(s, g);
    if (!g.spot && s.report) say(s, g.warmup ? 'Warm-up' : g.server ? 'Your serve' : 'Bot serves');
    hail(s, g);
    if (s.reel?.beg > 0 && (!s.away || g.over)) {
      if (!dt && g.spot) return g;
      const beg = s.reel.beg -= dt;
      BEG.u = smooth(BEG.s, BEG.s - .28, beg);
      g.t = t;
      g.dt = dt;
      if (g.over || g.serving) s.wake?.();
      return g;
    }
    BEG.o = null;
    if (rolling(s)) {
      const shown = roll(s, g, t), { k, turned, gain, was, bot } = s.reel;
      if (shown) return shown;
      if (k) [s.asker, s.gain] = [bot, gain];
      s.reel = null;
      if (k && !turned) for (const o of [you, foe]) feel(g, o, (o === foe) !== !!s.asker, o === (s.asker ? foe : you) ? 'review' : 'call', 0, g.over ? 1e9 : max(g.pause + 2.3, g.w + .5));
      if (k) {
        s.case = null;
        if (turned) { rewind(s, g, k); g.reviewed = bot ? 2 : 1; }
        const whose = bot ? 'appeals' : 'reviews', [left, asked, won, extra] = g[whose];
        g[whose] = [left - !gain, asked + 1, won + !!gain, extra];
        if (turned) { s.ruled = turned; s.keyed = true; }
        else if (k.wait) g.stay -= k.wait;
      }
      if (!s.ruled) { say(s, was, true); if (k) mark(s, g, '', true); g.dt = 0; return g; }
    }
    if (!dt && g.spot) return g;
    g.dt = dt;
    g.t = t;
    if (g.over) {
      // The last point is held for a moment like any other (g.freeze).
      const lost = .86 * limit(g.freeze || 0, 0, dt);
      g.freeze -= dt;
      g.lag = (g.lag || 0) + lost;
      g.w = min(g.pause + (s.report ? 9 : .4), g.w + dt - lost);
      if (s.claim && !g.card && g.w - g.pause > 1.2) ask(s, true, '', true);
      else if (s.report) ending(s, g, dt);
      else g.dt = 0;
      return g;
    }
    // Frozen before the first key and whenever the court loses focus.
    if (s.away && g.spot) {
      if (!g.away && (!s.enter || s.duo)) {
        g.away = s.tag.dataset.call || ' ';
        g.stopped = t;
        g.ready = 0;
        say(s, s.menu ? '' : !s.waiting ? (s.idle ? 'Paused, you were away' : 'Paused') + ' · Any play key or Esc resumes' + (s.reel ? '' : ' · C changes level · R restarts') + ' · Q exits'
          : g.server ? 'You are amber, on the right · Press J to serve' : 'You are amber · Bot serves first · Press J to start');
      }
      g.dt = 0;
      return g;
    }
    if (g.away) {
      g.ready = s.report && g.shot && !g.pause && !s.ruled ? 3 * COUNT : 0;
      if (g.shot || g.server || g.warmup) say(s, g.away, !!g.pause);
      else say(s, 'Bot serves');
      g.away = '';
    }
    // Back in a rally: three, two, one, a ring closes on the ball, and then it moves again.
    if (g.ready > 0) { if (!((g.ready -= dt) > 0)) highlight(s); g.dt = 0; return g; }
    const score = word => say(s, word, !!g.pause);
    const send = (shot, yours, own) => {
      const hitter = yours ? you : foe, receiver = yours ? foe : you, name = shot.name;
      // Plant on the striking foot before pushing back out of the lunge.
      hitter.hit = g.w;
      hitter.vx *= .25;
      hitter.vz *= .25;
      hitter.contact = g.ball;
      warm(s, g);
      if (!s.away) shot.frame ? s.audio?.frame() : s.audio?.swing(name, shot.kmh, yours ? g.charge : 0, name !== 'Serve' && g.time < g.shot.floor?.t, name === 'Serve' ? 1 : g.rally + 1, name === 'Serve' || g.knock?.w === g.w ? 0 : rubs(g.ball));
      g.impact = 0;
      // How hard this hit looks, 0 to 1: your hold, or half as much at most for
      // the pace of the bot's shot and of a serve. It holds the picture still on
      // the strings, for up to 60 ms, and never past a third of the way to a wall.
      g.force = max(yours && name !== 'Serve' ? g.charge : 0, .5 * clamp((shot.kmh - 60) / 50));
      g.hold = min(.01 + .05 * g.force ** 2, .34 * shot.hits[0].t);
      g.from = [you, foe].map(o => [o.p, o.step]);
      g.previous = name !== 'Serve' && { shot: g.shot, time: g.time };
      g.shot = shot;
      g.swung = yours && g.pick && [g.pick, g.charge];
      g.pick = g.preview = g.tip = null;
      g.charge = g.at = 0;
      g.rally = name === 'Serve' ? 1 : g.rally + 1;
      g.time = 0;
      g.yours = yours;
      g.free = g.could = g.meet = g.win = g.miss = g.went = 0;
      g.spare = -9;
      g.line = 9;
      g.blocked = g.off = g.astray = g.round = g.aside = you.hand = foe.hand = 0;
      g.note = '';
      g.armed = g.scrape = false;
      g.sprung = 0;
      if (name === 'Serve') g.plunged = g.scraped = 0;
      g.glass = null;
      // Your hit, or a serve, hands amber back to the guide.
      if (yours && name !== 'Serve') g.hand = mix(g.hand || 0, g.own ? min(1, (g.steered || 0) / STEERED) : 0, .2);
      g.hand ||= 0;
      if (yours || name === 'Serve') g.own = g.steered = 0;
      if (name === 'Serve') { g.named = null; s.hush--; }
      else if (yours && !shot.fault && g.edge > .6) praise(s, g, 'Great get');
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
          s.struck = (s.struck || 0) + 1;
          g.habit = name === g.last ? g.habit + 1 : 1;
          g.last = name;
        }
        const read = name === 'Serve' ? 0 : min(3, g.habit - 1);
        g.rails = name === 'Drive' ? g.habit : 0;
        // Drops and boasts both drag the bot forward, so it counts them together.
        g.soft = name === 'Drop' || name === 'Boast' ? (g.soft || 0) + 1 : name === 'Serve' ? g.soft || 0 : 0;
        g.speed = SPEED[g.rank] - GIFT[g.rank] * g.hand + .2 * READS[g.rank] * read;
        g.delay = FIRST[g.rank] * ((name === 'Drop' ? .18 : name === 'Drive' ? [.23, .26, .34][g.ease] : [.22, .24, .27][g.ease]) - .06 * READS[g.rank] * read);
        if (g.rank < 3 && name !== 'Serve') g.delay += [.04, .07, .14][g.rank] * g.random();
        // Play it short while the bot already stands up the court and it is
        // on the ball early, with the whole court behind you to hit into.
        g.fed = (name === 'Drop' || name === 'Boast') && foe.p[2] > short + .5;
        g.got = you.dive === AIR;
        if (g.got) g.speed += HUNT;
        if (g.fed || g.got) g.delay *= .5;
        // It sees you set for a straight one along the wall, and goes early.
        const rail = name === 'Drive' || name === 'Drop' ? g.ball.hug || 0 : 0;
        g.speed += (g.ease ? .3 : .5) * rail;
        g.delay *= 1 - .25 * rail;
      } else {
        if (s.heldAim) s.aim = s.heldAim;
        g.since = g.w;
        if (!shot.fault) g.fast = max(g.fast, shot.kmh);
      }
      g.self = !!own;
      if (g.warmup) {
        const k = g.warmup;
        if (k.by !== yours) Object.assign(k, { by: yours, hits: 0, keep: g.random() < .5 ? 2 : 3 });
        k.hits++;
        // The feed is nobody's turn. A ball that went down or out was not given away.
        if (g.rally > 1) {
          k.kept = own || shot.fault ? (k.who === yours ? k.kept : 0) + 1 : 0;
          k.who = yours;
          k.had[+yours]++;
        }
        // It may go on for long: nobody tires, and no count is kept.
        g.rally = min(g.rally, 7);
        you.legs = foe.legs = 1;
      }
      // His own ball again. From here on it is one that comes to him.
      if (own) {
        if (yours && s.heldAim) s.aim = s.heldAim;
        g.since = g.w;
        if (!yours) { g.speed = SPEED[g.rank]; g.delay = .2; }
        g.yours = yours = !yours;
      }
      g.lean = g.soft >= 2 ? min(1.3, .45 * g.soft) : g.habit < 2 ? 0 : g.last === 'Lob' ? -1.1 : g.last === 'Drive' ? -.5 : g.last === 'Crosscourt' ? 0 : .45;
      g.target = shot.fault ? null : yours ? plan(g) : risen(g, shot) || shot.floor;
      const met = (wait, target = g.target) => !yours && !shot.fault && intercept({ ...g, pick: 'Drive', clear: T, wait, target });
      g.late = g.hug = g.wait = 0;
      // A shot picked early waits for the bounce if that ball is the better one and can be reached. Picked once
      // the ball is off the front wall, it is played as soon as it is within reach, in the air if it is.
      const cut = { ...g, pick: 'Drive', clear: T, wait: 0, see: 1 }, near = c => c && (c.air || c.t < shot.floor.t && C - abs(c.p[0] - C) < CLOSE + .07) && c.p;
      g.snug = !yours && !shot.fault && near(intercept(cut));
      let first = met(0);
      const spot = !yours && !shot.fault && cutoff(g, receiver), taken = spot && met(0, spot), early = taken && taken.t < shot.floor.t, keen = early && gift(taken, shot);
      const next = first && first.t < shot.floor.t && !keen && met(1);
      g.may = early && !taken.air && !keen;
      if (next && next.edge < .8 || first && g.snug) g.wait = 1;
      if (patient(first, next, shot)) { g.wait = 1; g.snug ||= first.p; }
      g.open = !!(first || next);
      g.tardy = 0;
      let tight = first?.p;
      g.hard = first && first.t < shot.floor.t && gamble(shot, first.t, tight) > .12 && (wayback(shot, tight, .1) ? 2 : 1);
      if (g.wait) tight = next?.p || tight;
      g.dying = tight?.dead > .4;
      g.meets = tight;
      if (tight && glued(tight) > .15 && (g.late = wayback(shot, tight))) g.target = { p: g.late.p, t: g.late.t - .055 };
      else if (tight && glued(tight) > .25) g.hug = tight;
      g.hug ||= g.snug || 0;
      g.easy = 0;
      if (!yours && !shot.fault && !keen && !g.late && (g.easy = offWall(shot)) && (g.easy = met(9, { p: g.easy.p, t: g.easy.t - .055 }) && g.easy)) {
        g.late = g.easy;
        g.wait = 1;
        g.target = { p: g.late.p, t: g.late.t - .055 };
      }
      if (!yours && keen) g.target = spot;
      else if (!yours && g.wait && !g.late) g.target = risen(g, shot) || g.target;
      g.base = g.target;
      g.cut = 0;
      const meeting = g.target && (yours ? g.target.p : place(shot, g.target.t + .07));
      g.clear = meeting ? clearSpot(hitter.p, receiver.p, meeting) : T;
      // Wrong-footed: already running, and away from where this ball is going.
      const to = g.target?.p || g.ball, rx = to[0] - receiver.p[0], rz = to[2] - receiver.p[2], speed = hypot(receiver.vx, receiver.vz);
      g.wrong = speed > 1.8 && receiver.vx * rx + receiver.vz * rz < -.5 * speed * hypot(rx, rz);
      if (!yours) counsel(g);
      if (!yours && !s.level && !g.warmup) g.tip = advise(g);
      if (own) yours = !yours;
      const flew = g.previous && !g.warmup && name !== 'Volley' && g.previous.time < g.previous.shot.floor?.t;
      score(name === 'Serve' ? yours ? 'Your serve' : 'Bot serves' : (yours ? 'You' : 'Bot') + ' · ' + (hitter.dive === AIR ? 'Diving ' + name.toLowerCase() : flew ? 'Volley ' + name.toLowerCase() : name));
    };
    const finish = (won, reason, swing) => {
      if (g.warmup) return lost(s, g);
      if (!s.ruled) {
        film(s, g);
        // Held up before a swing that never came: judged for that, not for an earlier miss.
        if (reason === 'Two bounces' && g.could > 0 && g.blocked > LAW.let) g.miss = 0;
        const mine = !g.yours, [near, far] = (mine ? [foe, you] : [you, foe]).map(o => distance(o.p, g.ball));
        let kept;
        try { kept = localStorage.getItem(BEST); } catch {}
        const miss = !swing && g.miss, k = miss || ['Let', 'Stroke', 'Two bounces'].includes(reason) ? { won, reason, miss, mine: miss ? miss.mine : mine, swing, near, far, held: g.blocked, could: g.could, win: g.win, spare: g.could < 0 ? -9 : g.spare, base: [won, reason], guided: !mine && !g.own, line: 9, wrong: misread(g), dead: g.time >= g.shot.dead, back: {
          g: { ...g, stat: [...g.stat], breakdown: Object.fromEntries(Object.entries(g.breakdown).map(([k, n]) => [k, [...n]])) },
          you: { ...you }, foe: { ...foe }, match: s.match, best, kept } } : null;
        if (k) k.effort = effort(s, k);
        if (k && swing) {
          const at = (mine ? foe : you).p;
          if (!swing.fault && swing.hits[0] === swing.wall) k.line = k.back.g.line = g.line = lane(at, swing);
          k.guided = false;
          k.win = k.back.g.win = g.win = near >= LAW.swing[0] && !(k.line < LAW.line) && wins(swing, at);
        }
        // Nobody is asked for a let after a swing that missed or a ball sent down: that is for a review.
        if (k && (!miss || reason === 'Let')) {
          [won, reason] = judged(eye(g, k));
          Object.assign(k, { won, reason });
          if (!swing && !miss && k.wrong && !g.win && (reason === 'Let' || k.held > .3 && !(g.could < 0) && reason === 'Two bounces')) g.note = footed(mine, reason === 'Let' ? 1 : 2);
        }
        s.refused = k && !k.miss && !swing && reason === 'Two bounces' && k.held > LAW.let - .05 && !(k.could < 0) && !(mine && (g.tardy || slipped(g))) ? 'No let ·' + (k.spare > 0 || k.spare < -7.5 ? '|' : ' Even with a clear run|') + (k.spare > 0 ? (mine ? 'you were' : 'the bot was') + ' held up too briefly' : k.spare < -8.5 ? (mine ? 'you were' : 'the bot was') + ' not going for it' : (mine ? 'you' : 'the bot') + ' could not have reached it') : '';
        s.case = won ? null : k;
        s.claim = contests(g, k) ? k : null;
      }
      // A lost ball is worth a look only if you were held up on the way to it.
      if (s.case) s.case.offer = open(s.case);
      // A point with nothing to rule on is not a case: it can be seen again (R), not reviewed (V).
      if (s.case && !s.case.offer) s.case = null;
      // A stroke costs you the point: time to read why and to ask, unless you queue your return.
      g.think = !s.demo && reason === 'Stroke' && s.case && g.reviews[0] ? THINK : 0;
      s.seen = (s.seen || 0) + (reason !== 'Let' && !s.ruled);
      s.star = !s.ruled && s.seen >= APART && !s.claim && !(s.case?.offer && g.reviews[0]) && standout(g, won, reason);
      const [ex, , ez] = g.ball;
      if (won && !erred(g) && reason === 'Two bounces' && /Drive|Cross|Lob/.test(g.shot.name) && ez < .3 && min(ex, W - ex) < .8) praise(s, g, 'Dying length');
      g.pause = g.w;
      for (const o of [you, foe]) o.stay = reason === 'Two bounces' && o === (g.yours ? foe : you) && !o.dive ? .74 : limit(.55 - g.w + o.hit, .2, .5);
      // The call is also written on the front wall, over one plain line that says
      // why. At a stroke or a let the striker is the player who was about to hit,
      // and `near` is how far the other stood from the ball. It is false once the
      // ball has died: the striker never got there, because the way was blocked.
      // The bar in each line marks where it may be set on two lines.
      const f = g.shot, what = f.name.toLowerCase(), mine = !g.yours, soft = reason === 'Let';
      const near = g.time < f.end && distance((mine ? foe : you).p, g.ball), spot = f.hits[f.hits.length - 1];
      g.called = [reason, won, g.note ? g.note : soft || reason === 'Stroke'
        ? near === false || g.miss && !soft ? soft ? (mine ? 'You were' : 'The bot was') + ' held up|on the way to the ball' : mine ? 'The bot blocked|your way to the ball' : 'You blocked the bot’s|way to the ball'
          : near < (soft || g.win || !(g.line < LAW.line) ? .95 : .72) ? (mine ? 'The bot was ' : 'You were ') + (soft ? 'too close|to ' : 'in the way|of ') + (mine ? 'your swing' : 'the bot’s swing')
          : (mine ? 'Your ' : 'The bot’s ') + (soft && !(g.line < 9) ? 'angled ' : '') + 'shot ' + (soft && g.line < 9 ? 'might' : 'would') + '|have hit ' + (mine ? 'the bot' : 'you')
        : reason === 'Two bounces' && f.dead ? (won ? 'Your ' : 'The bot’s ') + what + ' died|where wall meets floor'
        : reason === 'Two bounces' && s.refused ? s.refused
        : reason === 'Two bounces' ? won ? g.whiff?.f === f ? 'The bot swung and missed|your ' + what : 'The bot did not reach|your ' + what : mine && slipped(g) ? saying(slipped(g).why, ' ·|') : mine && g.tardy ? 'Too late ·|Pick your shot sooner' : 'You did not ' + (g.pick ? 'reach' : 'play') + '|the bot’s ' + what
        : (won ? 'The bot’s ' : 'Your ') + what + (f.frame > 1 ? ' had|no room to swing' : f.frame ? ' came|off the frame' : reason === 'Tin' ? ' hit|the front wall too low' : reason === 'Out' ? ' went above|the out line'
          : reason === 'Down' ? ' hit the floor|before the front wall'
          : spot.axis === 2 && spot.p[2] > C ? ' hit below|the service line' : ' was not|a good serve')];
      if (soft && g.miss) g.called[2] = (g.miss.mine ? 'You were' : 'The bot was') + (foiled(g.miss) > 1 ? ' held up ' + g.miss.held.toFixed(2) + ' s|before the swing' : ' crowded on the swing|' + g.miss.apart.toFixed(2) + ' m apart');
      if (s.ruled) for (const o of [you, foe]) feel(g, o, (o === foe) === !!s.asker === s.gain, 'review');
      else if (!s.demo && (reason === 'Stroke' || reason === 'Two bounces' && g.blocked > .15)) for (const o of [you, foe]) feel(g, o, (o === you) === won, 'call');
      s.aim = 0;
      s.next = null;
      s.held = '';
      g.tip = !s.level && !won && reason !== 'Let' ? ['', review(g, reason)] : null;
      prize(s, g, won, reason);
      g.pick = g.preview = null;
      g.armed = false;
      g.sprung = 0;
      g.charge = 0;
      g.best = max(g.best, g.rally);
      // A breather between points gives most of the legs back, not all.
      for (const o of [you, foe]) o.rest = [o.legs, mix(o.legs, 1, .6)];
      g.let = reason === 'Let';
      if (g.let && !s.away) s.audio?.point(false, reason, g, s);
      const first = !s.ruled && ended(g, won, reason);
      g.short = first === 'notup';
      if (g.let) { g.lets++; g.choose = false; mark(s, g, first, s.ruled); score('Let'); return; }
      // Tally clean winners and the loser's own mistakes. A stroke is neither.
      const own = reason === 'Two bounces' && (won ? erred(g) : g.whiff?.f === g.shot);
      if (reason === 'Two bounces' && !own) g.stat[won ? 0 : 1]++;
      else if (reason !== 'Stroke') g.stat[won ? 3 : 2]++;
      if (own) { if (!won) missed(g, g.breakdown); }
      else if (g.yours && reason !== 'Stroke') g.breakdown[g.shot.name][won ? 1 : 2]++;
      if (won) g.points++;
      else g.bot++;
      // One more review each time a game first reaches 10–10.
      if (g.points === 10 && g.bot === 10 && !g.reviews[3]) {
        g.reviews = [g.reviews[0] + 1, g.reviews[1], g.reviews[2], 1];
        g.appeals = [g.appeals[0] + 1, g.appeals[1], g.appeals[2]];
      }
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
        mark(s, g, first, s.ruled);
        applaud(s, g);
        score(reason + (won ? ' · You win' : ' · Bot wins'));
        return;
      }
      mark(s, g, first, s.ruled);
      applaud(s, g);
      score(reason + (won ? ' · You +1' : ' · Bot +1'));
      // Two points lost in a row without a key touched: the player has
      // stepped away. Hold the match for them instead of playing it out.
      g.idle = won || s.keyed ? 0 : (g.idle || 0) + 1;
      s.keyed = false;
      if (g.idle > 1) { g.idle = 0; s.idle = true; s.rest?.(); }
    };
    // J serves to a length, L lobs it high and soft, I hits it hard and low.
    const serve = kind => {
      gallery.stop?.();
      gallery.stop = null;
      for (const o of [you, foe]) if (o.real) { Object.assign(o, o.real); o.real = o.walk = 0; }
      g.pause = g.gone = g.rung = 0;
      s.film = [];
      g.shut = s.case?.offer && g.reviews[0] ? g.w : -9;
      g.reviewed = 0;
      s.case = s.claim = null;
      for (const o of [you, foe]) if (o.rest) o.legs = o.rest[1];
      you.rest = foe.rest = 0;
      g.serving = false;
      g.moved = g.set = g.fixed = 0;
      g.ball = startBall(g.side);
      // The good serve is the lob: off the front wall, on to the side wall over the receiver's
      // shoulder, and down into the back corner. The bot plays it more often the better it is,
      // and now and then hits one hard at your body. Only if it opens a match is
      // its first an easy one.
      const near = () => 2 * g.random() - 1, first = !g.server && !g.bot && !s.match, roll = first || g.random();
      const q = g.server ? kind === 'Lob' ? 0 : kind === 'Kill' ? 1 : .5 : first ? .3 : roll < [.6, .5, .35][g.ease] ? 0 : roll > .85 ? 1 : .5;
      // Where it is aimed, metres from the middle. Past about 2.5 the ball meets the side wall first.
      // Not every lob is a great one (owner, 26 Dec 2026: "slightly less perfect"): about one in three floats in short of the wall, where it can be hit. None at 2.2 to 2.6:
      // one that lands in the join of floor and wall is the hardest of all to dig out.
      const width = first ? .64 : q ? q < 1 ? (g.server ? 2.35 : 2.43 - .4 * g.ease) + .5 * near() : g.server ? 2.08 + .3 * near() : 1.18 + .4 * near() : (n => n < .33 ? 1.5 + 1.9 * n : 2.4 + .62 * n)(g.random());
      // Your length serve is safe. The hard one can dip under the service line, about one in twelve.
      // The lob is the safe serve: it drifts over the out line now and then, least often at Pro.
      const miss = q !== .5 && !first && (g.server || g.random() < [q ? .3 : .4, .8, 1][g.ease]) && g.random() < (q ? .08 : g.server ? [.02, .027, .034][g.ease] : .042) ? (q ? -1 : 1) * (.32 + .2 * g.random()) : 0;
      const wide = miss > .38;
      // He is struck from where he is drawn, already on his way to the T.
      const a = g.server ? you : foe, [ax, , az] = serviceStance(g.side);
      a.p = [ax - g.side * SWAY[0], 0, az + SWAY[1]];
      send(strike('Serve', g.ball, C - g.side * (wide ? 4 : width), first ? q : q + .08 * near(), 0, false, 0, first || wide ? 0 : miss || .1 * near()), g.server);
      [a.vx, a.vz] = [-g.side * SWAY[0] * 7, SWAY[1] * 7];
      g.tee = !BODY.serve || g.wound > .12 ? 0 : min(TEE, .34 * g.shot.hits[0].t);
      g.hold = max(g.hold, g.tee);
      g.low = BODY.serve ? 1 - (g.was || 0) : 0;
      g.pre = g.kind;
      g.kind = q < .2 ? 0 : q > .8 ? 2 : 1;
      g.pre = g.server ? g.kind : g.pre >= 0 ? g.pre : 1;
      g.wound = g.wind = g.cock = g.bob = 0;
    };
    // A call overturned on review: the same point, ended the other way.
    if (s.ruled) { finish(...s.ruled); s.ruled = null; g.dt = 0; return g; }
    g.w += dt;
    spaceCap(s);
    if (g.warmup && feeding(s, g, send));
    else if (!g.shot || g.pause) {
      // The moment the point is decided is held: time all but stops, then runs on.
      const lost = .86 * limit(g.freeze || 0, 0, dt);
      g.freeze -= dt;
      g.w -= lost;
      g.lag = (g.lag || 0) + lost;
      g.dt = dt - lost;
      const wait = g.w - g.pause, beat = wait + g.lag, a = g.server ? you : foe, b = g.server ? foe : you;
      if (g.due && beat > .78) land(s, g);
      if (g.think && (s.next || !s.case)) g.think = min(g.think, beat + .5);
      if (s.claim && !s.reel && beat > (s.case && g.reviews[0] ? 2.3 : 1.3)) ask(s, true, '', true);
      if (s.star && beat > (brink(g) ? 1.45 : 2.05)) encore(s, g);
      if (!g.rung && beat > 1.55 && brink(g)) s.audio?.brink?.(g.rung = brink(g));
      // Legs come back over the walk, and are what they will be by the serve.
      for (const o of [you, foe]) if (o.rest) o.legs = mix(...o.rest, smooth(.3, 2.2, wait));
      g.gone = smooth(.12, .38, wait) * (1 - (BODY.between ? a.got || 0 : g.mood?.[0] === 'pump' ? smooth(.85, 1.05, wait) : smooth(.55, .85, wait)));
      // Leave the call alone. Once the old ball fades, a fresh tap can
      // prepare the next serve. A direction held over from play cannot.
      if (g.shot && wait > .55 && g.server && !g.serving && !g.crossing && !g.asked) {
        g.crossing = true;
        highlight(s);
      }
      if (s.swap && s.swap !== g.side && !(g.server && g.wind < 0 && g.wind > -WINDUP - .01)) {
        g.side = s.swap;
        g.serving = false;
        g.crossing = true;
        g.choose = false;
        g.moved = 1;
        if (wait > 2.45) score('Your serve · ' + (g.side < 0 ? 'Left' : 'Right') + ' box');
      }
      s.swap = 0;
      // Two players in each other's way step past in the end, or the serve could be stuck for seconds.
      const free = beat > 1.5 && [99, 0, 99], pace = (o, goal, usual) => g.moved ? max(STROLL, distance(o.p, goal) / 1.6) : usual;
      if (g.fixed && g.w - g.fixed > 1.5) { g.fixed = 0; highlight(s); }
      // The game's own players come back for the game's own steps.
      const spot = o => ({ p: o.p, vx: o.vx, vz: o.vz, step: o.step }), walkers = [you, foe].map(o => o.real ? o.walk : spot(o));
      for (const o of [you, foe]) if (o.real) Object.assign(o, o.real);
      getUp(you, foe.p, g.dt);
      getUp(foe, you.p, g.dt);
      run(a, serviceStance(g.side), free || b.p, pace(a, serviceStance(g.side), 5.3 * spring(a)), g.dt);
      run(b, waits(g.side), free || a.p, pace(b, waits(g.side), 5 * spring(b)), g.dt);
      g.set = max(distance(a.p, serviceStance(g.side)), distance(b.p, waits(g.side))) < .1 ? g.set || beat : 0;
      // From here to the serve the walkers stand in for them. A diver gets up as the game has it.
      [you, foe].forEach((o, i) => { o.real = spot(o); if (!o.dive) Object.assign(o, walkers[i]); });
      // Still, then a walk that uses the time there is, not a rush and a wait.
      const stroll = (o, goal, other, due) => {
        if (!o.dive) run(o, beat < (o.stay || 0) ? o.p : goal, other, min(5.6 * spring(o), pace(o, goal, max(2.4, 1.3 * distance(o.p, goal) / max(.3, due - beat)))) * smooth(-.05, .3, beat - (o.stay || 0)), g.dt);
        // Both have arrived, a finger apart: he settles on the game's spot.
        const off = distance(o.p, o.real.p);
        if (!o.vx && !o.vz && !o.real.vx && !o.real.vz && off < .06) o.p = off < .001 ? o.real.p : between(o.p, o.real.p, 1 - exp(-g.dt / .08));
        o.walk = spot(o);
      };
      stroll(a, serviceStance(g.side), free || b.p, 1.1);
      stroll(b, waits(g.side), free || a.p, 1.4);
      if (BODY.serve) g.kind = g.server ? s.next ? ['Lob', 'Drive', 'Kill'].indexOf(s.next) : -1 : !g.bot && !s.match ? 1 : g.peek ? (roll => roll < [.6, .5, .35][g.ease] ? 0 : roll > .85 ? 2 : 1)(g.peek()) : -1;
      if (wait > .48) {
        const [x, , z] = a.p;
        // What the server does with the wait: a bounce or two of the ball if there is time for
        // them, then the racket goes back, and once the moment of the strike is known the ball
        // is tossed up: `wound` is how long it is in the air.
        if (!g.server || !s.next) g.asked = 0; else if (!g.asked) { g.asked = beat; g.picked = s.next; g.serving = false; } else if (g.wind < 0 && g.wind > -WINDUP - .01) s.next = g.picked; else g.picked = s.next;
        const at = max(2.45 + (!g.server && brink(g) ? .35 : 0), g.think || 0, g.asked ? g.asked + WINDUP : 0, (g.set || beat) + GRACE), off = distance(a.p, serviceStance(g.side)), due = min(beat - at, (.1 - off) / 2.5);
        g.was = g.cock || 0;
        g.cock = BODY.serve && (!g.server || s.next) && off < .5 ? smooth(-WINDUP, -.16, due) : 0;
        g.wind = BODY.serve && (!g.server || s.next) && off < .5 ? limit(due, -1, -.001) : 0;
        g.wound = g.wind > -TOSS && g.wind < 0 ? g.wound || -g.wind : 0;
        if (beat < (g.mood?.[0] === 'pump' ? 1.15 : .9)) g.tap = 0;
        else if (BODY.between && !g.tap && off < .1) g.tap = [beat, g.still ? 0 : limit((at - .6 - beat) / .5 | 0, 0, 2), 0];
        const [from, n] = g.tap || [0, 0], u = beat - from - .12, end = .5 * n, down = n && u < end + .16 ? smooth(-.12, 0, u) * smooth(end + .16, end, u) : 0;
        const each = u > 0 && u < end ? u % .5 : 0, fall = each < .2 ? 1 - (each / .2) ** 1.4 : 1 - (1 - (each - .2) / .3) ** 1.8;
        if (n && g.tap[2] < n && u > .2 + .5 * g.tap[2]) { g.tap = [from, n, g.tap[2] + 1]; s.audio?.hit('floor', 2); }
        g.bob = down;
        const w = g.wound > .2 ? -g.wind / g.wound : 0;
        const [kx, ky, kz] = between(HELD[+(g.side > 0)], STRIKE[+(g.side > 0)], g.cock);
        g.ball = [x + kx, ky - .2 * down - (ky - .23) * (1 - fall) + 4.9 * g.wound ** 2 * w * (1 - w), z + kz];
      }
      if (beat > 2.45 + (!g.server && brink(g) ? .35 : 0) && !(beat < g.think) && g.set && beat > g.set + GRACE) {
        if (!g.server) { if (s.waiting) g.pause = g.w - 1.5; else serve(); }
        else {
          if (s.next && beat < (g.asked || beat) + WINDUP);
          else if (s.next) {
            const pick = s.next;
            s.next = null;
            g.asked = 0;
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
      if (s.dive && !auto && !f.fault && !leaping(you)) {
        // A shot key chooses the shot. Space alone lobs, to buy the time to get up.
        g.armed = true;
        if (!g.pick) s.next ||= 'Lob';
        g.leap = g.preview = null;
      }
      s.dive = false;
      if (!auto && !(g.glass?.f === f && g.glass.pick === g.pick && g.time < g.glass.t - 1e-6)) {
        // Is the back wall boast on, and is it the only shot left? Asked ten times a second.
        // It is on from the moment a ball comes off the front wall that will end up deep behind
        // you. Waiting until it is past you would leave a quarter of a second to press. With no shot chosen, the
        // others are gone when a drive asked for a moment from now would be late.
        const could = (pick, react) => !!intercept({ ...g, pick, react, armed: false, leap: null }), was = g.glass;
        const on = !leaping(you) && g.time > f.wall?.t && !!rescue(f) && could(BACK);
        const told = g.told, only = on && (told?.f === f && told.to === BACK || !(g.pick && g.pick !== BACK ? could(g.pick) : could('Drive', g.time + .2)));
        g.glass = { f, pick: g.pick, t: g.time + .1, on, only, kept: heeded(g) };
        counsel(g);
        g.glass.only = on && g.told.to === BACK;
        if (was?.on !== on || was?.kept !== g.glass.kept || told !== g.told) highlight(s);
      }
      // The invitation to press again comes down once a second press could no longer get there.
      if (!auto && !g.pick && g.whiff?.f === f && g.whiff.on) { const was = g.whiff.on; if (second(g) !== was) highlight(s); }
      if (g.nope && (g.glass?.on || g.w - g.nope > 1.6)) { g.nope = 0; highlight(s); }
      const kept = s.next === BACK && !auto && !g.glass.on && !leaping(you) && early(g);
      if (kept) s.next = null;
      if (s.next === BACK && !auto) {
        if (!g.glass.on || leaping(you)) { s.next = null; g.nope = g.w; highlight(s); }
        else { g.armed = false; g.leap = null; }
      }
      if (s.next && !auto) {
        if (!g.pick) {
          g.at = g.time;
          g.tardy = g.open && g.at > REACT ? 2 : 0;
          if (g.at > f.wall?.t) {
            const swing = { ...g, pick: s.next, wait: 0, see: 1 }, spot = f.floor && cutoff(g, a), now = intercept({ ...swing, target: spot || f.floor });
            const later = now?.t < f.floor?.t && intercept({ ...swing, target: g.late ? g.target : f.floor, wait: 9 }), tight = patient(now, later, f);
            g.wait = tight || letBy(now, later, f) ? 9 : 0;
            if (g.wait || !(now?.t < f.floor?.t)) g.target = g.late ? g.target : risen(g, f) || f.floor;
            else g.target = spot || g.target;
            g.base = g.target;
            if (tight) g.snug ||= now.p;
          }
          // The keys held on the way to the ball are spent by the shot key.
          g.stale = '' + (s.dir || [0, 0]);
        }
        g.pick = s.next;
        s.next = null;
        if (g.easy && g.late === g.easy && g.wait) { g.target = g.base = g.pick === 'Boast' && brisk(f) || { p: g.easy.p, t: g.easy.t - .055 }; g.preview = null; }
      }
      if (kept) s.next = BACK;
      // E while the picked shot waits for the ball: he volleys it, and his feet go there at once. From before the pick it is spent. Nothing else asks for a volley: walking never does.
      if (s.cut && !auto && g.pick && g.pick !== BACK && !g.armed && !f.fault && g.time < f.floor?.t) {
        g.cut = s.cut;
        g.wait = 0;
        g.target = cutoff(g, a) || g.base;
        g.preview = null;
      }
      s.cut = 0;
      if (diving(g) && (g.pick === 'Kill' || g.pick === BACK)) g.pick = 'Drive';
      if (g.armed && !(g.leap?.again > g.time)) g.leap = timing(g);
      if (auto && !(g.lost?.f === f && g.time < g.lost.t - 1e-6)) {
        const miss = !intercept(g);
        // Its choice is read off the shot, not drawn, so a rally without the boast is the rally it was.
        // Beaten: it may turn and dig the ball off the back wall. It seldom does.
        if (miss && !g.scrape && !g.sprung && !foe.dive && rescue(f) && (g.lost?.f !== f || g.lost.roll === undefined) && intercept({ ...g, scrape: true })) {
          g.lost = { f, roll: f.end * 1e4 % 1 };
          g.scrape = g.lost.roll < .1;
        }
        g.lost = { f, t: g.time + .1, miss: miss && !g.scrape, roll: g.lost?.f === f ? g.lost.roll : undefined };
      }
      if (auto && g.lost.miss && !f.fault && !foe.dive && !g.sprung && g.judged !== f && g.lost.t === g.time + .1) {
        const leap = timing(g);
        if (leap.at < g.time + .11) {
          g.judged = f;
          if (leap.at > g.time - .03 && dares(g, leap)) { g.sprung = g.random() < TARDY ? 1.13 : 1; g.leap = leap; g.lost.miss = !intercept(g); }
        }
      }
      if (auto && g.sprung && !(g.leap.again > g.time)) g.leap = timing(g);
      const dir = s.aim || 0;
      if (!auto && g.pick && !f.fault) {
        // Power builds while the key is held, counted from the bot's swing.
        g.charge = diving(g) ? 0 : clamp(((s.held ? g.w : s.release ?? g.w) - max(s.press ?? 0, g.since)) / .45);
        s.audio?.wind(g.charge);
        const key = g.pick + dir + (g.charge * 6 | 0);
        if (g.preview?.key !== key || g.time >= g.preview.retry) {
          g.preview = forecast(g, dir, key);
          if (g.tardy > 1) g.tardy = +!g.preview.contact;
          score((diving(g) ? (g.armed ? spent(g.you) : you.way[5]) < 1 ? 'Tired dive · ' : 'Diving · ' : g.preview.contact ? 'Ready · ' : 'Chasing · ') + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : ''));
        }
      }
      const [dx, dz] = s.dir || [0, 0];
      if (g.stale !== '' + [dx, dz]) g.stale = 0;
      const manual = (dx || dz) && !g.stale && (auto || !g.pick);
      // Once steered, amber is yours until your next hit: the guide to the T stays off.
      if (manual && (g.steered = (g.steered || 0) + dt) > OWNED) g.own = 1;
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
        const p = g.ball, flat = a.dive, hit = pursue(g, a, b, step, manual && steer);
        if (a.dive && !flat) {
          a.strain = strain(g, a);
          a.fumble = +(g.random() < mix(NEARLY, BARELY, a.strain));
        }
        if (hit) gauge(g, p, g.time, a);
        if (!auto && a.fumble && leaping(a) && g.time >= g.leap?.t && g.flub?.f !== f && distance(a.p, p) < SPAN) {
          g.flub = { f, t: g.time, p: [...p], why: ['Dive missed', a.strain > .5 ? 'At full stretch' : ''] };
          s.audio?.miss();
          highlight(s);
        }
        if (hit) g.miss = 0;
        // What stood between him and this swing, kept if it misses or the ball goes down or out (g.miss).
        const lapse = () => ({ mine: !g.yours, w: g.w, held: g.blocked, apart: distance(a.p, b.p), clear: distance(b.p, p) > 1.1 });
        if (g.flub?.f === f && g.flub.t === g.time) g.miss = lapse();
        // A ball that clings to the side wall: he misses it clean, or the head clips the wall and the ball is
        // missed or only scraped. More often the tighter it is and the less time he had; a boast is safer.
        const early = hit && !leaping(a) && g.time < f.floor?.t, cling = hit === 'bounce' && !early && !leaping(a) ? glued(p) : 0;
        const luck = (g.warmup ? .16 : 0) + (early ? clip(g, p, auto ? .2 : g.charge, hit === 'air') : cling > CLINGS ? .34 * (g.random() / (.34 * cling * mix(1.4, .25, max(poise(p), p.set || 0)) * (auto ? [.3, .6, 1.3][g.ease] : [.85, .55, .35, 1.2][g.rank] * mix(.75, 1.25, g.charge) * (g.pick === 'Boast' ? .5 : 1)))) ** .4 : 9);
        const knock = luck > .08 && luck < .34;
        if (knock) { g.knock = { p: [p[0] < C ? 0 : W, p[1], p[2]], w: g.w, early, own: !auto }; }
        // Every swing that misses here was at a ball on the wall: the wall is heard, not the air.
        if (luck < .34) s.audio?.knock(max(.5, rubs(p)), auto ? .4 : g.charge);
        if (luck < .16) {
          const edge = stretch(a, p), meant = auto ? reply({ ...g, random: () => .5 }, p, edge) : playerShot(g.pick, p, dir, edge, power(g));
          let stop = g.warmup ? '' : call(b.p, p, meant);
          if (stop === 'Let' && wins(meant, b.p)) { stop = 'Stroke'; g.win = true; }
          // Three times in ten he keeps his balance and may have a second go; else the ball has died by then.
          const steady = g.random() < .3;
          g.whiff = { f, name: meant.name, t: g.time, steady, back: g.time + (steady ? auto ? .75 : AGAIN : 1.8), p: [...p], why: !auto && faulted(g, hit, knock, p) };
          if (auto) [g.target, g.duff] = [g.duff, 0];
          else {
            g.pick = g.preview = null;
            if (g.cut) [g.target, g.cut] = [g.base, 0];
            g.charge = 0;
            // Lost his balance: was that all that stood between him and a second swing?
            g.whiff.lost = !steady && !!retry(g, 'Drive', g.time + AGAIN);
          }
          if (!stop) g.miss = lapse();
          Object.assign(a, { hit: g.w, contact: beside(p), vx: a.vx / 4, vz: a.vz / 4 });
          // Crowded, or held up too long on the way: called at once.
          if (stop || g.blocked > .3) { stop ? finish(!g.yours, stop, meant) : finish(false, 'Let'); break; }
          score((auto ? 'Bot' : 'You') + (knock ? ' · Hit the wall' : ' · Missed'));
          if (!auto && second(g) && a === you) s.audio?.again?.();
          highlight(s);
          continue;
        }
        if (g.time >= f.end) {
          g.win = bested(g, auto, dir);
          finish(f.fault ? !auto : auto, f.fault || 'Two bounces');
          break;
        }
        if (!hit) continue;
        const edge = g.edge = stretch(a, p), dove = leaping(a), get = auto ? dove && g.random() < .75 ? 'Lob' : 'Drive' : g.rank === 2 && !dove && outOf(p, g.pick) && (escape(g) || outOf(p, g.pick)) || g.pick, q = dove ? .2 : power(g);
        let shot = (auto || s.demo) && !dove ? reply(auto ? g : { ...g, yours: true, you: foe, foe: you, habit: 0, rails: 0, soft: 0, got: 0, fed: 0 }, p, edge)
          : playerShot(get, p, auto ? -fore(p) : dir, edge, q, ...slip(g, get, p, edge, min(1, q), a.legs, dove ? SAFE : 1, q - .4));
        if (dove) {
          a.dive = AIR;
          a.met = 1;
          if (auto) g.scraped = 1;
          // One that would go out or down is played clean, or scooped up as a lob if it cannot be.
          if (shot.fault) shot = [get, 'Lob'].map(n => playerShot(n, p, auto ? -fore(p) : dir, edge, q)).find(w => !w.fault) || shot;
        }
        if (dove) shot = buoy(shot, a.strain);
        if (knock) shot = Object.assign(scrape({ ...shot, name: 'Drive' }, 1), { name: shot.name, scoop: 0 });
        let stop = g.warmup ? '' : call(b.p, p, shot);
        // A let for the swing or an angled shot is a stroke if the shot was a winner (rules 8.9.1, 8.11.2).
        if (stop === 'Let' && wins(shot, b.p)) { stop = 'Stroke'; g.win = true; }
        if (stop) finish(!g.yours, stop, shot);
        else {
          g.air = hit === 'volley';
          // Struck before the bounce, yours and the bot's; and every stroke but a serve, yours and the bot's.
          if (!g.warmup) { const by = +g.yours; g.volleys[by] += +(g.time < f.floor?.t); g.volleys[2 + by]++; }
          const out = lucky(g, !dove ? framed(g, shot, edge, p) : shot, auto ? .25 : g.charge), miss = out.fault && lapse();
          if (miss && g.blocked > .3) { g.miss = miss; finish(false, 'Let'); break; }
          send(out, !g.yours, again(g, out, !g.yours));
          g.miss = miss;
        }
      }
    }
    if (g.previous && g.time > .22) g.previous = null;
    for (const o of [you, foe]) if (o.dive > AIR + .08 && !o.fell) { o.fell = 1; if (!s.away) s.audio?.fall?.(); }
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

  // The colours to choose from: a name, the colour on the court, on a panel, and the figure's where it is not the court's.
  // Each is clear of the court's mint and the target's red, to a colour-blind eye too. A pick is kept, and sent, as its place here: add at the end.
  const COLOURS = [['Amber', AMBER, '#ffca83', '255,197,111'], ['Lemon', '248,252,131', '#f8fc83'], ['Blue', '92,152,255', '#5c98ff'], ['Lilac', '210,184,255', '#d2b8ff'], ['Pink', '255,102,184', '#ff66b8']];
  const PICK = 'squash.colour', SITE = window.heroPictures;
  try { SITE.colour ??= +localStorage.getItem(PICK); } catch {}
  if (!COLOURS[SITE.colour]) SITE.colour = 0;
  let YOURS = AMBER, THEIRS = mint, KIT = COLOURS[0][3];
  // Dress the two for this frame: you in your pick, the bot in mint, the other player in `its`. The ball is nobody's and stays amber.
  function wear(s, its) {
    const you = COLOURS[SITE.colour], foe = its !== SITE.colour && COLOURS[its], worn = you[2] + (foe ? foe[2] : '');
    [, YOURS, , KIT = YOURS] = you;
    THEIRS = foe ? foe[1] : mint;
    const root = s.worn !== worn && s.tag?.closest?.('dialog');
    if (!root) return;
    s.worn = worn;
    root.toggleAttribute('data-worn', !!(SITE.colour || foe));
    root.style.setProperty('--you', you[2]);
    root.style.setProperty('--bot', foe ? foe[2] : '#9df4de');
  }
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

  // The dark room round the glass court, in court metres. In play it is one still picture, faintly
  // lit. After a point the light comes up and those who clap are drawn again.
  const ROWS = 4, AISLE = 7.1, LIT = [.7, .58, .5], seat = n => [.95 + .85 * n, .1 + .48 * n], arena = {}, luck = n => (n = sin(n) * 43758.5) - Math.floor(n);
  const shade = (a, to = PALE) => 'rgb(' + [4, 14, 27].map((n, i) => n + (to[i] - n) * a | 0) + ')';
  // What they wear, mostly dark, and their faces.
  const WEAR = [[104, 117, 136], [68, 78, 98], [133, 101, 106], [112, 128, 123], [195, 205, 210], [124, 117, 107]], SKIN = [[219, 189, 171], [187, 154, 135], [135, 107, 94], [207, 175, 156]], HAIR = [171, 161, 154];
  // The level from which each seat is taken: people come in twos and threes, first near the court.
  // By side and row, from the front row up, the far end first. Then the row behind the front wall.
  const TAKEN = ['100-112', '211-002', '222-112', '112-222', '211-000', '200-112', '112-222', '222-211', '2110021122'];
  const seats = () => {
    const all = [];
    const add = (x, y, z, way, row, light) => {
      const n = all.length + 1, [a, b, d, e] = [12.9, 78.2, 37.7, 91.3].map(m => luck(n * m));
      // Along the row they face the court, turned a little to the front wall, where the ball goes.
      all.push({ x, y, z: z + .05 * (a - .5), way, row, a, b, d, tall: .95 + .1 * e, turn: way ? .85 + .3 * (e - .5) : 0, tone: light * (.62 + .6 * d), wear: WEAR[e * 6 | 0], skin: SKIN[(a * 7 + b * 5 | 0) % 4] });
    };
    const from = (i, n) => { all[all.length - 1].from = +TAKEN[i][n]; };
    for (let x = .35, n = 0; x < W; x += .63) { add(x, -.42, L + 1.2, 0, 9, .1); from(8, n++); }
    // The back row first and the far end first, so whoever is nearer covers who is behind.
    for (let row = 6; row--;) for (const way of [1, -1]) for (let n = 0; n < 11; n++) {
      const [out, up] = seat(row), z = L - .15 - n * .8;
      if (abs(z - AISLE) > .45) { add(way > 0 ? -out : W + out, up, z, way, row, .3 - .036 * row); if (row < ROWS && n < 7) from(way > 0 ? row : row + 4, n); else all[all.length - 1].from = luck(7 * n + 3 * row + way) > .22 ? 2 : 3; }
    }
    return all;
  };
  // The open air's stand is behind the front wall: the ends of its rows, faces to us, past the glass on both sides.
  const few = () => [2, 1, 0].flatMap(row => [1, -1].flatMap(way => [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(n => {
    const [a, b, d, e, f] = [12.9, 78.2, 37.7, 91.3, 55.1].map(m => luck((n + 7 * row + 31 * way + 40) * m)), x = .15 + .62 * n + .3 * (row % 2);
    return f < .2 ? [] : { x: way > 0 ? -x : W + x, y: .35 + .48 * row, z: L + 1.5 + .8 * row, way, row, a, b, d, tall: .95 + .1 * e, turn: -TAU / 4, tone: (.34 - .03 * row) * (1 - .07 * n) * (.62 + .6 * d), wear: WEAR[e * 6 | 0], skin: SKIN[a * 4 | 0] };
  })));
  // Someone in a seat, jointed in metres and seen through the same camera as the court, so from behind one shoulder.
  // `rise` and `arms` go from 0 to 1, `arms` also to -1: clapping before the chest.
  // `step`, for one who walks, is how far the near foot is ahead, in metres.
  const fan = (c, o, put, [rise, arms, clap], step) => {
    const high = arms > 0 && o.d < .6;
    arms = abs(arms);
    const { k, way, a, b, d } = o, t = o.tone * o.lit, up = .42 * rise, hip = .5 + up, keen = way && b > .84 ? 1 - rise : 0, top = hip + .5 - .13 * keen, l = .02 + .06 * a + .13 * keen;
    const face = way ? [way * cos(o.turn), sin(o.turn)] : [0, -1], side = way ? [way * face[1], -way * face[0]] : [1, 0];
    // `f` metres ahead of the seat, `h` to the side nearer the eye, `y` up.
    const at = (f, h, y) => put(o.x + face[0] * f + side[0] * h, o.y + y * o.tall, o.z + face[1] * f + side[1] * h);
    const path = (wide, tone, ...p) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.lineWidth = wide * k; c.strokeStyle = shade(tone, col); c.stroke(); };
    let col = PALE;
    c.lineCap = c.lineJoin = 'round';
    for (const h of [-.11, .12]) {
      const w = step == null ? 0 : h > 0 ? step : -step, up = step == null ? 0 : max(0, .07 - .3 * abs(w));
      path(.14, t * .6, at(0, h, hip), at(mix(.44, .03, rise) + .55 * w, h * 1.2, mix(.53, .5, rise) + up / 2), at(mix(.4, .02, rise) + w, h * 1.2, .05 + up), at(mix(.5, .12, rise) + w, h * 1.2, .04 + up));
    }
    const arm = h => {
      const n = abs(h) / h, rest = step != null ? [[-.5 * n * step, .23, top - .34], [.08 - 1.1 * n * step, .2, top - .58]] : (d < .25 ? [[.12, .24, top - .34], [.24, -.04, top - .3]] : [[.12, .25, top - .36], [.36, .1, hip + .12]]).map((r, i) => between(r, [[.36, .2, hip + .16], [.5, .06, hip + .12]][i], keen));
      const go = high ? [[.12, .3, top + .06], [.16, .24 - .05 * b, top + .3 + .14 * b]] : [[.22, .22, top - .28], [.36, .03 + .05 * clap, top - .08]];
      const [elbow, hand] = rest.map((r, i) => at(...r.map((m, j) => mix(m, go[i][j], arms) * (j === 1 ? n : 1))));
      col = o.wear;
      path(.085, t * 1.25, at(l, h, top - .09), elbow, hand);
      col = o.skin;
      path(.09, t * 2, hand, hand);
    };
    if (arms) arm(-.2);
    // Shoulders and back.
    const back = [at(l, -.18, top - .08), at(l, .19, top - .08), at(-.02, .14, hip), at(-.02, -.12, hip)];
    col = o.wear;
    path(.17, t, ...back, back[0]);
    c.fillStyle = shade(t, col);
    c.fill();
    // The light of the court along the shoulders.
    path(.045, 1.9 * t, at(l + .07, -.16, top - .02), at(l + .07, .17, top - .02));
    arm(.2);
    // The head turns more than the shoulders do. Hair covers what faces away.
    const turn = way ? o.turn + (d > .8 ? -1.1 : .35 * (a - .3)) : 0, ahead = way ? [way * cos(turn), sin(turn)] : [0, -1];
    const [x, y] = at(l + .05, 0, top + .15), [u, w] = put(o.x + face[0] * (l + .05) + ahead[0] * .1, o.y + (top + .15) * o.tall, o.z + face[1] * (l + .05) + ahead[1] * .1), far = ahead[1] > 0;
    path(.1, t * 1.3, at(l, 0, top - .04), [x, y]);
    const round = (m, r, tone) => { c.beginPath(); c.ellipse(x + (u - x) * m, y + (w - y) * m - (tone === hair) * .02 * k, r * k, r * 1.2 * k, 0, 0, TAU); c.fillStyle = shade(tone, tone === skin ? o.skin : HAIR); c.fill(); };
    const hair = t * (.35 + 1.5 * a ** 5), skin = t * 2.5;
    for (const [m, r, tone] of far ? [[.25, .094, skin], [-.22, .1, hair]] : [[-.25, .1, hair], [.2, .092, skin]]) round(m, r, tone);
    if (a < .12) path(.03, hair, [x + (u - x) * .6, y + (w - y) * .6 - .04 * k], [x + (u - x) * 1.8, y + (w - y) * 1.8 - .03 * k]);
  };
  // Before a game ball, and until it is over, the light goes down on everything but the court, SHADE of the way: the crowd leans in, and is seen to.
  // The last point of a match puts it out.
  const SHADE = .5, veil = g => g.over ? isFinal(g) ? mix(SHADE, 1, finalCue(g, 0, .2)) * (1 - (g.points > g.bot ? 1 : .4) * finalCue(g, .9, 1.6)) : SHADE * (1 - smooth(.1, .9, g.w - g.pause)) : brink(g) && SHADE * (g.pause ? smooth(1.4, 2, g.w - g.pause + (g.lag || 0)) : 1);
  // Champion's court. Its light comes out of its own edges: the foot of every wall, the posts and the top of the glass.
  // One picture, drawn again only when the view changes; the sheen on the glass is drawn over it.
  function final(P, put, sheet, m, dpr, v, w, reel, lay) {
    // The sheet is as wide as the court and its glow, no more.
    const { width, height } = c.canvas, x0 = max(0, put(0, 0, 0)[0] - 9 * dpr | 0), span = min(width, put(W, 0, 0)[0] + 9 * dpr | 0) - x0, u = P.scale(L), tag = [arena.event[0], arena.home, reel, width, height, put(0, 0, 0), put(W, front, L)].join();
    if (span < 1) return;
    if (arena.final !== tag) {
      arena.final = tag;
      const page = c, unit = dpr / m.a;
      c = sheet('edges', x0, 0, span, height, x0, span, height);
      arena.under();
      c.transform(m.a, 0, 0, m.d, m.e, m.f);
      fill([P(0, 0, 0), P(0, 0, L), P(W, 0, L), P(W, 0, 0)], fade(P(C, 0, L), P(C, 0, 0), ink('28,84,150', .3), ink('28,84,150', .1)));
      // Strip on strip, each a little wider: the light falls off along the floor and up the glass.
      for (let i = 1; i < 21; i++) {
        const n = 1.5 * (i / 20) ** 1.5, a = ink('150,235,236', .0105);
        for (const [x, d] of [[0, 1], [W, -1]]) {
          fill([P(x, 0, 0), P(x, 0, L), P(x + d * n, 0, L), P(x + d * n, 0, 0)], a);
          fill([P(x, 0, 0), P(x, 0, L), P(x, .8 * n, L), P(x, .8 * n, 0)], a);
        }
        fill([P(0, 0, L), P(W, 0, L), P(W, 0, L - n), P(0, 0, L - n)], a);
        fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, .7 * n), P(0, 0, .7 * n)], a);
      }
      c.lineJoin = 'round';
      for (const [wide, a] of [[13, .05], [7, .09], [3.4, .3]]) for (const x of [0, W]) line([P(x, rear, 0), P(x, 0, 0), P(x, 0, L), P(x, front, L), P(x, rear, 0)], ink('190,246,240', a), wide * unit);
      const type = size => { c.font = '600 ' + size * u + 'px Display,Arial,sans-serif'; };
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = ink(HOT, .62);
      // The board. Where the wall is too narrow for words the call of a point is written in its place, and a replay has its label there.
      if (!reel && !arena.zone && W * u / unit > 200) {
        type(.24);
        c.letterSpacing = .06 * u + 'px';
        c.fillText(arena.event[0] + ' ' + arena.event[1] + ' · FINAL', ...P(C, front + .42, L));
        c.letterSpacing = '0px';
      }
      c.restore();
      c = page;
    }
    c.save();
    c.globalAlpha = v;
    lay();
    c.drawImage(arena.edges.canvas, x0, 0);
    c.transform(m.a, 0, 0, m.d, m.e, m.f);
    // A sheen leans along each side wall, from the front to the back in 14 s, one wall half a turn behind the other.
    for (const x of [0, W]) {
      const n = calm() ? .4 : (w / 14 + x / W / 2) % 1, z = mix(L + 1.6, -1.6, n), [a, b] = P(x, 1.4, z), wide = 1.1 * P.scale(z) * (z > 0 ? 1 : 1 + .2 * z);
      fill([P(x, 0, 0), P(x, front, 0), P(x, front, L), P(x, 0, L)], fade([a - wide, b - .4 * wide], [a + wide, b + .4 * wide], ink('190,246,240', 0), ink('190,246,240', .06), ink('190,246,240', 0)));
    }
    c.restore();
  }
  // The hall before a match, by `u`, the seconds since its level was first looked at. Each level has its own share of the people
  // there already, light on them (at first, and up), and time for the lamps.
  const HALL = [
    { there: .7, dark: .7, lit: .95, air: .34 },
    { there: .7, dark: .28, lit: .95, air: .42 },
    { there: .68, dark: .42, lit: .98, air: .5 },
    { there: .67, dark: .34, lit: .5, air: .05 }
  ], FULL = 7.6;
  function hallOf(s, g, tier) {
    const f = s.fill, now = g.t, ago = at => at ? max(0, now - at) / 1000 : 0;
    if (!f) return null;
    const n = max(tier, min(3, s.level || 0)), h = HALL[n], still = calm(), u = still ? 99 : ago(f.since[s.level || 0]);
    if (g.shot && !s.demo) f.cut ||= now;
    // Start pressed: the light of the look round goes down to the light of play.
    const v = 1 - (f.out ? still ? 1 : smooth(0, .9, ago(f.out)) : 0), cut = f.cut ? still ? 1 : smooth(0, .5, ago(f.cut)) : 0;
    if (!v && (u > FULL || cut === 1)) return s.fill = null;
    const lamp = k => max(1 - v, Math.round(8 * (n > 1 ? smooth(1 + .8 * k, 1.7 + .8 * k, u) : smooth(.3, 1.7, u))) / 8);
    return { n, u, v, cut, lamp, busy: u < FULL, up: mix(h.dark, h.lit, smooth(0, 2, u)), air: h.air * smooth(0, 2, u) * v, edge: n > 2 ? max(1 - v, mix(.22, 1, smooth(4.6, 6.6, u))) : 1, lamps: [0, 1, 2, 3].map(lamp).join('') };
  }
  // Who comes in, how and when: from the top of the aisle, or along the row out of the dark at either end of it, two or three
  // to a half row, whoever sits farthest in first. The row behind the front wall comes in from its two ends.
  function comers(people, there) {
    const queue = {};
    const plan = people.map((o, i) => ({ o, i, q: luck(3.7 * i + 1.9) })).filter(({ q }) => q > there).map(({ o, i }) => {
      const far = o.z > AISLE, n = 10 * o.row + 2 * (o.way > 0) + far, aisle = luck(n * 5.3 + 2) > .4, X = x => o.way > 0 ? -x : W + x, side = o.x < C ? -1 : 1, x = o.x + .24 * o.way;
      const path = !o.way ? [[C + side * (C + 2.4), o.y, o.z], [o.x, o.y, o.z]]
        : o.z > L ? [[X(7), o.y, o.z], [x, o.y, o.z]] : aisle ? [[X(seat(ROWS - 1)[0] + 1.1), seat(ROWS - 1)[1] + .3, AISLE], [x, o.y, AISLE], [x, o.y, o.z]] : [[x, o.y, far ? L + 1.9 : min(3, o.z - 1.5)], [x, o.y, o.z]];
      return { o, i, path, key: o.way ? n : 900 + side, deep: abs(path[path.length - 1][o.way ? 2 : 0] - path[path.length - 2][o.way ? 2 : 0]) };
    }).sort((a, b) => b.deep - a.deep);
    for (const p of plan) {
      p.pace = 1.25 + .25 * luck(p.i * 9.1);
      p.long = p.path.slice(1).reduce((sum, q, i) => sum + hypot(...q.map((m, j) => m - p.path[i][j])), 0);
      const nth = queue[p.key] = (queue[p.key] || 0) + 1, wave = [0, 1.5, 2.9][luck(p.key * 2.7) * 3 | 0];
      p.from = min(.15 + wave + .85 * (nth - 1) + .3 * luck(p.i * 4.3), FULL - .9 - p.long / p.pace);
    }
    return plan;
  }
  // One of them at `u`: on the way, turning at the seat, sitting down. Null once seated, 0 before.
  function comer({ o, path, from, pace, long, i }, u, P, dpr, k0) {
    const done = u - from - long / pace;
    if (u < from) return 0;
    if (done > .95) return null;
    let d = min(long, (u - from) * pace), n = 1, one;
    while (d > (one = hypot(...path[n].map((m, j) => m - path[n - 1][j]))) + 1e-9 && n < path.length - 1) { d -= one; n++; }
    const a = path[n - 1], b = path[n], p = between(a, b, one ? d / one : 1), way = o.way || 1, go = Math.atan2(b[2] - a[2], way * (b[0] - a[0])), home = o.way ? o.turn : -TAU / 4;
    const round = done > 0 ? smooth(0, .4, done) : 0, sit = done > 0 ? smooth(.3, .95, done) : 0, turn = go + ((home - go + 3 * TAU / 2) % TAU - TAU / 2) * round;
    if (done > 0) p[0] = mix(p[0], o.x, sit);
    const stride = done > 0 ? 0 : sin(TAU / 2 * (u - from) * pace / .68 + i);
    p[1] += .025 * abs(stride);
    return { ...o, x: p[0], y: p[1], z: p[2], k: P.scale(p[2]) * k0, way, turn, lit: o.lit * smooth(0, .5, u - from), pose: [1 - sit, 0, 0], step: sit > .5 ? null : .27 * stride };
  }
  // Puts everyone where they are now. True while somebody is on his way. At rest one of them shifts in his seat now and then.
  function fillUp(hall, people, P, k0, w) {
    const plan = people.plan ||= {}, list = plan[hall.n] ||= comers(people, HALL[hall.n].there);
    people.fed = true;
    for (const o of people) o.walk = null;
    if (hall.busy) for (const p of list) {
      const who = comer(p, hall.u, P, 1, k0);
      // The first ball is struck: whoever is not there yet is in his seat, out of the dark in half a second.
      p.o.walk = who === null ? null : hall.cut ? { ...p.o, lit: p.o.lit * hall.cut, pose: [0, 0, 0] } : who;
    }
    // At a club somebody goes by behind the court.
    if (!hall.n) {
      const by = people.by ||= { ...people[0], way: 0, z: L + 1.7, y: -.42, a: .7, b: .3, d: .5, tall: 1.02, tone: .5, lit: 1, k: 0 };
      by.walk = hall.busy && !hall.cut ? comer({ o: by, i: 3, from: .5, pace: 1.5, long: 99, path: [[W + 2.2, by.y, by.z], [W - 97, by.y, by.z]] }, hall.u, P, 1, k0) : 0;
    }
    const beat = hall.u - FULL, n = beat / 2.8 | 0, t = beat % 2.8 - 1.4;
    if (!w && beat > 0 && beat < 90 && hall.v === 1 && t > 0) {
      const seen = people.filter(o => o.k && o.way), o = seen[luck(n * 7.7 + 3) * seen.length | 0], u = smooth(0, .4, t) * (1 - smooth(.8, 1.2, t));
      if (o) o.walk = { ...o, turn: o.turn + (o.a > .5 ? .6 : -.6) * u, pose: [.12 * u, 0, 0] };
      return true;
    }
    return hall.busy;
  }
  // A follow spot from `lamp` on to a point of the floor or the stands, `wide` metres across: a soft beam, its pool, and whoever sits in it.
  function followSpot(P, m, half, lamp, at, wide, a) {
    if (a < .01) return;
    const foot = P(...at), r = wide * P.scale(at[2]), top = P(...lamp), out = at[0] < 0 || at[0] > W, flat = out ? .8 * r : .42 * r;
    // A cone that would cross the title is let go; its pool on the floor stays.
    const z = arena.zone, gaps = z ? [z[1], z[3]].map(y => clamp((y - top[1]) / (foot[1] - top[1]))).map(t => { const x = mix(top[0], foot[0], t); return max(z[0] - x - r * t, x - r * t - z[2]); }) : [], seen = z && foot[1] > z[1] ? smooth(0, .3 * P.scale(L), min(...gaps)) : 1;
    if (seen) for (const n of [1, .86, .7, .5]) fill([top, [foot[0] - n * r, foot[1]], [foot[0] + n * r, foot[1]]], fade(top, foot, ...[.4, .28, .14, 0].map(q => ink(HOT, .24 * q * a * seen))));
    glow(foot, 1.25 * r, 1.25 * flat, HOT, .3 * a);
    glow(top, .5 * P.scale(lamp[2]), .5 * P.scale(lamp[2]), HOT, .4 * a);
    if (!out) return;
    const { width, height } = c.canvas;
    c.save();
    c.beginPath();
    c.ellipse(...foot, 1.1 * r, 1.1 * flat, 0, 0, TAU);
    c.clip();
    c.resetTransform();
    c.globalAlpha = min(1, .8 * a);
    for (const n of [0, 1]) c.drawImage(arena[n].canvas, 0, 0, n ? width - half : half, height, n * half, 0, n ? width - half : half, height);
    c.restore();
  }
  // At Pro one goes over the hall once. On Champion's dark court two search it, and settle on the players.
  function spots(hall, s, g, P, m, half) {
    const { n, u, v } = hall, up = [seat(1)[0], seat(1)[1] + .5], onStand = x => x < 0 ? min(1, -x / up[0]) * up[1] : x > W ? min(1, (x - W) / up[0]) * up[1] : 0;
    if (n === 2 && u > 4 && u < 7.4) {
      const x = mix(-2.6, W + 2.6, ease(clamp((u - 4.1) / 3.2)));
      followSpot(P, m, half, [C, 5.7, L], [x, onStand(x), 6.4], 1.1, .8 * v * smooth(4, 4.6, u) * (1 - smooth(6.8, 7.4, u)));
    }
    if (n < 3) return;
    [g.you, g.foe].forEach((o, i) => {
      const d = i ? 1 : -1, on = smooth(4.2, 5.8, u), x = C + d * 5.1 * cos(1.15 * u + .5 * i), z = 6.6 + 1.5 * sin(.9 * u + i);
      followSpot(P, m, half, [C + (i ? -1 : 1) * (arena.zone ? 5.6 : C + .5), 5, L - 1], [mix(x, o.p[0], on), onStand(x) * (1 - on), mix(z, o.p[2], on)], mix(1, .85, on), v * smooth(0, .8, u) * (u > 90 ? .75 : mix(1, .75, on)));
    });
  }
  // Shows the arena of level `i` on a court with no match on it: the popup's here, and the page's own on its first screen.
  function tour(s, i) {
    const f = s.fill ||= { since: {} }, now = performance.now();
    if (f.since[i] && i === s.level) return;
    if (s.level !== i || f.seen) melt(now);
    f.seen = true;
    f.since[i] ||= now;
    // The dialog that stopped them has closed.
    if (!s.report && !s.demo) document.addEventListener('close', () => s.wake(), true);
    s.demo = !s.report;
    s.level = i;
    s.wake?.();
  }
  // One arena goes over into the next: the last picture of the old one is laid on the new, and is gone in .4 s.
  function melt(t) {
    const { width, height } = c.canvas || {};
    if (!width) return;
    const old = arena.old ||= document.createElement('canvas').getContext('2d');
    [old.canvas.width, old.canvas.height] = [width, height];
    old.drawImage(c.canvas, 0, 0);
    arena.melt = t;
  }
  // What the screens of the open-air hall show: the picture just drawn, taken eight times a second.
  function relay(t) {
    const [x, y, r, b] = arena.court || [];
    if (!r || t - arena.taken < 120 && t > arena.taken) return;
    arena.taken = t;
    const to = arena.relay ||= document.createElement('canvas').getContext('2d'), pad = .04 * (r - x), wide = r - x + 2 * pad, high = b - y + 2 * pad, k = min(380 / wide, 280 / high);
    if (to.canvas.width !== 380) [to.canvas.width, to.canvas.height] = [380, 280];
    to.imageSmoothingQuality = 'high';
    to.fillStyle = 'rgb(3,9,18)';
    to.fillRect(0, 0, 380, 280);
    // Twice over: a screen is brighter than what it shows.
    for (const mode of ['source-over', 'lighter']) {
      to.globalCompositeOperation = mode;
      to.drawImage(c.canvas, x - pad, y - pad, wide, high, 190 - wide * k / 2, 140 - high * k / 2, wide * k, high * k);
    }
    to.globalCompositeOperation = 'source-over';
  }
  function melting(s, t) {
    const u = arena.melt && (t - arena.melt) / 400;
    if (!arena.melt) return;
    if (u >= 1 || arena.old.canvas.width !== c.canvas.width || arena.old.canvas.height !== c.canvas.height) { arena.melt = 0; return; }
    c.save();
    c.resetTransform();
    c.globalAlpha = 1 - smooth(0, 1, u);
    c.drawImage(arena.old.canvas, 0, 0);
    c.restore();
    s.wake?.();
  }
  // The sponsors' marks, in a circle of radius 1: one or two closed shapes each, no gap under a seventh of the height. Made up, like
  // their names. The second, where there is one, is for a shirt, a mark a few pixels wide.
  // A fin, a nut, a drop with the moon in it, a sandglass, a wheel with a T for spokes, a quartered shield, a rock over a swell.
  const LOGOS = {
    NORVANE: ['M-.42-.08 0-.76Q.1-.92.3-.92H1L.86-.36Q.2-.38-.42-.08ZM-.63.27Q.1-.08.79-.04L.55.92H-1Z'],
    HEXWELL: ['M-.12-.95Q0-1 .12-.95L.77-.57Q.87-.5.87-.38V.38Q.87.5.77.57L.12.95Q0 1-.12.95L-.77.57Q-.87.5-.87.38V-.38Q-.87-.5-.77-.57ZM.45 0A.45.45 0 0 0-.45 0 .45.45 0 0 0 .45 0Z'],
    MERIDEW: ['M0-1C.2-.55.76-.15.76.3A.76.7 0 0 1-.76.3C-.76-.15-.2-.55 0-1ZM.51.26A.38.38 0 0 0-.25.26.38.38 0 0 0 .51.26Z', 'M0-1C.2-.55.76-.15.76.3A.76.7 0 0 1-.76.3C-.76-.15-.2-.55 0-1Z'],
    KORVELLE: ['M-.74-1H.74L.2 0 .74 1H-.74L-.2 0ZM-.3-.72H.3L0-.16Z'],
    TARROVAN: ['M1 0A1 1 0 0 0-1 0 1 1 0 0 0 1 0ZM-.67-.22A.7.7 0 0 1 .67-.22ZM-.69.1H-.16L-.24.66A.7.7 0 0 1-.69.1ZM.69.1H.16L.24.66A.7.7 0 0 0 .69.1Z'],
    QUENDREL: ['M-.84-.94H.84V-.04C.84.5.42.82 0 1-.42.82-.84.5-.84-.04ZM0-.64H.54V0H0ZM0 0V.66C-.32.5-.54.28-.54 0Z'],
    OSKERRY: ['M-.84.06A.84.92 0 0 1 .84.06Q.42.38 0 .06T-.84.06ZM-1 .42Q-.5.06 0 .42T1 .42V.8Q.5 1.14 0 .8T-1 .8Z']
  };
  const glyph = (name, colour, shirt = 0) => {
    const all = LOGOS[name], n = min(shirt, all.length - 1);
    if (all[n].big) all[n] = new Path2D(all[n]);
    c.fillStyle = colour;
    c.fill(all[n], 'evenodd');
  };
  // And their names, each in a hand of its own: the words, the face, the space between letters, how wide they are drawn, how far they
  // lean, how large.
  const SANS = 'px Display,Arial,sans-serif', SERIF = 'px Georgia,"Noto Serif",serif', WORDMARKS = {
    NORVANE: ['Norvane', '650 100' + SANS, 0, 1.08, .24],
    HEXWELL: ['HEXWELL', '850 100' + SANS, 2, .74],
    MERIDEW: ['Meridew', 'italic 100' + SERIF, 1, 1.04, 0, 1.12],
    KORVELLE: ['KORVELLE', '420 100' + SANS, 28],
    TARROVAN: ['TARROVAN', '800 100' + SANS, 0, 1.2],
    QUENDREL: ['QUENDREL', '100' + SERIF, 9],
    OSKERRY: ['oskerry', '720 100' + SANS, -3, 1.04, 0, 1.25]
  };
  // A sponsor round 0, 0, its capitals 1 high: 0 the symbol, 1 the name, 2 the two as a badge, small, so set closer and bolder, 3 the two
  // in a row. Gives its length and height, and draws only when there is a colour.
  const brand = (name, kind, colour) => {
    const [text, font, apart, wide = 1, lean = 0, big = 1] = WORDMARKS[name], small = kind === 2, k = big / 69, two = small && name === 'HEXWELL', oval = small && name === 'MERIDEW';
    const space = small ? min(14, apart) : apart;
    c.save();
    c.font = (oval ? 'bold ' : '') + font;
    c.letterSpacing = space + 'px';
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const size = t => (c.measureText(t).width - space) * wide * k, write = (t, x, y) => {
      c.save();
      c.transform(k * wide, 0, -lean * k, k, x, y);
      c.fillText(t, 0, 0);
      c.restore();
    }, mark = (x, y, r) => {
      c.save();
      c.translate(x, y);
      c.scale(r, r);
      glyph(name, colour);
      c.restore();
    };
    let long = size(text), high = 1, r = 1;
    if (!kind) long = high = 2;
    else if (kind > 2) long += 2.05, high = 1.5;
    else if (two) long = 5.8, high = 3;
    else if (oval) long *= 1.2, high = 2.9;
    else if (small) r = limit(long / 3.8 - .72, .8, 1.5), high = 2 * r + 1.45;
    if (colour) {
      c.fillStyle = c.strokeStyle = colour;
      if (!kind) mark(0, 0, 1);
      else if (kind > 2) mark(.75 - long / 2, 0, .75), write(text, 2.05 - long / 2, .5);
      else if (two) {
        mark(-1.4, 0, 1.25);
        for (const [t, y] of [['HEX', -.13], ['WELL', 1.25]]) {
          c.save();
          c.translate(.12, y);
          c.scale(2.3 / size(t), 1.12);
          write(t, 0, 0);
          c.restore();
        }
      } else if (oval) {
        c.lineWidth = .2;
        c.beginPath();
        c.ellipse(0, 0, long / 2 - .1, high / 2 - .1, 0, 0, TAU);
        c.stroke();
        write(text, -long / 2.4, .45);
      } else {
        if (small) mark(0, r - high / 2, r);
        write(text, -size(text) / 2 - lean * big / 2, high / 2);
      }
    }
    c.restore();
    return [long, high];
  };
  // Where a shirt has its marks, on the chest and on the back: how far under the shoulders, how far to the left, how large, all in
  // metres. `sleeve` is a mark on the free arm. Never more than two in view.
  const KITS = [
    { chest: [[.12, .1, .05]], back: [[.075, 0, .046]] },
    { chest: [[.12, .1, .05]], back: [], sleeve: 1 },
    { chest: [[.13, 0, .055]], back: [[.17, 0, .078]] },
    { chest: [], back: [[.075, 0, .046]], sleeve: 1 },
    { chest: [[.2, 0, .09]], back: [[.19, 0, .115]] }
  ];
  // Pro and Champion are played on a show court. Every name here is made up and must stay so.
  // The events: the title sponsor, what it is called, the city, the two partners, the venue. All made up.
  const EVENTS = [
    ['NORVANE', 'OPEN', 'HALVERMERE', 'HEXWELL', 'MERIDEW', 1], ['KORVELLE', 'CLASSIC', 'LINDRAVOSS', 'QUENDREL', 'OSKERRY', 2], ['OSKERRY', 'CUP', 'SKELLHAVN', 'NORVANE', 'TARROVAN', 3],
    ['HEXWELL', 'MASTERS', 'VELLAMOOR', 'KORVELLE', 'NORVANE', 2], ['QUENDREL', 'TROPHY', 'MARROWGATE', 'MERIDEW', 'HEXWELL', 1], ['TARROVAN', 'SERIES', 'CALDERWYN', 'OSKERRY', 'KORVELLE', 3]
  ];
  // The title sponsor's symbol and name in a row, `size` the size of the letters, `y` the middle of the capitals, `x` of the whole, which
  // is no wider than `most`.
  function lockup(name, x, y, size, a, most) {
    const k = min(.54 * size, most / brand(name, 3)[0]);
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    brand(name, 3, ink(mint, a));
    c.restore();
  }
  // The venues: the court's lines, its out lines and the tin's edge, the side glass and how much of it, the front wall, the floor.
  const VENUES = [, { lines: '118,186,246', out: '118,186,246', pane: '56,92,190', deep: .15, wall: '40,48,130', floor: '160,190,190' },
    { lines: '128,210,244', out: '255,236,168', pane: '44,100,226', deep: .2, wall: '34,84,214', floor: '206,176,128' },
    { lines: '190,214,240', out: '190,214,240', pane: '128,172,226', deep: .13, wall: '40,82,168', floor: '196,212,224' }];
  // The little that shows round the court, on the page `c`, which is in screen pixels.
  function setting([title, , , one, two, venue], put, dpr) {
    const far = L + .6, at = z => put(1, 0, z)[0] - put(0, 0, z)[0], quad = (x, y, w, h, z = far) => [put(x, y, z), put(x + w, y, z), put(x + w, y - h, z), put(x, y - h, z)];
    const sign = (name, [x, y], r, colour) => { c.save(); c.translate(x, y); c.scale(r, r); glyph(name, colour); c.restore(); }, both = [x => x, x => W - x];
    // Not on the first screen, where the menu is up there, nor under the score.
    const [left, high] = put(-4.65, 3.4, far), none = arena.home || left < 275 * dpr && high < 122 * dpr;
    if (venue === 1) {
      // A dark atrium: posts and beams of black steel before a wall of windows, one or two of them lit.
      const z = L + 3, k = at(z), steel = '96,112,140';
      for (let x = -18.8, i = 0; x < W + 18.8; x += 2.1, i++) {
        for (const [y, h] of [[8, 1.7], [6.1, 1.7], [4.2, 2.6]]) fill(quad(x + .1, y, 1.9, h, z), ink('70,84,190', .05 + .05 * luck(i * 3 + y)));
        line([put(x, 9, z), put(x, .8, z)], ink(steel, .3), .13 * k);
        line([put(x + .1, 9, z), put(x + .1, .8, z)], ink(steel, .3), dpr);
      }
      for (const y of [6.2, 4.3, 1.5]) line([put(-18.8, y, z), put(W + 18.8, y, z)], ink(steel, .26), .1 * k);
      for (const [x, y] of [[-3.4, 4.7], [-3.4, 4.2], [W + 3.24, 4.7], [W + 3.24, 4.2]]) fill(quad(x, y, .16, .42, z), ink('225,232,255', .5));
    } else if (venue === 2) {
      // A station's hall: warm stone in lamplight at both edges, and a pale board over the stands on each side.
      const z = L + 2, k = at(z), warm = '214,146,82';
      for (const to of both) {
        glow(put(to(-6.6), 4.6, z), 5 * k, 3.8 * k, warm, .32);
        for (const [a, b] of [[-9.6, -8.2], [-6.9, -5.6], [-4.3, -3.2]]) {
          fill([[a, 8], [b, 8], [b, .6], [a, .6]].map(([x, y]) => put(to(x), y, z)), ink(warm, .1));
        }
        if (none) continue;
        fill([[-4.75, 3.45], [-2.95, 3.32], [-2.95, 2.78], [-4.75, 2.85]].map(([x, y]) => put(to(x), y, far)), ink('226,222,214', .34));
        sign(title, put(to(-3.45), 3.08, far), .16 * at(far), 'rgb(8,14,22)');
        sign(one, put(to(-4.3), 3.13, far), .16 * at(far), 'rgb(8,14,22)');
      }
    } else {
      // Open air at night: nothing but the dark, a screen at each upper corner with the court on it, and low boards along the sides.
      for (const to of both) {
        fill([[.62, 9.4], [.62, 3], [0, 3], [0, 9.4]].map(([y, z]) => put(to(-2.7), y, z)), 'rgb(8,15,26)');
        line([put(to(-2.7), .62, 9.4), put(to(-2.7), .62, 3)], ink('190,214,240', .3), dpr);
        for (const [name, z] of [[one, 8.3], [title, 6.6], [two, 4.9]]) sign(name, put(to(-2.7), .31, z), .15 * at(z), ink('190,214,240', .34));
        if (none) continue;
        const p = (u, v) => put(to(mix(-4.65, -3.05, u)), mix(3.4, 2.22, v), far), way = (...q) => q.map(([u, v]) => p(u, v));
        glow(p(.5, .5), 1.7 * at(far), 1.25 * at(far), '96,176,220', .16);
        fill(way([0, 0], [1, 0], [1, 1], [0, 1]), 'rgb(18,40,58)');
        fill(way([.27, .08], [.73, .08], [.73, .52], [.27, .52]), 'rgb(30,62,122)');
        fill(way([.27, .55], [.73, .55], [.9, .96], [.1, .96]), 'rgb(104,132,146)');
        fill(way([.12, .16], [.27, .08], [.27, .55], [.1, .96]), 'rgb(66,98,148)');
        fill(way([.88, .16], [.73, .08], [.73, .55], [.9, .96]), 'rgb(66,98,148)');
        line(way([.2, .78], [.8, .78]), 'rgb(190,214,240)', dpr);
        line(way([.5, .78], [.5, .96]), 'rgb(190,214,240)', dpr);
      }
    }
    // It goes dark behind the people, and is not seen through the tinted glass, where the marks are.
    c.globalCompositeOperation = 'destination-out';
    if (venue < 3) {
      const [, high] = put(0, 3.6, far), [, low] = put(0, 1.9, far);
      c.fillStyle = fade([0, high], [0, low], 'transparent', '#000');
      c.fillRect(0, high, c.canvas.width, c.canvas.height);
    }
    for (const x of [0, W]) fill([[0, 0], [front, 0], [front, L], [0, L]].map(([y, z]) => put(x, y, z)), '#000');
  }
  // The photographers: where each head is, a lean of the head, how wide the elbows are, and whether the lens is a long one.
  const CREW = [[1.62, .92, -.02, .28], [2.72, .85, .03, .31], [4.55, .94, .02, .27, 1]];
  // One of them through `at`, metres on the plane they sit in, `k` pixels each. `part` 0 is the body, 1 the arms and the camera, `low` down from the face.
  function snap([x, y, lean, wide, long], at, k, part, low = 0) {
    const p = (a, b) => at(x + a, y + b), eye = -.035 - .28 * low, way = lean < 0 ? 1 : -1;
    if (!part) {
      fill([[-.31, -.75], [-.31, -.27], [-.25, -.18], [-.08, -.13], [-.06, -.08], [.06, -.08], [.08, -.13], [.25, -.18], [.31, -.27], [.31, -.75]].map(q => p(...q)), shade(.075));
      oval(p(lean, 0), .11 * k, .14 * k, shade(.13));
      fill([[-.112, .045], [-.105, .1], [-.055, .15], [.055, .15], [.105, .1], [.112, .045], [.15 * way, .035]].map(([a, b]) => p(a + lean, b)), shade(.08));
      return;
    }
    for (const n of [-1, 1]) {
      line([p(.25 * n, -.27), p(wide * n, -.33 - .1 * low), p(.1 * n + lean, eye - .02)], shade(.095), .075 * k);
      oval(p(.1 * n + lean, eye - .02), .042 * k, .05 * k, shade(.13));
    }
    const lens = long ? [lean + .1, eye - .07] : [lean, eye - .005], r = long ? .08 : .052;
    if (long) line([p(...lens), p(lens[0], -.75)], shade(.04), .03 * k);
    fill([[-.085, -.065], [-.085, .035], [-.035, .04], [-.025, .07], [.025, .07], [.035, .04], [.085, .035], [.085, -.065]].map(([a, b]) => p(a + lean, b + eye)), shade(.03));
    if (long) line([p(lean, eye), p(...lens)], shade(.03), .14 * k);
    oval(p(...lens), r * k, r * k, shade(.02));
    oval(p(...lens), r * k, r * k, shade(.13), .02 * k);
  }
  // Does a box touch the title of the first screen?
  const titled = (a, b, d, e) => { const z = arena.zone; return !!z && a < z[2] && d > z[0] && b < z[3] && e > z[1]; };
  const BOX = .255, BOXES = [1.04, W - 1.04];
  function dress(s, g, P, put, sheet, m, dpr, v, still, lay) {
    const [title, called, city, one, two, venue] = arena.event, MARKS = [
      // The name, the middle of its pane, half its length, its height and its middle over the floor; 0 a symbol, 1 a word, 2 both; how pale.
      [title, 1.05, .64, .7, 3.84, 2, .23], [one, 2.92, .64, .68, 3.98, 2, .22], [two, 4.61, .56, .56, 4.12, 2, .22], [title, 6.3, .5, .42, 4.25, 0, .2],
      [one, 1.05, .6, .46, .66, 0, .1], [title, 2.92, .72, .34, .62, 1, .1], [two, 4.61, .56, .46, .66, 0, .1], [one, 6.3, .7, .34, .62, 1, .1], [title, 8.3, .6, .46, .66, 0, .1]
    ], { width, height } = c.canvas, champ = s.level > 2, u = P.scale(L), [left, top] = put(0, front, L), [right, foot] = put(W, 0, L);
    const x0 = max(0, put(0, 0, 0)[0] | 0), span = min(width, Math.ceil(put(W, 0, 0)[0])) - x0, tall = min(height, Math.ceil(max(put(0, .3, .5)[1], put(C, 0, L - 1.7)[1])));
    const dt = min(.1, abs(g.w - (arena.clock ?? g.w))), fades = (was, on) => limit(+on, (was ?? +on) - dt / .6, (was ?? +on) + dt / .6);
    arena.clock = g.w;
    // The clock of a match stands still before its first serve.
    arena.back = SITE.low ? 0 : s.waiting && (!g.warmup || g.warmup.count) ? 1 : fades(arena.back, !!(g.pause && (!g.warmup || g.warmup.end) || g.serving || g.over));
    if (span < 1 || tall < 1) {
      arena.under = () => {};
      return arena.under;
    }
    const tag = [title, arena.home, arena.zone, champ, width, height, m.a, SITE.low, put(0, 0, 0), put(W, front, L)].join();
    if (arena.dressed !== tag) {
      arena.dressed = tag;
      const page = c;
      const say = (text, x, y, size, a) => {
        c.font = '600 ' + size + 'px Display,Arial,sans-serif';
        c.letterSpacing = .2 * size + 'px';
        c.fillStyle = ink(mint, a);
        c.fillText(text, x + .1 * size, y);
      };
      const sign = (name, [x, y], r, a) => {
        c.save();
        c.translate(x, y);
        c.scale(r, r);
        glyph(name, ink(mint, a));
        c.restore();
      };
      c = sheet('marks', x0, 0, span, tall, x0, span, tall);
      // On the side glass each upright strip of a mark is one depth, so it is laid on strip by strip and stands in the wall's perspective.
      const flat = (arena.flat ||= document.createElement('canvas').getContext('2d')), to = c;
      // A symbol, a name or both in a box of `w` by `h` round 0, 0. On a side wall, seen at a slant, they are drawn up to `most` times as long.
      const fit = (name, w, h, kind, a, most = 2) => {
        const [long, high] = brand(name, kind), k = min(w / long, h / high);
        c.save();
        c.scale(min(w / long, most * k), k);
        brand(name, kind, ink(mint, a));
        c.restore();
      };
      for (const i of [0, W]) for (const [text, z, half, long, y, kind, a0] of MARKS) {
        const [z0, z1] = i ? [z + half, z - half] : [z - half, z + half], [k0, k1] = [z0, z1].map(P.scale), [a, b] = [z0, z1].map(z => put(i, y, z)[0]), wide = Math.ceil(3 * (b - a)), high = Math.ceil(long * P.scale(z) * m.a);
        if (wide < 6 * dpr || b < x0 || a > x0 + span) continue;
        if ([0, W].some(i => { const q = [z - half, z + half].flatMap(z => [P(i, y - long / 2, z), P(i, y + long / 2, z)]), [xs, ys] = [0, 1].map(n => q.map(p => p[n])); return titled(min(...xs), min(...ys), max(...xs), max(...ys)); })) continue;
        flat.canvas.width = wide;
        flat.canvas.height = high;
        c = flat;
        c.setTransform(wide / 2 / half, 0, 0, high / long, wide / 2, high / 2);
        fit(text, 2 * half, long, kind, a0);
        c = to;
        for (let x = Math.ceil(a); x < b; x++) {
          const at = x => (1 / mix(k0, k1, (x - a) / (b - a)) - 1 / k0) / (1 / k1 - 1 / k0), n = max(0, at(x)), z = mix(z0, z1, n), [, h] = put(i, y + long / 2, z), [, l] = put(i, y - long / 2, z);
          c.drawImage(flat.canvas, n * wide, 0, max(.5, min(wide - n * wide, (at(x + 1) - n) * wide)), high, x, h, 1, l - h);
        }
      }
      // Photographers sit low behind the front wall and are seen through its clear foot, over the tin.
      c = sheet('dress', x0, 0, span, tall, x0, span, tall);
      if (!SITE.low) CREW.forEach((who, i) => [0, 1].forEach(part => part && i === 1 || snap(who, (x, y) => put(x, y, L + .3), P.scale(L + .3) * m.a, part)));
      c.clearRect(left, put(0, tin, L)[1], right - left, height);
      c.transform(m.a, 0, 0, m.d, m.e, m.f);
      c = to;
      c.transform(m.a, 0, 0, m.d, m.e, m.f);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const [bx, by] = P(C, 3.3, L), strong = champ ? .52 : .42;
      if (!arena.home) lockup(title, bx, by, .6 * u, .23, 3.4 * u);
      if (!arena.home) say(venue > 1 ? city : called, bx, by + .62 * u, .2 * u, .23);
      const [, high] = P(C, 4.15, L);
      if (venue > 2 && !titled(bx, high - .2 * u, bx, high + .2 * u)) sign(Object.keys(LOGOS).find(x => ![title, one, two].includes(x)), P(C, 4.15, L), .19 * u, .2);
      // The tin: the tournament, between the two partners. One ink: amber is the ball's and yours.
      say(title + ' ' + called, ...P(C, tin / 2, L), .22 * u, strong);
      [[one, .4], [two, W - .4]].forEach(([name, x]) => { sign(name, P(x, tin / 2, L), .13 * u, strong); });
      // The top corners.
      for (const [name, x] of [[one, .74], [two, W - .74]]) {
        const [px, py] = P(x, 4.12, L);
        if (titled(px - .52 * u, py - .29 * u, px + .52 * u, py + .29 * u)) continue;
        c.save();
        c.translate(px, py);
        if (venue === 2) {
          c.fillStyle = 'rgba(40,84,226,.48)';
          c.fillRect(-.52 * u, -.29 * u, 1.04 * u, .58 * u);
        }
        // The one badge that is a thin oval needs more of the room.
        if (name === 'MERIDEW') c.scale(1.25, 1.25);
        fit(name, .82 * u, .42 * u, 2, venue === 2 ? .6 : .26, 1);
        c.restore();
      }
      // The players' towel boxes, closed, stand on the floor at the foot of the tin and a little proud of it, well below its edge,
      // which is the edge of play. Scenery: no ball ever meets them. The line along the floor stops at them (paint).
      for (const x of BOXES) {
        const [a, b, z, h, l] = [x - BOX, x + BOX, L - .25, .22, 0];
        c = arena.dress;
        fill([P(a, h, L), P(b, h, L), P(b, h, z), P(b, l, z), P(a, l, z), P(a, h, z)], 'rgb(7,32,45)');
        fill([P(a, h, L), P(b, h, L), P(b, h, z), P(a, h, z)], 'rgb(5,23,34)');
        c = to;
        for (const [y, d] of [[h, L], [l, z]]) line([P(a, h, z), P(a, y, d), P(b, y, d), P(b, h, z), P(a, h, z)], ink(mint, .5), dpr / m.a);
        sign(title, P(x, h / 2, z), .08 * u, .45);
      }
      // The city, flat on the floor in front of the tin.
      const [fx, fy] = P(C, 0, L - 1.15), deep = P(C, 0, L - 1.5)[1] - P(C, 0, L - .8)[1];
      c.translate(fx, fy);
      c.scale(1, deep / (.42 * u));
      if (venue < 2) say(city, 0, 0, .42 * u, .26);
      c.letterSpacing = '0px';
      c.restore();
      arena.dress.restore();
      c = page;
    }
    // Into the picture of the lamps.
    arena.under = () => {
      c.drawImage(arena.dress.canvas, x0, 0);
      c.globalCompositeOperation = 'destination-over';
      const { pane, deep, wall, floor, lines, out } = VENUES[arena.event[5]], [, near] = put(0, 0, 0), boards = arena.event[5] < 3, wide = boards ? .32 : 1.6;
      // The panes: a tint, lighter and lighter to the top edge, two slanting reflections, the joins.
      for (const x of [0, W]) {
        const quad = (a, b, y0, y1, lean = 0) => [put(x, y0, a), put(x, y0, b), put(x, y1, b + lean), put(x, y1, a + lean)];
        for (const n of [9, 5]) line([put(x, rear, 0), put(x, front, L)], ink(out, .07), n * dpr);
        line([put(x, front, 0), put(x, front, L)], ink(lines, .4), 1.4 * dpr);
        for (const z of [2.05, 3.8, 5.45, 7.2]) line([put(x, 0, z), put(x, front, z)], ink(mint, .13), dpr);
        for (const [a, b] of [[1.3, 2.3], [2.6, 2.9], [5.6, 7]]) fill(quad(a, b, 0, front, 1.4), ink(mint, .028));
        for (let i = 1; i < 9; i++) fill(quad(0, L, front - .22 * i, front), ink(pane, .17 * deep));
        fill(quad(0, L, 0, front), ink(pane, deep));
      }
      // The front wall: a sheen that comes and goes across it, a join at each side, clear of the names, and its lines' glow.
      const sheen = c.createLinearGradient(left, 0, right, 0);
      [.03, .075, .02, .06, .02, .075, .03].forEach((a, i) => sheen.addColorStop(i / 6, ink(wall, .1 + 1.6 * a)));
      for (const y of [service, front, tin]) for (const n of [9, 5]) line([put(0, y, L), put(W, y, L)], ink(y === service ? lines : out, .07), n * dpr);
      for (const x of [1.41, W - 1.41]) line([put(x, tin, L), put(x, front, L)], ink(mint, .09), dpr);
      const [clear, soft] = [1.14, 1.42].map(y => put(0, SITE.low ? 0 : y, L)[1]);
      fill([[left, top], [right, top], [right, clear], [left, clear]], sheen);
      // Its foot is clear glass on a dark hall, the darkest of the wall, with a soft upper edge: the photographers sit behind it.
      fill([[left, soft], [right, soft], [right, foot], [left, foot]], fade([0, soft], [0, clear], 'rgba(2,6,13,0)', 'rgba(2,6,13,.94)'));
      // Boards, each a shade of its own, their joins fading with the distance.
      for (let i = 0; i < W / wide; i++) {
        const x = i * wide, to = min(W, x + wide), tint = luck(i + 2.4), end = 1.2 + 7 * luck(i + 7.7);
        if (boards) for (const z of [end, (end + 4.6) % L]) line([put(x, 0, z), put(to, 0, z)], ink('2,9,18', .4), dpr);
        if (i) line([put(x, 0, 0), put(x, 0, L)], fade([0, near], [0, foot], ink('2,9,18', .5), ink('2,9,18', .12)), dpr);
        fill([put(x, 0, 0), put(to, 0, 0), put(to, 0, L), put(x, 0, L)], ink(floor, boards ? .03 + .055 * tint : .1));
      }
      c.globalCompositeOperation = 'source-over';
    };
    // One of them lets his camera down when a rally has ended.
    arena.down = limit((arena.down || 0) + (g.over || g.pause > 0 && g.w - g.pause + (g.lag || 0) > .9 ? dt : -dt) * 1.6, 0, 1);
    return () => {
      c.save();
      // In a rally the marks stand back with the glass wall, and come forward again with it.
      c.globalAlpha = min(1, v / (1 - .6 * veil(g))) * mix(.6, 1, arena.back);
      lay();
      c.drawImage(arena.marks.canvas, x0, 0);
      c.transform(m.a, 0, 0, m.d, m.e, m.f);
      c.globalAlpha = v;
      c.lineCap = 'butt';
      c.beginPath();
      c.rect(P(1.8, 0, L)[0], P(0, 1.3, L)[1], 1.8 * P.scale(L), (1.28 - tin) * P.scale(L));
      c.clip();
      if (!SITE.low) snap(CREW[1], (x, y) => P(x, y, L + .3), P.scale(L + .3), 1, still ? 0 : ease(arena.down));
      c.restore();
    };
  }
  // Low graphics (SITE.low, kept by squash.js): the court alone, with nothing round it (owner, 26 Dec 2026: "take out everything outside the
  // court"). Its walls, floor and lines are one still picture for each view, drawn once by `draw(1)`. The match is the same, shot for shot.
  // While the court opens every frame is another view: then draw(2), which has bare walls.
  // The key is all it is drawn from. The event is drawn by lot, or by a match's code, inside draw(1): so the key is taken again after it.
  function fixed(s, draw) {
    const page = c, { width, height } = c.canvas || {}, m = c.getTransform(), way = [m.a, m.e, m.f].join(), part = rolling(s) && s.reel.parts[s.reel.i];
    if (!width || s.report && arena.way !== way) {
      arena.way = way;
      draw(2);
      return s.wake?.();
    }
    const key = () => [way, width, height, s.r, s.x, s.y, s.level, s.lot, s.duo?.code, s.duo?.guest, !!s.report, !!s.menu && !s.menu.paused, part && [part.cam, part.near]].join();
    arena.plain ||= document.createElement('canvas').getContext('2d');
    if (arena.fixed !== key()) {
      arena.page = page.canvas;
      c = arena.plain;
      Object.assign(c.canvas, { width, height });
      c.setTransform(m);
      draw(1);
      c = page;
      arena.fixed = key();
    }
    // No more of it than the court: from one side wall to the other, where they are nearest.
    const P = court(s), [x, to] = [P(0, 0, 0)[0] * m.a + m.e - 9, P(W, 0, 0)[0] * m.a + m.e + 9].map(n => limit(n | 0, 0, width));
    c.save();
    c.resetTransform();
    if (to > x) c.drawImage(arena.plain.canvas, x, 0, to - x, height, x, 0, to - x, height);
    c.restore();
  }
  function stands(s, g, v) {
    const { width, height } = c.canvas || {}, m = c.getTransform(), beat = g.pause > 0 ? g.w - g.pause + (g.lag || 0) : -1, still = calm();
    if (!width || s.k < .9) return;
    // Whose marks the players wear, and the event, are drawn by lot on the page's first screen, apart from the match's own chance. The match
    // started there keeps them, its rematches too; the next lot is drawn on the way back. For two players the code of their match draws it.
    const played = !!s.report;
    if (arena.on !== played) s.lot = played ? arena.lot : null;
    arena.on = played;
    arena.lot = s.lot ??= arena.lot && played ? arena.lot : Date.now() % 1e6;
    const names = Object.keys(LOGOS), lot = s.duo?.code ? parseInt(s.duo.code, 36) : s.lot || 0, one = lot % 7;
    arena.worn = [names[one], names[(one + 1 + (lot / 7 | 0) % 6) % 7]];
    // And how they wear it. The large mark is the rare one.
    const cut = (lot / 252 | 0) % 9;
    arena.kits = [cut, (cut + 1 + (lot / 2268 | 0) % 7) % 9].map(n => KITS[n === 8 ? 4 : n % 4]);
    if (s.duo?.guest) for (const pair of [arena.worn, arena.kits]) pair.reverse();
    arena.home = !!s.menu && !s.menu.paused;
    const spot = arena.home && !s.report && [width, height, s.r, m.a, m.e, m.f].join();
    if (arena.spot !== spot) {
      arena.spot = spot;
      const h1 = spot && document.querySelector('#intro h1')?.getBoundingClientRect(), box = (SITE.low ? arena.page : c.canvas).getBoundingClientRect?.(), n = width / box?.width, room = .3 * h1?.height;
      arena.zone = h1 && box.width ? [((h1.left - room - box.left) * n - m.e) / m.a, ((h1.top - room - box.top) * n - m.f) / m.d, ((h1.right + room - box.left) * n - m.e) / m.a, ((h1.bottom + room - box.top) * n - m.f) / m.d] : null;
    }
    const event = arena.event = EVENTS[(lot / 42 | 0) % EVENTS.length], [title, called, city, partner, other] = event;
    const cam = rolling(s) ? s.reel.parts[s.reel.i].cam : 0, P = court(Object.assign(Object.create(s), { k: 1, start: true })), key = title + [cam, +rolling(s), s.level || 0, width, height, s.r, s.x, s.y, m.a, m.e, m.f].map(n => n.toFixed(1)).join() + (rolling(s) ? s.reel.parts[s.reel.i].near : '');
    // While a replay's camera moves in: all of it is laid out as it was at the start, and `now` makes it as large as it is at this moment.
    const now = [1, 0, 0];
    if (rolling(s)) {
      const Q = court(s), [a, b] = P(0, 0, L), [d, e] = Q(0, 0, L), n = now[0] = Q.scale(L) / P.scale(L);
      now[1] = (d - a * n) * m.a + m.e * (1 - n);
      now[2] = (e - b * n) * m.d + m.f * (1 - n);
    }
    const lay = () => c.setTransform(now[0], 0, 0, now[0], now[1], now[2]);
    const put = (...p) => { const [x, y] = P(...p); return [x * m.a + m.e, y * m.d + m.f]; }, dpr = dots(), tier = grade(s), open = tier > 1 && event[5] > 2, people = open ? arena.few ||= few() : (arena.fans ||= [0, 1, 2].map(n => seats().filter(o => o.from <= n)))[tier];
    const champ = s.level > 2, [front1, front2] = [put(0, front, L), put(W, 0, L)].map(p => p.map(Math.round));
    // Before a match: the hall as its people come in.
    const hall = !SITE.low && hallOf(s, g, tier), moving = hall && fillUp(hall, people, P, m.a, s.demo);
    if (!hall && people.fed) { for (const o of people) o.walk = null; people.fed = false; arena.key = ''; }
    // How many clap, by the length of the rally. In a replay and with motion reduced nobody moves.
    const good = max(g.rally || 0, g.shot?.dead ? 14 : 0), long = min(.25, good / 80), say = min(.22, .1 + .01 * good) * (tier > 1 ? 1 : 1.5) * (g.called?.[1] ? 1 : .75), yours = g.points > g.bot;
    const live = !still && !rolling(s) && beat >= 0 && (g.over || !!g.prize && g.called && g.called[0] !== 'Let');
    // In play, and while the next serve is made ready, nobody moves: the stands are beside the ball (owner, 26 Dec 2026: "too distracting").
    const quiet = o => {
      if (still || rolling(s) || !o.way) return;
      const step = limit(g.w - (o.seen ?? g.w), 0, .5), on = n => 1 - exp(-step / n);
      o.seen = g.w;
      const [up, arms] = live ? roused(o) : [0, 0];
      o.up = mix(o.up || 0, up, on(.14));
      o.arms = mix(o.arms || 0, arms, on(.12));
    };
    const pose = o => {
      quiet(o);
      const { up = 0, arms = 0 } = still || rolling(s) ? {} : o;
      return [up, arms, abs(arms) > .8 && (o.d >= .6 || arms < 0) ? +(sin(7 * beat + 9 * o.a) > 0) : 0];
    };
    // What a point does to one of them: how far he gets up, and his hands.
    const roused = o => {
      // At the end of a match they rise in a wave, from the front wall back. If you lost it they stay in their seats.
      const last = isFinal(g), late = last ? 1.2 + g.done + .11 * (L - o.z) + .12 * o.b : .45 * o.b, arms = o.b < (g.over ? yours ? .5 : .2 : say) ? (last ? 1 : -1) * smooth(.1 + late, .6 + late, beat) * (1 - (g.over ? smooth(5, 6, beat - o.a - (last && 1.3)) : smooth(1, 1.6, beat - .2 * o.a - long))) : 0;
      // After a truly long rally a few get up, far from you; they sit as the server walks to his box.
      return [!g.over ? good > 17 && o.a < .1 && o.z > 5 ? smooth(late, late + .6, beat) * (1 - smooth(1, 1.7, beat - long)) : 0 : g.over && o.a < .86 && (yours || !last) ? smooth(late, late + (last ? .4 : 1.1), beat) * (1 - smooth(late, late + .9, g.out || 0)) : 0, arms];
    };
    const mark = p => p.map((n, i) => Math.round(n * [12, 6, 1][i])).join();
    // The light on them: a hint in play, up for the applause, and up to stay at the end of a game.
    // At the end of a match it all goes, then comes up again behind the wave, but not for a match you lost.
    const last = isFinal(g), lamps = hall ? hall.edge : last ? 1 - .8 * finalCue(g, 0, .2) * (yours ? 1 - finalCue(g, .9, 1.25) : 1) : 1, turn = last ? finalCue(g, .9, 1.6) : 0;
    const DIM = LIT[tier] * (tier > 1 ? mix(.7, .85, arena.back ?? 1) : 1), light = hall ? mix(DIM, hall.up, hall.v) : last ? mix(DIM * mix(1 - .6 * SHADE, .2, finalCue(g, 0, .2)), .95, yours ? finalCue(g, 1.3, 2.2) : 0) : DIM * (1 - .6 * veil(g)) * (1 - .4 * (g.dusk || 0)) + (live && (g.over ? (.95 - DIM) * smooth(.2, 1.2, beat) * (1 - (g.dusk || 0)) : .12 * smooth(.05, .7, beat) * (1 - smooth(1.2, 2.1, beat))));
    const half = Math.ceil(width / 2), sheet = (name, x = 0, y = 0, w = width, h = height, from = 0, wide = width, tall = height) => {
      const to = arena[name] ||= document.createElement('canvas').getContext('2d');
      if (to.canvas.width !== wide || to.canvas.height !== tall) { to.canvas.width = wide; to.canvas.height = tall; }
      to.save();
      to.setTransform(1, 0, 0, 1, -from, 0);
      to.beginPath();
      to.rect(x, y, w, h);
      to.clip();
      to.clearRect(x, y, w, h);
      return to;
    };
    if (SITE.low) {
      arena.court = null;
      arena.show = tier > 1;
      if (tier < 2) return;
      const marks = dress(s, g, P, put, sheet, m, dpr, v, still, lay);
      c.save();
      lay();
      if (!champ) arena.under();
      c.restore();
      if (champ) final(P, put, sheet, m, dpr, v, 0, true, lay);
      return marks();
    }
    // What a level adds beyond the far end of the stands: a board from Competitive.
    const type = (to, size) => { to.font = '600 ' + size + 'px Display,Arial,sans-serif'; to.textAlign = 'center'; to.textBaseline = 'middle'; };
    const room = to => {
      const z = L + 1, k = P.scale(z) * m.a, [a, b] = [put(W + 1.5, 2.62, z), put(W + 3.5, 2, z)], box = [...a, b[0] - a[0], b[1] - a[1]];
      const run = (wide, ...p) => { to.beginPath(); p.forEach((q, i) => to[i ? 'lineTo' : 'moveTo'](...put(...q))); to.lineWidth = wide * k; to.strokeStyle = shade(.3); to.stroke(); };
      for (const i of [1.7, 3.3]) run(.04, [W + i, 0, z], [W + i, 2, z]);
      to.fillStyle = 'rgb(6,20,29)';
      to.fillRect(...box);
      to.lineWidth = dpr;
      to.strokeRect(...box);
      type(to, (tier > 1 ? .185 : .23) * k);
      to.letterSpacing = (tier > 1 ? .025 * k : 0) + 'px';
      to.fillStyle = tier > 1 ? ink(mint, .7) : shade(.7);
      to.fillText(tier > 1 ? 'NORVANE OPEN' : 'LEAGUE NIGHT', ...put(W + 2.5, 2.31, z));
    };
    // Everyone in this box, the farthest first. Each half of the picture has a sheet of its own.
    const draw = (n, x, y, w, h) => {
      w = min(x + w, half + n * half) - (x = max(x, n * half, 0));
      h = min(y + h, height) - (y = max(y, 0));
      if (w < 1 || h < 1) return;
      const to = sheet(n, x, y, w, h, n * half, half);
      if (tier === 1) room(to);
      // The far row, then row by row from the back: each has its bench in front of the legs of the row behind.
      for (const { way, all, bench } of arena.rows) {
        for (const p of bench) {
          to.beginPath();
          p.forEach((q, i) => to[i ? 'lineTo' : 'moveTo'](...q));
          to.fillStyle = 'rgb(6,20,29)';
          to.fill();
          to.beginPath();
          to.moveTo(...p[0]);
          to.lineTo(...p[1]);
          to.lineWidth = 1.5 * dpr;
          to.strokeStyle = arena.glow;
          to.stroke();
        }
        for (const o of all) if (o.walk != null) o.walk && fan(to, o.walk, put, o.walk.pose, o.walk.step);
        else if (o.k && o.X + o.k >= x && o.X - o.k <= x + w && o.Y + .1 * o.k >= y && o.Y - 2.2 * o.k <= y + h) {
          if (o.at && o.sign === '0,0,0') to.drawImage(arena.still.canvas, ...o.at, o.X - .72 * o.k | 0, o.Y - 1.5 * o.k | 0, o.at[2], o.at[3]);
          else fan(to, o, put, o.pose);
        }
        // Behind the front wall only heads and shoulders show, above the tin.
        if (!way) {
          const [a, b] = [put(0, tin, L), put(W, 0, L)];
          to.clearRect(a[0], a[1], b[0] - a[0], b[1] - a[1] + 99);
        }
      }
      to.drawImage(arena.front.canvas, x, y, w, h, x, y, w, h);
      to.globalCompositeOperation = 'destination-out';
      to.fillStyle = arena.ends[n];
      to.fillRect(x, y, w, h);
      to.globalCompositeOperation = 'source-over';
      to.restore();
    };
    if (arena.key !== key) {
      arena.key = key;
      arena.turn = 0;
      for (const o of people) {
        const k = P.scale(o.z) * m.a;
        [o.X, o.Y] = put(o.x, o.y, o.z);
        // A replay has its label where the row over the front wall sits.
        o.k = (o.way || !rolling(s)) && k > 0 && k < 420 * dpr && o.X > -k && o.X < width + k && o.Y - 2.2 * k < height ? k : 0;
        // The court lights them, less towards the edges of the picture.
        o.lit = o.way ? mix(.4, 1, smooth(0, .12, min(o.X, width - o.X) / width)) : 1;
        o.sign = mark(o.pose = pose(o));
      }
      [arena.high, arena.low] = [min(...people.filter(o => o.k && o.way).map(o => o.Y - 2.2 * o.k)) | 0, max(...people.filter(o => o.k && o.way).map(o => o.Y + .3 * o.k)) | 0];
      // A bench to every row, open at the aisle.
      const grand = tier > 1, near = grand ? 1.2 : short, pieces = [[AISLE + .42, L + .25], [near, AISLE - .42]];
      arena.rows = [{ all: people.filter(o => !o.way).concat(hall && !hall.n ? people.by : []), bench: [] }];
      for (let row = grand ? 6 : ROWS; row--;) for (const way of [1, -1]) {
        const [out, y] = seat(row), X = x => way > 0 ? -x : W + x, x = X(out + .3);
        arena.rows.push({ way, all: people.filter(o => o.way === way && o.row === row), bench: (open ? [] : pieces).map(([a, b]) => [put(x, y + .84, a), put(x, y + .84, b), put(x, y - .3, b), put(x, y - .3, a)]) });
      }
      // The tops of the benches and the rail fade out towards the short line.
      const [, low] = put(-2, 1, near), [, tall] = put(-2, 1, L);
      arena.glow = c.createLinearGradient(0, tall, 0, max(low, tall + 1));
      [.22, .2, 0].forEach((a, i) => arena.glow.addColorStop([0, .4, 1][i], shade(a)));
      // The stands end in the dark by the short line, along the slope of the tiers.
      arena.ends = [1, -1].map(way => {
        const at = (n, z) => put(way > 0 ? -seat(n)[0] : W + seat(n)[0], seat(n)[1], z), [ax, ay] = at(0, grand ? .6 : 4), [bx, by] = at(ROWS - 1, grand ? .6 : 4), [px, py] = at(0, grand ? 5 : 6.6);
        const u = ((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / ((bx - ax) ** 2 + (by - ay) ** 2), nx = u * (by - ay), ny = -u * (bx - ax), to = c.createLinearGradient(ax + nx, ay + ny, ax, ay);
        to.addColorStop(0, 'transparent');
        to.addColorStop(1, '#000');
        return to;
      });
      // Out of doors it is the foot of the stand that is dark.
      if (open) {
        const y = [1, .3].map(y => put(0, y, L + 1.7)[1]), dark = c.createLinearGradient(0, y[0], 0, y[1]);
        dark.addColorStop(0, 'transparent');
        dark.addColorStop(1, '#000');
        arena.ends = [dark, dark];
      }
      // The glass between them and the court, and the rail.
      const rail = sheet('front');
      for (const way of [1, -1]) {
        const i = way > 0 ? 0 : W;
        rail.beginPath();
        [put(i, 0, L), put(i, 0, 0), put(i, front, 0), put(i, front, L)].forEach((q, n) => rail[n ? 'lineTo' : 'moveTo'](...q));
        rail.fillStyle = ink('4,14,27', .34);
        rail.fill();
        if (open) continue;
        const x = way > 0 ? -.36 : W + .36;
        rail.beginPath();
        rail.moveTo(...put(x, .95, near));
        rail.lineTo(...put(x, .95, L + .3));
        rail.strokeStyle = arena.glow;
        rail.lineWidth = 1.6 * dpr;
        rail.stroke();
      }
      rail.restore();
      // Everyone at rest, side by side, to be copied from: only who moves is drawn anew.
      const rest = sheet('still', 0, 0, width, 2 * height, 0, width, 2 * height);
      let x = 0, y = 0, deep = 0;
      for (const o of people) if (o.k) {
        const w = 1.44 * o.k + 2 | 0, h = 1.6 * o.k + 2 | 0;
        if (x + w > width) [x, y, deep] = [0, y + deep, 0];
        o.at = y + h <= 2 * height && w < width && [x, y, w, h];
        if (!o.at) continue;
        rest.setTransform(1, 0, 0, 1, x - (o.X - .72 * o.k | 0), y - (o.Y - 1.5 * o.k | 0));
        fan(rest, o, put, [0, 0, 0]);
        [x, deep] = [x + w, max(deep, h)];
      }
      rest.restore();
      for (const n of [0, 1]) draw(n, 0, 0, width, height);
    } else {
      // A few are drawn one by one. When many move they all move together, drawn a sixth of the picture a frame.
      const [l, r] = [front1[0], width - front2[0]], cuts = [0, .42 * l, .74 * l, l + 2, width - r - 2, width - .74 * r, width - .42 * r, width].map(Math.round);
      arena.tick = (arena.tick || 0) + 1;
      if (!arena.turn && (hall || light) && (live || arena.tick % 12 === 0)) {
        const moved = people.filter(o => o.k && (o.next = mark(o.now = pose(o))) !== o.sign), all = moved.length > (live ? 12 : 2);
        for (const o of all ? moved : moved.slice(0, 4)) {
          const tall = 1.45 + .45 * max(o.pose[0], o.now[0]) + .35 * max(o.pose[1], o.now[1]);
          [o.pose, o.sign] = [o.now, o.next];
          if (!all) for (const n of [0, 1]) draw(n, o.X - .75 * o.k | 0, o.Y - tall * o.k | 0, 1.5 * o.k | 0, (tall + .1) * o.k | 0);
        }
        if (all) arena.turn = 6;
      }
      if (arena.turn) {
        const n = +(--arena.turn > 2), i = arena.turn + n, x = cuts[i], w = cuts[i + 1] - x, tops = people.filter(o => o.k && o.way && o.X + o.k > x && o.X - o.k < x + w).map(o => o.Y - 2.2 * o.k);
        draw(n, x, min(height, ...tops) | 0, w, height);
      }
      // While they come in, one side a frame.
      if (moving) draw(arena.half = +!arena.half, 0, 0, width, height);
      else if (arena.moved) for (const n of [0, 1]) draw(n, 0, 0, width, height);
    }
    arena.moved = moving;
    if (hall && !(s.demo && s.away)) {
      clearTimeout(arena.nap);
      // Nothing is drawn while the match is paused; and at rest only when somebody is about to shift.
      if (moving || !s.menu || hall.v < 1) { if (s.menu || s.waiting || !s.away) s.wake?.(); }
      else if (hall.u < 90) arena.nap = setTimeout(() => s.menu && s.wake?.(), 200);
    }
    c.save();
    // Outside the lit floor and front wall it is all but black.
    lay();
    c.transform(m.a, 0, 0, m.d, m.e, m.f);
    trace([P(0, 0, 0), P(0, 0, L), P(0, front, L), P(W, front, L), P(W, 0, L), P(W, 0, 0), P(0, 0, 0)]);
    c.rect(-9999, -9999, 19999, 19999);
    c.globalAlpha = v * smooth(.9, 1, s.k);
    c.fillStyle = ink('1,5,12', (champ ? .94 - .32 * light : .62) * (1 - (hall ? hall.air : 0)));
    c.fill('evenodd');
    // The court lights the people beside it, and the air between, less and less with the distance.
    c.clip('evenodd');
    lay();
    for (const x of [-1.5, W + 1.5]) glow(put(x, 1.5, 7), P.scale(7) * m.a * 4.2, P.scale(7) * m.a * 2.6, '52,120,138', ((champ ? .12 * light : .12) + (hall ? .3 * hall.air : 0)) * (1 - .8 * veil(g)));
    const seen = c.globalAlpha, high = max(0, arena.high), deep = min(height, arena.low);
    if (tier > 1) {
      const tall = min(height, Math.ceil(put(0, 0, event[5] > 2 ? 3 : 7)[1]));
      if (tall > 0 && arena.setting !== key) {
        const page = c;
        arena.setting = key;
        c = sheet('scene', 0, 0, width, tall, 0, width, tall);
        setting(event, put, dpr);
        c.restore();
        c = page;
      }
      c.globalAlpha = seen * (champ ? .45 + .4 * light : .5 + .5 * light) * lamps * (1 - .7 * veil(g));
      if (tall > 0) c.drawImage(arena.scene.canvas, 0, 0);
      const [x, y] = put(-4.65, 3.4, L + .6), [r, b] = put(-3.05, 2.22, L + .6), wide = r - x, high = b - y;
      // The court's place on the page, for the relay.
      arena.court = event[5] > 2 && !arena.home && !(x < 275 * dpr && y < 122 * dpr) && !rolling(s) && !still && [put(0, 0, 0)[0], front1[1], put(W, 0, 0)[0], put(0, 0, 0)[1]];
      if (arena.court && arena.relay) {
        for (const at of [x, width - r]) {
          c.globalAlpha = seen;
          c.fillStyle = 'rgb(3,9,18)';
          c.fillRect(at, y, wide, high);
          c.globalAlpha = seen * mix(.3, .95, arena.back ?? 1) * lamps * (1 - .7 * veil(g));
          c.drawImage(arena.relay.canvas, at, y, wide, high);
        }
      }
    }
    c.globalAlpha = seen * light;
    // Down to the floor line there is less and less of them, so they are laid on in steps.
    const [ax, ay] = put(0, 0, L), [bx, by] = put(0, 0, 0), bands = champ && !light ? 0 : 4;
    for (let i = 0; i < bands; i++) {
      const y = Math.round(mix(high, deep, i / bands)), h = Math.round(mix(high, deep, (i + 1) / bands)) - y, w = Math.ceil(clamp((y - ay) / (by - ay)) * (bx - ax) + ax) + 2;
      if (w > 0 && h > 0) {
        c.drawImage(arena[0].canvas, 0, y, w, h, 0, y, w, h);
        c.drawImage(arena[1].canvas, width - w - half, y, w, h, width - w, y, w, h);
      }
    }
    // The row behind the front wall never brightens.
    const [, top] = put(0, service, L), tall = put(0, tin, L)[1] - top | 0;
    c.globalAlpha = seen * (champ ? .3 * light : .3);
    if (tall > 0) for (const n of [0, 1]) c.drawImage(arena[n].canvas, n ? 0 : front1[0], top, half - front1[0], tall, n ? half : front1[0], top, half - front1[0], tall);
    c.restore();
    if (hall) {
      c.save();
      c.globalAlpha = v * smooth(.9, 1, s.k);
      spots(hall, s, g, P, m, half);
      c.restore();
    }
    // Those who play here wear a mark.
    arena.show = tier > 1;
    const dressed = tier > 1 && dress(s, g, P, put, sheet, m, dpr, v * smooth(.9, 1, s.k) * lamps * (1 - .6 * veil(g)), still, lay);
    if (champ) {
      final(P, put, sheet, m, dpr, v * smooth(.9, 1, s.k) * lamps, g.w, rolling(s) || g.card, lay);
      if (!turn) return dressed();
    }
    // House lights over the side walls from Competitive. At Pro each throws a cone on the court, which
    // is still.
    const x0 = max(0, min(put(0, 0, 0)[0] - 9 * dpr, put(-1.1, 0, 2)[0]) | 0), span = min(width, max(put(W, 0, 0)[0] + 9 * dpr, put(W + 1.1, 0, 2)[0]) | 0) - x0, drop = min(height, put(C, 0, 0)[1] | 0);
    if (!tier || span < 1 || drop < 1) return;
    // At the end of a match the cones swing on to the winner and stop there: all of them for you, one for the bot.
    // It is a lamp on the side where the bot stands.
    const { p: on } = yours ? g.you : g.foe, right = g.foe.p[0] > g.you.p[0], tag = [title, arena.home, tier, hall && hall.lamps, turn && [turn, yours, right, on[0].toFixed(2), on[2].toFixed(2)], put(-.5, 4.8, 3), put(W, 0, L), champ].join();
    // One picture, drawn again only when the view changes or the light swings.
    if (arena.lit !== tag) {
      arena.lit = tag;
      const page = c;
      c = sheet('lamps', x0, 0, span, drop, x0, span, drop);
      if (tier > 1 && !champ) arena.under();
      c.transform(m.a, 0, 0, m.d, m.e, m.f);
      for (const i of [-.5, W + .5]) {
        if (tier < 2) line([P(i, 4.95, 2), P(i, 4.95, L)], ink(mint, .22), dpr / m.a);
        for (const z of [3, 7]) {
          // The one for the bot is drawn stronger, by as much as the rest of the picture is laid on fainter.
          const u = yours || i > 0 === right && z < 5 ? turn : 0, more = (yours ? 1 : 1 + 4 * u) * (hall ? mix(.12, 1, hall.lamp((i > 0 ? 2 : 0) + (z < 5))) : 1);
          const lamp = P(i, 4.8, z), r = P.scale(z), x = mix(C + .3 * (i - C), on[0], u), far = mix(z, on[2], u), wide = mix(1.6, .8, u);
          // The cone is three thin ones, one in the other, so its sides are soft; it is gone before the floor, where its pool lies.
          if (tier > 1 || u) {
            const beam = (.05 + .05 * u) * more, foot = P(x, 0, far), flat = (P(x, 0, far - .875 * wide)[1] - P(x, 0, far + .875 * wide)[1]) / 2, round = wide * P.scale(far);
            if (u) for (const n of [1, .81, .6]) fill([lamp, P(x - n * wide, 0, far), P(x + n * wide, 0, far)], fade(lamp, foot, ...[1, .6 + .2 * u, .24 + .36 * u, 0].map(a => ink(mint, min(1, a * beam)))));
            glow(foot, 1.19 * round, flat, mint, min(1, .1 * more));
            glow(foot, .69 * round, .58 * flat, mint, min(1, .04 * more));
          }
          if (tier > 1 && !u) continue;
          glow(lamp, .55 * r, .55 * r, mint, min(1, .16 * tier * more));
          oval(lamp, .11 * r, .08 * r, ink(mint, min(1, (.35 + .2 * tier) * more)));
        }
      }
      if (tier > 1 && !champ) {
        glow(P(C, 0, 5), 3.6 * P.scale(5), 1.3 * P.scale(5), mint, .04);
      }
      c.restore();
      c = page;
    }
    c.save();
    lay();
    c.globalAlpha = v * smooth(.9, 1, s.k) * lamps * (champ ? turn : 1);
    c.drawImage(arena.lamps.canvas, x0, 0);
    c.restore();
    if (tier > 1) dressed();
  }

  // Every line of the court, end to end, for the pulse that follows a point.
  // On the painted lines themselves, which stand half a line's width off the marks.
  const h = .025;
  const LINES = [[[C, 0, 0], [C, 0, short + h]], [[0, 0, short + h], [W, 0, short + h]], [[0, 0, 0], [W, 0, 0]], ...[0, tin - h, service + h, front + h].map(y => [[0, y, L], [W, y, L]]),
    ...[0, W].flatMap(x => {
      const e = abs(x - COURT.box - h), z = short - COURT.box;
      return [[[x, 0, 0], [x, 0, L]], [[x, 0, 0], [x, rear + h, 0]], [[x, rear + h, 0], [x, front + h, L]], [[x, 0, L], [x, front + h, L]], [[e, 0, short + h], [e, 0, z]], [[e, 0, z], [x, 0, z]]];
    })];

  // A thin band below the borrowed tin line. Everything outside the court
  // stays transparent, including the space above the sloped side lines.
  function glass(s, t, part = 0) {
    const still = part > 0 && part < 3;
    const g = onCourt(s, t), P = court(s), v = smooth(.78, 1, s.k);
    if (!v) return;
    const [x, y, z] = g.ball, back = P(C, 0, 0), wall = P(C, 0, L);
    c.save();
    c.globalAlpha = v * (1 - .64 * (s.dark || 0));
    // With the last point of a game it fades out.
    const hush = veil(g);
    if (hush && !SITE.low) {
      trace([P(0, 0, 0), P(0, front, 0), P(0, front, L), P(W, front, L), P(W, front, 0), P(W, 0, 0), P(0, 0, 0)]);
      c.rect(-9999, -9999, 19999, 19999);
      c.fillStyle = ink('1,5,12', .75 * hush);
      c.fill('evenodd');
    }
    if (part < 3) {
      const band = [P(0, 0, L), P(W, 0, L), P(W, tin, L), P(0, tin, L)];
      fill(band, fade(P(C, tin, L), wall, ink(mint, .26), ink(mint, .03)));
      for (const i of [0, W]) {
        c.save();
        const a = P(i, 0, L), b = P(i, 0, 0), u = P(i, rear, 0), h = P(i, front, L);
        fill([a, b, u, h], fade(a, b, ink(mint, .048), ink(mint, 0)));
        c.clip();
        part || glow(P(i, y, z), 36, 40, AMBER, .28 * (1 - g.gone) * clamp(1 - abs(i - x)));
        c.restore();
        // The side walls stand as high as the front wall, as on a real
        // court. That leaves each sloping out line as a line on a wall, and a
        // ball above it is seen to strike wall, not air.
        const top = P(i, front, 0);
        fill([u, top, h], fade(h, top, ink(mint, .07), ink(mint, .02)));
        line([u, top, h], ink(mint, .3), .55);
      }
      fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, L), P(0, 0, L)],
        fade(wall, back, ink(mint, 0), ink(mint, .06), ink(mint, 0)));
    }
    // Light only the serving box. Let the colour fall away at contact.
    const serve = g.over || g.warmup && !g.warmup.end ? 0 : g.pause ? smooth(.5, .85, g.w - g.pause) : g.rally === 1 ? 1 - smooth(0, .32, g.time) : 0;
    // Dim after a change of box, until the receiver has had his moment.
    g.lit = mix(g.lit ?? 1, g.moved && (g.crossing || !g.server) && !(g.wind < 0 && g.wind > -WINDUP) ? .3 : 1, 1 - exp(-g.dt / .12));
    if (serve && !still) {
      c.globalAlpha *= (g.seen ?? 1) * g.lit;
      const side = g.side < 0 ? 0 : W, edge = side - g.side * COURT.box, z = short - COURT.box;
      const box = [P(side, 0, short), P(edge, 0, short), P(edge, 0, z), P(side, 0, z)];
      const colour = g.server ? YOURS : THEIRS;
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

  const BODY_OFF = 1.25, SHOE_OFF = .75;
  // A last-second change of contact must not move both feet in one frame.
  function plantFeet(o, step, dt, cap = 9) {
    const from = o.feet || o.p, d = distance(from, step);
    return o.feet = d > cap * dt ? between(from, step, cap * dt / d) : step;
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

  let BODY = { ready: 1, swing: 1, swingfoe: 0, lunge: 1, miss: 1, serve: 1, between: 1, receive: 1, reactions: 1, dive: 1, shadow: 1 };
  // Poses of the time between strokes. The racket hangs by the right leg (HANG) or is held
  // up beside the right shoulder (READY). The server stands COCKED: racket back, ball out in front.
  // In a rally the racket is carried up on the player's right (ALERT), hand and forearm in view.
  const ALERT = [0, .54, -.34, .24, .6, .5, .6, .5, -.4, -.3, -.4, .28, 0, .18, 0, -.8];
  // Turned to a side it is held out in front at chest height, clear of the head (ALERT_LEFT, ALERT_RIGHT).
  const ALERT_LEFT = [0, .2, -.3, .52, 0, .36, .93, .5, -.4, -.4, -.5, .1, 0, .18, 0, -.8];
  const ALERT_RIGHT = [0, .36, -.36, .48, 0, .36, .93, .5, -.4, -.36, -.3, .4, 0, .18, 0, -.8];
  const HANG = [0, .46, -.5, .02, .2, -.96, -.12, .8, -.6, -.36, -.6, .12, 0, .12, .1, -1];
  const READY = [0, .52, -.28, .2, .42, .86, .28, .5, -.4, -.5, -.42, .1, 0, .2, 0, -.6];
  // The serve. Both players are right-handed. From the left box it is a forehand; from the right box a backhand,
  // the lob too (threes below: forehand, backhand, the lob from the right box).
  // Either way the server faces into the court, and waits at ease (ADDRESS), hips and shoulders together:
  // ball on the palm at the waist, the racket hanging on its own side. DRAWN is the racket taken back
  // for a serve that is known ahead. STRIKE is where the ball is struck from the server's place (serviceStance), by box,
  // and HELD where it is held until the toss. For the backhand he stands
  // the other side of the ball, side-on. As the racket goes back his feet turn SHUT past the side wall, so that with the shoulders coiled the chest
  // faces the back of the court through the backswing. The lob from the right box is played
  // from the same feet and the same turn (OPEN[1]): a serve picked at the last moment has no time to walk round the ball.
  // That place is a little behind the strike and an arm's length to the right of it, so that the ball is met low and in front. The front foot steps GAIT towards the T (TOT) as the racket comes
  // through, the back foot staying in the box until the ball has gone, and from the strike he walks on to the game's own
  // place by the T, at TREK metres a second. SWAY is how far the body has gone that way at the strike.
  const STRIKE = [[.64, 1.15, .23], [-.53, 1.15, .07]], HELD = [[.34, 1.02, .34], [-.42, 1.02, .02]], OPEN = [1, 1], SWAY = [.13, .05], GAIT = .42, TOT = [.94, .33], SHUT = .4, TREK = 2.8;
  const ADDRESS = [[0, .4, -.52, .08, .3, -.8, .4, .8, -.6, -.36, -.5, .2, .1, .06, .1, -.95],
    [0, .2, -.6, .16, .1, -.85, .2, .5, -.5, -.3, -.45, .3, .05, .05, .08, -.95],
    [0, .2, -.6, .16, .1, -.85, .2, .5, -.5, -.3, -.45, .3, .05, .05, .08, -.95]];
  const DRAWN = [[0, .5, -.18, -.12, .15, .85, -.5, 1, -.3, -.3, -.4, .3, .7, .12, .3, -.85],
    [0, -.2, .2, .2, -.05, 1, 0, .3, .3, -.3, -.45, .3, 1, .02, .08, -1],
    [0, -.15, -.45, .25, -.3, -.9, .3, .3, .3, -.3, -.45, .3, .95, .04, .08, -.9]];
  // The swings, by seconds from the strike: the lob, the length serve, the hard one. The lob goes under the
  // ball and on up, high. The hard one is flatter. From the right box all three end out in front, clear of the head.
  const SERVES = [[[
    [-.075, .46, -.5, -.06, .5, -.35, -.8, .9, -.4, -.4, -.36, .25, .45, .3, .4, .2],
    [-.03, .3, -.56, .1, .5, -.5, .7, .6, -.5, -.46, -.4, .1, .15, .3, .45, .4],
    [0, .08, -.45, .24, -.2, .6, .77, .4, -.6, -.5, -.42, 0, -.05, .22, .45, -.2],
    [.05, .04, -.12, .44, -.15, .85, .5, .5, -.5, -.46, -.46, -.2, -.15, .1, .42, -.8],
    [.12, .1, .3, .42, -.1, .98, .15, .6, -.3, -.42, -.5, -.3, -.25, 0, .38, -1.2],
    [.24, .12, .32, .38, -.1, .99, -.05, .6, -.3, -.4, -.5, -.3, -.25, -.02, .32, -1.2],
    [.36, .2, 0, .42, 0, .9, .4, .6, -.4, -.38, -.5, -.2, -.15, .08, .25, -1]
  ], [
    [-.075, .48, -.38, -.06, .6, .1, -.8, 1, -.2, -.36, -.4, .22, .5, .18, .36, -.8],
    [-.03, .3, -.46, .12, .46, -.1, .88, .5, -.5, -.44, -.42, .1, .15, .2, .42, -.75],
    [0, .08, -.45, .24, -.2, .6, .77, .4, -.6, -.5, -.42, .06, -.05, .22, .45, -.7],
    [.06, 0, -.3, .42, -.4, .6, .7, .5, -.6, -.42, -.48, -.24, -.2, .22, .45, -.7],
    [.14, -.04, -.14, .5, -.45, .7, .55, .5, -.5, -.4, -.48, -.38, -.3, .2, .4, -.75],
    [.32, .15, -.3, .48, -.2, .5, .84, .6, -.4, -.38, -.5, -.3, -.15, .17, .25, -.85]
  ], [
    [-.075, .56, -.2, -.1, .5, .4, -.77, 1, -.1, -.34, -.36, .3, .7, .16, .4, -.7],
    [-.03, .36, -.4, .1, .6, .1, .8, .5, -.5, -.42, -.4, .14, .2, .24, .5, -.6],
    [0, .08, -.45, .24, -.2, .6, .77, .4, -.6, -.5, -.42, 0, -.15, .3, .55, -.5],
    [.06, -.02, -.4, .44, -.35, .1, .93, .4, -.6, -.46, -.46, -.2, -.4, .34, .55, -.5],
    [.14, -.1, -.4, .46, -.55, -.1, .83, .4, -.5, -.4, -.5, -.34, -.5, .34, .5, -.6],
    [.32, .05, -.36, .44, -.3, .4, .87, .5, -.4, -.38, -.5, -.3, -.3, .2, .3, -.8]
  ]], [[
    [-.075, -.12, -.5, .16, -.2, -.75, .3, .4, .3, -.36, -.36, .24, .5, .3, .4, .2],
    [-.03, -.02, -.52, .2, .5, -.6, .3, .4, .3, -.42, -.4, .1, .3, .3, .45, .4],
    [0, .06, -.43, .27, .95, .3, 0, .4, .3, -.46, -.44, -.02, .2, .22, .45, -.2],
    [.05, .16, -.14, .46, .6, .75, .2, .4, .3, -.46, -.44, -.1, 0, .1, .42, -.8],
    [.12, .22, .28, .48, .2, .97, .15, .5, .2, -.44, -.46, -.14, -.15, 0, .38, -1.2],
    [.24, .22, .3, .44, .1, .99, .05, .5, .2, -.42, -.48, -.14, -.15, -.02, .32, -1.2],
    [.36, .28, 0, .42, .3, .85, .4, .5, .2, -.38, -.5, -.1, -.1, .08, .25, -1]
  ], [
    [-.075, -.15, -.2, .3, -.5, .6, .5, .3, .3, -.3, -.4, .3, .7, .05, .1, -1],
    [-.03, .1, -.5, .28, -.5, .05, .85, .4, .1, -.32, -.42, .25, .2, .08, .1, -.95],
    [0, .42, -.5, 0, -.37, .51, .78, .5, -.2, -.34, -.45, .2, -.15, .1, .1, -.9],
    [.06, .4, -.5, .35, .6, .45, .55, .5, -.1, -.34, -.46, .18, -.4, .14, .12, -.85],
    [.14, .45, -.3, .4, .45, .75, .45, .5, 0, -.34, -.46, .15, -.45, .18, .14, -.8],
    [.32, .2, -.4, .45, -.2, .85, .4, .5, .1, -.36, -.5, .12, -.3, .12, .12, -.85]
  ], [
    [-.075, -.18, -.05, .3, -.4, .85, .3, .3, .3, -.3, -.4, .3, .8, .03, .1, -1],
    [-.03, .08, -.42, .3, -.6, .25, .75, .4, .1, -.32, -.42, .25, .25, .08, .1, -.95],
    [0, .42, -.5, 0, -.37, .51, .78, .5, -.2, -.34, -.45, .2, -.18, .12, .1, -.9],
    [.06, .42, -.55, .33, .55, .1, .75, .5, -.1, -.34, -.46, .18, -.5, .16, .12, -.8],
    [.14, .45, -.5, .4, .6, .3, .6, .5, 0, -.34, -.46, .15, -.6, .2, .14, -.75],
    [.32, .2, -.42, .45, -.2, .8, .45, .5, .1, -.36, -.5, .12, -.3, .12, .12, -.85]
  ]], [0, 0, 0].map(() => [
    [-.075, -.1, -.5, .28, -.5, -.6, .6, .3, .3, -.3, -.4, .3, .65, .06, .1, -.7],
    [-.03, .12, -.58, .26, -.5, -.3, .8, .4, .1, -.32, -.42, .25, .2, .1, .1, -.5],
    [0, .42, -.55, 0, -.37, .45, .8, .5, -.2, -.34, -.45, .2, -.15, .1, .1, -.7],
    [.05, .4, -.42, .35, .5, .6, .6, .5, -.1, -.34, -.46, .18, -.4, .12, .12, -.9],
    [.12, .32, -.22, .45, .3, .85, .45, .5, 0, -.34, -.46, .15, -.4, .12, .12, -1.1],
    [.24, .2, -.12, .5, 0, 1, .2, .5, .1, -.34, -.48, .14, -.35, .1, .12, -1.2],
    [.36, .2, -.3, .45, -.15, .9, .4, .5, .1, -.36, -.5, .12, -.3, .1, .1, -1]
  ])].map((three, box) => three.map(keys => [[-.16, ...DRAWN[box].slice(1)], ...keys]));
  // The finish of a drive at chest height: hand up beside the far shoulder, elbow raised across the chest.
  const FINISH = [[.045, .1, -.3, .56, -.6, .2, .75, .5, -.2, -.5, -.44, 0, -.25], [.1, .06, -.16, .62, -.3, .6, .75, .4, -.2, -.42, -.48, -.3, -.4], [.17, 0, .02, .64, -.15, .8, .58, .4, 0, -.4, -.48, -.38, -.5], [.3, 0, .02, .62, -.15, .8, .58, .4, 0, -.4, -.48, -.38, -.5], [.42, .3, -.22, .52, .3, .55, .78, .5, -.2, -.38, -.5, -.1, -.3], [.6, .36, -.36, .46, .1, .4, .9, .5, -.4, -.36, -.4, .3, 0]];
  const EXIT = [.62, -.28, .2, .7, .5, .5, .5, -.3];
  // The forehand is taken back beside the shoulder, elbow out and forearm up. Hand, racket, elbow, shoulders.
  const COIL = [[-.56, .6, .22, 0, .1, .7, -.7, 1.05, 0, .6], [-.2, .62, .26, 0, -.1, .6, -.8, 1.05, 0, .9], [-.12, .66, -.24, .02, .3, -.2, -.9, 1, -.2, .55], [-.07, .56, -.38, .12, .9, -.25, .3, .4, -.5, .2], [-.04, .4, -.46, .32, .8, -.15, .6, .4, -.5, 0]];
  // The backhand: hand high in front of the left shoulder, racket leaning back over the cap, then down and out to the ball
  // in front of the body. After it the racket goes on up in front, and crosses to the right as the player turns.
  const CROSS = [[-.56, .02, .26, .5, -.2, .97, .05, .4, .4, .45], [-.2, 0, .28, .52, -.22, .97, .08, .4, .4, .65], [-.13, 0, .14, .56, -.2, .75, .65, .3, .3, .4], [-.08, .02, -.1, .56, -.3, .2, .93, .2, .1, .2], [-.04, .06, -.3, .52, -.2, -.15, .97, .2, 0, 0]];
  const OVER = [[.03, .16, -.24, .58, .1, .3, .95, .3, 0, -.12], [.1, .2, .02, .6, .05, .7, .72, .4, -.1, -.15], [.16, .24, -.12, .6, .05, .35, .93, .5, -.2, -.15], [.23, .24, -.36, .56, 0, -.1, .97, .6, -.3, -.2], [.42, .2, -.44, .54, -.05, -.2, .95, .6, -.3, -.2]];
  // Coming out of it the racket is level at the hip until the player is square again.
  const LEVEL = [.6, -.52, .22, .95, -.2, .25, .7, -.3];
  // The way out of a low stroke: the racket stays in front of the body, in the hand's sight, and
  // sinks as the hips rise. For each side: a ball played, then one not reached. Hand, racket, elbow, free hand, shoulders.
  const WAYOUT = [[
    [.1, .16, -.34, .5, -.15, .3, .93, .6, -.2, -.42, -.46, -.36, -.3], [.24, .22, -.28, .5, -.08, .4, .9, .6, -.3, -.42, -.48, -.3, -.3], [.46, .24, -.42, .36, -.1, .1, .98, .7, -.4, -.44, -.3, -.1, -.1], [.64, .12, -.42, .28, -.5, .3, .8, .8, -.5, -.32, -.48, .14, 0]
  ], [
    [.1, .24, -.42, .58, .3, .02, .95, .5, -.1, -.42, -.4, .04, -.2], [.24, .3, -.28, .56, .15, .22, .96, .6, -.2, -.42, -.42, .04, -.2], [.36, .4, -.54, .34, .6, -.4, .7, .6, -.3, -.38, -.46, .08, -.2], [.46, .6, -.52, .22, .95, -.2, .25, .7, -.3, -.36, -.48, .08, -.2], [.64, .6, -.52, .22, .95, -.2, .25, .7, -.3, -.34, -.5, .1, 0]
  ], [
    [.1, .18, -.5, .5, -.05, -.3, .95, .6, -.2, -.42, -.46, -.36, -.2], [.24, .22, -.5, .46, 0, -.2, .97, .6, -.3, -.42, -.48, -.3, -.15], [.46, .3, -.46, .34, .1, 0, .98, .7, -.4, -.44, -.3, -.3, 0], [.64, .34, -.46, .2, .2, .1, .95, .8, -.5, -.32, -.48, .14, 0]
  ], [
    [.1, .14, -.5, .46, .1, -.3, .94, .5, 0, -.42, -.4, .04, -.1], [.24, .16, -.48, .44, .05, -.15, .97, .5, -.1, -.42, -.42, .04, -.05], [.46, .14, -.44, .36, -.1, .1, .98, .5, -.2, -.38, -.46, .08, 0], [.64, .1, -.4, .28, -.4, .4, .7, .6, -.3, -.34, -.5, .1, 0]
  ]];
  // A fist clenched at the hip; a look at the strings; the head sinks.
  const MOODS = {
    pump: [[.1, .48, -.48, .04, .3, -.93, 0, .8, -.6, -.36, -.4, .26, 0, .04, 0, -1.1], [.28, .48, -.48, .04, .3, -.93, 0, .8, -.6, -.5, -.02, .24, 0, -.04, 0, -1.2],
      [.56, .48, -.48, .04, .3, -.93, 0, .8, -.6, -.5, -.02, .24, 0, -.04, 0, -1.2], [.7, .48, -.48, .04, .3, -.93, 0, .8, -.6, -.38, -.4, .24, 0, .14, 0, -.8], [.9, .48, -.48, .04, .3, -.93, 0, .8, -.6, -.3, -.5, .16, 0, .12, 0, -1]],
    strings: [[0, .52, -.14, .3, .4, .55, .72, .5, -.4, -.3, -.58, .12, 0, .2, 0, -1], [9, .52, -.14, .3, .4, .55, .72, .5, -.4, -.3, -.58, .12, 0, .2, 0, -1]],
    droop: [[0, .44, -.54, .04, .16, -.98, 0, .8, -.6, -.3, -.6, .12, 0, .4, 0, -.9], [9, .44, -.54, .04, .16, -.98, 0, .8, -.6, -.3, -.6, .12, 0, .4, 0, -.9]]
  };
  // How the chase of this ball will end, looked up ahead of time so that the swing can be
  // drawn for it: `t` and `p` are when and where the racket goes. A chase that fails ends
  // with the racket SHORT m from the ball or more, as the ball dies: where the game holds the racket
  // of a failed chase (the live game does the same), since the "m short" label is measured from the strings.
  // Past DESPAIR m there is no swing, and no label either.
  const SHORT = .5, DESPAIR = REACH + 1.25;
  function foresee(g) {
    const f = g.shot, was = g.fate;
    if (g.pause || was?.f === f && was.pick === g.pick && g.time < was.again) return was?.f === f ? was : 0;
    if (!f?.path || f.fault || !g.yours && !g.pick) return g.fate = 0;
    const sim = { ...g }, a = { ...(g.yours ? g.foe : g.you) }, b = { ...(g.yours ? g.you : g.foe) }, frame = max(.008, g.dt || 0);
    let hit, left = frame;
    while (!hit && sim.time < f.end) {
      const step = min(left, .012);
      left -= step;
      if (left < .00001) left = frame;
      sim.time = min(f.end, sim.time + step);
      sim.ball = place(f, sim.time);
      hit = sim.time < f.end && pursue(sim, a, b, step);
    }
    const p = sim.ball, d = distance(a.p, p), t = sim.time, spot = r => [mix(a.p[0], p[0], r / d), max(.06, p[1]), mix(a.p[2], p[2], r / d)];
    const r = max(.4, min(d - SHORT, REACH - .1)), far = d > DESPAIR;
    return g.fate = { f, pick: g.pick, t, again: g.time + (hit && t - g.time < .25 ? .05 : .12), miss: !hit, end: p, from: a.p, far, p: hit || far ? p : spot(r) };
  }

  // The one asking (BEG.o) turns to the back glass, free arm straight up with a finger out, racket low.
  // The match stands still for it, for BEG.s seconds (reel.beg counts down), and no key hurries it.
  const BEG = { s: .9, o: null, u: 0 }, RAISED = [0, .44, -.52, .06, .2, -.96, .1, .8, -.6, -.27, .72, .03, 0, .02, 0, -1.2], EASY = [0, .4, -.54, .06, .2, -.96, .1, .8, -.6, -.36, -.56, .1, 0, .02, .05, -1.1];
  const begs = o => BEG.o === o ? BEG.u : 0, toRef = o => o.p[0] < C ? -1 : 1;
  // Each pose: hand, racket, elbow, free hand, shoulders, lean, knees (as STROKES), then `spin` how far the
  // body turns (3 faces the back glass), `look` where the head goes from there, `nod` up or down, `out` the
  // free elbow out to the side, `move` what beats while it is held.
  const FEELS = {
    slump: { q: [.34, -.6, .1, .1, -.98, .1, .8, -.6, -.3, -.62, .12, 0, .42, .1, -.8], spin: .9, nod: -1.1 },
    hips: { q: [.31, -.46, .02, .3, -.94, -.15, 3, -.6, -.31, -.46, .02, 0, .12, .05, -1.1], spin: 3, nod: -1, out: 3 },
    what: { q: [.68, -.1, .12, .7, .6, .1, .6, -.4, -.68, -.06, .12, 0, .02, .05, -1], spin: 3, nod: .15, move: 'shrug' },
    sky: { q: [.42, -.54, 0, .25, -.96, -.1, .8, -.6, -.44, -.54, 0, 0, -.12, .05, -1.1], spin: .9, nod: 1.2 },
    knees: { q: [.24, -.6, .1, .35, -.9, .2, 1.4, -.4, -.24, -.62, .1, 0, .95, .5, .5], spin: .9, nod: -1.1, move: 'breath' },
    fist: { q: [.44, -.52, .04, .2, -.96, 0, .8, -.6, -.34, -.3, .28, 0, 0, .1, -1], spin: 2.6, nod: -.1, out: .5, move: 'pump' },
    tap: { q: [.3, -.3, .34, -.88, .12, .3, 1.4, -.4, -.2, -.32, .5, 0, .04, .05, -1.1], spin: 2.7, nod: -.4, out: 1, move: 'tap' },
    shake: { q: [0, -.3, .45, 0, -1, .1, .3, -.8, -.34, -.52, -.12, 0, .1, .05, -1.1], spin: 1.64, nod: .06, swap: 1, move: 'shake' },
    nod: { q: [.44, -.54, .04, .2, -.96, 0, .8, -.6, -.36, -.6, .1, 0, -.02, .05, -1.2], spin: .9, nod: 0, move: 'nod' },
    racket: { q: [.52, .52, .05, .12, .99, 0, 1, -.3, -.42, -.52, .06, 0, -.04, .05, -1.2], spin: 3, nod: .2, move: 'lift' },
    arms: { q: [.46, .6, .05, .25, .96, 0, 1, -.3, -.46, .6, .05, 0, -.06, .1, -1.2], spin: 3, nod: .2, move: 'lift' },
    salute: { q: [.52, .52, .05, .12, .99, 0, 1, -.3, -.34, -.3, .28, 0, -.04, .1, -1.2], spin: 3, nod: .2, out: .5, move: 'pump' }
  };
  // Which may follow what: a call, a review, the last point. Bad, then good.
  const CHOICE = { call: [['slump', 'hips', 'sky'], ['nod', 'fist', 'tap']], review: [['what', 'sky', 'hips', 'slump'], ['racket', 'fist', 'tap']], end: [['knees', 'sky', 'slump'], ['arms', 'salute', 'racket']] };
  // Who feels what, from when to when on the match's clock (g.w). Picked in turn, never the same twice running for a player.
  const felt2 = new WeakMap(), turns = { n: [0, 0], was: ['', ''] };
  function feel(g, o, good, kind, wait = .25, till = g.pause + 2.1) {
    const who = +(o === g.foe), list = CHOICE[kind][+good].filter(n => n !== turns.was[who]);
    const name = turns.was[who] = list[(turns.n[who]++ + who) % list.length];
    felt2.set(o, { name, from: g.w + wait, till });
    if (g.mood && wait) g.mood = 0;
  }
  // At the end of a game: the poses `settle` asks for by name.
  const act = (o, name, g) => feel(g, o, name === 'cheer' || name === 'pump', 'end', isFinal(g) ? .7 + g.done : .35, 1e9);
  // The pose of this player now: how much of it shows, and its parts.
  function showing(g, o) {
    const f = felt2.get(o);
    if (g.clasp) return { ...FEELS.shake, v: 1, t: g.calm ? 9 : g.w - g.clasp, side: o.p[0] < C ? -1 : 1 };
    if (!f || !(g.pause > 0) || o.dive || g.w > f.till) return { v: 0 };
    const asks = typeof begs === 'function' ? begs(o) : 0;
    return { ...FEELS[f.name], v: (1 - asks) * smooth(0, .3, g.w - f.from) * smooth(f.till, f.till - .3, g.w), t: g.calm ? 0 : max(0, g.w - f.from), side: o.p[0] < C ? -1 : 1 };
  }
  function moved({ q, move, t }) {
    const m = [0, ...q], beat = n => .5 - .5 * cos(TAU * t / n);
    if (move === 'pump') m[10] += .22 * beat(.45) * smooth(1.4, 1, t);
    if (move === 'tap') m[10] -= .1 * beat(.36);
    if (move === 'shrug') { m[2] += .1 * beat(.9); m[10] += .1 * beat(.9); }
    if (move === 'lift') { m[2] -= .1 * beat(.7); m[10] -= m[10] > .3 ? .1 * beat(.7) : 0; }
    if (move === 'breath') m[13] += .06 * beat(1.5);
    return m;
  }
  // Where a stroke ends, forehand then backhand: hand, racket, elbow, as STROKES. Reached at .2 s, held to .34 s.
  const ENDS = {
    Drive: [[-.04, .16, .58, -.32, .92, .22, .5, .1], [.5, .14, .4, .3, .94, .16, .75, -.2]],
    Lob: [[.06, .24, .56, -.1, .97, .22, .6, .1], [.42, .3, .44, .14, .98, .14, .75, -.1]],
    Boast: [[-.2, .02, .58, -.95, .5, .1, .5, .3], [.62, .04, .2, .8, .6, -.1, .8, -.4]],
    Kill: [[-.04, -.2, .58, -.5, .5, .7, .5, 0], [.54, -.16, .4, .6, .55, .55, .7, -.2]],
    Drop: [[.12, -.32, .58, -.1, .46, .88, .5, -.2], [.32, -.3, .56, .12, .46, .88, .5, -.2]]
  };
  // The feet of a walk between points. Each stays where it was put until the body has left it
  // behind, or the `leg` from `hub` is at full length, then swings to where the body will be, one at a time unless he runs. `home` is under the hip.
  function tread(g, o, j, home, on, hub, leg) {
    const slip = o.slip ||= {}, sole = o.sole ||= {}, was = o.trek && o.shoe?.[j] || sole[j] || home, away = a => hypot(a[0] - home[0], a[1] - home[1]);
    if (!on) {
      if (o.tread) { if (o.tread[j]) slip[j] = [was[0] - home[0], was[1] - home[1]]; if (j > 0) o.tread = 0; }
      if (slip[j]) { slip[j] = slip[j].map(n => n * exp(-g.dt / .06)); home = home.map((n, i) => n + slip[j][i]); }
      return o.sole[j] = home;
    }
    const all = o.tread ||= {}, f = all[j] ||= { at: was, u: 0, y: 0, w: g.w, far: 0 }, other = all[-j], dt = limit(g.w - f.w, 0, .05);
    const { vx, vz } = o, rate = hypot(vx, vz), span = mix(.28, .15, clamp(rate / 4.6)), ahead = min(span * .55, .36 / (rate || 1)), goal = [home[0] + vx * ahead, home[1] + vz * ahead];
    const long = hypot(goal[0] - hub[0], goal[1] - hub[1]);
    if (long > leg - .02) goal.forEach((n, i) => { goal[i] = mix(hub[i], n, (leg - .02) / long); });
    f.w = g.w;
    f.far = away(f.at);
    const back = [f.at[0] - hub[0], f.at[1] - hub[1]], spent = !f.u && f.far > .1 && back[0] * vx + back[1] * vz <= 0 && hypot(...back) > leg - .04;
    // Both feet leave the floor only in a run. In a walk the one in the air comes down first.
    if (spent && other?.u && rate < 3.4) other.u = min(1, other.u + dt / .12);
    if (!f.u && o.root !== j && (spent && !(other?.u && rate < 3.4) || f.far > .1 && !other?.u && (all.last !== j || (other?.far || 0) < .1))) { f.u = .001; f.from = f.at; all.last = j; }
    if (f.u) {
      f.u = min(1, f.u + dt / span);
      const e = smooth(0, 1, f.u);
      f.at = f.from.map((n, i) => mix(n, goal[i], e));
      f.y = (.05 + .02 * rate) * sin(TAU / 2 * f.u);
      if (f.u >= 1) f.u = f.y = 0;
    }
    return o.sole[j] = f.at;
  }
  function figure(P, g, o, v) {
    const mine = showing(g, o);
    const gold = o === g.you, light = gold ? KIT : THEIRS;
    const age = g.w - o.hit, wait = g.pause && g.w - g.pause, swings = gold ? BODY.swing : BODY.swingfoe, chaser = g.time && gold !== g.yours, serves = BODY.serve && g.server === gold, box = +!!(serves && g.side > 0);
    const seen = (BODY.miss || BODY.dive) && chaser && foresee(g), fate = BODY.miss && !o.dive && seen, miss = fate && fate.miss && (!g.pause || g.mood?.[3]);
    const receive = chaser && wait < (miss && !fate.far ? .96 : .2), stays = t => t - .32 * clamp((t - .16) / .36);
    // A dive that will not get there is drawn further back, so that the strings stop short (lead: o.way[4]).
    if (!o.dive) o.back = 0;
    else if (BODY.dive && seen && seen.miss) o.back = (o.back || o.way).map((n, i) => i === 4 ? mix(n, min(n, max(-.7, (seen.end[0] - seen.from[0]) * o.way[0] + (seen.end[2] - seen.from[2]) * o.way[1] - 1.65 - SHORT)), 1 - exp(-g.dt / .06)) : n);
    // The serve's own clock before the strike: `wind` runs up to 0 between points when the strike
    // is known ahead, or, with `tee`, while the picture waits on the strings of a serve just pressed.
    const tee = !g.pause && serves && g.swing < 0, wind = tee ? .16 * g.swing / g.tee : g.pause && serves && g.wind > -.16 && g.wind || 0;
    // Between points: `beat` is seconds since the point ended, `mood` what this player does about it.
    const beat = g.pause ? wait + (g.lag || 0) : 0, receiver = BODY.receive && beat && !g.over && g.server !== gold, ended = beat && !o.dive && g.mood;
    const mood = !ended ? 0 : gold === ended[2] ? ended[0] : g.over ? 'droop' : ended[1];
    const felt = mood === 'pump' ? smooth(.1, .24, beat) * smooth(.92, .74, beat) : mood ? smooth(.45, .68, beat - (miss ? .32 : 0)) * (g.over ? 1 : smooth(1.3, 1.08, beat - (miss ? .32 : 0))) : 0;
    // The server's eyes and head go down with the ball it bounces.
    const bow = mood === 'droop' ? felt : 0, watch = g.pause && BODY.between && g.server === gold && g.bob || 0, shift = clamp((beat - 1.1) / .8);
    const sway = receiver && g.mood && !g.still ? .13 * sin(TAU * shift) * sin(TAU / 2 * shift) : 0;
    const idle = o.idle = !BODY.between ? 0 : beat ? smooth(.15, .5, beat) : mix(o.idle ?? 0, 0, 1 - exp(-g.dt / .12)), lifted = o.lifted = beat ? receiver ? mood ? smooth(1.3, 1.95, beat) : g.warmup?.front ? 0 : smooth(1.15, 1.8, beat) : 0 : o.lifted || 0;
    const holds = g.server === gold && !(mine.v > 0) && !BEG.o && (g.mood?.[0] === 'pump' ? smooth(.8, 1.05, wait) : smooth(.14, .46, wait)) || 0, serve = o.holds = g.warmup?.front ? mix(o.holds || 0, holds, 1 - exp(-g.dt / .09)) : holds;
    // The stroke's clock in seconds from the hit: negative on the way to
    // the ball, positive after it, 9 when no stroke is being played. The
    // first frame of a hit is drawn on the hit, with the racket on the ball,
    // and the next has caught up.
    const fresh = o.struck !== o.hit;
    const due = receive && o.aim && (age > .3 || o.next < .25);
    const t = wind ? wind : due ? miss ? fate.far ? 9 : stays(g.time - fate.t + wait) : fate && (g.yours || !g.rally) ? min(0, g.time - fate.t) - wait : -o.next - wait : age < .7 ? fresh ? 0 : age : 9;
    // The server holds the ball out here, before and after it is in the hand.
    const ready = !BODY.serve ? 1 : g.pause ? g.cock || 0 : g.swing < 0 ? 1 - (g.low || 0) * -g.swing / g.tee : 1;
    const bh = box && (g.pause ? serve > 0 : g.shot?.name === 'Serve' && age < .7), fh = o.fh = BODY.serve && bh ? mix(o.fh ?? 0, g.kind === 0 ? 1 : 0, 1 - exp(-g.dt / (g.pause ? .15 : .03))) : 0, hold = between(HELD[box], STRIKE[box], ready).map((n, i) => i === 1 ? n : n + o.p[i]);
    // A ball too high to be struck is followed only as high as one that can be.
    const tend = n => 1 - exp(-g.dt / n), dive = o.dive || 0;
    const lie = dive && smooth(0, .15, dive) * smooth(1.14, .86, dive);
    const sunk = o.sunk = dive || o.sunk > .001 ? mix(o.sunk || 0, dive && smooth(0, .15, dive) * smooth(AIR + RISE, .98, dive), tend(.05)) : 0;
    const spot = due ? fate && (miss || g.yours || !g.rally) ? fate.p : o.aim : age < (BODY.lunge ? .66 : .4) && !dive ? o.contact : serve ? hold : 0;
    const aim = spot && spot[1] > 2.2 ? [spot[0], 2.2, spot[2]] : spot;
    const into = t < 0 ? smooth(-.62, -.16, t) : t < 9 ? (BODY.lunge ? smooth(.66, .22, t) : smooth(.44, .24, t)) : serve;
    // The server holds the ball out from a planted stance.
    const plant = serve || (g.server === gold && g.shot?.name === 'Serve' ? smooth(.3, .05, age) : 0);
    if (fresh && byYou(g) === gold && g.shot && age < .3) {
      const name = g.shot.name === 'Crosscourt' ? 'Drive' : g.shot.name, soft = name === 'Drop';
      o.finish = { name, by: soft ? .14 : .2, much: name === 'Drive' ? mix(.8, 1, clamp(((g.shot.kmh || 100) - 70) / 60)) : 1 };
    }
    if (!due) o.struck = o.hit;
    // Step into a wide contact. Taper the step beyond reach, and unwind
    // after a miss before the players walk back to their service positions.
    const d = aim && distance(o.p, aim);
    const step = d > .85 && !plant && !o.trek ? between(o.p, aim, into * min(1, d - .85, 4 / d ** 3) / d) : o.p;
    // The ball is met at arm's length to the side, not in front of the face: a body that would
    // stand on the ball's line is drawn beside it, feet and all.
    const way = aim && aim[0] < step[0] - .1 * (o.facing || 0) ? -1 : 1, aside = swings && aim && !plant && !o.dive && !(o.trek > 0) ? into * max(0, .8 + .16 * clamp(1 - aim[1]) - way * (aim[0] - step[0])) : 0, near = aim ? aim[2] - step[2] : 0, beside = min(aside, max(0, abs(near) - .62));
    // From the strike he walks to the T: `trek` is the seconds of it, -1 once he is there, runs, or has a ball to play.
    if (g.pause || !BODY.serve) o.trek = 0;
    else if (g.shot?.name !== 'Serve') o.trek = 0;
    else if (!o.trek && serves && age < .1) o.trek = .001;
    else if (o.trek > 0) o.trek += g.dt;
    // The front foot steps towards the T as the racket comes through (gait, with a small lift, hop). The lob from the right box
    // is played from the same feet, with the same step.
    const paced = serves ? g.pause ? wind || -1 : t > 8 ? -1 : t : -1, going = smooth(-.14, .02, paced), gait = GAIT * going * smooth(.5, .3, paced), hop = .28 * going * (1 - going) * smooth(.5, .3, paced);
    const lean = clamp(1 + (g.wind || -1) / .3) ** 2;
    o.root = serves && (g.pause ? g.wind > -.4 && g.wind < 0 : g.shot?.name === 'Serve' && age < .08) ? -g.side : 0;
    const goal = aside ? [limit(step[0] - way * aside, .3, W - .3), 0, step[2] + limit(near, -beside, beside)] : g.pause && serves ? [step[0] - g.side * lean * SWAY[0], 0, step[2] + lean * SWAY[1]] : step;
    const togo = distance(o.p, T), pace2 = hypot(o.vx, o.vz);
    if (o.trek > .25 && (pace2 < .1 || pace2 > 1.3 * TREK)) o.trek = -1;
    // At a ball on the side wall the body is BODY_OFF m from it, a quarter of a metre further out than his feet at most: the lunge, the arm and the racket do the rest.
    const stands = BODY.lunge && aim && !plant && !o.dive && !(o.trek > 0) ? min(BODY_OFF, C - abs(goal[0] - C) + .25 * into) : 0;
    const [x, , z] = plantFeet(o, [limit(goal[0], stands, W - stands), 0, goal[2]], g.dt);
    const k = P.scale(z), running = min(1, hypot(o.vx, o.vz) / 3.8) * (1 - sunk);
    // -1 is turned to the left wall, 1 to the right wall, 0 square on. A
    // ball in line with the body stays on the side already chosen.
    const turn = o.trek > 0 ? (o.facing < 0 ? -1 : 1) * (1 - .25 * smooth(.1, .4, o.trek)) * smooth(.15, .8, togo) : aim ? (BODY.serve && serve && g.pause ? 1 - 2 * box : (BODY.lunge && t > .02 && t < 8 ? o.facing < 0 : aim[0] < x - .1 * (o.facing || 0)) ? -1 : 1) * (bh ? mix(OPEN[0], OPEN[1], fh) : 1) * (BODY.lunge && t > 0 && t < 8 && !plant ? smooth(.62, .24, t) : 1) * (BODY.serve && serve && g.pause && !bh ? .6 + .4 * ready : 1) : receiver && lifted ? .5 * lifted * (o.p[0] < C ? -1 : 1) : sunk > .3 ? o.facing < 0 ? -1 : 1 : 0;
    const face = o.facing = mix(o.facing ?? turn, turn, tend(.09));
    // Into the back wall the feet still face the side wall, a little more to the corner, and
    // the swing is the one for a body turned about: a forehand on the left, a backhand on the right.
    const about = o.about = mix(o.about ?? 0, o.glass && (due || age < .5) ? 1 : 0, tend(.07)), side = face * (1 - 2 * about), fore = clamp(side), turned = abs(side);
    // How high the ball is met: `up` for a volley above the head, `low`
    // for a ball near the floor.
    const up = o.up = mix(o.up ?? (swings && aim ? smooth(1, 1.35, aim[1]) : 0), aim ? smooth(1, 1.35, aim[1]) : o.up || 0, tend(.08));
    const low = max(o.low = mix(o.low ?? 0, aim ? clamp(1 - aim[1]) : 0, tend(.1)), sunk * (1 - up));
    // How much of the pose is the backhand drive. Its lunge and its contact
    // are shaped apart from the other strokes.
    const bdrive = max(0, -side) * (1 - up), dig = smooth(.64, .82, low);
    const blend = (a, b, n) => a.map((m, i) => mix(m, b[i], n));
    // The pose at a moment of the stroke: the drive or the volley of the
    // side the body is turned to, coming out of waiting and going back to it.
    const served = wind || serves && !g.pause && g.shot?.name === 'Serve' && age < .7;
    // The ball is behind and somebody else's: he watches it over the shoulder, on the side he turned to first, the racket up in front of his chest.
    const wide = g.ball && !aim && !(wait > .4) && !dive && !g.warmup ? Math.atan2(x - g.ball[0], g.ball[2] - z) : 0, round = abs(wide) > 2.2 && wide * (o.watch || 0) < 0 ? wide - TAU * Math.sign(wide) : wide;
    const askew = o.watch = mix(o.watch || 0, Math.sign(round) * .8 * limit(abs(round) - .9, 0, 1.6), tend(.11));
    const rest = blend(BODY.ready ? blend(ALERT, side < 0 || askew > .05 ? ALERT_LEFT : ALERT_RIGHT, t > 0 && t < 8 ? 0 : max(smooth(.3, .8, turned), smooth(.1, .6, abs(askew)))) : WAITING, blend(HANG, READY, lifted), idle), stand = !BODY.serve ? SERVING : (at => fh ? blend(at(box), at(2), fh) : at(box))(n => blend(ADDRESS[n], DRAWN[n], g.pause ? g.cock || 0 : 1));
    // Head down to head up, the racket goes round beside him, not straight through his hand in one picture.
    const round2 = g.pause && serves ? 4 * (g.cock || 0) * (1 - (g.cock || 0)) : 0;
    stand[4] += (box ? .5 : .8) * round2;
    stand[6] += .5 * box * round2;
    // Where the serve was not known until it was struck, it was taken back as the length serve, and its own finish comes in after the ball.
    const kind = g.pause ? g.kind >= 0 ? g.kind : 1 : g.kind ?? 1, pre = g.pause ? kind : g.pre ?? kind, sweeps = n => SERVES[box && !n ? 2 : box][n];
    const swept = t => t < 0 || pre === kind ? pose(sweeps(t < 0 ? pre : kind), t) : blend(pose(sweeps(pre), t), pose(sweeps(kind), t), smooth(0, .05, t));
    // Turned halfway, the racket goes to the other side of the body level and in front, not up behind the cap.
    const midway = BODY.ready && side < 0 && (t < 0 || t > 8) ? 4 * smooth(.3, .8, turned) * smooth(.8, .3, turned) : 0;
    if (receiver && side < 0) [[1, .1], [3, -.12]].forEach(([i, m]) => { rest[i] += m * lifted * smooth(0, .4, turned); });
    // From the wait for the serve to the backhand it goes the same way.
    const over = BODY.receive && side < 0 && !beat ? 4 * idle * (1 - idle) * lifted : 0;
    rest[2] -= .3 * over;
    rest[5] -= 1.4 * over;
    rest[3] += .15 * midway;
    rest[5] -= .5 * midway;
    if (swings && side < 0 && !miss && !served && t > 0 && t < 8) LEVEL.forEach((m, i) => { rest[1 + i] = mix(mix(OVER[4][1 + i], m, smooth(.36, .42, t)), rest[1 + i], smooth(.55, .72, t)); });
    const at = t => {
      const w = served ? smooth(.62, .3, t) : (t < 0 ? smooth(-.85, -.56, t) : smooth(.64, .34, t)) * turned, n = side > 0 ? 0 : 1;
      const drive = pose(STROKES[n], t), dug = n && dig ? blend(drive, pose(STROKES[4], t), dig) : drive;
      const stroke = served ? t < 0 && !g.pause && g.low ? blend(swept(t), ADDRESS[box], g.low * smooth(-.05, -.16, t)) : swept(t) : blend(dug, pose(STROKES[n + 2], t), up);
      const out = served || t > 8 || !miss && !BODY.lunge ? 0 : (miss ? 1 : smooth(.3, .6, low)) * (1 - up), after = miss ? smooth(-.03, .04, t) : n ? smooth(.004, .05, t) : smooth(.03, .11, t), early = n ? smooth(-.16, -.05, t) : smooth(.05, .16, t);
      if (out) pose(WAYOUT[n + (miss ? 2 : 0)], t).forEach((m, i) => { if (i) stroke[i] = mix(stroke[i], m, out * (i > 8 && i < 12 ? early : after)); });
      // A drive at chest height is not bent down to: the trunk stays up, and the racket ends over the shoulder.
      const tall = swings && !served && t < 8 && !o.dive ? smooth(.45, .8, 1 - low) * (1 - up) : 0;
      stroke[13] = mix(stroke[13], min(stroke[13], .26), tall);
      stroke[14] *= 1 - .45 * tall;
      stroke[15] -= .5 * tall * smooth(-.3, 0, t);
      if (swings && !n && !served && !o.dive && t < 0) pose(COIL, t).forEach((m, i) => { if (i) stroke[i > 8 ? 12 : i] = mix(stroke[i > 8 ? 12 : i], m, smooth(-.045 - .06 * up, -.09 - .1 * up, t)); });
      if (swings && n && !served && !o.dive && !miss && t < 8) {
        // For a ball behind the player the body is already turned further round: the shoulders coil less
        // and the hand is held lower, or the upper arm comes across the chin.
        const aft = t < 0 ? smooth(z - .1, z + .3, 2 * z - aim[2]) * smooth(0, -.1, t) : 0;
        const high = smooth(.6, 1, up), [keys, by] = t < 0 ? [CROSS, smooth(-.03 - .05 * up, -.08 - .06 * up, t)] : [OVER, smooth(.06 * high, .025 + .1 * high, t) * (1 - out)];
        pose(keys, t).forEach((m, i) => { if (i) stroke[i > 8 ? 12 : i] = mix(stroke[i > 8 ? 12 : i], m, by); });
        stroke[2] -= .2 * aft * (1 - up);
        stroke[12] -= .45 * aft;
      }
      // The free hand points at the ball, over the racket hand and clear of it.
      if (tall && !n && !miss) [-.3, -.02, .52].forEach((m, i) => { stroke[9 + i] = mix(stroke[9 + i], m, tall * smooth(-.26, -.12, t) * smooth(.09, .02, t)); });
      if (tall && !n && !miss) pose(FINISH, t).forEach((m, i) => { if (i) stroke[i] = mix(stroke[i], m, tall * smooth(.02, .06, t)); });
      // Before it goes back for balance the free hand is out in front, clear of the racket arm.
      if (out && !n) [-.3, -.26, .56].forEach((m, i) => { stroke[9 + i] = mix(stroke[9 + i], m, out * smooth(-.16, -.06, t) * smooth(.16, .05, t)); });
      // On the backhand the free hand is held low in front, apart from the racket hand.
      if (swings && n && !served && t < 0) [-.36, -.36, .34].forEach((m, i) => { stroke[9 + i] = mix(stroke[9 + i], m, smooth(-.03, -.1, t)); });
      if (swings && !n && !served && t < 0) [-.3, -.54, .2].forEach((m, i) => { stroke[9 + i] = mix(stroke[9 + i], m, up * smooth(.02, -.06, t)); });
      // Every stroke ends with the racket brought back to the player's right, clear of trunk and head.
      if (swings && !served && !miss && t > 0 && t < 8) (n ? LEVEL : EXIT).forEach((m, i) => { stroke[1 + i] = mix(stroke[1 + i], m, n ? smooth(.36, .42, t) : smooth(.28, .4, t)); });
      // The finish belongs to the shot, and goes on while the player turns back to the front wall.
      const end = o.finish, ends = end && t > 0 && t < 8 && !served && !miss && !o.dive && ENDS[end.name];
      if (ends) {
        const by = end.much * (1 - about) * (1 - up) * smooth(.03, end.by, t) * smooth(.62, .36, t);
        ends[n].forEach((m, i) => { stroke[1 + i] = mix(stroke[1 + i], m, by); });
      }
      // A swing that will fall short is taken back well clear of the cap.
      if (miss && n && t < 0) [[3, .12], [6, .35]].forEach(([i, m]) => { stroke[i] += m * smooth(-.08, -.2, t); });
      if (miss) {
        stroke[5] = mix(stroke[5], -.9, smooth(-.16, -.06, t) * smooth(.24, .06, t));
        stroke[13] = min(stroke[13], n ? .36 : .5);
        stroke[15] = mix(stroke[15], n ? 1 : 1.2, smooth(n ? -.14 : -.3, -.05, t));
      }
      const all = served ? blend(rest, stroke, w) : blend(blend(rest, stroke, w), stand, serve * (1 - w));
      // Out of a backhand the shoulders open to the front first, so the racket arm is never behind the trunk.
      if (swings && n && !served && !miss && t > 0 && t < 8) all[12] = min(all[12], -.95 * smooth(.33, .42, t));
      // Out of a high backhand the shoulders open first, so the racket comes down beside the head, not behind it.
      if (ends && n) {
        const wide = end.much * (1 - about) * (1 - up) * smooth(.28, .4, t) * smooth(.66, .5, t);
        all[12] = min(all[12], -.95 * wide);
        [.62, -.1, .36, .75, .62, .2].forEach((m, i) => { all[1 + i] = mix(all[1 + i], m, .85 * wide); });
      }
      // On the backhand the chest turns to the back of the court as the racket is taken back, and unwinds into the ball:
      // it is where it was again at the hit. Less for a volley and a ball at full stretch, none into the back wall.
      // The turn is added up to three quarters of a radian past the feet, and no further: a body already turned that far is left alone.
      if (n && !served && !o.dive && !miss && t < 0) all[12] = min(all[12] + .45 * smooth(-.6, -.32, t) * smooth(0, -.13, t) * (1 - up) * (1 - about) * (1 - .7 * smooth(1.5, 2.1, d || 0)) * turned, max(all[12], .75));
      // To the backswing the racket goes round low and wide, not past the face.
      const round = swings && !n && !served && !serve && t < 0 ? 4 * w * (1 - w) : 0;
      all[1] += .1 * round;
      all[2] -= .42 * round;
      all[3] -= .3 * round;
      all[4] += .9 * round;
      // From the right of the court a raised forearm is seen lying on the upper arm: the shoulders coil further there.
      const back = (served || serve ? BODY.serve : swings) && (t < 0 || t > 8) ? (1 - up * smooth(-.24, -.14, t)) * max(0, side) * smooth(W * .4, W * .7, x) * smooth(-.2, .1, all[2]) : 0;
      all[12] += .5 * back;
      // The racket crosses from one side of the head to the other low in
      // front of the chest, not across the face.
      const dip = 4 * (BODY.serve && serve || served && t < 0 ? 0 : !BODY.serve && serve ? serve * (1 - serve) : t > 0 && t < 8 && swings && !served && !miss ? 0 : t > 0 && (side > 0 || BODY.ready && out) ? .55 * (side < 0 ? 1.4 * out : served || BODY.ready ? 1 : out) * w * (1 - w) : t * side < 0 === !BODY.ready ? (1 - out) * w * (1 - w) * (t < 0 ? smooth(-.52, -.7, t) : 1) : 0);
      // After a full finish it comes down once, to the ready place, not below it and up again.
      const eased = dip * (ends ? 1 - end.much * (1 - about) * (1 - up) : 1);
      const rise = BODY.lunge && t > 0 && t < 9 && !served ? smooth(.1, .5, t) * (1 - up) : 0;
      all[13] = mix(all[13], .1, .8 * rise);
      all[14] *= 1 - rise;
      all[15] = mix(all[15], -.7, rise);
      if (felt) pose(MOODS[mood], beat).forEach((n, i) => { all[i] = mix(all[i], n, felt); });
      if (g.over && bow) all[13] += .04 * sin(2.4 * beat);
      all[2] -= .3 * eased;
      all[5] -= 1.7 * eased;
      const lift = about * smooth(0, .1, t) * smooth(.62, .3, t);
      if (lift) [side < 0 ? .4 : .02, .3, side < 0 ? .54 : .42, side < 0 ? .3 : -.3, .93, .15].forEach((n, i) => { all[1 + i] = mix(all[1 + i], n, lift); });
      if (sunk) [.62, 1, 1].forEach((n, i) => { all[13 + i] = mix(all[13 + i], n, sunk); });
      return all;
    };
    // Away from the hit the pose eases to where it is going, so a change
    // of mind never jumps. Near the hit it follows the stroke exactly.
    const slack = tee ? 0 : (swings && side < 0 && !served && !miss && t > .28 && t < .6 ? .025 : .07) * smooth(.08, .3, abs(t)), now = at(t), follow = slack ? tend(slack) : 1;
    if (BEG.o && !o.dive) (begs(o) ? RAISED : EASY).forEach((n, i) => { if (i) now[i] = mix(now[i], n, BEG.u); });
    if (mine.v) moved(mine).forEach((n, i) => { if (i) now[i] = mix(now[i], n, mine.v); });
    // The break: out of the win and the loss, the racket down.
    if (g.out > 0) HANG.forEach((n, i) => { if (i) now[i] = mix(now[i], n, smooth(0, EASE, g.out)); });
    const q = o.pose = (o.pose || now).map((m, i) => mix(m, now[i], follow));
    if (BODY.dive && o.dive > AIR + .3 && abs(t) > .5 && turn > 0) [.62, -.45, .28, .95, -.3, .25].forEach((m, i) => { q[1 + i] = mix(q[1 + i], m, smooth(-1, -.3, side) * smooth(.4, -.2, side)); });
    // Knees a little bent while the ball is in play.
    const crouch = o.crouch = BODY.receive ? mix(o.crouch ?? 0, receiver ? lifted : 0, tend(.12)) : 0;
    const set = o.set = mix(o.set ?? 0, g.pause && !(receiver && beat > 1.6) ? 0 : 1, tend(.15)), stride = sin(o.step) * running;
    // The hips turn with the feet, further round for a ball behind the
    // player. The shoulders coil past them for the backswing and open to
    // the front wall on the follow-through, and the hips give some of the way.
    const deep = aim ? clamp((z - aim[2] + .15) / .6) * into * (1 - about) : 0;
    const strolls = g.pause > 0 && !o.dive && !lie && (!(o.stay > .5) || g.w - g.pause + (g.lag || 0) > o.stay), rate = hypot(o.vx, o.vz);
    o.bound = mix(o.bound || 0, strolls ? -1.1 * o.vx / (rate || 1) * smooth(.9, 2.2, rate) * (1 - mine.v) : 0, tend(.1));
    const hips = .4 * askew * (1 - .7 * running), yaw = o.bound * (1 - turned) + (mine.v ? mine.v * mine.spin * mine.side : 0) + 3 * toRef(o) * begs(o) + -(1.45 + .35 * deep + .24 * about + (bh ? SHUT * mix(-.4, 1, ready) * (g.pause ? 1 : smooth(.3, .02, age)) : 0)) * face + hips;
    const frame = a => [[cos(a), 0, sin(a)], [-sin(a), 0, cos(a)]];
    const HAT = { turn: 12, tip: .7, low: .45, up: .26, out: .09, long: .16, wide: .08, thin: .045, thick: .03 };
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
      const h = .86 - .035 * set - .07 * crouch - .04 * plant - q[15] * (.08 + .2 * low) - .05 * abs(stride) + .014 * sin(g.t / 420 + gold * 2);
      const sat = .42 * sin(lean) * fore, sit = .12 * st * bdrive;
      const [hipsR] = frame(yaw - side * open), [R, F] = frame(yaw - side * q[12] + askew - hips);
      const hip = [x + sway - (sat + sit) * feetF[0], h - .3 * abs(sway), z - (sat + sit) * feetF[2]];
      const chest = add(hip, [feetF[0] * sin(lean), cos(lean), feetF[2] * sin(lean)], .5);
      const head = add(chest, [feetF[0] * (.04 + .1 * lean + .1 * bow), .2 - .04 * lean - .16 * bow, feetF[2] * (.04 + .1 * lean + .1 * bow)]);
      return { st, h, sat, sit, hipsR, R, F, hip, chest, head };
    };
    const bowed = b => {
      const n = mine.v && mine.nod ? mine.v * limit(mine.nod, -1, 1) : 0;
      if (n) b.head = add(b.head, [feetF[0] * (n < 0 ? -.1 : -.07) * n, n < 0 ? .09 * n : -.01, feetF[2] * (n < 0 ? -.1 : -.07) * n]);
      return b;
    };
    // A direction or a place given as right, up and forward in a trunk's shoulders.
    const world = (b, v) => [v[0] * b.R[0] + v[2] * b.F[0], v[1], v[0] * b.R[2] + v[2] * b.F[2]];
    const inside = (b, v) => [v[0] * b.R[0] + v[2] * b.R[2], v[1], v[0] * b.F[0] + v[2] * b.F[2]];
    // A hand is never in or behind the trunk or the head, or close across
    // the face, and never so near
    // its own shoulder that the elbow folds shut. `j` is 1 for the right arm.
    const free4 = served || serve ? BODY.serve : t < 9 ? swings : BODY.ready, bend = free4 ? .42 : .29;
    const reach = (v, j) => {
      // Above the head it stays on its own side.
      const r = max(v[0] * j, -.5 + .78 * smooth(.25, .45, v[1])), face = .22 * smooth(-.06, .1, v[1]) * smooth(.75, .55, v[1]);
      const w = [r * j, v[1], max(v[2], .16 + face - 2.5 * max(0, r - .2) - 3 * max(0, v[1] - .5), .36 * smooth(.3, .45, v[1]) * smooth(.6, .45, r) - (j < 0 && free4 ? .42 * smooth(-.12, -.36, v[1]) : 0))];
      const from = [w[0] - .2 * j, w[1], w[2]], d = hypot(...from) || 1;
      return d < bend ? [.2 * j + from[0] * bend / d, from[1] * bend / d, from[2] * bend / d] : w;
    };
    const now2 = trunkOf(q), { st, sat, sit, hipsR, R, F, hip: home } = bowed(now2);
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
        const gap = hypot(...to), move = (limit(gap - 1.06, 0, miss ? .34 : .45) - max(0, .5 - gap)) / gap;
        shift = add(shift, world(b, to), move);
        to = add(to, to, -move);
        // The hand is one racket length back from the ball along the racket's
        // direction in the key at the hit, as near as the arm allows. For a
        // high ball the arm is longer, and a high forehand's elbow is out to the side.
        const d = hypot(...to), want = hypot(...add(to, swing, -.46));
        const arm = limit(mix(want, d - .25, served ? 0 : up), max(free4 ? .52 : .34, d - .42), .67);
        [met] = fold([.2, 0, 0], add(to, [.2, 0, 0]), arm, .46, blend(free4 ? served && box ? [.45, -.7, -.55] : [0, -1, -.3] : swing.map(n => -n), [.9, -.3, 0], served ? 0 : up * fore * fore));
        const kept = reach(met, 1);
        if (distance(kept, met) + abs(kept[1] - met[1]) < 1e-6) break;
        shift = add(shift, world(b, add(kept, met, -1)), -1);
      }
      chest = add(chest, shift, meet);
      head = add(head, shift, .8 * meet);
      const hang = swings && t > 0 && side < 0 && !miss && !served ? mix(meet, smooth(.08, 0, t), smooth(.6, .3, low) * smooth(1, .7, up)) : meet;
      hand = add(add(hand, met, hang), key, -hang);
      // The whole swing is tilted by what tips the key's racket onto the ball.
      const onto = unit(add(add(to, [.2, 0, 0]), met, -1)), axle = cross(swing, onto), most = hypot(...axle);
      if (most > .001) {
        const a = axle.map(n => n / most), tilt = hang * Math.atan2(most, dot(swing, onto)), side = cross(a, dir), keep = dot(a, dir) * (1 - cos(tilt));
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
    let shoulder = from(chest, .2, 0, 0), other = from(chest, -.2, 0, 0), across;
    let elbow;
    const walls = (p, n) => free4 ? [limit(p[0], n, W - n), p[1], limit(p[2], n, L - n)] : p;
    if (t) grip = walls(grip, .08);
    // The handshake: both hands are in the one place between the two, and go up and down together.
    if (mine.move === 'shake') grip = [C + .03 * mine.side, 1.04 + .035 * sin(TAU * mine.t / .42) * smooth(.3, .45, mine.t) * smooth(1.7, 1.3, mine.t), short - .06];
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
      for (let n = 0; n < 3; n++) dir = unit(add(walls(add(grip, dir, .46), .2 * smooth(0, .12, abs(t))), grip, -1));
      centre = add(grip, dir, .46);
    }
    // The glass stops the racket, so the swing goes on up it.
    if (about > .5 && centre[2] < .06) {
      grip[2] = max(grip[2], .1);
      const w = .06 - grip[2], h = sqrt(max(0, .2116 - w * w - min(.2, abs(centre[0] - grip[0])) ** 2));
      centre = [grip[0] + limit(centre[0] - grip[0], -.2, .2), grip[1] + (centre[1] < grip[1] - .2 ? -h : h), .06];
    }
    // The free hand. The server holds the ball up on it. It is never held
    // so close to its own shoulder that the elbow folds shut.
    const loose = from(chest, q[9], min(q[10], (mine.v || 0) + .26 - .5 * deep + begs(o)), q[11]), free = serve && t > 8 && !BODY.serve && !BODY.between ? between(loose, [hold[0], hold[1] - .075, hold[2]], serve) : serve && t > 8 || wind ? (() => {
      const down = g.pause && g.bob || 0, pad = BODY.serve ? mix(.05, .1, ready) : .1, y = g.pause && wait > .48 ? g.ball[1] : hold[1], away = g.pause ? g.wound > .2 ? smooth(.95, .6, -g.wind / g.wound) : 0 : smooth(-.16, -.05, wind);
      return between(loose, [hold[0] - (BODY.serve ? .03 * ready : .03) - .32 * down * (1 - down), mix(min(1.2, y) - pad, max(.8, y + pad), down), hold[2] - .02], (wind ? 1 : serve) * (1 - away));
    })() : loose;
    // While he serves, the elbow's side is behind the arm: down the arm, as for the other strokes, it had no side at all when the hand hung low.
    const easy = o.easy = mix(o.easy ?? +!!(serve || served), serve || served ? 1 : 0, tend(.1));
    let [crook, palm] = fold(other, walls(from(chest, ...reach(inside(now2, add(free, chest, -1)), -1)), .08), .36, .33, local(...blend([-.4 - (mine.v && mine.out || 0) * mine.v - 2.4 * max(0, -q[12] - .3) * fore, -1, -.5], [-.35, -.35, -1], easy)));
    if (g.pause && g.server === gold) o.got = wait < .5 ? 0 : min(1, (o.got || 0) + (distance(palm, hold) < .16 ? g.dt / .2 : 0));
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
    const skin = tone(.05), big = 1.1, [shirt, sleeve, panel, trim, cloth] = [.44, .44, .24, .92, .2].map(tone);
    // A sleeve or a leg of the shorts, round at the body and cut across at `b`. The cut opens to an ellipse as the limb, `long` metres of it, turns to us.
    const tube = (a, b, wide, thin, long, colour, hem, more) => {
      const turn = Math.atan2(b[1] - a[1], b[0] - a[0]), r = thin * big * k / 2, open = [...b, r * sqrt(max(0, 1 - (hypot(b[0] - a[0], b[1] - a[1]) / long / k) ** 2)), r, turn, -TAU / 4, TAU / 4];
      c.beginPath();
      // A seam (`more` below 0) runs down both sides and round the cut, not over the shoulder.
      if (more < 0) c.moveTo(a[0] + wide * big * k / 2 * sin(turn), a[1] - wide * big * k / 2 * cos(turn));
      else c.arc(...a, wide * big * k / 2, turn + TAU / 4, turn - TAU / 4);
      c.ellipse(...open);
      if (more < 0) c.lineTo(a[0] - wide * big * k / 2 * sin(turn), a[1] + wide * big * k / 2 * cos(turn));
      else c.closePath();
      if (more) return line(null, hem, abs(more));
      fill(null, colour);
      c.beginPath();
      c.ellipse(...open);
      line(null, hem, .024 * k);
    };
    // Outline every part of a group, then fill every part, so the parts
    // join as one silhouette with no seam at a knee or an elbow.
    const body = (parts, alpha = 1) => {
      for (const points of parts) taperline(points, ink(light, alpha), fine * 1.7);
      for (const part of parts) taperline(part, skin, 0);
    };
    c.save();
    c.globalAlpha = v;
    c.lineCap = c.lineJoin = 'round';
    // A dive: the whole body in one line behind the racket, hips to strings, first
    // low through the air at the ball, then on the chest with the shins thrown up behind.
    // `press`: hands under the shoulders and knees under the hips, a quarter of a second
    // after landing. `flick`: the wrist brings the racket up off the ball.
    const laid = lie && (() => {
      const [wx, wz, , ball, lead] = BODY.dive && o.back || o.way, down = smooth(AIR - .02, AIR + .1, dive), air = 1 - down;
      const press = smooth(.54, .82, dive), kick = smooth(AIR + .02, AIR + .14, dive) * smooth(.74, .52, dive), flick = smooth(AIR, AIR + .1, dive) * smooth(.72, .5, dive) * (o.met ?? 1), palms = smooth(AIR - .1, AIR + .06, dive);
      const y = mix(mix(mix(.72, .36, smooth(0, .26, dive)), .15, down), .42, press), rise = limit(Math.atan2(ball[1] - y, 1.5), -.06, .4) * air + mix(.1, .36, press) * down;
      const A = [wx * cos(rise), sin(rise), wz * cos(rise)], roll = -.45 * wx * (1 - press), R = [wz * cos(roll), sin(roll), -wx * cos(roll)];
      const hip = [o.p[0] + wx * lead, y, o.p[2] + wz * lead], chest = add(hip, A, .5), head = BODY.dive ? add(add(add(chest, A, .27), R, -.06), [0, .12, 0]) : add(add(chest, A, .24), [0, .1, 0]);
      const shoulder = add(add(chest, R, .2), A, .06), other = add(chest, R, -.2);
      const arm = unit(blend(unit(add(ball, shoulder, -1)), [wx * mix(1, .5, press), .07 - shoulder[1], wz * mix(1, .5, press)], down));
      const grip = add(shoulder, arm, .67), centre = add(grip, unit(blend(arm, [wx * mix(1, .45, flick), .06 + .9 * flick, wz * mix(1, .45, flick)], down)), .46);
      // The free arm trails, then reaches down to meet the floor first, and pushes up from there.
      const palm = add(add(other, R, -.2 - .12 * palms * (1 - press)), A, mix(BODY.dive ? .3 : -.58, BODY.dive ? .3 : .2, palms));
      palm[1] = mix(palm[1], .06, palms);
      const leg = j => {
        const socket = add(hip, R, j * .09), foot = add(add(socket, A, j > 0 ? -.88 : -.74), R, j * .1);
        foot[1] = mix(foot[1] + (j > 0 ? .02 : .12), .09 + kick * (j > 0 ? .3 : .42), down);
        const knelt = [socket[0] - wx * .4 + R[0] * j * .06, .07, socket[2] - wz * .4 + R[2] * j * .06];
        for (const i of [0, 1, 2]) foot[i] = mix(foot[i], knelt[i], press);
        return { socket, foot };
      };
      // Nothing goes through a wall or the floor: the body stops short of the one, and is lifted off the other.
      const off = [limit(centre[0], .1, W - .1) - centre[0], 0, limit(centre[2], .1, L - .1) - centre[2]];
      const put = (p, r = .07) => { const q = add(p, off); return [limit(q[0], .08, W - .08), max(r, q[1]), limit(q[2], .08, L - .08)]; };
      return { hip: put(hip, .13), chest: put(chest, .15), head: put(head, .16), shoulder: put(shoulder), other: put(other), grip: put(grip, .05), centre: put(centre, .05), palm: put(palm, .05),
        R, back: A.map(n => -n), leg: j => { const { socket, foot } = leg(j); return [put(socket, .12), put(foot)]; } };
    })();
    const under = lie ? blend(hip, laid.hip, lie) : hip, ground = P(under[0], 0, under[2]);
    if (!BODY.shadow) oval(ground, k * (.58 + .26 * st), k * .12, ink(navy, .48 * (1 - lie)));
    glow(ground, k * .87, k * .25, light, .13);
    // Legs. Turned to a side wall, the far leg strides to the ball and the
    // near leg trails behind. Thighs are thicker than calves and calves
    // than ankles, so the legs read as legs and not as sticks.
    const room = aim ? max(.2, distance([x, 0, z], aim) - .4 + .1 * bdrive) : 9;
    const legs = [-1, 1].map(j => {
      // 1 is the leading leg, -1 the trailing one, 0 either leg square on.
      const lead = 2 * clamp(.5 - j * side) - 1, held = BODY.lunge && t > .05 && t < 9 && !o.dive && (!g.over || miss) && o['nail' + j] && !o.trek ? lead > 0 ? smooth(.5, .28, t) : smooth(.38, .2, t) : 0, walks = strolls || o.trek > 0, pace = walks ? 0 : stride * j * (1 - held), drop = min(hip[1] - .07, .91), lift = (lead > 0 ? hop : 0) + (walks ? o.tread?.[j]?.y || 0 : .16 * max(0, -pace) * (1 - .8 * st)) + hip[1] - .07 - drop, drag = lead > 0 ? -.8 * lead : 0;
      // In a lunge the trailing leg is long behind the hips, up on its toes,
      // and the leading foot is far enough out that its knee stays below the hip.
      const back = sqrt(max(.01, .81 - (drop - .12) ** 2)), out = max(.42 + .14 * bdrive, sqrt(max(0, .44 - drop * drop)));
      // The backhand's leading foot reaches out early in the stride and the body follows it down.
      const along = lead > 0 ? min(lead * mix(.1, out, mix(st, smooth(0, .6, st), bdrive)), room) : lead * mix(.1, back, st), tip = .12 * st * max(0, -lead);
      const wide = j * (mix(.3, .09, turned) + .09 * plant + .1 * crouch);
      let fx = limit(hip[0] - sway + drag * slid[0] + (along + sat * (1 - st) + sit) * feetF[0] + wide * feetR[0] + .08 * pace + (lead > 0 ? -g.side * gait * TOT[0] : 0), stands && lead > 0 ? mix(.16, SHOE_OFF, into * lead) : .16, W - (stands && lead > 0 ? mix(.16, SHOE_OFF, into * lead) : .16));
      let fz = max(.04, hip[2] + drag * slid[2] + (along + sat * (1 - st) + sit) * feetF[2] + wide * feetR[2] + .32 * pace + (lead > 0 ? gait * TOT[1] : 0));
      if (t <= .05) o['nail' + j] = [fx, fz];
      else if (held) [fx, fz] = [fx, fz].map((n, i) => mix(n, o['nail' + j][i], held));
      const sole = tread(g, o, j, [fx, fz], walks, [hip[0] + .09 * j * hipsR[0], hip[2] + .09 * j * hipsR[2]], sqrt(max(.05, .845 - (hip[1] - .07) ** 2)));
      [fx, fz] = sole;
      (Object.hasOwn(o, 'shoe') ? o.shoe : o.shoe = {})[j] = sole;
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
      return { j, fx, fz, lift, heel, toes, knee, ankle, socket, top: flat(socket), far: fz };
    }).sort((a, b) => b.far - a.far);
    if (lie) {
      const bend = (a, b, e, la, lb) => fold(a, b, la, lb, add(e, between(a, b, .5), -1));
      for (const l of legs) {
        const [socket, foot] = laid.leg(l.j), top = blend(l.socket, socket, lie), pole = blend(l.knee, add(between(socket, foot, .5), [0, -.1, 0]), lie);
        [l.knee, l.ankle] = bend(top, blend(l.ankle, foot, lie), pole, .47, .45);
        l.knee[1] = max(.07, l.knee[1]);
        l.socket = top;
        l.top = flat(top);
        [l.fx, , l.fz] = l.ankle;
        l.lift = max(0, l.ankle[1] - .07);
        l.heel *= 1 - lie;
        l.toes = unit(blend(l.toes, [laid.back[0], 0, laid.back[2]], lie));
      }
      for (const [was, n] of [[hip, 'hip'], [chest, 'chest'], [head, 'head'], [shoulder, 'shoulder'], [other, 'other'], [grip, 'grip'], [centre, 'centre'], [palm, 'palm']]) laid[n] = blend(was, laid[n], lie);
      // Half way between two poses the back and the racket keep their length.
      const back = add(laid.chest, laid.hip, -1), grow = max(0, .5 / (hypot(...back) || 1) - 1);
      for (const n of ['chest', 'head', 'shoulder', 'other', 'grip', 'centre', 'palm']) laid[n] = add(laid[n], back, grow);
      const aimed = add(laid.centre, laid.grip, -1);
      ({ hip, chest, head, shoulder, other } = laid);
      across = unit(blend(R, laid.R, lie));
      [elbow, grip] = bend(shoulder, laid.grip, add(elbow, [0, -.1, 0]), .36, .33);
      centre = add(grip, unit(hypot(...aimed) > .05 ? aimed : laid.back), .46);
      centre[1] = max(.05, centre[1]);
      [crook, palm] = bend(other, laid.palm, blend(crook, add(add(add(between(other, laid.palm, .5), across, -.4), laid.back, .3), [0, -.15, 0]), lie), .36, .33);
      for (const p of [elbow, crook]) p[1] = max(.06, p[1]);
      // The shadow lies along the body, or a dive up the court reads as a crouch.
      line([between(legs[0].ankle, legs[1].ankle, .5), hip, head, centre].map(p => P(p[0], 0, p[2])), ink(navy, .5 * lie), k * (BODY.dive ? mix(.3, .46, smooth(AIR, AIR + .1, dive)) : .3));
    }
    if (!v) {
      c.restore();
      return { centre };
    }
    for (const { fx, fz, lift } of legs) oval(P(fx, 0, fz), ...(BODY.shadow ? [k * .22, k * .055, ink(navy, mix(.35, .8, smooth(.09, 0, lift)))] : [k * .19, k * .045, ink(navy, .8 - 3 * lift)]));
    legs.forEach(({ fx, fz, lift, heel, toes, top, knee, ankle }, n) => {
      const joint = flat(knee), foot = flat(ankle), away = toes[2] > .5;
      if (away) shoe();
      body([[[top, joint], .15, .1], [[joint, foot], .102, .062]], n ? .95 : .6);
      tube(foot, between(joint, foot, .5), .07, .092, .225, tone(n ? .62 : .45), tone(n ? .9 : .65));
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
    // Shorts: one cut of cloth over both thighs, open at the leg, with a stripe down the outside of each.
    for (const more of [fine * 1.7, 0]) for (const { top, knee } of legs) tube(top, between(top, flat(knee), .56), .18, .185, .263, cloth, more ? edge : tone(.6), more);
    for (const { j, socket, knee } of legs) {
      const seam = hipsR.map(n => n * j * .088);
      if (seam[2] < .03) line([add(socket, seam), add(between(socket, knee, .54), seam)].map(flat), trim, .03 * k);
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
      if (part !== 2) for (const more of [-fine * 3.4, 0]) tube(a, between(a, b, .6), .13, .145, .216, sleeve, more ? dim ? edge : ink(navy) : trim, more && (dim ? fine * 1.7 : more));
      if (worn && sewn.sleeve && !band && !dim && part !== 2 && .038 * fine2 > 1.6) {
        c.save();
        c.translate(...between(a, b, .34));
        c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) - TAU / 4);
        c.scale(.04 * k, .04 * k);
        glyph(worn, tone(.86), 1);
        c.restore();
      }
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
    // The sponsor's mark on the shirt: in the plane of the trunk, on its back or its chest, whichever we see.
    const worn = arena.show && arena.worn[+!gold], sewn = arena.show && arena.kits[+!gold], fine2 = k * zoom / dots();
    const crest = () => {
      if (!worn) return;
      const wide = across || R, up = unit(add(chest, hip, -1)), out = unit(cross(wide, up)), seen = dot(out, unit(add([C, 5, -9], chest, -1))), way = seen > 0 ? 1 : -1;
      for (const [down, left, r] of way > 0 ? sewn.chest : sewn.back) {
        const there = smooth(.3, .55, abs(seen)) * smooth(1.6, 2.4, r * fine2);
        if (there < .02) continue;
        const mid = add(add(add(chest, up, -down), wide, -left), out, .1 * way), [x, y] = flat(mid), [a, b] = flat(add(mid, wide, -way * r)), [d, e] = flat(add(mid, up, -r));
        c.save();
        c.globalAlpha *= there;
        c.transform(a - x, b - y, d - x, e - y, x, y);
        glyph(worn, tone(r > .08 ? .78 : .86), 1);
        c.restore();
      }
    };
    const trunk = () => {
      const top = flat(chest), low = flat(hip), wide = across || R, up = unit(add(chest, hip, -1)), out = unit(cross(wide, up));
      const [X, D] = [wide, out].map(way => add(flat(add(chest, way, .1)), top, -1).map(n => 10 * n)), down = unit(add(low, top, -1)), flank = [down[1], -down[0]];
      // Where a ring round the spine, `y` over the shoulders, is widest toward `turn`: 0 our right, a quarter down the back, a half our left.
      const ring = (y, w, d) => {
        const mid = flat(add(chest, up, y));
        return turn => {
          const to = [0, 1].map(i => flank[i] * cos(turn) + down[i] * sin(turn)), a = w * (X[0] * to[0] + X[1] * to[1]), b = d * (D[0] * to[0] + D[1] * to[1]), n = hypot(a, b) || 1;
          return mid.map((m, i) => m + (a * w * X[i] + b * d * D[i]) / n);
        };
      };
      const half = [0, .5, 1, 1.5, 2, 2.5, 3].map(n => n * TAU / 6), collar = ring(.09, .085, .07), yoke = ring(.03, .2, .085), rib = ring(-.18, .195, .115), waist = ring(-.36, .165, .11), hem = ring(-.53, .19, .13);
      const shape = [yoke, rib, waist].map(at => at(0)).concat(half.map(hem), [waist, rib, yoke, collar].map(at => at(TAU / 2)), [collar, yoke, rib].map(at => at(0)));
      const dressed = () => {
        line(shape, edge, .03 * k + fine * 1.7);
        line(shape, shirt, .03 * k);
        fill(shape, shirt);
        for (const n of [0, TAU / 2]) line([rib, waist, hem].map(at => between(at(n), at(TAU / 2 - n), .07)), panel, .045 * k);
        // The neckline, and on the chest the buttons.
        line(half.map(collar), trim, .05 * k);
        if (out[2] < -.3) line([[.07, .08], [-.08, .11]].map(([y, d]) => flat(add(add(chest, up, y), out, d))), trim, .024 * k);
        crest();
      };
      const at = flat(head);
      body([[[top, between(top, at, BODY.dive ? mix(.55, 1, lie) : .55)], .1, .09]]);
      dressed();
      // A head with hair above a headband, and a cap's peak that shows
      // which way the player is looking.
      // The head follows the ball, as far as the neck turns.
      const ahead = BODY.serve && serve && g.pause ? (bh ? .55 : 1) * serve * (1 - watch) * (1 - ready) * (1 - felt) : 0, ball = felt > .02 && mood === 'strings' ? centre : g.ball || aim, seen = bow > .02 ? yaw * .9 + mix(o.gaze ?? 0, (o.gaze ?? 0) < 0 ? -1 : 1, bow) : ball ? limit(abs(askew) > .05 ? round : Math.atan2(head[0] - ball[0], ball[2] - head[2]), yaw + askew - hips - (bh ? side * q[12] : 0) - 1.3, yaw + askew - hips - (bh ? side * q[12] : 0) + 1.3) : yaw * .9;
      const gaze = o.gaze = mine.v ? mix(o.gaze ?? 0, yaw + mine.side * (mine.look || 0), 1 - exp(-g.dt / .08)) : begs(o) ? mix(o.gaze ?? 0, 3 * toRef(o), begs(o)) : mix(o.gaze ?? seen, seen * (1 - ahead), 1 - exp(-g.dt / .08));
      const drop = ball ? limit(Math.atan2(ball[1] - head[1], hypot(ball[0] - head[0], ball[2] - head[2])), -.45, .2) : 0;
      const nod = o.nod = mine.v ? mix(o.nod ?? 0, mine.move === 'nod' ? -.5 * abs(sin(5 * mine.t)) : mine.nod, 1 - exp(-g.dt / .08)) : mix(o.nod ?? drop, mix(mix(drop * (1 - ahead), -1, bow), -.8, .7 * watch), 1 - exp(-g.dt / .08));
      // The cap turns no faster than a neck does, so it never jumps round between two pictures.
      const swing = o.cap = (o.cap ?? gaze) + limit(gaze - (o.cap ?? gaze), -HAT.turn * g.dt, HAT.turn * g.dt);
      const [, look] = frame(swing), size = 1.1, [lx, , lz] = look;
      const rx = .105 * size * k, ry = .125 * size * k;
      // The head tips with the eyes, less far than they drop, and the cap tips with the head: its
      // band and its peak stay in one line. A body that lies on the floor has its head along it.
      const pitch = limit(HAT.tip * nod, -HAT.low, .2), cs = cos(pitch), sn = sin(pitch), roll = Math.atan2(-lx * sn, cs - HAT.up * lz * sn);
      const neck = unit([at[0] - top[0], at[1] - top[1]]), lain = lie ? Math.atan2(lie * neck[0], 1 - lie - lie * neck[1]) : 0;
      // More of the crown shows from behind, and on a head tipped toward the camera.
      const brim = ry * (.08 + .5 * max(0, lz) + .4 * lz * sn);
      // The peak is a flat plate that grows out of the band on the side the player looks to. From
      // the side it is a thin line. Turned to the camera it is a visor across the brow, not a
      // stick down the face. A step up the court is a little way up the picture.
      // It starts on the band, which tips with the head. On a head that lies on its side it
      // points on past the crown, the way the body dives.
      const shown = (p, n, q = [0, 0]) => [q[0] + k * n * p[0], q[1] - k * n * (p[1] + HAT.up * p[2])];
      const [bx, by] = shown(look, HAT.out, [0, brim - .02 * k]), band = [bx * cos(roll) - by * sin(roll), bx * sin(roll) + by * cos(roll)];
      const fwd = [lx * cs, sn, lz * cs], wing = [lz, 0, -lx], end = shown(fwd, HAT.long, band);
      const plate = [[-HAT.wide, band], [-HAT.thin, end], [HAT.thin, end], [HAT.wide, band]].map(([n, q], i) => between(shown(wing, n, q), [(lz < 0 ? -k : k) * n * .75, -k * (i % 3 ? .2 : .1)], abs(sin(lain))));
      const peak = () => {
        fill([...plate, plate[0], plate[1]], tone(1));
        line(null, tone(1), HAT.thick * k);
      };
      c.save();
      c.translate(...at);
      c.rotate(lain);
      if (lz > 0) peak();
      c.rotate(roll);
      oval([0, 0], rx, ry, skin);
      c.save();
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, TAU);
      c.clip();
      c.fillStyle = tone(.8);
      c.fillRect(-rx, -ry, 2 * rx, brim + ry);
      line([[-rx, brim], [rx, brim]], edge, fine * 1.5);
      c.restore();
      oval([0, 0], rx, ry, edge, fine);
      c.rotate(-roll);
      if (lz <= 0) peak();
      c.restore();
      if (bow > .3 && F[2] > .5) dressed();
    };
    let hilt = grip;
    if (mine.swap) { hilt = palm; centre = add(palm, local(-.12, -.93, -.34), .46); }
    // The racket: a wristband, a wrapped handle, a thin shaft and a slim
    // teardrop head that is widest near the tip.
    const bat = () => {
      const a = flat(hilt), b = flat(centre);
      c.save();
      c.translate(...b);
      c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      // A racket pointing at or away from the camera is drawn short, head and all.
      const end = -hypot(b[0] - a[0], b[1] - a[1]), u = max(22, k * 1.12), short = limit(-end / (.46 * k), .42, 1);
      const full = swings ? max(.8, short) : short, neck = swings ? max(end, -.2 * u * full) : -.2 * u * full;
      line([[end, 0], [neck, 0]], edge, fine * 1.15);
      line([[end - .07 * k * short, 0], [min(neck, end + .12 * k * short), 0]], edge, fine * 2.5);
      c.scale(full, 1);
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
    if (begs(o) > .5) {
      const tip = add(palm, [0, .17, 0]);
      line([flat(palm), flat(tip)], ink(navy), .08 * k);
      line([flat(palm), flat(tip)], edge, .045 * k);
    }
    c.restore();
    return { grip, centre, elbow, shoulder, palm, side, other, crook, chest, head, hip, legs, depth };
  }

  // How hard a ball looks on the front wall, km/h. A kill is hit to end the point: from the front, off a short swing, it is under
  // 100 more often than not (median 83), and still lands as a hard one.
  const punch = f => f.name === 'Kill' && f.kmh > 60 ? max(f.kmh, 122) : f.kmh;
  // The front wall takes a hard ball at `p`: `force` over 0 to 1, `since` in seconds from the sound of it.
  function crack(P, p, force, since, kill, still) {
    const at = P(...p), wide = P.scale(L), unit = dots() / c.getTransform().a;
    // The light in the wall itself: 40 ms full, gone by 260. It stays dark enough to read the ball on.
    const lift = still ? 0 : .145 * min(1, 1.25 * force) * (1 - smooth(.04, .26, since));
    if (lift > .002) {
      const lit = c.createRadialGradient(...at, 0, ...at, 4.6 * wide), tone = '60,232,220';
      [1, .8, .45].forEach((a, i) => lit.addColorStop(i / 2, ink(tone, lift * a)));
      fill([P(0, 0, L), P(W, 0, L), P(W, front, L), P(0, front, L)], lit);
    }
    if (!still) oval(at, wide * .075, wide * .075, ink(HOT, .25 * min(1, 1.6 * force) * (1 - smooth(.45, .6, since))));
    // On the painted line, which stands half its width off the mark.
    const y = p[1] > (service + front) / 2 ? front + .025 : p[1] > (tin + service) / 2 ? service + .025 : tin - .025;
    const glint = min(1, 1.5 * force) * (1 - smooth(.03, .18, since)), [from, a, b, to] = [p[0] - 1.2, max(0, p[0] - 1.2), min(W, p[0] + 1.2), p[0] + 1.2].map(x => P(x, y, L));
    if (glint > .01) for (const [n, w] of [[.22, 9], [1, 2.6]]) line([a, b], fade(from, to, ink(HOT, 0), ink(HOT, n * glint), ink(HOT, 0)), w * unit);
    const edge = kill && p[1] < tin + .3 ? .75 * (1 - smooth(.04, .16, since)) : 0;
    if (edge > .01) for (const [n, w] of [[.2, 8], [1, 2.4]]) line([P(0, tin - .025, L), P(W, tin - .025, L)], ink(HOT, n * edge), w * unit);
  }
  // One player in the floor, by the joints of the figure just drawn.
  function mirror(P, { legs, hip, chest, head }, light, v) {
    if (v < .01) return;
    const k = P.scale(hip[2]), low = ([x, y, z]) => P(x, -y, z), run = (...p) => p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...low(q)));
    const top = P(hip[0], 0, hip[2])[1];
    c.beginPath();
    for (const l of legs) run(l.socket, l.knee, l.ankle, [l.fx + .12 * l.toes[0], .05, l.fz + .12 * l.toes[2]]);
    run(hip, chest, head);
    c.globalAlpha = 1;
    line(null, fade([0, top], [0, top + FLOOR * k], ink(light, .16 * v), ink(light, .06 * v), ink(light, 0)), .14 * k);
  }
  // The back glass wall, the plane nearest the eye, as a broadcast shows it: hardly there. A hairline along its top, and the fittings:
  // and the fins that hold it up, with their clamps. A trace of that while the ball is in play.
  function pane(P, v) {
    const top = rear + .025, unit = dots() / c.getTransform().a, on = v * mix(.35, 1, arena.back ?? 1);
    c.save();
    c.globalAlpha = 1;
    c.lineCap = 'butt';
    line([P(0, top, 0), P(W, top, 0)], ink(mint, .2 * on), unit);
    // Four fins of clear glass hold the wall up from outside, at right angles to it: up to seven tenths of its height, the outer corner cut
    // off, a foot on the floor toward us, and small clamps where they meet the wall. The middle pair stand by the door; its handle is a block.
    const high = .7 * rear, box = (x, y, w, h) => fill([[-w, -h], [w, -h], [w, h], [-w, h]].map(([n, m]) => P(x + n, y + m, 0)), ink(navy, .85 * on));
    for (const x of [1.36, 2.65, 3.75, W - 1.36]) {
      const pane = [P(x, 0, 0), P(x, high, 0), P(x, high, -.22), P(x, high - .2, -.38), P(x, 0, -.38)];
      fill(pane, ink(mint, .07 * on));
      line([P(x, high, 0), P(x, top, 0)], ink(mint, .08 * on), unit);
      line(pane, ink(mint, .24 * on), unit);
      line(pane.slice(0, 2), ink(navy, .35 * on), unit);
      fill([[-.035, 0], [.035, 0], [.035, -.38], [-.035, -.38]].map(([n, z]) => P(x + n, 0, z)), ink(mint, .16 * on));
      for (const y of [.14, .76, 1.36]) box(x, y, .055, .045);
    }
    box(3.6, 1, .035, .09);
    c.restore();
  }
  const FLOOR = .72;
  function paint(s, t) {
    const g = onCourt(s, t), v = smooth(.81, 1, s.k);
    wear(s);
    if (!v) return;
    // How far the picture goes on either side of the court's middle and under it: a tall one has more under it than a replay needs.
    const { a, e, d, f: down } = c.getTransform(), { width, height } = c.canvas || {};
    if (width) s.view = [max(1.03, min(s.x + e / a, (width - e) / a - s.x) / s.r), ...[((height - down) / d - s.y) / s.r, (s.y + down / d) / s.r].map(n => limit(n, .72, 1.1)), ((height / 2 - down) / d - s.y) / s.r];
    const P = court(s), [x, y, z] = g.ball, k = P.scale(z), f = g.shot;
    // The page has drawn the lines of the court for its own camera. Under
    // another one, wipe them and draw the same marks from there.
    if (v) {
      c.clearRect(-9999, -9999, 19999, 19999);
      const back = low => {
        if (low < 2) stands(s, low ? { w: 0 } : g, v);
        glass(s, t, low);
        const h = .025, top = front + h, edge = COURT.box + h, near = short + h, back = short - COURT.box;
        for (const [a, wide, ...points] of [
          // Pixels, not court units: 3 near the eye, 2 in the middle, 1.5 far off.
          ...[0, W].flatMap(i => [[.4, 1.5, [i, 0, back], [abs(i - edge), 0, back], [abs(i - edge), 0, near]], [.55, 1.5, [i, 0, L], [i, top, L]],
            [.65, 2, [i, rear + h, 0], [i, top, L]], [.6, 2, [i, 0, near], [i, 0, L]], [.8, 2.5, [i, 0, 0], [i, 0, near]]]),
          [.5, 1.5, [0, service + h, L], [W, service + h, L]], ...(arena.show ? [0, ...BOXES.flatMap(x => [x - BOX, x + BOX].map(x => C + 1.014 * (x - C))), W] : [0, W]).flatMap((x, i, all) => i % 2 ? [] : [[.6, 2, [x, 0, L], [all[i + 1], 0, L]]]), [.75, 2, [0, top, L], [W, top, L]], [.85, 2, [0, tin - h, L], [W, tin - h, L]],
          [.6, 2, [C, 0, 0], [C, 0, near]], [.6, 2, [0, 0, near], [W, 0, near]],
          [arena.show ? .42 : .9, arena.show ? 1.5 : 3, [0, rear + h, 0], [0, 0, 0], [W, 0, 0], [W, rear + h, 0]]
        ]) line(points.map(p => P(...p)), ink(!arena.show ? mint : VENUES[arena.event[5]][points.length < 4 && (points[0][1] > service + 1 || points[0][1] === tin - h || points[0][1] === rear + h) ? 'out' : 'lines'], a * v), wide * dots() / c.getTransform().a);
      };
      if (SITE.low) fixed(s, back), glass(s, t, 3);
      else back(0);
    }
    const lit = v * (1 - (BEG.o ? BEG.u : 0)) * (1 - g.gone) * (1 - (g.over ? 0 : showing(g, g.server ? g.you : g.foe).v)), night = ease(s.dark || 0);
    // A swing of yours held into the red, until its ball comes to the floor.
    const hot = g.yours && g.swung?.[1] >= 2 / 3;
    c.save();
    const walls = [P(0, 0, 0), P(0, rear, 0), P(0, front, L), P(W, front, L), P(W, rear, 0), P(W, 0, 0)];
    if (night) fill(walls, ink(navy, night * .65 * v));
    // The court answers a point: a pulse of the winner's colour leaves the last
    // bounce and runs out along every line. A bigger moment sends more of them.
    const prize = g.pause > 0 && g.called && g.prize, beat = g.w - g.pause + (g.lag || 0), still = calm();
    const won = g.called?.[1], hue = won ? YOURS : THEIRS;
    if (prize && g.called[0] !== 'Let' && beat < 1.5) {
      const { at, thrill, flat, fair } = prize, force = won ? .75 + .25 * thrill : .5;
      c.globalAlpha = v;
      if (won && thrill > .3) fill([P(0, 0, 0), P(W, 0, 0), P(W, 0, L), P(0, 0, L)], ink(YOURS, .2 * thrill * (1 - smooth(.05, .6, beat))));
      for (const [a, b] of LINES) {
        const glint = still ? .5 * (1 - smooth(.2, .8, beat)) : smooth(-1.5, .5, 40 * beat - hypot(...at.map((m, i) => m - (a[i] + b[i]) / 2))) * (1 - smooth(.3, .42, beat));
        if (glint > .01) line([P(...a), P(...b)], ink(hue, glint * (won ? 1 : .5)), 2.4 * dots() / c.getTransform().a);
      }
      const u = beat / .35;
      if (fair && u < 1) {
        const r = max(2.8, P.scale(at[2]) * R) * (3 - 2 * (1 - u) ** 2);
        oval(P(...at), r, flat ? r * .35 : r, ink(hue, .6 * (1 - u)), 2 * dots() / c.getTransform().a);
      }
    }
    // From the eighth shot the rally counts itself on the front wall, larger
    // and clearer with each one, in the colour of whoever just played.
    // The count back from a pause. Each number comes in a little large and settles; with reduced motion it only changes.
    const left = g.ready > 0 && (!s.away || s.enter) ? g.ready / COUNT : 0;
    if (left) {
      const n = Math.ceil(left), u = n - left, [mx, my] = P(C, (service + front) / 2, L), size = (P(W, 0, L)[0] - P(0, 0, L)[0]) * .32 * (still ? 1 : 1.16 - .16 * smooth(0, .3, u));
      c.globalAlpha = v * (still ? 1 : smooth(0, .12, u) * smooth(1, .82, u));
      write(n, mx, my + size * .34, size, ink(AMBER));
      c.globalAlpha = v;
    }
    if (g.rally > 7 && !s.demo && !g.pause && !s.reel && !left && !(g.time >= f?.dead)) {
      // Under the service line: over it are the names.
      const n = g.rally, wide = P(W, 0, L)[0] - P(0, 0, L)[0], [, my] = P(C, 1.44, L), word = wide * .05, large = wide * c.getTransform().a > 220 * dots();
      const size = wide * (large ? .1 : .14) * min(1.12, 1.01 ** (n - 8)) * (still ? 1 : 1 + .2 * (1 - smooth(0, .2, g.time)));
      c.font = '600 ' + word + 'px Display,Arial,sans-serif';
      const says = large ? c.measureText('shots').width + .2 * size : 0, mx = P(C, 0, L)[0] - says / 2, num = .3 * size * (n + '').length;
      const [bx, by] = P(...g.ball), near = max(abs(bx - P(C, 0, L)[0]) / (num + says / 2), abs(by - my) / (size * .5));
      c.globalAlpha = v * min(.8, .6 + .02 * (n - 8)) * (1 + .3 * (1 - smooth(.05, .45, g.time))) * mix(.4, 1, smooth(1, 1.6, near));
      write(n, mx, my + size * .36, size, ink(mint));
      if (large) write('shots', mx + num + .1 * size, my + size * .36, word, ink(mint), 'left');
    }
    // A fault lights the line it broke, and the spot, for a moment.
    // Before a risky shot of yours the line it could break glows faintly.
    const risk = !g.pause && !s.reel && !s.demo && g.preview?.risk, bad = risk || f;
    const end = (risk || f?.fault && g.pause > 0 && !g.let) && bad.hits[bad.hits.length - 1], shown = end ? v * (risk ? .45 : 1 - smooth(.6, .95, g.w - g.pause)) : 0;
    if (shown > 0) {
      const [hx, hy, hz] = end.p, i = hx < C ? 0 : W, front2 = end.axis === 2 && hz > C;
      const broke = bad.fault === 'Tin' ? [P(0, tin, L), P(W, tin, L)]
        : bad.fault === 'Fault' && front2 ? [P(0, service, L), P(W, service, L)]
        : bad.fault !== 'Out' || end.axis === 1 ? null : end.axis === 0 ? [P(i, rear, 0), P(i, front, L)] : front2 ? [P(0, front, L), P(W, front, L)] : [P(0, rear, 0), P(W, rear, 0)];
      if (broke) line(broke, ink(RED, .95 * shown), 3);
      glow(P(hx, hy, hz), 20, 20, RED, .75 * shown * (risk ? 1 : 1 - smooth(.15, .5, g.w - g.pause)));
    }
    c.globalAlpha = lit;
    glow(P(x, 0, z), k * (.29 + .18 * y), k * (.1 + .07 * y), navy, .9 / (1 + y));
    glow(P(x, 0, z), k * .61, k * .2, AMBER, .44 / (1 + 4 * y));
    glow(P(x, y, L), k * 1.15, k * .85, AMBER, .22 * clamp(1 - (L - z) / 1.65));
    if (f) {
      if (f.fault === 'Tin' && g.pause && !g.let) {
        const a = 1 - smooth(0, .55, g.w - g.pause);
        line([P(0, tin, L), P(W, tin, L)], ink(AMBER, a), 2);
      }
      for (const hit of f.hits) {
        if (g.pause && hit.t > g.time + .001) continue;
        const since = g.time - hit.t + (g.pause ? g.w - g.pause : 0);
        if (since < 0 || since >= .8) continue;
        const floor = hit.axis === 1;
        const spot = P(...hit.p), k = P.scale(hit.p[2]), wide = hit.axis ? 1 : .45, tall = floor ? .35 : 1;
        const age = since / .35, full = hit === f.wall && hot;
        const force = hit === f.wall ? sqrt(clamp((punch(f) - 100) / 70)) : 0;
        if (force) crack(P, hit.p, force, since, f.name === 'Kill', still || SITE.low);
        // `hard` is 0 for a drop and 1 for a full drive. All of it is over in .1 to .3 s.
        if (hit === f.wall && since < .45) {
          const hard = smooth(45, 125, f.kmh), u = since / (.08 + .08 * hard), r = k * (.16 + .42 * hard), unit = dots() / c.getTransform().a, mark = 1 - since / .45;
          oval(spot, k * (.05 + .05 * hard), k * (.05 + .05 * hard), ink('255,244,224', (.25 + .45 * hard) * mark * mark));
          if (u < 1) {
            glow(spot, r * 2.2, r * 1.7, AMBER, (.25 + .37 * hard) * (1 - u));
            glow(spot, r * .8, r * .65, '255,244,224', (.2 + .25 * hard) * (1 - u));
          }
          if (hard > .4 && since < .2 && !still) {
            const e = 1 - (1 - since / .2) ** 2, a = .7 * (hard - .2) * (1 - e);
            for (let i = 0; i < 7; i++) {
              const [dx, dy] = [cos(i * TAU / 7 + .3), sin(i * TAU / 7 + .3)], from = r * (.6 + .6 * e), to = from + r * (.35 + .15 * (i % 2)) * (1 - e);
              line([[spot[0] + dx * from, spot[1] + dy * from], [spot[0] + dx * to, spot[1] + dy * to]], ink('255,244,224', a), 1.6 * unit);
            }
            const [x, y] = hit.p, near = y > (service + front) / 2 ? front : y > (tin + service) / 2 ? service : tin, run = 1.9 * hard * e;
            if (!force) line([P(max(0, x - run), near, L), P(min(W, x + run), near, L)], ink(AMBER, a), 2.4 * unit);
          }
        }
        if (age < 1) {
          const size = max(2.8, k * R) * (3 - 2 * (1 - age) ** 2);
          oval(spot, size * wide, size * tall, ink(full ? RED : AMBER, (full ? .8 : .6) * (1 - age)), 2 * dots() / c.getTransform().a);
        }
      }
      // The incoming bounce is round. A red diamond marks the
      // projected return, then settles on its true landing after contact.
      const landing = g.yours ? g.rally > 1 && f.floor?.p : g.preview?.landing;
      if (landing && !s.demo && !g.pause && !f.fault && (!g.yours || g.time < f.floor.t)) {
        const [a, , b] = landing, [u, w] = P(a, 0, b);
        const red = RED, r = max(10, P.scale(b) * .26), h = .56 * r;
        const diamond = [[u - r, w], [u, w - h], [u + r, w], [u, w + h], [u - r, w]];
        const alpha = g.yours ? 1 - smooth(.2, 1, g.time / f.floor.t) : 1;
        glow([u, w], r * 1.9, r * 1.1, red, .38 * alpha);
        line(diamond, ink(navy, .85 * alpha), 4);
        line(diamond, ink(red, alpha), 2.2);
        oval([u, w], 2.35, 1.7, ink(red, alpha));
      }
      if (g.hug && !s.demo && !g.yours && !g.pause) {
        const [x, , z] = g.hug, w = x < C ? 0 : W, foot = [P(w, 0, max(0, z - .8)), P(w, 0, min(L, z + .8))], on = smooth(0, .15, g.time);
        line(foot, ink(AMBER, .32 * on), 8);
        line(foot, ink(AMBER, .95 * on), 2.4);
      }
      // After the bounce the outer ring closes on the moving ball until
      // the second bounce. The last fraction of the chase is still playable.
      const live = !g.yours && !g.pause && !rolling(s) && g.whiff?.f === f && g.whiff.on && (g.pick ? g.preview?.contact : g.whiff.next);
      if (live) {
        // The second chance: where the ball can next be played, in your colour. It pulses twice, then a ring closes on it.
        const { p: [a, , b], t: due } = live, mark = P(a, 0, b), r = max(12, P.scale(b) * .42), since = g.time - g.whiff.t, tone = (u, n = 1.8) => line(null, ink(YOURS, u), n);
        const ring = n => { c.beginPath(); c.ellipse(...mark, r * n, r * n * .47, 0, 0, TAU); };
        glow(mark, r * 2.6, r * 1.2, YOURS, .42);
        ring(1);
        tone(1, 3);
        ring(.3);
        fill(null, ink(YOURS));
        if (!still) {
          for (const from of [.05, .4]) { const u = (since - from) / .35; if (u > 0 && u < 1) { ring(1 + 1.5 * u); tone(1 - u, 3); } }
          if (since > .4) { ring(1 + 1.2 * clamp((due - g.time) / max(.1, due - g.whiff.t))); tone(.7); }
        }
      } else if (g.time >= f.dead) {
        const age = g.time - f.dead + (g.pause ? g.w - g.pause : 0), lit = 1 - smooth(.5, 1.6, age), [x, , z] = f.floor.p, own = g.yours ? YOURS : THEIRS;
        const flash = still ? 0 : smooth(0, .06, age) * (1 - smooth(.08, .55, age));
        const back = z < .3, at = n => back ? P(x + n, 0, 0) : P(x < C ? 0 : W, 0, z + n);
        if (flash) glow(at(0), P.scale(z) * 1.5, P.scale(z) * 1.1, own, .6 * flash);
        for (const [n, a, wide] of [[.95, .16, 13], [.7, .4, 8], [.45, .3, 8]]) line([at(-n), at(n)], ink(own, a * lit), wide);
        line([at(-.6 - .3 * flash), at(.6 + .3 * flash)], ink('255,244,224', lit), 3);
      } else if (f.floor && !s.demo && !g.yours && !g.pause && !f.fault && g.rally) {
        const u = g.time / f.floor.t, [a, , b] = u < 1 ? f.floor.p : g.ball;
        const mark = P(a, 0, b), r = max(6, P.scale(b) * .33);
        // Missed for good: the ball is still in, but no longer yours to play.
        if (slipped(g) && !rolling(s)) c.globalAlpha = lit * .35;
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
    c.globalAlpha = lit;
    // Your power is a gauge on the floor round your feet. It fills from left to
    // right while the key is held, over colours that keep their place: cream to
    // orange, then red and wider past two thirds, a full swing: fast and loose.
    // A plain tap shows nothing, and neither does a ball
    // you will not reach. At the hit it opens out and is gone in .15 s.
    const swing = g.pick && !g.yours ? g.preview?.contact ? g.charge : 0 : g.yours && g.swung ? g.swung[1] : 0;
    const gone = g.yours ? smooth(0, .15, g.now) : 0, there = g.pause ? 0 : smooth(.22, .36, swing) * (1 - gone);
    const fell = g.you.dive - AIR, rise = !g.pause && fell > 0 && fell / RISE;
    for (const { p, dive, way } of [g.you, g.foe]) {
      const fell = dive - AIR;
      if (!(fell > .06)) continue;
      const [wx, wz, , , lead] = way, u = min(1, fell / .4), n = SLIDE * u * (2 - u), left = (1 - smooth(.5, 1.5, fell)), m = lead - .1;
      const a = P(limit(p[0] + (m - n - .5) * wx, .1, W - .1), 0, max(.05, p[2] + (m - n - .5) * wz)), b = P(limit(p[0] + (m + .5) * wx, .1, W - .1), 0, max(.05, p[2] + (m + .5) * wz)), k = P.scale(p[2]);
      for (const n of [-.05, .04]) line([[a[0], a[1] + n * k], [b[0], b[1] + n * k]], fade(a, b, ink(HOT, 0), ink(HOT, .22 * left), ink(HOT, 0)), k * .02);
      const puff = clamp((fell - .06) / .4);
      if (puff < 1) for (const [at, size] of [[a, .5], [b, .8]]) oval(at, k * size * (.3 + .7 * sqrt(puff)), k * size * .3 * (.3 + .7 * sqrt(puff)), ink(HOT, .55 * (1 - puff)), 1.6);
    }
    if (there || rise || g.armed) {
      const [a, , b] = g.you.feet || g.you.p, at = P(a, 0, b), dot = c.getTransform().a / dots();
      const r = limit(P.scale(b) * .52, 24 / dot, 62 / dot) * (1 + (there ? .35 * gone : 0)), from = .56 * TAU, sweep = .62 * TAU, thick = r * .13;
      const arc = (u, w, colour, width) => {
        c.beginPath();
        c.ellipse(...at, r, r * .42, 0, from - sweep * u, from - sweep * w, true);
        line(null, colour, width);
      };
      c.globalAlpha = v * (there || 1);
      c.lineCap = 'butt';
      arc(0, 1, ink(navy, .85), thick * 2.1);
      arc(0, 1, ink(HOT, .28), thick);
      if (rise) arc(0, rise, ink(mint), thick);
      else if (g.armed) {
        glow(at, r * 1.8, r * .85, YOURS, .6);
        oval(at, r, r * .42, ink(YOURS), thick * 1.5);
      } else {
        for (let u = 0; u < swing; u += .02) arc(u, swing, ink([255, max(50, 244 - 190 * u - 120 * max(0, u - 2 / 3)), max(45, 224 - 400 * u)]), thick * (1 + 2 * max(0, u - 2 / 3)));
      }
      c.lineCap = 'round';
      c.globalAlpha = lit;
    }
    if (g.over && g.stay) verdict(P, g, v, walls);
    const u = f && !g.pause ? g.now / (.09 + .02 * g.force) : 1;
    if (u < 1) {
      const from = f.path[0].p, at = P(...from), m = P.scale(from[2]), n = 8 + g.force * 6 | 0, out = 1 - (1 - u) ** 2;
      for (let i = 0; i < n; i++) {
        const a = (i + .37 * g.rally) / n * TAU, x = cos(a) * m, y = sin(a) * m, r = .27 + .1 * out, to = r + (.07 + .16 * g.force) * (i % 2 ? .6 : 1) * (1 - .5 * u);
        line([[at[0] + x * r, at[1] + y * r], [at[0] + x * to, at[1] + y * to]], ink(byYou(g) ? HOT : THEIRS, (1 - u * u) * lit), (1.3 + .9 * g.force) * (1 - .5 * u));
      }
    }
    const players = g.you.p[2] > g.foe.p[2] ? [g.you, g.foe] : [g.foe, g.you];
    // Where one player hides the other, each is drawn on a sheet of its own, and a gap of
    // 3 px round the nearer is cut out of the farther. A sheet holds all a player can reach,
    // laid out in a dive too, so nothing is lost at its edges.
    const page = c, near = players[1], nk = P.scale(near.p[2]), m0 = c.getTransform(), [was, old] = sheets.seen || [];
    const [box, ahead] = players.map(({ p, dive }) => {
      const r = dive ? 3.4 : 2.7, all = [];
      for (const x of [max(-.3, p[0] - r), min(W + .3, p[0] + r)]) for (const z of [max(-.6, p[2] - r), min(L, p[2] + r)]) for (const y of [-.1, 3.2]) all.push(P(x, y, z));
      const [xs, ys] = [0, 1].map(i => all.map(q => q[i] * m0.a + (i ? m0.f : m0.e)));
      return [max(0, min(...xs) | 0), max(0, min(...ys) | 0), min(page.canvas?.width, max(...xs) | 0), min(page.canvas?.height, max(...ys) | 0)];
    });
    // Only when they met in the last frame.
    const sheet = !SITE.low && !g.clasp && page.canvas?.width && was && max(was[0], old[0]) < min(was[2], old[2]) && max(was[1], old[1]) < min(was[3], old[3]) && box.map((n, i) => (i < 2 ? min : max)(n, ahead[i]));
    const spread = (n, w, h) => {
      const to = sheets[n] ||= document.createElement('canvas').getContext('2d');
      if (to.canvas.width < w || to.canvas.height < h) { to.canvas.width = max(w, to.canvas.width); to.canvas.height = max(h, to.canvas.height); }
      to.resetTransform();
      to.globalAlpha = 1;
      to.globalCompositeOperation = 'source-over';
      to.clearRect(0, 0, w, h);
      return to;
    };
    // The box of screen each of them really fills, its floor shadow aside.
    const flatly = P, seen = sheets.seen = players.map(() => [9e4, 9e4, -9e4, -9e4]);
    for (const o of players) {
      const b = seen[+(o === near)], P = (...q) => {
        const at = flatly(...q), x = at[0] * m0.a + m0.e, y = at[1] * m0.d + m0.f, r = q[1] > 0 ? .36 * nk * m0.a : -9e5;
        b.splice(0, 4, min(b[0], x - r), min(b[1], y - r), max(b[2], x + r), max(b[3], y + r));
        return at;
      };
      Object.assign(P, flatly);
      if (sheet) {
        const [x, y, u, w] = sheet;
        c = spread(+(o === near), u - x, w - y);
        c.setTransform(m0.a, 0, 0, m0.d, m0.e - x, m0.f - y);
        c.lineCap = page.lineCap;
        c.lineJoin = page.lineJoin;
        c.globalAlpha = page.globalAlpha;
      }
      o.bat = (o.drawn = figure(P, g, o, v * (1 - .68 * night) * (g.seen ?? 1)))?.centre;
      c = page;
      if (o === g.you) {
        const on = BODY;
        BODY = {};
        g.you = o.plain = Object.assign(Object.create(o), { slip: {}, sole: {}, tread: 0 }, o.plain);
        o.plain.bat = figure(flatly, g, o.plain, 0).centre;
        g.you = o;
        BODY = on;
      }
    }
    if (sheet) {
      const [x, y, u, w] = sheet, [far, close] = sheets, HALO = .055, DIM = .22, gap = min(5 * dots(), HALO * nk * m0.a);
      let behind = 0;
      // Only where the two can meet.
      const [one, two] = seen, l = max(x, one[0], two[0]) | 0, t = max(y, one[1], two[1]) | 0, a = (min(u, one[2], two[2]) | 0) - l, b = (min(w, one[3], two[3]) | 0) - t;
      if (a > 0 && b > 0) {
        // The nearer player without the shadow, which is no edge: multiplied by itself, what is half there goes.
        const cut = spread(2, a, b);
        cut.drawImage(close.canvas, l - x, t - y, a, b, 0, 0, a, b);
        cut.globalCompositeOperation = 'destination-in';
        for (let i = 0; i < 4; i++) cut.drawImage(cut.canvas, 0, 0, a, b, 0, 0, a, b);
        far.resetTransform();
        far.globalAlpha = 1;
        far.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 8; i++) far.drawImage(cut.canvas, 0, 0, a, b, l - x + gap * cos(i * TAU / 8), t - y + gap * sin(i * TAU / 8), a, b);
        // A soft shade beyond the gap, so the body behind sinks back where it meets the one in front.
        for (const [r, shade] of [[1.7, .24], [2.4, .12]]) {
          far.globalAlpha = shade;
          for (let i = 0; i < 8; i++) far.drawImage(cut.canvas, 0, 0, a, b, l - x + r * gap * cos((i + .5) * TAU / 8), t - y + r * gap * sin((i + .5) * TAU / 8), a, b);
        }
        far.globalAlpha = 1;
        // How far the two boxes run into each other, in metres at the nearer player's depth: 0 apart, 1 one behind the other.
        behind = smooth(.55, 1.15, min(a, b) / (nk * m0.a));
      }
      c.save();
      c.resetTransform();
      c.globalAlpha = 1;
      for (const from of [far, close]) {
        c.globalAlpha = from === far ? 1 - DIM * behind : 1;
        c.drawImage(from.canvas, 0, 0, u - x, w - y, x, y, u - x, w - y);
      }
      c.restore();
    }
    // The floor gives back a little of each of them: feet, shins and knees, fainter with the height.
    c.save();
    c.globalCompositeOperation = 'destination-over';
    c.lineCap = c.lineJoin = 'round';
    for (const o of players) if (!SITE.low && o.drawn?.legs) mirror(P, o.drawn, o === g.you ? YOURS : THEIRS, lit * (1 - .68 * night));
    c.restore();
    if (arena.show && !SITE.low && !rolling(s)) pane(P, v * (1 - .68 * night));
    // The match is the small court enlarged, so sizes here are in its units. `px`
    // turns screen pixels into them (the field draws at up to two device pixels a
    // pixel), which keeps lettering readable in a narrow window too.
    const m = c.getTransform(), zoom = m.a / dots(), px = n => n / zoom;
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
        const a = min(1, (e.t - from) / tail) * fade * (!shot.wall || time < shot.wall.t ? 1 : e.t > shot.wall.t ? smooth(.1, .25, time - shot.wall.t) : 1 - .7 * smooth(0, .06, time - shot.wall.t));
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
    // At a hit the ball belongs with the racket. Where the racket is behind the
    // striker's head, so is the ball.
    c.save();
    const hitter = byYou(g) ? g.you : g.foe, head = f && !g.pause && g.now < .12 && hitter.drawn?.head;
    if (head && f.path[0].p[2] > head[2]) {
      c.beginPath();
      c.rect(-9999, -9999, 19999, 19999);
      c.arc(...P(...head), P.scale(head[2]) * .125, 0, TAU);
      c.clip('evenodd');
    }
    if (g.previous) ribbon(g.previous.shot, g.previous.time, .22, .75 * (1 - g.time / .22));
    const heat = hot && f.wall && f.floor ? 1 - smooth(f.wall.t, f.floor.t, g.time) : +!!hot;
    if (f) ribbon(f, g.time, (f.name === 'Boast' ? .62 : g.yours ? .39 : .29) * (1 + .3 * heat), 1, heat);
    if (f?.wall && !g.pause && g.time > f.wall.t) {
      const from = g.time - .3, seen = f.path.filter(e => e.t > max(from, f.wall.t) && e.t < g.time).concat({ t: g.time, p: place(f, g.time) });
      let last, foot;
      for (const { t, p: [x, y, z] } of seen) {
        const w = x < C ? 0 : W, off = C - abs(x - C), up = (t - from) / .3 * smooth(.02, .12, g.time - f.wall.t), at = P(2 * w - x, y, z), under = P(w, 0, z);
        if (last) line([last, at], ink(AMBER, .42 * up * smooth(1.3, .25, off)), 2.4);
        if (foot) line([foot, under], ink(HOT, .95 * up * smooth(.24, .1, off)), 3.6);
        [last, foot] = [at, under];
      }
    }
    if (f && !g.pause) {
      // Off the strings the ball is drawn out along its path for a moment.
      const drawn = (1 - smooth(.1, .22, g.now)) * (g.time > 0);
      if (drawn) {
        const size = max(2.8, k * R);
        line([P(...place(f, g.time - (.007 + .013 * g.force) * drawn)), g.spot], ink(hot ? HOT : AMBER, .9 * drawn), 1.8 * size);
      }
    }
    // Use the ball radius in court space with a visible minimum at the far wall.
    g.size = max(2.8, k * R);
    // For two frames off the front wall a hard ball is flat along it. The page draws a round one, so it leaves this one to us.
    const flat = g.flat = +(!still && !g.pause && f?.wall && punch(f) > 100 && g.time >= f.wall.t && g.time < f.wall.t + .034);
    if (flat) {
      const u = sqrt(clamp((punch(f) - 100) / 70)), [w, h] = [1 + .35 * u, 1 - .3 * u].map(n => n * g.size * 1.15);
      oval(g.spot, w + 1.1, h + 1.1, ink(navy, .76));
      oval(g.spot, w, h, ink(HOT));
    } else oval(g.spot, g.size + 1.1, g.size + 1.1, ink(navy, .76));
    const halo = k * .22;
    // Its glow waits until the ball is off the strings.
    glow(g.spot, halo, halo, AMBER, .68 * (f && !g.pause ? smooth(.02, .14, g.now) : 1));
    c.restore();
    if (s.demo) { c.restore(); return melting(s, t); }
    if (g.ready > 0 && !g.warmup?.count) oval(g.spot, px(10 + 60 * min(.7, g.ready)), px(10 + 60 * min(.7, g.ready)), ink(AMBER, .9), px(2));
    const plan = !g.yours && !g.pause && !rolling(s) && !g.warmup && g.pick && g.pick !== BACK && !g.armed && !f.fault && g.time < f.floor?.t && g.preview?.contact;
    if (plan) {
      const [x, y, z] = plan.p, [a, b] = P(x, y, z), said = g.cut || g.snug, r = max(px(6), P.scale(z) * .12);
      oval([a, b], r, r, ink(YOURS, said ? 1 : .6), px(said ? 2.2 : 1.4));
      // Over the ring in the air, under it on the floor, off his feet.
      const early = plan.t < f.floor.t;
      if (said) write(early ? 'Volley' : 'After the bounce', limit(a, P(0, 0, z)[0] + px(74), P(W, 0, z)[0] - px(74)), early ? b - r - px(9) : P(x, 0, z)[1] + px(38), px(19), ink(YOURS));
    }
    const rap = g.knock && g.w - g.knock.w;
    if (rap >= 0 && rap < .9) {
      const [x, y, z] = g.knock.p, own = ink(g.knock.own ? YOURS : THEIRS), way = x ? -1 : 1, out = smooth(0, .12, rap), [a, b] = P(x, y, z), edge = max(px(66), P(0, 0, 0)[0] - px(34));
      c.globalAlpha = v * smooth(.9, .5, rap);
      // Off the plaster and into the court, short and thin.
      for (let i = -2; i < 3; i++) { const u = way * cos(.6 * i), w = sin(.6 * i), near = px(5 + 7 * out), far = px(9 + 17 * out); line([[a + u * near, b + w * near], [a + u * far, b + w * far]], own, 2); }
      if (!(g.whiff?.f === f && /volley/.test(g.whiff.why?.[0]))) write('Hit the wall', limit(a - way * px(72), edge, 2 * P(C, 0, 0)[0] - edge), b + px(6), px(20), own);
      c.globalAlpha = v;
    }
    else if ((f?.scoop > .5 || f?.frame) && g.time < .9 && !g.pause) {
      const [x, y, z] = f.path[0].p, w = x < C ? 0 : W, [a, b] = P(x, y, z), own = ink(byYou(g) ? YOURS : THEIRS);
      c.globalAlpha = v * smooth(.9, .6, g.time);
      if (!f.frame && !f.limp) line([P(w, y - .06, max(0, z - .3)), P(w, y + .1, z + .3)], own, 2.6);
      write(f.frame > 1 ? 'No room to swing' : f.frame ? 'Off the frame' : 'Tight to the wall', limit(a, P(0, 0, z)[0] + px(76), P(W, 0, z)[0] - px(76)), f.frame ? b + px(28) : P(x, 0, z)[1] + px(32), px(20), own);
      c.globalAlpha = v;
    }
    // Why it was missed, where the ball went by. "Hit the wall" has its own words there.
    const slip = !g.yours && f && !s.reel?.k && !(g.pause && /^[LS]/.test(g.called?.[0])) && slipped(g), gone1 = slip ? g.time - slip.t + (g.pause ? g.w - g.pause : 0) : -1;
    if (gone1 >= 0 && gone1 < 1.2 && slip.why[0] !== 'Hit the wall') {
      const [x, y, z] = slip.p, [a, b] = P(x, y, z), size = px(20);
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      const half = c.measureText(slip.why[0]).width / 2 + px(8), [l, r] = [P(0, 0, 0)[0], P(W, 0, 0)[0]];
      c.globalAlpha = v * smooth(1.2, .85, gone1) * (still ? 1 : smooth(0, .08, gone1));
      write(slip.why[0], limit(a, l + half, r - half), min(b - px(26), P(x, 2.2, z)[1]), size, ink(YOURS));
      c.globalAlpha = v;
    }
    // A near miss, measured: from the racket, where it stopped, to the ball.
    const faded = smooth(.36, .48, beat);
    if (prize.short < 1.3 && g.you.bat && faded < 1) {
      const from = prize.from ||= g.you.bat, d = hypot(...(prize.true ||= g.you.plain.bat).map((n, i) => n - prize.at[i])), [a, b] = [P(...between(from, prize.at, BODY.miss ? min(.5, .24 / d) : 0)), P(...prize.at)];
      const grown = still ? 1 : smooth(0, .14, beat), tip = [mix(a[0], b[0], grown), mix(a[1], b[1], grown)];
      c.globalAlpha = v * (1 - faded);
      line([a, tip], ink(navy, .8), 4);
      c.setLineDash([3, 3.4]);
      line([a, tip], ink(YOURS), 1.8);
      c.setLineDash([]);
      write(max(.1, d).toFixed(1) + ' m short', limit((a[0] + b[0]) / 2, P(0, 0, z)[0] + px(56), P(W, 0, z)[0] - px(56)), max(a[1], b[1]) + px(34), px(17), ink(YOURS));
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
      // A great point is written larger, in four fifths of the wall at most. Under it is one
      // line: the reason, and after a second whatever else there is to say.
      const room = span - px(tight ? 0 : 28), big = fit(word, max(px(26), span * .16 * swell), span * .8, px(18)), next = second || tag;
      const turn = next && t > 1, u = turn ? t - 1.05 : t - .2, seen = still ? 1 : smooth(0, .15, u) * (turn || !next ? 1 : 1 - smooth(.85, 1, t));
      const split = !turn && why.includes('|') && across(why, px(12.5)) > room;
      const lines = turn ? [across(next, px(14)) > room ? next.split('. ')[0] : next] : split ? why.split('|') : [why.replace('|', ' ')];
      const size = max(px(11), px(17) * min(1, room / max(...lines.map(text => across(text, px(17)))))), step = size * 1.25;
      const tall = big * .72 + px(28) + step * (lines.length - 1);
      const top = tight ? max(P(C, front, L)[1] - px(12) - tall / 2, min(px(238) - m.f / m.a + tall / 2, P(C, tin, L)[1])) : panel;
      const my = max(top - tall / 2, tight ? 0 : P(C, front, L)[1] + px(14)) + big * .72;
      const tone = a => who > 1 ? fade([mx - span * .4, 0], [mx + span * .4, 0], ink(YOURS, a), ink(THEIRS, a)) : ink(who > 0 ? YOURS : THEIRS, a);
      c.globalAlpha = v * show * (still ? 1 : smooth(0, .12, t));
      glow([mx, my - big * .3], span * .5, big * 1.5, navy, .6);
      glow([mx, top], span * .66 * swell, tall * .85, who === 1 ? YOURS : THEIRS, (who === 1 ? .2 : .1) * swell);
      const bare = (text, y, size, colour) => {
        c.font = '600 ' + size + 'px Display,Arial,sans-serif';
        c.textAlign = 'center';
        c.fillStyle = colour;
        c.fillText(text, mx, y);
      };
      bare(word, my - big * .36 + big * .36 * pop(0, -.34), big * pop(0, -.34), tone(1));
      c.globalAlpha = v * show * seen;
      lines.forEach((text, i) => bare(text, my + px(28) + step * i + px(6) * (1 - (still ? 1 : smooth(0, .15, u))), size, turn ? second === g.tip?.[1] ? ink(AMBER) : tone(1) : ink('255,244,224', .96)));
    }
    // A call you can have reviewed: the key, under the call, for as long as it works. Quieter once the call has gone.
    if (!s.touch && g.pause > 0 && s.case?.offer && g.reviews[0] && !s.reel && !g.card && (g.over || !s.away || !s.waiting && !s.duo)) {
      const [a, b] = P(C, g.over ? .92 : 1.05, L), size = px(17), cap = px(26);
      c.globalAlpha = v * smooth(.4, .6, beat) * (1 - .35 * smooth(2.2, 2.8, beat));
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      const from = a - (cap + px(9) + c.measureText('Review').width) / 2;
      c.beginPath();
      c.roundRect(from, b - cap / 2, cap, cap, px(6));
      fill(null, ink(navy, .8));
      line(null, ink(mint, .6), px(1.2));
      write('V', from + cap / 2, b + size * .36, size, ink(mint));
      write('Review', from + cap + px(9), b + size * .36, size, ink(mint), 'left');
    } else if (g.pause > 0 && s.case?.offer && !g.reviews[0] && /^[SL]/.test(s.case.reason) && !s.reel && !g.card && (g.over || !s.away)) {
      const [a, b] = P(C, g.over ? .92 : 1.05, L), size = px(17);
      c.globalAlpha = v * smooth(.4, .6, beat);
      write('No review left', a, b + size * .36, size, ink(PALE, .75));
    }
    // A very good shot of yours, by name, for .9 s: at your head for a get, at the last bounce for
    // a length. The place is chosen once, 60 px clear of the ball, out of its way after that and
    // off both players, rackets and your target, and above or outside the end of your swing. With no such place there is no name.
    const tag = !rolling(s) && !g.over && g.named, since = tag && g.w - tag.w + (g.pause ? g.lag || 0 : 0);
    if (tag && !tag.off && since < .9) {
      const size = px(17), h = size * .75;
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      const wide = c.measureText(tag.text).width / 2, away = ([x, y], [u, w]) => hypot(max(0, abs(u - x) - wide), max(0, abs(w - y) - h / 2));
      if (!tag.spot) {
        const get = tag.text === 'Great get', at = get ? g.you.drawn?.head || [g.you.p[0], 1.6, g.you.p[2]] : tag.at, [a, b] = P(...at), r = get ? P.scale(at[2]) * .2 : 0;
        const next = Array.from({ length: 19 }, (_, i) => P(...place(f, g.time + .05 * i))), side = get ? a < next[0][0] ? -1 : 1 : tag.at[0] > C ? -1 : 1;
        const mark = f.floor && P(...f.floor.p), bodies = [...mark ? [[mark, px(28)]] : [], ...players.flatMap(o => Object.values(o.drawn || {}).filter(q => q.length === 3 && q.every?.(Number.isFinite)).map(q => [P(...q), P.scale(q[2]) * (q === o.drawn.centre ? .2 : .13)]))];
        // Off the rally count and the speed too, which stands over your ball's mark on the front wall, or under it.
        const kmh = get && f.wall && P(...f.wall.p);
        if (kmh) for (const n of [-2, -1, 0, 1, 2]) bodies.push([[kmh[0] + n * px(17), kmh[1] + (f.name === 'Lob' || g.rally > 7 && f.wall.p[1] > 1.2 ? 1 : -1) * px(24)], px(20)]);
        if (g.rally > 7) bodies.push([P(C, 1.44, L), P.scale(L) * .8]);
        // Never across a line or an edge of the court, on its way up either, nor on the ball's last half second.
        const gone = Array.from({ length: 10 }, (_, i) => P(...place(f, g.time - .05 * i))), edges = LINES.flatMap(([a, b]) => { const [p, q] = [P(...a), P(...b)]; return Array.from({ length: 81 }, (_, i) => between([...p, 0], [...q, 0], i / 80)); });
        const crosses = ([x, y]) => edges.some(([u, w]) => abs(u - x) < wide + px(5) && abs(w - y + px(4)) < h / 2 + px(9));
        // Out of your way back to the T too, if there is a choice.
        const way = get ? [.2, .4, .6, .8].flatMap(u => [1.1, 1.6].map(y => { const [x, , z] = between(g.you.p, T, u); return [P(x, y, z), P.scale(z) * .2]; })) : [];
        const fits = (get ? [side, -side].flatMap(n => [[n * (wide + r * .3), -r * 3.2 - h], [n * (wide + r * 1.4), -r * 4 - h], [n * (wide + r * 4), -r], [n * (wide + r * 4), -r * 3 - h]])
          : [[side * (wide + px(62)), -h], [side * wide * .5, -px(66) - h / 2], [side * (wide + px(30)), -px(66) - h], [side * wide, -px(110)], [side * (wide + px(100)), -px(40)]])
          .concat([.5, 1, 1.5, 2, 2.5].flatMap(m => [side, -side].flatMap(n => [30, 60, 100, 150].map(j => [n * (wide + px(62) * m), -px(j)])))).map(([i, j]) => [a + i, b + j])
          .filter(q => !crosses(q) && gone.every(n => away(q, n) > g.size + px(5)) && away(q, next[0]) >= px(60) && next.every(n => away(q, n) > g.size + px(10)) && bodies.every(([n, r]) => away(q, n) > r)
            && q[0] - wide > P(0, 0, 0)[0] && q[0] + wide < P(W, 0, 0)[0] && q[1] < P(0, 0, 0)[1] - h);
        tag.spot = fits.find(q => way.every(([n, r]) => away(q, n) > r)) || fits[0];
      }
      // The bot's answer may cross it: then it goes. If you run into it, it starts to fade.
      const { head, hip } = g.you.drawn || {};
      if (tag.spot && since > .15 && since < .55 && head && [head, between(head, hip, .5), hip].some(q => away(tag.spot, P(...q)) < P.scale(q[2]) * .2)) tag.w -= .55 - since;
      if (!tag.spot || away(tag.spot, g.spot) < g.size + px(7)) tag.off = true;
      else {
        c.globalAlpha = v * smooth(0, .08, since) * (1 - smooth(.55, .9, since));
        write(tag.text, tag.spot[0], tag.spot[1] + h / 2 - px(8) * (still ? 0 : smooth(0, .9, since)), size, ink(YOURS));
      }
    }
    // The warm-up says what it is, and when the sides change. At its end: what is about to be played, and who begins.
    const warm = g.warmup, into = warm && g.w - warm.at;
    if (warm && !warm.end && into < 3.3) board(warm.way > 0 ? 'WARM-UP' : 'SWAP SIDES', ...['Your side: ' + (warm.way > 0 ? 'right' : 'left'), ''].map(word => s.touch ? s.touch.words(word) : word), '', 1, 1 - smooth(3, 3.3, into), into + .12, 1.15);
    if (warm?.end && !warm.count) board('Match starts', 'Best of ' + (2 * g.to - 1) + ' · ' + levels[s.level], g.server ? 'Your serve' : 'Bot serves first', '', 1, 1 - smooth(2, 2.25, g.w - g.pause), max(0, g.w - g.pause - .15), 1);
    const crit = brink(g), leave = crit ? 1.3 : 1.9, t2 = beat - 1.55;
    // A nick is said as the ball dies. The reason follows when the point ends, .4 s later.
    const nick = !s.reel && !g.over && g.rally > 1 && f?.dead, said = nick ? f.end - nick : 0;
    if (nick && !g.pause && g.time >= nick) board(byYou(g) ? 'NICK' : 'BOT’S NICK', '', '', '', byYou(g) ? 1 : -1, 1, g.time - nick, byYou(g) ? 1.28 : 1.1);
    if (prize && (g.over || beat < leave + .3)) {
      const [word, , why] = g.called, nobody = word === 'Let';
      board(prize.word, why, nobody ? '' : g.over ? won ? 'You win' : 'Bot wins' : prize.box ? !crit && (s.touch ? s.touch.words(g.tip?.[1] || '') : g.tip?.[1]) || '' : (won ? 'You' : 'Bot') + ' +1', crit ? '' : prize.tag,
        nobody ? 2 : won ? 1 : -1, g.over ? 1 : 1 - smooth(leave, leave + .15, beat), g.over ? 9 : beat + said, 1 + (won ? .4 : .15) * prize.thrill);
    }
    // One point from the game: said on the wall until the serve is struck.
    if (crit && (g.pause ? t2 > 0 : g.rally === 1 && g.time < .4)) {
      board(crit === 2 ? g.points + '–' + g.bot : (g.games?.[+(crit < 0)] === g.to - 1 ? 'MATCH' : 'GAME') + ' BALL', crit === 2 ? 'Two points in a row wins it' : crit > 0 ? 'One more point wins it' : 'Save this one to stay in',
        crit === 2 ? 'Win by two' : (crit > 0 ? 'You lead ' : 'Bot leads ') + max(g.points, g.bot) + '–' + min(g.points, g.bot), '', crit,
        g.pause ? 1 : 1 - smooth(.1, .4, g.time), g.pause ? t2 : 9, 1.15);
    }
    // The ruling, on a card of its own: a small heading between two rules, the ruling in a light and a
    // heavy weight, for a stroke whose it is, and what the review cost. It comes in that order, the ruling on the marker's word.
    function decision(call, yours, note, why, t) {
      const x = s.x, span = 2.1 * s.r, y = s.y - px(8), at = (from, long = .16) => still ? 1 : smooth(from, from + long, t), [first, rest, who] = /^Stroke/.test(call) ? ['', 'STROKE', call.slice(7)] : [...call.toUpperCase().split(' '), /^No/.test(call) ? 'Point to ' + (yours ? 'you' : 'the bot') : 'Point replayed'], tint = /^Yes/.test(call) ? HOT : yours ? YOURS : THEIRS;
      const face = (weight, size, space = 0) => { c.font = weight + ' ' + size + 'px Display,Arial,sans-serif'; c.letterSpacing = space + 'px'; };
      c.save();
      c.globalAlpha = v;
      c.fillStyle = ink('3,10,19');
      c.fillRect(-9999, -9999, 19999, 19999);
      glow([x, s.y + 1.15 * s.r], 1.9 * s.r, .8 * s.r, '255,140,40', .16);
      // As large as makes "YES LET" two thirds of the court.
      face(800, 100);
      const big = 172 * s.r / c.measureText('YES LET').width, top = y - big * .95, cap = px(24);
      // A window under 510 px high has no room for it: all of it smaller, `k`, on the bottom edge. down() is where a height of the card comes to.
      const k = min(1, (height || 1e4) / m.d / px(510)), foot = y + big * .5 + px((who ? 134 : 80) + 31 * why.split('|').length), base = k < 1 ? (height - m.f) / m.d : foot, down = v => base + (v - foot) * k;
      c.translate(x, base);
      c.scale(k, k);
      c.translate(-x, -foot);
      const drawn = still ? 1 : 1 - (1 - clamp((t - .04) / .24)) ** 3;
      for (const h of [top - cap * 2.6, top]) line([[x - span / 2 * drawn, h], [x + span / 2 * drawn, h]], ink(HOT, .55), px(1.5));
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      face(600, cap, cap * .22);
      c.fillStyle = ink(HOT, .85);
      c.globalAlpha = v * at(.12);
      c.fillText('OFFICIAL DECISION', x + cap * .11, top - cap * .95);
      c.globalAlpha = v;
      // As large as the room above the rules allows.
      const free = (down(top - cap * 2.6) + m.f / m.a) / k, scale = min(px(1.5), (free - px(k < 1 ? 14 : innerWidth < 940 ? 54 : 24)) / 95);
      // One badge at a time: this one comes when the one that flew past is gone, and off the card it is the one that flies.
      const own = top - cap * 2.6 - 51 * scale;
      s.lockup = [x * m.a + m.e, down(own) * m.d + m.f, scale * k * m.a];
      if (s.reel && lasts(s.reel.parts[s.reel.i]) - t > GROW) {
        c.globalAlpha = v * at(OPENS - .02, .14);
        badge(x, own, scale);
        c.globalAlpha = v;
      }
      // It lands a little large and settles.
      const size1 = still ? 1 : 1.08 - .08 * (1 - (1 - clamp((t - RULED) / .16)) ** 2);
      c.save();
      c.translate(x, y + big * .15);
      c.scale(size1, size1);
      c.translate(-x, -y - big * .15);
      c.globalAlpha = v * at(RULED, .07);
      face(250, big);
      const a = first && c.measureText(first + ' ').width;
      face(800, big);
      const b = c.measureText(rest).width, from = x - (a + b) / 2;
      c.textAlign = 'left';
      c.fillStyle = ink(HOT);
      c.fillText(rest, from + a, y + big * .5);
      face(250, big);
      c.fillText(first, from, y + big * .5);
      c.restore();
      c.textAlign = 'center';
      c.globalAlpha = v * at(.76);
      if (who) { face(600, px(46)); c.fillStyle = ink(tint); c.fillText(who, x, y + big * .5 + px(64)); }
      // What became of the call and the review, then the reason.
      face(600, 100);
      const lines = why.split('|'), size = min(px(24), 100 * min(3.3, 1.9 * (s.view?.[0] || 9)) * s.r / max(...lines.map(text => c.measureText(text).width)));
      [note, ...lines].forEach((note, i) => {
        c.globalAlpha = v * at(i ? 1 : .76);
        face(i ? 600 : 500, i ? size : px(20));
        c.fillStyle = ink(HOT, i ? 1 : .62);
        c.fillText(note, x, y + big * .5 + px((who ? 106 : 52) + 31 * i + (i && 6)));
      });
      c.restore();
    }
    // A reel says what it is, and a review marks its evidence.
    const reel = s.reel, part = rolling(s) && reel.parts[reel.i];
    if (part && !part.board) {
      c.globalAlpha = v;
      // The tag has an M of its own: it is away for the badge.
      const [been, left] = ends(reel), tag = still ? +(left > GROW) : smooth(OPENS - .02, OPENS + .1, been) * smooth(GROW, GROW + .12, left);
      const ring = ([a, , b], r, lit = 1) => line(Array.from({ length: 33 }, (_, i) => P(a + r * cos(i * TAU / 32), 0, max(.04, b + r * sin(i * TAU / 32)))), ink(HOT, lit), 2.4);
      let shown = '';
      const k = reel.k, other = k?.mine ? g.foe : g.you;
      if (k?.miss) {
        // Inside the ring round the striker is inside his swing.
        const late = foiled(k.miss) > 1;
        if (g.w > k.miss.w - .03) { if (!late) ring((k.mine ? g.you : g.foe).p, 1.1); shown = late ? 'Held up ' + k.miss.held.toFixed(2) + ' s' : k.miss.apart.toFixed(2) + ' m apart'; }
      } else if (k && !k.swing && reel.at) {
        ring(reel.at, .75, part.cam > 1 ? 1 : 1 - smooth(.05, .2, g.w - reel.at[3]));
        shown = 'Held up ' + reel.held.toFixed(2) + ' s';
      } else if (k?.swing && g.w > part.b - .15) {
        if (k.close) {
          // Inside the ring round the ball is too close to the swing.
          ring(g.ball, LAW.swing[column(k)]);
          shown = k.near.toFixed(2) + ' m from the ball';
        } else {
          ring(other.p, .45);
        }
      }
      // The replay of a point lost by a miss says why, from the miss on.
      if (!k && !g.yours && slipped(g) && g.time >= slipped(g).t) shown = slipped(g).why[0];
      const size = min(px(17), .12 * s.r), y = px(82) - m.f / m.d, name = reel.bot ? 'Bot reviews' : k ? 'Review' : 'Replay', label = reel.best || shown;
      c.font = '600 ' + size + 'px Display,Arial,sans-serif';
      const a = c.measureText(name).width + size * 2.7, from = (c.canvas.width - m.e) / m.a - px(20) - a;
      c.globalAlpha = v * tag;
      c.beginPath();
      c.roundRect(from, y - size * 1.12, a, size * 1.55, size * .4);
      fill(null, ink(navy, .9));
      line(null, ink(mint, .5), px(1));
      c.textAlign = 'left';
      c.fillStyle = ink(reel.bot ? THEIRS : AMBER);
      c.fillText(name, from + size * 2.1, y);
      emblem(from + size * 1.15, y - size * .345, size * .028);
      write(label, from - size * .6, y, size, ink(HOT), 'right');
    }
    // What was called on court, in the upper left corner for as long as it is looked at; on a phone under the controls.
    const stood = part && !part.board && reel.k;
    if (stood) {
      const [been, left] = ends(reel), u = px(1), x = px(20) - m.e / m.a, y = px(innerWidth < 640 ? 92 : 20) - m.f / m.d, [first, ...rest] = (stood.reason === 'Let' ? 'Yes let' : stood.reason !== 'Stroke' ? 'No let' : stood.won ? 'Stroke to you' : 'Stroke to bot').toUpperCase().split(' ');
      const words = [[stood.reason === 'Stroke' ? 800 : 300, first + ' '], [stood.reason === 'Stroke' ? 300 : 800, rest.join(' ')]], face = ([n]) => { c.font = n + ' ' + 25 * u + 'px Display,Arial,sans-serif'; };
      const wide = words.map(w => { face(w); return c.measureText(w[1]).width; });
      c.globalAlpha = v * (still ? +(left > GROW) : smooth(OPENS - .02, OPENS + .1, been) * smooth(GROW, GROW + .12, left));
      c.beginPath();
      c.roundRect(x, y, max(178 * u, wide[0] + wide[1] + 28 * u), 62 * u, 8 * u);
      fill(null, ink(navy, .9));
      line(null, ink(mint, .5), u);
      c.textAlign = 'left';
      c.font = '600 ' + 11 * u + 'px Display,Arial,sans-serif';
      c.letterSpacing = 1.3 * u + 'px';
      c.fillStyle = ink(mint);
      c.fillText('ORIGINAL DECISION', x + 14 * u, y + 21 * u);
      c.letterSpacing = '0px';
      c.fillStyle = ink(HOT);
      words.forEach((w, i) => { face(w); c.fillText(w[1], x + 14 * u + (i && wide[0]), y + 48 * u); });
    }
    // The point itself: a "+1" leaves the wall, dips under the words and flies
    // to the score, which changes as it lands. The score sits in the page, so its place is turned
    // into the court's units.
    if (g.due && beat > .3) {
      const u = clamp((beat - .36) / .42), e = u * u * (3 - 2 * u), { right, top, height } = prize.box, dot = dots();
      const from = P(C, service - .5, L), goal = [((right + 24) * dot - m.e) / m.a, ((top + height / 2) * dot - m.f) / m.a];
      for (let i = 4; i >= 0; i--) {
        const w = max(0, e - .05 * i * u), size = px(mix(38 + 14 * prize.thrill, 25, w)) * smooth(.3, .4, beat);
        c.globalAlpha = v * (i ? .3 - .06 * i : 1);
        const x = mix(from[0], goal[0], w), y = mix(from[1], goal[1], w) + px(60) * sin(w * TAU / 2) + size * .35;
        if (i) glow([x, y - size * .3], size * .7, size * .5, hue, .7);
        else write('+1', x, y, size, ink(hue));
      }
    }
    if (part?.board) decision(...part.board, reel.t);
    c.restore();
    sweep(s, t);
    relay(t);
    melting(s, t);
  }

  // The match view's own styles travel with the match, so the homepage
  // carries none of them until Play game is pressed.
  const css = [
    '#intro .is-playing:is([data-call^="Decision "],[data-call^="Overturned "])::after{content:none!important}',
    '#intro :is(.court-help,.court-key,.is-playing small){transition:opacity .2s}#intro .court-focus:has([data-reel]) :is(.court-help,.court-key,.court-level,.is-playing small){opacity:0}',
    // The score is a plate like the bar's: chip, name, a dot for the server, games (--g wide, on a lighter column), points (--n).
    // Behind it waits the tab for game ball. The tab takes the place of the line that says what the game is at.
    '#intro .court-focus{--plate:linear-gradient(#0d3442,#061a27 38%,#03101b)}#intro .is-playing small{--g:36px;--n:56px;position:fixed;inset:12px auto auto 3%;display:grid;grid-template-columns:100%;width:220px;margin:0;text-align:left;font:650 16px/38px Display,Arial,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.06em;text-transform:uppercase;color:#fff}',
    '#intro .is-playing small::after{content:"";position:absolute;z-index:-1;inset:0 0 auto;height:80px;border-radius:12px;box-shadow:0 6px 20px #0008;background:linear-gradient(#9df4de2b 0 0) 50% 40px/calc(100% - 24px) 1px no-repeat,linear-gradient(90deg,#9df4de4d 1px,#fff1 0 calc(100% - 1px),#9df4de4d 0) calc(100% - var(--n)) 0/var(--g) no-repeat,var(--plate)}',
    '#intro .is-playing small::before{content:attr(data-ball);position:absolute;z-index:-1;top:80px;left:12px;height:24px;padding:0 12px;border-radius:0 0 6px 6px;font-size:13px;line-height:24px;letter-spacing:.08em;color:#051923;background:#ffca83;translate:0 -100%}#intro .is-playing small[data-of=bot]::before{background:#9df4de}#intro .is-playing small.ball::before{translate:none}',
    // In the warm-up it has no score to show: a band that says so, over the time left. The way out is under it.
    '#intro .is-playing small.warm>*{visibility:hidden}#intro .is-playing small.warm::before{content:"Warm-up";z-index:0;inset:0 0 auto;height:40px;border-radius:12px 12px 0 0;font-size:22px;line-height:40px;text-align:center;background:#ffca83;translate:none;transition:none}#intro .is-playing small.warm::after{content:attr(data-clock);box-sizing:border-box;padding-top:40px;font-size:20px;line-height:40px;text-align:center;background:var(--plate)}#intro .is-playing small.soon::after{color:#ffca83}',
    '#intro .court-start{display:none}#intro .court-focus:not(.is-touch):has(small.warm) .court-start{position:absolute;top:15px;left:50%;translate:-50%;display:flex;align-items:center;gap:10px;box-sizing:border-box;min-width:0;height:32px;margin:0;padding:0 18px 0 8px;border:0;border-radius:18px;background:#04121ee6;box-shadow:inset 0 0 0 1.5px #ffca83;font:600 18px/1 Display,Arial,sans-serif;letter-spacing:0;text-transform:none;white-space:nowrap;color:#ffca83!important;pointer-events:auto;cursor:pointer}#intro .court-start:enabled:hover{background:#3a2f22!important}#intro .court-start:disabled{opacity:.85!important;padding-left:18px!important;box-shadow:inset 0 0 0 1.5px #ffca8380!important;color:#d9b98a!important;cursor:default}#intro .court-help .court-start kbd{min-width:26px;margin:0;border:0;background:#ffca83;color:#051923;font-size:15px;line-height:24px}',
    '#intro .court-focus:not(.is-touch):has(small.warm) .court-cue{position:relative;top:-10px;text-shadow:0 0 3px #041423,0 0 8px #041423}#intro .court-focus:has(small.warm) .is-playing:not([data-call^=Paused])::after{content:none!important}@media(prefers-reduced-motion:no-preference){@keyframes court-start{40%{scale:1.09;box-shadow:inset 0 0 0 1.5px #ffca83,0 0 0 7px #ffca8333}}@keyframes court-swap{40%{scale:1.09;box-shadow:inset 0 0 0 1.5px #ffca83,0 0 0 7px #ffca8333}}#intro .court-focus:has(small.warm) :is(.court-start,[data-dive],[data-shot]:not([data-shot="Back wall boast"])){animation:court-start 1.2s 1s ease-in-out}#intro .court-focus:has(small.swap) :is(.court-start,[data-dive],[data-shot]:not([data-shot="Back wall boast"])){animation-name:court-swap}}',
    '#intro .court-focus:has(small.ball) .court-left{translate:0 24px}@media(prefers-reduced-motion:no-preference){#intro .is-playing small::before,#intro .court-left{transition:translate .2s cubic-bezier(.4,0,.2,1),opacity .2s}}',
    '@media(max-width:1100px){#intro .court-focus .court-left{letter-spacing:0}}@media(max-width:640px){#intro .is-playing small{top:56px}}',
    '#intro .court-level:not([hidden]){position:absolute;left:50%;top:12px;transform:translateX(-50%);display:flex;border-radius:18px;outline:1px solid #9df4de55;font:500 15px Display,Arial,sans-serif;color:#b9d5d9}',
    '#intro .court-level .court-play{padding:5px 14px;background:none;color:inherit!important}',
    '#intro .court-level :is([aria-pressed=true],button:enabled:hover){color:#ffca83!important}#intro .court-level [aria-pressed=true]{background:#ffca8326}',
    // Music and its level are for the warm-up. The styles of a slider are in squash.css.
    '#intro .court-focus:not(:has(small.warm)) :is([data-at],[data-at]+.court-vol){display:none}',
    '#intro :is(.court-score,.court-bot){display:grid;grid-template-columns:auto 1fr var(--g) var(--n);height:40px}#intro :is(.court-score,.court-bot)::before{content:"";width:20px;height:13px;margin:13px 10px 0 12px;border-radius:2px;background:linear-gradient(115deg,#fff5 48%,#0002 0),#ffca83}#intro .court-bot::before{background-color:#9df4de}',
    '#intro :is(.court-score,.court-bot) i{grid-column:4;order:1;font-size:34px;line-height:40px;font-style:normal;letter-spacing:0;text-align:center}#intro :is(.court-score,.court-bot)::after{content:attr(data-n);grid-column:3;font-size:20px;line-height:40px;letter-spacing:0;text-align:center}#intro [data-n="0"]::after{color:#8ba3a9}',
    '#intro :is([data-serve="1"] .court-score,[data-serve="0"] .court-bot){background:radial-gradient(circle at calc(100% - var(--g) - var(--n) - 12px) 19px,#fff 3px,#0000 3.7px)}',
    '#intro .is-playing[data-hush]::after,#intro .court-focus:has(.court-cue:not(:empty),.court-tip:not(:empty)) .is-playing:not([data-decision],[data-call^="You are"],[data-call^=Tired])::after{content:none}',
    '@media(max-width:1100px){#intro .court-level .court-play{padding:5px 9px}}@media(min-width:730px) and (max-width:1200px){#intro .court-level:not([hidden]){left:3%;transform:none}}@media(max-width:729px){#intro .court-level:not([hidden]){top:58px}}',
    '@media(max-width:640px){#intro .court-focus .court-key{top:144px}#intro .court-focus .court-level:not([hidden]){top:182px}#intro .court-focus:has(.court-sum) .court-level{top:58px;left:3%;transform:none}}',
    '#intro :is(.court-rally,.court-pace){display:none}',
    '#intro .court-legs{position:absolute;inset:0 calc(var(--g) + var(--n) + 12px) auto 12px;height:0}',
    '#intro .court-legs i{position:absolute;top:33px;width:100%;height:3px;border-radius:2px;color:#ffca83;background:linear-gradient(currentColor 0 0) 0/calc(var(--v,1)*100%) 100% no-repeat,#9df4de33;transition:background-size .25s}',
    '#intro .court-legs i~i{top:73px;color:#9df4de}',
    // The tag in the picture says what it is: no second word under the court. The controls are faint for the reel, and all there under the mouse or by Tab.
    '#intro .is-playing[data-reel]::after{content:none!important}#intro .court-focus .is-playing b{transition:opacity .2s}#intro .is-playing[data-reel] b:not(:hover,:has(:focus-visible)){opacity:.25}#intro .is-playing[data-wipe] b{opacity:0!important;transition-duration:.12s}',
    '#intro .is-playing::after{content:attr(data-call);font:600 20px/26px Display,Arial,sans-serif;color:#afe5d6}',
    '#intro .is-playing[data-decision]::after{color:#ffe1b4}',
    'html:has(.court-focus[open]){overflow:hidden}@media(min-width:1700px) and (min-height:950px){#intro .court-focus{--z:1.25}#intro .court-focus>:not(canvas){zoom:1.25}}',
    '#intro .court-key{position:absolute;top:100px;left:3%;z-index:1;font:600 13px/20px Display,Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#c2dcdd}#intro .court-focus:has(.quiet,small.ball) .court-key{opacity:0}',
    '#intro .court-help .court-play{font-weight:600;pointer-events:auto;justify-self:start}',
    '#intro .court-help .court-play:not([data-up]):is(:hover,:focus-visible){background:#ffdda8;color:#051923!important}',
    '#intro .court-focus{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;padding:0;margin:0;border:0;overflow:hidden;background:radial-gradient(ellipse closest-side,#0a3040,#051422 84%,transparent 145%),repeating-radial-gradient(ellipse 65% 85%,transparent 0 20px,#9df4de0d 21px,transparent 22px),#020912}',
    '#intro .court-focus .hero-field{z-index:0;pointer-events:auto}',
    '#intro .court-focus{--s:min(max(54vw,100vw - 366px)/2.1,50vh,640px)}#intro .court-focus :is(.hero-find__caption,.court-line){inset:calc(50% + (.884*var(--s) - 12px)/var(--z,1)) 0 auto!important}',
    '#intro .court-focus .hero-find__caption{text-align:center!important;pointer-events:none}',
    '#intro .court-line{position:fixed;display:flex;justify-content:center;font:600 20px/26px Display,Arial,sans-serif;color:#ffca83}#intro .court-line>:empty{display:none}',
    '#intro [data-call^="You are"]~.court-help .court-line{margin-top:27px;gap:20px;font-size:15px;line-height:20px}',
    '#intro :is(.is-playing[data-decision]:not([data-hush]),[data-call^=Paused],[data-call^=Tired])~.court-help .court-line{display:none}',
    '#intro .court-focus .hero-find__caption b{position:fixed;top:12px;right:3%;gap:9px;font-size:15px;line-height:24px;pointer-events:auto}#intro .court-focus b .court-play:has(svg){padding:5px 7px}#intro .court-focus b .court-play:last-child{margin-left:9px}',
    '#intro .court-focus b .court-play{color:#9df4de!important;background:transparent;outline:1px solid #9df4de80}',
    '#intro .court-focus b .court-play:is(:hover,:focus-visible){background:#9df4de22;outline-color:#9df4de}',
    '#intro .court-focus .court-play{box-shadow:none}',
    '#intro .court-focus .court-play:focus-visible{outline:2px solid #ffca83;outline-offset:2px}',
    '#intro .court-focus:has([data-serve=""]) .court-help>:not(.court-sum){opacity:0;transition:opacity .3s}',
    '#intro .court-focus:has(.court-bar) .hero-find__caption{inset:auto 0 calc(19*var(--e) + 26px)!important}#intro .court-focus:has(.court-sum) .is-playing::after{content:none!important}',
    '#intro .court-goal button{height:auto;min-width:0;margin:0;padding:0;border:0;background:none;box-shadow:none;font:inherit;letter-spacing:0;text-transform:none;color:#9df4de!important;cursor:pointer}#intro .court-goal button:is(:hover,:focus-visible){color:#ffca83!important}#intro .court-goal button kbd{display:inline-block;min-width:0;margin:0 3px 0 0;padding:0 5px;border-radius:4px;font:600 13px/17px Display,Arial,sans-serif}',
    '#intro .court-focus .hero-field{transition:opacity .2s}',
    '#intro .court-focus .hero-field:focus-visible{outline:none}',
    '#intro .court-focus:has([data-call^=Paused]) .hero-field{opacity:.4}',
    '#intro .court-rest:empty{display:none}#intro .court-rest{position:fixed;left:50%;top:calc(50% + (var(--y)*var(--s) - 20px)/var(--z,1));transform:translate(-50%,-50%);display:flex;align-items:center;gap:12px;box-sizing:border-box;height:96px;padding:0 28px;border:1px solid #9df4de55;border-radius:12px;background:#04121e;white-space:nowrap}',
    '#intro .court-rest b{margin-right:16px;font:600 30px/1 Display,Arial,sans-serif;color:#fff4e0}#intro .court-rest kbd{margin:0}#intro .court-rest b+button kbd{background:#ffca83;border-color:#ffca83;color:#051923}',
    '#intro .court-rest [data-menu]{height:auto;min-width:0;text-transform:none;letter-spacing:0;box-shadow:none;display:flex;align-items:center;gap:12px;margin:0 0 0 8px;padding:0;border:0;background:none;color:inherit!important;font:inherit;letter-spacing:0;cursor:pointer;pointer-events:auto}#intro .court-rest b+[data-menu]{margin:0}#intro .court-rest [data-menu]:is(:hover,:focus-visible){color:#ffca83!important}',
    '@media(max-width:640px){#intro .court-rest:not(:empty){flex-wrap:wrap;justify-content:center;align-content:center;gap:12px 6px;width:94vw;height:auto;min-height:116px;padding:12px 6px;font-size:14px}#intro .court-rest b{flex:0 0 100%;margin:0;text-align:center;font-size:26px}#intro .court-rest [data-menu]{gap:6px;margin-left:4px}}@media(min-width:641px){#intro .court-rest:has([data-how]){display:grid;grid-template-columns:repeat(4,auto);width:max-content;gap:12px;height:auto;padding:18px 28px;text-align:left}#intro .court-rest:has([data-how]) b{grid-row:1/3}#intro .court-rest [data-how]{margin:0}}',
    '@media(max-width:500px){#intro .court-rest{margin-top:8px}}@media(min-width:641px) and (max-width:1020px){#intro .court-rest{padding:0 14px}#intro .court-rest:has([data-how]){grid-template-columns:auto auto;gap:8px 20px;padding:14px 24px}#intro .court-rest:has([data-how]) b{grid-area:1/1/2/3;margin:0;font-size:26px}#intro .court-rest [data-menu]{margin:0}}',
    // The version is a quiet line along the foot of the card, whatever the buttons above it do.
    '#intro .court-rest:has([data-menu=n]){height:auto;margin-top:16px;padding-top:18px;padding-bottom:50px}#intro .court-rest [data-menu=n]{position:absolute;bottom:6px;left:50%;transform:translateX(-50%);gap:8px;margin:0;font-size:13px;color:#8fa9ae!important}#intro .court-rest [data-menu=n] kbd{transform:scale(.8)}#intro .court-rest span+span{color:#9df4de}',
    // A seventh button above it: four to a row where the score leaves room, and else a third row.
    '@media(min-width:1021px){#intro .court-rest:has(>:nth-child(9)) b{grid-row:1/4}}@media(min-width:1280px){#intro .court-rest:has(>:nth-child(9)){grid-template-columns:repeat(5,auto)}#intro .court-rest:has(>:nth-child(9)) b{grid-row:1/3}}',
    // The level popup. The buttons above the court are left for the result card.
    '#intro .court-focus:not(:has(.court-sum)) .court-level{display:none}',
    '#intro .court-focus:has(.court-pick:not(.court-arena)) .hero-field{opacity:.16}#intro .court-focus:has(.court-pick) :is(.court-help,.court-key,.is-playing small){visibility:hidden}#intro .court-focus:has(.court-pick) .is-playing::after{content:none!important}',
    '#intro .court-pick{position:fixed;inset:56px 0 12px;z-index:2;display:grid;place-items:center;pointer-events:none}',
    '#intro .court-pick>div{box-sizing:border-box;width:min(94vw,940px);max-height:100%;overflow:auto;padding:28px;border:1px solid #9df4de55;border-radius:12px;background:#04121e;color:#b9d5d9;font:500 15px/20px Display,Arial,sans-serif;text-align:left;pointer-events:auto}',
    '@media(prefers-reduced-motion:no-preference){@keyframes court-pick{from{opacity:0;translate:0 10px}}#intro .court-pick>div{animation:court-pick .2s ease-out}#intro .court-three button{transition:background .15s,border-color .15s}}',
    '#intro .court-pick strong{display:block;margin:0 0 20px;font:600 30px/1.1 Display,Arial,sans-serif;letter-spacing:-.01em;color:#fff4e0}',
    '#intro .court-three{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}@media(max-width:900px){#intro .court-three{grid-template-columns:1fr 1fr;gap:10px}}',
    '@media(min-width:641px) and (max-width:900px){#intro .court-three{grid-auto-rows:1fr}#intro .court-three em{position:absolute;top:21px;right:50px}}',
    '#intro .court-three em{padding:1px 9px;border-radius:9px;background:#ff9a86;font:600 14px/20px Display,Arial,sans-serif;color:#051923}',
    '#intro :is(.court-three,.court-span) button{display:flex;flex-direction:column;gap:8px;height:auto;min-width:0;text-transform:none;letter-spacing:0;box-shadow:none;white-space:normal;margin:0;padding:18px;border:1px solid #9df4de40;border-radius:10px;background:none;color:#b9d5d9!important;font:inherit;text-wrap:balance;align-items:flex-start;justify-content:flex-start;position:relative;letter-spacing:0;text-align:left;cursor:pointer}',
    '#intro :is(.court-three,.court-span) button:hover{border-color:#9df4de}#intro :is(.court-three [aria-pressed=true],.court-span [aria-checked=true]){border-color:#ffca83;background:#2b2415;box-shadow:inset 0 0 0 1px #ffca83;color:#fff4e0!important}#intro .court-three button:focus-visible{outline:none}',
    '#intro .court-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 0 20px}#intro .court-head strong{margin:0}#intro .court-span{display:flex;align-items:center;gap:8px}#intro .court-span button{justify-content:center;padding:6px 14px;font-weight:600}#intro .court-span button:focus-visible{outline:2px solid #9df4de;outline-offset:2px}#intro .court-span kbd{margin-left:4px}',
    '#intro .court-three b{font:600 24px/28px Display,Arial,sans-serif;color:#9df4de}#intro .court-three [aria-pressed=true] b{color:#ffca83}',
    '#intro .court-three small{min-height:20px;margin-top:auto;font:600 15px/20px Display,Arial,sans-serif;color:#9df4de}#intro .court-three [aria-pressed=true] small{color:#ffca83}',
    '#intro .court-pick p{margin:16px 0 0;max-width:none;font:500 15px/20px Display,Arial,sans-serif;text-align:left}#intro .court-pick .court-cost{min-height:20px;color:#ffca83;font-weight:600}',
    '#intro .court-pick .court-hint{display:flex;align-items:center;gap:8px;color:#93adb3}#intro .court-three kbd{position:absolute;top:20px;right:16px}#intro .court-three [aria-pressed=true] kbd{border-color:#ffca8380;color:#ffca83}#intro .court-pick kbd{min-width:24px;box-sizing:border-box;margin:0;padding:0 6px;border:1px solid #9df4de60;border-radius:5px;background:none;color:#b9d5d9;font:600 13px/22px Display,Arial,sans-serif;text-align:center}#intro .court-hint button{all:unset;display:flex;align-items:center;gap:8px;margin-left:auto;color:#9df4de!important;cursor:pointer}#intro .court-hint button:hover{text-decoration:underline}#intro .court-hint button:focus-visible{outline:2px solid #9df4de;outline-offset:3px;border-radius:4px}#intro .court-hint kbd+kbd{margin-left:-4px}#intro .court-hint kbd:nth-of-type(n+3){margin-left:12px}',
    '#intro .court-pick .court-go{display:flex;flex-wrap:wrap;gap:12px;margin-top:24px}#intro .court-pick .court-go .court-play{padding:8px 18px}#intro .court-pick [data-go="0"]{background:none;outline:1px solid #9df4de80;color:#9df4de!important}#intro .court-pick .court-go .court-play:focus-visible{outline:2px solid #fff4e0;outline-offset:3px}#intro .court-pick>div:has(.court-go){width:min(94vw,440px)}#intro .court-pick>div:has(.court-go) :is(strong,p){margin:0 0 8px}',
    '@media(max-width:640px){#intro .court-pick>div{padding:20px 16px}#intro .court-three{grid-template-columns:1fr;gap:10px}#intro .court-three button{padding:14px 16px;gap:4px}#intro .court-hint{flex-wrap:wrap;gap:10px 6px}#intro .court-hint kbd:nth-of-type(n+3){margin-left:4px}#intro .court-three small:empty{display:none}}@media(max-width:640px) and (max-height:760px){#intro .court-three{grid-template-columns:1fr 1fr}#intro .court-three button{padding:10px 12px}#intro .court-three b{font-size:18px;line-height:24px}#intro .court-three kbd{top:10px;right:10px}}@media(min-width:641px) and (max-width:800px){#intro .court-three button{padding:16px 14px}#intro .court-three kbd{right:12px}}@media(max-height:520px){#intro .court-pick>div{padding:14px 20px}#intro .court-pick strong{margin-bottom:12px}}@media(pointer:coarse){#intro .court-pick :is(.court-hint,kbd){display:none}}',
    // Before a match it is a strip along the bottom, and the court stands a little higher until Start.
    '@media(min-width:641px){#intro .court-focus:has(.court-arena) .hero-field{translate:0 -36px}}@media(prefers-reduced-motion:no-preference){#intro .court-focus .hero-field{transition:opacity .2s,translate .45s cubic-bezier(.4,0,.2,1)}}',
    '#intro .court-arena{place-items:end center}#intro .court-arena>div{position:relative;display:grid;grid-template-columns:1fr auto;align-items:center;gap:10px 20px;width:min(96vw,1120px);padding:14px 20px;background:#04121ee6}',
    '#intro .court-arena #court-pick{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}',
    '#intro .court-arena .court-said{grid-area:1/1/2/3;margin:0;color:#d8ecee}#intro .court-said b{margin-right:10px;font:600 24px/28px Display,Arial,sans-serif;color:#fff4e0}#intro .court-arena .court-hint{grid-area:1/1/2/3;justify-self:end;margin:0}#intro .court-arena .court-hint button{margin-left:16px}',
    '#intro .court-arena .court-three{grid-area:2/1;grid-template-columns:repeat(4,auto);gap:8px}#intro .court-arena .court-three button{flex-direction:row;align-items:center;gap:10px;min-height:46px;padding:6px 12px}#intro .court-arena .court-three :is(span,small){display:none}#intro .court-arena .court-three b{font-size:18px;line-height:24px}#intro .court-arena .court-three kbd{position:static;order:-1}#intro .court-arena .court-three em{position:static;padding:0 8px;font-size:13px;line-height:18px;white-space:nowrap}',
    '#intro .court-arena [data-start]{grid-area:2/2;padding:10px 24px;border-radius:24px;font:600 18px/26px Display,Arial,sans-serif;text-align:center;white-space:nowrap}#intro .court-arena [data-start] kbd{margin-left:8px;border-color:#05192366;color:#051923}#intro .court-arena [data-start]:focus-visible{outline:2px solid #fff4e0;outline-offset:3px}',
    '#intro .court-arena .court-head{grid-area:3/1/4/3;margin:0;gap:8px 28px;justify-content:start}#intro .court-arena .court-two{grid-area:3/1/4/3;justify-self:end;margin:0;padding:0;border:0}#intro .court-arena .court-two b{margin:0;font-size:15px;color:#b9d5d9}#intro .court-arena .court-two .court-play{padding:3px 14px}',
    '@media(max-width:900px){#intro .court-arena .court-three button{gap:7px;padding:6px 9px}#intro .court-arena .court-three b{font-size:16px}#intro .court-arena>div{gap:9px 14px;padding:12px 14px}#intro .court-arena [data-start]{padding:9px 16px}}@media(max-width:1100px){#intro .court-arena .court-hint{font-size:0;gap:0}#intro .court-arena .court-hint>kbd{display:none}#intro .court-arena .court-hint button{margin:0;font-size:15px}}',
    '@media(max-width:640px){#intro .court-arena>div{grid-template-columns:auto 1fr;gap:8px 12px;padding:10px 12px}#intro .court-arena .court-said{grid-area:1/1/2/3;min-height:48px;line-height:20px}#intro .court-arena .court-three{grid-area:2/1/3/3;grid-template-columns:1fr 1fr}#intro .court-arena .court-three button{min-height:40px;padding:4px 9px}#intro .court-arena .court-three em{position:absolute;top:-9px;right:6px}#intro .court-arena [data-start]{grid-area:3/1/4/3;padding:8px}#intro .court-arena .court-head{grid-area:4/1}#intro .court-arena .court-span button{min-height:0;padding:5px 10px}#intro .court-arena .court-hint{grid-area:4/2}#intro .court-arena .court-two{grid-area:5/1/6/3;justify-self:stretch;flex-wrap:nowrap}#intro .court-arena .court-two b{display:none}#intro .court-focus:has(.court-arena) .hero-field{translate:0 min(0px,(100vh - 844px)*.62)}}',
    '#intro .court-focus:has(.court-sum) .hero-field{opacity:.5}',
    '#intro :is(.court-help,.court-move){position:fixed;bottom:4%;display:grid;grid-template-columns:repeat(3,36px);gap:8px 12px;line-height:18px}',
    '#intro .court-help{right:3%;font:500 15px/18px Display,Arial,sans-serif;text-align:center;color:#b9d5d9;pointer-events:none}',
    '#intro :is(.court-move,.court-again,.court-legend){left:3%}',
    '#intro .court-move kbd:first-child{grid-column:2}#intro .court-dive{grid-column:span 2;transition:opacity .2s}#intro .court-dive+.court-dive{grid-column:3;margin-inline:-4px}#intro .court-dive+.court-dive kbd{margin-inline:4px}#intro .court-move [data-move=a]{grid-column:1}',
    '#intro :is(.court-again,.court-legend){position:fixed;bottom:calc(4% + 212px);display:grid;gap:8px;text-align:left}',
    '#intro :is(.court-again,.court-legend) span{display:flex;align-items:center;gap:12px}',
    '#intro .court-left{margin-top:8px;font:600 13px/20px Display,Arial,sans-serif;letter-spacing:.08em;color:#c2dcdd;white-space:nowrap;opacity:0}#intro .court-focus:has([data-keys$=V],[data-call^=Paused]) .court-left{opacity:1}#intro .court-focus:not(:has(.quiet,small.ball)) .court-left{margin-top:30px}',
    '#intro .court-left kbd{margin:0 6px 0 0;padding:0 6px;border:0;border-radius:6px;background:#9df4de1f;font:600 13px/20px Display,Arial,sans-serif;letter-spacing:0;color:#9df4de}',
    '#intro .court-left i{margin-left:5px;font-style:normal;font-weight:600;color:#ffca83}#intro .court-left i+i{color:#9df4de}#intro .court-left i[data-n="0"],#intro .court-left:has(i[data-n="0"]:first-of-type) kbd{opacity:.55}',
    '#intro .court-help :is(span,.court-dive).off{opacity:.35}',
    '#intro .is-playing:not([data-call^="You are"])~.court-help .court-cue:not(:empty)+.court-tip,#intro [data-decision]:not([data-call^="Your serve"])~.court-help .court-tip,#intro [data-call^="You are"]~.court-help:has(.tip) .court-tip{display:none}',
    '#intro :is(.court-move span,.court-hold,.court-legend){transition:opacity .4s}#intro :is(.quiet :is(.court-move span,.court-hold,.court-legend),.court-again:not(:empty)~.court-legend){opacity:0}#intro .court-again:not(:empty)~.court-legend{transition:none}',
    '#intro :is(.quiet .court-dive,.quiet>span){color:#8da8ad}#intro :is(.court-dive,.court-help>span):has(>kbd:is(.tip,.armed)){color:#ffca83}#intro .quiet :is(.court-move kbd,[data-shot]):not(.tip,.armed,.down){border-color:#9df4de40;color:#9df4deb0}',
    '#intro .court-move span{grid-column:1/-1}#intro .court-move span:nth-of-type(1){margin-top:-8px}#intro .court-help :is(.court-move span,.court-hold){grid-column:1/-1;margin-inline:-12px}',
    '#intro .court-legend span:before{content:"";width:13px;height:7px;margin:0 0 0 2px;border:2px solid #ffb854;border-radius:50%}',
    '#intro .court-legend span:last-child:before{width:10px;height:10px;margin:0 1.5px 0 3.5px;border-color:#ff4e53;border-radius:0;transform:rotate(45deg)}#intro .court-legend span:first-child:before{height:3px;border:0;border-radius:2px;background:#ffca83;width:17px;margin:0 -2px 0 0}',
    '#intro .court-tip{font-style:normal;color:#ffe1b4}@media(max-width:760px){#intro .is-playing::after,#intro .court-line{font-size:15px}}',
    '#intro .court-help>span:nth-of-type(3){white-space:nowrap;justify-self:center;font-size:14px;translate:4px}#intro .court-help>span:nth-of-type(3) kbd{width:36px;margin-inline:auto;translate:-4px}',
    '@media(max-width:640px){#intro .court-help>span:nth-of-type(3){font-size:12px;letter-spacing:-.01em;translate:none}#intro .court-help>span:nth-of-type(3) kbd{translate:none}}',
    '@media(max-width:640px){#intro .court-again{left:50%;transform:translate(-50%);bottom:calc(4% + 30px)}#intro .court-again span{gap:8px}#intro .court-legend{inset:226px 0 auto;grid-auto-flow:column;justify-content:center;gap:14px}#intro .court-legend span{gap:8px}}@media(max-width:440px) and (min-height:811px){#intro .court-again{left:3%;transform:none;bottom:calc(4% + 204px);display:flex;gap:20px}}',
    '@media(max-width:640px) and (max-height:810px){#intro .court-move span{display:none}}@media(max-width:440px) and (max-height:700px),(min-width:441px) and (max-width:640px) and (max-height:810px){#intro .court-legend{display:none}}',
    '#intro .court-help kbd{display:block;box-sizing:border-box;min-width:36px;margin:0 0 2px;padding:0;border:1px solid #9df4de80;border-radius:6px;background:none;color:#9df4de;font:600 15px/34px Display,Arial,sans-serif;text-align:center}',
    '#intro .court-line .again{color:var(--you);animation:court-again .36s 2}#intro .court-help kbd.again{border-color:var(--you);color:var(--you);box-shadow:0 0 0 1px var(--you),0 0 14px -2px var(--you)}@keyframes court-again{40%{transform:scale(1.14)}}@media(prefers-reduced-motion:reduce){#intro .court-line .again{animation:none}}',
    '#intro .court-help kbd.tip{border-color:#ffca83;color:#ffca83}',
    '#intro .court-help kbd:is(.armed,.down){background:#ffca83;border-color:#ffca83;color:#051923}#intro .court-help kbd.down{transform:translateY(2px)}',
    '#intro .court-help:has(.court-sum){inset:auto auto calc(19*var(--e) + 32px) 50%;transform:translate(-50%);display:block;box-sizing:border-box;width:var(--b);max-height:calc(100% - 19*var(--e) - 92px);overflow:auto;padding:14px 28px;border:1px solid #9df4de55;border-radius:12px;background:#04121e;font-size:15px;line-height:1.4;text-align:left;pointer-events:auto}',
    '@keyframes court-card{from{translate:0 14px}}@keyframes court-stamp{from{opacity:0;scale:.85}}',
    '@media (prefers-reduced-motion:no-preference){#intro .court-help:has(.court-sum){animation:court-card .3s cubic-bezier(.2,.8,.2,1)}#intro .court-marks .best{animation:court-stamp .16s .3s ease-out backwards}}',
    '@media (hover:hover){#intro .court-help:has(.court-sum){transition:background-color .25s,border-color .25s}#intro .court-sum :is(section,section~div,.court-marks){transition:opacity .25s}'
      + '#intro .court-help:has(.court-sum):not(:hover,:has(:focus-visible:not(.court-play))){background:#04121e4d;border-color:#9df4de26}'
      + '#intro .court-help:has(.court-sum):not(:hover,:has(:focus-visible:not(.court-play))) .court-sum :is(section,section~div,.court-marks){opacity:.5}}',
    '#intro .court-sum{display:grid;grid-template-columns:1fr auto auto;gap:0 12px;align-items:center}#intro .court-sum>*{grid-column:1/-1}#intro .court-sum .court-top{position:absolute;opacity:0}',
    '#intro .court-sum .court-story{grid-area:1/1;margin:0;text-align:left;font:600 20px/1.3 Display,Arial,sans-serif;text-wrap:balance;color:#fff4e0}',
    '#intro .court-story span{display:inline-block}',
    '#intro .court-sum .court-won{grid-area:1/1;margin:0;text-align:left;font:600 34px/1.08 Display,Arial,sans-serif;letter-spacing:-.01em;color:#ffca83}#intro .court-won.lost{color:#fff4e0}#intro .court-won~.court-story{grid-row:2;font-size:17px}',
    '#intro .court-sum .court-marks{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin:12px 0 0;padding:9px 0;border-top:1px solid #9df4de33}',
    '#intro .court-sum .court-marks div{margin:0}',
    '#intro .court-marks b{margin-left:8px;font:600 22px/1.1 Display,Arial,sans-serif;font-variant-numeric:tabular-nums;color:#d8ecee}',
    '#intro .court-marks b i{font:500 15px Display,Arial,sans-serif;color:#b9d5d9}',
    '#intro .court-marks small{display:block;font:500 15px/1.4 Display,Arial,sans-serif}',
    '#intro .court-marks .best{width:max-content;padding:1px 8px;margin-left:-8px;border-radius:9px;background:#ffca83;color:#051923;font-weight:600}',
    '#intro .court-goal{grid-area:2/1}',
    '#intro .court-sum .court-go{display:contents}#intro .court-go .court-play{grid-area:1/2/3;padding:6px 18px}#intro .court-go [data-up]{grid-column:3}',
    '@media(min-width:661px){#intro .court-won~.court-go .court-goal{grid-row:3}#intro .court-won~.court-go .court-play{grid-row:1/4}}@media(max-width:660px){#intro .court-sum :is(.court-won,.court-won~.court-story){grid-area:auto/1/auto/-1}}',
    // The extra line is won back in a low window.
    '@media(min-width:661px) and (max-height:640px){#intro .court-sum .court-won{font-size:28px}#intro .court-sum .court-won~.court-story{line-height:1.2}#intro .court-sum .court-won~.court-marks{margin-top:5px;padding:4px 0}#intro .court-sum .court-won~section{padding-top:5px}#intro .court-sum .court-won~div:last-child{margin-top:4px}}',
    '#intro .court-sum [data-up]{background:none;outline:1px solid #9df4de80;color:#9df4de!important}',
    '#intro .court-sum table{flex:auto}',
    '#intro .court-sum section{border-top:1px solid #9df4de33;padding-top:10px}',
    '@media (max-width:660px){#intro .court-help:has(.court-sum){padding:12px 16px}#intro .court-sum{grid-template-columns:auto 1fr}#intro .court-sum .court-story,#intro .court-goal{grid-area:auto/1/auto/-1}#intro .court-go .court-play{grid-area:auto;justify-self:start;margin:10px 0}#intro .court-sum .court-marks{gap:10px;white-space:nowrap}#intro .court-marks :is(div,small){font-size:12px;letter-spacing:-.01em}#intro .court-marks b{display:block;margin:0}#intro .court-marks b i{font-size:11px}}',
    '#intro .court-sum section{display:flex;flex-wrap:wrap;gap:14px 32px;align-items:start}@media(min-width:900px){#intro .court-sum section{column-gap:72px}}',
    '#intro .court-sum table{width:auto;margin:0;border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '#intro .court-sum :is(thead,tr){border:0;background:none}',
    '#intro .court-sum :is(th,td){padding:0;font:500 15px/26px Display,Arial,sans-serif;letter-spacing:0;text-transform:none;color:#b9d5d9;text-align:left}',
    '#intro .court-sum :is(th,td)+:is(th,td){padding-left:18px;font-weight:600;color:#ffca83;text-align:right}',
    '#intro .court-sum :is(th,td):last-child{color:#9df4de}',
    '#intro .court-sum table+table td:nth-child(n){color:#d8ecee}#intro .court-sum table+table th:nth-child(n){color:#b9d5d9}',
    '#intro .court-sum thead tr{border-bottom:1px solid #9df4de33}',
    '#intro .court-sum div{margin:8px 0 0}',
    // A low window has closer rows, so that the card does not scroll.
    '@media(max-height:640px){#intro .court-help:has(.court-sum){padding-block:7px}#intro .court-sum :is(th,td){line-height:21px}}@media(max-height:690px){#intro .court-sum:has(tr:nth-child(8)) :is(th,td){line-height:20px}}',
    '@media(max-width:729px){#intro .court-help:has(.court-sum){max-height:calc(100% - 19*var(--e) - 128px)}}@media(min-width:661px){#intro .court-go .court-play:only-of-type{grid-column:2/4}}@media(max-width:660px){#intro .court-help:has(.court-sum){padding-block:10px}#intro .court-goal{margin:-2px 0 6px}}',
    '#intro .court-focus{--b:min(94vw,max(768px,min(100vh,900px)));--e:calc(var(--b)/100);--n:34em;--g:14em;--p:2.6em repeat(5,8.1em)}',
    '@media(max-width:640px){#intro .court-focus{--e:calc(var(--b)/52.6);--n:16.6em;--g:7.4em;--p:.6em repeat(5,5.3em)}#intro .court-bar small{display:none}}',
    // A colour of your own, or the other player's: whatever is yours or theirs on a panel. In amber and mint none of this is used.
    '#intro [data-worn] .court-score::before,#intro [data-worn] small::before{background-color:var(--you)}#intro [data-worn] :is(.court-bot,small[data-of=bot])::before{background-color:var(--bot)}',
    '#intro [data-worn] :is(.court-legs,.court-left) i{color:var(--you)}#intro [data-worn] :is(.court-legs,.court-left) i~i{color:var(--bot)}#intro [data-worn] .court-legend span:first-child:before{background:var(--you)}#intro [data-worn] .court-bar span{--c:var(--you)}#intro [data-worn] .court-bar span~span{--c:var(--bot)}',
    '#intro [data-worn] .court-sum table:first-child :is(th,td)+*{color:var(--you)}#intro [data-worn] .court-sum table:first-child :is(th,td):last-child{color:var(--bot)}',
    // The row of them in the popup.
    '#intro .court-hues{display:flex;align-items:center;gap:4px}#intro .court-hues span{margin-right:6px;font-weight:600}#intro .court-hues button{all:unset;box-sizing:border-box;width:32px;height:32px;border:2px solid #0000;border-radius:50%;background:radial-gradient(circle,currentColor 9.5px,#0000 10.2px);cursor:pointer}#intro .court-hues button:hover{border-color:#9df4de60}#intro .court-hues [aria-checked=true]{border-color:#fff4e0}#intro .court-hues button:focus-visible{outline:2px solid #9df4de;outline-offset:2px}@media(min-width:641px){#intro .court-hues{margin-right:-6px}}@media(max-width:640px) and (max-height:760px){#intro .court-head{gap:4px 12px;margin-bottom:10px}#intro .court-hues button{height:30px;width:30px}}',
    '#intro .court-bar{position:fixed;left:calc(50% - var(--b)/2);bottom:16px;width:var(--b);overflow:hidden;border-radius:.9em;font:600 var(--e)/1 Display,Arial,sans-serif;text-align:center;text-transform:uppercase;color:#fff;box-shadow:0 0 0 1px #9df4de3d,0 1em 3em #000a;background:radial-gradient(60% 130% at 100% 100%,#ffb8543d,#0000 75%),linear-gradient(#0d3442,#061a27 38%,#03101b);'
      + 'p{margin:0;padding:0 1.34em;font-size:1.72em;font-style:normal;line-height:2.5;letter-spacing:.15em;text-align:left;color:#c2dcdd;background:linear-gradient(90deg,#9df4de1c,#0000);box-shadow:0 1px #9df4de30}'
      + 'svg{position:absolute;right:1.9em;top:.5em;width:3.4em;fill:none;stroke:#9df4de;stroke-width:4}circle{fill:#ffb854;stroke:none}'
      + 'div{display:grid;grid-template:4.4em 5.1em 5.1em/var(--n) var(--g) var(--p);align-items:center;background:linear-gradient(90deg,#9df4de4d 1px,#fff1 0 calc(100% - 1px),#9df4de4d 0) var(--n) 0/var(--g) no-repeat,linear-gradient(#9df4de2b 1px,#0000 0) 50% 4.4em/95.4% 5.1em}'
      + 'b,i,em{font-size:2.7em;font-style:normal;font-weight:650;color:#8ba3a9}b{color:#fff}span+*{font-size:3.3em}em{font-size:2em;color:#8fdccb}'
      + 'span,em:first-child{grid-column:1;padding-left:1.15em;letter-spacing:.06em;text-align:left}span{--c:#ffca83;padding-left:.92em;font-size:2.5em}span~span{--c:#9df4de}span::before{content:"";display:inline-block;width:1.4em;height:.92em;margin-right:.6em;border-radius:.14em;vertical-align:-.1em;background:linear-gradient(115deg,#fff5 48%,#0002 0),var(--c)}small{margin-left:.3em;font-size:.6em;color:#9db8bc}}',
    '#intro .court-focus:has(.court-bar) :is(.is-playing small,.court-key){visibility:hidden}',
    '#intro .court-skip{position:fixed;right:calc(50% - var(--b)/2);bottom:calc(19*var(--e) + 26px);display:flex;gap:10px}#intro .court-focus:has(.court-sum) .court-skip{display:none}',
    '#intro .court-skip button{display:flex;align-items:center;gap:8px;height:34px;min-width:0;margin:0;padding:0 13px 0 8px;border:1px solid #9df4de55;border-radius:9px;background:#04121ee6;box-shadow:none;font:600 15px/1 Display,Arial,sans-serif;letter-spacing:0;text-transform:none;color:#d8ecee!important;cursor:pointer}#intro .court-skip button:is(:hover,:focus-visible){border-color:#9df4de}#intro .court-skip kbd{min-width:0;margin:0;padding:0 7px;border:1px solid #9df4de80;border-radius:5px;font:600 14px/20px Display,Arial,sans-serif}#intro .court-skip [data-break=""] kbd{background:#ffca83;border-color:#ffca83;color:#051923}',
    '#intro .court-focus:has(.court-bar) .court-help>:not(.court-sum){opacity:0}@media(prefers-reduced-motion:no-preference){@keyframes court-in{0%{opacity:0}}#intro .court-skip,#intro .court-focus:not(:has(.court-bar)) :is(.court-help,.is-playing small){animation:court-in .3s}}',
    '@media(prefers-reduced-motion:no-preference){@keyframes court-bar{from{opacity:0;translate:0 24px}}#intro .court-bar{animation:court-bar .35s cubic-bezier(.2,.8,.2,1)}}'
  ].join('');

  SCENES.projects = Object.assign({}, SCENES.projects, {
    // For the page's first screen: a level's arena, the colours to pick from, and the pick and the length of a match, kept.
    tour, colours: COLOURS.map(([name, , hex]) => [name, hex]),
    colour(n) { if (n >= 0) { SITE.colour = n; try { localStorage.setItem(PICK, n); } catch {} } return SITE.colour; },
    best(n) { return window.heroPictures.bestOf = bestOf = n || bestOf; },
    music, tuner, live: true, ball: true, keyboard, before: held(() => {}), after: held(paint), css, levels,
    help: '<div class="court-again"></div><div class="court-move"><kbd data-move="w">W</kbd><kbd data-move="a" data-aim="-1">A</kbd><kbd data-move="s">S</kbd><kbd data-move="d" data-aim="1">D</kbd><span>Move</span><div class="court-dive"><kbd data-dive>Space</kbd> Dive</div><div class="court-dive"><kbd>E</kbd> Volley</div><span>A and D also aim</span></div><div class="court-legend"><span>Energy left</span><span>Incoming bounce</span><span>Your target</span></div><div class="court-rest"></div><div class="court-line"><div class="court-cue"></div><em class="court-tip"></em><button type="button" class="court-start" data-menu="y" tabindex="-1"><kbd>Y</kbd>Start match</button></div>'
      + ['u', 'i', 'o', 'j', 'k', 'l']
        .map(key => '<span><kbd data-shot="' + shotsByKey[key] + '">' + key.toUpperCase() + '</kbd> ' + (key === 'o' ? 'Back wall' : shotsByKey[key]) + '</span>').join('') + '<span class="court-hold">Hold for power</span>',
    // After the last point: who won the rallies, and who gave them away.
    summary(g) {
      const shots = Object.entries(g.breakdown);
      const row = (label, ...cells) => '<tr><th scope="row">' + label + '</th><td>' + cells.join('</td><td>') + '</td></tr>';
      const table = (head, body) => '<table><thead><tr><th>' + head.join('</th><th>') + '</th></tr></thead><tbody>' + body + '</tbody></table>';
      return hook(g)
        + '<section>' + table(['This game', 'You', 'Bot'], row('Winners', g.stat[0], g.stat[1]) + row('Errors', g.stat[2], g.stat[3]) + row('Volleys', ...[0, 1].map(i => g.volleys[i] + ' of ' + g.volleys[2 + i]))
          + (g.points + g.bot > g.stat.reduce((a, b) => a + b) ? row('Strokes awarded', g.points - g.stat[0] - g.stat[3], g.bot - g.stat[1] - g.stat[2]) : ''))
        + (shots.length ? table(['Your shots', 'Hits', 'Winners', 'Errors'], shots.sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]).map(([key, counts]) => row(key, ...counts)).join('')) : '')
        + '</section><div>' + (g.reviews[1] ? 'Reviews\u00a0won\u00a0' + g.reviews[2] + '\u00a0of\u00a0' + g.reviews[1] + ' · ' : '') + 'Lets\u00a0replayed\u00a0' + g.lets + ' · Dives\u00a0' + (g.dives || 0) + ' · Time\u00a0on\u00a0the\u00a0T\u00a0'
        + Math.round(100 * g.centre / (g.played || 1)) + '%</div>';
    },
    amber(s, t) {
      const g = onCourt(s, t);
      return [...g.spot, g.size || 3.5, g.flat || s.veil || g.pause > 0 && (n => n > g.gone && n)(g.over ? 0 : showing(g, g.server ? g.you : g.foe).v) || BEG.o && BEG.u > g.gone && BEG.u || g.gone, 0];
    }
  });
};
