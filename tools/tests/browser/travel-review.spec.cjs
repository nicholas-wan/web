const { test, expect } = require('./fixtures.cjs');

// Three width loops in this file share one page per test (23 Dec 2026). Each test
// used to open a page per width, and opening it cost more than the checks.
// Recent searches still loads the page afresh for every width.
test('recent searches and Clear are usable after clearing the field at 390, 844 and 1366', async ({ page }) => {
  // Runs on every load, so each width starts with the one recent search again.
  await page.addInitScript(() => localStorage.setItem('photo-search-recent', JSON.stringify(['Kyoto'])));
  for (const width of [390, 844, 1366]) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/travel?q=Kyoto');
    await expect(page.locator('.photo-hit').first()).toBeVisible();
    await page.locator('.photo-search__clear').click();
    const examples = page.locator('.photo-search__example');
    await expect(examples).toBeVisible({ visible: width <= 736 });
    await page.locator('.photo-search__chips--recent [data-tag]').click();
    await expect(page.locator('.photo-hit').first()).toBeVisible();
    await page.locator('.photo-search__clear').click();
    await page.locator('[data-forget]').click();
    await expect(page.locator('.photo-search__chips--recent')).toHaveCount(0);
    await expect(examples).toBeVisible();
  });
});

// Kept as a page per width: the postcards must still be loading when the page jumps to the map,
// and a second visit in the same page would find them in the cache.
for (const width of [737, 844, 980]) {
  test('map jump reserves the photo rows after search at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 390 });
    await page.goto('/travel?q=Kyoto');
    await expect(page.locator('.photo-hit').first()).toBeVisible();
    await page.locator('[data-portal="map"]').click();
    const heading = page.locator('.photo-explore__map-heading');
    await expect(heading).toBeInViewport();
    const cards = page.locator('.photo-explore__card');
    await expect(cards).toHaveCount(4);
    await cards.evaluateAll(els => Promise.all(els.map(el => {
      const img = el.querySelector('img');
      img.loading = 'eager';
      return img.decode();
    })));
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      expect(box.width / box.height).toBeCloseTo(1.6, 1);
    }
    await expect(heading).toBeInViewport();
    await expect(page.locator('.travel-map__viewport')).toBeInViewport();
  });
}

test('subject searches separate contextual photos and reset related results on query changes', async ({ page }) => {
  await page.goto('/travel?q=mount+fuji');
  await expect(page.locator('.photo-hit')).toHaveCount(4);
  await expect(page.locator('.photo-hit').first()).toContainText('Fujiyoshida');
  expect((await page.locator('.photo-hit').allTextContents()).join(' ')).not.toContain('Tokyo');
  await expect(page.locator('.photo-hit[href*="kawaguchi1"]')).toHaveCount(0);
  await page.getByRole('button', { name: /Show related photos/ }).click();
  await expect(page.getByRole('heading', { name: 'Related photos', exact: true })).toBeVisible();
  await expect(page.locator('.photo-hit').nth(4)).toBeFocused();
  await page.getByRole('searchbox').fill('red panda');
  await expect(page.getByRole('button', { name: /Show related photos/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Related photos', exact: true })).toHaveCount(0);
});

test('empty searches offer concrete populated subjects without counts', async ({ page }) => {
  await page.goto('/travel?q=zzzzunfindable');
  const empty = page.locator('.photo-results__empty');
  await expect(empty).toBeVisible();
  await expect(empty.locator('[data-tag]')).toHaveCount(6);
  await expect(empty.locator('[data-tag] span')).toHaveCount(0);
  await empty.locator('[data-tag="cat"]').click();
  await expect(page.locator('.photo-hit').first()).toBeVisible();
});

// Each width ends on the illustrations it began with, so the next one starts as a fresh page would.
test('journal photos and illustrations occupy identical frames at 844, 1024, 1366 and 1920px', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 900 });
  await page.goto('/travel');
  await page.evaluate(() => document.fonts.ready);
  const toggle = page.locator('.travel-archive-heading .journal-show-all');
  const photos = page.locator('.journal-chronology .journal-cover.is-ready');
  const measure = () => page.locator('.journal-chronology .chronology-name, .photo-explore').evaluateAll(els =>
    els.map(el => el.getBoundingClientRect().toJSON()));
  for (const width of [844, 1024, 1366, 1920]) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height: 900 });
    const original = await measure();
    expect(original).toHaveLength(11);
    await expect(toggle).toHaveAccessibleName('Show photo grid');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveAccessibleName('Show illustrations');
    await expect(photos).toHaveCount(10);
    await expect(photos.first()).toHaveCSS('opacity', '1');
    expect(await measure()).toEqual(original);
    expect(await photos.evaluateAll(images => images.every(image => {
      const scene = image.closest('.authored-scene');
      const cover = image.getBoundingClientRect();
      const art = scene.querySelector('svg').getBoundingClientRect();
      return cover.width > 0 && cover.height > 0 && ['x', 'y', 'width', 'height'].every(key => Math.abs(cover[key] - art[key]) < 1);
    }))).toBe(true);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(photos.first()).toHaveCSS('opacity', '0');
    expect(await measure()).toEqual(original);
  });
});

