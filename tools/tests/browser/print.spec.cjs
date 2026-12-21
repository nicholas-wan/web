const { test, expect } = require('@playwright/test');

// Photos held back until the reader comes near (awaiting-photo, awaiting-art,
// data-poster) used to print as grey boxes or empty slots. The holds are
// screen-only, and printing attaches every animation's still.

async function printed(page) {
  await page.emulateMedia({ media: 'print' });
}

test('a printed journal shows photos the reader never reached', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const far = page.locator('.page-travel-journal .masonry .content.awaiting-photo > img.content-image').last();
  await expect(far).toBeHidden();
  await printed(page);
  await expect(far).toBeVisible();
  const placeholder = await far.evaluate(img => getComputedStyle(img.parentElement, '::before').content);
  expect(placeholder).toBe('none');
});

test('printing attaches every journal animation still', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/travel_2023_usacanada');
  const clips = page.locator('video[data-poster]');
  const total = await clips.count();
  expect(total).toBeGreaterThan(30);
  expect(await page.locator('video[data-poster][poster]').count()).toBeLessThan(total);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('video[data-poster][poster]')).toHaveCount(total);
});

test('printed phone albums and Personal show every held photo', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  // Pre-wedding's book (21 Dec 2026) keeps its later pages hidden on screen; print lays out every page.
  for (const [path, held] of [['/prewed', '#stage .ph img'], ['/personal', '.personal-event-card__image.awaiting-photo > img:first-child']]) {
    await page.emulateMedia({ media: 'screen' });
    await page.goto(path);
    const photo = page.locator(held).last();
    await expect(photo).toBeHidden();
    await printed(page);
    await expect(photo).toBeVisible();
  }
  await context.close();
});
