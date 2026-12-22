// Desktop squash is loaded on demand. Touch and reduced motion use the plain serve.
const { test, expect } = require('./fixtures.cjs');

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

test('the squash link reveals Play without fetching the match', async ({ page }) => {
  const downloads = [];
  page.on('request', r => { if (/hero-projects\.js/.test(r.url())) downloads.push(r.url()); });
  await page.goto('/index#squash');
  const play = page.getByRole('button', { name: 'Play game' });
  await expect(play).toBeFocused();
  expect(downloads).toHaveLength(0);
  await play.click();
  await expect(page.getByRole('dialog').locator('canvas')).toBeFocused();
  expect(downloads).toHaveLength(1);
});

test('the hidden homepage and paused match stop drawing and resume on demand', async ({ page }) => {
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    window.paints = { background: 0, court: 0 };
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.id === 'nokey') window.paints.background++;
      if (this.canvas.closest('dialog.court-focus')) window.paints.court++;
      return clear.apply(this, args);
    };
  });
  await page.goto('/index#squash');
  await page.getByRole('button', { name: 'Play game' }).click();
  const dialog = page.getByRole('dialog'), tag = dialog.locator('.is-playing');
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  const count = () => page.evaluate(() => window.paints);
  const before = await count();
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', 'You · Drive');
  await page.keyboard.press('Tab');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  const paused = await count();
  expect(paused.background).toBe(before.background);
  expect(paused.court).toBeGreaterThan(before.court);
  await page.waitForTimeout(250);
  expect(await count()).toEqual(paused);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('w');
  await expect.poll(async () => (await count()).court).toBeGreaterThan(paused.court);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await count()).background).toBeGreaterThan(paused.background);
});

test('the path over the back corner to Play game stays clickable', async ({ page }) => {
  const { point, play, field } = await court(page);
  const { x, y, width, height } = await point.boundingBox();
  const target = await play.boundingBox();
  await page.mouse.move(x + .08 * width, y + .87 * height, { steps: 8 });
  await page.waitForTimeout(480);
  await expect(play).toBeVisible();
  const u = target.x + target.width / 2, v = target.y + target.height / 2;
  await page.mouse.move(u, v, { steps: 6 });
  await page.mouse.click(u, v);
  await expect(field).toBeFocused();
});

test('a click survives leaving the court and resizing during download', async ({ page }) => {
  let release;
  const block = new Promise(resolve => { release = resolve; });
  await page.route('**/hero-projects.js*', async route => { await block; await route.continue(); });
  const { play, field } = await court(page);
  await play.click();
  await page.mouse.move(10, 10);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(550);
  release();
  await expect(field).toBeFocused();
  await expect(page).toHaveURL(/\/index$/);
});

test('Club starts selected and Competitive is available before the first serve', async ({ page }) => {
  const { play, field, dialog } = await court(page);
  await play.click();
  const levels = dialog.getByRole('group', { name: 'Difficulty' });
  await expect(levels.getByRole('button', { name: 'Club' })).toHaveAttribute('aria-pressed', 'true');
  await expect(levels.getByRole('button', { name: 'Pro', exact: true })).toBeDisabled();
  const choice = levels.getByRole('button', { name: 'Competitive' });
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expect(field).toBeFocused();
  await page.keyboard.press('j');
  await expect(levels).toBeHidden();
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
});

test('the whole difficulty bar clears the drawn front wall after the zoom', async ({ page }) => {
  const { play, dialog, field } = await court(page);
  await play.click();
  await expect(field).toBeFocused();
  const level = dialog.locator('.court-level');
  for (const [width, height] of [[1905, 848], [1280, 720], [1024, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(550);
    const bar = await level.boundingBox();
    const line = await field.evaluate(canvas => {
      const box = canvas.getBoundingClientRect(), ctx = canvas.getContext('2d');
      const col = ctx.getImageData(Math.floor(canvas.width / 2), 0, 1, canvas.height).data;
      for (let i = 0; i < col.length; i += 4) {
        if (col[i + 1] > 175 && col[i + 3] > 105) return box.top + i / 4 * box.height / canvas.height;
      }
      return -1;
    });
    expect(line).toBeGreaterThan(bar.y + bar.height + 8);
    expect(line).toBeLessThan(height * .25);
  }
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
  await expect(dialog.locator('kbd')).toHaveCount(9);
  await expect.poll(() => dialog.evaluate(d => {
    const map = Object.fromEntries([...d.querySelectorAll('kbd')].map(k => [k.textContent, k.getBoundingClientRect()]));
    return map.W.y < map.S.y && map.A.x < map.S.x && map.S.x < map.D.x &&
      map.U.y < map.J.y && map.I.y < map.K.y && map.J.x < map.K.x && map.K.x < map.L.x;
  })).toBe(true);
  const mute = dialog.getByRole('button', { name: 'Mute sound' });
  await mute.click();
  await dialog.getByRole('button', { name: 'Unmute sound' }).click();
  await expect(dialog.locator('canvas')).toBeFocused();
  await expect.poll(() => dialog.evaluate(d => {
    const box = selector => d.querySelector(selector).getBoundingClientRect();
    const keys = [...d.querySelectorAll('.court-help span, kbd')].map(k => k.getBoundingClientRect());
    return box('.court-key').right < box('b').left && box('small').right < innerWidth / 3 &&
      box('.court-help').left > innerWidth * .65 && keys.every(r =>
      r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > box('small').bottom);
  })).toBe(true);
});
