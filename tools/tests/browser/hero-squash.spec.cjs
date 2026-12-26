// The squash match on its own page, /squash, and the homepage's plain preview of it.
const { test, expect } = require('./fixtures.cjs');

test.use({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });

// A match opens on a warm-up. Every test but the warm-up's own (by its title) opens on the first serve, as before.
test.beforeEach(({ page }, info) => /warm-up/.test(info.title) ? undefined : page.addInitScript(() =>
  document.addEventListener('DOMContentLoaded', () => document.getElementById('intro')?.removeAttribute('data-warmup'))));

async function court(page) {
  // The page asks for the match while it loads, and some tests hold that back.
  await page.goto('/squash', { waitUntil: 'domcontentloaded' });
  const tag = page.locator('.hero-find__caption');
  const play = tag.getByRole('button', { name: 'Play game' });
  const dialog = page.getByRole('dialog', { name: 'Squash game' });
  const field = dialog.locator('canvas');
  await expect(play).toBeEnabled();
  return { tag, play, dialog, field };
}

// Play game goes straight to the court, at the level that is picked: Club, on a first visit.
async function begin(page) {
  await expect(page.getByRole('dialog', { name: 'Squash game' })).toBeVisible();
  await expect(page.locator('.court-pick')).toHaveCount(0);
}

async function match(page, seed = 1731) {
  const controls = await court(page);
  // The bot deliberately mishits some returns. Use the unit suite's seed
  // (1731) or the test's own while the match starts, then restore normal randomness for play.
  const random = await page.evaluateHandle(() => Math.random);
  await page.evaluate(seed => { Math.random = () => (seed - .5) / 2147483646; }, seed);
  await controls.play.click();
  await begin(page);
  await expect(controls.field).toBeFocused();
  await page.evaluate(original => { Math.random = original; }, random);
  await random.dispose();
  return controls;
}

// The match's own state, for the tests only, as squash-duo.spec.cjs has it. A ball that is simply missed cannot be
// reviewed (2.6), and nothing a key can do under a paused clock holds amber up, so a point with a question for the
// video referee is staged: the review itself is the game's own, from the call to the card.
async function exposed(page) {
  await page.route('**/hero-projects.js*', async route => {
    const from = await route.fetch(), text = await from.text(), mark = 'if (!s.game) s.game = fresh(s, t);';
    expect(text.split(mark)).toHaveLength(2);
    await route.fulfill({ response: from, body: text.replace(mark, mark + ' window.squashTest = s;') });
  });
}
// Runs the clock until the bot's ball is in the air (its serve, or its return of yours), then leaves behind what a
// hold-up leaves: so many seconds lost to the bot's body on the way to this ball. A tenth of a second is a question
// for the referee and too little for a let.
async function heldUp(page, serve, seconds = .1) {
  const flying = () => page.evaluate(serve => { const g = window.squashTest?.game; return !!g && !g.pause && !g.yours && g.time > .1 && (g.shot?.name === 'Serve') === serve; }, serve);
  for (let i = 0; i < 200 && !await flying(); i++) await page.clock.fastForward(80);
  expect(await flying()).toBe(true);
  await page.evaluate(seconds => { window.squashTest.game.blocked = seconds; }, seconds);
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

// Everything a page asks for that belongs to the match: its script, its frame and the marker's clips.
function matchLoads(page) {
  const loads = [];
  page.on('request', r => { if (/hero-projects\.js|\/squash\.js|\/assets\/audio\//.test(r.url())) loads.push(new URL(r.url()).pathname); });
  return loads;
}

// The hidden court on the homepage, open under the mouse.
async function homeCourt(page) {
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  const point = page.locator('.hero-find[href$="#squashbot"]'), play = page.getByRole('link', { name: 'Play game', exact: true });
  await point.hover();
  await expect(play).toHaveCSS('visibility', 'visible');
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCSS('opacity', '1');
  return { point, play };
}

test('the homepage never fetches the match or its voice, and Play game is a link to its page', async ({ page }) => {
  const loads = matchLoads(page);
  const { point, play } = await homeCourt(page);
  // The serve plays, and a click on the court offers the link to the keyboard too.
  await page.waitForTimeout(1500);
  await point.click();
  await expect(play).toBeFocused();
  await expect(page).toHaveURL(/\/index$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(loads).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/squash$/);
  await expect(page.getByRole('button', { name: 'Play game' })).toBeEnabled();
});

test('old links to the game on the homepage land on its page', async ({ page }) => {
  for (const link of ['/#squash', '/index#squash']) {
    await page.goto('about:blank');
    await page.goto(link);
    await expect(page).toHaveURL(/\/squash$/);
    await expect(page.getByRole('heading', { name: 'Mono Squash', level: 1 })).toBeVisible();
  }
});

test('the squash page reaches a serve, fetches the match once and Exit returns to its first screen', async ({ page }) => {
  const loads = matchLoads(page), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const { tag, play, dialog, field } = await court(page);
  await expect(tag.locator('small')).toHaveText('First to 11 against the bot');
  await play.focus();
  await page.keyboard.press('Enter');
  await begin(page);
  await expect(field).toBeFocused();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await dialog.getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(play).toBeFocused();
  await expect(tag.locator('small')).toHaveText('First to 11 against the bot');
  await play.click();
  await begin(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  // Escape pauses, also before the first serve. Escape again goes on, to a serve that waits for its key, and with
  // nothing on the board Q in the pause leaves the court at once.
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await expect(dialog.locator('.court-rest')).toContainText('Resume');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(dialog.locator('.court-rest')).toBeEmpty();
  await page.waitForTimeout(400);
  await expect(tag).not.toHaveAttribute('data-call', /^Paused/);
  await expect(dialog.locator('.court-cue')).toHaveText(/J serves/);
  await page.keyboard.press('Escape');
  await expect(dialog.locator('.court-rest')).toContainText('Resume');
  await page.waitForTimeout(400);
  await page.keyboard.press('q');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/squash$/);
  expect(loads.filter(file => /hero-projects/.test(file))).toHaveLength(1);
  expect(errors).toEqual([]);
  await page.getByRole('link', { name: 'Nicholas Wan' }).first().click();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
});

test('the court is on the page before any script, and without one it says so', async ({ browser }) => {
  const slow = await browser.newPage();
  await slow.route('**/squash.js*', () => {});
  await slow.goto('/squash', { waitUntil: 'commit' });
  await expect(slow.getByRole('button', { name: 'Loading…' })).toBeDisabled();
  const drawn = await slow.locator('.squash-court svg').boundingBox();
  expect(drawn.height).toBeGreaterThan(200);
  await slow.close();
  const context = await browser.newContext({ javaScriptEnabled: false }), plain = await context.newPage();
  await plain.goto('/squash');
  await expect(plain.locator('noscript .squash-note')).toBeVisible();
  await expect(plain.locator('noscript .squash-note')).toHaveText('The match needs JavaScript. Turn it on and reload to play.');
  await expect(plain.locator('.court-play')).toBeHidden();
  await context.close();
});

// Seen live on 25 Dec 2026: a page loaded in a hidden pane was woken before its first layout and drew with no size.
test('the first screen survives a start with no size, and draws the arena once it has one', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const painted = () => page.evaluate(() => {
    const field = document.querySelector('canvas.hero-field');
    return !!field.width && !!field.height && field.getContext('2d').getImageData(0, 0, field.width, field.height).data.some(v => v);
  });
  await page.addInitScript(() => {
    // The size arrives late, as on a page that is not shown, and the page is told it is visible first.
    const Real = window.ResizeObserver;
    window.ResizeObserver = class extends Real { constructor(f) { super((...a) => window.sized && f(...a)); } };
    document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style id="none">.squash-court{display:none}</style>'));
  });
  await page.goto('/squash');
  const frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await frames();
  expect(errors).toEqual([]);
  // Laid out, but with nothing to draw on yet.
  await page.evaluate(() => { window.sized = true; window.dispatchEvent(new Event('resize')); });
  await frames();
  expect(errors).toEqual([]);
  // Only the court changes size here, not the page round it.
  await page.evaluate(() => document.getElementById('none').remove());
  await expect.poll(painted).toBe(true);
  expect(errors).toEqual([]);
});

test('a paused match stops drawing and resumes on demand', async ({ page }) => {
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    window.paints = { court: 0 };
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.closest('dialog.court-focus')) window.paints.court++;
      return clear.apply(this, args);
    };
  });
  await page.goto('/squash');
  await page.getByRole('button', { name: 'Play game' }).click();
  await begin(page);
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
  expect(paused.court).toBeGreaterThan(before.court);
  await page.waitForTimeout(250);
  expect(await count()).toEqual(paused);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('w');
  await expect.poll(async () => (await count()).court).toBeGreaterThan(paused.court);
  // Escape in a live rally pauses. Exit game leaves the court.
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await dialog.locator('.court-rest').getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toHaveCount(0);
});

