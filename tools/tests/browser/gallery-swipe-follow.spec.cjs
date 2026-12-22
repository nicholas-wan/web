const { test, expect } = require('@playwright/test');

// The photo follows a sideways finger, and grows from and returns to its tile (22 Dec 2026).
test.skip(({ browserName }) => browserName !== 'chromium', 'CDP touch input is Chromium-only');

const openPhone = async (browser, { reducedMotion = 'no-preference', path = '/travel_2026_guangzhou', width = 390, height = 844 } = {}) => {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL,
    viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(path);
  await page.waitForLoadState('load');
  const trigger = page.locator('#main .content').filter({ has: page.locator('img[src*="moments/group-dinner"]') });
  await trigger.scrollIntoViewIfNeeded();
  await trigger.tap();
  await expect(page.locator('.lightbox')).toHaveAttribute('aria-hidden', 'false');
  const cdp = await context.newCDPSession(page);
  const y = height / 2;
  const touch = (type, x, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] });
  const pull = async (from, to, dy = 0) => {
    await touch('touchStart', from);
    for (let i = 1; i <= 6; i += 1) await touch('touchMove', from + (to - from) * i / 6, dy * i / 6);
  };
  return { context, page, trigger, touch, pull, errors };
};
const stills = page => page.locator('.lightbox__still');
const shift = page => page.locator('.lightbox__viewport').evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m41);
const settled = page => expect.poll(() => page.evaluate(() => {
  const viewport = document.querySelector('.lightbox__viewport');
  return document.querySelectorAll('.lightbox__still').length + '|' + viewport.style.opacity + '|' + viewport.style.transform;
})).toBe('0||');

test('the photo and its neighbour follow the finger; early release springs back, further goes on', async ({ browser }) => {
  const { context, page, touch, pull, errors } = await openPhone(browser);
  const alt = () => page.locator('img.lightbox__image').getAttribute('alt');
  await settled(page);
  const first = await alt();
  await pull(200, 165);
  expect(Math.round(await shift(page))).toBe(-35);
  const box = await stills(page).boundingBox();
  expect(box.x).toBeGreaterThan(390 / 2);
  await touch('touchEnd');
  await settled(page);
  expect(await alt()).toBe(first);
  // The caption and photo change as the finger lifts; the movement catches up.
  await pull(300, 120);
  await touch('touchEnd');
  expect(await alt()).not.toBe(first);
  await settled(page);
  const second = await alt();
  // A second swipe before the first has settled still counts.
  await pull(300, 120);
  await touch('touchEnd');
  await pull(300, 120);
  await touch('touchEnd');
  await settled(page);
  expect([first, second]).not.toContain(await alt());
  for (let i = 0; i < 3; i += 1) { await pull(120, 300); await touch('touchEnd'); }
  await settled(page);
  expect(await alt()).toBe(first);
  // Crossing back over the start brings the other neighbour in.
  await pull(200, 160);
  await touch('touchMove', 240);
  await expect(stills(page)).toHaveCount(2);
  expect(Math.round(await shift(page))).toBe(40);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lightbox')).toHaveAttribute('aria-hidden', 'true');
  await touch('touchEnd');
  await expect(stills(page)).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test('the photo grows from its tile and shrinks back into it', async ({ browser }) => {
  const { context, page, trigger, errors } = await openPhone(browser);
  await settled(page);
  const tile = await trigger.locator('img').boundingBox();
  await page.evaluate(() => {
    window.boxes = [];
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.className !== 'lightbox__still') return;
      const watch = () => { if (!node.isConnected) return; const { left, top, width, height } = node.getBoundingClientRect(); window.boxes.push([left, top, width, height]); requestAnimationFrame(watch); };
      requestAnimationFrame(watch);
    }))).observe(document.body, { childList: true });
  });
  await page.locator('.lightbox__close').tap();
  await expect(stills(page)).toHaveCount(0);
  const boxes = await page.evaluate(() => window.boxes);
  expect(boxes.length).toBeGreaterThan(3);
  const last = boxes.at(-1);
  // Centred on the tile and no smaller than it (a cropped tile clips the rest).
  expect(Math.abs(last[0] + last[2] / 2 - tile.x - tile.width / 2)).toBeLessThan(3);
  expect(Math.abs(last[1] + last[3] / 2 - tile.y - tile.height / 2)).toBeLessThan(3);
  expect(last[2]).toBeGreaterThan(tile.width - 3);
  await expect(trigger).toBeFocused();
  expect(errors).toEqual([]);
  await context.close();
});

test('Pre-wedding keeps its plain viewer: nothing follows, grows or shrinks', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.stillsSeen = 0;
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.className === 'lightbox__still') window.stillsSeen += 1;
    }))).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  const print = page.locator('#stage > .view:not([hidden]) img').first();
  await expect(print).toBeVisible();
  await print.click();
  const count = page.locator('.lightbox__count');
  await expect(count).toHaveText('02 / 25');
  const cdp = await context.newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  await touch('touchStart', 300);
  for (let x = 280; x >= 120; x -= 40) await touch('touchMove', x);
  expect(await shift(page)).toBe(0);
  await touch('touchEnd');
  await expect(count).toHaveText('03 / 25');
  await page.locator('.lightbox__close').tap();
  await expect(page.locator('.lightbox')).toHaveAttribute('aria-hidden', 'true');
  expect(await page.evaluate(() => window.stillsSeen)).toBe(0);
  await context.close();
});

test('reduced motion: the photo still follows, and nothing animates', async ({ browser }) => {
  const { context, page, touch, pull } = await openPhone(browser, { reducedMotion: 'reduce' });
  await expect(stills(page)).toHaveCount(0);
  const first = await page.locator('img.lightbox__image').getAttribute('alt');
  await pull(300, 120);
  expect(Math.round(await shift(page))).toBe(-180);
  await touch('touchEnd');
  await expect(stills(page)).toHaveCount(0);
  expect(await shift(page)).toBe(0);
  expect(await page.locator('img.lightbox__image').getAttribute('alt')).not.toBe(first);
  await page.locator('.lightbox__close').tap();
  await expect(stills(page)).toHaveCount(0);
  await context.close();
});
