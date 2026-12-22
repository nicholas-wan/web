// Deterministic download/decode ordering checks for the production lightbox (gallery-viewer.js since 18 Dec 2026).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../assets/js/gallery-viewer.js'), 'utf8');
// The suites run slices of gallery-viewer.js between two declarations. A renamed or reordered
// declaration used to give indexOf -1 and silently run the wrong code (26 Nov 2026).
function between(from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start + 1);
  assert.ok(start >= 0, `gallery-viewer.js no longer declares "${from.trim()}"`);
  assert.ok(end > start, `gallery-viewer.js no longer declares "${to.trim()}" after "${from.trim()}"`);
  return source.slice(start, end);
}
const retry = between('  var retryHouseImage =', '  if (count) viewerImage.onerror');
const code = retry + between('  var responsiveCandidate =', '  var lightboxSource =') +
  between('  var fittedImages =', '  var clamp =');

function setup() {
  const requests = [];
  const timers = new Map();
  let timer = 0;
  class Image {
    set src(url) { this.url = url; requests.push(this); }
    get src() { return this.url; }
    removeAttribute() { this.cancelled = true; this.url = ''; }
    decode() { return new Promise((resolve, reject) => { this.decoded = resolve; this.decodeFailed = reject; }); }
  }
  const media = Array.from({ length: 8 }, (_, i) => ({ tagName: 'IMG', getAttribute: key => ({
    src: `${i}-1600.jpg`, srcset: `${i}-480.jpg 480w, ${i}-800.jpg 800w, ${i}-1600.jpg 1600w`, width: '1600', height: '1200'
  })[key] }));
  const state = vm.createContext({ Image, Promise, window: { devicePixelRatio: 2,
    setTimeout: fn => { timers.set(++timer, fn); return timer; }, clearTimeout: id => timers.delete(id)
  }, viewport: { clientWidth: 390, clientHeight: 650 }, galleryMedia: media, current: 1,
  currentSource: media[1], currentIsVideo: false, isResidence: false, isBook: false, count: null, travel: true, zoomLevel: 1, navigationDirection: 1,
  imageRequest: 0, upgradeTimer: undefined, overlay: { classList: { contains: () => true } }, viewerImage: { src: 'thumbnail' }
  });
  vm.runInContext(code, state);
  return { state, media, requests, timers, runTimers() {
    for (const [id, fn] of [...timers]) { timers.delete(id); fn(); }
  }, async finish(url, failure = false) {
    const image = requests.findLast(image => image.src === url);
    assert.ok(image, `Expected request for ${url}`);
    image.onload();
    assert.equal(state.findFitted(url).ready, false, 'download alone must not mark the image ready');
    if (failure) image.decodeFailed(new Error('decode failed'));
    else image.decoded();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  } };
}

test('House fits the turned axis once, without downshifting a loaded photo or rotating neighbours', () => {
  const { state: s, media } = setup();
  s.isResidence = true;
  s.count = {};
  s.viewport.clientWidth = 375;
  s.viewport.clientHeight = 712;
  s.window.devicePixelRatio = 3;
  for (const format of ['avif', 'webp']) {
    const m = media[1];
    m.getAttribute = key => ({ width: '3360', height: '2240', src: 'bed-3360.' + format,
      srcset: [800, 1149, 1680, 2304, 3360].map(w => `bed-${w}.${format} ${w}w`).join(', ') })[key];
    m.currentSrc = 'https://example.org/bed-1149.' + format;
    s.rotation = 0;
    assert.equal(s.fittedSource(m), 'bed-1149.' + format);
    s.rotation = 90;
    assert.equal(s.fittedSource(m), 'bed-1680.' + format);
    m.currentSrc = 'https://example.org/bed-2304.' + format;
    assert.equal(s.fittedSource(m), 'bed-2304.' + format);
    s.window.devicePixelRatio = 2;
    assert.equal(s.fittedSource(media[0]), '0-800.jpg');
    s.window.devicePixelRatio = 3;
  }
});

test('Pre-wedding fits its picture AVIFs, or the image files once its cover has fallen back', () => {
  const { state: s, media } = setup();
  s.isBook = true;
  s.count = {};
  s.rotation = 0;
  s.window.devicePixelRatio = 3;
  const m = media[1];
  m.parentNode = { querySelector: () => ({ getAttribute: () => 'p-480.avif 480w, p-800.avif 800w, p-1200.avif 1200w, p-1600.avif 1600w' }) };
  m.currentSrc = 'https://example.org/p-800.avif';
  media[0].currentSrc = 'https://example.org/cover-800.avif';
  assert.equal(s.fittedSource(m), 'p-1200.avif');
  assert.equal(s.responsiveCandidate(m, Infinity), 'p-1600.avif');
  media[0].currentSrc = 'https://example.org/cover-min.jpg';
  assert.equal(s.fittedSource(m), '1-1600.jpg');
  const image = { src: 'https://example.org/p-1200.avif' };
  assert.equal(s.retryHouseImage(image), true);
  assert.equal(image.src, 'https://example.org/p-min.jpg');
  assert.equal(s.retryHouseImage(image), false);
});

