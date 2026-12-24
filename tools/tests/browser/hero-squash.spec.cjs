// Desktop squash is loaded on demand. Touch and reduced motion use the plain serve.
const { test, expect } = require('./fixtures.cjs');

test.use({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });

async function court(page, viaLink = false) {
  await page.goto(viaLink ? '/index#squash' : '/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  const point = page.locator('.hero-find[href$="#squashbot"]');
  const tag = page.locator('.hero-find__caption:has(a[href$="#squashbot"])');
  const play = tag.getByRole('button', { name: 'Play game' });
  const dialog = page.getByRole('dialog', { name: 'Squash game' });
  const field = dialog.locator('canvas');
  if (viaLink) await expect(play).toBeFocused();
  else {
    await point.hover();
    await expect(play).toHaveCSS('visibility', 'visible');
    await expect(tag).toHaveCSS('opacity', '1');
  }
  return { point, tag, play, dialog, field };
}

// Use the site's direct invitation for game checks. The preview and download
// checks still cross the field by mouse and wait for the full reveal.
async function match(page) {
  const controls = await court(page, true);
  // The bot deliberately mishits some returns. Use the unit suite's seed
  // (1731) while the match starts, then restore normal randomness for play.
  const random = await page.evaluateHandle(() => Math.random);
  await page.evaluate(() => { Math.random = () => 1730.5 / 2147483646; });
  await controls.play.click();
  await expect(controls.field).toBeFocused();
  await page.evaluate(original => { Math.random = original; }, random);
  await random.dispose();
  return controls;
}

// You serve first. Serve whenever the prompt is up, and wait for the bot's
// next shot: its return, or its own serve after it wins a rally.
async function botHits(page, tag) {
  await expect.poll(async () => {
    const call = await tag.getAttribute('data-call');
    if (/^Your serve ·|Press J/.test(call)) await page.keyboard.press('j');
    return call;
  }, { timeout: 30000, intervals: [40] }).toMatch(/^Bot (· |serves)/);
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
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await page.keyboard.press('Tab');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  // The court keeps drawing for a moment after a wake, to finish its zoom.
  await page.waitForTimeout(400);
  const paused = await count();
  expect(paused.background).toBe(before.background);
  expect(paused.court).toBeGreaterThan(before.court);
  await page.waitForTimeout(250);
  expect(await count()).toEqual(paused);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('w');
  await expect.poll(async () => (await count()).court).toBeGreaterThan(paused.court);
  // The first Escape in a live rally pauses. The second leaves the court.
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  expect((await count()).background).toBe(paused.background);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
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

test('Club starts selected and every level is open before the first serve', async ({ page }) => {
  const { field, dialog } = await match(page);
  const levels = dialog.getByRole('group', { name: 'Difficulty' });
  await expect(levels.getByRole('button', { name: 'Club' })).toHaveAttribute('aria-pressed', 'true');
  await expect(levels.getByRole('button', { name: 'Pro', exact: true })).toBeEnabled();
  const choice = levels.getByRole('button', { name: 'Competitive' });
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed', 'true');
  await expect(field).toBeFocused();
  await page.keyboard.press('j');
  await expect(levels).toBeHidden();
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
});

test('the whole difficulty bar clears the drawn front wall after the zoom', async ({ page }) => {
  const { dialog, field } = await match(page);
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

// The game caps a frame at 80 ms. Sample every 320 ms, well within both
// the return window and the 2.45 s break between points.
async function advanceToCall(page, tag, call) {
  for (let i = 0; i < 32; i++) {
    for (let frame = 0; frame < 4; frame++) await page.clock.fastForward(80);
    const current = await tag.getAttribute('data-call');
    if (typeof call === 'string' ? current === call : call.test(current)) return;
  }
  expect(await tag.getAttribute('data-call')).toEqual(typeof call === 'string' ? call : expect.stringMatching(call));
}

test('only keys start play and the last selected shot wins', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.mouse.dblclick(720, 410);
  await page.mouse.move(4, 4);
  await page.keyboard.press('x');
  await page.clock.runFor(500);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('j');
  await advanceToCall(page, tag, /^Bot · /);
  // Keep the ball in flight while Playwright reads each armed key.
  await page.keyboard.press('j');
  await page.clock.runFor(32);
  await expect(dialog.locator('kbd.armed')).toHaveText('J');
  await page.keyboard.press('k');
  await page.clock.runFor(32);
  await expect(dialog.locator('kbd.armed')).toHaveText('K');
  await advanceToCall(page, tag, 'You · Drop');
  await expect(dialog.locator('kbd.armed')).toHaveCount(0);
  await expect(page).toHaveURL(/\/index#squash$/);
});

test('Tab pauses play, a shot key resumes and project navigation is separate', async ({ page }) => {
  const { tag, dialog, field } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('w');
  await expect(tag).toHaveAttribute('data-call', 'Your serve · A/D picks the box · J serve · L lob · I hard');
  await page.keyboard.press('Tab');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.mouse.move(720, 410);
  // Space on a focused button belongs to the button. A shot key returns to the court.
  await page.keyboard.press('x');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('j');
  await expect(field).toBeFocused();
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await dialog.locator('a[href$="#squashbot"]').click();
  await expect(page).toHaveURL(/\/projects#squashbot$/);
});

test('a missed return awards one point, the bot serves, and a second miss pauses the match', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await expect(dialog.locator('.court-tip')).toContainText('Tap J once');
  await expect(dialog.getByRole('status')).toHaveText(/You 0, Bot 1/);
  await advanceToCall(page, tag, 'Bot serves');
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
  const paused = 'Paused, you were away · Any play key resumes · Esc exits';
  await advanceToCall(page, tag, paused);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 2');
  // Outlast a full restart and another missed return (1.5 s did neither).
  await page.clock.runFor(7000);
  await expect(tag).toHaveAttribute('data-call', paused);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 2');
});

test('R shows the lost point again and V has it reviewed, once a game', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  const offer = dialog.locator('.court-again');
  await page.clock.runFor(320);
  await expect(offer.locator('kbd')).toHaveText(['R', 'V']);
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  // A replay changes nothing, and the key that ends it does nothing else.
  await page.keyboard.press('r');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /^Replay · /);
  await page.keyboard.press('j');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Two bounces · Bot +1');
  await expect(dialog.locator('.court-left')).toHaveText('V');
  // Nobody was in the way of this ball: the call stands and the review is spent.
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /^Player review · /);
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /^Decision stands · No let/);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await expect(offer.locator('kbd')).toHaveText(['R']);
  await expect(dialog.locator('.court-left')).toHaveText('');
  await advanceToCall(page, tag, 'Bot serves');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
});

