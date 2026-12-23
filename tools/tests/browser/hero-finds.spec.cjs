// The four pictures hidden in the homepage hero (hero-finds.js). See docs/contracts/home.md.
const { test, expect } = require('./fixtures.cjs');

const LINKS = ['/work#agentic-ai', '/travel', '/personal', '/projects#squashbot'];
const open = (page, i) => page.locator('.hero-find__caption').nth(i);
const point = async (page, i) => { const b = await page.locator('.hero-find').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
// Each picture caps the elapsed time it consumes in one frame (60 ms), so a longer step runs
// the clock ahead of the pictures: fewer frames for a test that mostly waits.
async function advanceHero(page, n, ms = 60) {
  for (let i = 0; i < n; i++) await page.clock.fastForward(ms);
}

async function home(page) {
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
}

test('the hero links to four destinations and a mouse can move from Work and Squash onto their captions', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await home(page);
  await expect(page.locator('.hero-find')).toHaveCount(4);
  expect(await page.locator('.hero-find').evaluateAll(all => all.map(a => new URL(a.href).pathname + new URL(a.href).hash))).toEqual(LINKS);
  for (const i of [0, 3]) {
    await page.locator('.hero-find').nth(i).hover();
    // The picture unfolds before the caption fades in. Verify both stages.
    await revealed(page, i);
    await expect(open(page, i)).toHaveCSS('opacity', '1');
    await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(1);
    // The caption is a link too, so moving on to it keeps the picture open.
    const caption = await open(page, i).boundingBox();
    await page.mouse.move(caption.x + caption.width / 2, caption.y + caption.height / 2, { steps: 4 });
    // Outlast the 260 ms leave timer. An immediate assertion would pass
    // even if the caption failed to cancel it.
    await page.waitForTimeout(320);
    await expect(open(page, i)).toHaveClass(/is-on/);
    expect(await open(page, i).evaluate(caption => caption.matches(':hover'))).toBe(true);
  }
  await page.mouse.move(720, 60, { steps: 4 });
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await page.mouse.move(...await point(page, 0), { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/work#agentic-ai$/);
});

// Each frame advances at most 60 ms. On a busy runner the 1.4 s fold can
// take longer than the default assertion timeout, even after the download.
const revealed = (page, i) => expect(open(page, i)).toHaveClass(/is-on/, { timeout: 12000 });

test('Work and Personal load on first hover and Work reopens without a second download', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Work keeps the small dial without a download when its radius is below
  // 96px. Leave enough room beside the title for the full picture.
  await page.setViewportSize({ width: 1280, height: 768 });
  const asked = [], errors = [];
  page.on('request', r => {
    const match = r.url().match(/hero-(work|travel|personal|projects)\.js/);
    if (match) asked.push(match[1]);
  });
  page.on('pageerror', e => errors.push(e.message));
  await home(page);
  expect(asked).toEqual([]);
  const leave = async () => {
    await page.mouse.move(640, 60, { steps: 4 });
    await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  };
  for (const [i, id] of [[0, 'work'], [2, 'personal']]) {
    const find = page.locator('.hero-find').nth(i);
    // Hover the current hit area once its position is stable. A centre
    // sampled before the hero finishes laying out can miss the link.
    expect(asked).toEqual(i === 0 ? [] : ['work']);
    const [request] = await Promise.all([
      page.waitForRequest('**/hero-' + id + '.js*', { timeout: 12000 }),
      find.hover()
    ]);
    // The first hover must initiate the request. Its body can legitimately
    // arrive after the fallback picture has already opened.
    const response = await request.response();
    expect(response?.ok()).toBe(true);
    expect(await response.finished()).toBeNull();
    expect(asked).toEqual(i === 0 ? ['work'] : ['work', 'personal']);
    await revealed(page, i);
    // The picture for a mouse has a squarer place to press. On a busy computer its file can come too late
    // for this hover (the plain picture opens after 900 ms), and only a closed picture can change. So
    // wait for the late file, leave, give the picture its second or so to close, and hover again. Every
    // picture took this second hover, and its 1.2 s, until 23 Dec 2026, in time or not.
    if (await find.evaluate(a => a.style.borderRadius !== '22%')) {
      await page.waitForFunction(id => id in window.heroPictures, id);
      await leave();
      await page.waitForTimeout(1200);
      await find.hover();
      await revealed(page, i);
    }
    const [x, y] = await point(page, i);
    await page.mouse.move(x + 30, y + 20, { steps: 8 });
    await expect(find).toHaveCSS('cursor', 'none');
    await leave();
  }
  // The closed illustration reopens without another download.
  await page.locator('.hero-find').first().hover();
  await revealed(page, 0);
  await expect(page.locator('.hero-find').first()).toHaveCSS('border-radius', '22%');
  await leave();
  expect(asked).toEqual(['work', 'personal']);
  expect(errors).toEqual([]);
});

test('Mocha and Latte retry the house, sleep on the caption and wake at full speed', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  const start = Date.now(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let attempts = 0;
  await page.route('**/hero-personal.js*', route => ++attempts === 1 ? route.abort() : route.continue());
  await page.clock.install({ time: new Date(start) });
  await home(page);
  const cats = page.locator('.hero-find').nth(2), caption = open(page, 2);
  const [x, y] = await point(page, 2);
  expect(attempts).toBe(0);
  await page.mouse.move(x, y);
  await expect(caption).toHaveClass(/is-on/);
  await expect(cats).not.toHaveCSS('border-radius', '22%');
  await page.mouse.move(640, 70);
  await expect(caption).not.toHaveClass(/is-on/);
  await page.clock.pauseAt(new Date(start + 180000));
  await advanceHero(page, 24);
  const loaded = page.waitForEvent('requestfinished', r => r.url().includes('hero-personal.js'));
  await page.mouse.move(x, y);
  await loaded;
  await advanceHero(page, 38);
  await expect(cats).toHaveCSS('border-radius', '22%');
  await expect(caption).toHaveAttribute('href', 'personal');
  const field = page.locator('.hero-field'), layer = page.locator('.hero-field + canvas');
  await expect(layer).toHaveCount(1);
  expect((await layer.boundingBox()).width).toBeLessThan((await field.boundingBox()).width);

  // At 16 ms per display frame, only the foreground should track every
  // movement. Count real canvas clears rather than timing a slow CI machine.
  async function paints() {
    await page.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype;
      window.paints = [0, 0, 0];
      ['.hero-field + canvas', '.hero-field', '#nokey'].forEach((selector, i) => {
        document.querySelector(selector).getContext('2d').clearRect = function (...args) {
          window.paints[i]++;
          return proto.clearRect.apply(this, args);
        };
      });
    });
    await page.clock.runFor(480);
    return page.evaluate(() => window.paints);
  }
  await page.mouse.move(x + 40, y - 35);
  await advanceHero(page, 12);
  const active = await paints();
  expect(active[0]).toBeGreaterThan(26);
  expect(active[1]).toBeLessThan(8);
  const tag = await caption.boundingBox();
  // The caption's ::before extends 14px above it. Stop just inside the
  // picture, then cross back to almost exactly the same point after sleep.
  const edge = tag.y - 18;
  await page.mouse.move(x, edge);
  expect(await cats.evaluate(l => l.matches(':hover'))).toBe(true);
  await page.mouse.move(tag.x + tag.width / 2, tag.y + tag.height / 2);
  await advanceHero(page, 82);
  // Dimming is done but the cats are still grooming.
  expect((await paints())[0]).toBeGreaterThan(26);
  await advanceHero(page, 85);
  await expect(caption).toHaveClass(/is-on/);
  await expect(caption).not.toHaveCSS('cursor', 'none');
  const asleep = await paints();
  expect(asleep[0]).toBeGreaterThanOrEqual(9);
  expect(asleep[0]).toBeLessThanOrEqual(11);
  for (const count of asleep.slice(1)) expect(count).toBeGreaterThanOrEqual(4);
  for (const count of asleep.slice(1)) expect(count).toBeLessThanOrEqual(6);

  await page.mouse.move(x, edge - 3);
  const wake = await paints();
  expect(wake[0]).toBeGreaterThan(26);
  expect(wake[2]).toBeGreaterThan(26);
  await page.mouse.move(x - 45, y);
  await page.evaluate(() => {
    const quiet = heroNet.quiet;
    heroNet.quiet = dim => { window.dimmed = dim; quiet(dim); };
  });
  // Move the new point clear of the stationary mouse so it won't reopen.
  await page.setViewportSize({ width: 1600, height: 1050 });
  await advanceHero(page, 6);
  await expect(layer).toHaveCount(0);
  await expect(caption).not.toHaveClass(/is-on/);
  expect(await page.evaluate(() => window.dimmed)).toBe(false);
  await page.mouse.move(...await point(page, 2));
  await advanceHero(page, 35);
  await expect(layer).toHaveCount(1);
  await page.mouse.move(520, 90);
  await advanceHero(page, 26);
  await expect(layer).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(errors).toEqual([]);
});

