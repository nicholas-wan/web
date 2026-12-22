const { test, expect } = require('@playwright/test');
const BASE = 'http://127.0.0.1:' + (process.env.PW_PORT || '4321'); // matches playwright.config.cjs

// The galleries have no control row (docs/contracts/personal.md, 17 Oct 2026). Its class has left the source, so no check is left for it here (22 Dec 2026).
test('personal galleries play on touch', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto(BASE + '/personal');
  const event = page.locator('[data-timeline-event]', { hasText: 'Latte & Mocha' });
  await event.scrollIntoViewIfNeeded();
  await expect(event).toHaveClass(/is-gallery-active/);
  await expect(event.locator('.personal-event-card__image img').first()).toHaveCSS('animation-name', 'personal-card-slideshow-first');
  await context.close();
});

test('desktop downloads only the cover until a reader hovers the card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  const hits = [];
  page.on('request', request => hits.push(request.url()));
  await page.goto('/personal');
  const frames = page.locator('.personal-event-card__image--cats img');
  await expect.poll(() => frames.first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  expect(hits.some(url => /cats-[2-5]/.test(url))).toBe(false);
  await frames.first().locator('..').hover();
  await expect.poll(() => frames.evaluateAll(imgs => imgs.filter(img => img.naturalWidth).length)).toBe(5);
  expect(hits.some(url => url.includes('house_4'))).toBe(false);
});

