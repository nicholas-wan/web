
  // ---------- two players ----------
  // The host runs game() as usual, with a second set of keys (s.duo.rival) where
  // the bot was. The guest never simulates: pull() lays the host's snapshots, already
  // turned round so that the guest is "you", onto a local match and the same paint draws it.
  const named = { 'The bot': 'Your rival', 'the bot': 'your rival', Bot: 'Rival', BOT: 'RIVAL' };
  const rival = (s, text) => s.duo && text ? String(text).replace(/\bfor bot\b/, 'for your rival').replace('You made it play', 'You made them play').replace(/(?<![-"])(the )?\bbot\b(?!")/gi, m => named[m] || 'rival').replace(/^You are amber/, () => 'You are Player ' + no2(s, true) + ', amber') : text;
  const fresh2 = () => ({ next: null, held: '', aim: 0, heldAim: 0, swap: 0, dir: null, dive: false, cut: 0, nope: 0, named: 0, hush: 0, press: 0, release: null, keyed: false, idle: 0, keys: new Set(), stale: 0 });
  const own = (g, o) => g.duo ? o.own : g.own;
  // An error in one frame is reported, once, and the match goes on with the next. The guest asks for everything again.
  const stumble = (s, e) => {
    const D = s.duo, told = D.slips ||= new Set();
    D.torn?.();
    if (!told.has(e.message)) { told.add(e.message); setTimeout(() => { throw e; }); }
  };
  const safe = draw => (s, t) => {
    try { return draw(s, t); } catch (e) {
      if (!s.duo) throw e;
      // A clip or a shift the picture was in the middle of.
      for (let i = 0; i < 30; i++) c.restore();
      stumble(s, e);
    }
  };
  // What the host's marker found time to say after a rally, the guest's says too: -1 is nothing.
  const same2 = (s, ways) => {
    const D = s.duo, n = D?.guest ? D.way : undefined, keys = n >= 0 && names2(s, ways[n].flat().filter(Boolean));
    if (D) D.way = undefined;
    return n < 0 ? [] : keys && keys.length && keys.every(k => voice.clips[k]) && keys;
  };
  // The match as this screen may show it: nothing of what the rival has chosen, or could.
  const mine2 = s => { const g = s.game; return g.duo && g.yours ? Object.assign(Object.create(g), { pick: null, preview: null, glass: null, armed: false }) : g; };
  // A let after a wrong-footed chase, from the other side. (footed)
  const turnNote = note => !note ? '' : /^Bot /.test(note) ? 'W' + note.slice(5) : 'Bot w' + note.slice(1);
  // The host is Player 1 and the guest Player 2, on both screens. The guest's match is turned round, so its "you" is 2.
  const no2 = (s, mine) => !mine === !!s.duo.guest ? 1 : 2;
  // The marker names both by number, as she would at a real court: the same clip on both screens, and no "you".
  const names2 = (s, keys) => s.duo ? keys.map(key => key.replace(/you|bot/, who => 'p' + no2(s, who === 'you'))) : keys;
  // A review says whose it is by number too, since that is what the marker calls.
  const who2 = (s, mine) => s.duo ? (mine ? 'You are Player ' : 'Player ') + no2(s, mine) + ' · ' : '';

  // Keys held by one player, as somewhere to walk to.
  function steer2(I, o, free) {
    const [dx, dz] = I.dir || [0, 0];
    if (I.stale !== '' + [dx, dz]) I.stale = 0;
    if (!dx && !dz || I.stale || !free) return 0;
    o.own = 1;
    return [o.p[0] + dx, 0, o.p[2] + dz];
  }
  function resume2(s) {
    if (s.game) s.game.t = performance.now();
    s.waiting = s.away = s.idle = false;
    s.audio?.mute(s.silent || !document.hasFocus());
  }
  // The guest's keys, on the host. The same rules as keyboard(), without the page.
  function rivalKey(s, key, down) {
    const D = s.duo, I = D.rival, g = s.game, pick = shotsByKey[key], reel = s.reel;
    // After the last point V still works with the card up, on either screen: ask() takes both cards down.
    if (!g || g.card && key !== 'v') return;
    // Escape in a pause: on with it, and no shot.
    if (key === 'go') return s.away && D.on ? resume2(s) : undefined;
    // Once the warm-up is over the guest can end a pause, and the host starts the match. Until then the keys are the match's.
    if (g.warmup?.end) return down && s.away && D.on ? resume2(s) : undefined;
    // No key of the guest's ends a replay or a review. A court key takes the match out of a pause, as on the host.
    if (reel && down) return s.away ? resume2(s) : undefined;
    if (key === 'r' || key === 'v') {
      if (!down || reel || !(g.pause > 0) || s.away) return;
      if (key === 'v' && (g.reviewed || !(D.claim && g.appeals[0]))) {
        D.said = [g.reviewed ? 'Nothing to review · This point has been reviewed' : D.claim ? 'No review left this game' : moot(g, c => c[0] && c[0] !== 'Let' && !c[1]), true];
        return;
      }
      keep(s);
      if (key === 'v') s.claim = D.claim;
      return ask(s, key === 'v', '', key === 'v');
    }
    if (g.over) return;
    const serving = !g.server && (g.serving || g.crossing), aim = key === 'a' ? -1 : key === 'd' ? 1 : 0;
    if (!pick) {
      I.keys[down ? 'add' : 'delete'](key);
      I.dir = [I.keys.has('d') - I.keys.has('a'), I.keys.has('w') - I.keys.has('s')];
      if (aim) {
        if (down && serving && g.choose) I.swap = aim;
        I.heldAim = down ? aim : I.dir[0];
        if (I.heldAim && !g.pause && (g.yours || I.next)) I.aim = I.heldAim;
      }
    } else if (down && serving && !serves[pick]) return;
    else if (!down && I.held === key) {
      I.held = '';
      I.release = g.w;
    }
    if (!down) return;
    I.keyed = true;
    const back = (s.away || g.ready > 0) && !s.waiting && !g.pause;
    if (s.away) resume2(s);
    if (!back && key === 'e') I.cut = 1;
    if (key === ' ' && !serving) I.dive = !back && !g.pause && g.yours;
    else if (pick === BACK && !back && !g.pause && !(g.yours && g.glass?.on)) {
      if (g.yours && early(g, true)) Object.assign(I, { next: pick, held: '', press: g.w, release: g.w });
      else I.nope = g.w;
    }
    else if (pick && !back && (!g.pause || serving || pick !== BACK && key !== ' ' && g.server && (!g.shot || g.w - g.pause > .55))) {
      Object.assign(I, { next: pick, held: key, press: g.w, release: null });
      if (!g.yours && !g.pause && I.heldAim) I.aim = I.heldAim;
    }
  }
  // The window lost the keyboard: nothing is held any more.
  function rivalDrop(s) {
    const I = s.duo.rival;
    if (I.held) I.release = s.game?.w;
    Object.assign(I, { held: '', heldAim: 0, swap: 0, dir: null, dive: false });
    I.keys.clear();
  }

  const r3 = n => Math.round(n * 1000) / 1000, r2 = n => Math.round(n * 100) / 100, body = o => [o.p[0], o.p[2], o.vx, o.vz, o.step, o.next, o.legs].map(r3);
  const round3 = v => typeof v === 'number' ? r3(v) : Array.isArray(v) ? v.map(round3) : v;
  // A review, from the other side of it.
  const flipCase = (k, turned) => ({ won: k.reason !== 'Let' && !k.won, reason: k.reason, mine: !k.mine, swing: +!!k.swing, near: r3(k.near), far: r3(k.far), held: r3(k.held), line: r3(k.line), spare: r3(k.spare), effort: r3(k.effort), guided: k.guided, note: turnNote(k.note), wrong: k.wrong, could: k.could, win: k.win, dead: !!k.dead,
    miss: k.miss && { mine: !k.miss.mine, w: r3(k.miss.w), held: r3(k.miss.held), apart: r3(k.miss.apart), clear: k.miss.clear }, turned: turned && [turned[1] !== 'Let' && !turned[0], turned[1]] });
  // The match as the guest should see it. `fast` moves every frame, `also` only now and then. Each entry of
  // `slow` is sent only when it changes.
  function view(s) {
    const g = s.game, D = s.duo, I = D.rival, f = g.shot, chaser = g.yours ? g.foe : g.you, v = g.yours && !g.pause && g.pick ? g.preview : 0, both = [g.foe, g.you], reel = s.reel;
    const fast = [r3(g.w), r3(g.time), ...body(g.foe), ...body(g.you), g.yours ? r3(g.charge || 0) : 0, ...(chaser.aim || T).map(r3)], also = {};
    if (g.pause) fast.push(...g.ball.map(r3), ...[g.lag, g.cock, g.wind, g.bob].map(n => r3(n || 0)));
    if (g.you.dive || g.foe.dive) also.d = both.map(o => r3(o.dive || 0));
    if (g.ready > 0) also.r = r3(g.ready);
    const fate = f && !g.pause && !reel && typeof foresee === 'function' && foresee(g), chase = g.yours && !g.pause, felt = both.map(o => felt2.get(o));
    if (reel) reel.id ||= D.reels = (D.reels || 0) + 1;
    return { fast, also, slow: {
      id: D.id,
      warm: g.warmup ? [-(g.warmup.way || 1), +!!g.warmup.end, +!!g.warmup.count, Math.ceil(g.warmup.left || 0), +!!(g.warmup.who !== undefined && hogs(g, false)), +!!(g.warmup.way < 0 && g.warmup.got) + 2 * !!(g.pause && g.warmup.front)] : 0,
      reel: reel ? [reel.id, reel.k ? 1 : 0, reel.best || 0, +!reel.bot, reel.k ? flipCase(reel.k, reel.turned) : 0, reel.parts.map(({ cam, a, b, rate, tail, near, hit }) => ({ cam, a: r3(a), b: r3(b), rate, tail, near: round3(near), hit: r3(hit || 0) }))] : 0,
      roll: reel && !(reel.beg > 0) ? reel.i : -1,
      shot: f && [g.duoShot, f.name, f.args, +!g.yours, g.rally, r3((byYou(g) ? g.you : g.foe).hit), r3(g.force), g.hold, g.swung && [g.swung[0], r3(g.swung[1])], f.scoop ? r2(f.scoop) : 0, f.frame || 0, +g.hard || 0, g.hug ? round3(g.hug) : 0, +!!g.late, r3(g.tee || 0), r3(g.low || 0), +!!f.limp, +!!g.self],
      knock: g.knock && !g.pause ? [round3(g.knock.p), r3(g.knock.w), +!g.knock.own, +!!g.knock.early] : 0,
      call: D.call,
      score: [g.bot, g.points, [g.games[1], g.games[0]], +!g.server, g.side, g.moved ? 2 : +!!g.choose, +(!g.server && !!g.serving), +(!g.server && !!g.crossing), g.pause < 0 ? -9 : r3(g.pause), g.to],
      log: g.log.map(e => [e.bot, e.you, e.secs]),
      over: g.over ? { stat: [g.stat[1], g.stat[0], g.stat[3], g.stat[2]], breakdown: g.breakdown2, top: g.fast, fast: g.top, centre: g.centre2, played: g.played, volleys: [1, 0, 3, 2].map(i => g.volleys[i]), dives: g.dives2, lets: g.lets, up: g.down, down: g.up, best: g.best, wait: g.stay } : 0,
      revs: [g.appeals.slice(0, 3), g.reviews.slice(0, 3)],
      case: D.claim ? 1 + D.claim.offer : 0,
      pick: v ? [g.pick, v.name, v.contact ? [v.contact.p.map(r3), r3(v.contact.t)] : 0, v.landing ? v.landing.map(r3) : 0, v.risk ? [v.risk.fault, v.risk.hits[v.risk.hits.length - 1]] : 0] : 0,
      own: [+(chase && !!g.armed), +(chase && !!g.glass?.on), +(chase && !!g.glass?.only), +(chase && !!g.snug), +!!I.nope, +(chase && !!g.wait), +(chase && !!g.dying), +(chase && !g.pick && g.whiff?.f === f && !!g.whiff.steady && !!second(g)), +(chase && g.cut || 0), chase && escape(g, true) && g.told.say || 0, +(chase && !!g.easy), +(chase && !!g.may)],
      whiff: f && !g.pause && g.whiff?.f === f ? [+!!g.whiff.steady, r3(chaser.hit), round3(chaser.contact), r3(g.whiff.t), g.whiff.why || 0, +!!g.whiff.lost, round3(g.whiff.p || 0)] : 0,
      // Where the ball can next be played after a miss: it moves on, so it is not part of the miss itself.
      chance: chase && g.whiff?.f === f && g.whiff.on && g.whiff.next ? [g.whiff.on, round3(g.whiff.next.p), r3(g.whiff.next.t)] : 0,
      flub: f && g.flub?.f === f ? [r3(g.flub.t), round3(g.flub.p), g.flub.why] : 0,
      fate: fate ? [r2(fate.t), fate.p.map(r2), +fate.miss, +fate.far, ...fate.miss ? [fate.end.map(r2), fate.from.map(r2)] : []] : 0,
      block: r3(g.blocked || 0),
      ways: both.map(o => o.way ? round3(o.way) : 0),
      glass: both.map(o => +!!o.glass),
      feel: felt.map(e => e ? [e.name, r3(e.from), min(1e7, r3(e.till))] : 0),
      named: I.named ? [I.named.text, round3(I.named.at), r3(I.named.w)] : 0,
      tap: g.tap?.[2] || 0,
      said: D.said,
      away: [+!!s.away, +!!s.waiting],
      echo: [D.heard, I.next, I.aim]
    } };
  }

  // Surfaces the ball has met since the last frame.
  function meets(s, g) {
    const f = g.shot;
@@MEETS@@  }

  // Set what moves. `b` is the next snapshot and `u` how far towards it the picture is.
  function lay(g, a, b, u, on) {
    const n = a.f, m = b && b.f, blend = i => m ? mix(n[i], m[i], u) : n[i];
    const beats = m => m.also?.d || [0, 0], was = beats(a), will = m ? beats(b) : 0;
    // Seconds of play since `a`. A ball in flight is placed on its own path, so
    // only the clock has to be right.
    g.w = blend(0) + (m ? 0 : on);
    const same = m && b.n === a.n;
    if (g.shot) g.time = min(g.shot.end, same ? blend(1) : n[1] + (n.length > 20 ? 0 : g.w - n[0]));
    [g.you, g.foe].forEach((o, k) => {
      const i = 2 + 7 * k;
      const was2 = o.p;
      o.p = [blend(i) + (m ? 0 : on * n[i + 2]), 0, blend(i + 1) + (m ? 0 : on * n[i + 3])];
      // Coming in, or after a gap: the drawn body starts afresh there, with nothing left of the old pose.
      if (was2 && distance(was2, o.p) > .8) for (const key of ['feet', 'pose', 'facing', 'about', 'up', 'low', 'set', 'idle', 'lifted', 'sunk', 'tread', 'sole', 'slip']) delete o[key];
      o.vx = blend(i + 2);
      o.vz = blend(i + 3);
      o.step = blend(i + 4);
      o.next = m && abs(m[i + 5] - n[i + 5]) < .5 ? blend(i + 5) : max(0, n[i + 5] - (n[i + 5] < 9 ? g.w - n[0] : 0));
      o.legs = blend(i + 6);
      o.dive = !was[k] ? 0 : will[k] > was[k] ? mix(was[k], will[k], u) : was[k] + (m ? 0 : on);
    });
    g.charge = same ? blend(16) : n[16];
    (g.yours ? g.foe : g.you).aim = same ? [blend(17), blend(18), blend(19)] : n.slice(17, 20);
    if (n.length > 20) {
      g.ball = m && m.length > 20 ? [blend(20), blend(21), blend(22)] : n.slice(20, 23);
      [g.lag, g.cock, g.wind, g.bob] = n.slice(23);
    }
  }

  // One snapshot has been reached: everything in it that is an event, in order.
  function reach2(s, g, m, t) {
    const last = s.duo.last;
    let marked;
    // Sent again after a lost message: this one is already running.
    const again = m.reel && s.reel?.id === m.reel[0];
    if (m.reel !== undefined && s.reel && !again) {
      const r = s.reel;
      s.reel = null;
      if (!m.reel && r.k && !r.turned) marked = ['', true];
    }
    if (m.warm !== undefined) {
      const was = g.warmup;
      g.warmup = m.warm ? { way: -m.warm[0], end: !!m.warm[1], count: !!m.warm[2], left: m.warm[3], who: true, kept: m.warm[4] ? HOG : 0, got: m.warm[5] & 1, front: m.warm[5] & 2, at: was?.way === -m.warm[0] ? was.at : g.w } : 0;
      plate(g, s.tag.querySelector('small'));
      if (m.warm) g.called ||= 0;
      const start = s.help.querySelector('.court-start');
      if (m.warm && start && !start.disabled) {
        start.disabled = true;
        start.textContent = 'Host starts the match';
      }
    }
    if (m.block !== undefined) g.blocked = m.block;
    if (m.ways) [g.you, g.foe].forEach((o, i) => { if (m.ways[i]) { if (o.way + '' !== m.ways[i] + '') o.fell = 0; o.way = m.ways[i]; } });
    if (m.shot && m.shot[0] !== g.duoShot) {
      const [n, name, args, yours, rally, hit, force, hold, swung, scoop, frame, hard, hug, late, tee, low, limp, self] = m.shot, old = g.shot, hitter = !yours === !!self ? g.you : g.foe;
      g.previous = name !== 'Serve' && old && { shot: old, time: g.time };
      const shot = Object.assign(flight(...args), { name, scoop, frame, limp });
      Object.assign(g, { duoShot: n, shot, yours: !!yours, self: !!self, rally, force, hold, swung, hard, hug, late, tee, low, impact: 0, pick: null, preview: null, glass: null, armed: false, snug: 0, dying: 0, again: 0, wait: 0, cut: 0, way: 0, fate: 0, pause: 0, gone: 0, rung: 0, freeze: 0, cock: 0, wind: 0, bob: 0, serving: false });
      if (name === 'Serve') { s.film = []; s.star = false; }
      lay(g, m, null, 0, 0);
      g.from = [g.you, g.foe].map(o => [o.p, o.step]);
      hitter.hit = hit;
      hitter.contact = args[0];
      if (!s.away && name !== 'Toss') frame ? s.audio?.frame() : s.audio?.swing(name, shot.kmh, swung ? swung[1] : 0, name !== 'Serve' && old && g.previous?.time < old.floor?.t, name === 'Serve' ? 1 : rally);
    }
    if (m.call && m.call.n !== g.duoCall && g.shot) {
      const c2 = m.call;
      g.duoCall = c2.n;
      // Coming back in the middle of a rally: the last call is old news.
      if (last.score[8] > 0) {
        lay(g, m, null, 0, 0);
        meets(s, g);
        // The last frame of the rally, as the host filmed it: before the call.
        if (!c2.after) film(s, Object.assign(g, { pause: 0 }));
        [g.points, g.bot] = c2.was;
        Object.assign(g, { pause: c2.pause, called: c2.called, edge: c2.edge, air: c2.air, wrong: c2.wrong, got: c2.got, pick: c2.pick, let: c2.reason === 'Let' });
        s.next = null;
        s.aim = 0;
        s.dive = false;
        if (g.over && !last.over) { Object.assign(g, { over: false, card: 0, stay: 0, clasp: 0, seen: 1 }); s.match = { level: s.level, games: last.score[2], to: g.to, log: g.log = g.log.slice(0, -1) }; }
        // The card this screen had gone on to: the match's keys are back in its place.
        if (!last.over && s.help?.querySelector('.court-sum')) {
          s.help.innerHTML = SCENES.projects.help;
          c.canvas.focus?.({ preventScroll: true });
          highlight(s);
        }
        prize(s, g, c2.won, c2.reason);
        g.pick = g.preview = null;
        g.armed = false;
        g.charge = 0;
        g.best = max(g.best, g.rally);
        s.star = !!c2.star;
        if (!s.away) s.audio?.point(c2.won, c2.reason, g, s);
        s.duo.way = c2.way;
        marked = [c2.first, !!c2.after];
      }
    }
    if (m.score) {
      const [you, foe, games, server, side, choose, serving, crossing, pause, to] = m.score;
      g.to = to === 3 ? 3 : 2;
      Object.assign(g, { points: you, bot: foe, side, choose: choose === 1, moved: choose > 1, server: !!server, serving: !!serving, crossing: !!crossing, pause });
      if (!last.over) g.games = games;
    }
    if (m.revs) [g.reviews, g.appeals] = m.revs;
    if (m.case !== undefined) s.case = m.case ? { offer: m.case > 1 } : null;
    if (m.pick !== undefined) {
      const p = m.pick;
      g.pick = p ? p[0] : null;
      g.preview = p ? { name: p[1], contact: p[2] && { p: p[2][0], t: p[2][1] }, landing: p[3], risk: p[4] && { fault: p[4][0], hits: [p[4][1]] } } : null;
    }
    if (m.own) {
      const [armed, on, only, snug, nope, wait, dying, again, cut, way, easy, may] = m.own;
      Object.assign(g, { armed: !!armed, glass: on ? { on: true, only: !!only } : null, snug, wait, dying, again, cut, way, easy, may, nope: nope ? g.nope || g.w : 0 });
    }
    if (m.knock) {
      g.knock = { p: m.knock[0], w: m.knock[1], own: !!m.knock[2], early: !!m.knock[3] };
      if (!s.away) s.audio?.knock?.();
    }
    if (m.whiff) {
      const o = g.yours ? g.foe : g.you;
      const [steady, hit, contact, at, why, lost, p] = m.whiff;
      g.whiff = { f: g.shot, steady, t: at, why, lost, p };
      [o.hit, o.contact] = [hit, contact];
      if (!s.away) s.audio?.miss?.();
      if (!g.yours && m.chance && !s.away) s.audio?.again?.();
    }
    if (m.chance !== undefined && g.whiff && g.whiff.f === g.shot) {
      const [on, p, at] = m.chance || [0];
      g.again = g.whiff.on = on;
      if (on) g.whiff.next = { p, t: at };
    }
    if (m.flub) {
      g.flub = { f: g.shot, t: m.flub[0], p: m.flub[1], why: m.flub[2] };
      if (!s.away) s.audio?.miss?.();
    }
    if (m.fate !== undefined) {
      const f = m.fate;
      g.fate = f ? { f: g.shot, t: f[0], p: f[1], miss: !!f[2], far: !!f[3], end: f[4] || f[1], from: f[5] || f[1] } : g.pause ? g.fate : 0;
    }
    if (m.glass) [g.you, g.foe].forEach((o, i) => { o.glass = !!m.glass[i]; });
    if (m.named !== undefined) g.named = m.named ? { text: m.named[0], at: m.named[1], w: m.named[2] } : null;
    if (m.tap && !s.away && !m.shot) s.audio?.hit('floor', 2);
    if (m.echo && m.echo[0] === s.duo.sent) {
      s.next = m.echo[1];
      s.aim = m.echo[2];
    }
    if (m.away) {
      const away = !!m.away[0];
      if (away !== !!s.away) s.audio?.mute(away || s.silent || !document.hasFocus());
      if (away && !g.away) g.stopped = t;
      s.away = g.away = away;
      s.waiting = !!m.away[1];
    }
    if (m.over && !g.over) {
      Object.assign(g, m.over, { over: true });
      settle(s, g);
      g.stay = m.over.wait;
      g.games = s.match.games = last.score[2];
    }
    // A guest who came in late has not seen every game.
    if (m.log) g.log = m.log.map(([you, bot, secs]) => ({ you, bot, secs }));
    if (m.feel) [g.you, g.foe].forEach((o, i) => {
      const e = m.feel[i];
      if (!e) return;
      felt2.set(o, { name: e[0], from: e[1], till: e[2] });
      if (g.mood && e[1] > g.pause + .01) g.mood = 0;
    });
    if (marked) mark(s, g, ...marked);
    s.duo.way = undefined;
    if (m.reel && !again) {
      const [id, review, best, bot, k, parts] = m.reel, was = [s.case, g.stopped];
      // A screen that came in after the rally still has one picture of it to show the ruling on.
      if (!s.film.length) film(s, g);
      keep(s);
      if (k) bot ? s.claim = k : s.case = k;
      ask(s, !!review, best || undefined, review && bot ? true : undefined);
      s.claim = null;
      s.case = was[0];
      s.star = false;
      if (s.reel) s.reel.id = id;
      s.reel?.parts.forEach((p, i) => Object.assign(p, parts[i]));
    }
    if ((m.said || m.score || m.reel === 0 || m.away) && (!s.reel || s.away)) say(s, ...(last.said || ['', false]));
    else if (m.away && s.reel) say(s, s.reel.line, !!s.reel.k);
    if (m.pick !== undefined || m.echo || m.away || m.own || m.whiff || m.flub || m.chance !== undefined || m.case !== undefined) highlight(s);
  }

  // The guest's frame. Returns true once the picture is the host's.
  function pull(s, t) {
    const D = s.duo, { due, a, b, u, on } = D.take(t);
    for (const m of due) {
      if (m.id !== undefined && m.id !== D.id) {
        // From the warm-up to the match the sound goes on, and the music goes down.
        const { audio } = s, warm = s.game?.warmup;
        if (warm) music(s, false, m.warm ? 3 * COUNT : .4);
        if (D.id !== undefined) s.restart();
        D.id = m.id;
        if (warm) {
          s.audio = null;
          s.game = fresh(s, t);
          s.audio = audio;
        }
      }
      const g = s.game ||= fresh(s, t);
      try { reach2(s, g, m, t); } catch (e) { stumble(s, e); }
      // A tab that was behind another draws nothing, and catches up in one frame. The rally it missed is filmed
      // all the same: a replay or a review is shown from this screen's own film.
      if (m !== a && g.shot && !g.pause && !g.over && !s.reel && !s.away && !m.also?.r) {
        lay(g, m, null, 0, 0);
        g.ball = place(g.shot, g.time);
        film(s, g);
      }
    }
    const g = s.game ||= fresh(s, t);
    if (!D.on && !g.over && !g.lost) {
      g.lost = s.away = true;
      g.stopped = t;
      s.audio?.mute(true);
      say(s, 'Paused · ' + D.why);
    } else if (D.on && g.lost) g.lost = false;
    if (a) hail(s, g);
    // The host runs a replay and says which part of it is on. In between, this screen plays it by its own clock.
    if (s.reel) {
      const r = s.reel, i = D.last.roll;
      if (a && !g.over) lay(g, a, null, 0, 0);
      if (i < 0) { if (r.beg !== undefined) r.beg = max(r.beg, .1); return; }
      r.beg = 0;
      if (r.i < i) { r.i = i; r.t = 0; }
      const p = r.parts[r.i];
      r.t = min(r.t, (p.b - p.a) / p.rate + p.tail - .09);
      return;
    }
    BEG.o = null;
    if (g.over) return;
    if (g.warmup) {
      // Nothing of it is kept for a replay.
      s.film = [];
      if (!g.warmup.count && !s.away) music(s, !g.warmup.end);
    }
    const dt = limit((t - g.t) / 1000, 0, .08), ready = a?.also?.r || 0, still = s.away || ready || D.last.reel;
    if (!dt && g.spot) return g;
    g.t = t;
    g.dt = still ? 0 : dt;
    g.ready = ready;
    // After an overturned call the match's clock steps back.
    const next = a && b && b.f[0] >= a.f[0] ? b : null;
    if (a) lay(g, a, next, next ? u : 0, still || b ? 0 : on);
    if (g.nope && (g.glass?.on || g.w - g.nope > 1.6)) { g.nope = 0; highlight(s); }
    if (g.fixed && g.w - g.fixed > 1.5) { g.fixed = 0; highlight(s); }
    if (g.shot && !g.pause) {
      g.ball = place(g.shot, g.time);
      meets(s, g);
      s.audio?.wind(g.yours ? 0 : g.charge);
      if (!still) film(s, g);
    } else if (g.pause) {
      const wait = g.w - g.pause, beat = wait + (g.lag || 0), a = g.server ? g.you : g.foe;
      if (g.due && beat > .78) land(s, g);
      if (!g.rung && beat > 1.55 && brink(g)) s.audio?.brink?.(g.rung = brink(g));
      @@GONE@@
      if (g.warmup?.got) g.gone = 0;
    }
    return after(s, g, dt);
  }
  // What every frame of a live court ends with, on either side of the net.
  function after(s, g, dt) {
    const { you, foe } = g;
@@AFTER@@    return g;
  }
  // The card without levels or personal bests.
  function hook2(g) {
    const won = g.points > g.bot, [mine, its] = g.games, pair = (a, b) => max(a, b) + '–' + min(a, b);
    const mark = (label, value, unit, note) => '<div>' + label + '<b>' + value + '<i>' + unit + '</i></b><small>' + note + '</small></div>';
    const dots = (n, side) => '<i class="' + side + '" data-n="' + n + '"></i>';
    return '<div class="court-top"><strong' + (won ? '>You win ' : ' class="lost">Bot wins ') + (max(mine, its) >= g.to ? 'the match ' + pair(mine, its) : pair(g.points, g.bot)) + '<span> · Two players</span></strong>'
      + '<span class="court-match" data-to="' + g.to + '">Best of ' + (g.to > 2 ? 'five' : 'three') + dots(mine, '') + dots(its, 'bot') + '<span class="sr-only">' + mine + ' to ' + its + '</span></span></div>'
      + victor(g) + '<p class="court-story">' + story(g) + '</p>'
      + '<div class="court-marks">' + mark('Longest rally', g.best, '', 'shots') + mark('Fastest shot', g.top, ' km/h', 'Rival ' + g.fast) + mark(won ? 'Won by' : 'Lost by', abs(g.points - g.bot), '', 'points') + '</div><div class="court-go"></div>';
  }
