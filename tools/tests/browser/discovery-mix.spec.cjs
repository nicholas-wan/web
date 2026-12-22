const { test, expect } = require('./fixtures.cjs');

async function prepare(page, motion = 'reduce') {
  await page.emulateMedia({ reducedMotion: motion });
  await page.setViewportSize({ width: 1366, height: 1000 });
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    window.pendingMixImages = [];
    HTMLImageElement.prototype.decode = function () {
      if (this.isConnected) return decode.call(this);
      return new Promise((resolve, reject) => window.pendingMixImages.push({ resolve, reject }));
    };
    window.mixAnimations = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.closest('.photo-explore__cards')) window.mixAnimations.push(options.duration);
      return animate.call(this, frames, options);
    };
  });
  await page.goto('/travel');
  await page.getByRole('searchbox').focus();
  await expect(page.locator('#photo-search')).not.toHaveAttribute('aria-busy');
  // Wait for the lazy index as well as the module before controlling decoding.
  await expect(page.locator('script[src*="photo-search.js"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.querySelector('#photo-search-status').textContent)).not.toBe('Loading photos…');
  // Browse photos follows the journals (21 Nov 2026): bring it to the top of the window, where a reader taps Another mix.
  await page.locator('#photo-explore').evaluate(section => section.scrollIntoView({ block: 'start' }));
  return page.locator('[data-explore-action="shuffle"]');
}

const batch = page => page.locator('.photo-explore__cards > a').evaluateAll(cards => cards.map(card => card.dataset.tag));
const saved = page => page.evaluate(() => sessionStorage.getItem('photo-search-explore'));
const release = page => page.evaluate(() => window.pendingMixImages.splice(0).forEach(image => image.resolve()));

test('a cold index failure restores the mix button and retry completes its pending intent', async ({ page }) => {
  let requests = 0;
  await page.route('**/photo-index.json*', route => ++requests === 1 ? route.abort() : route.continue());
  await page.goto('/travel');
  const button = page.locator('[data-explore-action="shuffle"]');
  const before = await batch(page), storage = await saved(page);
  await button.click();
  await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
  await expect(button).not.toHaveAttribute('aria-disabled');
  await expect(button).toContainText('Another mix');
  expect(await batch(page)).toEqual(before);
  expect(await saved(page)).toBe(storage);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('#photo-search-status')).toHaveText('Four new photo topics to explore.');
  expect(await batch(page)).not.toEqual(before);
});

test('starting composition cancels a mix queued behind a cold module', async ({ page }) => {
  let releaseModule;
  const gate = new Promise(resolve => { releaseModule = resolve; });
  await page.route('**/photo-search.js*', async route => { await gate; await route.continue(); });
  await page.goto('/travel');
  const button = page.locator('[data-explore-action="shuffle"]');
  const before = await batch(page), storage = await saved(page);
  await button.click();
  await expect(button).toContainText('Loading photos…');
  const input = page.getByRole('searchbox');
  await input.evaluate(el => el.dispatchEvent(new CompositionEvent('compositionstart')));
  await expect(button).not.toHaveAttribute('aria-disabled');
  const loaded = page.waitForResponse(response => response.url().includes('photo-index.json'));
  releaseModule();
  await loaded;
  await expect(page.locator('#photo-search')).not.toHaveAttribute('aria-busy');
  expect(await batch(page)).toEqual(before);
  expect(await saved(page)).toBe(storage);
});

test('mix retains the visible batch and focus until decoding, ignores repeat clicks, and skips motion when reduced', async ({ page }) => {
  const button = await prepare(page);
  const before = await batch(page), storage = await saved(page);
  await button.focus();
  await button.press('Enter');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toContainText('Loading photos…');
  await expect(button).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  const pending = await page.evaluate(() => window.pendingMixImages.length);
  await button.evaluate(el => { el.click(); el.click(); });
  expect(await page.evaluate(() => window.pendingMixImages.length)).toBe(pending);
  expect(await batch(page)).toEqual(before);
  expect(await saved(page)).toBe(storage);
  await release(page);
  await expect(button).not.toHaveAttribute('aria-disabled');
  expect(await batch(page)).not.toEqual(before);
  expect(await saved(page)).not.toBe(storage);
  await expect(button).toBeFocused();
  expect(await page.evaluate(() => window.mixAnimations)).toEqual([]);
});

test('a failed replacement preserves the batch and selection history and can be retried', async ({ page }) => {
  const button = await prepare(page);
  const before = await batch(page), storage = await saved(page);
  await button.focus();
  await button.press('Enter');
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await page.evaluate(() => window.pendingMixImages.splice(0).forEach(image => image.reject(new Error('decode failed'))));
  await expect(page.locator('#photo-search-status')).toContainText('Choose Another mix to try again');
  expect(await batch(page)).toEqual(before);
  expect(await saved(page)).toBe(storage);
  await expect(button).toBeFocused();
  await button.click();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await release(page);
  await expect(page.locator('#photo-search-status')).toHaveText('Four new photo topics to explore.');
  expect(await batch(page)).not.toEqual(before);
});

