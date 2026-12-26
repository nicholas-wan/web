// The squash match by touch (squash-touch.js): real fingers through the browser, upright and on its side.
const { test, expect } = require('./fixtures.cjs');

const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'no-preference' };

// The Club card, Play, and Skip in the warm-up, by touch. `finger` holds any number of touches down at once.
async function open(browser, viewport, warm) {
  const context = await browser.newContext({ ...PHONE, viewport }), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The match's own state, for the test only, and the same bot in every run.
  await page.route('**/hero-projects.js*', async route => {
    const from = await route.fetch(), text = await from.text(), mark = 'if (!s.game) s.game = fresh(s, t);';
    expect(text.split(mark)).toHaveLength(2);
    await route.fulfill({ response: from, body: text.replace(mark, mark + ' window.squashTest = s;') });
  });
  await page.goto('/squash');
  const cdp = await context.newCDPSession(page), down = new Map();
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) });
  const finger = {
    async down(id, x, y) { down.set(id, [x, y]); await send('touchStart'); },
    async move(id, x, y) { down.set(id, [x, y]); await send('touchMove'); },
    async up(id) { down.delete(id); await send('touchEnd'); }
  };
  const middle = async on => { const b = await on.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const tap = async (on, ms = 50) => { await finger.down(1, ...await middle(on)); await page.waitForTimeout(ms); await finger.up(1); };
  const game = () => page.evaluate(() => { const s = window.squashTest, g = s?.game; return g && { shot: g.shot?.name, yours: g.yours, time: g.time, pause: !!g.pause, serving: !!g.serving, server: g.server, dive: !!g.you.dive, armed: !!g.armed, pick: g.pick, next: s.next, dir: s.dir, away: s.away, waiting: s.waiting, reel: !!s.reel, ready: g.ready }; });
  // The arena is there, so Play opens the match at once.
  await expect(page.locator('#intro')).toHaveAttribute('data-arena', '');
  await page.locator('.squash-keys').getByRole('button', { name: /Club/ }).tap();
  await page.getByRole('button', { name: 'Play game' }).tap();
  const buttons = Object.fromEntries(['drive', 'drop', 'lob', 'dive'].map(n => [n, page.locator('.t-' + n)]));
  if (warm) return { context, page, errors, finger, middle, tap, game, buttons };
  // Start match ends the warm-up: three, two, one and the serve.
  await expect(buttons.dive).toHaveClass(/gone/);
  await page.getByRole('button', { name: 'Start match' }).tap();
  await expect(buttons.drive).toContainText('Serve', { timeout: 10000 });
  // Serves as often as it takes until the bot's ball is on its way to you.
  const incoming = async () => {
    await expect.poll(async () => {
      const g = await game();
      if (!g || g.reel) return false;
      if (g.server && (g.serving || g.waiting) && !g.next) await tap(buttons.drive);
      return !g.pause && !g.yours && !g.waiting && g.time > .1 && g.time < .5;
    }, { timeout: 40000, intervals: [30] }).toBe(true);
  };
  return { context, page, errors, finger, middle, tap, game, incoming, buttons };
}

// The four buttons are thumb sized, inside the window, and none lies on another.
async function apart(page, buttons) {
  const size = page.viewportSize(), all = [];
  for (const name in buttons) {
    const b = await buttons[name].evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
    expect(2 * b.r, name).toBeGreaterThanOrEqual(name === 'drive' ? 76 : 56);
    expect(b.x + b.r, name).toBeLessThanOrEqual(size.width);
    expect(b.y + b.r, name).toBeLessThanOrEqual(size.height);
    all.push(b);
  }
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
}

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