test('both photo switches cascade from the toggle across whole frames at 844, 950 and 1366px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 844, height: 850 });
  await page.goto('/travel');
  const photos = page.locator('.journal-cover.is-ready');
  await expect(photos).toHaveCount(10);
  for (const [width, first, last] of [[844, 1, 8], [950, 2, 7], [1366, 4, 5]]) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height: 850 });
    for (const open of [true, false]) {
      const frames = await photos.evaluateAll(images => {
        document.querySelector('.journal-show-all').click();
        return images.map(cover => {
          const { effect } = cover.getAnimations()[0];
          const { delay, duration } = effect.getTiming();
          const keys = effect.getKeyframes();
          const rect = cover.getBoundingClientRect();
          return { delay, duration, x: rect.x, y: rect.y, opacity: keys.map(k => Number(k.opacity)),
            fixed: keys.every(k => !k.maskImage && !k.transform) };
        });
      });
      expect(frames[first].delay).toBe(0);
      expect(frames[last].delay).toBeGreaterThan(180);
      for (const frame of frames) {
        expect(frame.delay + frame.duration).toBeLessThan(450);
        expect(frame.fixed).toBe(true);
        expect(frame.opacity).toEqual(open ? [0, 1] : [1, 0]);
        for (const other of frames) {
          if (other.y === frame.y && other.x > frame.x) expect(other.delay).toBeLessThan(frame.delay);
          if (other.x === frame.x && other.y > frame.y) expect(other.delay).toBeGreaterThan(frame.delay);
        }
      }
      // The timings are checked above. End the fades here; waiting them out took up to 0.85 s a switch.
      await photos.evaluateAll(es => es.forEach(e => e.getAnimations().forEach(a => a.finish())));
      await expect.poll(() => photos.evaluateAll(es => es.every(e => !e.getAnimations().length))).toBe(true);
      await expect(photos.nth(last)).toHaveCSS('opacity', open ? '1' : '0');
    }
  });
});

test('reversing a cascade preserves the visible blend and reduced motion skips the wave', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.goto('/travel');
  const photos = page.locator('.journal-cover.is-ready');
  await expect(photos).toHaveCount(10);
  const toggle = page.locator('.journal-show-all');
  const result = await photos.evaluateAll(images => {
    const button = document.querySelector('.journal-show-all');
    const sample = () => images.map(img => Number(getComputedStyle(img).opacity));
    button.click();
    images.forEach(img => {
      const animation = img.getAnimations()[0];
      animation.pause();
      animation.currentTime = 155;
    });
    const before = sample();
    button.click();
    return { before, after: sample() };
  });
  expect(result.before.some(o => o > .1 && o < .9)).toBe(true);
  result.after.forEach((o, i) => expect(o).toBeCloseTo(result.before[i], 3));
  await photos.evaluateAll(es => es.forEach(e => e.getAnimations().forEach(a => a.finish())));
  const settled = opacity => photos.evaluateAll((es, opacity) =>
    es.length === 10 && es.every(e => !e.getAnimations().length && getComputedStyle(e).opacity === opacity), opacity);
  await expect.poll(() => settled('0')).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toggle.click();
  expect(await settled('1')).toBe(true);
});

