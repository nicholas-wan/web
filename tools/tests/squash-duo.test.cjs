// The squash match for two is a generated copy of the game against the bot (tools/squash-duo/make.mjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const make = () => import(pathToFileURL(path.join(root, 'tools/squash-duo/make.mjs')).href);

test('the match for two is built from the game as it is now', async () => {
  const { moved, text } = (await make()).build();
  assert.deepEqual(moved, [], 'hero-projects.js changed these pieces: bring tools/squash-duo/make.mjs up to date');
  // Not assert.equal: it would print both files.
  assert.ok(text === read('assets/js/squash-duo.js'), 'run: node tools/squash-duo/make.mjs, and commit assets/js/squash-duo.js');
});

test('a game that lost a piece stops the build and names the piece', async () => {
  const { moved } = (await make()).build(read('assets/js/hero-projects.js').replace('live: true, ball: true, keyboard,', 'keyboard,'));
  assert.deepEqual(moved, ['found 0 of 1: live: true, ball: true, keyboard,']);
});

// A group whose marker was renamed in the game was left out of the match for two without a word.
test('a group of pieces whose marker is gone from the game stops the build and is named', async () => {
  const { build } = await make(), game = read('assets/js/hero-projects.js');
  for (const marker of ['g.whiff', "' TO BOT'", 'g.knock', 'g.flub', 'function feeding(', 'const voice = {', 'court-pick', 'let BODY = {']) {
    assert.ok(game.includes(marker), marker);
    assert.ok(build(game.split(marker).join('@')).moved.some(line => line.startsWith('no marker') && line.endsWith(': ' + marker)), marker);
  }
});

// The owner, 25 Dec 2026: "i need audio for player 1 or player 2 as well. player 1 has no reviews remaining. for hosted games".
test('every phrase the marker has about you or the bot is there for Player 1 and for Player 2, and "your rival" is gone', () => {
  const clips = fs.readdirSync(path.join(root, 'assets/audio/marker')).filter(file => file.endsWith('.mp3')), named = clips.filter(file => /you|bot/.test(file));
  // 40 phrases name the bot and 40 the player: the match for two can ask for any of them, as either number.
  assert.equal(named.length, 80);
  assert.deepEqual(named.flatMap(file => ['p1', 'p2'].map(who => file.replace(/you|bot/, who))).filter(file => !clips.includes(file)), []);
  assert.equal(clips.filter(file => /p[12]/.test(file)).length, 80);
  assert.deepEqual(clips.filter(file => file.includes('rival')), []);
  for (const file of ['left-p1-0.mp3', 'left-p2-0.mp3', 'ask-p1-stroke.mp3', 'startp1.mp3', 'f11-9mp2.mp3']) assert.ok(fs.statSync(path.join(root, 'assets/audio/marker', file)).size > 2000, file);
  assert.ok(!read('assets/js/hero-projects.js').includes('rival'));
});

// The guest's match is the host's turned round. The number is the player's, not the screen's.
test('the marker names the host Player 1 and the guest Player 2 on both screens, and the bot\'s game keeps its own words', () => {
  const text = read('tools/squash-duo/match.js'), cut = name => text.match(new RegExp('^  const ' + name + ' = .*;$', 'm'))[0];
  const names2 = new Function(cut('no2') + cut('names2') + 'return names2;')(), host = { duo: {} }, guest = { duo: { guest: true } };
  // The same rally from both sides: what is "you" on one screen is "bot" on the other.
  const turn = key => key.replace(/you|bot/, who => who === 'you' ? 'bot' : 'you');
  const keys = ['you', 'bot', 'startyou', 'servebot', 'leadyou', 'f11-9gbot', 'f12-10myou', 'ask-you-yes', 'ask-bot-stroke', 'you-upheld', 'bot-overruled', 'left-you-0', 'left-bot-2', 'notup', 'out', '10-8r', 'hand', 'yes-upheld'];
  assert.deepEqual(names2(host, keys), ['p1', 'p2', 'startp1', 'servep2', 'leadp1', 'f11-9gp2', 'f12-10mp1', 'ask-p1-yes', 'ask-p2-stroke', 'p1-upheld', 'p2-overruled', 'left-p1-0', 'left-p2-2', 'notup', 'out', '10-8r', 'hand', 'yes-upheld']);
  assert.deepEqual(names2(guest, keys.map(turn)), names2(host, keys));
  assert.deepEqual(names2({}, keys), keys);
  assert.ok(!/rival/.test(names2(host, keys) + names2(guest, keys)));
});

