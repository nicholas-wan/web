const { test, expect } = require('@playwright/test');
const BASE = 'http://127.0.0.1:' + (process.env.PW_PORT || '4321'); // matches playwright.config.cjs

test('nested missing URLs retain working assets and recovery links', { tag: '@chromium-only' }, async ({ page }) => {
  const failures = [];
  page.on('response', response => {
    if (/\/assets\//.test(response.url()) && response.status() >= 400) failures.push(response.url());
  });
  const response = await page.goto('/missing/deep/path');
  expect(response.status()).toBe(404);
  await expect(page.locator('#main')).toBeVisible();
  expect(failures).toEqual([]);
  const links = page.locator('.homepage-link');
  expect(await links.evaluateAll(items => items.map(a => new URL(a.href).pathname))).toEqual(['/', '/work', '/projects', '/travel']);
  await expect(links.first().locator('.homepage-link__label')).toHaveText('Home');
  await links.first().click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
  await expect(page.locator('main')).toBeVisible();
});

test('phone navigation traps and restores keyboard focus with normal motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/work');
  const toggle = page.getByRole('link', { name: 'Open navigation menu' });
  await toggle.click();
  const dialog = page.getByRole('dialog', { name: 'Site navigation' });
  await expect(dialog).toBeVisible();
  // Focus lands on the dialog itself (WebKit ringed a focused tile, which read as selected); Tab enters the tiles.
  await expect(dialog).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.locator('nav a').first()).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(toggle).toBeFocused();
});

// Menu revamp (8 Nov 2026): every tab carries a hidden icon beside its label,
// the current tab says so with aria-current, and the phone sheet lays the five
// pages out as a balanced grid of tiles at least 44px tall.
test('menu tabs show page icons, mark the current page and share one equal phone row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects');
  await expect(page.locator('#nav .links a')).toHaveText(['About', 'Work', 'Projects', 'Personal', 'Travel']);
  await expect(page.locator('#nav .links a svg.nav-icon[aria-hidden="true"]')).toHaveCount(5);
  await expect(page.locator('#nav .links a[aria-current]')).toHaveCount(1);
  await expect(page.locator('#nav .links li.active a')).toHaveAttribute('aria-current', 'page');
  await page.goto('/travel_2026_guangzhou');
  await expect(page.locator('#nav .links li.active a')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#nav .links li.active a')).toHaveText('Travel');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');
  await page.getByRole('link', { name: 'Open navigation menu' }).click();
  const tiles = page.getByRole('dialog', { name: 'Site navigation' }).locator('.links a');
  await expect(tiles).toHaveCount(5);
  const boxes = await tiles.evaluateAll(items => items.map(a => a.getBoundingClientRect().toJSON()));
  expect(new Set(boxes.map(box => Math.round(box.top))).size).toBe(1);
  for (const [i, box] of boxes.entries()) {
    expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1);
    if (i) expect(box.left).toBeGreaterThanOrEqual(boxes[i - 1].right);
  }
  await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(4);
  for (const box of boxes) expect(box.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// 8 Nov 2026 review: a tap on the dim closes the sheet on touch WebKit too (it sends no click there), without following
// a link under the dim; and home's trigger is the same labelled Menu pill as every other page.
test('a tap on the dim closes the phone sheet, and home has the labelled pill', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(BASE + '/work');
  const toggle = page.getByRole('link', { name: 'Open navigation menu' });
  const box = await toggle.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('dialog', { name: 'Site navigation' })).toBeVisible();
  const home = await page.locator('#header .logo').boundingBox();
  await page.touchscreen.tap(home.x + home.width / 2, home.y + home.height / 2);
  await expect(page.getByRole('dialog', { name: 'Site navigation' })).toBeHidden();
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/work$/);
  await page.goto(BASE + '/index');
  await expect(page.locator('#navPanelToggle')).toHaveText('Menu');
  await expect(page.locator('#navPanelToggle')).toHaveCSS('font-size', /^1[2-9]/);
  await context.close();
});

// 10 Nov 2026 (owner: "index page has huge white space"): the desktop About scene settles as one
// frame, photo and copy over the cards, with no dead band above the photo or between it and the cards.
test('desktop About settles with the photo and cards in one frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [width, height] of [[1440, 900], [1366, 768], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/index');
    await page.waitForLoadState('load');
    await page.locator('#about-me').evaluate(e => e.scrollIntoView());
    await expect.poll(() => page.evaluate(() => document.querySelector('.intro-swipe').style.getPropertyValue('--p'))).toMatch(/^(1\.0000|0\.99)/);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.homepage-link:last-child')).opacity)).toBe('1');
    const frame = await page.evaluate(() => {
      const photo = document.querySelector('.intro-swipe__photo img').getBoundingClientRect();
      const cards = document.querySelector('.homepage-links').getBoundingClientRect();
      // From 981px the nav docks over the sheet, and the cluster centres in the space under it.
      const nav = document.getElementById('nav');
      const navBottom = getComputedStyle(nav).position === 'sticky' ? nav.getBoundingClientRect().bottom : 0;
      return { top: photo.top - navBottom, gap: cards.top - photo.bottom, bottom: innerHeight - cards.bottom, ratio: photo.width / photo.height };
    });
    expect(frame.top).toBeGreaterThanOrEqual(0);
    expect(frame.bottom).toBeGreaterThanOrEqual(0);
    expect(frame.gap).toBeGreaterThan(20);
    expect(frame.gap).toBeLessThan(40);
    // Centred as one cluster: the space above the photo matches the space under the cards.
    // Portrait tablets drop the full-height stage (19 Dec 2026), so About follows the hero there.
    if (width > 980) expect(Math.abs(frame.top - frame.bottom)).toBeLessThan(40);
    // The photo keeps its 3:4 shape (portrait tablets once letterboxed it inside a tall white card).
    expect(Math.abs(frame.ratio - 0.75)).toBeLessThan(0.01);
  }
});

// 10 Nov 2026 (owner: "is it weird that the photo suddenly pops up? with nothing in between"): the
// scrub starts before the pin, so the copy is already arriving when the nav reaches the top.
test('desktop About copy arrives with the photo, not after it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [width, height] of [[1440, 900], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/index');
    await page.waitForLoadState('load');
    const navTop = await page.evaluate(() => document.getElementById('nav').getBoundingClientRect().top + scrollY);
    await page.evaluate(y => window.scrollTo(0, y), navTop);
    await expect.poll(() => page.evaluate(() => parseFloat(document.querySelector('.intro-swipe').style.getPropertyValue('--p')))).toBeGreaterThan(0.8);
    const frame = await page.evaluate(() => {
      const photo = document.querySelector('.intro-swipe__photo img').getBoundingClientRect();
      const title = document.querySelector('.intro-swipe__text h2').getBoundingClientRect();
      const sheet = document.querySelector('#main .post.featured').getBoundingClientRect();
      return { photoBottom: photo.bottom, titleLeft: title.left, titleRight: title.right, photoRight: photo.right, sheetRight: sheet.right, vh: innerHeight };
    });
    // The whole photo is in view and the title is on the sheet beside it.
    expect(frame.photoBottom).toBeLessThanOrEqual(frame.vh);
    expect(frame.titleLeft).toBeGreaterThan(frame.photoRight);
    expect(frame.titleRight).toBeLessThan(frame.sheetRight);
  }
});

// 11 Nov 2026 (review of the staged entrance): it plays on the first view of Home in a visit; a
// return from another page starts at rest, so no blurred name ghosts the page transition.
test('the staged hero entrance plays once per visit', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  const nameAnimation = () => page.evaluate(() => getComputedStyle(document.querySelector('#intro h1')).animationName);
  await page.goto('/index');
  await page.waitForLoadState('load');
  expect(await nameAnimation()).not.toBe('none');
  await page.goto('/work');
  await page.goto('/index');
  await page.waitForLoadState('load');
  expect(await page.evaluate(() => document.documentElement.classList.contains('hero-seen'))).toBe(true);
  expect(await nameAnimation()).toBe('none');
});

