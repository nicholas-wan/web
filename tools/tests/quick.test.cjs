const { test } = require('node:test');
const assert = require('node:assert/strict');
const { builtFile, checkRecording, ruleFor } = require('./browser/quick.cjs');

const selects = (source, pathname) => ruleFor(source, null, true).match(builtFile(pathname));

test('inline transitions cover the albums even though they omit main.js', () => {
  const source = 'assets/js/page-transitions.js';
  for (const page of ['/', '/house', '/prewed', '/travel_2025_japan', '/404.html']) {
    assert.ok(selects(source, page), page);
  }
  assert.equal(selects(source, '/play/'), false);
});

test('the game bundle selects only play, and shared projection, map and deck changes include play', () => {
  for (const source of ['assets/photo-detective/game.css', 'assets/photo-detective/rounds.js']) {
    assert.ok(selects(source, '/play/'));
    assert.equal(selects(source, '/work'), false);
  }
  for (const source of ['assets/js/travel-map.js', 'images/travel/world-map.svg', 'journals/travel_2025_japan.html']) {
    assert.ok(selects(source, '/play/'), source);
  }
  assert.ok(selects('assets/js/travel-map.js', '/assets/js/travel-map.js'));
  assert.ok(selects('journals/travel_2025_japan.html', '/travel'));
  assert.equal(selects('journals/travel_2025_japan.html', '/travel_2023_perth'), false);
});

test('both image source trees match the same published folder and only that folder', () => {
  for (const root of ['images', 'images-webp']) {
    const source = root + '/travel/day1/view.webp';
    assert.ok(selects(source, '/images/travel/day1/view-480.webp'));
    assert.ok(selects(source, '/play/'));
    assert.equal(selects(source, '/images/travel/day10/view-480.webp'), false);
  }
  assert.equal(selects('images/prewed/0053-800.avif', '/play/'), false);
});

test('a partial or filtered run cannot replace the full resource map', () => {
  checkRecording(['--record'], []);
  assert.throws(() => checkRecording(['--record'], [], 'a'), /PW_SPLIT/);
  assert.throws(() => checkRecording(['--record'], ['--grep', 'house']), /filters/);
  assert.throws(() => checkRecording(['--record', '--files', 'house.html'], []), /filters/);
});