test('keyboard focus plays the standalone galleries on desktop', async ({ browser }) => {
  // The suite defaults to reduced motion, which correctly holds the first photo.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto(BASE + '/personal');
  for (const name of ['Orientation Group Leader photos', 'Naval Diving Unit photos']) {
    const card = page.getByRole('group', { name, exact: true });
    // Tab to the card like a keyboard user: script focus does not set
    // :focus-visible, which is what plays the crossfade.
    for (let i = 0; i < 60 && !(await card.evaluate(el => el === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(card).toBeFocused();
    await expect(card.locator('.personal-event-card__image img').first()).not.toHaveCSS('animation-name', 'none');
  }
  await context.close();
});

test('Personal follows Projects and leads to Travel', async ({ page }) => {
  await page.goto('/personal');
  await expect(page.locator('.site-pager__link--previous')).toHaveAttribute('href', 'projects');
  await expect(page.locator('.site-pager__link--next')).toHaveAttribute('href', 'travel');
});

test('Personal shows the continuous timeline and linked galleries on the opening screen', async ({ page }) => {
  await page.goto('/personal');
  const covers = page.locator('.personal-memory a.personal-event-card');
  await expect(covers).toHaveCount(3);
  const nag = page.getByRole('link', {name: /Meet them in Nag-bot/});
  await expect(nag).toHaveAttribute('href', 'projects#demo-nag-bot');
  await expect(page.locator('#personal-year-2025 + div a.personal-event-card')).toHaveAttribute('href', /instagram/);
  await expect(page.locator('#personal-year-2024 + div a[href="house"]')).toHaveAttribute('href', 'house');
  await expect(covers.nth(0)).toHaveAttribute('href', 'https://www.instagram.com/twoshotsofcuteness/');
  await expect(covers.nth(1)).toHaveAttribute('href', 'house');
  await expect(covers.nth(2)).toHaveAttribute('href', 'prewed');
  await expect(page.locator('[data-timeline-years] [data-timeline-event]')).toHaveCount(8);
  for (const width of [320, 390, 736, 737, 1440, 1920]) {
    await page.setViewportSize({width, height: 900});
    await page.evaluate(() => document.fonts.ready);
    const frames = await covers.locator('.personal-event-card__image').evaluateAll(items =>
      items.map(el => el.getBoundingClientRect().toJSON()));
    for (const frame of frames) {
      expect(frame.x).toBeGreaterThanOrEqual(0);
      expect(frame.right).toBeLessThanOrEqual(width);
      expect(frame.width / frame.height).toBeCloseTo(1.5, 1);
    }
    await expect(page.locator('#personal-year-2025')).toBeInViewport();
    const line = await page.locator('.personal-timeline-year__events').first().evaluate(group => {
      const rail = getComputedStyle(group, '::before');
      const box = group.getBoundingClientRect();
      return { x: box.left + parseFloat(rail.left), y: box.top + parseFloat(rail.top), width: parseFloat(rail.width) };
    });
    expect(line.width).toBeGreaterThan(0);
    expect(line.y).toBeLessThan(frames[0].top);
    await nag.click({trial:true});
    const instagram = await covers.first().locator('.personal-event-card__instagram').boundingBox();
    expect((await nag.boundingBox()).y).toBeGreaterThan(instagram.y + instagram.height);
    await expect(covers.first().locator('.personal-event-card__image')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.personal-marker').first()).toBeInViewport();
    expect(frames[2].top).toBeGreaterThan(frames[1].bottom);
    if (width <= 736) {
      expect(line.x).toBeLessThan(frames[0].x);
      expect(frames[0].width).toBeGreaterThan(width * .77);
      expect(frames[1].top).toBeGreaterThan(frames[0].bottom);
    } else {
      expect(frames[0].right).toBeLessThan(line.x);
      expect(frames[1].left).toBeGreaterThan(line.x);
    }
  }
});

test('Personal renders a local icon for every timeline entry', async ({ page }) => {
  await page.goto('/personal');
  const icons = page.locator('.personal-marker use');
  await expect(icons).toHaveCount(8);
  await expect.poll(() => icons.evaluateAll(els => els.every(el => el.getBBox().width > 0))).toBe(true);
});

test('a linked entry\'s timeline icon opens its page, at every width', async ({ browser }) => {
  // Owner, 20 Dec 2026: "clicking the timeline respective icon should bring to
  // the page too". The icon sits inside its card link; on phones a 44px square
  // around it takes the tap. Entries without a page keep a plain icon.
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]]) {
    const touch = width <= 820;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
    const page = await context.newPage();
    await page.goto(BASE + '/personal');
    await expect(page.locator('a.personal-event-card > .personal-marker')).toHaveCount(3);
    const hits = () => page.evaluate(phone => [...document.querySelectorAll('.personal-marker')].map(marker => {
      marker.scrollIntoView({ block: 'center', behavior: 'instant' });
      const box = marker.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const offsets = phone ? [[0, 0], [-21, -21], [21, -21], [-21, 21], [21, 21]] : [[0, 0]];
      return offsets.map(([dx, dy]) => {
        const link = document.elementFromPoint(x + dx, y + dy)?.closest('a');
        return link ? link.getAttribute('href') : 'none';
      }).join(' ');
    }), width <= 736);
    const expected = ['https://www.instagram.com/twoshotsofcuteness/', 'house', 'prewed', 'none', 'none', 'none', 'none', 'none']
      .map(href => Array(width <= 736 ? 5 : 1).fill(href).join(' '));
    // The page fades in, so poll until hit testing reaches the cards.
    await expect.poll(hits).toEqual(expected);
    if (width <= 736) {
      // A real tap beside the House icon, inside its 44px square, opens House.
      const marker = page.locator('a[href="house"] > .personal-marker');
      await marker.scrollIntoViewIfNeeded();
      const box = await marker.boundingBox();
      expect(box.width).toBeLessThan(44);
      await page.touchscreen.tap(box.x + box.width / 2 + 16, box.y + box.height / 2 + 14);
      await expect(page).toHaveURL(/\/house$/);
    }
    await context.close();
  }
});

test('Personal reserves the sketches, defers distant art and honours reduced motion', async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844});
  const requested = [];
  page.on('request', request => {
    if (request.url().includes('/personal/sketches/')) requested.push(request.url());
  });
  await page.goto('/personal');
  const sketches = page.locator('.memory-art img');
  await expect(sketches).toHaveCount(8);
  await expect.poll(() => sketches.first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  expect(requested.some(url => url.endsWith('/diving.svg'))).toBe(false);
  await expect(page.locator('.paper-light')).toBeHidden();
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await expect(page.locator('.paper-light')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => sketches.last().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.paper-light i').last()).toHaveCSS('opacity', '1');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(page.locator('.paper-light')).toBeHidden();
});

/* A sketch draws frame by frame on the page's own clock: 1.8 s of pen, each frame counting for 50 ms at
   most, so a busy computer took several seconds over one. The sketch tests take the clock in hand and
   step it 50 ms a frame, some 37 frames for a sketch (23 Dec 2026). Fetching the sketch and noticing that
   it is on screen keep real time. */
// A mark is unfinished while it is hidden or still carries its dash. -1: the sketch is not laid out yet.
const unfinished = art => art.evaluate(el => {
  const marks = [...el.querySelectorAll('.memory-art__drawing :is(path, circle)')];
  return marks.length ? marks.filter(m => m.style.display === 'none' || m.style.strokeDasharray).length : -1;
});
async function drawn(page, art, limit) {
  for (let frames = 0; frames < 80 && await unfinished(art) !== 0; frames += 1) await page.clock.fastForward(50);
  await expect.poll(() => unfinished(art), limit).toBe(0);
}

