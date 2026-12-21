const { test, expect } = require('@playwright/test');

// House shares the viewer with journals, but it has its own mast, Index and
// image sets. Exercise the built page with real touch activation.
async function touchPage(browser, baseURL, width, height, density = 2) {
  return browser.newPage({ baseURL, viewport: { width, height }, deviceScaleFactor: density,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
}
const loaded = image => image.evaluate(img => img.complete && img.naturalWidth > 0 && img.currentSrc);
const readingY = page => page.evaluate(() => scrollY);

test('dismissing the menu and tapping the solid bar never activate the photograph beneath', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 390, 844);
  try {
    await page.goto('/house#frame-2');
    const menu = page.locator('.toggle');
    await expect(page.locator('#frame-2')).toBeInViewport();
    const y = await readingY(page);
    await menu.tap();
    await expect(page.locator('.menu-shade')).toBeVisible();
    await page.touchscreen.tap(200, 505);
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(await readingY(page)).toBe(y);
    await page.evaluate(() => scrollBy(0, 132));
    await page.touchscreen.tap(250, 30);
    await expect(page.locator('.lightbox.is-visible')).toHaveCount(0);
    await page.touchscreen.tap(200, 240);
    await expect(page.locator('.lightbox')).toBeVisible();
  } finally { await page.close(); }
});

test('all compact menu links fit, including Contact, across both sides of the gallery breakpoint', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 568, 320);
  try {
    await page.goto('/house');
    await page.locator('.toggle').tap();
    for (const [width, height] of [[568, 320], [667, 375], [736, 414], [737, 414], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.locator('#sections a').evaluateAll(links => links.filter(link => {
        const r = link.getBoundingClientRect();
        return r.bottom <= innerHeight && r.height >= 44 && document.elementFromPoint(r.x + 20, r.y + 20) === link;
      }).length)).toBe(6);
      expect(await page.locator('.intro').evaluate(e => e.getBoundingClientRect().bottom)).toBeLessThan(height);
      const tops = await page.locator('.arrival .brick').evaluateAll(items => items.map(e => e.getBoundingClientRect().top));
      expect(new Set(tops).size).toBe(1);
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('.toggle')).toHaveAttribute('aria-expanded', 'false');
  } finally { await page.close(); }
});

test('a sideways phone has a centered viewer with both rails outside the photo', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 844, 390, 3);
  try {
    await page.goto('/house#frame-7');
    await page.locator('#frame-7 .content').tap();
    const image = page.locator('img.lightbox__image');
    await expect.poll(() => loaded(image)).toMatch(/residence-7-/);
    for (const [width, height] of [[844, 390], [737, 414], [736, 414], [568, 320]]) {
      await page.setViewportSize({ width, height });
      const box = await image.boundingBox();
      expect(Math.abs(box.x * 2 + box.width - width)).toBeLessThan(4);
      expect(box.width).toBeGreaterThan(height * 1.3);
      for (const name of ['tools', 'close', 'previous', 'next']) {
        const r = await page.locator('.lightbox__' + name).boundingBox();
        expect(r.x + r.width <= box.x || r.x >= box.x + box.width).toBe(true);
      }
    }
  } finally { await page.close(); }
});

test('the phone story follows the rooms and a rotated bed uses the larger fit before zoom', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 390, 844, 3);
  try {
    await page.goto('/house');
    const boxes = await page.evaluate(() => ['#frame-2', '.first p:first-child', '#frame-12',
      '#living-room .prose', '.first p:last-child', '#frame-18'].map(s => {
      const { top, bottom } = document.querySelector(s).getBoundingClientRect();
      return { top, bottom };
    }));
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].top - boxes[i - 1].bottom).toBeGreaterThanOrEqual(0);
      expect(boxes[i].top - boxes[i - 1].bottom).toBeLessThan(85);
    }
    await page.locator('#frame-21 .content').tap();
    await page.locator('.lightbox__rotate').tap();
    const image = page.locator('img.lightbox__image');
    await expect.poll(() => loaded(image)).toMatch(/residence-21-1680\.avif$/);
    await page.locator('.lightbox__zoom-in').tap();
    const full = await page.locator('#frame-21 img').getAttribute('src');
    await expect.poll(() => loaded(image)).toContain(full);
  } finally { await page.close(); }
});

