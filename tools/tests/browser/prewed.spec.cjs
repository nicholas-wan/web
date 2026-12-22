const { test, expect } = require('@playwright/test');

const openPage = '#stage > .view:not([hidden])';
async function settled(page, stems) {
  const book = page.locator('#book');
  await expect(book).not.toHaveClass(/swinging|shut/);
  await expect(page.locator(openPage)).toHaveAttribute('data-stems', stems);
  await expect(page.locator('#stage > .turning, .inside img')).toHaveCount(0);
}
// Jump the turn, swing or lean that is under way to its end, as the thickness test in site-smoke.spec.cjs
// does. Each of them ends on the finish event of one of its own animations, so finish() runs the same
// ending a full run would, without the 0.5 to 0.9 s of watching (23 Dec 2026). It leaves a page under a
// hand alone: a drag holds its animations paused and a loop seeks them.
const land = page => page.evaluate(() => new Promise(done => {
  for (const a of document.querySelector('.table').getAnimations({ subtree: true }))
    if (a.constructor === Animation && a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
  requestAnimationFrame(() => done());
}));

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test('the cover opens and closes at either end at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // The laptop turns every page with motion. The phone reads with less motion until the replay, which is
    // the part that needs the animation: the same walk without the waits (23 Dec 2026).
    await page.emulateMedia({ reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
    await page.goto('/prewed');
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // A coasting trackpad should not advance again behind the cover.
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++)
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: 48, cancelable: true }));
    });
    await land(page);
    await settled(page, width === 390 ? '0012 0023' : '0012');
    await page.locator('.turn.prev').click();
    await land(page);
    await expect(page.locator('#book')).toHaveClass(/shut/);
    await expect(page.locator('#strip')).toBeHidden();
    await page.locator(width === 390 ? '#begin' : '#browse').click();
    await land(page);
    await page.locator('#strip button').last().click();
    await land(page);
    const last = width === 390 ? '0201 0194' : '0194';
    await settled(page, last);
    await page.locator('.turn.next').click();
    await land(page);
    await expect(page.locator('#onward')).toBeVisible();
    await expect(page.locator('.back-cover')).toBeVisible();
    await expect(page.locator('.jacket')).toBeHidden();
    await expect(page.locator('#again')).toHaveCSS('font-size', '12px');
    await expect(page.locator('.way-back a').first()).toBeHidden();
    await expect(page.locator('.keepsake')).toBeVisible();
    await page.locator(width === 390 ? '.turn.prev' : '#last-page').click();
    await land(page);
    await settled(page, last);
    await page.locator('.turn.next').click();
    await land(page);
    await expect(page.locator('#again')).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Replay turns both covers together, without exposing a spread in between.
    const flip = await page.evaluate(() => {
      document.querySelector('#again').click();
      const board = document.querySelector('.board');
      const [animation] = board.getAnimations();
      const frames = animation.effect.getKeyframes();
      return {
        open: !!document.querySelector('#stage').offsetHeight,
        edge: frames.some(frame => frame.transform.includes('rotateY(90deg)')),
        end: frames.at(-1).transform
      };
    });
    expect(flip.open).toBe(false);
    expect(flip.edge).toBe(true);
    expect(flip.end).toContain('rotateY(180deg)');
    await land(page);
    await expect(page.locator('#begin')).toBeVisible();
    await expect(page.locator('.back-cover')).toBeHidden();
    await expect(page.locator('.jacket')).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.mouse.move(width / 2, height / 2);
    // A new upward wheel gesture undoes the flip. Replay once more, then read.
    await page.mouse.wheel(0, -120);
    await expect(page.locator('#book')).toHaveClass(/rolling|at-end/);
    await land(page);
    await expect(page.locator('#again')).toBeVisible();
    await page.locator('#again').click();
    await land(page);
    await expect(page.locator('#begin')).toBeVisible();
    // A wheel within 220 ms of the last one is the tail of the same gesture, and the turns between the two
    // no longer take that long.
    await page.waitForTimeout(300);
    await page.mouse.wheel(0, 120);
    await expect(page.locator('#book')).not.toHaveClass(/shut/);
    await land(page);
    await settled(page, width === 390 ? '0012 0023' : '0012');
    await expect(page.locator('#book img')).toHaveCount(25);
    expect(errors).toEqual([]);
  });
}