test('desktop Home leaves short wheel movements alone in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/index');
  const y = () => page.evaluate(() => Math.round(scrollY));
  expect(Math.round((await page.locator('#nav').boundingBox()).y + (await page.locator('#nav').boundingBox()).height)).toBe(768);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 240);
  await expect.poll(y).toBeGreaterThan(100);
  await page.waitForTimeout(200);
  const first = await y();
  await page.waitForTimeout(950);
  expect(await y()).toBe(first);
  expect(first).toBeLessThan(400);
  await page.mouse.wheel(0, -100);
  await expect.poll(y).toBeLessThan(first);
  await page.waitForTimeout(200);
  const second = await y();
  await page.waitForTimeout(950);
  expect(await y()).toBe(second);
  expect(second).toBeGreaterThan(0);
});

test('phone About fits the album, bio and all three links', async ({ browser }) => {
  // One phone for all five screens (a new browser context each until 23 Dec 2026). Each size still gets its own load,
  // as a first view of Home in a visit: the flag that marks the hero entrance as seen is cleared after each.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  for (const [width, height] of [[390, 844], [390, 664], [320, 568], [360, 640], [430, 932]]) {
    await page.setViewportSize({ width, height });
    await page.goto(BASE + '/index');
    const top = await page.evaluate(() => document.querySelector('.intro-swipe').getBoundingClientRect().top + scrollY);
    await page.evaluate(y => window.scrollTo(0, Math.ceil(y)), top);
    await expect.poll(() => page.evaluate(() => document.querySelector('.intro-swipe').style.getPropertyValue('--photo-p'))).toMatch(/^(1.0000|0.99)/);
    const frame = await page.evaluate(() => {
      const scene = document.querySelector('.intro-swipe').getBoundingClientRect();
      const head = document.querySelector('.intro-swipe__head').getBoundingClientRect();
      const copy = document.querySelector('.intro-swipe__text').getBoundingClientRect();
      const photo = document.querySelector('.intro-swipe__photo img').getBoundingClientRect();
      const links = document.querySelector('.homepage-links').getBoundingClientRect();
      return { above: head.top - scene.top, below: scene.bottom - copy.bottom,
        height: photo.height, gap: links.top - copy.bottom, remaining: innerHeight - links.bottom,
        left: photo.left, right: photo.right, vw: innerWidth };
    });
    expect(frame.above).toBeGreaterThanOrEqual(14);
    expect(frame.above).toBeLessThanOrEqual(33);
    expect(frame.below).toBeGreaterThanOrEqual(6);
    expect(frame.below).toBeLessThan(10);
    expect(frame.height).toBeGreaterThanOrEqual(149);
    expect(frame.gap).toBeGreaterThanOrEqual(12);
    expect(frame.remaining).toBeGreaterThanOrEqual(4);
    expect(frame.left).toBeGreaterThanOrEqual(0);
    expect(frame.right).toBeLessThanOrEqual(frame.vw);
    await page.evaluate(() => sessionStorage.removeItem('heroSeen'));
  }
  await context.close();
});

test('hero keeps the stacked phone name, caps desktop type and holds contours still under reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index');
  const name = page.locator('#intro h1');
  // WebKit returns fractional pixel sizes with more decimal places than Chromium.
  const fontSize = locator => locator.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  expect(await fontSize(name)).toBeCloseTo(50.7);
  expect(await fontSize(name.locator('em'))).toBeCloseTo(50.7);
  const contours = page.locator('#intro .hero-contour path');
  await expect(contours).toHaveCount(27);
  await expect(contours.first()).toHaveCSS('animation-name', 'none');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(contours).toHaveCount(34);
  expect(await fontSize(name)).toBeCloseTo(100.8);
  await page.setViewportSize({ width: 1920, height: 1080 });
  expect(await fontSize(name)).toBeCloseTo(112);
});

// Each hero circle opens outwards from a fixed slot, so its icon and its neighbour stay where they are.
test('hero buttons open outwards without moving each other', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index');
  const buttons = page.locator('#intro .portfolio-hero__cta');
  await expect(buttons).toHaveCount(2);
  expect(await buttons.evaluateAll(items => items.map(a => new URL(a.href).pathname + new URL(a.href).hash))).toEqual(['/work#selected-work', '/projects']);
  const rest = await buttons.evaluateAll(items => items.map(a => a.getBoundingClientRect().toJSON()));
  for (const index of [0, 1]) {
    await buttons.nth(index).hover();
    await expect(buttons.nth(index).locator('.portfolio-hero__cta-label')).toHaveCSS('opacity', '1');
    const open = await buttons.evaluateAll(items => items.map(a => a.getBoundingClientRect().toJSON()));
    expect(open[index].width).toBeGreaterThan(rest[index].width + 80);
    // The inner edge (and so the icon) of the open one holds, and the other does not move at all.
    const inner = index === 0 ? 'right' : 'left';
    expect(Math.abs(open[index][inner] - rest[index][inner])).toBeLessThan(1);
    expect(Math.abs(open[1 - index].left - rest[1 - index].left)).toBeLessThan(1);
    await page.mouse.move(5, 5);
    await expect.poll(() => buttons.nth(index).evaluate(a => a.getBoundingClientRect().width)).toBeLessThan(rest[index].width + 1);
  }
});

test('phone gallery prepares hidden neighbours before horizontal navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_guangzhou');
  const gallery = page.locator('.journal-gallery-shell').filter({ has: page.locator('.brick:nth-child(5)') }).first();
  await gallery.scrollIntoViewIfNeeded();
  const images = gallery.locator('.brick img');
  await expect(images.nth(2)).toHaveAttribute('loading', 'eager');
  await gallery.getByRole('button', { name: 'Next photo', exact: true }).click();
  await expect(gallery.getByRole('status')).toHaveText(/^2 \/ /);
  await expect(images.nth(3)).toHaveAttribute('loading', 'eager');
});

test('journal animations pause behind the lightbox and resume when it closes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2023_usacanada');
  const video = page.locator('video.journal-animation').first();
  await video.scrollIntoViewIfNeeded();
  await expect.poll(() => video.evaluate(el => el.paused)).toBe(false);
  await video.locator('..').click();
  await expect(page.getByRole('dialog', { name: 'Media viewer' })).toBeVisible();
  await expect.poll(() => page.locator('video.journal-animation').evaluateAll(items => items.every(el => el.paused))).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => video.evaluate(el => el.paused)).toBe(false);
});

test('DPR-3 phones use small journal tiles while the lightbox and zoom retain detail', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    for (const trip of ['2026_guangzhou', '2025_japan']) {
      await page.goto(BASE + '/travel_' + trip);
      const tile = page.locator('#main .content').filter({ has: page.locator('img[srcset*="-480"]') }).first();
      const image = tile.locator('img');
      await tile.scrollIntoViewIfNeeded();
      await image.evaluate(img => img.decode());
      expect(await image.evaluate(img => img.currentSrc)).toMatch(/-480\.(?:jpg|webp)$/);
      const original = await image.evaluate(img => img.src);
      await tile.click();
      const viewer = page.locator('img.lightbox__image');
      await expect(viewer).toHaveAttribute('src', /-800\.(?:jpg|webp)$/);
      await viewer.evaluate(img => img.decode());
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
      await expect(viewer).toHaveAttribute('src', original);
      await page.keyboard.press('Escape');
    }
  } finally { await context.close(); }
});

test('phone deep links land with the day date visible below the toolbar', async ({ browser }) => {
  // Native scroll margins and any correction after font swap must both
  // clear the date above the heading, including on short landscape screens.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  for (const target of ['travel_2023_perth#trip-section-9', 'travel_2025_japan#trip-section-4', 'travel_2017_seoul#trip-section-2', 'travel_2025_japan#trip-section-3']) {
    await page.goto('about:blank');
    if (target.endsWith('#trip-section-3')) await page.setViewportSize({ width: 736, height: 414 });
    await page.goto('/' + target);
    const id = target.split('#')[1];
    // Let fonts, images and the landing correction settle, then check where it rests (a fixed 2.5 s wait until
    // 22 Dec 2026). The landing in travel-nav.js looks every 160 ms and makes any correction it owes within two looks
    // of the page going quiet, then stops. So wait, on the page's own timers, until the page and its fonts have loaded,
    // the photos on screen have arrived and the heading has held still for five looks 100 ms apart; 5 s at most.
    await page.evaluate(id => new Promise(resolve => {
      const heading = document.getElementById(id), began = performance.now();
      let top = null, still = 0;
      (function look() {
        const at = heading.getBoundingClientRect().top;
        const loading = document.readyState !== 'complete' || document.fonts.status !== 'loaded' ||
          [...document.images].some(image => !image.complete && image.getBoundingClientRect().bottom > 0 && image.getBoundingClientRect().top < innerHeight);
        still = loading || at !== top ? 0 : still + 1;
        top = at;
        if (still >= 5 || performance.now() - began >= 5000) resolve();
        else setTimeout(look, 100);
      })();
    }), id);
    expect(await page.evaluate(id => {
      const heading = document.getElementById(id);
      const date = heading.previousElementSibling.getBoundingClientRect().top;
      const toolbar = document.querySelector('.travel-section-nav').getBoundingClientRect().bottom;
      return date >= toolbar && heading.getBoundingClientRect().top < innerHeight / 3;
    }, id)).toBe(true);
  }
  await context.close();
});