test('the music of the warm-up on a phone: a tap goes from Mid to High, Off and Low, the button says which, and it is kept', async ({ browser }) => {
  const context = await browser.newContext({ ...PHONE, viewport: { width: 390, height: 844 } }), page = await context.newPage();
  await listen(page);
  const go = async () => {
    await page.goto('/squash');
    await expect(page.locator('#intro')).toHaveAttribute('data-arena', '');
    await page.getByRole('button', { name: 'Play game' }).tap();
  };
  await go();
  const music = page.getByRole('dialog').getByRole('button', { name: 'Music' });
  await expect(music).toHaveAccessibleName('Music mid');
  await playedAt(page).toBe(.22);
  for (const [word, gain] of [['high', .44], ['off', 0], ['low', .11]]) {
    await music.tap();
    await expect(music).toHaveAccessibleName('Music ' + word);
    await playedAt(page).toBe(gain);
  }
  const box = await music.boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await go();
  await expect(music).toHaveAccessibleName('Music low');
  await playedAt(page).toBe(.11);
  await context.close();
});

test('a phone held upright plays the match: Play, a level, a serve, the stick, each shot, a dive, a pause and the next game', async ({ browser }) => {
  const { context, page, errors, finger, middle, tap, game, incoming, buttons } = await open(browser, { width: 390, height: 844 });
  await apart(page, buttons);
  // Nothing of the keyboard's page is in the way, and the page stays still.
  await expect(page.locator('.court-move')).toBeHidden();
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, scrollY])).toEqual([390, 0]);
  await tap(buttons.drive);
  await expect.poll(async () => (await game()).shot, { timeout: 15000 }).toBe('Serve');
  // The stick steers, and lets go.
  const [x, y] = await middle(page.locator('.t-base'));
  await finger.down(2, x, y);
  await finger.move(2, x + 40, y);
  await expect.poll(async () => (await game()).dir).toEqual([1, 0]);
  await finger.up(2);
  expect((await game()).dir).toEqual([0, 0]);
  for (const [name, shot] of [['drive', 'Drive'], ['drop', 'Drop'], ['lob', 'Lob']]) {
    await incoming();
    await tap(buttons[name]);
    expect(await game()).toMatchObject({ pick: shot });
    await expect(buttons[name]).toHaveClass(/lit/);
  }
  // With a shot picked, a new push of the stick up volleys. One held up since before the pick does not, and down only walks.
  const cut = () => page.evaluate(() => window.squashTest.game.cut);
  await expect(async () => {
    await incoming();
    expect((await game()).pick).toBeFalsy();
    await finger.down(2, x, y);
    await finger.move(2, x, y - 40);
    // Drive stays down: the browser's touchEnd would lift the stick's finger with it.
    await finger.down(1, ...await middle(buttons.drive));
    await finger.move(2, x + 6, y - 42);
    await page.waitForTimeout(30);
    const seen = [await cut()];
    for (const [dx, dy] of [[0, 0], [0, 40], [0, -40]]) { await finger.move(2, x + dx, y + dy); await page.waitForTimeout(30); seen.push(await cut()); }
    await finger.up(1);
    await finger.up(2);
    expect(seen).toEqual([0, 0, 0, 1]);
  }).toPass({ timeout: 60000 });
  // A dive, at a ball put out of reach on foot.
  await expect.poll(async () => {
    await incoming();
    await page.evaluate(() => { const g = window.squashTest.game, at = (g.shot.floor || g.shot.path.at(-1)).p; g.you.p = [at[0] < 3.2 ? 5.6 : .8, 0, at[2] > 4 ? 2 : 7.5]; g.preview = null; });
    await tap(buttons.dive);
    const g = await game();
    return g.dive || g.armed;
  }, { timeout: 60000 }).toBe(true);
  // Pause and go on. The buttons are away meanwhile.
  await incoming();
  await page.getByRole('button', { name: 'Pause' }).tap();
  await expect(page.locator('#court-help').getByText('Paused', { exact: true })).toBeVisible();
  await expect(buttons.drive).toBeHidden();
  expect((await game()).away).toBe(true);
  // The version is in the card's corner, and a tap on it opens the developer notes over the pause.
  const news = page.getByRole('dialog', { name: 'What’s new' });
  await page.getByRole('button', { name: /^Version [\d.]+ What’s new$/ }).tap();
  await expect(news.locator('.squash-latest .squash-all')).toBeVisible();
  await news.getByRole('button', { name: 'Close' }).tap();
  await expect(news).toBeHidden();
  expect((await game()).away).toBe(true);
  await page.getByRole('button', { name: 'Resume' }).tap();
  await expect.poll(async () => (await game()).away).toBe(false);
  await expect(buttons.drive).toBeVisible();
  // The last point, and the card's way on, which names no key.
  await page.evaluate(() => { const g = window.squashTest.game; g.points = 10; g.bot = 0; });
  const next = page.getByRole('button', { name: /^(Next game|Rematch)$/ });
  await expect.poll(async () => {
    const g = await game();
    if (g.serving && !g.next) await tap(buttons.drive);
    else await page.evaluate(() => { const g = window.squashTest.game; if (!g.pause && g.yours) { g.foe.p = [.6, 0, 9.4]; g.foe.legs = 0; } if (!g.over && g.points < 10) g.points = 10; });
    if (!g.pause && !g.yours && g.time > .1 && !g.pick) await tap(buttons.drop);
    return next.isVisible();
  }, { timeout: 90000, intervals: [60] }).toBe(true);
  await page.waitForTimeout(800);
  await next.tap();
  await expect(next).toHaveCount(0);
  await expect(page.locator('.court-focus')).toHaveClass(/t-play/);
  expect(errors).toEqual([]);
  await context.close();
});