test('reuse requests, promote current-image priority, and cap retained images at five', async () => {
  const { state: s, media, requests } = setup();
  const entry = s.prepareFitted(media[0], 'low');
  assert.equal(s.prepareFitted(media[0], 'high'), entry);
  assert.equal(requests.length, 1);
  assert.equal(entry.image.fetchPriority, 'high');
  for (let i = 1; i < 8; i++) s.prepareFitted(media[i], 'low');
  assert.equal(s.fittedImages.length, 5);
  assert.equal(await entry.promise, null);
  assert.equal(requests[0].cancelled, true);
});

test('cold journal fallback starts with a small preview instead of the viewing-size download', () => {
  const t = setup(), s = t.state;
  vm.runInContext(between('  var lightboxSource =', '  var warmNeighbours ='), s);
  s.isJournal = true;
  assert.equal(s.lightboxSource(t.media[0]), '0-480.jpg');
  t.media[0].currentSrc = 'already-loaded.jpg';
  assert.equal(s.lightboxSource(t.media[0]), 'already-loaded.jpg');
  delete t.media[0].currentSrc;
  s.isJournal = false;
  assert.equal(s.lightboxSource(t.media[0]), '0-800.jpg');
});

test('cold image starts immediately with its next neighbour, retaining the thumbnail until decoded', async () => {
  const t = setup(), s = t.state;
  s.fitUpgrade();
  assert.equal(t.timers.size, 0, 'a cold current image must not wait behind a timer');
  assert.deepEqual(t.requests.map(i => i.src), ['1-800.jpg', '2-800.jpg']);
  assert.equal(s.viewerImage.src, 'thumbnail');
  assert.equal(t.requests[0].fetchPriority, 'high');
  await t.finish('1-800.jpg');
  assert.equal(s.viewerImage.src, '1-800.jpg');
  assert.deepEqual(t.requests.map(i => i.src), ['1-800.jpg', '2-800.jpg', '3-800.jpg', '0-800.jpg']);
  assert.ok(t.requests.slice(1).every(i => i.fetchPriority === 'low'));
});

test('prepared photo bypasses the timer and follows reverse navigation', async () => {
  const t = setup(), s = t.state;
  s.prepareFitted(t.media[1], 'low');
  await t.finish('1-800.jpg');
  s.navigationDirection = -1;
  s.fitUpgrade();
  assert.equal(t.timers.size, 0);
  assert.equal(s.viewerImage.src, '1-800.jpg');
  assert.deepEqual(t.requests.map(i => i.src), ['1-800.jpg', '0-800.jpg', '7-800.jpg', '2-800.jpg']);
});

test('out-of-order loads cannot replace a newer photo or start stale prefetches', async () => {
  const t = setup(), s = t.state;
  s.fitUpgrade(); t.runTimers();
  s.current = 4; s.currentSource = t.media[4]; s.fitUpgrade(); t.runTimers();
  await t.finish('1-800.jpg');
  assert.equal(s.viewerImage.src, 'thumbnail');
  assert.equal(t.requests.length, 4, 'stale completion must not enqueue more neighbours');
  await t.finish('4-800.jpg');
  assert.equal(s.viewerImage.src, '4-800.jpg');
});

test('an in-flight neighbour becomes high priority without a second request or delay', async () => {
  const t = setup(), s = t.state;
  const pending = s.prepareFitted(t.media[1], 'low');
  s.fitUpgrade();
  assert.equal(t.timers.size, 0);
  assert.equal(t.requests.filter(i => i.src === '1-800.jpg').length, 1);
  assert.equal(pending.image.fetchPriority, 'high');
  assert.equal(s.viewerImage.src, 'thumbnail');
  await t.finish('1-800.jpg');
  assert.equal(s.viewerImage.src, '1-800.jpg');
});

test('rapid navigation demotes the previous current request, including direction reversal', () => {
  const t = setup(), s = t.state;
  s.fitUpgrade();
  const first = t.requests[0];
  s.current = 2; s.currentSource = t.media[2]; s.fitUpgrade();
  assert.equal(first.fetchPriority, 'low');
  assert.equal(s.findFitted('2-800.jpg').image.fetchPriority, 'high');
  s.current = 1; s.currentSource = t.media[1]; s.navigationDirection = -1; s.fitUpgrade();
  assert.equal(first.fetchPriority, 'high');
  assert.equal(s.findFitted('2-800.jpg').image.fetchPriority, 'low');
  assert.equal(t.requests.filter(i => i.src === '1-800.jpg').length, 1);
});