test('a review runs once and ends on the decision card, with the panels out of the way', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog, field } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await page.clock.runFor(1000);
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Player review · Any key skips');
  // Untouched, one pass of about five seconds, then the card.
  const card = /^(Decision stands|Overturned) · (Yes let|No let · Point to (you|the bot)|Stroke to (you|the bot))$/;
  let ms = 160;
  while (!card.test(await tag.getAttribute('data-call')) && ms < 8000) {
    await page.clock.runFor(160);
    ms += 160;
  }
  expect(ms).toBeGreaterThan(2000);
  expect(ms).toBeLessThan(6500);
  await expect(tag).toHaveAttribute('data-call', card);
  // What the card says: nobody was in the way, so no let, and whose point that makes it.
  await page.evaluate(() => {
    const write = CanvasRenderingContext2D.prototype.fillText;
    window.written = new Set();
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { window.written.add(text); return write.call(this, text, ...at); };
  });
  await page.clock.runFor(400);
  expect(await page.evaluate(() => [...window.written])).toEqual(expect.arrayContaining(['OFFICIAL DECISION', 'NO', 'LET', 'Point to the bot', 'Call stands · review used']));
  // The court is covered and only the ruling is lit. Sound and Exit stay.
  const lit = await field.evaluate(canvas => {
    const { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
    let bright = 0, all = 0, edge = 0;
    for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) {
      const i = 4 * (y * width + x), on = data[i] > 200 && data[i + 1] > 180 && data[i + 3] > 200;
      all++;
      if (!on) continue;
      bright++;
      if (y < height * .2 || y > height * .8) edge++;
    }
    return { share: bright / all, edge };
  });
  expect(lit.share).toBeGreaterThan(.003);
  expect(lit.share).toBeLessThan(.15);
  expect(lit.edge).toBe(0);
  for (const hidden of ['.court-help', '.court-key', 'small']) await expect(dialog.locator(hidden).first()).toHaveCSS('opacity', '0');
  await expect(dialog.getByRole('button', { name: 'Exit game' })).toBeVisible();
  // The card leaves by itself and the point goes on.
  await advanceToCall(page, tag, 'Bot serves');
  await expect(dialog.locator('.court-help')).toHaveCSS('opacity', '1');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
});