// A function of the built match, by its first line, run on its own with what it needs.
const piece = async (head, needs, result) => {
  const { text } = (await make()).build(), i = text.indexOf('\n  ' + head) + 1, j = text.indexOf('\n  }', i);
  assert.ok(i > 0 && j > 0 && text.indexOf('\n  ' + head, i) < 0, head);
  return new Function(...Object.keys(needs), text.slice(i, j) + '\n  }' + (head.startsWith('const') ? ';' : '') + '\nreturn ' + result + ';')(...Object.values(needs));
};
// 25 Dec 2026: the guest worked this out from data it is never sent, and its court went blank for good.
test('after a miss the guest is told whether a second swing is on, and never works it out', async () => {
  let asked = 0;
  const second = await piece('function second(g) {', { retry: () => ++asked && { p: [0, 0, 0], t: 2 }, rescue: () => false, BACK: 'Back wall', max: Math.max }, 'second');
  assert.deepEqual([second({ sent: true, again: 1, time: 1, whiff: {} }), second({ sent: true, again: 0, time: 1, whiff: {} }), asked], [1, 0, 0]);
  assert.ok(second({ time: 1, shot: {}, whiff: { back: 1.5, steady: true } }));
  assert.equal(asked, 1);
});

test('an error in one frame of a match for two is reported once, and the next frame is drawn', async () => {
  // The whole match parses: a name used twice would leave no court at all.
  new (require('node:vm').Script)((await make()).build().text);
  const thrown = [], c = { restore() {} }, text = (await make()).build().text, cut = name => text.match(new RegExp('^  const ' + name + ' = [\\s\\S]*?^  };$', 'm'))[0];
  const safe = new Function('c', 'setTimeout', cut('stumble') + cut('safe') + 'return safe;')(c, f => thrown.push(f));
  let n = 0, torn = 0;
  const draw = safe(() => { if (n++ < 2) throw new Error('bad'); return 'drawn'; }), s = { duo: { torn: () => torn++ } };
  assert.deepEqual([draw(s, 0), draw(s, 1), draw(s, 2)], [undefined, undefined, 'drawn']);
  assert.equal(torn, 2);
  assert.equal(thrown.length, 1);
  assert.throws(thrown[0], /bad/);
  assert.ok(text.includes('before: safe(held(() => {})), after: safe(held(paint)),') && text.includes('try { reach2(s, g, m, t); } catch (e) { stumble(s, e); }'));
});