test('desktop Index selects the actual frame and first close keeps the new reading position', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/house#frame-6');
  for (const frame of [6, 7, 21]) {
    if (frame !== 6) {
      await page.locator('.index-link').click();
      await page.locator('.minis a[href="#frame-' + frame + '"]').click();
    }
    const selected = page.locator('#frame-' + frame + '.selected .content');
    await expect(selected).toHaveCSS('outline-width', '2px');
    await expect(selected).toBeInViewport();
    await expect(page.locator('.brick.selected')).toHaveCount(1);
  }
  await page.locator('#frame-2').evaluate(e => scrollBy(0, e.getBoundingClientRect().top - 85));
  await expect(page.locator('.brick.selected')).toHaveCount(0);
  const y = await readingY(page);
  await page.locator('#frame-2 .content').click();
  await page.locator('.lightbox__previous').click();
  await expect.poll(() => loaded(page.locator('img.lightbox__image'))).toMatch(/residence-21-/);
  const back = page.evaluate(() => new Promise(resolve => addEventListener('popstate', () =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve(scrollY)))), { once: true })));
  await page.locator('.lightbox__close').click();
  expect(Math.abs(await back - y)).toBeLessThanOrEqual(1);
});

test('tablet Index reserves both rows while photographs are delayed', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/residence-*', async route => {
    if (!route.request().url().includes('residence-entry-')) await gate;
    await route.continue();
  });
  try {
    await page.goto('/house', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.index-link').click();
    const grid = page.locator('.minis');
    const before = await grid.boundingBox();
    expect(before.height).toBeGreaterThan(250);
    release();
    await expect.poll(() => grid.locator('img').evaluateAll(imgs => imgs.filter(i => i.naturalWidth).length)).toBe(10);
    const after = await grid.boundingBox();
    expect(Math.abs(before.height - after.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(before.y - after.y)).toBeLessThanOrEqual(2);
  } finally { release(); }
});

test('portrait cover preload matches the crop on a wider tablet, then retries WebP on failure', async ({ page }) => {
  await page.setViewportSize({ width: 1025, height: 1366 });
  const covers = [];
  page.on('request', r => { if (r.url().includes('residence-entry-')) covers.push(r.url()); });
  await page.goto('/house');
  expect(covers).toHaveLength(1);
  expect(covers[0]).toMatch(/residence-entry-portrait-\d+\.avif$/);
  await page.route('**/residence-*.avif', route => route.abort());
  await page.reload();
  await expect.poll(() => loaded(page.locator('.cover-photo img'))).toMatch(/portrait-\d+\.webp$/);
  await page.locator('.index-link').click();
  await expect.poll(() => loaded(page.locator('.minis img').first())).toMatch(/residence-2-\d+\.webp$/);
  await page.locator('.minis a').first().click();
  await expect.poll(() => loaded(page.locator('#frame-2 img'))).toMatch(/residence-2-\d+\.webp$/);
});

test('a swipe to a cold photo recovers if its AVIF fails after the viewer opens', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 390, 844, 3);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/residence-21-*.avif', async route => { await gate; await route.abort(); });
    await page.goto('/house#frame-2');
    await page.locator('#frame-2 .content').tap();
    const count = page.locator('.lightbox__count');
    await expect(count).toHaveText('01 / 10');
    await page.locator('.lightbox__previous').tap();
    const image = page.locator('img.lightbox__image');
    await expect(image).toHaveAttribute('src', /residence-21-\d+\.avif$/);
    await expect(count).toHaveText('01 / 10');
    await expect(page.locator('.lightbox__rotate')).toBeHidden();
    await expect(page.locator('.minis .last-viewed')).toHaveText('01');
    release();
    await expect(count).toHaveText('10 / 10');
    await expect(page.locator('.minis .last-viewed')).toHaveText('10');
    await expect.poll(() => loaded(image)).toMatch(/residence-21-\d+\.webp$/);
    await page.locator('.lightbox__zoom-in').tap();
    await expect.poll(() => loaded(image)).toMatch(/residence-21-3360\.webp$/);
  } finally { release(); await page.close(); }
});

