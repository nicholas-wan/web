const { test, expect } = require('@playwright/test');

async function openCourt(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  const link = page.locator('.hero-find[href$="#squashbot"]');
  const tag = page.locator('.hero-find__caption:has(a[href$="#squashbot"])');
  const box = await link.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring');
  await expect(tag.locator('.court-score')).toHaveText('You 0');
  return { tag, x, y, expanded: await link.boundingBox() };
}

test('squash keeps the score and the serve through an overshoot and a pause', async ({ page }) => {
  const { tag, x, y, expanded } = await openCourt(page);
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

test('Play game keeps the court open and the rally paused when the mouse strays', async ({ page }) => {
  const { tag } = await openCourt(page);
  await tag.getByRole('button', { name: 'Play game' }).click();
  const dialog = page.getByRole('dialog'), court = dialog.locator('canvas');
  await expect(tag).toHaveAttribute('data-call', 'Move or press Space to play');
  await court.hover();
  // Rally 1 is already visible while waiting. Let the queued pointer
  // movement start the serve before testing an exit during play.
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring');
  await expect(tag.locator('.court-rally')).toHaveText('Rally 1');
  await page.mouse.move(16, 16);
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  // Focused play must outlast the 1.8 s hover timeout.
  await page.waitForTimeout(2000);
  await expect(dialog).toBeVisible();
  await expect(tag.locator('.court-rally')).toHaveText('Rally 1');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await court.hover();
  await expect(tag.locator('.court-rally')).toHaveText('Rally 2');
  await dialog.getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/index$/);
});

test('missing a return awards the bot a point and starts the next serve at 0–1', async ({ page }) => {
  const { tag } = await openCourt(page);
  await tag.getByRole('button', { name: 'Play game' }).click();
  const you = tag.locator('.court-score'), bot = tag.locator('.court-bot');
  await expect(tag).toHaveAttribute('data-call', 'Move or press Space to play');
  await expect(you).toHaveText('You 0');
  await expect(bot).toHaveText('Bot 0');
  // Stand in the back left, well away from the serve. Do not move again.
  await page.mouse.move(405, 668);
  await expect(tag).toHaveAttribute('data-call', /Two bounces/);
  await expect(you).toHaveText('You 0');
  await expect(bot).toHaveText('Bot 1');
  await expect(tag).toHaveAttribute('data-call', 'Meet the ring', { timeout: 7500 });
  await expect(tag.locator('.court-rally')).toHaveText('Rally 1');
  await expect(you).toHaveText('You 0');
  await expect(bot).toHaveText('Bot 1');
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('court clicks stay in the game and only the SquashBot link opens the project', async ({ page }) => {
  const { tag, x, y } = await openCourt(page);
  await page.mouse.click(x, y);
  const dialog = page.getByRole('dialog');
  await dialog.locator('canvas').dblclick();
  await tag.locator('.court-score').click();
  await expect(page).toHaveURL(/\/index$/);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('link', { name: /SquashBot/ }).click();
  await expect(page).toHaveURL(/\/projects#squashbot$/);
});

test('the focused court takes movement and swing keys, then Escape gives the page back', async ({ page }) => {
  const { tag } = await openCourt(page);
  await tag.getByRole('button', { name: 'Play game' }).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(tag).toHaveAttribute('data-call', 'Move or press Space to play');
  await expect(dialog.locator('canvas')).toBeFocused();
  await expect(dialog.locator('canvas')).not.toHaveAttribute('aria-hidden', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(tag).not.toHaveAttribute('data-call', /Move or press|Paused/);
  await page.keyboard.down('Space');
  await expect(tag).toHaveAttribute('data-call', /Power/);
  await page.keyboard.down('Control');
  await page.keyboard.up('Space');
  await page.keyboard.up('Control');
  await expect(tag).not.toHaveAttribute('data-call', /Power/);
  // Returning from the exit button with the mouse must also reclaim Space.
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Exit game' })).toBeFocused();
  await page.mouse.move(735, 443);
  await expect(dialog.locator('canvas')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  const point = page.locator('.hero-find[href$="#squashbot"]');
  await expect(point).toBeFocused();
  await expect(page).toHaveURL(/\/index$/);
  await point.press('Enter');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(point).toBeFocused();
  await expect(tag).toBeHidden();
});