// Check actual requests as well as currentSrc. A mismatched preload can
// silently fetch the fallback in addition to the image that gets painted.
// WebKit runs the three marked cases, one for each way its fallback is named when the host has no AVIF
// decoder: the Japan phone WebP, another journal's WebP without the phone- prefix, and the desktop JPEG.
// The other six differ only in which tier the srcset arithmetic picks, which Chromium covers.
for (const [slug, stem, width, scale, tier, webkit] of [
  ['2025_japan', 'japan_banner_japan', 390, 3, 'phone-1200.avif', true],
  ['2025_japan', 'japan_banner_japan', 390, 2, 'phone-800.avif'],
  ['2025_japan', 'japan_banner_japan', 430, 3, 'phone-1600.avif'],
  ['2025_japan', 'japan_banner_japan', 1366, 1, '.jpg'],
  ['2023_perth', 'porpoise_bay_02', 390, 3, 'phone-800.avif'],
  ['2024_germany', 'kleve1', 390, 3, 'phone-800.avif'],
  ['2024_germany', 'kleve1', 737, 1, 'phone-800.avif', true],
  ['2024_germany', 'kleve1', 1366, 1, 'phone-1600.avif'],
  ['2023_perth', 'porpoise_bay_02', 1366, 1, 'phone-2048.avif', true],
]) {
  test(`${slug} banner fetches only one tier at ${width}px DPR ${scale}`, { tag: webkit ? [] : '@chromium-only' }, async ({ browser, browserName }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: scale });
    const page = await context.newPage();
    const banners = [];
    page.on('request', request => {
      if (request.url().includes('/' + stem + '-') || request.url().endsWith('/' + stem + '.jpg')) banners.push(request.url().split('/').pop());
    });
    await page.goto('/travel_' + slug);
    const banner = page.locator('img.journal-banner');
    await expect.poll(() => banner.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    await page.waitForTimeout(500);
    // WebKit's AVIF decoder depends on the host. Probe a different asset
    // without a network request so a broken picture cannot pass as fallback.
    const sample = require('node:fs').readFileSync(require.resolve('../../../images/travel/2025_japan/japan_banner_japan-phone-480.avif'));
    const supportsAvif = await page.evaluate(async data => {
      const image = new Image();
      image.src = 'data:image/avif;base64,' + data;
      return image.decode().then(() => true, () => false);
    }, sample.toString('base64'));
    if (browserName === 'chromium') expect(supportsAvif).toBe(true);
    const fallback = width > 1200 ? '.jpg' : tier.replace('.avif', '.webp').replace('phone-', slug === '2025_japan' ? 'phone-' : '');
    const file = supportsAvif ? tier : fallback;
    const expected = stem + (file === '.jpg' ? file : '-' + file);
    expect(await banner.evaluate(image => image.currentSrc.split('/').pop())).toBe(expected);
    expect(banners).toEqual([expected]);
    await context.close();
  });
}

test('return-to-top steps off the footer band, whose tabs show below 981px with the current one marked, and a two-stop route has no View all button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index');
  const top = page.locator('#return-to-top');
  await page.evaluate(() => scrollTo(0, 320));
  // The button starts hidden. Wait for the shared scroll frame to record
  // the downward swipe before reversing direction on a busy browser.
  await expect(page.locator('#navPanelToggle')).toHaveClass(/is-scrolled-away/);
  await expect(top).toBeHidden();
  await page.evaluate(() => scrollTo(0, 200));
  await expect(top).toHaveClass(/is-visible/);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(top).not.toHaveClass(/is-visible/);
  const tabs = page.locator('#footer .footer-band__tabs');
  await expect(tabs).toBeVisible();
  await expect(tabs.locator('a[aria-current="page"]')).toHaveText('About');
  // The sticky desktop bar keeps both the tabs and contact links visible.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(tabs).toBeHidden();
  // Use the longer Work page on desktop.
  await page.goto('/work');
  await page.evaluate(() => scrollTo(0, 400));
  await expect(top).toHaveClass(/is-visible/);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(top).not.toHaveClass(/is-visible/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2017_seoul');
  const route = page.locator('.guangzhou-day__route').first();
  // A route of one or two stops shows its numbered list, which can be tapped, not the summary (19 Nov 2026).
  await expect(route.locator('.guangzhou-route')).toBeVisible();
  await expect(route.locator('.travel-route-summary')).toBeHidden();
  await expect(route.locator('.travel-route__more')).toBeHidden();
  // Longer routes keep theirs.
  await page.goto('/travel_2023_perth');
  await expect(page.locator('.guangzhou-day__route .travel-route__more').first()).toBeVisible();
});

// Exercise press feedback without following a link or launching an email client.
const pressArtwork = icon => icon.evaluate(el => {
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true }));
  return el.getAnimations({ subtree: true }).filter(a => !(a instanceof CSSTransition)).length;
});

test('hero icons reuse the Work and Projects gestures on desktop and phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/index');
  await expect(page.locator('body')).not.toHaveClass(/is-preload/);
  const buttons = page.locator('#intro .portfolio-hero__cta');
  for (const [i, [part, name]] of [['.case-paper', 'nav-paper'], ['.code-left', 'nav-spread']].entries()) {
    const button = buttons.nth(i), desktop = button.locator('.nav-icon');
    await button.hover();
    await expect(desktop.locator(part)).toHaveCSS('animation-name', name);
    // Run the 670 ms gesture to its end instead of sitting it out. The icon must still come to rest by itself.
    await desktop.evaluate(icon => icon.getAnimations({ subtree: true }).forEach(track => track.finish()));
    await expect(desktop).not.toHaveClass(/is-moving/);
    await expect(button.locator('.portfolio-hero__cta-label')).toHaveCSS('opacity', '1');
    await page.mouse.move(5, 5);
  }
  // A keyboard user gets the same response without moving the pointer.
  await page.keyboard.press('Tab');
  await buttons.nth(1).focus();
  await expect(buttons.nth(1).locator('.nav-icon .code-slash')).toHaveCSS('animation-name', 'nav-type');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [i, name] of ['work', 'projects'].entries()) {
    const button = buttons.nth(i);
    const icon = button.locator('.nav-icon[data-icon="' + name + '"]');
    await expect(icon).toBeVisible();
    const label = await button.locator('.portfolio-hero__cta-label').boundingBox();
    expect((await icon.boundingBox()).x).toBeGreaterThan(label.x + label.width);
    await expect(icon).not.toHaveClass(/is-moving/);
    expect(await pressArtwork(icon)).toBeGreaterThan(1);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(buttons.locator('.is-moving')).toHaveCount(0);
  expect(await pressArtwork(buttons.first().locator('.nav-icon'))).toBe(0);
});