async function delayCats(page) {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let requests = 0;
  await page.route('**/hero-personal.js*', async route => {
    requests++;
    await pending;
    await route.continue();
  });
  return { release, requests: () => requests };
}

test('Mocha and Latte stay dismissed if Escape precedes the download or follows the reveal', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  const delayed = await delayCats(page);
  await home(page);
  const link = page.locator('.hero-find').nth(2), caption = open(page, 2);
  const [x, y] = await point(page, 2);
  const requested = page.waitForRequest('**/hero-personal.js*');
  await page.mouse.move(x, y);
  await requested;
  await page.keyboard.press('Escape');
  const loaded = page.waitForEvent('requestfinished', r => r.url().includes('hero-personal.js'));
  delayed.release();
  await loaded;
  // Give the resolved loader time to run its delayed show callback.
  await page.waitForFunction(() => !('personal' in heroPictures));
  await page.waitForTimeout(200);
  await expect(link).not.toHaveCSS('border-radius', '22%');
  await expect(caption).not.toHaveClass(/is-on/);
  await page.mouse.move(640, 80);
  await page.mouse.move(x, y);
  await expect(page.locator('.hero-field + canvas')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(caption).not.toHaveClass(/is-on/);
  await expect(link).not.toHaveCSS('border-radius', '22%');
  await page.mouse.move(x + 3, y);
  await expect(link).not.toHaveCSS('cursor', 'none');
  await expect(page.locator('.hero-field + canvas')).toHaveCount(0);
  expect(delayed.requests()).toBe(1);
});

test('Mocha and Latte retain keyboard focus if reduced motion interrupts the download', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  const delayed = await delayCats(page);
  await home(page);
  const link = page.locator('.hero-find').nth(2);
  const requested = page.waitForRequest('**/hero-personal.js*');
  await page.keyboard.press('Tab');
  await link.focus();
  await requested;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(open(page, 2)).toHaveClass(/is-on/);
  const loaded = page.waitForEvent('requestfinished', r => r.url().includes('hero-personal.js'));
  delayed.release();
  await loaded;
  await expect(link).toBeFocused();
  await expect(page.locator('.hero-field + canvas')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/personal$/);
});

test('Mocha and Latte hand the keyboard preview to the mouse without losing focus', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await home(page);
  const link = page.locator('.hero-find').nth(2), layer = page.locator('.hero-field + canvas');
  // Tab gives the browser a real keyboard focus-visible state.
  await page.keyboard.press('Tab');
  await link.focus();
  await expect(open(page, 2)).toHaveClass(/is-on/);
  await expect(layer).toHaveCount(0);
  const [x, y] = await point(page, 2);
  await page.mouse.move(x, y);
  await page.mouse.move(x + 32, y + 22);
  await expect(layer).toHaveCount(1);
  await expect(link).toHaveCSS('cursor', 'none');
  await expect(link).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/personal$/);
});

test('Mocha and Latte switch to the house and back when reduced motion changes', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  let downloads = 0;
  page.on('request', r => { if (r.url().includes('hero-personal.js')) downloads++; });
  await home(page);
  const link = page.locator('.hero-find').nth(2), layer = page.locator('.hero-field + canvas');
  const caption = open(page, 2);
  await page.mouse.move(...await point(page, 2));
  await expect(layer).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(layer).toHaveCount(0);
  await expect(link).not.toHaveCSS('cursor', 'none');
  await expect(link).not.toHaveCSS('border-radius', '22%');
  await expect(caption).toHaveClass(/is-on/);
  await expect(caption).toHaveAttribute('href', 'personal');
  // Neither the field nor the network should keep painting while still.
  const paints = await page.evaluate(async () => {
    const c = CanvasRenderingContext2D.prototype, clear = c.clearRect;
    let n = 0;
    c.clearRect = function (...args) {
      if (this.canvas.matches('#nokey, .hero-field')) n++;
      return clear.apply(this, args);
    };
    try {
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
      return n;
    } finally { c.clearRect = clear; }
  });
  expect(paints).toBe(0);
  await page.mouse.move(640, 80);
  await expect(caption).not.toHaveClass(/is-on/);
  await page.mouse.move(...await point(page, 2));
  await expect(caption).toHaveClass(/is-on/);
  await expect(layer).toHaveCount(0);
  await page.mouse.move(640, 80);
  await expect(caption).not.toHaveClass(/is-on/);
  // The preference change rebuilds the links on the next media event.
  await link.evaluate(l => l.dataset.old = 'true');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(link).not.toHaveAttribute('data-old', 'true');
  await page.mouse.move(...await point(page, 2));
  await expect(layer).toHaveCount(1);
  expect(downloads).toBe(1);
});