test('zoom returning to fit cancels its original and rejects a late decode; failures can retry', async () => {
  const requests = [];
  class Image {
    removeAttribute() { this.cancelled = true; }
    decode() { requests.push(this); return new Promise((resolve, reject) => { this.finish = resolve; this.fail = reject; }); }
  }
  const s = vm.createContext({ Image, stills: {}, currentSource: { src: 'original' }, viewerImage: { src: 'preview' },
    zoomLevel: 1, imageRequest: 0, isJournal: true, isResidence: false, isBook: false, count: null, clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)),
    fitUpgrade() {}, renderMediaTransform() {} });
  vm.runInContext(retry + between('  var zoomImage =', '  var resetMediaTransform =') +
    between('  var setZoom =', '  var toggleLandscapeView ='), s);
  s.setZoom(2);
  s.setZoom(2.5);
  assert.equal(requests.length, 1, 'pinching must reuse the original request');
  assert.equal(s.viewerImage.src, 'preview');
  s.setZoom(1);
  assert.equal(requests[0].cancelled, true);
  requests[0].finish(); await Promise.resolve();
  assert.equal(s.viewerImage.src, 'preview');
  s.setZoom(2);
  requests[1].fail(new Error('offline')); await Promise.resolve();
  assert.equal(s.viewerImage.src, 'preview');
  s.setZoom(2.5);
  requests[2].finish(); await Promise.resolve();
  assert.equal(s.viewerImage.src, 'original');
  s.setZoom(1);
  s.isResidence = true;
  s.count = {};
  s.currentSource = s.shownPhoto = { src: 'bed.avif' };
  s.setZoom(2);
  requests[3].fail(new Error('AVIF failed')); await Promise.resolve();
  assert.equal(requests[4].src, 'bed.webp');
  assert.equal(s.viewerImage.src, 'original');
  requests[4].fail(new Error('WebP failed')); await Promise.resolve();
  assert.equal(requests.length, 5, 'retry a failed AVIF only once');
});

test('zoom and close invalidate pending display upgrades', async () => {
  const t = setup(), s = t.state;
  s.fitUpgrade(); t.runTimers();
  s.zoomLevel = 2; s.imageRequest++; s.viewerImage.src = 'original';
  await t.finish('1-800.jpg');
  assert.equal(s.viewerImage.src, 'original');
  assert.equal(t.requests.length, 2);
  s.zoomLevel = 1; s.current = 2; s.currentSource = t.media[2];
  s.fitUpgrade(); t.runTimers();
  s.imageRequest++; s.clearFittedImages();
  await Promise.resolve();
  assert.equal(s.fittedImages.length, 0);
  assert.ok(t.requests.every(i => i.cancelled));
  assert.equal(s.viewerImage.src, 'original');
});

test('decode errors preserve the fallback and allow a later retry', async () => {
  const t = setup(), s = t.state;
  s.fitUpgrade(); t.runTimers();
  await t.finish('1-800.jpg', true);
  assert.equal(s.viewerImage.src, 'thumbnail');
  assert.equal(s.findFitted('1-800.jpg'), undefined);
  s.prepareFitted(t.media[1], 'high');
  assert.equal(t.requests.filter(i => i.src === '1-800.jpg').length, 1);
});

test('video neighbour prefetch never downloads video sources', () => {
  const t = setup(), s = t.state;
  t.media[2].tagName = 'VIDEO'; s.currentIsVideo = true;
  s.fitUpgrade(); t.runTimers();
  assert.deepEqual(t.requests.map(i => i.src), ['3-800.jpg', '0-800.jpg']);
});

test('a fast swipe can show the next decoded image before the old current image finishes', async () => {
  const t = setup(), s = t.state;
  s.fitUpgrade();
  await t.finish('2-800.jpg');
  assert.equal(s.viewerImage.src, 'thumbnail');
  s.current = 2; s.currentSource = t.media[2];
  s.fitUpgrade();
  assert.equal(s.viewerImage.src, '2-800.jpg');
  assert.equal(t.requests.filter(i => i.src === '2-800.jpg').length, 1);
  await t.finish('1-800.jpg');
  assert.equal(s.viewerImage.src, '2-800.jpg');
  assert.ok(s.fittedImages.length <= 5);
});

test('journals reuse sufficient loaded sources, and House defers a second neighbour with a ready preview', async () => {
  const t = setup(), { state: s, media } = t;
  media[1].currentSrc = 'https://example.org/1-1600.jpg';
  assert.equal(s.fittedSource(media[1]), '1-800.jpg');
  media[1].naturalWidth = 1600;
  assert.equal(s.fittedSource(media[1]), '1-1600.jpg');
  s.isResidence = true;
  s.count = {};
  s.travel = false;
  s.rotation = 0;
  media[3].naturalWidth = 480;
  s.fitUpgrade();
  await t.finish('1-1600.jpg');
  assert.ok(s.findFitted('2-800.jpg'));
  assert.equal(s.findFitted('3-800.jpg'), undefined);
});