test('a late cover keeps the illustration until decoded and a failed one leaves it intact', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/red-panda-family-480.*', async route => { await pending; await route.continue(); });
  await page.route('**/pearl-river-view-480.*', route => route.abort());
  await page.goto('/travel', { waitUntil: 'domcontentloaded' });
  const scenes = page.locator('.journal-chronology .authored-scene');
  try {
    await page.locator('.journal-show-all').click();
    await expect(scenes.nth(2).locator('.journal-cover.is-ready')).toHaveCSS('opacity', '1');
    await expect(scenes.first().locator('.journal-cover')).toHaveCSS('opacity', '0');
    await expect(scenes.nth(1).locator('.journal-cover')).toHaveCount(0);
    for (const i of [0, 1]) await expect(scenes.nth(i).locator('svg')).toBeVisible();
  } finally { release(); }
  await expect(scenes.first().locator('.journal-cover')).toHaveCSS('opacity', '1');
});

test('the phone opening reaches the first trip title and links directly to photo topics', async ({ page }) => {
  // The fake clock keeps real time; it is only there to bring the history write forward below.
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel');
  await page.evaluate(() => document.fonts.ready);
  const browse = page.locator('.photo-search__browse');
  const firstTrip = page.locator('.mobile-journal-row h2').first();
  await expect(firstTrip).toBeInViewport({ ratio: 0.95 });
  await browse.click();
  await expect(page).toHaveURL(/#photo-explore-title$/);
  await expect(page.getByRole('heading', { name: 'Browse photos' })).toBeInViewport();

  await page.getByRole('searchbox').fill('Kyoto');
  await expect(page.locator('.photo-hit').first()).toBeVisible();
  await expect(browse).toBeHidden();
  // A quick clear can beat the delayed history write. Exercise the saved state every time.
  // photo-search.js writes it a second after the results show; jump that second.
  await page.clock.runFor(1000);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('photo-search-recent') || '[]'))).toContain('Kyoto');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(browse).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(browse).toBeVisible();
  await page.getByRole('searchbox').focus();
  await expect(page.locator('#photo-search-example')).toBeHidden();
  await page.getByRole('button', { name: 'Clear recent searches' }).click();
  await expect(page.locator('#photo-search-example')).toBeVisible();
});

for (const width of [390, 1366]) {
  test('year picker jumps to the matching visible journal at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/travel');
    await page.locator('.journal-years').selectOption({ label: '2019' });
    const journal = page.locator('.chronology-trip[data-start^="2019"]:visible').first();
    await expect(journal).toBeInViewport();
    await expect(journal).toBeFocused();
  });
}

const tower = '/travel_2025_japan#photo=2025_japan/day6_osaka_kyoto/kyoto1';

test('a tagged caption opens Maps and copies only the Japanese name', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.copied = text; } }
  }));
  await page.goto(tower);
  const maps = page.locator('.place-pin');
  await expect(maps).toBeVisible();
  const url = new URL(await maps.getAttribute('href'));
  expect(url.origin).toBe('https://www.google.com');
  expect(url.searchParams.get('query')).toContain('ニデック京都タワー 京都市');
  const copy = page.getByRole('button', { name: /Copy Japanese name/ });
  await copy.click();
  expect(await page.evaluate(() => window.copied)).toBe('ニデック京都タワー');
  await expect(page.locator('.lightbox__context')).toHaveText('Japanese name copied');
  await copy.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.lightbox__close')).toBeFocused();
  await expect(page.locator('.place-pair [lang=ja]')).toHaveText('アルアホテル京都');
  await expect(page.locator('.lightbox__context')).not.toHaveText('Japanese name copied');
});

test('a denied clipboard still lets the visitor select the place name', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto(tower);
  const dialog = page.waitForEvent('dialog');
  const click = page.locator('.name-copy').click();
  const prompt = await dialog;
  expect(prompt.defaultValue()).toBe('ニデック京都タワー');
  await prompt.dismiss();
  await click;
  await expect(page.locator('.name-copy')).toHaveText('Copy name');
});