test('Travel retries a failed hover, selects a stationary city and wakes from a slower night', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = [], attempts = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', r => { if (r.url().includes('hero-travel.js')) attempts.push(r.url()); });
  await page.route('**/hero-travel.js*', route => route.abort(), { times: 1 });
  await home(page);
  const link = page.locator('.hero-find').nth(1), label = open(page, 1).locator('small');
  const [x, y] = await point(page, 1);
  expect(attempts).toHaveLength(0);
  const failed = page.waitForEvent('requestfailed', r => r.url().includes('hero-travel.js'));
  await page.mouse.move(x, y);
  await failed;
  await revealed(page, 1);
  await expect(link).not.toHaveCSS('border-radius', '22%');
  await page.mouse.move(x + 30, y + 20, { steps: 4 });
  await expect(link).not.toHaveCSS('cursor', 'none');
  await page.mouse.move(550, 200);
  await expect(open(page, 1)).not.toHaveClass(/is-on/);
  // Allow the plain globe to close and the failed request to leave its cooldown.
  await page.waitForTimeout(1250);
  const loaded = page.waitForEvent('requestfinished', r => r.url().includes('hero-travel.js'));
  await link.evaluate(el => {
    for (const type of ['pointerenter', 'pointerleave']) el.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }));
  });
  await loaded;
  expect(attempts).toHaveLength(2);
  await page.mouse.move(x + 43, y - 38);
  await expect(label).toHaveText('Tokyo', { timeout: 9000 });
  await page.waitForFunction(() => window.heroNet.resting);
  // Count actual field redraws over 30 display frames, independently of wall-clock speed.
  const paints = await page.evaluate(async () => {
    const field = document.querySelector('.hero-field').getContext('2d');
    let count = 0;
    field.clearRect = function (...args) { count++; CanvasRenderingContext2D.prototype.clearRect.apply(this, args); };
    const start = performance.now();
    for (let n = 0; n < 30; n++) await new Promise(requestAnimationFrame);
    delete field.clearRect;
    return count * 1000 / (performance.now() - start);
  });
  expect(paints).toBeGreaterThan(0);
  expect(paints).toBeLessThan(26);
  // Seoul is only twelve pixels from Tokyo. The old fixed threshold slept through this move.
  await page.mouse.move(x + 31, y - 40);
  await expect(label).toHaveText('Seoul', { timeout: 9000 });
  await page.mouse.move(x + 21, y + 60);
  await page.waitForFunction(() => !window.heroNet.resting);
  await expect(label).toHaveText('Perth', { timeout: 9000 });
  await open(page, 1).hover();
  await page.waitForFunction(() => window.heroNet.resting);
  await expect(label).toHaveText('Perth');
  // Pass across the next point too quickly to open it. Travel still has to close.
  await page.evaluate(() => {
    const send = (el, type) => el.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }));
    send(document.querySelectorAll('.hero-find__caption')[1], 'pointerleave');
    const next = document.querySelectorAll('.hero-find')[3];
    send(next, 'pointerenter');
    send(next, 'pointerleave');
  });
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Escape cancels a Travel hover while the script is on its way', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  let resume;
  const release = new Promise(resolve => { resume = resolve; });
  await page.route('**/hero-travel.js*', async route => { await release; await route.continue(); });
  await home(page);
  const link = page.locator('.hero-find').nth(1);
  const width = await link.evaluate(el => el.style.width);
  const request = page.waitForEvent('request', r => r.url().includes('hero-travel.js'));
  await link.dispatchEvent('pointerenter', { pointerType: 'mouse' });
  await request;
  await page.keyboard.press('Escape');
  const done = page.waitForEvent('requestfinished', r => r.url().includes('hero-travel.js'));
  resume();
  await done;
  // Outlast the plain globe's fallback and the pending hover delay.
  await page.waitForTimeout(500);
  expect(await link.evaluate(el => el.style.width)).toBe(width);
  await expect(open(page, 1)).not.toHaveClass(/is-on/);
});

test('Travel is clear of Menu on short screens and a resting touch preview slows the network', { tag: '@chromium-only' }, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 540 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await home(page);
  for (const [width, height] of [[844, 540], [800, 520], [375, 480]]) {
    const link = page.locator('.hero-find').nth(1);
    if (width !== 844) {
      await link.evaluate(el => el.dataset.old = '1');
      await page.setViewportSize({ width, height });
      await expect(page.locator('.hero-find[data-old]')).toHaveCount(0);
    }
    await page.touchscreen.tap(...await point(page, 1));
    await revealed(page, 1);
    const menu = await page.locator('#navPanelToggle').boundingBox(), box = await link.boundingBox();
    // Beside Menu, or below it.
    expect(box.x + box.width <= menu.x || box.y >= menu.y + menu.height, `${width}x${height}`).toBe(true);
  }
  await page.waitForFunction(() => window.heroNet.resting);
  await open(page, 1).tap();
  await expect(page).toHaveURL(/\/travel$/);
  await context.close();
});