test('using an old postcard while decoding cancels the mix and preserves keyboard focus', async ({ page }) => {
  const button = await prepare(page);
  const before = await batch(page), storage = await saved(page);
  await button.focus();
  await button.press('Enter');
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  const card = page.locator('.photo-explore__cards > a').first();
  // Chromium only: this file is not in the webkit-smoke project, so the WebKit branch that focused
  // the link directly was never taken (22 Dec 2026). WebKit's default keyboard policy skips links.
  await page.keyboard.press('Tab');
  await expect(card).toBeFocused();
  await expect(button).not.toHaveAttribute('aria-disabled');
  await release(page);
  await expect(card).toBeFocused();
  expect(await batch(page)).toEqual(before);
  expect(await saved(page)).toBe(storage);
  await expect(page.locator('#photo-search-status')).toBeEmpty();
});

test('a stale mix cannot replace a search or a newer mix after clearing a search', async ({ page }) => {
  const button = await prepare(page);
  // Clearing a search puts the journals back above Browse photos: bring it back to the top before each tap.
  const mix = async () => { await page.locator('#photo-explore').evaluate(s => s.scrollIntoView({ block: 'start' })); await button.click(); };
  const storage = await saved(page);
  await mix();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await page.evaluate(() => { window.oldMixImages = window.pendingMixImages.splice(0); });
  await page.getByRole('searchbox').fill('panda');
  await expect(page.locator('.photo-hit').first()).toBeVisible();
  await page.evaluate(() => window.oldMixImages.forEach(image => image.resolve()));
  await expect(page.locator('#photo-search-status')).toContainText('photos match');
  expect(await saved(page)).toBe(storage);
  await page.getByRole('searchbox').fill('');
  await expect(page.locator('#photo-explore')).toBeVisible();
  await mix();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await page.evaluate(() => { window.oldMixImages = window.pendingMixImages.splice(0); });
  await page.getByRole('searchbox').fill('panda');
  await expect(page.locator('.photo-hit').first()).toBeVisible();
  await page.locator('.photo-search__clear').click();
  await expect(page.locator('#photo-explore')).toBeVisible();
  await mix();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await release(page);
  await expect(button).not.toHaveAttribute('aria-disabled');
  const latest = await batch(page), latestStorage = await saved(page);
  await page.evaluate(() => window.oldMixImages.forEach(image => image.resolve()));
  expect(await batch(page)).toEqual(latest);
  expect(await saved(page)).toBe(latestStorage);
  await expect(page.locator('#photo-search-status')).toHaveText('Four new photo topics to explore.');
});

test('successful mix crossfades for 220ms without moving the grid', async ({ page }) => {
  const button = await prepare(page, 'no-preference');
  await button.focus();
  await button.press('Enter');
  const before = await page.locator('.photo-explore__cards').boundingBox();
  await expect.poll(() => page.evaluate(() => window.pendingMixImages.length)).toBeGreaterThan(0);
  await release(page);
  await expect(button).not.toHaveAttribute('aria-disabled');
  const after = await page.locator('.photo-explore__cards').boundingBox();
  expect(Math.abs(before.height - after.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(before.y - after.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.mixAnimations)).toEqual([220, 220, 220, 220, 220]);
  await expect(button).toBeFocused();
});

test('phone mix waits only for visible slots, leaving lower images lazy', async ({ page }) => {
  const button = await prepare(page);
  await page.setViewportSize({ width: 375, height: 600 });
  // Only the first row of postcards on screen: the lower row must stay lazy.
  await page.locator('.photo-explore__cards').evaluate(cards => scrollBy(0, cards.getBoundingClientRect().top - innerHeight + 160));
  await button.evaluate(b => b.click());
  const visible = await page.locator('.photo-explore__cards > a img').evaluateAll(images => images.filter(img => {
    const box = img.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight;
  }).length);
  expect(visible).toBeGreaterThan(0);
  expect(visible).toBeLessThan(4);
  // The mix asks for its pictures a moment after the click. Without a trace slowing each call this read came
  // first and found none (4 of 40 runs, 23 Dec 2026), so wait for the count, then check it holds a frame later.
  const pending = () => page.evaluate(() => window.pendingMixImages.length);
  await expect.poll(pending).toBe(visible);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await pending()).toBe(visible);
  await release(page);
  await expect(button).not.toHaveAttribute('aria-disabled');
  expect(await page.locator('.photo-explore__cards > a img[loading="lazy"]').count()).toBe(4 - visible);
});