test('album shortcuts, location and replay follow the current page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/prewed');
  await page.locator('#browse').click();
  await expect(page.locator('#strip')).toBeVisible();
  await page.locator('#hide-pages').click();
  await expect(page.locator('#begin')).toBeVisible();
  await page.locator('#browse').click();
  await page.locator('#strip button').nth(6).click();
  await settled(page, '0093 0098');
  await expect(page.locator('#location-name')).toHaveText('The reservoir');
  await expect(page.locator('#position')).toHaveText('07 / 15');
  await page.locator('.turn.next').click();
  await expect(page.locator('#location-name')).toHaveText('Marina Bay');
  await expect(page.locator('#position')).toHaveText('08 / 15');
  await page.locator('#strip button').last().click();
  await page.locator('.turn.next').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#last-page')).toBeHidden();
  await page.locator('#again').click();
  await expect(page.locator('#begin')).toBeVisible();
  await expect(page.locator('#book')).not.toHaveClass(/rolling/);
  await page.locator('#begin').click();
  await settled(page, '0012 0023');
  await expect(page.locator('#position')).toHaveText('01 / 15');
  await page.locator('.turn.prev').click();
  await expect(page.locator('#begin')).toBeVisible();
  await expect(page.locator('#browse')).toBeHidden();
});

test('the strip mirrors all 24 prints when the book regroups on rotation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/prewed');
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height });
    if (width === 390) await settled(page, '0183 0191');
    const pages = await page.evaluate(() => {
      const frames = [];
      for (const button of document.querySelectorAll('#strip button')) {
        button.click();
        const spread = document.querySelector('#stage > .view:not([hidden])');
        const strip = button.querySelector('.mv');
        function measure(node, root, style) {
          const rect = node.getBoundingClientRect(), area = root.getBoundingClientRect();
          return {
            bounds: [(rect.left - area.left) / area.width, (rect.top - area.top) / area.height,
              rect.width / area.width, rect.height / area.height],
            zoom: style.scale
          };
        }
        const prints = [...spread.querySelectorAll('.ph')].map(p =>
          measure(p, spread, getComputedStyle(p.querySelector('img'))));
        const thumbs = [...strip.querySelectorAll('i')].map(i =>
          measure(i, strip, getComputedStyle(i, '::before')));
        frames.push({ stems: spread.dataset.stems, mini: strip.dataset.stems, prints, thumbs });
      }
      return frames;
    });
    expect(pages).toHaveLength(15);
    expect(new Set(pages.flatMap(p => p.stems.split(' '))).size).toBe(24);
    for (const { stems, mini, prints, thumbs } of pages) {
      expect(mini).toBe(stems);
      expect(thumbs).toHaveLength(prints.length);
      prints.forEach(({ bounds, zoom }, i) => {
        expect(thumbs[i].zoom).toBe(zoom);
        bounds.forEach((size, j) => expect(thumbs[i].bounds[j], stems).toBeCloseTo(size, 2));
      });
    }
    const walk = pages.find(p => p.stems === '0146 0162').prints;
    expect(walk[0].bounds[3]).toBeGreaterThan(width === 390 ? 0.49 : 0.85);
    expect(walk[0].bounds[3]).toBeGreaterThan(walk[1].bounds[3]);
    if (width === 1280) await page.locator('#strip button').nth(12).click();
  }
});