test('a first tap opens a picture, a second carries it on and the caption follows it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const asked = [];
  page.on('request', r => { if (/hero-(work|travel|personal|projects)\.js/.test(r.url())) asked.push(r.url()); });
  await home(page);
  await page.touchscreen.tap(...await point(page, 3));
  await expect(open(page, 3)).toHaveCSS('opacity', '1');
  await expect(page).toHaveURL(/\/index$/);
  // A tap on open ground closes it, and another picture takes its place.
  await page.touchscreen.tap(195, 330);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await page.touchscreen.tap(...await point(page, 1));
  await expect(open(page, 1)).toHaveCSS('opacity', '1');
  // The globe flies to a city and names it. A tap while it is busy waits its turn.
  const line = open(page, 1).locator('small');
  await page.touchscreen.tap(...await point(page, 1));
  await expect(line).not.toHaveText('Ten trips, mapped');
  const first = await line.textContent();
  await page.touchscreen.tap(...await point(page, 1));
  await expect(line).not.toHaveText(first);
  await expect(page).toHaveURL(/\/index$/);
  // Opened again, it starts from the beginning.
  await page.touchscreen.tap(195, 330);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await page.waitForTimeout(1000);
  await page.touchscreen.tap(...await point(page, 1));
  await expect(line).toHaveText('Ten trips, mapped');
  await expect(open(page, 1)).toHaveCSS('opacity', '1');
  // A tap still waiting is dropped if the globe is closed before it plays.
  await page.touchscreen.tap(...await point(page, 1));
  await expect(line).not.toHaveText('Ten trips, mapped');
  const city = await line.textContent();
  await page.touchscreen.tap(...await point(page, 1));
  await page.touchscreen.tap(195, 330);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(...await point(page, 1));
  await page.waitForTimeout(3000);
  await expect(line).toHaveText(city);
  await open(page, 1).tap();
  await expect(page).toHaveURL(/\/travel$/);
  // The globe and the court stay plain on a phone.
  expect(asked).toEqual([]);
  await context.close();
});

test('a finger leads the cats and the wall, and the caption is the way to the page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage(), asked = [], errors = [];
  page.on('request', r => { const m = r.url().match(/hero-(work|travel|personal|projects)\.js/); if (m) asked.push(m[1]); });
  page.on('pageerror', e => errors.push(e.message));
  await home(page);
  expect(asked).toEqual([]);
  const layer = page.locator('.hero-field + canvas');
  // How amber the picture's own canvas is within a few pixels of a spot, in page pixels from its middle.
  const amber = (i, dx, dy) => page.evaluate(([i, dx, dy]) => {
    const canvas = document.querySelector('.hero-field + canvas'), link = document.querySelectorAll('.hero-find')[i];
    if (!canvas) return 0;
    const scale = canvas.width / canvas.clientWidth, x = link.offsetLeft + dx - canvas.offsetLeft - 3, y = link.offsetTop + dy - canvas.offsetTop - 3;
    const px = canvas.getContext('2d').getImageData(x * scale, y * scale, 6 * scale, 6 * scale).data;
    let most = 0;
    for (let k = 0; k < px.length; k += 4) most = Math.max(most, (px[k] - px[k + 2]) * px[k + 3] / 255);
    return most;
  }, [i, dx, dy]);
  const tap = async (i, dx, dy) => { const [x, y] = await point(page, i); await page.touchscreen.tap(x + dx, y + dy); };

  // The light goes where the finger taps, among the cats.
  await tap(2, 0, 0);
  await expect(layer).toHaveCount(1);
  await expect(open(page, 2)).toHaveCSS('opacity', '1');
  expect(asked).toEqual(['personal']);
  for (const [x, y] of [[-55, -40], [60, -45]]) {
    expect(await amber(2, x, y)).toBeLessThan(110);
    await tap(2, x, y);
    await expect.poll(() => amber(2, x, y)).toBeGreaterThan(150);
  }
  await expect(page).toHaveURL(/\/index$/);

  // Straight on to the wall. The light goes to the leads, and the hunt ends in a verdict without another tap.
  await tap(0, 0, 0);
  await expect(open(page, 0)).toHaveCSS('opacity', '1');
  await expect(layer).toHaveCount(1);
  expect(asked).toEqual(['personal', 'work']);
  const words = () => page.evaluate(() => window.said);
  await page.evaluate(() => {
    const { fillText } = CanvasRenderingContext2D.prototype;
    window.said = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) { if (!window.said.includes(text)) window.said.push(text); return fillText.call(this, text, ...rest); };
  });
  await expect.poll(words, { timeout: 10000 }).toContainEqual(expect.stringMatching(/^\d leads?$/));
  for (let n = 0; n < 6 && !(await words()).includes('1 anomaly'); n++) { await tap(0, 30 - 12 * n, 10); await page.waitForTimeout(900); }
  await expect.poll(words, { timeout: 12000 }).toContain('possible threat');
  // The next tap after the verdict starts another hunt.
  await page.waitForTimeout(900);
  await tap(0, 0, 0);
  await expect.poll(words, { timeout: 6000 }).toContain('escalated to analyst');
  await expect(page).toHaveURL(/\/index$/);
  expect(errors).toEqual([]);
  await open(page, 0).tap();
  await expect(page).toHaveURL(/\/work#agentic-ai$/);
  await context.close();
});

test('a tap away cancels a scene still on its way, and a slow one leaves the house until next time', { tag: '@chromium-only' }, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage(), layer = page.locator('.hero-field + canvas');
  const delayed = await delayCats(page);
  await home(page);
  await page.touchscreen.tap(...await point(page, 2));
  await page.touchscreen.tap(195, 330);
  await page.waitForTimeout(1300);
  await expect(open(page, 2)).not.toHaveClass(/is-on/);
  await page.touchscreen.tap(...await point(page, 2));
  await expect(open(page, 2)).toHaveCSS('opacity', '1');
  await expect(layer).toHaveCount(0);
  await page.touchscreen.tap(195, 330);
  await expect(open(page, 2)).not.toHaveClass(/is-on/);
  await page.waitForTimeout(1000);
  delayed.release();
  await page.touchscreen.tap(...await point(page, 2));
  await expect(layer).toHaveCount(1);
  expect(delayed.requests()).toBe(1);
  await context.close();
});