test('E and an early O are for the stroke of the player who pressed them, and the guest’s E is heard', async () => {
  const { text } = (await make()).build();
  // The host's key used to cut off the stroke the guest was running to.
  assert.ok(text.includes('if (I.cut && !auto') && text.includes('g.cut = I.cut;') && text.includes("if (!back && key === 'e') I.cut = 1;"));
  assert.ok(text.match(/const KEYS = new Set\(\[\.\.\.'(\w+) '/)[1].includes('e'));
  // Volleys and strokes are counted by who struck, not by whether a bot did.
  assert.ok(text.includes('const by = +g.yours; g.volleys[by]') && text.includes('volleys: [1, 0, 3, 2]'));
  assert.ok(!/if \(s\.cut|g\.cut = s\.cut|if \(kept\) s\./.test(text));
});

test('a let refused reads from each player’s own side', async () => {
  const { text } = (await make()).build(), turn = text.match(/s\.refused : (s\.refused\.replace\(.*?'the bot was'\))/)[1], told = refused => new Function('s', 'return ' + turn)({ refused });
  for (const [mine, its] of [['No let ·|you were held up too briefly', 'No let ·|the bot was held up too briefly'], ['No let ·|you could not have reached it', 'No let ·|the bot could not have reached it']])
    assert.deepEqual([told(mine), told(its)], [its, mine]);
});

test('whether a late shot waits for the bounce goes by the key of the player who pressed it', async () => {
  const { text } = (await make()).build();
  assert.ok(text.includes('{ ...g, pick: I.next, wait: 0, see: 1 }') && !text.includes('pick: s.next'));
});

test('the guest is told of a dying ball, and gets the same advice as the host', async () => {
  const text = read('tools/squash-duo/match.js'), sent = text.match(/^      own: \[(.*)\],$/m)[1], got = text.match(/const \[(armed, .*)\] = m\.own;/)[1].split(', ');
  // Sent and read in the same order.
  assert.deepEqual(got, ['armed', 'on', 'only', 'snug', 'nope', 'wait', 'dying', 'again', 'cut', 'way', 'easy', 'may']);
  const all = sent.split(/, (?=\+|chase)/);
  assert.equal(all.length, got.length);
  assert.match(all[6], /g\.dying/);
  assert.match(all[7], /second\(g\)/);
  assert.match(all[8], /g\.cut/);
  assert.match(all[9], /escape\(g, true\)/);
  const cue = await piece('function cue(s, serving) {', { mine2: s => s.game, soon: () => false, slipped: () => null, early: () => false, BACK: 'Back wall', escape: g => { g.told = { say: g.way }; return g.way || ''; } }, 'cue');
  const shot = { name: 'Serve', floor: { t: 2 }, wall: { t: .4 } }, told = (way, on = true) => cue({ game: { points: 3, bot: 3, time: 1, shot, snug: 1, dying: way ? 1 : 0, way, glass: { f: shot, on } } });
  // The words of the advice reach the guest as they are, and come before the others.
  assert.deepEqual([told('Dying length · Boast it'), told('Too deep · O off the back wall'), told(0)], ['Dying length · Boast it', 'Too deep · O off the back wall', 'Tight · Let it bounce']);
  // 2.28: nothing is said before the ball's mark on the glass is up (the guest is sent `on`), so the line never shows a guess.
  assert.equal(told('Dying length · Boast it', false), '');
});

test('V on a point already reviewed says the same to the guest as to the host', async () => {
  const line = 'Nothing to review · This point has been reviewed', D = { rival: {}, claim: null };
  assert.ok(read('assets/js/hero-projects.js').includes("say(s, '" + line + "', true)"));
  const press = await piece('function rivalKey(s, key, down) {', { shotsByKey: {}, moot: () => 'moot' }, 'rivalKey'), g = { pause: 5, appeals: [1], reviewed: 1 };
  press({ duo: D, game: g }, 'v', true);
  assert.deepEqual(D.said, [line, true]);
  g.reviewed = 0;
  press({ duo: D, game: g }, 'v', true);
  assert.deepEqual(D.said, ['moot', true]);
});

test('the guest\'s J for the next game waits for the host\'s card, and an overturned last point takes it back', () => {
  const text = read('tools/squash-duo/lobby.js'), ends = text.slice(text.indexOf('  function common(line, ended) {'), text.indexOf('  /* ---------- the lobby'));
  let clock = 1000, started = 0;
  const later = [], { host, guest } = new Function('now', 'stats', 'RATE', 'min', 'max', 'setTimeout', ends + 'return { host, guest };')(() => clock, { lag: [] }, 30, Math.min, Math.max, f => later.push(f));
  const D = host({ send: () => true }), g = { over: true, card: 0 };
  D.s = { game: g, restart: () => started++ };
  D.api = { view: () => ({ fast: [], also: {}, slow: { id: 1 } }) };
  const press = i => D.hear({ keys: [[i, 'again', 1]] }), frame = () => { D.frame(clock); return started; };
  press(1);
  assert.equal(frame(), 0);
  g.card = clock;
  clock += 1000;
  assert.equal(frame(), 0);
  clock += 600;
  assert.equal(frame(), 1);
  assert.equal(frame(), 1);
  // Overturned on review: the game goes on, and its next end waits to be asked.
  g.card = 0;
  press(2);
  g.over = false;
  frame();
  Object.assign(g, { over: true, card: clock });
  clock += 5000;
  assert.equal(frame(), 1);
  // With the card up it starts at once, as before.
  press(3);
  assert.equal(started, 2);
  // The guest's side: the button says what it waits for, unless the next game has come.
  const G = guest({ send: () => true }), mine = { card: 1 }, button = { textContent: 'Rematch · J', removeAttribute() {} };
  G.s = { game: mine, again: button, status: {} };
  G.again();
  later.pop()();
  assert.equal(button.textContent, 'Waiting for the other player');
  button.textContent = 'Next game · J';
  G.again();
  G.s.game = {};
  later.pop()();
  assert.equal(button.textContent, 'Next game · J');
});

test('the relay of the match for two keeps its rules', () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(root, 'tools/squash-relay/test.mjs')], { encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
  assert.match(stdout, /all ok/);
});