// Chromium only (23 Dec 2026): this walks one state machine (hover timer, is-moving, animationend) over every icon.
// WebKit still runs the same machinery through 'hero icons reuse the Work and Projects gestures on desktop and phones'.
test('header artwork responds once per hover or press, respects reduced motion and keeps labels still', { tag: '@chromium-only' }, async ({page}) => {
  await page.setViewportSize({width: 1366, height: 768});
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.goto('/work');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#nav [data-icon]')).toHaveCount(6);
  await expect(page.locator('#nav .nav-social__icon')).toHaveCount(3);
  const icons = page.locator('#nav [data-icon], #nav .nav-social__icon');
  const contactTracks = { Email: 'nav-mail', GitHub: 'nav-tail', LinkedIn: 'nav-dot' };
  const about = page.locator('#nav [data-icon=index]');
  await about.evaluate(el => {
    for (const type of ['pointerenter','pointerleave']) {
      el.parentElement.dispatchEvent(new PointerEvent(type, {pointerType:'mouse', isPrimary:true}));
    }
  });
  await page.waitForTimeout(110);
  await expect(about).not.toHaveClass(/is-moving/);
  for (const icon of await icons.all()) {
    const link = icon.locator('..');
    const before = await link.boundingBox();
    // Capture the real hover at its start. A busy runner can take longer
    // than the entire gesture to return from hover() and read its tracks.
    await icon.evaluate(el => {
      const observer = new MutationObserver(() => {
        if (!el.classList.contains('is-moving')) return;
        observer.disconnect();
        for (const track of el.getAnimations({ subtree: true })) {
          if (track instanceof CSSAnimation) track.playbackRate = 0;
        }
      });
      observer.observe(el, { attributes: true, attributeFilter: ['class'] });
    });
    await link.hover();
    await expect(icon).toHaveClass(/is-moving/);
    const contact = contactTracks[await link.getAttribute('aria-label')];
    if (contact) await expect(icon.locator('path[class]')).toHaveCSS('animation-name', contact);
    if (await icon.getAttribute('data-icon') === 'index') {
      await expect(icon.locator('.profile-frame')).toHaveCSS('animation-name', 'nav-frame');
    }
    const played = await icon.evaluate(async el => {
      const animations = () => el.getAnimations({subtree:true}).filter(a => !(a instanceof CSSTransition));
      const tracks = animations();
      // Held at rate 0 since the hover began; run each track to its end (played at four times the speed until 23 Dec 2026).
      for (const track of tracks) { track.playbackRate = 1; track.finish(); }
      await Promise.all(tracks.map(a => a.finished));
      return tracks.length > 1 && animations().length === 0;
    });
    expect(played).toBe(true);
    await expect(icon).not.toHaveClass(/is-moving/);
    expect(await link.boundingBox()).toEqual(before);
  }
  await page.setViewportSize({width: 390, height: 844});
  await page.locator('#navPanelToggle').click();
  expect(await pressArtwork(page.locator('#navPanel [data-icon=projects]'))).toBe(4);
  await expect(page.locator('#navPanel .icons')).toHaveCount(0);
  await expect(page.locator('#footer a[href^="mailto:"]')).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await pressArtwork(page.locator('#navPanel [data-icon=travel]'))).toBe(0);
  expect(await pressArtwork(page.locator('#header .site-mark'))).toBe(0);
  await page.setViewportSize({width: 1366, height: 844});
  await expect(page.locator('#nav .icons a')).toHaveCount(3);
  expect(await pressArtwork(page.locator('#nav .github-tail').locator('..'))).toBe(0);
});

test('pages paint from inline styles and the phone menu follows its link at once', { tag: '@chromium-only' }, async ({ page }) => {
  const stylesheets = [];
  page.on('request', request => { if (request.resourceType() === 'stylesheet') stylesheets.push(request.url()); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/work');
  // Only noscript.css stays a link, and scripted browsers never request it.
  expect(stylesheets).toEqual([]);
  expect(await page.locator('head > style[data-href]').evaluateAll(styles => styles.map(style => style.dataset.href.replace(/\?.*/, ''))))
    .toEqual(['assets/css/icons.css', 'assets/css/main.css', 'assets/css/custom.css', 'assets/css/experience-page.css', 'assets/css/internship-peek.css', 'assets/css/work-hunt.css']);
  await page.locator('#navPanelToggle').click();
  await expect(page.locator('body')).toHaveClass(/is-navPanel-visible/);
  const projects = page.locator('#navPanel .links a[href="projects"]');
  await projects.click();
  await expect(page.locator('#navPanel .nav-topic a[href$="/projects"]')).toBeVisible();
  // The sheet used to cancel the click and navigate 290ms later.
  const followed = await page.evaluate(() => new Promise(resolve => {
    document.addEventListener('click', event => {
      resolve({ left: !event.defaultPrevented, closed: !document.body.classList.contains('is-navPanel-visible') });
      event.preventDefault();
    }, { once: true });
    document.querySelector('#navPanel .nav-topic a').click();
  }));
  expect(followed).toEqual({ left: true, closed: true });
  await page.locator('#navPanelToggle').click();
  await projects.click();
  await page.locator('#navPanel .nav-topic a[href$="/projects"]').click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator('body')).not.toHaveClass(/is-navPanel-visible/);
});

test('About opens the bio while the site name opens the top of Home', async ({ page }) => {
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/work');
    await expect(page.locator('.site-pager__link--previous')).toHaveAttribute('href', '/#about-me');
    await expect(page.locator('.footer-band__tabs a').first()).toHaveAttribute('href', '/#about-me');
    if (width < 981) await page.locator('#navPanelToggle').click();
    await page.locator(width < 981 ? '#navPanel .links' : '#nav .links').getByRole('link', { name: 'About', exact: true }).click();
    await expect(page).toHaveURL(/\/#about-me$/);
    await expect(page.locator('.aboutblock p')).toBeInViewport();
    if (width > 980) {
      await page.locator('.nav-brand').click();
      await expect(page.locator('#intro')).toBeInViewport();
    }
  }
});

test('About stays aligned throughout a scroll and a mouse drag changes only the photo', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'no-preference'});
  for (const [width, height] of [[390, 844], [1366, 768]]) {
    await page.setViewportSize({width, height});
    await page.goto('/index');
    await page.evaluate(() => document.fonts.ready);
    const album = page.locator('.album-frame');
    const poses = await album.evaluate(async frame => {
      const poses = [];
      const photo = frame.parentElement;
      const row = photo.getBoundingClientRect();
      const start = row.top + scrollY - innerHeight;
      const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const fraction of [.15, .45, .95, .45, 1.3]) {
        scrollTo(0, start + row.height * fraction);
        await tick(); await tick();
        const rect = frame.getBoundingClientRect();
        poses.push({left: rect.left, offset: rect.top - photo.getBoundingClientRect().top});
      }
      return poses;
    });
    for (const pose of poses) expect(Math.abs(pose.left - poses[0].left)).toBeLessThan(1);
    expect(poses[0].offset).toBeGreaterThan(poses[1].offset);
    expect(poses[1].offset).toBeCloseTo(poses[3].offset, 1);
    expect(poses[2].offset).toBeCloseTo(0, 1);
  }
  const frame = page.locator('.album-frame');
  await frame.scrollIntoViewIfNeeded();
  await expect(frame.locator('img')).toHaveCount(4);
  await frame.locator('img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
  const {x,y,width,height} = await frame.boundingBox();
  await page.mouse.move(x + width * .75, y + height * .45);
  await page.mouse.down();
  await page.mouse.move(x + width * .41, y + height * .45, {steps: 6});
  const alpha = await frame.locator('img').nth(1).evaluate(e => +getComputedStyle(e).opacity);
  expect(alpha).toBeGreaterThan(.35);
  expect(alpha).toBeLessThan(.8);
  await page.mouse.up();
  await expect(frame.locator('.album-caption')).toHaveText('Sichuan · 2026');
  await expect(frame.locator('.album-position i').nth(1)).toHaveClass('is-active');
  await expect(page.locator('.fx-canvas')).toHaveCount(0);
});

test('About album keeps the portrait frame and supports both arrows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index');
  const album = page.getByRole('group', { name: 'Photo album' });
  await expect(album.locator('img')).toHaveCount(1);
  expect(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /red-panda-friend|usj6-800|kyoto2-800/.test(r.name)))).toBe(false);
  await album.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  const frame = await album.boundingBox();
  const next = album.getByRole('button', { name: 'Next photo' });
  // Under reduced motion, the suite default, each photo swaps at once: count any turn that starts.
  await page.locator('.album-frame').evaluate(frame => {
    window.albumTurns = 0;
    new MutationObserver(() => { if (frame.classList.contains('is-turning')) window.albumTurns++; }).observe(frame, { attributes: true, attributeFilter: ['class'] });
  });
  for (const [title, chapter] of [
    ['Sichuan · 2026', 'travel_2026_chengdu_zhangjiajie#trip-section-2'],
    ['Osaka · 2025', 'travel_2025_japan#trip-section-2'],
    ['Ine · 2025', 'travel_2025_japan#trip-section-3'],
    ['Japan · 2025', 'travel_2025_japan#trip-section-3']
  ]) {
    await next.click();
    await expect(album.locator('.album-caption')).toHaveText(title);
    await expect(album.locator('.album-journal')).toHaveAttribute('href', chapter);
    await expect(album.getByRole('img')).toHaveCount(1);
    const photo = await album.getByRole('img').boundingBox();
    expect(Math.abs(photo.width - frame.width)).toBeLessThan(1);
    expect(Math.abs(photo.height - frame.height)).toBeLessThan(1);
  }
  await next.press('ArrowLeft');
  await expect(album.locator('.album-caption')).toHaveText('Ine · 2025');
  await next.press('ArrowRight');
  await expect(album.locator('.album-caption')).toHaveText('Japan · 2025');
  expect(await page.evaluate(() => window.albumTurns)).toBe(0);
  await expect(page.locator('.aboutblock a')).toHaveCount(0);
});