test('a drag opens the cover and a short pull settles back without opening the viewer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/prewed');
  const { mouse } = page;
  await mouse.move(815, 370);
  await mouse.down();
  await mouse.move(470, 370, { steps: 12 });
  await expect(page.locator('#book')).toHaveClass(/swinging/);
  await mouse.up();
  await settled(page, '0012');
  const right = () => page.locator('#book').evaluate(el => getComputedStyle(el, '::after').right);
  const before = await right();
  await mouse.move(970, 380);
  await mouse.down();
  await mouse.move(940, 380, { steps: 4 });
  await page.waitForTimeout(150);
  expect(await right()).not.toBe(before);
  await mouse.up();
  await settled(page, '0012');
  expect(await right()).toBe(before);
  await expect(page.locator('.lean:visible')).toHaveCount(0);
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  test('touch can open, cancel, advance and close with motion set to ' + reducedMotion, async ({ browser, baseURL }) => {
    const phone = await browser.newPage({
      baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion
    });
    try {
      // A page let go falls frame by frame on the page's own clock (fall() in prewed.html), about half a
      // second each time. With the clock in hand those frames run at once after each swipe (23 Dec 2026).
      const moving = reducedMotion === 'no-preference';
      if (moving) await phone.clock.install();
      await phone.goto('/prewed');
      // Use real pointer capture. A dispatched event misses the transfer from
      // the picture or jacket to the book after the first move.
      const client = await phone.context().newCDPSession(phone);
      async function swipe(reverse, cancel = false) {
        for (const x of [320, 290, 160, 60]) {
          await client.send('Input.dispatchTouchEvent', {
            type: x === 320 ? 'touchStart' : 'touchMove',
            touchPoints: [{ x: reverse ? 390 - x : x, y: 360 }]
          });
        }
        await client.send('Input.dispatchTouchEvent', {
          type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: []
        });
        if (moving) await phone.clock.runFor(700);
      }
      await swipe(false);
      await settled(phone, '0012 0023');
      await swipe(false, true);
      await settled(phone, '0012 0023');
      await swipe(false);
      await settled(phone, '0021');
      await swipe(true);
      await settled(phone, '0012 0023');
      await swipe(true);
      await expect(phone.locator('#book')).toHaveClass(/shut/);
      await phone.keyboard.press('End');
      await land(phone);
      await settled(phone, '0201 0194');
      await swipe(false);
      await phone.locator('#again').tap();
      await land(phone);
      await expect(phone.locator('#begin')).toBeVisible();
      await swipe(true);
      await expect(phone.locator('#again')).toBeVisible();
      await swipe(true);
      await settled(phone, '0201 0194');
      await expect(phone.locator('.lean:visible')).toHaveCount(0);
    } finally {
      await phone.close();
    }
  });
}

test('a spread on an odd viewport has no hairline through the photo during a drag', async ({ page }) => {
  await page.setViewportSize({ width: 1511, height: 983 });
  await page.goto('/prewed');
  // Replace the two prints with solid ink to expose even one pixel of the other page.
  await page.addStyleTag({ content: `
    .pg .ph { visibility: hidden }
    .view[data-stems="0039"] .pg { background: black }
    .view[data-stems="0064"] .pg { background: white }
  ` });
  await page.locator('#browse').click();
  await page.locator('#strip button').nth(5).click();
  await settled(page, '0064');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.mouse.move(355, 450);
  await page.mouse.down();
  // Hold the leaf on each side of upright. Only the fold is sampled.
  for (const x of [570, 950]) {
    await page.mouse.move(x, 450, { steps: 5 });
    await expect(page.locator('.leaf')).toHaveCount(1);
    const image = await page.screenshot({ clip: { x: 749, y: 449, width: 12, height: 2 } });
    const red = await page.evaluate(async data => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(0, 0, img.width, 1).data].filter((_, i) => i % 4 === 0);
    }, image.toString('base64'));
    if (x < 755) expect(Math.min(...red)).toBeGreaterThan(160);
    else expect(Math.max(...red)).toBeLessThan(65);
  }
  await page.mouse.up();
  await settled(page, '0039');
});