test('the path over the back corner to Play game stays clickable', async ({ page }) => {
  const { point, play } = await homeCourt(page);
  const { x, y, width, height } = await point.boundingBox();
  const target = await play.boundingBox();
  await page.mouse.move(x + .08 * width, y + .87 * height, { steps: 8 });
  await page.waitForTimeout(480);
  await expect(play).toBeVisible();
  const u = target.x + target.width / 2, v = target.y + target.height / 2;
  await page.mouse.move(u, v, { steps: 6 });
  await page.mouse.click(u, v);
  await expect(page).toHaveURL(/\/squash$/);
});

test('a click on Play says Loading and survives a resize during the download', async ({ page }) => {
  let release;
  const block = new Promise(resolve => { release = resolve; });
  await page.route('**/hero-projects.js*', async route => { await block; await route.continue(); });
  const { play, field } = await court(page);
  await play.click();
  await expect(page.getByRole('button', { name: 'Loading…' })).toBeVisible();
  await page.mouse.move(10, 10);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(550);
  release();
  await begin(page);
  await expect(field).toBeFocused();
});

test('the first screen picks the arena and starts nothing; Play game goes straight on, and the level is kept', async ({ page }) => {
  const { field, dialog, play, tag } = await court(page);
  const level = name => page.locator('.squash-keys').getByRole('button', { name }), lit = name => expect(level(name)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#intro')).toHaveAttribute('data-arena', '');
  await lit('Club');
  await expect(level('Champion')).toContainText('Very hard');
  // What is on the court, as a number: another arena is another picture.
  const picture = () => page.evaluate(() => { const c = document.querySelector('canvas.hero-field'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 97 ? a : (a * 31 + v) % 1e9, 7); });
  // Two bots play there. Without motion it stands still, and only another arena changes it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => { const now = await picture(); await page.waitForTimeout(150); return now === await picture(); }).toBe(true);
  const club = await picture();
  await level('Competitive').click();
  await lit('Competitive');
  await expect(level('Club')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(picture).not.toBe(club);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Everything is inside a small window, and nothing lies on anything else.
  for (const [width, height] of [[1440, 900], [1366, 650], [1024, 600], [820, 600], [600, 700]]) {
    await page.setViewportSize({ width, height });
    const rows = await page.locator('#intro > .hero-find__caption, .squash-keys, .squash-set, .squash-credit').evaluateAll(all => all.map(e => e.getBoundingClientRect().toJSON()));
    rows.forEach((box, i) => { expect(box.left).toBeGreaterThanOrEqual(0); expect(box.right).toBeLessThanOrEqual(width); expect(box.bottom).toBeLessThanOrEqual(height); if (i && i < 3) expect(box.top).toBeGreaterThanOrEqual(rows[i - 1].bottom); });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await play.click();
  await begin(page);
  await expect(field).toBeFocused();
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-level')).toBeHidden();
  await page.keyboard.press('j');
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  // The last level played is the one picked next time.
  await page.reload();
  await lit('Competitive');
});

// The owner, 26 Dec 2026: "there is no undo for low graphics". Where the window was narrow its button was hidden while it was on.
test('Low graphics, once on, is turned off again on the first screen and in a match, in a window of any size', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage['squash.low'] = 1);
  const low = page.locator('.squash-low'), says = () => low.evaluate(b => b.textContent + getComputedStyle(b, '::after').content.replaceAll('"', ''));
  const picture = () => page.evaluate(() => { const c = document.querySelector('canvas.hero-field'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 97 ? a : (a * 31 + v) % 1e9, 7); });
  const moves = async () => { const now = await picture(); await page.waitForTimeout(300); return now !== await picture(); };
  for (const [width, height] of [[1366, 650], [500, 700], [390, 844], [340, 700]]) {
    await page.setViewportSize({ width, height });
    const { play, dialog } = await court(page);
    expect(await says()).toBe('Low graphics: on');
    await expect(low).toBeInViewport({ ratio: 1 });
    // Nothing lies on it, and it lies on nothing.
    const boxes = await page.locator('.squash-top button, .squash-home svg').evaluateAll(all => all.map(e => e.getBoundingClientRect().toJSON()).filter(b => b.width).sort((a, b) => a.left - b.left));
    boxes.forEach((b, i) => expect(b.left, width + ' wide').toBeGreaterThanOrEqual(i ? boxes[i - 1].right : 0));
    await expect.poll(moves).toBe(false);
    await low.click();
    // The two on the court play again at once.
    await expect.poll(moves).toBe(true);
    expect(await says()).toBe('Low graphics: off');
    expect(await page.evaluate(() => [window.heroPictures.low, localStorage['squash.low']].join())).toBe('false,0');
    await page.evaluate(() => localStorage['squash.low'] = 1);
    await page.reload();
    await expect(play).toBeEnabled();
    await play.click();
    await begin(page);
    await page.keyboard.press('Escape');
    const rest = dialog.locator('.court-rest [data-menu=g]');
    await expect(rest).toContainText('Low graphics: on');
    await rest.click();
    await expect(rest).toContainText('Low graphics: off');
    expect(await page.evaluate(() => window.heroPictures.low)).toBe(false);
  }
});

// The owner, 26 Dec 2026: "starting screen too static... should have 2 bots playing with each other".
test('two bots play behind the first screen: they rest behind a dialog and without motion, and leave nothing behind', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const { play, tag, dialog } = await court(page);
  await expect(page.locator('#intro')).toHaveAttribute('data-arena', '');
  const picture = () => page.evaluate(() => { const c = document.querySelector('canvas.hero-field'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 97 ? a : (a * 31 + v) % 1e9, 7); });
  const moves = async () => { const was = await picture(); await page.waitForTimeout(250); return was !== await picture(); };
  // Longer than the hall takes to fill: what still moves are the players.
  await page.waitForTimeout(8500);
  for (let i = 0; i < 4; i++) expect(await moves()).toBe(true);
  await page.locator('.squash-version').click();
  await expect.poll(moves).toBe(false);
  await page.keyboard.press('Escape');
  await expect.poll(moves).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(moves).toBe(false);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(moves).toBe(true);
  // No score of theirs is said, or kept.
  await expect(tag.locator('small')).toHaveText('First to 11 against the bot');
  expect(await page.evaluate(() => localStorage.getItem('squash.best'))).toBeNull();
  await play.click();
  await begin(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  expect(errors).toEqual([]);
});

test('C in the pause changes the level, and asks first when a game would be lost', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog, field } = await match(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await advanceToCall(page, tag, 'Bot serves');
  await page.clock.runFor(700);
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /^Paused · .* · C changes level · R restarts · Q exits$/);
  await page.keyboard.press('c');
  const levels = page.getByRole('dialog', { name: 'Choose a level' });
  await expect(levels.getByRole('button', { name: 'Club' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('3');
  const sure = page.getByRole('dialog', { name: 'Switch to Pro?' });
  await expect(sure).toContainText('This game ends · 0–1 is lost');
  // Keep playing: the game is as it was.
  await page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
  await page.keyboard.press('c');
  await page.keyboard.press('3');
  await expect(sure).toBeVisible();
  // The second half of a double press is not an answer, so wait a moment.
  await page.clock.runFor(500);
  await page.keyboard.press('Enter');
  await expect(sure).toHaveCount(0);
  // The new level's arena first, with Pro picked. Enter starts it.
  await expect(levels.getByRole('button', { name: /^Pro/ })).toHaveAttribute('aria-pressed', 'true');
  await page.clock.runFor(160);
  await page.keyboard.press('Enter');
  await expect(levels).toHaveCount(0);
  await expect(field).toBeFocused();
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 0');
  expect(await page.evaluate(() => localStorage.getItem('squash.best'))).toBeNull();
});

test('R in the pause restarts the match at the same level, and asks first when a game would be lost', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog, field } = await match(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await advanceToCall(page, tag, 'Bot serves');
  await page.clock.runFor(700);
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /^Paused · .* · C changes level · R restarts · Q exits$/);
  const again = dialog.getByRole('button', { name: 'Restart' });
  await expect(again).toBeVisible();
  expect(await dialog.locator('.court-rest').evaluate(box => {
    const r = box.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && [...box.children].every(e => e.getBoundingClientRect().right <= r.right);
  })).toBe(true);
  await page.keyboard.press('r');
  const sure = page.getByRole('dialog', { name: 'Restart the match?' });
  await expect(sure).toContainText('This game ends · 0–1 is lost');
  // Keep playing: the game is as it was, still paused.
  await page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await again.click();
  await expect(sure).toBeVisible();
  // The second half of a double press is not an answer, so wait a moment.
  await page.clock.runFor(500);
  // Space is a play key, and R a habit from play: only Enter says yes.
  await page.keyboard.press('Space');
  await expect(sure).toHaveCount(0);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
  // In a narrow window the choices wrap, and the box grows round them.
  await page.setViewportSize({ width: 600, height: 700 });
  expect(await dialog.locator('.court-rest').evaluate(box => {
    const r = box.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && [...box.children].every(e => { const k = e.getBoundingClientRect(); return k.top >= r.top && k.bottom <= r.bottom && k.right <= r.right; });
  })).toBe(true);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press('r');
  await expect(sure).toBeVisible();
  await page.clock.runFor(500);
  await page.keyboard.press('Enter');
  await expect(sure).toHaveCount(0);
  await expect(field).toBeFocused();
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 0');
  expect(await page.evaluate(() => localStorage.getItem('squash.best'))).toBeNull();
  // With nothing on the board there is nothing to ask.
  await page.keyboard.press('j');
  await page.clock.runFor(700);
  await expect(dialog.locator('.court-key')).toContainText('Club');
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await page.keyboard.press('r');
  await expect(sure).toHaveCount(0);
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
});

