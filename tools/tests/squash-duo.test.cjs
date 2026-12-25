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

test('the relay of the match for two keeps its rules', () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(root, 'tools/squash-relay/test.mjs')], { encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
  assert.match(stdout, /all ok/);
});