const openAlbum = async (browser, options) => {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto(BASE + '/index');
  await page.locator('.album-frame').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('.album-frame img')]; return i.length === 4 && i.every(x => x.naturalWidth); });
  return page;
};
const turning = (page) => page.locator('.album-frame.is-turning');
// Jump the CSS transitions under an element to their end, so a check of the resting pose need not sit them out.
const finishTransitions = locator => locator.evaluate(el => {
  for (const transition of el.getAnimations({ subtree: true })) if (transition instanceof CSSTransition) transition.finish();
});

// One test until 23 Dec 2026, with the swipe and the reduced-motion swap in it. The swipe now has its own test below, and
// 'About album keeps the portrait frame and supports both arrows' checks that reduced motion swaps without a turn.
test('the About album dissolves between photos and takes presses made during a turn', async ({ browser }) => {
  const page = await openAlbum(browser, { viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Next photo' }).click();
  await expect(turning(page)).toHaveCount(1);
  // Subtle (owner): the photo stays in its frame, never swinging off it.
  const drift = await page.evaluate(() => { const frame = document.querySelector('.album-frame'), all = document.getAnimations().filter(a => a.effect.target.parentElement === frame);
    let most = 0; for (const part of [0, 0.25, 0.5, 0.75, 0.99]) { all.forEach(a => { a.pause(); a.currentTime = part * a.effect.getTiming().duration; }); const f = frame.getBoundingClientRect(); frame.querySelectorAll('img').forEach(i => { most = Math.max(most, Math.abs(i.getBoundingClientRect().x - f.x) / f.width); }); }
    all.forEach(a => a.play()); return most; });
  expect(drift).toBeLessThan(0.001);
  const backing = await page.locator('.album-frame').evaluate(frame => getComputedStyle(frame, '::before').backgroundImage);
  expect(backing).not.toContain('url(');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Presses during a turn go on through every photo in order, and nothing is left running.
  await expect(turning(page)).toHaveCount(0);
  // A turn names its photo as it starts and drops is-turning as it ends, so the three presses are done when the caption
  // has changed three times and no turn is running; the press back follows at once, and its turn ends the same way.
  // (Fixed sleeps of 2.6 s and 1.2 s until 23 Dec 2026.) The last 100 ms would show a turn nobody asked for, and a
  // run that never comes to rest reports what it saw after 6 s.
  const seen = await page.evaluate(() => new Promise(resolve => {
    const frame = document.querySelector('.album-frame'), caption = document.querySelector('.album-caption'), [back, next] = document.querySelectorAll('.album-controls button');
    const seen = [], done = () => resolve(seen);
    let expected = 3;
    const watch = new MutationObserver(records => {
      if (records.some(record => record.target === caption)) seen.push(caption.textContent);
      if (seen.length < expected || frame.classList.contains('is-turning')) return;
      if (expected === 4) return setTimeout(done, 100);
      expected = 4;
      back.click();
    });
    watch.observe(caption, { childList: true });
    watch.observe(frame, { attributes: true, attributeFilter: ['class'] });
    next.click(); next.click(); next.click();
    setTimeout(done, 6000);
  }));
  expect(seen).toEqual(['Osaka · 2025', 'Ine · 2025', 'Japan · 2025', 'Ine · 2025']);
  await expect(turning(page)).toHaveCount(0);
  expect(await page.locator('.album-frame img').evaluateAll(es => es.map(e => [getComputedStyle(e).opacity, e.getAnimations().length]))).toEqual([['0', 0], ['0', 0], ['0', 0], ['1', 0]]);
  // The card icons answer the mouse.
  const marks = page.locator('.homepage-link'), cards = page.locator('.homepage-links');
  // Keep the short reveal available until we sample both intermediate frames.
  await marks.first().evaluate(link => {
    link.addEventListener('pointerenter', () => {
      for (const transition of link.querySelector('.mark-hairs').getAnimations()) transition.pause();
    }, { once: true });
  });
  await marks.nth(0).hover();
  // Check the transition itself. A swap to the final icon also passes a resting pose check.
  const reveal = await page.locator('.mark-hairs').evaluate(ticks => {
    const transitions = ticks.getAnimations();
    const samples = [60, 240].map(ms => {
      transitions.forEach(a => { a.currentTime = ms; });
      const style = getComputedStyle(ticks);
      return [Number(style.opacity), parseFloat(style.strokeDasharray)];
    });
    transitions.forEach(a => a.play());
    return samples;
  });
  expect(reveal[0][0]).toBeLessThan(reveal[1][0]);
  expect(reveal[0][1]).toBeLessThan(reveal[1][1]);
  // Each resting pose is read with the transitions run to their end, not waited out.
  await finishTransitions(cards);
  await expect.poll(() => page.locator('.mark-hairs, .mark-core').evaluateAll(es => es.map(e => [getComputedStyle(e).opacity, getComputedStyle(e).transform]))).toEqual([['1', 'none'], ['1', 'matrix(0.76, 0, 0, 0.76, 0, 0)']]);
  await marks.nth(1).hover();
  await finishTransitions(cards);
  await expect.poll(() => page.locator('.mark-left').evaluate(e => getComputedStyle(e).transform)).toBe('matrix(1, 0, 0, 1, -2, 0)');
  await marks.nth(2).hover();
  await finishTransitions(cards);
  await expect.poll(() => page.locator('.mark-heart').evaluate(e => getComputedStyle(e).transform)).toBe('matrix(1.09, 0, 0, 1.09, 0, 0)');
  // Both ease back once the mouse has moved on.
  await expect.poll(() => page.locator('.mark-ring, .mark-left').evaluateAll(es => es.map(e => getComputedStyle(e).transform))).toEqual(['none', 'none']);
  await expect(page.locator('.mark-hairs')).toHaveCSS('opacity', '0');
  await page.context().close();
});

// Touch is driven through Chromium's own protocol.
test('the About album follows a swipe', { tag: '@chromium-only' }, async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP touch input exists only in Chromium');
  const phone = await openAlbum(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const touch = await phone.context().newCDPSession(phone);
  const box = await phone.locator('.album-frame').boundingBox(), y = box.y + box.height * 0.4;
  // The turn is looked for on every frame, so a settle of 80 to 280 ms is not rounded up to the next retry.
  const isTurning = state => phone.waitForFunction(state => !!document.querySelector('.album-frame.is-turning') === state, state, { timeout: 5000 });
  const swipe = async (from, moves, cancel = false) => {
    const at = (type, x) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
    await at('touchStart', from);
    for (const dx of moves) await at('touchMove', from + dx);
    await isTurning(true);
    await at(cancel ? 'touchCancel' : 'touchEnd');
    await isTurning(false);
  };
  const caption = phone.locator('.album-caption'), middle = box.x + box.width / 2;
  await swipe(box.x + box.width - 10, [-20, -120, -250], true);
  await expect(caption).toHaveText('Japan · 2025');
  await swipe(middle, [-15, -60, -110]);
  await expect(caption).toHaveText('Sichuan · 2026');
  await swipe(middle, [-15, -60, -20]); // brought back: stays
  await expect(caption).toHaveText('Sichuan · 2026');
  await swipe(middle, [15, 60, 110]);
  await expect(caption).toHaveText('Japan · 2025');
  // Cross the starting point without lifting. The opposite neighbour wins.
  await swipe(middle, [-20, -80, 20, 90]);
  await expect(caption).toHaveText('Ine · 2025');
  await swipe(middle, [20, 80, -20, -90]);
  await expect(caption).toHaveText('Japan · 2025');
  // An upward swipe on the portrait should still scroll the article.
  const before = await phone.evaluate(() => scrollY);
  for (const dy of [0, 20, 50, 90, 140]) {
    await touch.send('Input.dispatchTouchEvent', {
      type: dy ? 'touchMove' : 'touchStart',
      touchPoints: [{ x: middle + dy * .15, y: y - dy }]
    });
  }
  await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await expect.poll(() => phone.evaluate(() => scrollY)).toBeGreaterThan(before + 50);
  await expect(caption).toHaveText('Japan · 2025');
  await expect(turning(phone)).toHaveCount(0);
  await phone.context().close();
});

test('old Experience bookmarks open Work with the query and case study intact', { tag: '@chromium-only' }, async ({ page }) => {
  for (const path of ['/experience', '/experience.html']) {
    await page.goto(path + '?from=portfolio#cloud-analytics');
    await expect(page).toHaveURL(/\/work\?from=portfolio#cloud-analytics$/);
    await expect(page.locator('#cloud-analytics h2')).toBeInViewport();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://nicholaswan.me/work');
    await expect(page.locator('#nav .links a[aria-current="page"]')).toHaveAttribute('href', 'work');
    await expect(page.locator('a[href^="experience"]')).toHaveCount(0);
  }
});

test('the old Work address has a no-script fallback', { tag: '@chromium-only' }, async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto(BASE + '/experience.html');
    await expect(page).toHaveURL(/\/work$/);
    await expect(page.locator('#selected-work h1')).toHaveText('Selected work');
  } finally {
    await page.close();
  }
});

test('old Skills bookmarks land on Projects without offering an archived tab', { tag: '@chromium-only' }, async ({ page }) => {
  for (const path of ['/skills', '/skills.html']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.locator('.projects-intro')).toHaveText('Live demos with sample data');
    await expect(page.locator('a[href*="skills"]')).toHaveCount(0);
  }
});

