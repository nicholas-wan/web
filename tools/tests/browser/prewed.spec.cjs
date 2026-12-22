const { test, expect } = require('@playwright/test');

const openPage = '#stage > .view:not([hidden])';
async function settled(page, stems) {
  const book = page.locator('#book');
  await expect(book).not.toHaveClass(/swinging|shut/);
  await expect(page.locator(openPage)).toHaveAttribute('data-stems', stems);
  await expect(page.locator('#stage > .turning, .inside img')).toHaveCount(0);
}

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test('the cover opens and closes at either end at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/prewed');
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // A coasting trackpad should not advance again behind the cover.
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++)
        window.dispatchEvent(new WheelEvent('wheel', { deltaY: 48, cancelable: true }));
    });
    await settled(page, width === 390 ? '0012 0023' : '0012');
    await page.locator('.turn.prev').click();
    await expect(page.locator('#book')).toHaveClass(/shut/);
    await expect(page.locator('#strip')).toBeHidden();
    await page.locator(width === 390 ? '#begin' : '#browse').click();
    await page.locator('#strip button').last().click();
    const last = width === 390 ? '0201 0194' : '0194';
    await settled(page, last);
    await page.locator('.turn.next').click();
    await expect(page.locator('#onward')).toBeVisible();
    await expect(page.locator('.back-cover')).toBeVisible();
    await expect(page.locator('.jacket')).toBeHidden();
    await expect(page.locator('#again')).toHaveCSS('font-size', '12px');
    await expect(page.locator('.way-back a').first()).toBeHidden();
    await expect(page.locator('.keepsake')).toBeVisible();
    await page.locator(width === 390 ? '.turn.prev' : '#last-page').click();
    await settled(page, last);
    await page.locator('.turn.next').click();
    await expect(page.locator('#again')).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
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
    await expect(page.locator('#begin')).toBeVisible();
    await expect(page.locator('.back-cover')).toBeHidden();
    await expect(page.locator('.jacket')).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.mouse.move(width / 2, height / 2);
    // A new upward wheel gesture undoes the flip. Replay once more, then read.
    await page.mouse.wheel(0, -120);
    await expect(page.locator('#again')).toBeVisible();
    await page.locator('#again').click();
    await expect(page.locator('#begin')).toBeVisible();
    await page.mouse.wheel(0, 120);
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
  await expect(page.locator('.lightbox.is-visible')).toHaveCount(0);
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  test('touch can open, cancel, advance and close with motion set to ' + reducedMotion, async ({ browser, baseURL }) => {
    const phone = await browser.newPage({
      baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion
    });
    try {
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
      await settled(phone, '0201 0194');
      await swipe(false);
      await phone.locator('#again').tap();
      await expect(phone.locator('#begin')).toBeVisible();
      await swipe(true);
      await expect(phone.locator('#again')).toBeVisible();
      await swipe(true);
      await settled(phone, '0201 0194');
      await expect(phone.locator('.lightbox.is-visible')).toHaveCount(0);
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
    expect(requests.some(url => /\/gallery(-viewer)?\.js|\/th-/.test(url))).toBe(false);
    releasePhoto();
    await expect(page.locator('#strip .primed').first()).toBeAttached();
    expect(await page.locator('#strip .primed').count()).toBeLessThan(15);
    await page.locator('#begin').click();
    await expect(page.locator('#strip')).toHaveClass(/live/);
    await page.locator(openPage + ' img').first().click();
    releaseGallery();
    await expect(page.locator('.lightbox.is-visible')).toBeVisible();
    await expect.poll(() => page.locator('img.lightbox__image').evaluate(img => img.currentSrc)).toContain('/0012-');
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
    await expect(page.locator('.lightbox.is-visible')).toHaveCount(0);
    await page.locator(openPage + ' img').click();
    await expect(page.locator('.lightbox.is-visible')).toBeVisible();
    await expect.poll(() => page.locator('img.lightbox__image').evaluate(img => img.currentSrc)).toContain('/0021-');
  } finally {
    releasePhoto();
    releaseScript();
  }
});

