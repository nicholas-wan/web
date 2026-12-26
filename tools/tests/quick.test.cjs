const { test } = require('node:test');
const assert = require('node:assert/strict');
const { builtFile, canvasOnly, checkOptions, checkCoverage, resourceTable, ruleFor } = require('./browser/quick.cjs');

const selects = (source, pathname) => ruleFor(source, null, true).match(builtFile(pathname));

test('squash bundle inputs include the court even if the lazy script was never requested', () => {
  for (const [folder, names, bundle] of [
    ['assets/js/squash-replay/', ['camera.js', 'controls.js', 'evidence.js', 'film.js', 'match.js', 'paint.js', 'save.js'], 'squash-replay.js'],
    ['tools/squash-duo/', ['chat.js', 'lobby.js', 'match.js', 'make.mjs'], 'squash-duo.js']
  ]) {
    for (const name of names) {
      const rule = ruleFor(folder + name, null, true);
      assert.equal(rule.unused, 'all');
      assert.ok(rule.match(builtFile('/squash')), name);
      assert.ok(rule.match('/assets/js/' + bundle), name);
      assert.equal(rule.match('/travel.html'), false);
    }
  }
  for (const source of ['assets/js/squash-replay/renamed.js', 'tools/squash-duo/new.js',
    'tools/squash-relay/worker.js', 'tools/site/build.ps1']) assert.ok(ruleFor(source, null, true).all, source);
});

test('recordings keep stable resource IDs while adding and retiring photo folders', () => {
  const home = '/index.html', work = '/work.html', a = '/images/travel/a/', b = '/images/travel/b/';
  const first = resourceTable([work, home, a, home]);
  assert.deepEqual(first, [a, home, work]);
  const changed = resourceTable([b, work, home], first);
  assert.deepEqual(changed, [b, home, work]);
  assert.deepEqual(resourceTable([home, b, a, work], changed), [b, home, work, a]);
  assert.deepEqual(resourceTable([home, work], changed), [work, home]);
  assert.deepEqual(resourceTable([], first), []);
});

test('a canvas-only edit leaves both halves of the shared main script untouched', () => {
  const before = 'head\n/*Canvas*/\ndraw\n/*Canvas end*/\ntail';
  const after = before.replace('draw', 'move\ndraw');
  assert.ok(canvasOnly(before, after));
  assert.ok(canvasOnly(after, before));
  for (const changed of [before, after + '!', after.slice(1), after.replace('/*Canvas*/', ''), after + '/*Canvas*/', before + after]) {
    assert.equal(canvasOnly(before, changed), false, changed);
  }
  // Without a diff the same source could affect any page that loads main.
  assert.ok(selects('assets/js/main.js', '/assets/js/main.js'));
});

test('Travel builds theme cards, and the game also consumes the photo index', () => {
  for (const name of ['photo-tags', 'tag-vocabulary', 'explore-covers', 'explore-themes']) {
    const file = 'journals/' + name + '.json';
    assert.ok(selects(file, '/travel'), name);
    assert.equal(selects(file, '/travel_2025_japan'), false, name);
    assert.equal(selects(file, '/play/'), name !== 'explore-themes', name);
    assert.equal(selects(file, '/assets/data/photo-index.json'), name !== 'explore-themes', name);
  }
  assert.ok(selects('journals/manifest.json', '/travel_2025_japan'));
});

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

test('Travel shares the game contours and journal maps feed the photo deck', () => {
  const contours = 'assets/photo-detective/contours.svg';
  for (const page of ['/travel', '/play/', '/play/contours.svg']) assert.ok(selects(contours, page), page);
  assert.equal(selects(contours, '/work'), false);
  const map = 'journals/maps/travel_2025_japan.json';
  for (const page of ['/travel_2025_japan', '/assets/data/maps/travel_2025_japan.json', '/play/']) assert.ok(selects(map, page), page);
  for (const page of ['/travel', '/travel_2023_perth']) assert.equal(selects(map, page), false);
  for (const ext of ['css', 'js']) {
    const file = 'vendor/maplibre-gl/maplibre-gl.' + ext;
    assert.ok(selects(file, '/assets/' + file));
    assert.equal(selects(file, '/play/'), false);
  }
});

test('quick runs reject inherited CI groups, empty file lists and filtered recordings', () => {
  checkOptions(['--record'], []);
  checkOptions(['--files', 'house.html'], ['--list']);
  for (const args of [[], ['--record'], ['--files', 'house.html']]) {
    assert.throws(() => checkOptions(args, [], 'a'), /PW_SPLIT/);
  }
  assert.throws(() => checkOptions(['--files', '--dry'], []), /at least one/);
  assert.throws(() => checkOptions(['--record'], ['--grep', 'house']), /filters/);
  assert.throws(() => checkOptions(['--record', '--files', 'house.html'], []), /filters/);
});

test('quick never ignores a second file list or silently falls back on an invalid option', () => {
  const input = ['--files', '.\\house.html', '--dry', '--files', 'assets/js/../css/projects.css'];
  assert.deepEqual(checkOptions(input, []), { dry: true, files: ['house.html', 'assets/css/projects.css'] });
  assert.deepEqual(checkOptions(['--base', 'HEAD~1'], []), { base: 'HEAD~1' });
  for (const args of [['--file', 'house.html'], ['--files', ''], ['--base'], ['--base', 'HEAD', '--files', 'work.html'], ['--base', 'HEAD', '--base', 'other']]) {
    assert.throws(() => checkOptions(args, []), /quick argument|file name|--base/);
  }
});

test('a recording must cover every Chromium test, even within a partially recorded file', () => {
  const specs = { 'home.spec.cjs': 'hash' };
  const loads = { 'home.spec.cjs › phone': new Set(['/index.html']) };
  const stats = { expected: 1, skipped: 0, flaky: 0, unexpected: 0 };
  checkCoverage(specs, loads, stats);
  for (const change of [{ expected: 2 }, { skipped: 1 }, { flaky: 1 }]) {
    assert.throws(() => checkCoverage(specs, loads, { ...stats, ...change }), /Incomplete recording/);
  }
  assert.throws(() => checkCoverage({ ...specs, 'lost.spec.cjs': 'hash' }, loads, stats), /lost.spec.cjs/);
});