test('landscape has room for the album, all six menu links and the rail', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/prewed');
  await page.locator('#browse').click();
  const strip = await page.locator('#strip').boundingBox();
  expect(strip.width).toBeGreaterThan(400);
  expect(strip.y + strip.height).toBeLessThanOrEqual(320);
  await page.locator('.menu-toggle').click();
  await expect(page.locator('#sections a').last()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowRight');
  await page.mouse.click(280, 230);
  await expect(page.locator('#sections')).toBeHidden();
  await expect(page.locator('#book')).toHaveClass(/shut/);
  await page.locator('#strip button').nth(1).click();
  await settled(page, '0021 0037');
  await page.setViewportSize({ width: 320, height: 568 });
  await settled(page, '0021');
  await expect(page.locator('.folio')).toBeInViewport({ ratio: 1 });
});

test('phone prepares the original prints before the gallery and keeps a fast tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let releasePhoto, releaseGallery;
  const photo = new Promise(resolve => { releasePhoto = resolve; });
  const gallery = new Promise(resolve => { releaseGallery = resolve; });
  const requests = [];
  page.on('request', req => requests.push(req.url()));
  await page.route(/\/0012-\d+\.avif$/, async route => { await photo; await route.continue(); });
  await page.route('**/gallery.js*', async route => { await gallery; await route.continue(); });
  try {
    await page.goto('/prewed', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => requests.some(url => url.includes('/0012-'))).toBe(true);
    expect(requests.filter(url => url.includes('/0053-'))).toHaveLength(1);
    expect(requests.some(url => /\/gallery\.js|\/prewed-lean\.js|\/th-/.test(url))).toBe(false);
    releasePhoto();
    await expect(page.locator('#strip .primed').first()).toBeAttached();
    expect(await page.locator('#strip .primed').count()).toBeLessThan(15);
    await page.locator('#begin').click();
    await expect(page.locator('#strip')).toHaveClass(/live/);
    await page.locator(openPage + ' img').first().click();
    releaseGallery();
    await expect(page.locator('.lean')).toBeVisible();
    await expect(page.locator('.lean')).toHaveAttribute('aria-label', /^Close view: /);
    await expect(page.locator('.ph[data-stem="0012"] .sheen')).toHaveCount(1);
  } finally {
    releasePhoto();
    releaseGallery();
  }
});

test('a stalled phone print cannot block navigation or reopen a cancelled tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let releasePhoto, releaseScript;
  const photo = new Promise(resolve => { releasePhoto = resolve; });
  const script = new Promise(resolve => { releaseScript = resolve; });
  await page.route(/\/0012-\d+\.avif$/, async route => { await photo; await route.continue(); });
  await page.route('**/gallery.js*', async route => { await script; await route.continue(); });
  try {
    const request = page.waitForRequest(/\/0012-\d+\.avif$/);
    await page.goto('/prewed', { waitUntil: 'domcontentloaded' });
    await request;
    await page.locator('#begin').click();
    await expect(page.locator('#strip')).toHaveClass(/live/);
    await page.locator(openPage + ' img').last().click();
    await page.keyboard.press('ArrowRight');
    await settled(page, '0021');
    releaseScript();
    await expect(page.locator(openPage + ' img')).toHaveAttribute('role', 'button');
    releasePhoto();
    await page.waitForFunction(() => typeof window.galleryViewer === 'function');
    await expect(page.locator('.lean:visible')).toHaveCount(0);
    await page.locator(openPage + ' img').click();
    await expect(page.locator('.lean')).toBeVisible();
    await expect(page.locator('.ph[data-stem="0021"] .sheen')).toHaveCount(1);
  } finally {
    releasePhoto();
    releaseScript();
  }
});