test('without their scenes, each further tap plays the next part of the hunt, the house and the rally', { tag: '@chromium-only' }, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.route(/hero-(work|personal)\.js/, route => route.abort());
  await home(page);
  // The strongest amber and mint within a few pixels of a spot, measured in radii from the middle of the picture.
  const near = (i, dx, dy) => page.evaluate(([i, dx, dy]) => {
    const canvas = document.querySelector('.hero-field'), link = document.querySelectorAll('.hero-find')[i], r = link.offsetWidth / 2, scale = canvas.width / canvas.clientWidth;
    const px = canvas.getContext('2d').getImageData((link.offsetLeft + dx * r - 4) * scale, (link.offsetTop + dy * r - 4) * scale, 8 * scale, 8 * scale).data;
    let amber = 0, mint = 0;
    for (let k = 0; k < px.length; k += 4) { const a = px[k + 3] / 255; amber = Math.max(amber, (px[k] - px[k + 2]) * a); mint = Math.max(mint, (px[k + 2] - px[k] / 2) * a); }
    return { amber, mint };
  }, [i, dx, dy]);
  const tap = async (i, dx, dy) => { const b = await page.locator('.hero-find').nth(i).boundingBox(); await page.touchscreen.tap(b.x + b.width * (1 + dx) / 2, b.y + b.height * (1 + dy) / 2); };

  // The hunt closes on the sector under the finger, and the last find stays marked on the rim.
  await tap(0, 0, 0);
  await revealed(page, 0);
  const sector = [0.68 * Math.cos(Math.PI / 12), 0.68 * Math.sin(Math.PI / 12)], rim = [Math.cos(9.5 * Math.PI / 6), Math.sin(9.5 * Math.PI / 6)];
  await expect.poll(async () => (await near(0, ...rim)).amber, { timeout: 8000 }).toBeGreaterThan(120);
  const quiet = (await near(0, ...sector)).mint;
  await tap(0, ...sector);
  await expect.poll(async () => (await near(0, ...sector)).mint, { timeout: 8000 }).toBeGreaterThan(quiet + 60);
  await expect.poll(async () => (await near(0, ...rim)).amber, { timeout: 8000 }).toBeGreaterThan(50);

  // Two cats, then the light goes out.
  await tap(2, 0, 0);
  await revealed(page, 2);
  const pane = [0.08, 0.17];
  await expect.poll(async () => (await near(2, ...pane)).amber, { timeout: 8000 }).toBeGreaterThan(120);
  await tap(2, 0, 0.3);
  await page.waitForTimeout(1000);
  expect((await near(2, ...pane)).amber).toBeGreaterThan(120);
  await tap(2, 0, 0.3);
  await expect.poll(async () => (await near(2, ...pane)).amber, { timeout: 8000 }).toBeLessThan(60);

  // The return passes through the spot that was tapped, on the other side from the serve.
  await page.touchscreen.tap(195, 330);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await tap(3, 0, 0);
  await revealed(page, 3);
  const spot = [-0.45, 0.4];
  expect((await near(3, ...spot)).amber).toBeLessThan(60);
  await tap(3, ...spot);
  await expect.poll(async () => (await near(3, ...spot)).amber, { timeout: 8000, intervals: [40] }).toBeGreaterThan(150);
  await expect(page).toHaveURL(/\/index$/);
  await context.close();
});

test('hidden pictures keep clear of the copy, the buttons and the bars', async ({ page }) => {
  // One page, resized. The pictures are laid out again 150 ms after the window changes, and at each of
  // these sizes they land exactly where a fresh load puts them (compared in both engines, 23 Dec 2026).
  // This loaded the page nine times. The clock is in hand for the two timers on the way: those 150 ms, and
  // the 90 ms a mouse must rest on a point before its picture opens. With less motion nothing else moves.
  await page.clock.install();
  for (const [width, height, count] of [[390, 844, 4], [360, 640, 4], [320, 568, 4], [375, 553, 4], [375, 548, 4], [390, 560, 4], [430, 932, 4], [844, 390, 2], [820, 1180, 4], [1024, 768, 4], [1440, 900, 4], [1920, 1080, 4]]) {
    await page.setViewportSize({ width, height });
    if (width === 390) await home(page);
    else {
      await page.clock.runFor(160);
      await expect(page.locator('.hero-find[data-last-size]'), `${width}x${height}`).toHaveCount(0);
    }
    const finds = page.locator('.hero-find');
    await expect(finds, `${width}x${height}`).toHaveCount(count);
    // A new layout replaces these links, so the mark goes with the old one.
    await finds.first().evaluate(link => { link.dataset.lastSize = '1'; });
    for (let i = 0; i < count; i++) {
      await finds.nth(i).dispatchEvent('pointerenter', { pointerType: 'mouse' });
      await page.clock.runFor(120);
      await expect(open(page, i)).toHaveClass(/is-on/);
      const clash = await page.evaluate(i => {
        const text = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
        const caption = document.querySelectorAll('.hero-find__caption')[i].getBoundingClientRect();
        const hit = document.querySelectorAll('.hero-find')[i].getBoundingClientRect();
        const others = [text(document.querySelector('#intro h1')), text(document.querySelector('[data-scramble-source]')),
          ...[...document.querySelectorAll('#intro .portfolio-hero__scramble-support, #intro .hero-about, #navPanelToggle, #nav')].map(e => e.getBoundingClientRect())].filter(r => r.width && r.height);
        const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const middle = { left: hit.left + hit.width / 2 - 20, right: hit.left + hit.width / 2 + 20, top: hit.top + hit.height / 2 - 20, bottom: hit.top + hit.height / 2 + 20 };
        return { caption: others.filter(r => meets(caption, r)).length, picture: others.filter(r => meets(middle, r)).length,
          inside: caption.width > 0 && caption.height > 0 && caption.left >= 0 && caption.right <= innerWidth &&
            caption.top >= 0 && caption.bottom <= innerHeight, wide: document.documentElement.scrollWidth - innerWidth };
      }, i);
      expect(clash, `${width}x${height}, picture ${i}`).toEqual({ caption: 0, picture: 0, inside: true, wide: 0 });
    }
  }
});

test('Escape dismisses the hunt during download and releases a stationary pointer after opening', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1024, height: 768 });
  const start = Date.now();
  await page.clock.install({ time: new Date(start) });
  let release, requests = 0;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**/hero-work.js*', async route => {
    requests++;
    await held;
    await route.continue();
  });
  await home(page);
  await page.clock.pauseAt(new Date(start + 180000));
  const work = page.locator('.hero-find').first(), caption = open(page, 0);
  const centre = await point(page, 0);
  // Both input paths are waiting on the same script. Escape must cancel both.
  const asked = page.waitForRequest('**/hero-work.js*');
  await page.mouse.move(...centre);
  await asked;
  await page.keyboard.press('Tab');
  await work.focus();
  expect(await work.evaluate(a => a.matches(':focus-visible'))).toBe(true);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.huntLoaded = new Promise(resolve => document.querySelector('script[src*="hero-work.js"]').addEventListener('load', () => resolve(true)));
  });
  release();
  await page.evaluate(() => window.huntLoaded);
  await advanceHero(page, 35);
  await expect(caption).not.toHaveClass(/is-on/);
  await expect(work).toBeFocused();
  await expect(work).toHaveCSS('cursor', 'pointer');
  await page.mouse.move(512, 60);
  await page.mouse.move(...centre);
  await advanceHero(page, 42);
  await expect(caption).toHaveClass(/is-on/);
  await expect(work).toHaveCSS('cursor', 'none');
  await page.keyboard.press('Escape');
  await advanceHero(page, 40);
  await expect(caption).not.toHaveClass(/is-on/);
  await expect(work).toHaveCSS('cursor', 'pointer');
  await page.evaluate(() => {
    // Isolate the idle field. An independent ripple intentionally repaints it at display speed.
    window.heroNet.waves = () => [];
    const proto = CanvasRenderingContext2D.prototype, clear = proto.clearRect;
    window.fieldDraws = 0;
    proto.clearRect = function (...args) {
      if (this.canvas.classList.contains('hero-field')) window.fieldDraws++;
      return clear.apply(this, args);
    };
  });
  await page.clock.runFor(500);
  const draws = await page.evaluate(() => window.fieldDraws);
  expect(draws).toBeGreaterThan(0);
  expect(draws).toBeLessThan(9);
  expect(requests).toBe(1);
});