// "Letting it bounce · stick up to volley" is said in the warm-up too, and the stick did nothing there.
test('in the warm-up the stick volleys as it does in the match', async ({ browser }) => {
  const { context, page, errors, finger, middle, tap, game, buttons } = await open(browser, { width: 390, height: 844 }, true), [x, y] = await middle(page.locator('.t-base'));
  const cut = () => page.evaluate(() => window.squashTest.game.cut);
  await expect(async () => {
    await expect.poll(async () => { const g = await game(); return !!g && !g.pause && !g.yours && !!g.shot && g.shot !== 'Toss' && g.time > .1 && g.time < .5; }, { timeout: 20000, intervals: [30] }).toBe(true);
    await tap(buttons.drive);
    await finger.down(2, x, y);
    const seen = [];
    for (const dy of [40, 0, -40]) { await finger.move(2, x, y + dy); await page.waitForTimeout(30); if (dy) seen.push(await cut()); }
    await finger.up(2);
    expect(seen).toEqual([0, 1]);
  }).toPass({ timeout: 60000 });
  expect(errors).toEqual([]);
  await context.close();
});

test('on its side the court fills the height, the buttons keep clear of each other, and turning the phone pauses', async ({ browser }) => {
  const { context, page, errors, incoming, game, tap, buttons } = await open(browser, { width: 844, height: 390 });
  await apart(page, buttons);
  await incoming();
  await tap(buttons.drive);
  expect(await game()).toMatchObject({ pick: 'Drive' });
  await incoming();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await game()).away).toBe(true);
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('a touch screen fetches the match and its buttons after the page, once, and offers no keys', async ({ browser }) => {
  const context = await browser.newContext({ ...PHONE, viewport: { width: 390, height: 844 } }), page = await context.newPage(), loads = [];
  page.on('request', r => { const [, file] = r.url().match(/\/(hero-projects|squash[\w-]*)\.js/) || []; if (file) loads.push(file); });
  await page.goto('/squash', { waitUntil: 'networkidle' });
  expect(loads.sort()).toEqual(['hero-projects', 'squash', 'squash-touch']);
  await expect(page.getByRole('button', { name: 'Play game' })).toBeEnabled();
  await expect(page.locator('.squash-keys kbd').first()).toBeHidden();
  await expect(page.getByText('The How to play lessons need a keyboard for now.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await context.close();
});

test('a keyboard never fetches the buttons', async ({ page }) => {
  const loads = [];
  page.on('request', r => loads.push(r.url()));
  await page.goto('/squash', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Play game' }).click();
  await expect(page.locator('.court-focus')).toBeVisible();
  expect(loads.filter(url => /squash-touch/.test(url))).toEqual([]);
  await expect(page.locator('.t-layer')).toHaveCount(0);
});