test('a tap queued before the close view loads leans in once it has', async ({ page }) => {
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  await page.route('**/prewed-lean.js*', async route => { await ready; await route.continue(); });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await page.locator(openPage + ' img').first().click();
  release();
  await expect(page.locator('.lean')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lean')).toBeHidden();
  await expect(page.locator('#position')).toHaveText(/^01/);
});

test('failed cover and spread AVIFs retry their own fallback', async ({ page }) => {
  await page.route(/prewed\/(0053|0012)-\d+\.avif/, route => route.abort());
  await page.goto('/prewed');
  const loaded = photo => page.locator(photo + ' img').evaluate(img =>
    img.naturalWidth > 0 && /-min.*\.(webp|jpg)$/.test(img.currentSrc));
  await expect.poll(() => loaded('.cover-photo')).toBe(true);
  await page.locator('#begin').click();
  await expect.poll(() => loaded('.ph[data-stem="0012"]')).toBe(true);
});

test('print keeps the jacket plus all twenty-four inside photos', async ({ page }) => {
  await page.goto('/prewed');
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const photos = page.locator('#book .ph img');
  await expect.poll(() => photos.evaluateAll(list => list.filter(img => img.naturalWidth && img.offsetHeight).length)).toBe(25);
  await expect(page.locator('#book')).toHaveCSS('transform', 'none');
  await expect(page.locator('.turn.next')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.jacket').click();
  await page.locator(openPage + ' img').first().click();
  const viewer = page.locator('.lean');
  await expect(viewer).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(viewer).toBeHidden();
  await expect(page.locator('body')).toHaveCSS('position', 'static');
  await expect(page.locator('#book')).toHaveCSS('transform', 'none');
  await expect(page.locator('#book img:visible')).toHaveCount(25);
  await page.emulateMedia({ media: 'screen' });
  await expect(viewer).toBeVisible();
});

/* Leaning in to the book (22 Dec 2026, owner: "defeats purpose of the binder", then "Build it"): no viewer opens. */
// The suite asks for less motion; these want the real movement.
const moving = page => page.emulateMedia({ reducedMotion: 'no-preference' });
const printBox = (page, n = 0) => page.locator(openPage + ' .ph').nth(n).evaluate(element => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return [left, top, width, height].map(Math.round);
});
const lean = async (page, n = 0) => {
  await page.locator(openPage + ' img').nth(n).click();
  await expect(page.locator('.lean')).toBeVisible();
};
const atRest = page => page.evaluate(() => !document.getAnimations().some(a => a.effect.target && a.effect.target.id === 'book'));
// The eye's flight (760 ms in, 640 ms out, 260 to 620 ms to settle) is landed, not watched; this polled
// every 50 ms until 23 Dec 2026.
const arrived = async page => {
  await land(page);
  expect(await atRest(page)).toBe(true);
};
// A press within 350 ms of leaning in counts as the second tap of a double tap, and the wheel is ignored
// for 500 ms. The lean itself used to outlast both.
const leaningFor = (page, ms) => page.waitForFunction(ms => Date.now() - document.querySelector('.lean').opened > ms, ms);
// Nothing of the close view may outlast it.
const leaningOut = page => page.evaluate(() => { const on = document.documentElement.classList; return on.contains('leaning-out') || !on.contains('leaning'); });
const steppedBack = async page => {
  // Back and a pinch reach the page a moment after the call that sent them, so land the way out only once
  // it has begun (or is already over, as with less motion or a turned phone).
  await expect.poll(() => leaningOut(page), { intervals: [20] }).toBe(true);
  await land(page);
  await expect(page.locator('.lean')).toBeHidden();
  expect(await page.evaluate(() => ({ book: document.getElementById('book').style.cssText.includes('transform'), far: document.querySelector('.table').style.getPropertyValue('--far'),
    parts: document.querySelectorAll('.sheen,.lustre').length, root: /lean/.test(document.documentElement.className) }))).toEqual({ book: false, far: '', parts: 0, root: false });
};

for (const [width, height, closer] of [[1920, 1080, 1.3], [1440, 900, 1.3], [820, 1180, 1.5], [844, 390, 1.5], [390, 844, 1.8]]) {
  test('a print leans in on its own page, sharp, and back exactly at ' + width + ' x ' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await moving(page);
    await page.goto('/prewed');
    await page.locator('.jacket').click();
    await land(page);
    await settled(page, width <= 1024 && height > width || width < 737 ? '0012 0023' : '0012');
    const before = await printBox(page);
    await lean(page);
    await arrived(page);
    const near = await printBox(page);
    expect(near[2] / before[2]).toBeGreaterThanOrEqual(closer - .02);
    await expect(page.locator('.lightbox')).toHaveCount(0);
    for (const aside of ['.bar', '.rail', '.turn.next']) await expect(page.locator(aside)).toHaveCSS('opacity', '0');
    const image = page.locator(openPage + ' img').first();
    await expect.poll(() => image.evaluate(img => img.naturalWidth >= Math.min(1600, img.getBoundingClientRect().width * .98))).toBe(true);
    // The table shows no edge: it still covers the window behind the book.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await leaningFor(page, 350);
    await page.mouse.click(width / 2, height / 2);
    await steppedBack(page);
    expect(await printBox(page)).toEqual(before);
    await expect(image).toBeFocused();
    await expect(page.locator('.bar')).toHaveCSS('opacity', '1');
    await expect(page.locator('#position')).toHaveText(/^01/);
  });
}