test('Personal sketches draw once on arrival and stay', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.clock.install();
  const requested = [];
  page.on('request', request => {
    if (request.url().includes('/personal/sketches/')) requested.push(request.url());
  });
  await page.goto(BASE + '/personal');
  const arts = page.locator('.memory-art');
  await drawn(page, arts.first());
  await expect(arts.first().locator('img')).toHaveCSS('opacity', '0');
  expect(requested.some(url => url.endsWith('/diving.svg'))).toBe(false);
  // The 2024 sketch sits whole at the foot of this screen, inside the bottom
  // quarter, so it waits until the reader scrolls it up.
  await expect(arts.nth(1)).toBeInViewport({ ratio: 1 });
  const notStarted = art => art.evaluate(el => {
    const marks = [...el.querySelectorAll('.memory-art__drawing :is(path, circle)')];
    return marks.length > 0 && marks.every(m => m.style.display === 'none');
  });
  await expect.poll(() => notStarted(arts.nth(1))).toBe(true);
  // Both sketches were watched from the same moment and the first has drawn, so this one has had its
  // turn to start. 400 ms of frames would show its first marks.
  await page.clock.runFor(400);
  expect(await notStarted(arts.nth(1))).toBe(true);
  await page.evaluate(() => window.scrollBy(0, 300));
  await drawn(page, arts.nth(1));

  await arts.last().scrollIntoViewIfNeeded();
  await drawn(page, arts.last());
  const box = await arts.last().evaluate(el => [el, el.querySelector('svg')].map(n => {
    const r = n.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map(Math.round);
  }));
  expect(box[1]).toEqual(box[0]);

  // Going back up leaves the finished cats alone.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(arts.first()).toBeInViewport();
  expect(await unfinished(arts.first())).toBe(0);

  // Turning on reduced motion brings back the plain images.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.memory-art__drawing')).toHaveCount(0);
  await expect(arts.first().locator('img')).toHaveCSS('opacity', '1');
  await context.close();
});

test('the last Personal sketch still draws on a screen too tall to lift it', async ({ browser }) => {
  // At 2400px the page cannot scroll the diving sketch above the bottom
  // quarter, so it draws once whole on screen instead of staying empty.
  const context = await browser.newContext({ viewport: { width: 1440, height: 2400 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(BASE + '/personal');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = page.locator('.memory-art').last();
  await expect(last).toBeInViewport({ ratio: 1 });
  await drawn(page, last, { timeout: 8000 });
  await context.close();
});

test('a Personal sketch that cannot be drawn shows its image', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.route('**/sketches/latte-mocha.svg', route =>
    route.request().resourceType() === 'fetch' ? route.abort() : route.continue());
  await page.goto(BASE + '/personal');
  const art = page.locator('.memory-art').first();
  await expect(art).not.toHaveClass(/to-draw/);
  await expect(art.locator('img')).toHaveCSS('opacity', '1');
  await expect.poll(() => art.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await context.close();
});

test('a printed Personal page shows every sketch whole', async ({ browser }) => {
  // Sketches below the fold have not drawn (or even loaded) when printing.
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.goto(BASE + '/personal');
  await expect(page.locator('.memory-art.to-draw')).toHaveCount(8);
  await page.emulateMedia({ media: 'print' });
  const images = page.locator('.memory-art > img');
  for (let i = 0; i < 8; i += 1) {
    await expect(images.nth(i)).toHaveCSS('opacity', '1');
    await expect(images.nth(i)).toBeVisible();
  }
  await expect(page.locator('.memory-art__drawing').first()).toBeHidden();
  await context.close();
});

test('a stalled Personal sketch pauses instead of skipping to the end', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(BASE + '/personal');
  const cats = page.locator('.memory-art').first();
  const waiting = () => cats.evaluate(el => el.querySelectorAll('.memory-art__drawing [style*="display: none"]').length);
  await expect.poll(waiting).toBeGreaterThan(20);
  // The pen is down: a frame has drawn, so the next one has a gap to measure.
  const begun = () => cats.evaluate(el => el.querySelectorAll('.memory-art__drawing :is(path, circle):not([style*="display: none"])').length);
  for (let t = 0; t < 2000 && !(await begun()); t += 16) await page.clock.runFor(16);
  expect(await begun()).toBeGreaterThan(0);
  expect(await waiting()).toBeGreaterThan(20);
  // No frame for 2.5 s, longer than the whole draw, as in a hidden tab: the clock jumps and the next
  // frame sees the whole gap. (This blocked the page for a real 2.5 s until 23 Dec 2026.)
  await page.clock.fastForward(2500);
  await page.clock.runFor(32);
  expect(await waiting()).toBeGreaterThan(0);
  await drawn(page, cats, { timeout: 6000 });
  expect(await waiting()).toBe(0);
  await context.close();
});