test('the drawn front wall clears the top of the window after the zoom', async ({ page }) => {
  const { field } = await match(page);
  for (const [width, height] of [[1905, 848], [1280, 720], [1024, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(550);
    const line = await field.evaluate(canvas => {
      const box = canvas.getBoundingClientRect(), ctx = canvas.getContext('2d');
      const col = ctx.getImageData(Math.floor(canvas.width / 2), 0, 1, canvas.height).data;
      for (let i = 0; i < col.length; i += 4) {
        if (col[i + 1] > 175 && col[i + 3] > 105) return box.top + i / 4 * box.height / canvas.height;
      }
      return -1;
    });
    expect(line).toBeGreaterThan(40);
    expect(line).toBeLessThan(height * .25);
  }
});

test('a failed download keeps the first screen and can be retried', async ({ page }) => {
  // The page asks once by itself, and Play asks again.
  await page.route('**/hero-projects.js*', r => r.abort(), { times: 2 });
  const { play, tag, field } = await court(page);
  await play.click();
  await tag.getByRole('button', { name: 'Retry game' }).click();
  await begin(page);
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
  // A ball that hugs the wall may be swung at and missed. Then the next one is played.
  for (let ball = 1, call = ''; call !== 'You · Drop'; ball++) {
    expect(ball).toBeLessThan(7);
    // A point you win leaves the serve with you, and it waits for J (2.31: more rallies end on the first exchange).
    for (let serve = 0; serve < 4; serve++) {
      await advanceToCall(page, tag, /^Bot (· (?!Missed)|serves)|^Your serve/);
      if (!/^Your serve/.test(await tag.getAttribute('data-call'))) break;
      await page.keyboard.press('j');
      await page.clock.runFor(32);
    }
    // Keep the ball in flight while Playwright reads each armed key.
    await page.keyboard.press('j');
    await page.clock.runFor(32);
    await expect(dialog.locator('kbd.armed')).toHaveText('J');
    await page.keyboard.press('k');
    await page.clock.runFor(32);
    await expect(dialog.locator('kbd.armed')).toHaveText('K');
    await advanceToCall(page, tag, /^You · | · (You|Bot) \+1$|^Let/);
    call = await tag.getAttribute('data-call');
  }
  await expect(dialog.locator('kbd.armed')).toHaveCount(0);
  await expect(page).toHaveURL(/\/squash$/);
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
  // The owner, 25 Dec 2026: "hide squashbot on this page".
  await expect(page.locator('a[href*="squashbot"]')).toHaveCount(0);
});

test('a missed return awards one point, the bot serves, and a second miss pauses the match', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  // The serve is struck 0.4 s after its key (version 2.1), not on it.
  await page.clock.runFor(48);
  await expect(tag).not.toHaveAttribute('data-call', 'Your serve');
  await page.clock.runFor(480);
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await expect(dialog.locator('.court-tip')).toContainText('Tap J once');
  await expect(dialog.getByRole('status')).toHaveText(/You 0, Bot 1/);
  await advanceToCall(page, tag, 'Bot serves');
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 1');
  const paused = 'Paused, you were away · Any play key or Esc resumes · C changes level · R restarts · Q exits';
  await advanceToCall(page, tag, paused);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 2');
  // Outlast a full restart and another missed return (1.5 s did neither).
  await page.clock.runFor(7000);
  await expect(tag).toHaveAttribute('data-call', paused);
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 2');
});

test('R shows the lost point again and V has it reviewed, once a game', async ({ page }) => {
  await page.clock.install();
  await exposed(page);
  // A seed whose first return dies well away from amber, where nobody would call it not up.
  const { tag, dialog } = await match(page, 1733);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  const offer = dialog.locator('.court-again');
  await page.clock.runFor(320);
  // The owner, 25 Dec 2026: "some balls doesnt make sense that a player can review - e.g if it is a simple miss".
  // Nobody was near this ball: it can be seen again, not reviewed.
  await expect(offer.locator('kbd')).toHaveText(['R']);
  await expect(dialog.locator('.court-score')).toHaveText('You 0');
  // The owner, 25 Dec 2026: "reviews and replays cannot skip even in solo". Each plays to its end, whatever is pressed.
  const reach = async call => {
    for (let i = 0; i < 400 && !(typeof call === 'string' ? await tag.getAttribute('data-call') === call : call.test(await tag.getAttribute('data-call'))); i++) await page.clock.fastForward(80);
    await expect(tag).toHaveAttribute('data-call', call);
  };
  // A replay changes nothing, and a key pressed during it does nothing.
  await page.keyboard.press('r');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Replay');
  for (const key of ['j', 'Escape', 'Enter']) {
    await page.keyboard.press(key);
    await page.clock.runFor(160);
    await expect(tag).toHaveAttribute('data-call', 'Replay');
  }
  // Only the tag in the picture says Replay, and the controls are faint for the reel. They still work: Tab or the mouse brings them up.
  await page.clock.runFor(200);
  const controls = dialog.locator('.is-playing b').first();
  await expect(controls).toHaveCSS('opacity', '0.25');
  expect(await tag.evaluate(tag => getComputedStyle(tag, '::after').content)).toBe('none');
  await dialog.getByRole('button', { name: 'Exit game' }).hover();
  await expect(controls).toHaveCSS('opacity', '1');
  await page.mouse.move(400, 300);
  await reach('Two bounces · Bot +1');
  await page.clock.runFor(400);
  await expect(controls).toHaveCSS('opacity', '1');
  await expect(dialog.locator('.court-left')).toHaveText('V Reviews You 1 Bot 1');
  // V on the plain miss says why not, starts nothing and costs nothing.
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Nothing to review · You were not held up');
  await expect(dialog.locator('.court-left')).toHaveText('V Reviews You 1 Bot 1');
  await expect(offer.locator('kbd')).toHaveText(['R']);
  // The bot serves, and this time amber is held up for a moment on the way to the ball. (W is a key pressed, so
  // that a second lost point does not pause the match as "away".) That is a question: V is offered.
  await heldUp(page, true);
  await page.keyboard.press('w');
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await page.clock.runFor(320);
  await expect(offer.locator('kbd')).toHaveText(['R', 'V']);
  // Too short a hold-up for a let: the call stands and the review is spent.
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Player review');
  await page.keyboard.press('Escape');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Player review');
  await reach(/^Decision stands · No let/);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await expect(offer.locator('kbd')).toHaveText(['R']);
  await expect(dialog.locator('.court-left')).toHaveText('V Reviews You 0 Bot 1');
  // The point has been reviewed, and there is no review left either.
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).not.toHaveAttribute('data-call', 'Player review');
  await advanceToCall(page, tag, 'Bot serves');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 2');
});

// The owner, 26 Dec 2026: "final points should also allowed to be reviewed".
test('the last point can be reviewed from the result card, and an overturned call gives the game back', async ({ page }) => {
  await page.clock.install();
  await exposed(page);
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.evaluate(() => { Object.assign(window.squashTest.game, { points: 5, bot: 10 }); });
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  // Held up for .19 s with the ball in reach: a let by the true measurements (over .15 s). The judge on court reads it
  // about one deviation short (his error is fixed here), so he calls the lost ball, and the review gives the let.
  await heldUp(page, false, .19);
  await page.evaluate(() => { Object.assign(window.squashTest.game, { could: 1, spare: .3, peek: () => .5 }); });
  await advanceToCall(page, tag, 'Two bounces · Bot wins');
  await page.clock.runFor(600);
  // A play key goes straight to the card. The card offers the review.
  await page.keyboard.press('w');
  await page.clock.runFor(160);
  const card = dialog.locator('.court-sum');
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Review the last call' })).toBeVisible();
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Player review');
  await expect(card).toHaveCount(0);
  for (let i = 0; i < 400 && await tag.getAttribute('data-call') !== 'Let'; i++) await page.clock.fastForward(80);
  await expect(tag).toHaveAttribute('data-call', 'Let');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 10');
  await expect(dialog.locator('.court-sum, .court-bar')).toHaveCount(0);
  await expect(dialog.locator('.court-move')).toHaveCount(1);
});