test('a tap queued before the viewer loads still returns to the last photo viewed', async ({ page }) => {
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  await page.route('**/gallery-viewer.js*', async route => {
    await ready;
    await route.continue();
  });
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await page.locator(openPage + ' img').first().click();
  release();
  const viewer = page.locator('.lightbox.is-visible');
  await expect(viewer).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => viewer.locator('img.lightbox__image').evaluate(img => img.currentSrc)).toContain('/0053-');
  await page.keyboard.press('Escape');
  await expect(page.locator('.jacket')).toBeVisible();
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
  const viewer = page.locator('.lightbox.is-visible');
  await expect(viewer).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(viewer).toBeHidden();
  await expect(page.locator('body')).toHaveCSS('position', 'static');
  await expect(page.locator('#book img:visible')).toHaveCount(25);
  await page.emulateMedia({ media: 'screen' });
  await expect(viewer).toBeVisible();
});

for (const [width, height, least] of [[1920, 1080, 1500], [1440, 900, 1280], [820, 1180, 790], [844, 390, 540], [390, 844, 370]]) {
  test('the viewer shows a large, sharp, numbered print on paper at ' + width + ' x ' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/prewed');
    await page.locator('.jacket').click();
    await page.locator(openPage + ' img').first().click();
    const viewer = page.locator('.lightbox.is-visible');
    const photo = viewer.locator('img.lightbox__image');
    await expect(viewer.locator('.lightbox__count')).toHaveText('02 / 25');
    await expect(viewer).toHaveCSS('background-color', 'rgb(231, 227, 220)');
    await expect(photo).toHaveCSS('border-radius', '0px');
    expect(await photo.evaluate(img => img.currentSrc)).toMatch(/\/0012-\d+\.avif$/);
    // The page's own file shows first; the one with the pixels to fill the box replaces it. No control sits on the photo.
    await expect.poll(() => photo.evaluate(img => img.naturalWidth >= Math.min(1600, img.getBoundingClientRect().width * .98))).toBe(true);
    const drawn = await photo.evaluate(img => ({ box: img.getBoundingClientRect().toJSON() }));
    expect(drawn.box.width).toBeGreaterThanOrEqual(least);
    for (const control of await viewer.locator('button:visible, .lightbox__count').all()) {
      const box = await control.boundingBox();
      const apart = box.x >= drawn.box.right || box.x + box.width <= drawn.box.left || box.y >= drawn.box.bottom || box.y + box.height <= drawn.box.top;
      expect(apart, await control.getAttribute('class')).toBe(true);
    }
    await viewer.locator('.lightbox__zoom-in').click();
    await expect.poll(() => photo.evaluate(img => img.currentSrc)).toMatch(/\/0012-1600\.avif$/);
  });
}

test('a viewer AVIF that fails falls back to the original JPEG', async ({ page }) => {
  await page.goto('/prewed');
  await page.locator('.jacket').click();
  await expect(page.locator(openPage + ' img').first()).toBeVisible();
  await page.route(/prewed\/0075-\d+\.avif/, route => route.abort());
  await page.locator(openPage + ' img').first().click();
  const photo = page.locator('.lightbox.is-visible img.lightbox__image');
  await expect(photo).toBeVisible();
  for (let i = 0; i < 24; i++) {
    if (/\/0075-/.test(await photo.evaluate(img => img.src))) break;
    await page.keyboard.press('ArrowRight');
  }
  await expect.poll(() => photo.evaluate(img => img.naturalWidth > 0 && img.currentSrc)).toMatch(/\/0075-min(-\d+)?\.(jpg|webp)$/);
});

test('a full-size AVIF that fails on zoom falls back to the original JPEG', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/prewed');
  await page.route(/prewed\/0012-1600\.avif/, route => route.abort());
  await page.locator('.jacket').click();
  await page.locator(openPage + ' img').first().click();
  const photo = page.locator('.lightbox.is-visible img.lightbox__image');
  await expect.poll(() => photo.evaluate(img => img.naturalWidth > 0 && img.currentSrc)).toMatch(/\/0012-\d+\.avif$/);
  await page.locator('.lightbox__zoom-in').click();
  await expect.poll(() => photo.evaluate(img => img.currentSrc)).toMatch(/\/0012-min\.jpg$/);
});
