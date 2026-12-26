// Builds assets/js/squash-duo.js, the squash match for two: the released game with exact-text changes, the
// two-player half of the match (match.js), and the lobby and connection (lobby.js).
//   node tools/squash-duo/make.mjs [--check]
// Run it after every change to assets/js/hero-projects.js, and commit the result. A change is one exact piece
// of the game with the number of times it is found. If the game changed such a piece, every one is listed and
// nothing is written: bring the piece here up to date. --check only looks. See docs/contracts/squash.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..');
const GAME = path.join(root, 'assets/js/hero-projects.js'), OUT = path.join(root, 'assets/js/squash-duo.js');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const PATCHES = [
  // Each player's own colour, and the rival's as the lobby heard it. (wear)
  ["    wear(s);\n", "    wear(s, s.duo?.hue);\n"],
  // Both games may be on the page, so each has its own name.
  ['window.heroPictures.projects = function', 'window.heroPictures.duo = function'],
  // The launch travels to the guest instead of the path.
  ["return { path, hits, wall, floor, fault, nick, dead, end: t, launch, kmh:", "return { args: [origin, launch, slice, serve], path, hits, wall, floor, fault, nick, dead, end: t, launch, kmh:"],
  // The guest's court is not turned round, so its own side is the other one.
  ["'Your side: ' + (warm.way > 0 ? 'right' : 'left')", "'Your side: ' + (warm.way > 0 === !g.sent ? 'right' : 'left')"],
  // The call as it was given, in the corner of a review.
  ["stood.won ? 'Stroke to you' : 'Stroke to bot'", "stood.won ? 'Stroke to you' : rival(s, 'Stroke to bot')"],
  // Movement: both players are chased and cleared by the human rules.
  ['const p = b.p, other = a.p, up =', 'const p = b.p, other = a.p, yours = g.yours || g.duo, up ='],
  // Covering the front after a boast is the bot's own choice: a person goes there on his own keys. Stepping off the line is for both.
  ['return !g.yours && !g.warmup && /oast|Drop/', 'return !g.yours && !g.duo && !g.warmup && /oast|Drop/'],
  ['g.yield = { f, on: g.yours || e', 'g.yield = { f, on: g.yours || g.duo || e'],
  ['const home = g.yours ? open', 'const home = yours ? open'],
  ['if ((g.yours || g.time > .48)', 'if ((yours || g.time > .48)'],
  ['return g.yours ? home : between', 'return yours ? home : between'],
  ['function pursue(g, a, b, step, steer) {\n    const f = g.shot, auto = g.yours, walked', 'function pursue(g, a, b, step, steer, lead = steer) {\n    const f = g.shot, auto = g.yours && !g.duo, you = g.yours || g.duo, walked'],
  ['steer || (!g.own && gap(b.p', 'steer || (!own(g, a) && gap(b.p'],
  ['const meeting = auto && g.time > at', 'const meeting = you && g.time > at'],
  ['if (auto && g.time > at && g.time - step', 'if (you && g.time > at && g.time - step'],
  ['if (auto && (steer || g.own)) {', 'if (you && (lead || own(g, b))) {'],
  ['recovery = [steer, steer && [steer[0], 0, p[2]], steer && [p[0], 0, steer[2]], p]', 'recovery = [lead, lead && [lead[0], 0, p[2]], lead && [p[0], 0, lead[2]], p]'],
  ["run(b, recovery, a.p, (auto ? 5.7", "run(b, recovery, a.p, (you ? 5.7"],
  ["contact.edge, q, g.you.legs, diving(g)", "contact.edge, q, (g.duo && g.yours ? g.foe : g.you).legs, diving(g)"],
  // Keyboard: no replay or review, and the guest's keys go to the host.
  ["const g = s.game, level = picks().findIndex(b => b.getAttribute('aria-pressed') === 'true');", "const g = s.game, level = s.duo ? s.level : picks().findIndex(b => b.getAttribute('aria-pressed') === 'true');"],
  ["        if (!e.repeat) { keep(s); ask(s, key === 'v'); }\n        return;\n", "        if (!e.repeat) { if (s.duo?.guest) s.duo.key(key, true); else { keep(s); ask(s, key === 'v'); } }\n        return;\n"],
  ["      // No key ends a replay or a review, or hurries one along: each plays to its end.\n", "      // No key ends a replay or a review, or hurries one along: each plays to its end, on both screens.\n      // The guest's court keys still go to the host, who keeps track of what is held.\n      if (s.duo?.guest && reel) {\n        const court = !!shotsByKey[key] || ['w', 'a', 's', 'd'].includes(key), press = e.target !== canvas && (key === ' ' || key === 'enter');\n        if (!press && (court || !s.away && ['escape', 'enter', 'r', 'v'].includes(key))) {\n          own();\n          if (court && !e.repeat) s.duo.key(key, down);\n          return;\n        }\n      }\n"],
  ["const g = s.game || game(s, performance.now()), serving = g.serving || g.crossing;", "const g = s.game || game(s, performance.now()), serving = (g.serving || g.crossing) && (g.server || !s.duo);\n      if (s.duo && down && !s.audio) (s.audio = sound()).mute(s.away || s.silent);"],
  ["      if (e.repeat || g.over) return;\n      s.help?.querySelector(key === ' '", "      if (e.repeat || g.over) return;\n      s.duo?.key(key, down);\n      s.help?.querySelector(key === ' '"],
  ["else if (pick === BACK && !back && !g.pause && !g.glass?.on) {", "else if (pick === BACK && !back && !g.pause && !mine2(s).glass?.on) {"],
  ['        s.audio.mute(s.silent);\n      }\n      s.waiting = s.away = s.idle = false;\n', '        s.audio.mute(s.silent);\n      }\n      if (!s.duo?.guest) s.waiting = s.away = s.idle = false;\n'],
  ["    const g = s.game, kept = heeded(g), tip = s.reel || ", "    const g = mine2(s), kept = heeded(g), tip = s.reel || "],
  ["    const g = s.game, k = s.help?.querySelector('[data-dive]'), on =", "    const g = mine2(s), k = s.help?.querySelector('[data-dive]'), on ="],
  ["  function cue(s, serving) {\n    const g = s.game;", "  function cue(s, serving) {\n    const g = mine2(s);"],
  ["!s.away && s.film.length > 8;", "!s.away && s.film.length > 8 && !(s.duo && !s.case && g.replayed === g.pause);"],
  ["offer = !again ? '' : s.case && g.reviews[0] ? 'RV' : 'R';", "offer = !again ? '' : s.duo && g.replayed === g.pause ? g.reviews[0] ? 'V' : '' : s.case && g.reviews[0] ? 'RV' : 'R';"],
  ["(s.waiting && s.level && !g.over ?", "(s.waiting && s.level && !g.over && !s.duo ?"],
  // Words.
  ["    const tag = s.tag, small = tag.querySelector('small'), g = s.game;\n", "    const tag = s.tag, small = tag.querySelector('small'), g = s.game;\n    text = rival(s, text);\n"],
  ["stats.forEach((label, i) => {\n", "stats.forEach((label, i) => {\n      label = rival(s, label);\n"],
  ["'</i> <i data-n=\"' + its + '\">Bot ' + its + '</i>'", "'</i> <i data-n=\"' + its + '\">' + rival(s, 'Bot ') + its + '</i>'"],
  ["const label = s.waiting || g.pause && !s.away ? g.server ? 'You serve' : 'Bot serves' : levels[s.level];", "const label = s.waiting || g.pause && !s.away ? g.server ? 'You serve' : 'Bot serves' : s.duo ? 'Two players' : levels[s.level];"],
  ["const heading = g.over ? 'Game over' : stage + ' · ' + label;", "const heading = g.over ? 'Game over' : rival(s, stage + ' · ' + label);"],
  ["s.status.textContent = text + '. ' + stats[0] + ', ' + stats[2];", "s.status.textContent = rival(s, text + '. ' + stats[0] + ', ' + stats[2]);"],
  ["cell.innerHTML = (won ? 'You ' : 'Bot ')", "cell.innerHTML = (won ? 'You ' : rival(s, 'Bot '))"],
  ["    function board(word, why, second, tag, who, show, t, swell) {\n", "    function board(word, why, second, tag, who, show, t, swell) {\n      [word, why, second, tag] = [word, why, second, tag].map(text => rival(s, text));\n"],
  // A match against a person.
  ["return { t, reviews: [1, 0, 0, 0],", "if (s.duo && !s.duo.guest) {\n      s.duo.id = (s.duo.id || 0) + 1;\n      s.duo.rival = fresh2();\n      s.duo.call = s.duo.claim = 0;\n    }\n    return { duo: s.duo && !s.duo.guest ? s.duo : undefined, sent: !!s.duo?.guest, duoShot: 0, breakdown2: {}, centre2: 0, dives2: 0, t, reviews: [1, 0, 0, 0],"],
  ["    const g = game(s, t), { time, w, dt, ball, you, foe } = g, l = late(g);\n", "    const g = game(s, t), { time, w, dt, ball, you, foe } = g, l = late(g);\n    // What the other player has chosen is theirs to know.\n    if (g.duo && g.yours && !g.pause && !g.hid && (g.pick || g.armed)) {\n      const { pick, preview, charge, armed } = g;\n      Object.assign(g, { hid: { pick, armed }, pick: null, preview: null, charge: 0, armed: false });\n      held(draw)(s, t);\n      return Object.assign(g, { pick, preview, charge, armed, hid: 0 });\n    }\n"],
  ["row('Bot <small>[' + levels[g.level] + ']</small>',", "row(g.duo || g.sent ? 'Rival' : 'Bot <small>[' + levels[g.level] + ']</small>',"],
  // The length of a match is the host's choice in the popup, which is the other game's. The guest is told it with the score.
  ["to: on && m.to || (bestOf + 1) / 2,", "to: on && m.to || (s.duo && !s.duo.guest && window.heroPictures.bestOf === 5 ? 3 : 2),"],
  // The end of a match lasts as long for the loser as for the winner: the guest waits as long as the host.
  ["(won ? 4.8 : 4.6)", "(won || s.duo ? 4.8 : 4.6)"],
  // settle: the games count, the personal bests do not.
  ["    best = { rally: max(old.rally, g.best), speed", "    if (!s.duo) best = { rally: max(old.rally, g.best), speed"],
  ["    g.past = old;\n", "    g.past = s.duo ? {} : old;\n"],
  ["    try { localStorage.setItem(BEST, JSON.stringify(best)); } catch {}\n    if (!s.report)", "    if (!s.duo) try { localStorage.setItem(BEST, JSON.stringify(best)); } catch {}\n    if (!s.report)"],
  ["  function game(s, t) {\n    dial(s);\n", "@@TWO@@  function game(s, t) {\n    dial(s);\n    if (s.duo?.guest) {\n      const shown = pull(s, t);\n      if (shown) return shown;\n    }\n"],
  ["    // Frozen before the first key and whenever the court loses focus.\n    if (s.away && g.spot) {\n", "    // Frozen before the first key and whenever the court loses focus.\n    if (s.away && g.spot) {\n      if (D) {\n        const why = !D.on ? D.why : s.idle ? 'Nobody is playing · Any play key or Esc resumes' : 'Any play key or Esc resumes · Q exits';\n        if (g.away && s.waiting && D.on) { if (g.why2) g.away = g.why2 = ''; }\n        else if (g.away && g.why2 !== why) {\n          g.why2 = why;\n          D.said = ['Paused · ' + why, false];\n          say(s, D.said[0]);\n        }\n        if (!g.away) {\n          g.why2 = '';\n          D.kept = D.said;\n          D.said = [!s.waiting ? 'Paused · Any play key or Esc resumes · Q exits' : 'You are amber · ' + (g.server ? 'Bot serves first' : 'Your serve · Press J to serve'), false];\n        }\n      }\n"],
  ["    hail(s, g);\n    if (s.reel?.beg", "    hail(s, g);\n    const D = g.duo;\n    if (D && !D.on && !g.over) s.away = true;\n    if (s.reel?.beg"],
  ["      else say(s, 'Bot serves');\n      g.away = '';\n", "      else say(s, 'Bot serves');\n      g.away = '';\n      if (D) D.said = D.kept;\n"],
  ["    const score = word => say(s, word, !!g.pause);\n", "    const score = (word, theirs = word) => {\n      say(s, word, !!g.pause);\n      if (D) D.said = [theirs, !!g.pause];\n    };\n"],
  ["if (g.away) { g.away = ''; say(s, r.line, !!r.k); }", "if (g.away) { g.away = ''; if (g.duo) g.duo.said = g.duo.kept; say(s, r.line, !!r.k); }"],
  ["'You are amber · Bot serves first · Press J to start');", "s.duo ? 'You are amber · Bot serves first' : 'You are amber · Bot serves first · Press J to start');"],
  ["s.audio?.swing(name, shot.kmh, yours ? g.charge : 0,", "s.audio?.swing(name, shot.kmh, yours || D ? g.charge : 0,"],
  ["g.force = max(yours && name !== 'Serve' ? g.charge : 0,", "g.force = max((yours || D) && name !== 'Serve' ? g.charge : 0,"],
  ["      g.swung = yours && g.pick && [g.pick, g.charge];\n", "      g.swung = (yours || D) && g.pick && [g.pick, g.charge];\n      g.duoShot++;\n"],
  ["      if (name === 'Serve') { g.named = null; s.hush--; }\n      else if (yours && !shot.fault && g.edge > .6) praise(s, g, 'Great get');\n      if (yours) {\n        if (name === 'Serve') s.keyed = false;\n", "      if (name === 'Serve') { g.named = null; s.hush--; if (D) { D.rival.named = 0; D.rival.hush--; } }\n      else if ((yours || D) && !shot.fault && g.edge > .6) praise(yours ? s : D.rival, g, 'Great get', yours ? g : D.rival);\n      if (D) {\n        const [I, J] = yours ? [s, D.rival] : [D.rival, s];\n        hitter.own = 0;\n        // A stroke off a dive: the player is still getting up when the answer comes.\n        hitter.dug = hitter.dive === AIR;\n        if (name === 'Serve') { receiver.own = 0; receiver.dug = false; I.keyed = false; }\n        I.aim = 0;\n        if (J.heldAim) J.aim = J.heldAim;\n        g.since = g.w;\n        g.speed = g.delay = 0;\n        if (!shot.fault) yours ? g.top = max(g.top, shot.kmh) : g.fast = max(g.fast, shot.kmh);\n        ((yours ? g.breakdown : g.breakdown2)[name] ||= [0, 0, 0])[0]++;\n      } else if (yours) {\n        if (name === 'Serve') s.keyed = false;\n"],
  ["      g.lean = g.soft >= 2", "      g.lean = D ? 0 : g.soft >= 2"],
  ["g.target = shot.fault ? null : yours ? plan(g)", "g.target = shot.fault ? null : yours && !D ? plan(g)"],
  ["const meeting = g.target && (yours ? g.target.p", "const meeting = g.target && (yours && !D ? g.target.p"],
  ["      score(name === 'Serve' ? yours ? 'Your serve' : 'Bot serves' : (yours ? 'You' : 'Bot') + ' · ' + (hitter.dive === AIR ? 'Diving ' + name.toLowerCase() : flew ? 'Volley ' + name.toLowerCase() : name));\n", "      const told = mine => name === 'Serve' ? mine ? 'Your serve' : 'Bot serves' : (mine ? 'You' : 'Bot') + ' · ' + (hitter.dive === AIR ? 'Diving ' + name.toLowerCase() : flew ? 'Volley ' + name.toLowerCase() : name);\n      score(told(yours), told(!yours));\n"],
  ["if (!yours && g.wait && !g.late) g.target = risen", "if ((D || !yours) && g.wait && !g.late) g.target = risen"],
  ["const met = (wait, target = g.target) => !yours && !shot.fault", "const met = (wait, target = g.target) => (D || !yours) && !shot.fault"],
  ["const spot = !yours && !shot.fault && cutoff", "const spot = (D || !yours) && !shot.fault && cutoff"],
  ["if (!yours && !shot.fault && !keen && !g.late && (g.easy", "if ((D || !yours) && !shot.fault && !keen && !g.late && (g.easy"],
  ["if (!yours && keen) g.target = spot;", "if ((D || !yours) && keen) g.target = spot;"],
  ["const f = g.shot, what = f.name.toLowerCase(), mine = !g.yours, soft", "const f = g.shot, what = f.name.toLowerCase(), soft"],
  ["const near = g.time < f.end && distance((mine ? foe : you).p, g.ball), spot", "const near = g.time < f.end && distance((g.yours ? you : foe).p, g.ball), spot"],
  ["      g.called = [reason, won, g.note ? g.note : soft", "      const tell = (won, mine, note = g.note) => [reason, won, note ? note : soft"],
  ["' was not|a good serve')];\n", "' was not|a good serve')];\n      g.called = tell(won, !g.yours);\n      if (D) {\n        g.got = (won ? you : foe).dug;\n        D.call = { n: D.calls = (D.calls || 0) + 1, pause: r3(g.w), won: reason !== 'Let' && !won, reason, called: tell(reason !== 'Let' && !won, g.yours, turnNote(g.note)), pick: !!g.pick, edge: r3(g.edge || 0), air: !!g.air, wrong: !!g.wrong, got: !!g.got, star: +!!s.star, after: +!!s.ruled, was: [g.bot, g.points] };\n        Object.assign(D.rival, { aim: 0, next: null, held: '', dive: false });\n      }\n"],
  // A let refused is told to each from their own side, and never in place of a swing that missed or a late pick, whoever's it was.
  ["!(mine && (g.tardy || slipped(g))) ? 'No let", "!((mine || D) && (g.tardy || slipped(g))) ? 'No let"],
  ["&& s.refused ? s.refused", "&& s.refused ? mine === !g.yours ? s.refused : s.refused.replace(/you(?= were| could)|the bot(?= was| could)/, m => m === 'you' ? 'the bot' : 'you').replace('you was', 'you were').replace('the bot were', 'the bot was')"],
  [" crowded on the swing|' + g.miss.apart.toFixed(2) + ' m apart');\n", " crowded on the swing|' + g.miss.apart.toFixed(2) + ' m apart');\n      if (D && soft && g.miss) D.call.called[2] = g.called[2].replace(/^You were|^The bot was/, g.miss.mine ? 'The bot was' : 'You were');\n"],
  ["const first = !s.ruled && ended(g, won, reason);\n", "const first = !s.ruled && ended(g, won, reason);\n      if (D) D.call.first = first === 'you' ? 'bot' : first === 'bot' ? 'you' : first || '';\n"],
  ["        s.claim = contests(g, k) ? k : null;\n", "        s.claim = !D && contests(g, k) ? k : null;\n        if (D) {\n          D.claim = won || reason === 'Let' ? k : null;\n          if (k) k.back.g.breakdown2 = Object.fromEntries(Object.entries(g.breakdown2).map(([k, n]) => [k, [...n]]));\n        }\n"],
  ["      if (s.case) s.case.offer = open(s.case);\n", "      if (s.case) s.case.offer = open(s.case);\n      if (D?.claim) D.claim.offer = open(D.claim, true);\n      if (D?.claim && !D.claim.offer) D.claim = null;\n"],
  // Two people play on the Pro court: its lights, cameraman and boards. Drawing only; the level they play at stays.
  ["dpr = min(2, devicePixelRatio || 1), tier = grade(s),", "dpr = min(2, devicePixelRatio || 1), tier = s.duo ? 2 : grade(s),"],
  ["s.case && g.reviews[0] ? THINK : 0;", "(s.case && g.reviews[0] || D?.claim && g.appeals[0]) ? THINK : 0;"],
  ["if (g.think && (s.next || !s.case)) g.think", "if (g.think && (D?.claim && !s.case ? D.rival.next : s.next || !s.case)) g.think"],
  ["!(s.case?.offer && g.reviews[0]) && standout(", "!(s.case?.offer && g.reviews[0]) && !(D?.claim?.offer && g.appeals[0]) && standout("],
  ["|| won && g.got && g.rally > 2);", "|| (won || g.duo) && g.got && g.rally > 2);"],
  ["if (won && !erred(g) && reason === 'Two bounces' && /Drive|Cross|Lob/.test(g.shot.name) && ez < .3 && min(ex, W - ex) < .8) praise(s, g, 'Dying length');", "if ((D || won && !erred(g)) && reason === 'Two bounces' && /Drive|Cross|Lob/.test(g.shot.name) && ez < .3 && min(ex, W - ex) < .8) praise(won ? s : D.rival, g, 'Dying length', won ? g : D.rival);"],
  ["praise = (s, g, text) => { if (!(s.hush > 0)) { s.hush = HUSH; g.named =", "praise = (s, g, text, to = g) => { if (!(s.hush > 0)) { s.hush = HUSH; to.named ="],
  ["if (g.yours && reason !== 'Stroke') g.breakdown[g.shot.name][won ? 1 : 2]++;", "if (g.yours && reason !== 'Stroke') g.breakdown[g.shot.name][won ? 1 : 2]++;\n      if (D && own) { if (won) missed(g, g.breakdown2); }\n      else if (D && !g.yours && reason !== 'Stroke') g.breakdown2[g.shot.name][won ? 2 : 1]++;"],
  ["score(reason + (won ? ' · You win' : ' · Bot wins'));", "score(reason + (won ? ' · You win' : ' · Bot wins'), reason + (won ? ' · Bot wins' : ' · You win'));"],
  ["      score(reason + (won ? ' · You +1' : ' · Bot +1'));\n", "      score(reason + (won ? ' · You +1' : ' · Bot +1'), reason + (won ? ' · Bot +1' : ' · You +1'));\n      if (D) {\n        if (s.ruled) return;\n        // The same rule for either player: two points lost without a key touched.\n        const I = won ? D.rival : s;\n        I.lazy = I.keyed ? 0 : (I.lazy || 0) + 1;\n        s.keyed = D.rival.keyed = false;\n        if (I.lazy > 1) { I.lazy = 0; s.idle = true; s.rest?.(); }\n        return;\n      }\n"],
  ["first = !g.server && !g.bot && !s.match, roll", "human = g.server || !!D, first = !human && !g.bot && !s.match, roll"],
  ["      const q = g.server ? kind === 'Lob'", "      const q = human ? kind === 'Lob'"],
  ["const width = first ? .64 : q ? q < 1 ? (g.server ? 2.35 : 2.43 - .4 * g.ease) + .5 * near() : g.server ? 2", "const width = first ? .64 : q ? q < 1 ? (human ? 2.35 : 2.43 - .4 * g.ease) + .5 * near() : human ? 2"],
  ["q !== .5 && !first && (g.server || g.random()", "q !== .5 && !first && (human || g.random()"],
  // After a miss the guest is told whether a second swing can still get there: it is not sent what the answer needs.
  ["    const w = g.whiff, t = g.time + .25;\n", "    if (g.sent) return g.again;\n    const w = g.whiff, t = g.time + .25;\n"],
  // A shot picked late waits for the bounce, or not, by the key of the player who picked it.
  ["const swing = { ...g, pick: s.next, wait: 0, see: 1 }", "const swing = { ...g, pick: I.next, wait: 0, see: 1 }"],
  // The page asks for its next frame after the picture, so an error in one would stop the court for good.
  ["before: held(glass), after: held(paint),", "before: safe(held(glass)), after: safe(held(paint)),"],
  // The card's button while the other player is still to come to theirs.
  ["'#intro .court-sum .court-go{display:contents}", "'#intro .court-help .court-go .court-play:not([aria-keyshortcuts]):not([data-up]){background:none;box-shadow:none;outline:1px solid #9df4de55;color:#b9d5d9!important}#intro .court-sum .court-go{display:contents}"],
  // Between points the server's own keys count, whoever serves.
  ["      const wait = g.w - g.pause, beat = wait + g.lag, a = g.server", "      const S = D && !g.server ? D.rival : s, human = g.server || !!D;\n      const wait = g.w - g.pause, beat = wait + g.lag, a = g.server"],
  ["if (g.shot && wait > .55 && g.server && !g.serving", "if (g.shot && wait > .55 && human && !g.serving"],
  ["      if (s.swap && s.swap !== g.side && !(g.server && g.wind", "      if (S.swap && S.swap !== g.side && !(human && g.wind"],
  ["        g.side = s.swap;\n        g.serving = false;", "        g.side = S.swap;\n        g.serving = false;"],
  // The serve is struck a moment after its key, whoever's key it was.
  ["if (!g.server || !s.next) g.asked = 0; else if (!g.asked) { g.asked = beat; g.picked = s.next; g.serving = false; } else if (g.wind < 0 && g.wind > -WINDUP - .01) s.next = g.picked; else g.picked = s.next;", "if (!human || !S.next) g.asked = 0; else if (!g.asked) { g.asked = beat; g.picked = S.next; g.serving = false; } else if (g.wind < 0 && g.wind > -WINDUP - .01) S.next = g.picked; else g.picked = S.next;"],
  ["score('Your serve · ' + (g.side < 0 ? 'Left' : 'Right') + ' box');", "score(...turns('Your serve · ' + (g.side < 0 ? 'Left' : 'Right') + ' box'));"],
  ["      s.swap = 0;\n      // Two", "      S.swap = 0;\n      // Two"],
  ["        if (!g.server) { if (s.waiting)", "        if (!human) { if (s.waiting)"],
  ["      s.case = s.claim = null;\n      for (const o", "      s.case = s.claim = null;\n      if (D) D.claim = null;\n      for (const o"],
  ["          if (s.next && beat < (g.asked || beat) + WINDUP);\n          else if (s.next) {\n            const pick = s.next;\n            s.next = null;", "          if (S.next && beat < (g.asked || beat) + WINDUP);\n          else if (S.next) {\n            const pick = S.next;\n            S.next = null;"],
  ["score('Your serve · ' + (g.choose ? 'A/D picks the box · ' : '') + 'J serve · L lob · I hard');", "score(...turns('Your serve · ' + (g.choose ? 'A/D picks the box · ' : '') + 'J serve · L lob · I hard'));"],
  ["    // A call overturned on review: the same", "    // The server is told what to press, and the receiver whose serve it is.\n    const turns = text => !D ? [text] : g.server ? [text, 'Bot serves'] : ['Bot serves', text];\n    // A call overturned on review: the same"],
  // The rally. I: the keys of the player the ball is coming to.
  ["const f = g.shot, auto = g.yours, a = auto ? foe : you, b = auto ? you : foe;\n      if (s.dive && !auto && !f.fault && !leaping(you)) {", "const f = g.shot, auto = g.yours && !D, a = g.yours ? foe : you, b = g.yours ? you : foe, I = D && g.yours ? D.rival : s, J = D && !g.yours ? D.rival : s;\n      if (I.dive && !auto && !f.fault && !leaping(a)) {"],
  ["        if (!g.pick) s.next ||= 'Lob';\n        g.leap = g.preview = null;\n      }\n      s.dive = false;\n", "        if (!g.pick) I.next ||= 'Lob';\n        g.leap = g.preview = null;\n      }\n      s.dive = false;\n      if (D) D.rival.dive = false;\n"],
  ["const on = !leaping(you) && g.time > f.wall?.t", "const on = !leaping(a) && g.time > f.wall?.t"],
  ["      if (g.nope && (g.glass?.on ||", "      if (D?.rival.nope && (g.yours && g.glass?.on || g.w - D.rival.nope > 1.6)) D.rival.nope = 0;\n      if (g.nope && (mine2(s).glass?.on ||"],
  { either: [["      if (s.next === BACK && !auto) {\n        if (!g.glass.on) { s.next = null; g.nope = g.w; highlight(s); }", "      if (I.next === BACK && !auto) {\n        if (!g.glass.on || leaping(a)) { I.next = null; (I === s ? g : I).nope = g.w; highlight(s); }"],
    ["      if (s.next === BACK && !auto) {\n        if (!g.glass.on || leaping(you)) { s.next = null; g.nope = g.w; highlight(s); }", "      if (I.next === BACK && !auto) {\n        if (!g.glass.on || leaping(a)) { I.next = null; (I === s ? g : I).nope = g.w; highlight(s); }"]] },
  // O pressed while the ball is on its way to the front wall is kept for either player.
  ["const early = g => !g.yours && !g.pause", "const early = (g, any) => (any || !g.yours) && !g.pause"],
  ["const kept = s.next === BACK && !auto && !g.glass.on && !leaping(you) && early(g);\n      if (kept) s.next = null;", "const kept = I.next === BACK && !auto && !g.glass.on && !leaping(a) && early(g, true);\n      if (kept) I.next = null;"],
  ["if (kept) s.next = BACK;", "if (kept) I.next = BACK;"],
  // W and S are for the stroke of the player who pressed them, never for the other's.
  ["if (s.cut && !auto && g.pick", "if (I.cut && !auto && g.pick"],
  ["g.cut = s.cut;", "g.cut = I.cut;"],
  ["      s.cut = 0;\n", "      s.cut = 0;\n      if (D) D.rival.cut = 0;\n"],
  // The way out of a back corner: the guest is told it.
  ["    if (g.yours || f.fault || was.to === BACK) return;\n", "    if (f.fault || was.to === BACK) return;\n"],
  ["(on || early(g) && asked())", "(on || early(g, true) && asked())"],
  ["  const escape = g => {\n", "  const escape = (g, any) => {\n    if (g.sent) { g.told = g.way ? { f: g.shot, to: /· O /.test(g.way) ? BACK : 'Boast', say: g.way } : null; return !g.pause && g.told?.to || ''; }\n"],
  ["f !== g.shot || g.yours || g.pause || to === BACK && !g.glass?.on && !early(g)", "f !== g.shot || g.yours && !any || g.pause || to === BACK && !g.glass?.on && !early(g, any)"],
  ["      if (!yours) counsel(g);\n", "      if (D || !yours) counsel(g);\n"],
  ["      if (s.next && !auto) {\n", "      if (I.next && !auto) {\n"],
  ["          g.stale = '' + (s.dir || [0, 0]);\n        }\n        g.pick = s.next;\n        s.next = null;", "          g.stale = I.stale = '' + (I.dir || [0, 0]);\n        }\n        g.pick = I.next;\n        I.next = null;"],
  ["      const dir = s.aim || 0;\n", "      const dir = I.aim || 0;\n"],
  ["clamp(((s.held ? g.w : s.release ?? g.w) - max(s.press ?? 0, g.since)) / .45);\n        s.audio?.wind(g.charge);", "clamp(((I.held ? g.w : I.release ?? g.w) - max(I.press ?? 0, g.since)) / .45);\n        if (I === s) s.audio?.wind(g.charge);"],
  ["          score((diving(g) ? (g.armed ? spent(g.you) : you.way[5]) < 1 ? 'Tired dive · ' : 'Diving · ' : g.preview.contact ? 'Ready · ' : 'Chasing · ') + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : ''));\n", "          const told = (diving(g) ? (g.armed ? spent(a) : a.way[5]) < 1 ? 'Tired dive · ' : 'Diving · ' : g.preview.contact ? 'Ready · ' : 'Chasing · ') + g.preview.name + (dir < 0 ? ' ←' : dir > 0 ? ' →' : '');\n          if (!D) score(told);\n          else if (I === s) say(s, told);\n          else D.said = [told, false];\n"],
  ["const steer = [you.p[0] + dx, 0, you.p[2] + dz];\n", "const steer = [you.p[0] + dx, 0, you.p[2] + dz], paths = D ? [steer2(I, a, !g.pick), steer2(J, b, true)] : [manual && steer];\n"],
  ["        if (distance(you.p, T) < 1) g.centre += step;\n", "        if (distance(you.p, T) < 1) g.centre += step;\n        if (D && distance(foe.p, T) < 1) g.centre2 += step;\n"],
  ["hit = pursue(g, a, b, step, manual && steer);", "hit = pursue(g, a, b, step, ...paths);"],
  ["guided: !mine && !g.own,", "guided: D ? !(mine ? foe : you).own : !mine && !g.own,"],
  ["finish(f.fault ? !auto : auto, f.fault || 'Two", "finish(f.fault ? !g.yours : g.yours, f.fault || 'Two"],
  ["live: true, ball: true, keyboard,", "live: true, ball: true, duo: { view, rivalKey, rivalDrop, game }, keyboard,"],
  ["    summary(g) {\n", "    summary(g, two) {\n      const hook = two ? hook2 : hook1, turn = text => two ? rival({ duo: 1 }, text) : text;\n      return turn(this.sums(g, hook));\n    },\n    sums(g, hook) {\n"],
  ["  function hook(g) {", "  function hook1(g) {"],
  ["    g.why = g.called?.[2] || '';\n", "    g.why = rival(s, g.called?.[2] || '');\n"],
  // ---------- a dive and a hold-up are the same for either player ----------
  ["diving = g => g.armed || leaping(g.you);", "diving = g => g.armed || leaping(g.duo && g.yours ? g.foe : g.you);"],
  ["const from = g.yours ? f.floor?.t ?? 9", "const from = g.yours && !g.duo ? f.floor?.t ?? 9"],
  ["ASTRAY[+g.yours]", "ASTRAY[+(g.yours && !g.duo)]"],
  ["else { g.armed = false; g.dives = (g.dives || 0) + 1; }", "else { g.armed = false; if (g.duo && g.yours) g.dives2++; else g.dives = (g.dives || 0) + 1; }"],
  // ---------- replays and reviews on both screens ----------
  ["turned = reel.turned = ruling(k),", "turned = reel.turned = 'turned' in k ? k.turned : ruling(k),"],
  ["    if (s.film.length < 9) return;\n    if (review) speak(", "    // The guest shows what the host shows, with whatever it has of the rally.\n    if (s.film.length < (s.duo?.guest ? 1 : 9)) return;\n    if (s.duo && !review && !best) {\n      if (!s.duo.guest && g.replayed === g.pause) return;\n      g.replayed = g.pause;\n    }\n    if (review) speak("],
  ["    const pick = s.star && !s.next && !s.away && !s.reel;", "    const pick = s.star && !s.next && !s.duo?.rival?.next && !s.away && !s.reel;"],
  ["      if (k) {\n        s.case = null;\n", "      if (k) {\n        s.case = null;\n        if (D) D.claim = null;\n"],
  ["if (!won && s.case && g.reviews[0]) g.stay += s.case.wait = .5;", "if (!won && s.case && g.reviews[0]) g.stay += s.case.wait = .5;\n    if (won && s.duo?.claim && g.appeals[0]) g.stay += s.duo.claim.wait = .5;"],
  ["c.fillText(who, x, y + big", "c.fillText(rival(s, who), x, y + big"],
  ["c.fillText(note, x, y + big", "c.fillText(rival(s, note), x, y + big"],
  ["name = reel.bot ? 'Bot reviews'", "name = s.duo && k ? (reel.bot ? 'Rival reviews' : 'Your review') + ' · Player ' + no2(s, !reel.bot) : reel.bot ? 'Bot reviews'"],
  ["reel.line = bot ? 'Bot review' : review ? 'Player review' :", "reel.line = bot ? 'Bot review' + (' · ' + who2(s, false)).slice(0, -3) : review ? 'Player review' + (' · ' + who2(s, true)).slice(0, -3) :"],
  // The base's own fault: the first dive of a match, seen again in a replay, had no direction in its first frame.
  { either: [["legs, way, glass, dive: n.dive > dive ?", "legs, way: n.dive > dive ? n.way : way, glass, dive: n.dive > dive ?"],
    ["legs, way: n.dive > dive ? n.way : way, glass, dive: n.dive > dive ?", "legs, way: n.dive > dive ? n.way : way, glass, dive: n.dive > dive ?"],
    ["legs, way: n.dive > dive ? n.way : way, fumble: n.fumble, met: n.met, glass, dive: n.dive > dive ?", "legs, way: n.dive > dive ? n.way : way, fumble: n.fumble, met: n.met, glass, dive: n.dive > dive ?"]] },
  ["s.status.textContent = 'Resumed. ' + stats[0] + ', ' + stats[2];", "s.status.textContent = rival(s, 'Resumed. ' + stats[0] + ', ' + stats[2]);"],
  // ---------- a swing that misses a ball glued to the wall ----------
  ['g.whiff', [
  ["g.snug = !yours && !shot.fault", "g.snug = (D || !yours) && !shot.fault"],
  { either: [["score((auto ? 'Bot' : 'You') + ' · Missed');", "score((a === foe ? 'Bot' : 'You') + ' · Missed', (a === foe ? 'You' : 'Bot') + ' · Missed');"],
    ["score((auto ? 'Bot' : 'You') + (knock ? ' · Hit the wall' : ' · Missed'));", "score((a === foe ? 'Bot' : 'You') + (knock ? ' · Hit the wall' : ' · Missed'), (a === foe ? 'You' : 'Bot') + (knock ? ' · Hit the wall' : ' · Missed'));"]] },
  ]],
  ["' TO BOT'", [
  ["(won ? ' TO YOU' : ' TO BOT')", "(won ? ' TO YOU' : g.duo || g.sent ? ' TO RIVAL' : ' TO BOT')"],
  ]],
  // ---------- the racket on the side wall, and time to get set ----------
  ['g.knock', [
  ["own: !auto };", "own: a === you };"],
  ]],
  // ---------- why a swing missed, for each player on their own screen ----------
  ['g.flub', [
  { either: [["won ? erred(g) ? 'The bot swung and missed|your ' + what : 'The bot did not reach|your ' + what", "won ? 'The bot ' + (slipped(g) ? 'missed' : 'did not reach') + '|your ' + what"],
    ["won ? g.whiff?.f === f ? 'The bot swung and missed|your ' + what : 'The bot did not reach|your ' + what", "won ? 'The bot ' + (slipped(g) ? 'missed' : 'did not reach') + '|your ' + what"]] },
  ["hand: (a.hand || 0) * (g.yours ?", "hand: (a.hand || 0) * (g.yours && !g.duo ?"],
  // Both people keep a straight shot on the wall as you do.
  ["(g.yours ? 1.4 : 1)", "(g.yours && !g.duo ? 1.4 : 1)"],
  ["HUGS[g.yours ? 1 : 0]", "HUGS[g.yours && !g.duo ? 1 : 0]"],
  ]],
  // ---------- the warm-up ----------
  // The host runs it as any other court, both players hit with their own keys, and each feeds in turn. Its end is the host's to choose.
  ['function feeding(', [
  ["        if (e.repeat) return;\n        if (e.target !== canvas) canvas.focus({ preventScroll: true });\n        if (s.away) {\n", "        if (e.repeat) return;\n        if (e.target !== canvas) canvas.focus({ preventScroll: true });\n        if (s.duo?.guest) return key === 'y' ? undefined : s.duo.key(key, true);\n        if (s.away) {\n"],
  ["        if (yours && s.heldAim) s.aim = s.heldAim;\n", "        const I = yours ? s : D?.rival;\n        if (I?.heldAim) I.aim = I.heldAim;\n"],
  ["      k.to = true;\n", "      k.to = !g.duo;\n"],
  ["Y starts the match';\n    return g;\n", "Y starts the match';\n    if (s.duo) s.duo.said = ['Warm-up', false];\n    return g;\n"],
  ["    say(s, '');\n    if (s.status)", "    say(s, '');\n    if (s.duo) s.duo.said = ['', false];\n    if (s.status)"],
  ["g.dt = dt;\n    if (s.away && g.spot) {\n      if (!g.away) {\n", "g.dt = dt;\n    const D = g.duo;\n    if (D && !D.on) s.away = true;\n    if (s.away && g.spot) {\n      if (D) D.said = ['Paused · ' + (D.on ? 'Any play key or Esc resumes · Q exits' : D.why), false];\n      if (!g.away) {\n"],
  ["      g.away = '';\n      say(s, '');\n", "      g.away = '';\n      say(s, '');\n      if (D) D.said = ['', false];\n"],
  ["  function lost(s, g) {\n", "  function lost(s, g) {\n    if (g.duo) {\n      g.warmup.mine = !g.warmup.mine;\n      Object.assign(g.duo.rival, { next: null, held: '', aim: 0, dive: false });\n    }\n"],
  ["        k.end = true;\n        s.next = null;\n        say(s, '');\n", "        k.end = true;\n        s.next = null;\n        say(s, '');\n        if (s.duo) s.duo.said = ['', false];\n"],
  ["        o.aim = k.p = p;\n", "        g.duoShot++;\n        o.aim = k.p = p;\n"],
  ["' · ' + levels[s.level], g.server", "' · ' + (s.duo ? 'Two players' : levels[s.level]), g.server"],
  ]],
  // ---------- the marker says "Player 1" and "Player 2" ----------
  ['const voice = {', [
  // Both hear the same choice of words. A call is never cut and nothing waits for one, so there is no time to leave for it.
  ["way.every(k => voice.clips[k]));\n    if (keys) voice.say(s, keys);", "way.every(k => voice.clips[k])));\n    if (keys && s.duo?.call && s.duo.call.way === undefined) s.duo.call.way = ways.findIndex(way => names2(s, way.flat().filter(Boolean)) + '' === keys + '');\n    if (keys?.length) voice.say(s, keys);"],
  ["voice.get(s, WORDS)", "voice.get(s, s.duo ? WORDS.concat('ask-bot-yes', 'ask-bot-no', 'ask-bot-stroke') : WORDS)", 2],
  ["get: (s, keys) => Promise.all(keys.map(", "get: (s, keys) => Promise.all(names2(s, keys).map("],
  ["const keys = heard(s) && s.audio && ways.map(way => way.flat().filter(Boolean)).find(", "const keys = heard(s) && s.audio && (same2(s, ways) || ways.map(way => names2(s, way.flat().filter(Boolean))).find("],
  ["if (!keys.every(k => voice.clips[k])) return;", "if (!names2(s, keys).every(k => voice.clips[k])) return;"],
  ]],
  // ---------- no levels, so no popup for them, and C in the pause does nothing ----------
  ['court-pick', [
  ["if (s.report && d.append) { s.waiting = false; open(); }", "// Their hall comes in while the two wait for the first serve, on each screen by itself.\n    if (s.report) s.fill = { since: { [s.level]: performance.now() }, out: performance.now() };"],
  ["const choosing = s => s.away", "const choosing = s => !s.duo && s.away"],
  ["(s.reel ? '' : ' · C changes level · R restarts')", "(s.reel || s.duo ? '' : ' · C changes level · R restarts')"],
  ]],
  // The pause box: when somebody is missing it says so, and does not offer to resume.
  ["    if (rest && paused === !rest.firstChild) rest.innerHTML = paused ? '<b>Paused</b><button type=\"button\" data-menu=\"j\"><kbd>J</kbd><kbd>Esc</kbd><span>Resume</span></button>' +", "    const why = s.duo && !s.duo.on ? s.duo.why : '';\n    if (rest && rest.dataset.why !== why) { rest.dataset.why = why; rest.replaceChildren(); }\n    if (rest && paused === !rest.firstChild) rest.innerHTML = paused ? '<b>Paused</b>' + (why ? '<span>' + why + '</span>' : '<button type=\"button\" data-menu=\"j\"><kbd>J</kbd><kbd>Esc</kbd><span>Resume</span></button>') +"],
  // Escape in a pause goes on for both, from either end. Not while the other is missing.
  ["      if (!rested() || s.menu) return;\n      canvas.focus({ preventScroll: true });\n", "      if (!rested() || s.duo && !s.duo.on) return;\n      canvas.focus({ preventScroll: true });\n      if (s.duo?.guest) return s.duo.key('go', true);\n"],
  // ---------- the drawn bodies ----------
  ['let BODY = {', [
  ["    const f = g.shot, was = g.fate;\n", "    // The guest is told how a chase ends. The host looks it up with the choice it does not show.\n    if (g.sent) return g.fate;\n    if (g.hid) { const real = { ...g, ...g.hid, hid: 0 }, fate = foresee(real); g.fate = real.fate; return fate; }\n    const f = g.shot, was = g.fate;\n"],
  ["if (!f?.path || f.fault || !g.yours && !g.pick) return g.fate = 0;", "if (!f?.path || f.fault || (!g.yours || g.duo) && !g.pick) return g.fate = 0;"],
  ["const at = max(2.45 + (!g.server && brink(g) ? .35 : 0)", "const at = max(2.45 + ((D || !g.server) && brink(g) ? .35 : 0)"],
  ["BODY.serve && (!g.server || s.next) && off", "BODY.serve && (!human || S.next) && off", 2],
  ]],
  ["if (beat > 2.45 + (!g.server && brink(g) ? .35 : 0) &&", "if (beat > 2.45 + ((D || !g.server) && brink(g) ? .35 : 0) &&"],
];