test('a review runs once and ends on the decision card, with the panels out of the way', async ({ page }) => {
  await page.clock.install();
  await exposed(page);
  const { tag, dialog, field } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  // Amber is held up for a moment on the way to the bot's return: a plain miss would have no review.
  await heldUp(page, false);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await page.clock.runFor(1000);
  await page.keyboard.press('v');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', 'Player review');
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
  // What the card says: the hold-up was too short, so no let, and whose point that makes it.
  await page.evaluate(() => {
    const write = CanvasRenderingContext2D.prototype.fillText;
    window.written = new Set();
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { window.written.add(text); return write.call(this, text, ...at); };
  });
  // Its parts arrive one after the other; the last, the reason, is whole after 1.16 s.
  await page.clock.runFor(1300);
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
      // The badge heads the card (version 2.6): it stands at the top centre, and nothing else is lit near an edge.
      if (y > height * .8 || y < height * .2 && Math.abs(x - width / 2) > width * .08) edge++;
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
    window.robot = setInterval(() => {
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
  // The match goes on, so no goal at a level is named yet.
  await expect(dialog.locator('.court-goal')).toHaveCount(0);
  await expect(dialog.locator('.court-sum')).toContainText(/Dives\s\d+/);
  await expect(dialog.locator('.court-sum')).toContainText(/Volleys\s*\d+ of \d+\s*\d+ of \d+/);
  // Escape goes on to the next game, which is paused; it does not throw the match away.
  await page.evaluate(() => clearInterval(window.robot));
  await page.keyboard.press('Escape');
  await page.clock.runFor(400);
  await expect(dialog.locator('.court-sum')).toHaveCount(0);
  await expect(dialog.locator('.court-rest')).toContainText('Resume');
  await expect(dialog.locator('.court-bot')).toHaveText('Bot 0');
  expect(errors).toEqual([]);
});

test('a serve picked on the way to the other box and a buffered return both play once', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  const cue = dialog.locator('.court-cue');
  await expect(cue).toHaveText(/choose your box/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('k');
  await expect(cue).toHaveText(/choose your box/);
  await page.keyboard.press('a');
  await page.clock.runFor(160);
  await expect(tag).toHaveAttribute('data-call', /Left box/);
  await page.keyboard.press('j');
  await expect(cue).toHaveText('Serve queued · Your opponent is getting ready');
  // Not yet: the walk, and then a moment for the receiver.
  await page.clock.runFor(1500);
  await expect(tag).toHaveAttribute('data-call', /Left box/);
  await page.clock.runFor(1500);
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await page.keyboard.press('k');
  await expect(cue).toHaveText('Drop queued');
  await expect(dialog.locator('kbd.armed')).toHaveText('K');
  await page.keyboard.press('j');
  await expect(cue).toHaveText('Drive queued');
  await advanceToCall(page, tag, /Ready · Drive/);
  await expect(dialog.locator('kbd.armed')).toHaveText('J');
});

test('a point winner can queue the next serve without hiding the call or bypassing alternation', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog } = await match(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  // Play until you win a rally you served: each ball is answered a third of a second after the bot's hit.
  const cue = dialog.locator('.court-cue');
  let was = '', call = '', wait = 0, served = false, n = 0;
  for (let i = 0; i < 4000 && !(served && /^Two bounces · You \+1$/.test(call)); i++) {
    if (/^Your serve ·|Press J|^Paused/.test(call)) await page.keyboard.press('j');
    if (call !== was) {
      if (/ serve/.test(call)) served = /^Your/.test(call);
      if (/^Bot (·|serves)/.test(call)) wait = 5;
      was = call;
    }
    if (wait && !--wait) await page.keyboard.press('ji'[n++ % 2]);
    await page.clock.fastForward(80);
    call = await tag.getAttribute('data-call');
  }
  await expect(tag).toHaveAttribute('data-call', 'Two bounces · You +1');
  // The point is added when the flying +1 lands.
  const won = 'You ' + (+(await dialog.locator('.court-score').textContent()).slice(4) + 1);
  // A shot worth seeing again may be replayed first. The prompt comes after it.
  for (let i = 0; i < 90 && await cue.textContent() !== 'J to queue a serve'; i++) await page.clock.fastForward(80);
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
  await advanceToCall(page, tag, 'Your serve');
  await expect(dialog.locator('kbd.armed')).toHaveCount(0);
  await expect(dialog.locator('.court-score')).toHaveText(won);
});

test('desktop keys aim a drive across the court and change sides before contact', async ({ page }) => {
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  // A ball that hugs the wall may be swung at and missed. Then the next one is played.
  for (let ball = 1, call = '', shot; call !== 'You · ' + shot; ball++) {
    expect(ball).toBeLessThan(7);
    await botHits(page, tag);
    await page.keyboard.press('a');
    await expect(dialog.locator('[data-aim].armed')).toHaveText('A');
    await page.keyboard.press('j');
    await expect(tag).toHaveAttribute('data-call', /^Ready · (Crosscourt|Drive) ←$/);
    const left = await tag.getAttribute('data-call');
    await page.keyboard.press('d');
    await expect(tag).toHaveAttribute('data-call', /^Ready · (Crosscourt|Drive) →$/);
    shot = (await tag.getAttribute('data-call')).split(' ')[2];
    expect(left.split(' ')[2]).not.toBe(shot);
    // It may end in a call instead, as when the bot is in the way.
    await expect(tag).toHaveAttribute('data-call', /^You · | · (You|Bot) \+1$|^Let/);
    call = await tag.getAttribute('data-call');
    // A loose crosscourt met in front of the T is volleyed, and the call says so (2.31).
    if (/^You · (?!Missed|Hit)/.test(call)) expect(call.replace(/^You · Volley (\w)/, (_, c) => 'You · ' + c.toUpperCase())).toBe('You · ' + shot);
    if (/^You · Volley /.test(call)) call = 'You · ' + shot;
  }
  await expect(dialog.locator('.armed')).toHaveCount(0);
});

test('you serve first with a choice of serve, and the board shows legs and no shot speed', async ({ page }) => {
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', 'You are amber, on the right · Press J to serve');
  await expect(dialog.locator('.court-key')).toHaveText('Game to 11 · You serve');
  await expect(dialog.locator('kbd.tip')).toHaveText(['J']);
  await expect(dialog.locator('.court-pace')).toHaveText('');
  await page.keyboard.press('l');
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await expect(dialog.locator('.court-pace')).toHaveText('');
  await expect(dialog.locator('.court-legs i')).toHaveCount(2);
  // The rally is counted on the wall, and the reviews wait for a pause or a call to look at.
  await expect(dialog.locator('.court-rally')).toBeHidden();
  await expect(dialog.locator('.court-left')).toHaveCSS('opacity', '0');
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
});

test('the Club coach lights a key without moving the keys, and Competitive has no coach', async ({ page }) => {
  const { play, tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(dialog.locator('.court-tip')).toHaveText('Coach: J is the safe serve. L and I can miss');
  const keyU = dialog.locator('kbd', { hasText: 'U' });
  const before = await keyU.boundingBox();
  await botHits(page, tag);
  await expect(dialog.locator('.court-tip')).toHaveText(/\w+\. \w+/);
  await expect(dialog.locator('kbd.tip')).not.toHaveCount(0);
  expect(await keyU.boundingBox()).toEqual(before);
  await dialog.getByRole('button', { name: 'Exit game' }).click();
  await page.locator('.squash-keys').getByRole('button', { name: 'Competitive' }).click();
  await play.click();
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
  await expect(dialog.locator('.court-tip')).toHaveText('The coach picks shots at Club only');
  await botHits(page, tag);
  await expect(dialog.locator('.court-tip')).toHaveText('');
  await expect(dialog.locator('kbd.tip')).toHaveCount(0);
});

// Owner's list, 25 Dec 2026: How to play from inside the match. The match waits under it, paused, exactly as it was.
test('H opens How to play from a pause, and closing it goes back to the same match', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/squash');
  await page.getByRole('button', { name: 'Play game' }).click();
  const how = page.locator('dialog.how[open]'), tag = page.locator('.hero-find__caption').last(), dialog = page.locator('dialog.court-focus');
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await botHits(page, tag);
  await page.keyboard.press('h');
  await expect(how).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  const rally = await dialog.locator('.court-rally').textContent();
  for (const line of ['.court-key', '.court-left']) await expect(dialog.locator(line)).toHaveCSS('opacity', '1');
  await expect(dialog.locator('.court-rest').getByRole('button', { name: 'How to play' })).toBeVisible();
  await page.keyboard.press('h');
  await expect(how).toBeVisible();
  // One lesson, then Escape to the list, and Escape to the match.
  await page.keyboard.press('Enter');
  await expect(how).toHaveAttribute('data-view', 'step');
  await page.keyboard.down('d');
  await expect(how.locator('.how-keys.ok')).toBeVisible({ timeout: 20000 });
  await page.keyboard.up('d');
  await page.keyboard.press('Escape');
  await expect(how).toHaveAttribute('data-view', 'home');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(how).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await expect(dialog.locator('.court-rally')).toHaveText(rally);
  await expect(dialog.locator('canvas')).toBeFocused();
  await page.keyboard.press('j');
  await expect(tag).not.toHaveAttribute('data-call', /^Paused/);
  expect(errors).toEqual([]);
});

// The owner, 26 Dec 2026: "pressing esc twice should resume the game". It threw the match away before.
test('Escape pauses, Escape again resumes the same rally with the same score, and a held Escape does not flicker', async ({ page }) => {
  await page.clock.install();
  const { tag, dialog, field } = await match(page), call = () => tag.getAttribute('data-call');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.keyboard.press('j');
  await page.clock.runFor(48);
  await advanceToCall(page, tag, 'Two bounces · Bot +1');
  await advanceToCall(page, tag, 'Bot serves');
  await page.clock.runFor(1800);
  const card = dialog.locator('.court-rest'), rally = await dialog.locator('.court-rally').textContent(), was = await call();
  const same = async () => { await expect(dialog.locator('.court-bot')).toHaveText('Bot 1'); await expect(dialog.locator('.court-rally')).toHaveText(rally); };
  const press = async (ms = 400) => { await page.keyboard.press('Escape'); await page.clock.runFor(ms); };
  for (let i = 0; i < 2; i++) {
    await press();
    await expect(tag).toHaveAttribute('data-call', /^Paused/);
    await expect(card).toHaveText('PausedJEscResumeCChange levelRRestartHHow to playGLow graphics: offQExit gameNVersion ' + await page.evaluate(() => window.heroPictures.version) + ' What’s new');
    await same();
    // On again, after the count of three, with nobody's shot picked.
    await press(100);
    await expect(card).toBeEmpty();
    expect(await call()).toBe(was);
    await expect(field).toBeFocused();
    await same();
  }
  // A double tap is one pause.
  await press(100);
  await press();
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  // Held down it is one press, in the pause and in play.
  for (const on of [true, false]) {
    for (let i = 0; i < 12; i++) { await page.keyboard.down('Escape'); await page.clock.runFor(100); await expect(card).toHaveText(on ? '' : /Resume/); }
    await page.keyboard.up('Escape');
  }
  // How to play is not needed for this: a box over the pause takes one Escape, and the next one goes on.
  await page.keyboard.press('c');
  const levels = page.getByRole('dialog', { name: 'Choose a level' });
  await expect(levels).toBeVisible();
  await press();
  await expect(levels).toHaveCount(0);
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await press(100);
  await expect(card).toBeEmpty();
  await same();
  // Q is nothing in play. In the pause it asks first, since there is a point to lose.
  await page.keyboard.press('q');
  await page.clock.runFor(100);
  await expect(dialog).toBeVisible();
  await expect(card).toBeEmpty();
  await press();
  await page.keyboard.press('q');
  const sure = page.getByRole('dialog', { name: 'Exit the match?' });
  await expect(sure).toContainText('This game ends · 0–1 is lost');
  await press();
  await expect(sure).toHaveCount(0);
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await page.keyboard.press('q');
  await page.clock.runFor(500);
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play game' })).toBeFocused();
});

// The owner, 26 Dec 2026: "when pressing esc i want to see the version number and dev notes".
test('the pause names the version, N opens the developer notes over it, and Escape there goes back to the pause', async ({ page }) => {
  const { tag, dialog, field } = await match(page), news = page.getByRole('dialog', { name: 'What’s new' }), all = news.locator('.squash-latest .squash-all');
  await botHits(page, tag);
  await page.keyboard.press('n');
  await expect(news).toBeHidden();
  await page.keyboard.press('Escape');
  const link = dialog.locator('.court-rest').getByRole('button', { name: 'What’s new' }), paused = () => expect(tag).toHaveAttribute('data-call', /^Paused/);
  await expect(link).toContainText('Version ' + await page.evaluate(() => window.heroPictures.version));
  const rally = await dialog.locator('.court-rally').textContent();
  for (const [open, close] of [
    [() => page.keyboard.press('n'), () => page.keyboard.press('Escape')],
    [() => link.click(), () => news.getByRole('button', { name: 'Close' }).click()],
    [() => link.click(), () => page.mouse.click(5, 5)]
  ]) {
    await open();
    await expect(all).toBeVisible();
    await expect(news.getByRole('button', { name: 'Developer notes' })).toHaveAttribute('aria-pressed', 'true');
    await close();
    await expect(news).toBeHidden();
    await expect(field).toBeFocused();
    await paused();
    await expect(dialog.locator('.court-rally')).toHaveText(rally);
  }
  // Two quick Escapes in the notes are one: the second is not a resume.
  await page.keyboard.press('n');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(news).toBeHidden();
  await paused();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(tag).not.toHaveAttribute('data-call', /^Paused/);
  // On the first screen the same box still opens on the short list.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await page.keyboard.press('q');
  if (await page.getByRole('dialog', { name: 'Exit the match?' }).isVisible()) { await page.waitForTimeout(500); await page.keyboard.press('Enter'); }
  await expect(dialog).toHaveCount(0);
  await page.locator('.squash-version').click();
  await expect(news).toBeVisible();
  await expect(all).toBeHidden();
});

test('Space dives, the arrows move, and Escape and J end a pause', async ({ page }) => {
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
  await expect(tag).toHaveAttribute('data-call', 'Paused · Any play key or Esc resumes · C changes level · R restarts · Q exits');
  await expect(field).toBeFocused();
  // A click on Resume is the J key, and the keys are back on the court.
  await expect(dialog.locator('.court-rest button')).toHaveCount(7);
  // Low graphics, by its button and by G: it stays paused, and the choice is kept.
  const low = dialog.locator('.court-rest').getByRole('button', { name: 'Low graphics' }), kept = () => page.evaluate(() => [window.heroPictures.low, localStorage['squash.low']].join());
  await low.click();
  await expect(low).toHaveAttribute('aria-pressed', 'true');
  await expect(low).toContainText('Low graphics: on');
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  expect(await kept()).toBe('true,1');
  await page.keyboard.press('g');
  await expect(low).toHaveAttribute('aria-pressed', 'false');
  expect(await kept()).toBe('false,0');
  await dialog.locator('.court-rest').getByRole('button', { name: 'Resume' }).click();
  await expect(tag).not.toHaveAttribute('data-call', /Paused/);
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('j');
  await expect(tag).not.toHaveAttribute('data-call', /Paused/);
  await page.keyboard.press('Escape');
  await expect(tag).toHaveAttribute('data-call', /Paused/);
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(tag).not.toHaveAttribute('data-call', /Paused/);
  await expect(field).toBeFocused();
});

test('the laptop layout keeps the score and every key visible', async ({ page }) => {
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.setViewportSize({ width: 1024, height: 640 });
  // Twelve play keys (E has its own since 2.32) and the warm-up's Y, which is hidden in the match.
  await expect(dialog.locator('.court-help kbd')).toHaveCount(13);
  await expect.poll(() => dialog.evaluate(d => {
    const map = Object.fromEntries([...d.querySelectorAll('kbd')].map(k => [k.textContent, k.getBoundingClientRect()]));
    return map.W.y >= d.querySelector('.court-legend').getBoundingClientRect().bottom && map.Space.right < map.E.x && map.W.y < map.S.y && map.A.x < map.S.x && map.S.x < map.D.x &&
      map.U.y < map.J.y && map.I.y < map.K.y && map.J.x < map.K.x && map.K.x < map.L.x;
  })).toBe(true);
  const mute = dialog.getByRole('button', { name: 'Mute sound' });
  await mute.click();
  await dialog.getByRole('button', { name: 'Unmute sound' }).click();
  await expect(dialog.locator('canvas')).toBeFocused();
  await expect.poll(() => dialog.evaluate(d => {
    const box = selector => d.querySelector(selector).getBoundingClientRect();
    const keys = [...d.querySelectorAll('.court-help span, .court-help kbd')].map(k => k.getBoundingClientRect()).filter(r => r.width);
    return keys.length > 20 && box('.court-key').right < box('b').left && box('small').right < innerWidth / 3 &&
      box('.court-help').left > innerWidth * .65 && keys.every(r =>
      r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > box('small').bottom);
  })).toBe(true);
});

test('the warm-up: its music starts with the first key, Play carries it on, J is a drive, Y counts it out, and Music turns it off for good', async ({ page }) => {
  const loads = matchLoads(page), music = () => loads.filter(file => /\/audio\/music\//.test(file)).length;
  const { dialog } = await court(page), tag = page.locator('.hero-find__caption'), button = dialog.getByRole('button', { name: 'Music' }), first = page.locator('.squash-music');
  await expect(first).toHaveAccessibleName('Music mid');
  expect(music()).toBe(0);
  await page.keyboard.press('1');
  await expect.poll(music).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const asked = music();
  await page.keyboard.press('Enter');
  await expect(tag).toHaveAttribute('data-call', 'Warm-up');
  const start = dialog.getByRole('button', { name: 'Start match' });
  await expect(start).toBeVisible();
  await expect(dialog.locator('.court-key')).toHaveText('');
  await expect(dialog.locator('.is-playing small')).toHaveClass(/warm/);
  await expect(dialog.locator('.is-playing small')).toHaveAttribute('data-clock', /^Match in (1:00|0:5\d)$/);
  expect(music()).toBe(asked);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('squash.music'))).toBe('0');
  await dialog.locator('canvas').focus();
  await page.keyboard.press('j');
  await expect(dialog.locator('.is-playing small')).toHaveClass(/warm/);
  await page.keyboard.press('y');
  await expect(tag).toHaveAttribute('data-call', /Press J to serve/, { timeout: 8000 });
  await expect(dialog.locator('.court-score')).toHaveText(/0/);
  // The next visit: the switch is as it was left, and nothing is fetched.
  await page.reload();
  await expect(first).toHaveAccessibleName('Music off');
  const before = music();
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect(tag).toHaveAttribute('data-call', 'Warm-up');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(music()).toBe(before);
  // The button does what Y does.
  await start.click();
  await expect(start).toBeHidden();
  await expect(tag).toHaveAttribute('data-call', /Press J to serve/, { timeout: 8000 });
});