test('a finger leans in where it taps, looks around, pinches closer and never turns the page', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('/prewed');
  await page.locator('.jacket').tap();
  await land(page);
  await settled(page, '0012 0023');
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const pull = async (from, to) => {
    for (let i = 0; i <= 8; i += 1) await touch(i ? 'touchMove' : 'touchStart', from.map(([x, y], n) => [x + (to[n][0] - x) * i / 8, y + (to[n][1] - y) * i / 8]));
    await touch('touchEnd', []);
  };
  const rest = await printBox(page);
  // Right of centre: the right of the print comes to the middle, and a double tap is one lean.
  const spot = [rest[0] + rest[2] * .7, rest[1] + rest[3] * .4];
  await page.touchscreen.tap(...spot);
  await page.touchscreen.tap(...spot);
  await expect(page.locator('.lean')).toBeVisible();
  await arrived(page);
  const near = await printBox(page);
  expect(near[2] / rest[2]).toBeCloseTo(1.8, 1);
  expect(near[0] + near[2]).toBeLessThan(near[0] * -1 + 390);
  await pull([[195, 560]], [[170, 380]]);
  await arrived(page);
  expect((await printBox(page))[1]).toBeLessThan(near[1] - 100);
  // Far sideways pulls stop at the book's edge.
  for (let i = 0; i < 4; i += 1) { await pull([[330, 420]], [[60, 420]]); await arrived(page); }
  const edge = await printBox(page);
  expect(edge[0] + edge[2]).toBeGreaterThan(195);
  await expect(page.locator('#position')).toHaveText(/^01/);
  await pull([[170, 420], [220, 420]], [[110, 420], [280, 420]]);
  await arrived(page);
  expect((await printBox(page))[2]).toBeGreaterThan(edge[2] * 1.4);
  for (let i = 0; i < 2 && await page.locator('.lean').isVisible(); i += 1) await pull([[60, 420], [330, 420]], [[170, 420], [220, 420]]);
  await steppedBack(page);
  expect(await printBox(page)).toEqual(rest);
  expect(errors).toEqual([]);
  await context.close();
});

test('Back steps back from the page and stays on the album', async ({ page }) => {
  await moving(page);
  await page.goto('/personal', { waitUntil: 'commit' });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await land(page);
  await settled(page, '0012');
  await lean(page);
  await page.goBack();
  await steppedBack(page);
  expect(page.url()).toMatch(/\/prewed$/);
  // Closed by hand, a lean leaves nothing behind for Back to undo, even when the next one follows at once.
  await lean(page);
  await page.keyboard.press('Escape');
  await land(page);
  await expect(page.locator('.lean')).toBeHidden();
  await lean(page);
  await page.goBack();
  await steppedBack(page);
  expect(page.url()).toMatch(/\/prewed$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/personal$/);
});