test('home has three links in nav order, arriving as one block', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto('/');
  await page.waitForLoadState('load');
  const cards = page.locator('.homepage .homepage-link');
  await expect(cards.locator('.homepage-link__label')).toHaveText(['Selected work', 'Projects', 'Personal']);
  await expect(cards.nth(1)).toHaveAttribute('href', 'projects');
  await expect(cards.locator('.homepage-link__desc')).toHaveCount(3);
  await expect(cards.locator('.home-preview')).toHaveCount(3);
  await expect(cards.nth(1)).toContainText('Book a squash court');
  // Still in the hero: every link is already whole and in place, none waiting below.
  expect(await cards.evaluateAll((cs) => cs.map((c) => [getComputedStyle(c).opacity, getComputedStyle(c).transform, c.hasAttribute('data-scrub')]))).toEqual(Array(3).fill(['1', 'none', false]));
  for (const width of [737, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const headings = await cards.locator('.homepage-link__label').evaluateAll(labels =>
      labels.map(label => [Math.round(label.getBoundingClientRect().top), label.scrollWidth - label.clientWidth]));
    expect(new Set(headings.map(([top]) => top)).size).toBe(1);
    expect(headings.every(([, overflow]) => overflow <= 1)).toBeTruthy();
  }
});

// 17 Nov 2026: the links' type is capped, so it no longer grows with the base-size step above
// 1680px (titles were 23.9px at 1920).
test('home links keep capped type, and phones leave a short gap under the bio', async ({ browser }) => {
  // The two desktop sizes share one load (a load each until 23 Dec 2026): CSS alone sizes the type, so it is read
  // again after the resize. The phone keeps its own touch context.
  for (const sizes of [[[1920, 1080, 18, 14.5], [1440, 900, 16.32, 13.44]], [[390, 844, 15, 12.61]]]) {
    const phone = sizes[0][0] < 737;
    const context = await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, isMobile: phone, hasTouch: phone, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await page.goto(BASE + '/index');
    await page.waitForLoadState('load');
    for (const [width, height, title, desc] of sizes) {
      await page.setViewportSize({ width, height });
      const size = await page.evaluate(() => [...document.querySelectorAll('.homepage .homepage-link__label, .homepage .homepage-link__desc')].map((el) => parseFloat(getComputedStyle(el).fontSize)));
      expect(size).toHaveLength(6);
      for (let i = 0; i < size.length; i += 2) {
        expect(Math.abs(size[i] - title), width + 'px title').toBeLessThan(0.05);
        expect(Math.abs(size[i + 1] - desc), width + 'px description').toBeLessThan(0.05);
      }
    }
    if (phone) {
      const top = await page.evaluate(() => document.querySelector('.intro-swipe').getBoundingClientRect().top + scrollY);
      await page.evaluate((y) => window.scrollTo(0, Math.ceil(y)), top);
      await expect.poll(() => page.evaluate(() => document.querySelector('.intro-swipe').style.getPropertyValue('--photo-p'))).toMatch(/^(1.0000|0.99)/);
      const gap = await page.evaluate(() => document.querySelector('.homepage-links').getBoundingClientRect().top - document.querySelector('.intro-swipe__text .aboutblock').getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThan(19);
      expect(gap).toBeLessThan(26);
    }
    await context.close();
  }
});

// With the speculation rules in the head, WebKit crashed the page on a link click into
// Travel (page.goto did not), so this test clicks a real link from another page. The
// crash showed only with normal motion, not the suite default of reduced (15 Nov 2026).
test('clicking into Travel from another page keeps the page alive and renders the timeline', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/personal');
  await page.waitForLoadState('load');
  await page.waitForTimeout(1000);
  // A crash would leave later waits hanging until the test timeout, so race it.
  const crashed = page.waitForEvent('crash', { timeout: 0 }).then(() => 'crashed', () => 'closed');
  await page.locator('#nav a[href="travel"]').click();
  const arrived = page.waitForURL(/\/travel$/).then(() => page.waitForLoadState('load')).then(() => 'arrived');
  arrived.catch(() => {});
  expect(await Promise.race([crashed, arrived])).toBe('arrived');
  await expect(page.locator('html')).toHaveClass(/travel-timeline/);
  await expect(page.locator('.photo-explore__cards > a')).toHaveCount(4);
  await expect(page.locator('.photo-explore__cards > a').first()).toBeVisible();
  expect(await page.evaluate(() => document.readyState)).toBe('complete');
});