// The gain the music is played at, for the test only.
const listen = page => page.addInitScript(() => {
  const make = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function (el) {
    const from = make.call(this, el), join = from.connect;
    from.connect = function (to) { window.tuneGain = to.gain; window.tunes = (window.tunes || 0) + 1; return join.apply(from, arguments); };
    return from;
  };
});
const playedAt = page => expect.poll(() => page.evaluate(() => +(window.tuneGain?.value ?? -1).toFixed(2)));

test('the music before the warm-up has a level of its own: heard at once, by mouse and by keys, kept, and at nothing it is off', async ({ page }) => {
  await listen(page);
  const { dialog, field } = await court(page), first = page.locator('.squash-music'), level = page.locator('.squash-top').getByRole('slider', { name: 'Music level' });
  await expect(level).toHaveValue('0.7');
  await page.keyboard.press('1');
  await playedAt(page).toBe(.22);
  // The arrows on the slider are the slider's: the picked level of play stays.
  await level.focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
  await playedAt(page).toBe(.28);
  await expect(page.locator('.squash-keys [data-level]').first()).toHaveAttribute('aria-pressed', 'true');
  // By the mouse, and it does not take the focus.
  await page.getByRole('button', { name: 'Play game' }).focus();
  const at = async (on, x) => { const b = await on.boundingBox(); await page.mouse.click(b.x + x * b.width, b.y + b.height / 2); };
  await at(level, .99);
  await playedAt(page).toBe(.44);
  await expect(first).toHaveAccessibleName('Music high');
  await expect(level).not.toBeFocused();
  await at(level, .01);
  await expect(first).toHaveAccessibleName('Music off');
  await playedAt(page).toBe(0);
  await first.click();
  await expect(level).toHaveValue('1');
  await playedAt(page).toBe(.44);
  // Into the warm-up, on the same track.
  await page.getByRole('button', { name: 'Play game' }).focus();
  await page.keyboard.press('Enter');
  const inside = dialog.getByRole('slider', { name: 'Music level' });
  await expect(inside).toHaveValue('1');
  await at(inside, .5);
  await expect(inside).toHaveValue('0.5');
  await playedAt(page).toBe(.11);
  await expect(field).toBeFocused();
  await expect(page.locator('.hero-find__caption')).toHaveAttribute('data-call', 'Warm-up');
  // The arrows and A and D are the court's.
  for (const key of ['ArrowRight', 'd', 'a']) await page.keyboard.press(key);
  await expect(inside).toHaveValue('0.5');
  expect(await page.evaluate(() => window.tunes)).toBe(1);
  // It leaves with the warm-up.
  await page.keyboard.press('y');
  await expect(inside).toBeHidden();
  await expect(dialog.getByRole('slider', { name: 'Volume' })).toBeVisible();
  await page.reload();
  await expect(level).toHaveValue('0.5');
  await page.keyboard.press('1');
  await playedAt(page).toBe(.11);
});

