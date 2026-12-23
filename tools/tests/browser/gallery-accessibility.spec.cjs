const { test, expect } = require('./fixtures.cjs');

// A fitted image can replace a thumbnail during decode. Retry the current
// source until the viewer is displaying a decoded image.
const expectDecoded = viewer => expect.poll(() =>
  viewer.evaluate(img => img.decode().then(() => img.naturalWidth, () => 0))
).toBeGreaterThan(0);

test('slow original keeps the decoded preview during zoom and upgrades only when ready', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_guangzhou');
  const tile = page.locator('.content').filter({ has: page.locator('img[src*="moments/group-dinner"]') });
  const original = await tile.locator('img').evaluate(img => img.src);
  let release, requested = false;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(original, async route => { requested = true; await gate; await route.continue(); });
  try {
    await tile.click();
    const viewer = page.locator('img.lightbox__image');
    await expect(viewer).toHaveAttribute('src', /-(480|800)\./);
    await expectDecoded(viewer);
    const preview = await viewer.getAttribute('src');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(() => requested, 'the zoom must request the original').toBe(true);
    await expect(viewer).toHaveAttribute('src', preview);
    expect(await viewer.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    release();
    await expect(viewer).toHaveAttribute('src', original);
    await viewer.evaluate(img => img.decode());
    await page.keyboard.press('Escape');
    await expect(tile).toBeFocused();
  } finally { release(); }
});

test('leaving a zoomed photo prevents a delayed original from replacing the next photo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_guangzhou');
  const tile = page.locator('.content').filter({ has: page.locator('img[src*="moments/group-dinner"]') });
  const original = await tile.locator('img').evaluate(img => img.src);
  // Let the original finish downloading. Hold just its decode callback as in
  // discovery-mix, so cancellation cannot silently skip this stale completion.
  await page.evaluate(url => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.isConnected || this.src !== url) return decode.call(this);
      HTMLImageElement.prototype.decode = decode;
      return decode.call(this).then(() => new Promise(resolve => { window.releaseZoom = resolve; }));
    };
  }, original);
  await tile.click();
  const viewer = page.locator('img.lightbox__image');
  await expect(viewer).toHaveAttribute('src', /-(480|800)\./);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.waitForFunction(() => typeof window.releaseZoom === 'function', null, { timeout: 5000 });
  await page.getByRole('button', { name: 'Next media', exact: true }).click();
  const next = page.locator('#main .content img[src*="moments/owl-photo-stop"]');
  const nextAlt = await next.getAttribute('alt');
  await expect(viewer).toHaveAttribute('alt', nextAlt);
  await expectDecoded(viewer);
  await page.evaluate(() => {
    window.releaseZoom();
    return new Promise(done => requestAnimationFrame(() => done()));
  });
  // A stale callback could leave the right caption over the wrong image.
  expect(await viewer.evaluate(img => img.getAttribute('src'))).toMatch(/\/owl-photo-stop(?:-\d+)?\.webp$/);
  await expect(viewer).toHaveAttribute('alt', nextAlt);
});
