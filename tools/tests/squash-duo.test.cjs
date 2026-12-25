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

test('every phrase the marker has about the bot is there for a rival, and the game against the bot names none of those', () => {
  const clips = fs.readdirSync(path.join(root, 'assets/audio/marker')).filter(file => file.endsWith('.mp3')), bot = clips.filter(file => file.includes('bot'));
  assert.ok(bot.length > 30);
  assert.deepEqual(bot.map(file => file.replace('bot', 'rival')).filter(file => !clips.includes(file)), []);
  assert.ok(!read('assets/js/hero-projects.js').includes('rival'));
});

test('the relay of the match for two keeps its rules', () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(root, 'tools/squash-relay/test.mjs')], { encoding: 'utf8' });
  assert.equal(status, 0, stdout + stderr);
  assert.match(stdout, /all ok/);
});