test('the marker speaks from the site’s own clips, and Voice turns it off for good', async ({ page }) => {
  const clips = [], bad = [];
  page.on('response', r => { if (/\/assets\/audio\//.test(r.url())) (r.ok() ? clips : bad).push(new URL(r.url()).pathname); });
  page.on('pageerror', e => bad.push(e.message));
  const { tag, dialog } = await match(page);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  const voice = dialog.getByRole('button', { name: 'Voice' });
  await expect(voice).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => clips.length).toBeGreaterThan(10);
  expect(clips.every(file => /^\/assets\/audio\/(marker|crowd|court)\/[\w-]+\.mp3$/.test(file))).toBe(true);
  expect(bad).toEqual([]);
  await voice.click();
  await expect(voice).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('squash.voice'))).toBe('0');
  // A new visit keeps the choice and fetches no clip.
  await page.reload();
  clips.length = 0;
  await match(page);
  await expect(voice).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('j');
  await expect(tag).toHaveAttribute('data-call', 'Your serve');
  await page.waitForTimeout(1500);
  // The applause is not the marker's: it is still fetched with only the Voice off.
  expect(clips.filter(file => !/\/audio\/(crowd|court)\//.test(file))).toEqual([]);
});

test('the first screen links to the voice credit, and Enter pressed with Play game does no harm', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/squash');
  const credit = page.getByRole('link', { name: 'Marker’s voice: credits' });
  await expect(credit).toBeVisible();
  const text = await page.request.get(await credit.evaluate(a => a.href));
  expect(text.ok()).toBe(true);
  expect(await text.text()).toContain('CC BY 4.0');
  await page.waitForFunction(() => window.heroPictures?.projects);
  // Both in one frame, before the match has drawn anything.
  await page.evaluate(() => {
    document.querySelector('.court-play').click();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await begin(page);
  await expect(page.locator('.hero-find__caption')).toHaveAttribute('data-call', /Press J/);
  expect(errors).toEqual([]);
});

test('the first screen names the version of the match, and a click lists what changed', async ({ page }) => {
  const bad = [];
  page.on('pageerror', e => bad.push(e.message));
  await page.goto('/squash');
  const version = page.locator('.squash-version'), news = page.getByRole('dialog', { name: 'What’s new' });
  await expect(page.getByRole('button', { name: 'Play game' })).toBeEnabled();
  // The number is the loaded match's own.
  await expect.poll(() => page.evaluate(() => window.heroPictures.version)).toMatch(/^\d+\.\d+(\.\d+)?$/);
  const own = await page.evaluate(() => window.heroPictures.version);
  await expect(version).toHaveText('Version ' + own + ' · What’s new');
  await expect(news).toBeHidden();
  await version.click();
  await expect(news).toBeVisible();
  await expect(news.locator('h3').first()).toContainText(own.split('.').slice(0, 2).join('.'));
  expect(await news.evaluate(box => {
    const r = box.getBoundingClientRect();
    return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  })).toBe(true);
  // The list is a player's: a few lines a release. Developer notes shows every change in their place, and back.
  const dev = news.getByRole('button', { name: 'Developer notes' }), latest = news.locator('.squash-latest');
  await expect(latest.locator('ul:not(.squash-all)')).toBeVisible();
  await expect(latest.locator('.squash-all')).toBeHidden();
  await dev.click();
  await expect(dev).toHaveAttribute('aria-pressed', 'true');
  await expect(latest.locator('.squash-all')).toBeVisible();
  await expect(latest.locator('ul:not(.squash-all)')).toBeHidden();
  expect(await latest.locator('.squash-all li').count()).toBeGreaterThan(await latest.locator('ul:not(.squash-all) li').count());
  await dev.click();
  await expect(dev).toHaveAttribute('aria-pressed', 'false');
  await expect(latest.locator('.squash-all')).toBeHidden();
  // No match starts behind it. A click opened it, so Escape leaves the focus on Play game.
  await page.keyboard.press('Escape');
  await expect(news).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play game' })).toBeFocused();
  await expect(page.locator('dialog.court-focus')).toHaveCount(0);
  await version.click();
  await news.getByRole('button', { name: 'Close' }).click();
  await expect(news).toBeHidden();
  expect(bad).toEqual([]);
});

// A blind reviewer, 26 Dec 2026: What's new opened, closed, and Enter as Play game says: the same card opened again.
test('Enter starts the match after a card is closed, and a card reached with Tab has its button back', async ({ page }) => {
  const { play, dialog } = await court(page), version = page.locator('.squash-version'), how = page.locator('.squash-learn button'), card = page.locator('dialog[open]:not(.court-focus)');
  // How to play takes no Escape in a page's first 300 ms: it reads as the one that has just left a step.
  await page.waitForFunction(() => performance.now() > 500);
  for (const open of [() => version.click(), () => how.click(), () => page.keyboard.press('h')]) {
    await open();
    await expect(card).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(play).toBeFocused();
  }
  // Somebody on the keys alone goes on from where he was, and Enter there is that button's.
  await how.focus();
  await page.keyboard.press('Tab');
  await expect(version).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(version).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  // The label stays dark under the mouse.
  await play.hover();
  await expect(play).toHaveCSS('color', 'rgb(5, 25, 35)');
  await version.click();
  await page.keyboard.press('Escape');
  await expect(play).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(card).toHaveCount(0);
});

// The owner, 25 Dec 2026: "let players choose colour".
test('your colour is a row on the first screen: one stop for Tab, the arrows along it, worn at once and kept', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { tag, play, dialog } = await court(page);
  const row = page.getByRole('radiogroup', { name: 'Your colour' }), hue = name => row.getByRole('radio', { name });
  await expect(row.getByRole('radio')).toHaveCount(5);
  await expect(hue('Amber')).toBeChecked();
  await page.getByRole('radio', { name: 'Best of 3' }).focus();
  await page.keyboard.press('Tab');
  await expect(hue('Amber')).toBeFocused();
  // Round the end of the row and back again.
  for (const [key, name] of [['ArrowLeft', 'Pink'], ['ArrowRight', 'Amber'], ['ArrowRight', 'Lemon'], ['ArrowRight', 'Blue']]) {
    await page.keyboard.press(key);
    await expect(hue(name)).toBeFocused();
    await expect(hue(name)).toBeChecked();
    await expect(row.getByRole('radio', { checked: true })).toHaveCount(1);
  }
  const score = dialog.locator('.court-score'), colour = value => expect(dialog).toHaveCSS('--you', value);
  // A click picks too, and Enter plays from there.
  await hue('Lilac').click();
  await expect(hue('Lilac')).toBeChecked();
  await page.keyboard.press('Enter');
  await colour('#d2b8ff');
  await expect(tag).toHaveAttribute('data-call', /^You are lilac, on the right/);
  await page.reload();
  await expect(hue('Lilac')).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(tag).toHaveAttribute('data-call', /^You are lilac/);
  await expect(score).toBeVisible();
  expect(errors).toEqual([]);
});

test('the first screen says how to start: Enter or P plays, and 1 to 4 pick the level', async ({ page }) => {
  const bad = [];
  page.on('pageerror', e => bad.push(e.message));
  const { tag, play, dialog } = await court(page);
  const keys = page.locator('.squash-keys');
  await expect(keys).toHaveText('Choose a court 1ClubEasy2CompetitiveMedium3ProHard4ChampionVery hard');
  await expect(page.locator('.squash-how')).toHaveText('WASDMoveJIUOKLShotsEVolleySpaceDiveEscPause');
  const popup = dialog.locator('.court-pick'), lit = name => expect(keys.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
  for (const key of ['p', 'Enter']) {
    await page.locator('body').click({ position: { x: 5, y: 300 } });
    await page.keyboard.press(key);
    await begin(page);
    await expect(tag).toHaveAttribute('data-call', /Press J/);
    await page.keyboard.press('Escape');
    await expect(tag).toHaveAttribute('data-call', /^Paused/);
    await page.waitForTimeout(400);
    await page.keyboard.press('q');
    await expect(dialog).toHaveCount(0);
  }
  // Enter on a link in focus is the link's, and a key typed in the list of changes is not for the match.
  await page.locator('.squash-version').click();
  await page.keyboard.press('2');
  await page.keyboard.press('p');
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Escape');
  // A digit picks that level and starts nothing, and so do the arrows. Enter on Play plays it.
  await play.focus();
  await page.keyboard.press('2');
  await lit('Competitive');
  await page.keyboard.press('ArrowRight');
  await lit('Pro');
  await page.keyboard.press('b');
  await expect(page.getByRole('radio', { name: 'Best of 5' })).toBeChecked();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Enter');
  await begin(page);
  expect(await page.evaluate(() => window.heroPictures.bestOf)).toBe(5);
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('j');
  await expect(dialog.locator('.court-key')).toContainText('Pro');
  // A click on a card picks it too, and Enter plays from there.
  await tag.getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toHaveCount(0);
  await keys.getByRole('button', { name: 'Competitive' }).click();
  await lit('Competitive');
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await expect(popup).toHaveCount(0);
  await page.keyboard.press('j');
  await expect(dialog.locator('.court-key')).toContainText('Competitive');
  await tag.getByRole('button', { name: 'Exit game' }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('4');
  await lit('Champion');
  await page.keyboard.press('Enter');
  await expect(tag).toHaveAttribute('data-call', /Press J/);
  await page.keyboard.press('j');
  await expect(dialog.locator('.court-key')).toContainText('Champion');
  expect(bad).toEqual([]);
});

// The owner, 25 Dec 2026: "remove the header on my squash game. give an option to make it full screen also".
test('the squash page shows no site bar, has a way home, and F or a button takes the whole screen', async ({ page }) => {
  const bad = [];
  page.on('pageerror', e => bad.push(e.message));
  const { play, dialog } = await court(page);
  for (const part of ['#header', '#nav']) await expect(page.locator(part)).toBeHidden();
  await expect(page.locator('.squash-home')).toHaveAttribute('href', '/');
  expect(await page.locator('#intro').evaluate(stage => Math.round(stage.getBoundingClientRect().top))).toBe(0);
  const wide = page.locator('.squash-full'), on = () => page.evaluate(() => !!document.fullscreenElement);
  await expect(wide).toHaveText('Full screenF');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('f');
  await expect.poll(on).toBe(true);
  await expect(wide).toHaveText('Leave full screenF');
  await expect(wide).toHaveAttribute('aria-pressed', 'true');
  await wide.click();
  await expect.poll(on).toBe(false);
  // In a match the button is beside the sound, and F still works.
  await play.click();
  await begin(page);
  const big = dialog.getByRole('button', { name: 'Full screen' });
  await expect(big).toBeVisible();
  await big.click();
  await expect.poll(on).toBe(true);
  await expect(big).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('f');
  await expect.poll(on).toBe(false);
  await expect(dialog).toBeVisible();
  // The owner, 25 Dec 2026: "from full screen - esc should pause instead of exiting full screen". Where the
  // browser takes full screen away itself (it does on Escape where a page cannot keep the key), the match pauses.
  const tag = page.locator('.hero-find__caption');
  await big.click();
  await expect.poll(on).toBe(true);
  // Before the first serve the match is waiting already, so a point is started.
  await page.keyboard.press('j');
  await expect(tag).not.toHaveAttribute('data-call', /Press J|^Paused/);
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(on).toBe(false);
  await expect(tag).toHaveAttribute('data-call', /^Paused/);
  await expect(dialog).toBeVisible();
  // Left by F, the match goes on.
  await page.keyboard.press('j');
  await expect(tag).not.toHaveAttribute('data-call', /^Paused/);
  await page.keyboard.press('f');
  await expect.poll(on).toBe(true);
  await page.keyboard.press('f');
  await expect.poll(on).toBe(false);
  await expect(tag).not.toHaveAttribute('data-call', /^Paused/);
  expect(bad).toEqual([]);
});

// How to play (version 2.3). Owner, 25 Dec 2026: "tutorial should let them control something that continously
// replays. i feel its still too overwhelming". A step is one moment of real play that loops by itself and is taken
// over by its key. A replay that no longer ends as recorded is left out, so the counts below also say that every
// recorded moment still plays on this build of the match: when they fail after a change to the play, record again.
// Fifth design (25 Dec 2026, late; owner: "the tutorial page needs to be better designed and grouped, maybe all grids at
// the start looks ugly"): the steps are a list in three groups, and one court beside it plays the row pointed at.
test('How to play opens on a grouped list beside one court, shows a step once and hands it over, and keeps a tick for each step done', async ({ page }) => {
  test.setTimeout(300000);
  const lessons = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../assets/data/squash-lessons.json'), 'utf8'));
  const asked = [], errors = [];
  page.on('request', r => asked.push(r.url()));
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/squash');
  await expect(page.locator('.court-play')).toBeEnabled();
  const card = page.locator('.squash-learn');
  await expect(card.locator('h2')).toHaveText('How to play');
  await expect(card.locator('li')).toHaveText(['Move', 'Serve', 'Hit it back']);
  await expect(card.locator('li.seen')).toHaveCount(0);
  // Nothing of it comes with the page.
  expect(asked.filter(url => /squash-(tutorial|lessons)/.test(url))).toEqual([]);
  const before = asked.length;
  await page.keyboard.press('h');
  const box = page.locator('dialog.how[open]'), state = () => page.evaluate(() => window.heroPictures.how.state());
  // The list. A replay that no longer ends as recorded has its row hidden, so these counts also say that every
  // recorded moment still plays on this build of the match: when they fail after a change to the play, record again.
  await page.waitForFunction(() => window.heroPictures.how?.state().ready, null, { timeout: 30000 });
  await expect(box).toHaveAttribute('data-view', 'home');
  await expect(box.locator('.how-basics .how-tile:visible')).toHaveCount(3);
  await expect(box.locator('.how-shots .how-tile:visible')).toHaveCount(7);
  expect(lessons.more.length).toBe(7);
  // Three groups, each with a few words, and how much is done.
  await expect(box.locator('.how-group')).toHaveText(['BasicsStart here', 'AttackWin the point', 'DefendBuy time']);
  await expect(box.locator('.how-tiles').nth(1).locator('.how-tile b')).toHaveText(['Aim', 'Power', 'Drop', 'Kill']);
  await expect(box.locator('.how-tiles').nth(2).locator('.how-tile b')).toHaveText(['Lob', 'Boast', 'Dive']);
  await expect(box.locator('.how-done span')).toHaveText('0 of 10 done');
  // A row is a key, a name and what it is for, in a few words.
  for (const words of await box.locator('.how-tile span').allTextContents()) { expect(words).toBeTruthy(); expect(words.split(' ').length, words).toBeLessThanOrEqual(4); }
  // The first step not yet done is pointed at. It plays on the one court beside the list, with its keys under it.
  await expect(box.locator('.how-tile[data-id=move]')).toBeFocused();
  await page.waitForFunction(() => window.heroPictures.how.state().on === 'move');
  await expect(box.locator('.how-tile.on')).toHaveAttribute('data-id', 'move');
  expect(await box.locator('canvas:visible').count()).toBe(1);
  await expect(box.locator('.how-hint')).toHaveText(lessons.basics[0].say);
  await expect(box.locator('.how-caps kbd')).toHaveText(['W', 'A', 'S', 'D']);
  // S goes down the list and the court follows; W comes back.
  await page.keyboard.press('s');
  await expect(box.locator('.how-tile.on')).toHaveAttribute('data-id', 'serve');
  await expect(box.locator('.how-hint')).toHaveText(lessons.basics[1].say);
  await expect(box.locator('.how-caps kbd')).toHaveText(['J']);
  await page.keyboard.press('w');
  await expect(box.locator('.how-tile[data-id=move]')).toBeFocused();
  // No more than seven words in a step's name or in what it says to press, and three on a tile.
  for (const step of [...lessons.basics, ...lessons.more]) {
    for (const text of [step.name, step.say, step.note || '']) expect(text.split(' ').length, text).toBeLessThanOrEqual(7);
    expect((step.tile || step.name.split(':')[0]).split(' ').length, step.id).toBeLessThanOrEqual(3);
  }
  // Enter opens the step: one court, the name of the technique over it, the keys and what to do under it.
  await page.keyboard.press('Enter');
  await expect(box).toHaveAttribute('data-view', 'step');
  await expect(box.locator('.how-crumb')).toHaveText('Basics · 1 of 3');
  await expect(box.locator('.how-name')).toHaveText(lessons.basics[0].name);
  await expect(box.locator('.how-say')).toHaveText(lessons.basics[0].say);
  // Move alone has a note: a shot key runs to the ball by itself.
  await expect(box.locator('.how-note')).toHaveText(lessons.basics[0].note);
  expect(lessons.basics[0].note).toBeTruthy();
  expect(await box.locator('canvas:visible').count()).toBe(1);
  // It is shown once: a key lights. Then the same moment is yours, and it comes round again until it is done.
  // (Owner, 25 Dec 2026: "after demoing it once, should let the user try. add help icon to replay".)
  await expect(box.locator('.how-turn')).toHaveText('Watch');
  await expect(box.locator('.how-again')).toBeHidden();
  await expect(box.locator('.how-keys kbd.down').first()).toBeVisible({ timeout: 15000 });
  await expect(box.locator('.how-turn')).toHaveText('Your turn', { timeout: 60000 });
  expect((await state()).mode).toBe('you');
  const n = (await state()).n;
  await page.waitForFunction(at => window.heroPictures.how.state().n < at, n + 1, { timeout: 60000 });
  expect((await state()).mode).toBe('you');
  // Watch again, by its button or R, shows it once more.
  await box.locator('.how-again').click();
  await expect(box.locator('.how-turn')).toHaveText('Watch');
  expect((await state()).mode).toBe('demo');
  await expect(box.locator('.how-turn')).toHaveText('Your turn', { timeout: 60000 });
  await page.keyboard.press('r');
  await expect(box.locator('.how-turn')).toHaveText('Watch');
  // Each basic is taken over by its key; doing it once ticks it and brightens Next.
  for (const step of lessons.basics) {
    await expect(box.locator('.how-name')).toHaveText(step.name);
    if (step.need === 'move') { await page.keyboard.down('d'); await page.waitForTimeout(900); await page.keyboard.up('d'); }
    else await page.keyboard.press(step.keys);
    await expect(box.locator('.how-keys.ok'), step.id).toBeVisible({ timeout: 20000 });
    await expect(box.locator('.how-next.go')).toBeVisible();
    await page.keyboard.press('Enter');
  }
  // After the third basic: the list again, three ticks, and the first shot pointed at.
  await expect(box).toHaveAttribute('data-view', 'home');
  await expect(box.locator('.how-tile.seen')).toHaveCount(3);
  await expect(box.locator('.how-done span')).toHaveText('3 of 10 done');
  await expect(box.locator('.how-tile[data-id=' + lessons.more[0].id + ']')).toBeFocused();
  // A shot opens from its row. Esc is the list, and Esc again closes.
  await page.keyboard.press('Enter');
  await expect(box.locator('.how-name')).toHaveText(lessons.more[0].name);
  await page.keyboard.press('Escape');
  await expect(box).toHaveAttribute('data-view', 'home');
  // The Esc that left the step does not also close the list: a second one within .3 s is the same press.
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.how[open]')).toHaveCount(0);
  await expect(card.locator('li.seen')).toHaveCount(3);
  // No recording of the marker or the gallery was fetched for it.
  expect(asked.slice(before).filter(url => /assets\/audio\//.test(url))).toEqual([]);
  await page.reload();
  await expect(card.locator('li.seen')).toHaveCount(3);
  // A match still plays afterwards.
  await page.keyboard.press('Enter');
  await expect(page.locator('.hero-find__caption').last()).toHaveAttribute('data-call', /Press J/, { timeout: 15000 });
  expect(errors).toEqual([]);
});

// Owner, 26 Dec 2026: "boast tutorial the shot too hard to boast and boast not coming properly". Its ball was 4 cm off the side wall and dying: the
// racket clipped the wall, and the ball drifted to the front wall under the name of a boast. The path is looked at here, not the name.
test('The boast lesson feeds a ball to boast, and U sends it into the side wall, on to the front wall and down short', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/squash');
  await expect(page.locator('.court-play')).toBeEnabled();
  await page.keyboard.press('h');
  const box = page.locator('dialog.how[open]');
  await page.waitForFunction(() => window.heroPictures.how?.state().ready, null, { timeout: 30000 });
  // The recorded moment, by its script (no press) and by a learner's U at ten moments up to a fifth of a second before the ball is met.
  const seen = await page.evaluate(async () => {
    const data = await fetch(document.querySelector('#intro').dataset.lessons).then(r => r.json()), c = data.more.find(s => s.id === 'boast').clip;
    const court = window.heroPictures.how.Court(document.createElement('canvas'), [64, 55, 1]);
    const play = press => {
      court.reset(press == null ? c : { ...c, keys: c.keys.filter(k => k[0] < c.from) }).to(c.from);
      const base = court.g.shot;
      let fed = base;
      while (court.n < c.to + 60) {
        if (press != null && court.n === c.from + press) court.key('u', true);
        if (press != null && court.n === c.from + press + 6) court.key('u', false);
        press == null ? court.tick() : court.free();
        const f = court.g.shot;
        if (f === fed) continue;
        if (!court.g.yours) { fed = f; continue; }
        const p = f.path[0].p, meet = fed.path.reduce((a, b) => Math.hypot(...b.p.map((v, i) => v - p[i])) < Math.hypot(...a.p.map((v, i) => v - p[i])) ? b : a);
        return { at: court.n - c.from, name: f.name, fault: f.fault || '', path: f.hits.map(h => h.axis === 1 ? 'floor' : h.axis ? 'front' : 'side').slice(0, 2).join(), short: f.floor ? 9.75 - f.floor.p[2] : 99,
          fed: fed.name, off: 3.2 - Math.abs(p[0] - 3.2), room: p[2], bounced: !!fed.floor && meet.t > fed.floor.t, wall: fed.hits.some(h => h.axis === 2 && h.p[2] < 3.2 && h.t < meet.t) };
      }
      return { name: 'no shot' };
    };
    const demo = play(null);
    return { demo, hands: Array.from({ length: 10 }, (_, i) => play(Math.round((demo.at - 12) * i / 9))) };
  });
  for (const shot of [seen.demo, ...seen.hands]) {
    expect(shot, JSON.stringify(seen)).toMatchObject({ name: 'Boast', fault: '', path: 'side,front' });
    expect(shot.short).toBeLessThan(4);
  }
  // The ball: a drive that has bounced, a racket's length off the side wall, with room behind it, and not off the back wall.
  expect(seen.demo).toMatchObject({ fed: 'Drive', bounced: true, wall: false });
  expect(seen.demo.off).toBeGreaterThan(.45);
  expect(seen.demo.room).toBeGreaterThan(1.7);
  // And on the page: U on the learner's turn earns the tick.
  await box.locator('.how-tile[data-id=boast]').click();
  await expect(box.locator('.how-name')).toHaveText(/^Boast/);
  await page.keyboard.press('u');
  await expect(box.locator('.how-turn')).toHaveText('Your turn');
  await expect(box.locator('.how-keys.ok')).toBeVisible({ timeout: 20000 });
});