test('short windows keep the hunt caption above the name', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 501 });
  await home(page);
  await page.locator('.hero-find').first().hover();
  await expect(open(page, 0)).toHaveCSS('opacity', '1');
  const caption = await open(page, 0).boundingBox();
  const top = await page.locator('#intro h1').evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().top;
  });
  expect(caption.y + caption.height).toBeLessThan(top);
});

test('the hunt retries a failed load, advances on its caption and closes after a quick pass over Travel', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1024, height: 768 });
  let attempts = 0;
  await page.route('**/hero-work.js*', route => ++attempts === 1 ? route.abort() : route.continue());
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype, write = proto.fillText, clear = proto.clearRect;
    window.hunt = { words: new Set(), invalid: 0, clears: 0 };
    proto.fillText = function (text, ...rest) {
      hunt.words.add(text);
      return write.call(this, text, ...rest);
    };
    proto.clearRect = function (...args) {
      if (this.canvas.closest('#intro') || this.canvas.id === 'nokey') hunt.clears++;
      return clear.apply(this, args);
    };
    for (const prop of ['lineWidth', 'strokeStyle']) {
      const original = Object.getOwnPropertyDescriptor(proto, prop);
      Object.defineProperty(proto, prop, { ...original, set(v) {
        if (String(v).includes('NaN')) hunt.invalid++;
        original.set.call(this, v);
      } });
    }
  });
  const start = Date.now();
  await page.clock.install({ time: new Date(start) });
  await home(page);
  const work = page.locator('.hero-find').first(), enter = () => work.dispatchEvent('pointerenter', { pointerType: 'mouse' });
  const failed = page.waitForEvent('requestfailed', r => r.url().includes('hero-work.js'));
  await enter();
  await failed;
  await expect(open(page, 0)).toHaveClass(/is-on/);
  await work.dispatchEvent('pointerleave', { pointerType: 'mouse' });
  await expect(open(page, 0)).not.toHaveClass(/is-on/);
  await advanceHero(page, 20);
  const loaded = page.waitForEvent('requestfinished', r => r.url().includes('hero-work.js'));
  await enter();
  await loaded;
  await expect(work).toHaveCSS('border-radius', '22%');
  await page.clock.pauseAt(new Date(start + 180000));
  await advanceHero(page, 34);
  await work.dispatchEvent('pointerleave', { pointerType: 'mouse' });
  await open(page, 0).dispatchEvent('pointerenter', { pointerType: 'mouse' });
  await advanceHero(page, 241);
  expect(await page.evaluate(() => [...hunt.words])).toEqual(expect.arrayContaining(['1 anomaly', '4 correlated', 'possible threat', 'escalated']));
  expect(await page.evaluate(() => hunt.invalid)).toBe(0);
  // The quiet wall, field and network each paint at most about ten times per second.
  async function checkQuiet(limit) {
    const draws = await page.evaluate(() => hunt.clears);
    await page.clock.runFor(500);
    const delta = await page.evaluate(() => hunt.clears) - draws;
    expect(delta).toBeGreaterThan(0);
    expect(delta).toBeLessThan(limit);
  }
  await checkQuiet(24);
  await page.evaluate(() => {
    const [work, travel] = document.querySelectorAll('.hero-find');
    const send = (el, type) => el.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }));
    send(document.querySelector('.hero-find__caption'), 'pointerleave');
    send(work, 'pointerenter');
    send(work, 'pointerleave');
    send(travel, 'pointerenter');
    send(travel, 'pointerleave');
  });
  await advanceHero(page, 24);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  // A previously loaded wall must yield to the dial in a short, narrow window.
  await page.setViewportSize({ width: 640, height: 420 });
  await advanceHero(page, 5);
  await enter();
  await advanceHero(page, 32);
  await expect(open(page, 0)).toHaveClass(/is-on/);
  expect(await work.evaluate(el => el.style.borderRadius)).toBe('');
  const caption = await open(page, 0).boundingBox();
  const headline = await page.locator('[data-scramble-source]').first().boundingBox();
  expect(caption.y + caption.height).toBeLessThan(headline.y);
  expect(attempts).toBe(2);
  await advanceHero(page, 35);
  await checkQuiet(16);
});

test('the field keeps its paths until the pictures arrive', { tag: '@chromium-only' }, async ({ page }) => {
  await page.route('**/hero-finds.js*', route => route.abort());
  // main.js asks for the file once the page has loaded. Wait for that request to fail, not for half a second.
  const refused = page.waitForEvent('requestfailed', request => /hero-finds\.js/.test(request.url()));
  await page.goto('/index');
  await refused;
  await expect(page.locator('#intro .hero-contour')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('#intro .hero-contour path')).toHaveCount(34);
});

test('a visitor who scrolls at once finds the page under the hero already drawn', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Hold the opening on its first frame, so the wait does not depend on the runner's speed.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    window.waits = () => document.querySelector('#main').getAnimations().filter(a => a.animationName === 'a-below');
    window.waits().forEach(a => a.pause());
  }));
  await page.goto('/index');
  const main = page.locator('#main');
  expect(await page.evaluate(() => window.waits().length)).toBe(1);
  await expect(main).toHaveCSS('visibility', 'hidden');
  await page.mouse.wheel(0, 200);
  await expect(main).toHaveCSS('visibility', 'visible');
});