test('printing from the cover loads every room and omits screen controls', async ({ page }) => {
  await page.goto('/house');
  await page.emulateMedia({ media: 'print' });
  await expect.poll(() => page.locator('.brick img').evaluateAll(imgs => imgs.filter(i => i.naturalWidth).length)).toBe(10);
  for (const selector of ['.mast', '.photo-index', '.crossing', '.end-links']) await expect(page.locator(selector)).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.locator('#frame-7 .content').click();
  await expect(page.locator('.lightbox')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('body')).toHaveCSS('position', 'static');
  await expect(page.locator('.lightbox')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await expect(page.locator('.lightbox')).toBeVisible();
});

test('the House cover note follows the doorway only on portrait phones from 360 through 736px', async ({ page }) => {
  await page.goto('/house');
  for (const [width, height, title, note] of [
    [320, 568, .5, .5], [359, 780, .5, .5], [360, 800, .58, .58], [390, 844, .58, .58],
    [736, 900, .58, .58], [737, 900, .58, .5], [667, 375, .5, .5], [1440, 900, .5, .5]
  ]) {
    await page.setViewportSize({ width, height });
    const centres = await page.locator('.opening .inscription, .opening .intro').evaluateAll(elements =>
      elements.map(element => {
        const rect = element.getBoundingClientRect();
        return rect.left + rect.width / 2;
      }));
    expect(centres[0], 'title at ' + width).toBeCloseTo(width * title, 1);
    expect(centres[1], 'note at ' + width).toBeCloseTo(width * note, 1);
  }
});

test('the phone introduction fits two lines, and the desktop Index reuses an already loaded photograph', async ({ page }) => {
  await page.goto('/house');
  await expect(page.locator('.minis a')).toHaveCount(10);
  await expect(page.locator('.minis .last-viewed')).toHaveCount(0);
  for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.intro-phone')).toBeVisible();
    await expect(page.locator('.opening .intro')).toHaveCSS('font-size', '13px');
    await expect(page.locator('.index-link svg')).toBeVisible();
    await expect(page.locator('.index-link span')).toBeHidden();
    expect(await page.locator('.intro').evaluate(p => p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight))).toBe(2);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.intro-phone')).toBeHidden();
  await page.locator('#frame-2 img').scrollIntoViewIfNeeded();
  const image = page.locator('#frame-2 img');
  await expect.poll(() => loaded(image)).toBeTruthy();
  await page.locator('.index-link').click();
  await expect.poll(() => loaded(page.locator('.minis img').first())).toBe(await loaded(image));
});

test('House room headings sit above phone notes and beside desktop notes, keeping the numbered Index', async ({ page }) => {
  await page.goto('/house');
  const numbers = Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(2, '0'));
  await expect(page.locator('.minis a')).toHaveText(numbers);
  await expect(page.locator('.room-title')).toHaveText(['Kitchen 06 – 08', 'Bedroom 09 – 10']);
  for (const width of [320, 390, 736, 737, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    for (const id of ['kitchen', 'bedroom']) {
      const room = page.locator('#' + id);
      const title = await room.locator('.room-title').boundingBox();
      const prose = await room.locator('.prose').boundingBox();
      if (width <= 736) {
        expect(prose.y - title.y - title.height).toBeCloseTo(13, 0);
        const bounds = await room.boundingBox();
        expect(bounds.y + bounds.height - prose.y - prose.height).toBeCloseTo(30, 0);
      } else {
        expect(title.x + title.width).toBeLessThan(prose.x);
        expect(title.y).toBeCloseTo(prose.y, 0);
      }
    }
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.room-title:visible')).toHaveCount(0);
});

test('turning with the viewer open keeps the selected photograph below the mast', async ({ browser, baseURL }) => {
  const page = await touchPage(browser, baseURL, 390, 844);
  try {
    await page.goto('/house#frame-7');
    await page.locator('#frame-7 .content').tap();
    await expect(page.locator('.lightbox__count')).toHaveText('07 / 10');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('.lightbox__close').tap();
    await expect(page.locator('#frame-7.selected')).toBeInViewport();
    await expect.poll(() => page.evaluate(() => document.querySelector('#frame-7').getBoundingClientRect().top -
      document.querySelector('.mast').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
  } finally { await page.close(); }
});
