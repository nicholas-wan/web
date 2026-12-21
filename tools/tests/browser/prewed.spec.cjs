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
    await page.locator('#strip button').last().click();
    const last = width === 390 ? '0201 0194' : '0194';
    await settled(page, last);
    await page.locator('.turn.next').click();
    await expect(page.locator('#onward')).toBeVisible();
    await page.locator('.turn.prev').click();
    await settled(page, last);
    await expect(page.locator('#book img')).toHaveCount(25);
    expect(errors).toEqual([]);
  });
}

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
  await mouse.move(970, 380);
  await mouse.down();
  await mouse.move(940, 380, { steps: 4 });
  await page.waitForTimeout(150);
  await mouse.up();
  await settled(page, '0012');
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
      await expect(phone.locator('.lightbox.is-visible')).toHaveCount(0);
    } finally {
      await phone.close();
    }
  });
}

test('landscape has room for the album, all six menu links and the rail', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/prewed');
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
  await page.locator('.turn.next').click();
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