test('Space sends amber into a dive and the dive returns the ball', async ({ page }) => {
  await page.clock.install();
  const { tag } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await advanceToCall(page, tag, /^Bot · /);
  await page.keyboard.press('Space');
  await page.clock.runFor(64);
  await expect(tag).toHaveAttribute('data-call', 'Diving · Lob');
  await page.keyboard.press('k');
  await page.clock.runFor(64);
  await expect(tag).toHaveAttribute('data-call', 'Diving · Drop');
  let call = '';
  for (let i = 0; i < 200 && !/^You · |\+1$/.test(call); i++) {
    await page.clock.runFor(16);
    call = await tag.getAttribute('data-call');
  }
  // A drop that cannot be played clean from the floor is scooped up as a lob.
  expect(call).toMatch(/^You · Diving (drop|lob)$/);
});

test('a whole game against the bot ends on the card without an error', async ({ page }) => {
  // About 25 s alone, all of it drawing: some 2,000 pictures without a graphics card.
  test.setTimeout(240000);
  const errors = [];
  page.on('console', m => { if (/error|warning/.test(m.type())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  // A robot at the keys. It reads the same line as the player and answers each ball a third of a
  // second after the bot's hit, with a dive now and then, and asks for a replay or a review. It leaves its third
  // ball, to keep the points short.
  await page.evaluate(() => {
    let seed = 7;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const field = document.querySelector('dialog canvas'), line = document.querySelector('dialog .is-playing');
    const tap = key => { for (const type of ['keydown', 'keyup']) field.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true })); };
    let was = '', wait = 0, n = 0, hits = 0, points = 0;
    window.asked = 0;
    setInterval(() => {
      const call = line.dataset.call;
      if (document.querySelector('dialog .court-sum')) return;
      if (/^Your serve ·|Press J|^Paused/.test(call)) tap('j');
      if (call !== was) {
        was = call;
        wait = /^Bot (·|serves)/.test(call) && hits++ < 2 ? 4 : 0;
        if (/ serve/.test(call) || /\+1$/.test(call)) hits = 0;
        if (/\+1$/.test(call) && ++points % 4 === 0) { tap(points % 8 ? 'r' : 'v'); window.asked++; }
      }
      if (wait && !--wait) {
        tap('jjlkiu'[n % 6]);
        if (++n % 9 === 0) tap(' ');
      }
    }, 80);
  });
  for (let i = 0; i < 400 && !await dialog.locator('.court-sum').count(); i++) {
    // The longest step the game takes in one frame.
    for (let k = 0; k < 20; k++) await page.clock.fastForward(80);
  }
  const text = await dialog.locator('.court-sum .court-top').textContent(), [, a, b] = text.match(/(\d+)\D+(\d+)/).map(Number);
  expect(Math.max(a, b)).toBeGreaterThanOrEqual(11);
  expect(Math.abs(a - b)).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => window.asked)).toBeGreaterThan(1);
  // The goal is a first win at this level, then at the one above.
  await expect(dialog.locator('.court-goal')).toHaveText('Next: win at ' + (/You win/.test(text) ? 'Competitive' : 'Club'));
  await expect(dialog.locator('.court-sum')).toContainText(/Dives\s\d+/);
  expect(errors).toEqual([]);
});

test('a serve picked on the way to the other box and a buffered return both play once', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  const cue = dialog.locator('.court-cue');
  await expect(cue).toHaveText(/choose your box/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('k');
  await expect(dialog.locator('.court-level')).toBeVisible();
  await page.keyboard.press('a');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /Left box/);
  await page.keyboard.press('j');
  await expect(cue).toHaveText('Serve queued');
  await page.clock.runFor(1000);
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await page.keyboard.press('k');
  await expect(cue).toHaveText('Drop queued');
  await expect(dialog.locator('kbd.armed')).toHaveText('K');
  await page.keyboard.press('j');
  await expect(cue).toHaveText('Drive queued');
  await page.clock.runFor(1450);
  await expect(tag).toHaveAttribute('data-call', /Ready · Drive/);
  await expect(dialog.locator('kbd.armed')).toHaveText('J');
});