// The pictures' own state, for what only the canvas shows.
async function inside(page) {
  await page.route('**/hero-finds.js*', async route => {
    const answer = await route.fetch(), code = await answer.text(), at = /finds = spots\(box\)\.map\([^;]*;/;
    expect(code).toMatch(at);
    await route.fulfill({ response: answer, body: code.replace(at, line => line + ' window.heroFinds = finds;') });
  });
}
const view = page => page.evaluate(() => { const s = window.heroFinds[1]; return [-s.spin, s.tilt].map(v => v * 180 / Math.PI); });

test('the lights are the only clue, and the ones opened are remembered for the visit', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage(), found = () => page.evaluate(() => window.heroFinds.map(s => s.found));
  await inside(page);
  await home(page);
  // The hero's own words, with nothing under them but the way to About me.
  await expect(page.locator('#intro > :not(h1, p, svg, canvas, .hero-about, .hero-find, .hero-find__caption)')).toHaveCount(0);
  expect(await found()).toEqual([false, false, false, false]);
  await page.touchscreen.tap(...await point(page, 0));
  await expect(open(page, 0)).toHaveClass(/is-on/);
  await page.touchscreen.tap(...await point(page, 2));
  await expect(open(page, 2)).toHaveClass(/is-on/);
  await page.reload();
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
  expect(await found()).toEqual([true, false, true, false]);
  await context.close();
});

// A page with a clock the test turns, far enough in for the lights and the pictures' own state to be there.
async function leftAlone(page, width, height) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width, height });
  await inside(page);
  await page.clock.install();
  await page.goto('/index');
  await page.clock.runFor(400);
  await turned(page, () => !!window.heroFinds?.length && !!window.heroNet?.at('work'));
}
// Turns the clock a frame at a time until the page says so. Short real waits, because a download may be on its way.
const turned = (page, check) => expect.poll(async () => { await page.clock.fastForward(120); return page.evaluate(check); }, { intervals: [20], timeout: 15000 }).toBe(true);

test('left alone, the lines gather round each light in turn without opening it, and a press that misses is answered', { tag: '@chromium-only' }, async ({ page }) => {
  // A narrow window has the same four lights and far fewer pixels to draw for thirty seconds.
  await leftAlone(page, 390, 844);
  await page.evaluate(() => {
    window.seen = [];
    (function look() { window.seen.push(window.heroFinds.map(s => s.k)); requestAnimationFrame(look); })();
  });
  await advanceHero(page, 250, 120);
  const { order, peak, end } = await page.evaluate(() => {
    const order = [];
    seen.forEach(frame => frame.forEach((k, i) => { if (k > 0 && order.at(-1) !== i) order.push(i); }));
    return { order, peak: Math.max(...seen.flat()), end: seen.at(-1) };
  });
  // Upper right first, then lower left, upper left and lower right: one round, and no more.
  expect(order).toEqual([1, 2, 0, 3]);
  // The start of a picture, never the picture: no caption, nothing marked as opened.
  expect(peak).toBeGreaterThan(0.4);
  expect(peak).toBeLessThan(0.62);
  expect(end).toEqual([0, 0, 0, 0]);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  expect(await page.evaluate(() => [sessionStorage.heroFound || '', window.heroFinds.some(s => s.found)])).toEqual(['', false]);
  // A click on empty space: the nearest light answers with its wide ring, and still nothing opens.
  await page.mouse.click(40, 290);
  expect(await page.evaluate(() => window.heroFinds.map(s => s.touch?.[3] || 0))).toEqual([950, 0, 0, 0]);
  expect(await page.evaluate(() => window.heroNet.at('work').threat.hint)).toBeGreaterThan(0);
  await advanceHero(page, 20);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
});

test('a hand on a gathering light opens it, and the lines do not gather again that visit', { tag: '@chromium-only' }, async ({ page }) => {
  await leftAlone(page, 1440, 900);
  // The first gathering is at the upper-right light, three seconds in.
  await turned(page, () => window.heroFinds[1].k > 0.15);
  expect(await page.evaluate(() => [window.heroFinds[1].gathered, window.heroFinds[1].found])).toEqual([true, false]);
  await page.mouse.move(...await point(page, 1), { steps: 4 });
  await turned(page, () => window.heroFinds[1].k === 1 && !window.heroFinds[1].shy);
  await expect(open(page, 1)).toHaveClass(/is-on/);
  expect(await page.evaluate(() => [window.heroFinds[1].gathered, window.heroFinds[1].found, window.heroFinds[1].z])).toEqual([false, true, 1]);
  await page.mouse.move(720, 60, { steps: 4 });
  await page.evaluate(() => {
    window.again = 0;
    (function look() { window.again += window.heroFinds.filter(s => s.gathered).length; requestAnimationFrame(look); })();
  });
  // Past the seven seconds at which the next light would have had its turn.
  await advanceHero(page, 85, 120);
  expect(await page.evaluate(() => [window.again, window.heroFinds.map(s => s.k)])).toEqual([0, [0, 0, 0, 0]]);
});

test('on a phone a tap that misses is answered by the nearest light, and a swipe that scrolls is not', { tag: '@chromium-only' }, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const rings = () => page.evaluate(() => window.heroFinds.map(s => s.touch?.[3] || 0));
  await inside(page);
  await home(page);
  const [x, y] = await point(page, 1);
  const at = (type, u) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y: 560 - 300 * u }] });
  await at('touchStart', 0);
  for (let i = 1; i <= 10; i++) { await at('touchMove', i / 10); await page.waitForTimeout(16); }
  await at('touchEnd');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40);
  expect(await rings()).toEqual([0, 0, 0, 0]);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.touchscreen.tap(x - 70, y + 75);
  await expect.poll(rings).toEqual([0, 950, 0, 0]);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  expect(await page.evaluate(() => window.heroFinds.some(s => s.found))).toBe(false);
  await context.close();
});

test('taps leave no colour behind on About me or the album arrows', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage(), about = page.locator('.hero-about'), arrow = page.locator('.album-controls button').last();
  await home(page);
  // Polled: a press may still be fading out.
  const look = e => e.evaluate(e => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor].join());
  const before = [await look(about), await look(arrow)];
  await about.tap();
  await expect.poll(() => look(about)).toBe(before[0]);
  if (await page.evaluate(() => matchMedia('(hover: none)').matches)) {
    await arrow.tap();
    await expect.poll(() => look(arrow)).toBe(before[1]);
  }
  await context.close();
});