// Pre-wedding is the turning book (21 Dec 2026): an album page with its own bar, one cover file per screen,
// a page turn by key, the viewer on a photo, the strip and its own way back to the Personal timeline.
for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1440, height: 900 }]]) {
  test(`prewed transfers thickness with the moving pages on a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/prewed');
    await page.locator('.jacket').click();
    await expect(page.locator('#book')).not.toHaveClass(/shut|swinging/);
    // Sample the animation clock directly so the assertions don't depend on frame rate.
    for (const step of ['next', 'last', 'first']) {
      const result = await page.evaluate(step => {
        const book = document.querySelector('#book');
        const right = () => -parseFloat(getComputedStyle(book, '::after').right);
        const before = right();
        document.querySelector(step === 'next' ? '.turn.next' : '#strip button:' + step + '-child').click();
        const leaves = [...book.querySelectorAll('.leaf')];
        const animations = book.getAnimations({ subtree: true }).filter(a => a.constructor === Animation);
        function sample(t) {
          for (const a of animations) {
            a.pause();
            a.currentTime = t * a.effect.getComputedTiming().endTime;
          }
          return right();
        }
        const lifted = sample(.32);
        // A jump has a second moving edge on phones. Check the shadow under
        // each raised print and that all of them disappear at rest.
        const shadows = () => [...book.querySelectorAll('.edge-shadow')];
        const opacity = el => parseFloat(getComputedStyle(el).opacity);
        // Measure the change in slope from the spine to the free edge.
        // Only a shallow bend should remain as stiff prints cross upright.
        const bend = () => {
          const panels = book.querySelectorAll('.leaf:not(.inner) .panel');
          const slope = el => new DOMMatrix(getComputedStyle(el).transform).m13;
          return Math.abs(slope(panels[0]) - slope(panels[panels.length - 1]));
        };
        sample(step === 'first' ? .67 : .36);
        const moving = new Set(shadows().filter(el => opacity(el) > .1)
          .map(el => el.closest('.leaf,.half,.under'))).size;
        sample(innerWidth > innerHeight ? .57 : step === 'first' ? .24 : .76);
        const crest = bend();
        sample(.57);
        const bottom = Math.max(...leaves.map(el => el.getBoundingClientRect().bottom));
        const rail = document.querySelector('#strip').getBoundingClientRect().top;
        const landed = sample(.999);
        sample(1);
        const residual = Math.max(...shadows().map(opacity));
        const rest = bend();
        for (const a of animations) a.finish();
        return { before, lifted, landed, bottom, rail, moving, residual, crest, rest, count: leaves.length };
      }, step);
      expect(result.count).toBe(name === 'phone' && step !== 'next' ? 2 : 1);
      expect(result.moving).toBe(result.count);
      const jump = step !== 'next';
      expect(result.crest).toBeGreaterThan(jump ? .005 : .06);
      expect(result.crest).toBeLessThan(jump ? (name === 'phone' ? .06 : .012) : .12);
      expect(result.rest).toBeLessThan(.001);
      expect(result.residual).toBeLessThan(.02);
      expect(result.bottom).toBeLessThan(result.rail);
      if (step === 'first') {
        expect(result.lifted).toBeCloseTo(result.before);
        expect(result.landed).toBeGreaterThan(result.before);
      } else {
        expect(result.lifted).toBeLessThan(result.before);
        expect(result.lifted).toBeCloseTo(result.landed);
      }
      await expect(page.locator('#stage > .turning')).toHaveCount(0);
      const after = await page.locator('#book').evaluate(el => -parseFloat(getComputedStyle(el, '::after').right));
      expect(after).toBeCloseTo(result.landed);
    }
  });

  test(`prewed opens on its book with its own menu on a ${name}`, async ({ page, browserName }) => {
    const errors = [], covers = new Set(), fonts = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
      if (/prewed\/0053-/.test(response.url())) covers.add(response.url());
    });
    page.on('request', request => {
      if (request.resourceType() === 'font') fonts.push(new URL(request.url()).pathname.split('/').pop());
    });
    await page.setViewportSize(viewport);
    await page.goto('/prewed');
    const at = () => page.evaluate(() => [...document.querySelectorAll('#stage > .view')].findIndex(view => !view.hidden));
    const cover = page.locator('.cover-photo img');
    await expect.poll(() => cover.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    expect(covers.size).toBe(1);
    // WebKit on Windows has no AVIF: it takes the WebP or JPEG cover from the img.
    expect([...covers][0]).toMatch(browserName === 'webkit' ? /0053-min(?:-\d+)?\.(?:webp|jpg)$/ : /0053-\d+\.avif$/);
    await expect(page.locator('h1')).toHaveText('Nicholas & Yingxian');
    const work = page.locator('#sections a[href="work"]');
    if (name === 'phone') {
      const toggle = page.locator('#bar .menu-toggle');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(work).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    } else {
      await expect(work).toBeVisible();
    }
    const book = page.locator('#book');
    await expect(book).toHaveClass(/shut/);
    await expect(page.locator('#stage')).toBeHidden();
    await page.locator('.jacket').click();
    await expect(page.locator('#stage')).toBeVisible();
    await expect(book).not.toHaveClass(/shut|swinging/);
    expect(await at()).toBe(0);
    await page.locator('.turn.next').click();
    await expect.poll(at).toBe(1);
    const photo = page.locator('#stage > .view:not([hidden]) .ph img').first();
    await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    await photo.click();
    const viewer = page.getByRole('dialog', { name: /^Close view: / });
    await expect(viewer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    const thumbs = page.locator('#strip > *');
    await thumbs.last().click();
    await expect.poll(at).toBe(await page.locator('#stage > .view').count() - 1);
    await page.locator('.turn.next').click();
    await expect(book).toHaveClass(/at-end/);
    // The cover uses the small names cut. The full italic stays off the network.
    await page.evaluate(() => document.fonts.ready);
    expect(fonts).toContain('merriweather-300-italic-names.woff2');
    expect(fonts).not.toContain('merriweather-300-italic-latin.woff2');
    await page.locator('#onward').click();
    await expect(page).toHaveURL(/\/personal#personal-year-2024$/);
    expect(errors).toEqual([]);
  });
}

// House is the album page (20 Dec 2026): a full-screen cover, its own menu and footer, AVIF photos.
for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['laptop', { width: 1440, height: 900 }]]) {
  test(`house opens on one cover with its own menu on a ${name}`, async ({ page, browserName }) => {
    const errors = [], covers = new Set(), fonts = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
      if (/residence-entry-/.test(response.url())) covers.add(response.url());
    });
    page.on('request', request => {
      if (request.resourceType() === 'font') fonts.push(new URL(request.url()).pathname.split('/').pop());
    });
    await page.setViewportSize(viewport);
    await page.goto('/house');
    const cover = page.locator('.cover-photo img');
    await expect.poll(() => cover.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    expect((await cover.boundingBox()).width).toBeGreaterThan(viewport.width - 20);
    expect(covers.size).toBe(1);
    await expect(page.locator('h1')).toHaveText(/The Wan\s*Residence/);
    const work = page.locator('#sections a[href="work"]');
    if (name === 'phone') {
      const toggle = page.locator('.mast .toggle');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(work).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    } else {
      await expect(work).toBeVisible();
    }
    const photo = page.locator('#frame-1 img');
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    // WebKit on Windows has no AVIF: the page switches it to each photo's WebP set.
    expect(await photo.evaluate(img => img.currentSrc)).toMatch(browserName === 'webkit' ? /residence-1-\d+\.webp$/ : /residence-1-\d+\.avif$/);
    await photo.click();
    const viewer = page.getByRole('dialog', { name: 'Media viewer' });
    await expect(viewer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    // Exercise both heading weights, the prose and both signatures before checking font traffic.
    await page.locator('.room-title').first().scrollIntoViewIfNeeded();
    await page.locator('.end-links .signature').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    expect(fonts).toContain('libre-caslon-400-house.woff2');
    expect(fonts).not.toContain('libre-caslon-400-latin.woff2');
    expect(fonts).toContain('figtree-700-house.woff2');
    expect(fonts).not.toContain('figtree-700-ascii.woff2');
    expect(fonts).toContain('raleway-400-signature.woff2');
    expect(fonts).not.toContain('raleway-400-latin.woff2');
    await page.locator('.crossing a[href="personal#personal-year-2024"]').click();
    await expect(page).toHaveURL(/\/personal#personal-year-2024$/);
    expect(errors).toEqual([]);
  });
}

// The Projects phone shortcuts are covered in projects.spec.cjs, which also runs in WebKit (22 Dec 2026).

test('the phone journal picker uses the journal anchor landing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2025_japan');
  const picker = page.locator('.chapter-picker');
  await picker.locator('summary').click();
  await picker.getByRole('link', { name: 'Tokyo', exact: true }).click();
  await expect(page).toHaveURL(/#trip-section-5$/);
  await expect(page.locator('#trip-section-5')).toBeInViewport();
  await expect(picker).not.toHaveAttribute('open', '');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(picker).toBeHidden();
});

test('the lead Work role and its result fit on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/work');
  await expect(page.locator('#agentic-ai h2')).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator('#agentic-ai .case-study__result')).toBeInViewport({ ratio: 0.95 });
});

test('phone Home stays where the reader stops in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index');
  for (const top of [350, 180]) {
    await page.evaluate(y => scrollTo(0, y), top);
    await page.waitForTimeout(1250);
    expect(await page.evaluate(() => scrollY)).toBe(top);
  }
});

test('the phone header, day strip and full-screen map keep 44px controls at the smallest root size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const checkTargets = async (selector, count) => {
    const targets = page.locator(selector);
    await expect(targets).toHaveCount(count);
    for (const target of await targets.all()) {
      await expect(target).toBeVisible();
      const box = await target.boundingBox();
      expect(Math.min(box.width, box.height), selector).toBeGreaterThanOrEqual(44);
    }
  };
  await page.goto('/travel_2026_guangzhou');
  await checkTargets('.journal-crumb__up, .travel-jump-group a.is-active', 2);
  await page.goto('/travel');
  await checkTargets('#header .site-name, #navPanelToggle', 2);
  await page.locator('[data-portal="map"]').click();
  await expect(page.locator('.travel-map')).toHaveClass(/is-fullscreen/);
  await checkTargets('.travel-map__close, .travel-map__zoom-btn, .travel-map__trip-picker select', 5);
});

test('the section links have separate tap areas, including on narrow phones', async ({ page }) => {
  await page.goto('/personal');
  for (const width of [320, 390, 600, 768, 1440]) {
    await page.setViewportSize({width, height: 764});
    const [prev, next] = await page.locator('.site-pager__link').evaluateAll(links =>
      links.map(a => a.getBoundingClientRect().toJSON()));
    expect(prev.right).toBeLessThan(next.left);
    expect(prev.height).toBeGreaterThanOrEqual(44);
    expect(next.height).toBeGreaterThanOrEqual(44);
    if (width >= 981) {
      await expect(page.locator('#footer')).toBeHidden();
      await expect(page.locator('#nav a[href^="mailto:"]')).toBeVisible();
      continue;
    }
    const tabs = await page.locator('#footer .footer-band__tabs a').evaluateAll(links =>
      links.map(link => link.getBoundingClientRect().toJSON()));
    expect(tabs).toHaveLength(5);
    for (const [i, link] of tabs.entries()) {
      expect(link.width).toBeGreaterThanOrEqual(44);
      expect(link.height).toBeGreaterThanOrEqual(44);
      expect(link.left).toBeGreaterThanOrEqual(i ? tabs[i - 1].right : 0);
      expect(link.right).toBeLessThanOrEqual(width);
    }
    const contacts = await page.locator('#footer .footer-band__social a').evaluateAll(links =>
      links.map(link => link.getBoundingClientRect().toJSON()));
    expect(contacts).toHaveLength(3);
    const contactArt = await page.locator('#footer .footer-band__social a').evaluateAll(links =>
      links.map(link => {
        const use = link.querySelector('use');
        const drawing = document.querySelector(use.getAttribute('href'));
        return [link.innerText.trim(), drawing.closest('a').href === link.href, use.getBBox().width > 0];
      }));
    expect(contactArt).toEqual(['Email', 'GitHub', 'LinkedIn'].map(label => [label, true, true]));
    for (const link of contacts) {
      expect(link.height).toBeGreaterThanOrEqual(44);
      expect(link.width).toBeGreaterThanOrEqual(44);
      expect(link.right).toBeLessThanOrEqual(width);
    }
  }
});

test('Home renders the name and scramble from the small hero fonts', async ({ page }) => {
  const fonts = [];
  page.on('request', request => {
    if (request.resourceType() === 'font') fonts.push(new URL(request.url()).pathname.split('/').pop());
  });
  await page.goto('/index');
  await page.evaluate(() => document.fonts.ready);
  expect(fonts).toContain('archivo-home.woff2');
  expect(fonts).toContain('merriweather-wan.woff2');
  expect(fonts).not.toContain('archivo-latin.woff2');
  expect(fonts).toEqual(expect.arrayContaining(['about-text.woff2', 'about-headings.woff2', 'about-links.woff2']));
  expect(fonts.filter(name => /^(merriweather|raleway)-.*-latin\.woff2$/.test(name))).toEqual([]);
  await expect(page.locator('#intro h1 em')).toHaveText('Wan');
});

test('Desktop journals defer distant lead photos even when the footer script arrives late', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/main.js*', async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.continue();
  });
  const hits = [];
  page.on('request', request => hits.push(request.url()));
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const photo = page.locator('.brick img[data-lead][src*="panda-in-bamboo"]');
  const tile = photo.locator('..');
  await expect(tile).toHaveClass(/awaiting-photo/);
  expect(hits.some(url => url.includes('panda-in-bamboo'))).toBe(false);
  const height = await tile.evaluate(e => e.offsetHeight);
  expect(height).toBeGreaterThan(300);
  await expect(page.locator('body')).not.toHaveClass(/is-preload/);
  await tile.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(tile).toBeInViewport();
  await expect.poll(() => photo.evaluate(e => e.naturalWidth)).toBeGreaterThan(0);
  expect(await tile.evaluate(e => e.offsetHeight)).toBe(height);
});

test('Mobile defers distant photos without moving the destination when it loads', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const hits = [];
  page.on('request', request => hits.push(request.url()));
  await page.goto('/travel_2024_australia');
  const photo = page.locator('.brick img[src*="worldsquare1"]').first();
  await expect(photo.locator('..')).toHaveClass(/awaiting-photo/);
  expect(hits.some(url => url.includes('worldsquare1'))).toBe(false);
  const height = await photo.locator('..').evaluate(e => e.offsetHeight);
  await photo.evaluate(e => e.parentNode.scrollIntoView({ block: 'center' }));
  await expect.poll(() => photo.evaluate(e => e.naturalWidth)).toBeGreaterThan(0);
  expect(await photo.locator('..').evaluate(e => e.offsetHeight)).toBe(height);
  // Make the native lazy loader run before the footer observer can attach.
  await page.route('**/main.js*', async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.goto('/personal');
  await expect(page.locator('img[src*="cats-banner"]').first()).toBeVisible();
  expect(hits.some(url => /cats-5|ndu2/.test(url))).toBe(false);
  const lastCover = page.locator('img[src*="ndu2"]').first();
  await lastCover.locator('..').scrollIntoViewIfNeeded();
  await expect.poll(() => lastCover.evaluate(e => e.naturalWidth)).toBeGreaterThan(0);
  await page.goto('/projects');
  await expect(page.locator('.sq-chip').first()).toBeVisible();
  expect(hits.some(url => url.includes('nag-family'))).toBe(false);
  await page.close();
});

test('The phone About link scrolls smoothly and keeps native Back navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/index');
  const about = page.locator('#about-me');
  await page.locator('.hero-about').click();
  await expect(page).toHaveURL(/#about-me$/);
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
  await expect.poll(() => about.evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(2);
  const heading = await page.locator('.intro-swipe__head').boundingBox();
  expect(heading.y).toBeGreaterThan(20);
  expect(heading.y).toBeLessThan(36);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
});

test('The phone portrait opens the album and the caption opens its chapter', async ({ page }) => {
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/index');
    await page.evaluate(() => document.fonts.ready);
    const portrait = page.locator('.hero-about');
    await expect(portrait).toBeInViewport({ ratio: 1 });
    const target = await portrait.boundingBox();
    expect(target.height).toBeGreaterThanOrEqual(48);
    const face = portrait.locator('.hero-about__portrait');
    await expect(face).toHaveCSS('border-radius', '50%');
    expect(await face.boundingBox()).toMatchObject({ width: 32, height: 32 });
    const actions = await page.locator('.portfolio-hero__actions').boundingBox();
    expect(target.y).toBeGreaterThan(actions.y + actions.height);
    await portrait.click();
    await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
    await expect(page.locator('.album-journal')).toBeInViewport();
    expect(await page.locator('.hero-about img,.album-frame img:first-child').evaluateAll(
      imgs => imgs[0].currentSrc === imgs[1].currentSrc)).toBe(true);
  }
  await page.locator('.album-journal').click();
  await expect(page).toHaveURL(/travel_2025_japan#trip-section-3$/);
  await expect(page.locator('#trip-section-3')).toBeInViewport();
});

test('Selected work opens with the whole mobile header and the lead role', async ({ page }) => {
  for (const width of [320, 360, 375, 390, 768]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/work#selected-work');
    await expect(page.locator('#header .site-name')).toBeInViewport({ ratio: .99 });
    await expect(page.locator('#agentic-ai h2')).toBeInViewport({ ratio: 1 });
    // The walkthrough is always open in the card. tools/site/verify.ps1 fails the build if a chip is left in it.
    await expect(page.locator('#agentic-ai .hunt .hn-stage')).toBeVisible();
  }
});

test('phone link icons take turns once in view and stop for reduced motion', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  await page.goto(BASE + '/index');
  const links = page.locator('.homepage-links');
  const count = () => links.evaluate(el => el.getAnimations({ subtree: true }).length);
  expect(await count()).toBe(0);
  await page.locator('.hero-about').tap();
  await expect.poll(count).toBeGreaterThan(0);
  const result = await links.evaluate(el => {
    const tracks = el.getAnimations({ subtree: true });
    tracks.forEach(a => a.pause());
    const icons = [...el.querySelectorAll('.home-preview')];
    return [0, 1100, 2950, 4425, 5600].map(t => {
      tracks.forEach(a => { a.currentTime = t; });
      return icons.map(icon => [...icon.querySelectorAll('path')].some(part => {
        const s = getComputedStyle(part);
        return s.transform !== 'none' || parseFloat(s.strokeDashoffset) !== 0 || (part.matches('.mark-hairs') && +s.opacity > 0);
      }));
    });
  });
  expect(result).toEqual([[false,false,false],[true,false,false],[false,true,false],[false,false,true],[false,false,false]]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(count).toBe(0);
  await page.close();
});