test('a point winner can queue the next serve without hiding the call or bypassing alternation', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(1520);
  await page.keyboard.press('i');
  await page.clock.runFor(2480);
  const cue = dialog.locator('.court-cue');
  await expect(tag).toHaveAttribute('data-call', 'Two bounces · You +1');
  await expect(cue).toHaveText('J to queue a serve');
  await page.keyboard.press('d');
  await page.keyboard.press('l');
  await expect(cue).toHaveText('Lob queued');
  await page.keyboard.press('j');
  await page.keyboard.press('u');
  await expect(dialog.locator('kbd.armed')).toHaveText('J');
  await expect(cue).toHaveText('Serve queued');
  await page.clock.runFor(900);
  await expect(tag).toHaveAttribute('data-call', 'Two bounces · You +1');
  await page.clock.runFor(1100);
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await expect(dialog.locator('kbd.armed')).toHaveCount(0);
  await expect(dialog.locator('.court-score')).toHaveText('You 1');
});

test('desktop keys aim a drive across the court and change sides before contact', async ({ page }) => {
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await botHits(page, tag);
  await page.keyboard.press('a');
  await expect(dialog.locator('[data-aim].armed')).toHaveText('A');
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', /^Ready · (Crosscourt|Drive) ←$/);
  const left = await tag.getAttribute('data-call');
  await page.keyboard.press('d');
  await expect(tag).toHaveAttribute('data-call', /^Ready · (Crosscourt|Drive) →$/);
  const right = await tag.getAttribute('data-call');
  expect(left.split(' ')[2]).not.toBe(right.split(' ')[2]);
  await expect(tag).toHaveAttribute('data-call', 'You · ' + right.split(' ')[2]);
  await expect(dialog.locator('.armed')).toHaveCount(0);
});

test('you serve first with a choice of serve, and the board shows pace and legs', async ({ page }) => {
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', 'You are amber, on the right · Press J to serve');
  await expect(dialog.locator('.court-key')).toHaveText('Game to 11 · You serve');
  await expect(dialog.locator('kbd.tip')).toHaveText(['J']);
  await expect(dialog.locator('.court-pace')).toHaveText('Shot –');
  await page.keyboard.press('l');
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await expect(dialog.locator('.court-pace')).toHaveText(/^Shot [4-7]\d\skm\/h$/);
  await expect(dialog.locator('.court-legs i')).toHaveCount(2);
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
});

test('the Club coach lights a key without moving the keys, and Competitive has no coach', async ({ page }) => {
  const { point, play, tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-tip')).toHaveText('Coach: J is the safe serve. L and I can miss');
  const keyU = dialog.locator('kbd', { hasText: 'U' });
  const before = await keyU.boundingBox();
  await botHits(page, tag);
  await expect(dialog.locator('.court-tip')).toHaveText(/\w+\. \w+/);
  expect(await dialog.locator('kbd.tip').count()).toBeGreaterThan(0);
  expect(await keyU.boundingBox()).toEqual(before);
  await dialog.getByRole('button', { name: 'Exit game' }).click();
  await page.mouse.move(720, 60);
  await point.hover();
  await play.click();
  await dialog.getByRole('button', { name: 'Competitive' }).click();
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
  await expect(dialog.locator('.court-tip')).toHaveText('No coach at this level');
  await botHits(page, tag);
  await expect(dialog.locator('.court-tip')).toHaveText('');
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
});

test('Space dives, the arrows move, and Escape pauses before it exits', async ({ page }) => {
  const { tag, dialog, field } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await botHits(page, tag);
  await page.keyboard.down('ArrowLeft');
  await expect(dialog.locator('kbd.down')).toHaveText('A');
  await page.keyboard.up('ArrowLeft');
  // Space alone dives and lobs. A shot key would choose another shot for the dive.
  await page.keyboard.press('Space');
  await expect(dialog.locator('kbd.armed[data-shot]')).toHaveText('L');
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', 'Paused · Any play key resumes · Esc exits');
  await expect(field).toBeFocused();
  await page.keyboard.press('j');
  await expect(tag).not.toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('the laptop layout keeps the score and every key visible', async ({ page }) => {
  const { tag, dialog } = await match(page);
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