test('a mouse drags the globe without opening Travel, and a click still opens it', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await inside(page);
  await home(page);
  const [x, y] = await point(page, 1), link = page.locator('.hero-find').nth(1);
  await page.mouse.move(x + 20, y, { steps: 4 });
  await revealed(page, 1);
  await page.waitForFunction(() => window.heroFinds[1].k === 1);
  await expect(link).toHaveCSS('cursor', 'grab');
  const before = await view(page);
  await page.mouse.down();
  await page.mouse.move(x - 80, y + 30, { steps: 12 });
  await expect(link).toHaveCSS('cursor', 'grabbing');
  // Dragging left brings the east round, and dragging down tips the north into view.
  await expect.poll(async () => (await view(page))[0] - before[0]).toBeGreaterThan(20);
  expect((await view(page))[1] - before[1]).toBeGreaterThan(4);
  await page.waitForTimeout(120);
  const held = await view(page);
  await page.mouse.up();
  await expect(link).toHaveCSS('cursor', 'grab');
  // A hand that had stopped leaves it where it is: no jump back to where the pointer would steer it.
  const after = await view(page);
  expect(Math.hypot(after[0] - held[0], after[1] - held[1])).toBeLessThan(2);
  await expect(page).toHaveURL(/\/index$/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/travel$/);
});

test('a finger drags the globe, a tap still flies to a place and a swipe up scrolls', { tag: '@chromium-only' }, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  await inside(page);
  await home(page);
  const [x, y] = await point(page, 1);
  const stroke = async (dx, dy) => {
    const at = (type, u) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - dx / 2 + dx * u, y: y - dy / 2 + dy * u }] });
    await at('touchStart', 0);
    // At a finger's speed: a stroke with no time in it makes the headless shell swallow the next tap.
    for (let i = 1; i <= 10; i++) { await at('touchMove', i / 10); await page.waitForTimeout(16); }
    await at('touchEnd');
  };
  await page.touchscreen.tap(x, y);
  await revealed(page, 1);
  await page.waitForFunction(() => window.heroFinds[1].k === 1);
  const before = await view(page);
  await stroke(-90, 0);
  await expect.poll(async () => (await view(page))[0] - before[0]).toBeGreaterThan(25);
  await expect(open(page, 1)).toContainText('Ten trips, mapped');
  await expect(page).toHaveURL(/\/index$/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.waitForFunction(() => !window.heroFinds[1].fling && performance.now() - window.heroFinds[1].t0 > 2000);
  await page.touchscreen.tap(x, y);
  await expect(open(page, 1)).not.toContainText('Ten trips, mapped');
  await stroke(0, -140);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40);
  await context.close();
});

test('the globe keeps its last city on the caption and does not jump when it scrolls back under a still hand', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await inside(page);
  await home(page);
  const [x, y] = await point(page, 1);
  await page.evaluate(() => scrollTo({ top: innerHeight, behavior: 'instant' }));
  await page.mouse.move(x + 40, y + 10);
  await page.evaluate(() => {
    window.seen = [];
    (function look() { const g = window.heroFinds[1].globe; if (g) window.seen.push([g.see[0], g.bend.some(Number.isNaN)]); requestAnimationFrame(look); })();
    scrollTo({ top: 0, behavior: 'instant' });
  });
  await revealed(page, 1);
  await page.waitForFunction(() => window.heroFinds[1].k === 1);
  await page.mouse.move(x + 44, y + 10, { steps: 2 });
  await page.waitForTimeout(150);
  const back = await page.evaluate(() => ({ broken: seen.filter(s => s[1]).length, jump: Math.max(...seen.slice(1).map((s, i) => Math.abs(s[0] - seen[i][0]))) }));
  expect(back.broken).toBe(0);
  expect(back.jump).toBeLessThan(12);
  // Feel round for a city, then go down over the sea to the caption.
  const city = () => page.evaluate(() => { const g = window.heroFinds[1].globe; return g.near ? g.to : -1; });
  for (let i = 0; i < 40 && await city() < 0; i++) { await page.mouse.move(x + 2.5 * i * Math.cos(i), y - 30 + 2.5 * i * Math.sin(i)); await page.waitForTimeout(110); }
  await page.waitForTimeout(300);
  const met = await city();
  expect(met).toBeGreaterThanOrEqual(0);
  const caption = await open(page, 1).boundingBox();
  await page.mouse.move(caption.x + caption.width / 2, caption.y + 12, { steps: 16 });
  await expect.poll(city).toBe(met);
  await page.waitForTimeout(500);
  expect(await city()).toBe(met);
});

test('a phone hunts on six large screens that stand still, a desktop on fifteen', { tag: '@chromium-only' }, async ({ browser }) => {
  for (const [width, height, screens] of [[390, 844, 6], [375, 553, 6], [1440, 900, 15]]) {
    const phone = width < 500, context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await inside(page);
    await home(page);
    if (phone) await page.touchscreen.tap(...await point(page, 0)); else await page.mouse.move(...await point(page, 0), { steps: 4 });
    await revealed(page, 0);
    await page.waitForFunction(() => window.heroFinds[0].wall && window.heroFinds[0].k === 1);
    expect(await page.evaluate(() => window.heroFinds[0].wall.length), `${width}x${height}`).toBe(screens);
    const rows = () => page.evaluate(() => window.heroFinds[0].m.pos.slice()), first = await rows();
    await page.waitForTimeout(400);
    const moved = (await rows()).filter((v, i) => v !== first[i]).length;
    if (phone) expect(moved).toBeLessThanOrEqual(1); else expect(moved).toBeGreaterThan(8);
    await context.close();
  }
});

test('the amber lights come up gently and stay lit', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/index');
  await page.clock.runFor(400);
  await expect.poll(async () => { await page.clock.runFor(100); return page.evaluate(() => !!window.heroNet?.at('work')); }).toBe(true);
  await page.evaluate(() => {
    window.lights = [];
    (function look() { window.lights.push(['work', 'travel', 'personal', 'projects'].map(id => window.heroNet.at(id)?.w || 0)); requestAnimationFrame(look); })();
  });
  await page.clock.runFor(2000);
  await advanceHero(page, 550);
  const { rise, low, frames } = await page.evaluate(() => ({ frames: lights.length,
    rise: Math.max(...lights.slice(1).flatMap((l, i) => l.map((w, k) => w - lights[i][k]))),
    low: Math.min(...lights.slice(-400).flat()) }));
  expect(frames).toBeGreaterThan(400);
  expect(rise).toBeLessThan(0.3);
  expect(low).toBeGreaterThan(0.7);
});

test('leaving Home before the headline has settled leaves it readable on the way back', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index');
  const line = page.locator('#intro [data-scramble-source]');
  const event = type => page.evaluate(type => dispatchEvent(new PageTransitionEvent(type, { persisted: true })), type);
  await event('pagehide');
  await event('pageshow');
  await expect(line).toHaveText(/I build agentic AI products\s*for real-world security operations\./);
  await page.waitForTimeout(300);
  await expect(line).toHaveText(/I build agentic AI products\s*for real-world security operations\./);
});