test('keys and the wheel: closer, back, and an arrow leans back before it turns the page', async ({ page }) => {
  await moving(page);
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await land(page);
  await settled(page, '0012');
  await page.locator(openPage + ' img').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lean')).toBeVisible();
  await expect(page.locator('.lean__back')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('.lean__back')).toBeFocused();
  await arrived(page);
  const near = await printBox(page);
  await page.keyboard.press('+');
  await arrived(page);
  expect((await printBox(page))[2]).toBeGreaterThan(near[2] * 1.3);
  await page.keyboard.press('ArrowRight');
  await steppedBack(page);
  // Stepping back hands the arrow on to the book in the same breath, and the book turns its page: land that too.
  await land(page);
  await expect(page.locator('#position')).toHaveText(/^02/);
  await settled(page, '0021 0037');
  await lean(page);
  await arrived(page);
  await leaningFor(page, 500);
  await page.mouse.move(640, 400);
  // Wheel until the eye starts back, then once more on the way out: the tail of the gesture is swallowed.
  // This sent all eight while the view was still visible, 640 ms after it began to leave; on a busy
  // computer the last of them came after that and turned the page (23 Dec 2026).
  for (let i = 0; i < 8 && !(await leaningOut(page)); i += 1) await page.mouse.wheel(0, 240);
  await page.mouse.wheel(0, 240);
  await steppedBack(page);
  await expect(page.locator('#position')).toHaveText(/^02/);
});

test('leaning in from further down the page starts where the page stood', async ({ page }) => {
  await moving(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await land(page);
  await settled(page, '0012');
  await page.evaluate(() => scrollTo({ top: 90, behavior: 'instant' }));
  const before = await printBox(page);
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { const a = animate.apply(this, args); if (this.id === 'book') { a.pause(); window.held = a; } return a; };
  });
  await page.mouse.click(before[0] + before[2] / 2, before[1] + before[3] / 2);
  await expect(page.locator('.lean')).toBeVisible();
  const start = await printBox(page);
  start.forEach((side, i) => expect(Math.abs(side - before[i])).toBeLessThanOrEqual(1));
  await page.evaluate(() => window.held.play());
});

test('turning the phone while close goes straight back to the book', async ({ page }) => {
  await moving(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await land(page);
  await settled(page, '0012 0023');
  await lean(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(page.locator('.lean')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await steppedBack(page);
});

test('with less motion the page is close, and back, at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/prewed');
  await page.locator('#begin').click();
  const before = await printBox(page);
  await lean(page);
  expect(await atRest(page)).toBe(true);
  expect((await printBox(page))[2]).toBeGreaterThan(before[2] * 1.2);
  await page.locator('.lean__back').click();
  await steppedBack(page);
  await lean(page);
  await page.keyboard.press('ArrowRight');
  await steppedBack(page);
  await expect(page.locator('#position')).toHaveText(/^02/);
});

test('a closer file that fails keeps the page file on show', async ({ page }) => {
  await moving(page);
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/prewed');
  // Leaning in asks for a closer file and + for a closer one still. Each must really be asked
  // for and refused, or this would pass without the failure it is about (22 Dec 2026).
  const closer = /prewed\/0012-(1200|1600)\.avif/;
  const refused = [];
  page.on('requestfailed', request => { if (closer.test(request.url())) refused.push(request.url()); });
  await page.route(closer, route => route.abort());
  await page.locator('.jacket').click();
  await land(page);
  await settled(page, '0012');
  const image = page.locator(openPage + ' img').first();
  await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  const file = await image.evaluate(img => img.currentSrc);
  const reading = refused.length;
  await lean(page);
  await arrived(page);
  await expect.poll(() => refused.length).toBeGreaterThan(reading);
  const leaning = refused.length;
  await page.keyboard.press('+');
  await expect.poll(() => refused.length).toBeGreaterThan(leaning);
  // Then time for a wrong swap to show: nothing may change after the failure.
  await page.waitForTimeout(400);
  expect(await image.evaluate(img => img.naturalWidth > 0 && img.currentSrc)).toBe(file);
});
