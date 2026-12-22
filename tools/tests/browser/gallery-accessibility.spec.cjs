const { test, expect } = require('./fixtures.cjs');

test('slow original keeps the decoded preview during zoom and upgrades only when ready', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_guangzhou');
  const tile = page.locator('.content').filter({ has: page.locator('img[src*="moments/group-dinner"]') });
  const original = await tile.locator('img').evaluate(img => img.src);
  let release, requested;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { requested = resolve; });
  await page.route(original, async route => { requested(); await gate; await route.continue(); });
  try {
    await tile.click();
    const viewer = page.locator('img.lightbox__image');
    await expect(viewer).toHaveAttribute('src', /-(480|800)\./);
    await viewer.evaluate(img => img.decode());
    const preview = await viewer.getAttribute('src');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await started;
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
  let release, requested;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { requested = resolve; });
  await page.route(original, async route => { requested(); await gate; await route.continue().catch(() => {}); });
  try {
    await tile.click();
    const viewer = page.locator('img.lightbox__image');
    await expect(viewer).toHaveAttribute('src', /-(480|800)\./);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await started;
    await page.getByRole('button', { name: 'Next media', exact: true }).click();
    await viewer.evaluate(img => img.decode());
    const nextAlt = await viewer.getAttribute('alt');
    release();
    await page.waitForTimeout(300);
    await expect(viewer).not.toHaveAttribute('src', original);
    await expect(viewer).toHaveAttribute('alt', nextAlt);
  } finally { release(); }
});

