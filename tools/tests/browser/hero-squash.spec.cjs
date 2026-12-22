// Desktop squash is loaded on demand. Touch and reduced motion use the plain serve.
const { test, expect } = require('@playwright/test');

test.use({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });

async function court(page) {
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  const point = page.locator('.hero-find[href$="#squashbot"]');
  const tag = page.locator('.hero-find__caption:has(a[href$="#squashbot"])');
  const play = tag.getByRole('button', { name: 'Play game' });
  const dialog = page.getByRole('dialog', { name: 'Squash game' });
  const field = dialog.locator('canvas');
  await point.hover();
  await expect(play).toHaveCSS('visibility', 'visible');
  await expect(tag).toHaveCSS('opacity', '1');
  return { point, tag, play, dialog, field };
}

test('a preview costs no game download and only Play game loads it, once', async ({ page }) => {
  const downloads = [];
  page.on('request', r => { if (/hero-projects\.js/.test(r.url())) downloads.push(r.url()); });
  const { point, tag, play, dialog, field } = await court(page);
  await point.click();
  await expect(play).toBeFocused();
  await expect(dialog).toHaveCount(0);
  expect(downloads).toHaveLength(0);
  await page.keyboard.press('Enter');
  await expect(field).toBeFocused();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(point).toBeFocused();
  await page.mouse.move(720, 60);
  await point.hover();
  await play.click();
  await expect(field).toBeFocused();
  await dialog.getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(tag.locator('small')).toHaveText('Court bookings in Telegram');
  await expect(page).toHaveURL(/\/index$/);
  expect(downloads).toHaveLength(1);
});

test('a failed download keeps the preview and can be retried', async ({ page }) => {
  await page.route('**/hero-projects.js*', r => r.abort(), { times: 1 });
  const { play, tag, field } = await court(page);
  await play.click();
  await tag.getByRole('button', { name: 'Retry game' }).click();
  await expect(field).toBeFocused();
});

test('only keys start play and the last selected shot wins', async ({ page }) => {
  const { play, tag, dialog, field } = await court(page);
  await play.click();
  await expect(field).toBeFocused();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.mouse.dblclick(720, 410);
  await page.mouse.move(4, 4);
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('j');
  await expect(dialog.locator('kbd.armed')).toHaveText('J');
  await page.keyboard.press('k');
  await expect(dialog.locator('kbd.armed')).toHaveText('K');
  await expect(tag).toHaveAttribute('data-call', 'You · Drop');
  await expect(dialog.locator('kbd.armed')).toHaveCount(0);
  await expect(page).toHaveURL(/\/index$/);
});

test('Tab pauses play, a shot key resumes and project navigation is separate', async ({ page }) => {
  const { play, tag, dialog, field } = await court(page);
  await play.click();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('w');
  await expect(tag).toHaveAttribute('data-call', 'Bot serves');
  await page.keyboard.press('Tab');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.mouse.move(720, 410);
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('Shift+Tab');
  await expect(field).toBeFocused();
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', 'You · Drive');
  await dialog.locator('a[href$="#squashbot"]').click();
  await expect(page).toHaveURL(/\/projects#squashbot$/);
});

test('a missed serve awards one point, preserves both totals and starts the next rally', async ({ page }) => {
  const { play, tag, dialog } = await court(page);
  await play.click();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('s');
  await expect(tag).toHaveAttribute('data-call', 'Two bounces · Bot +1');
  await expect(dialog.getByRole('status')).toHaveText(/You 0, Bot 1/);
  await expect(tag).toHaveAttribute('data-call', 'Bot serves');
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
});

test('desktop keys aim a drive across the court and change sides before contact', async ({ page }) => {
  const { play, tag, dialog } = await court(page);
  await play.click();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('a');
  await expect(dialog.locator('[data-aim].armed')).toHaveText('A');
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', 'Ready · Crosscourt ←');
  await page.keyboard.press('d');
  await expect(tag).toHaveAttribute('data-call', 'Ready · Drive →');
  await expect(tag).toHaveAttribute('data-call', 'You · Drive');
  await expect(dialog.locator('.armed')).toHaveCount(0);
});

test('the laptop layout keeps the score and every key visible', async ({ page }) => {
  const { play, tag, dialog } = await court(page);
  await play.click();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.setViewportSize({ width: 1024, height: 640 });
  await expect(dialog.locator('kbd')).toHaveCount(8);
  const mute = dialog.getByRole('button', { name: 'Mute sound' });
  await mute.click();
  await dialog.getByRole('button', { name: 'Unmute sound' }).click();
  await expect(dialog.locator('canvas')).toBeFocused();
  await expect.poll(() => dialog.evaluate(d => {
    const box = selector => d.querySelector(selector).getBoundingClientRect();
    const keys = [...d.querySelectorAll('.court-help span')].map(k => k.getBoundingClientRect());
    return box('.court-key').right < box('b').left && box('small').right < innerWidth / 3 &&
      box('.court-help').left > innerWidth * .65 && keys.every(r =>
      r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > box('small').bottom);
  })).toBe(true);
});
