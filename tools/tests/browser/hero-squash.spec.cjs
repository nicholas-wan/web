const { test, expect } = require('@playwright/test');

test('squash keeps the score and the serve through an overshoot and a pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  const link = page.locator('.hero-find[href$="#squashbot"]');
  const tag = page.locator('.hero-find__caption[href$="#squashbot"]');
  const box = await link.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring');
  await expect(tag.locator('.court-score')).toHaveText('You 0');
  const expanded = await link.boundingBox();
  await page.mouse.move(expanded.x - 28, y);
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring');
  await page.mouse.move(x - 345, y);
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  // Stay outside longer than the old 260 ms close delay.
  await page.waitForTimeout(480);
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.mouse.move(x, y);
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring');
  await expect(tag.locator('.court-rally')).toHaveText('Rally 1');
  await expect(tag.locator('.court-rally')).toHaveText('Rally 2');
  await page.keyboard.press('Escape');
  await expect(tag).not.toHaveClass(/is-on/);
  await expect(tag.locator('small')).toHaveText('Court bookings in Telegram');
});