// The markers of groups whose feature the game no longer has. Any other that is not found stops the build.
const RETIRED = [];

export function build(base = read(GAME)) {
  const moved = [], parts = {}, has = ([from]) => base.includes(from), one = e => e.either ? e.either.find(has) || e.either[0] : e;
  let text = base;
  // A [marker, list] group is for one feature of the game: skipped only when its marker is RETIRED, and as strict as the rest when it is there. { either: [...] } is one line as two builds have it.
  const all = PATCHES.flatMap(e => e.either || !Array.isArray(e[1]) ? [one(e)] : has(e) ? e[1].map(one) : []);
  for (const e of PATCHES) if (!e.either && Array.isArray(e[1]) && !has(e) && !RETIRED.includes(e[0])) moved.push('no marker, so ' + e[1].length + ' pieces are left out: ' + e[0]);
  for (const [from, to, times = 1] of all) {
    const n = text.split(from).length - 1;
    if (n !== times) moved.push('found ' + n + ' of ' + times + ': ' + from.slice(0, 160).replace(/\n/g, '⏎'));
    else text = text.split(from).join(to);
  }
  // Pieces of the game that the guest runs too. They are lifted out, not copied, so they stay the game's own.
  const lift = (key, from, to, by) => {
    const i = text.indexOf(from), j = text.indexOf(to, i);
    if (i < 0 || j < 0 || text.indexOf(from, i + 1) >= 0) return moved.push('lift ' + key);
    parts[key] = text.slice(i, j);
    text = text.slice(0, i) + by + text.slice(j);
  };
  lift('MEETS', '        while (f.hits[g.impact]?.t <= g.time) {', '        g.ball = place(f, g.time);\n        const p = g.ball, ', '        meets(s, g);\n');
  lift('AFTER', '    if (g.previous && g.time > .22) g.previous = null;', '    if (g.shot && !g.pause) film(s, g);', '    after(s, g, dt);\n');
  const gone = text.match(/\n      g\.gone = smooth\(\.12, \.38, wait\).*;/g);
  if (gone?.length === 1) parts.GONE = gone[0].trim(); else moved.push('g.gone between points');
  text = text.replace('@@TWO@@', () => read(path.join(here, 'match.js')).replace(/@@(\w+)@@/g, (_, key) => parts[key] ?? ''));
  return { moved, text: '// Generated by tools/squash-duo/make.mjs from hero-projects.js, match.js and lobby.js. Do not edit.\n' + text + '\n' + read(path.join(here, 'lobby.js')) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { moved, text } = build();
  if (moved.length) { console.error('The game has moved. Nothing written.\n' + moved.join('\n')); process.exit(1); }
  if (!process.argv.includes('--check')) fs.writeFileSync(OUT, text);
  console.log('Every piece is there.', process.argv.includes('--check') ? 'Nothing written.' : 'Wrote assets/js/squash-duo.js, ' + (Buffer.byteLength(text) / 1024).toFixed(0) + ' KB.');
}
