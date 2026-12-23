const { test, expect } = require('./fixtures.cjs');

// The card ignores clicks for 350 ms after it opens (the second click of a double click), so a
// test clicking inside it gets past that first. Only pointer clicks are ignored: a test that
// reads the card, presses a key or sends touch events needs nothing, so the helpers that open a
// card no longer do it for every caller (22 Dec 2026). The guard compares two Date.now()
// readings (place-card.js), so the page's clock steps 400 ms on instead of the test waiting
// that long (23 Dec 2026).
const settle = page => page.evaluate(() => { const now = Date.now; Date.now = () => now() + 400; });

// The viewer and the card close by stepping back over their one history entry, and what follows
// a close (the landing on a tile, a reopen keeping its entry) is settled when that Back's
// popstate arrives: the landing runs once more two frames after it (gallery-viewer.js). armBack
// goes before the close. A missing popstate must fail, even when the viewer
// looks closed or the scroll position happens to match.
const armBack = page => page.evaluate(() => {
  window.backLanded = new Promise(done => {
    const timer = setTimeout(() => done(false), 5000);
    const frames = left => {
      if (left) return requestAnimationFrame(() => frames(left - 1));
      clearTimeout(timer);
      done(true);
    };
    window.addEventListener('popstate', () => frames(3), { once: true });
  });
});
const backLanded = async page => {
  expect(await page.evaluate(() => window.backLanded), 'Back should fire popstate and settle').toBe(true);
};

// Route stops open their photos on every journal (18 Nov 2026, owner: Chengdu's changes on all of
// them), by one exact rule in gallery.js: a photo goes to the first stop of its day that its caption
// text names, else its title (substring matching gave older journals' stops every photo of their day).

// The route box of the day section whose heading starts with `heading`.
const routeOf = async (page, heading) => {
  const id = await page.locator('#main h2[id^="trip-section-"]', { hasText: heading }).first().getAttribute('id');
  return page.locator('#' + id + ' ~ .guangzhou-day__route');
};
const cardFor = async (page, heading, name) => {
  const route = await routeOf(page, heading);
  const more = route.locator('.travel-route__more');
  if (await more.isVisible()) await more.click();
  await route.locator('.has-card', { hasText: name }).first().click();
  return page.locator('.place-card .place-card__sheet');
};

// Every journal's photo counts and caption matching run with its cover in journal-covers.spec.cjs.
test('Japan and Guangzhou cards: a caption in two scripts matches either, and 高德地图 only for Chinese places', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2025_japan');
  // "Atomic Bomb Dome 原爆ドーム" matches the stop written 原爆ドーム with its English subtitle.
  let sheet = await cardFor(page, 'Hiroshima', '原爆ドーム');
  await expect(sheet.locator('.place-card__title')).toHaveText('原爆ドーム');
  await expect(sheet.locator('.place-card__title')).toHaveAttribute('lang', 'ja');
  await expect(sheet.locator('.place-card__meta span').first()).toHaveText('Atomic Bomb Dome');
  await expect(sheet.locator('.place-card__meta span').first()).not.toHaveAttribute('lang', /./);
  await expect(sheet.getByRole('link', { name: 'Google Maps' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('原爆ドーム, Atomic Bomb Dome'));
  await expect(sheet.locator('.place-card__map')).toHaveCount(1);
  // Google Maps takes the whole row without its partner.
  const widths = await sheet.evaluate(node => [node.querySelector('.place-card__map').getBoundingClientRect().width, node.querySelector('.place-card__view').getBoundingClientRect().width]);
  expect(Math.abs(widths[0] - widths[1])).toBeLessThan(2);
  await page.keyboard.press('Escape');

  await page.goto('/travel_2026_guangzhou');
  // "Dongshankou" matches the pinyin subtitle Dōngshānkǒu, accents folded.
  sheet = await cardFor(page, 'Day 5', '东山口');
  await expect(sheet.locator('.place-card__title')).toHaveAttribute('lang', 'zh-Hans');
  await expect(sheet.locator('.place-card__meta span').first()).toHaveText('Dōngshānkǒu');
  await expect(sheet.locator('.place-card__meta span').first()).not.toHaveAttribute('lang', /./);
  await expect(sheet.getByRole('link', { name: '高德地图' })).toHaveAttribute('href', 'https://uri.amap.com/search?keyword=' + encodeURIComponent('东山口'));
  await expect(sheet.locator('.place-card__view')).toHaveText('View 1 photo');
});

test('Chengdu stops own exactly their photos, count within the place and offer the next stop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const labels = await page.locator('.has-photos').evaluateAll(stops => stops.map(stop => stop.getAttribute('aria-label')));
  expect(labels).toHaveLength(18);
  expect(labels).toContain('Open the place card for Taikoo Li (4 photos)');
  expect(labels).toContain('Open the place card for Tianmen Cave (2 photos)');
  // Highlights only (19 Nov 2026): no airports, stays, meals or malls on the routes; their
  // photos stay in the galleries without a stop.
  for (const gone of ['Tianfu Airport', 'Zhangjiajie Airport', 'Wake in the Morning Guesthouse', 'Massage', 'Times Outlets']) {
    await expect(page.locator('.guangzhou-route__stop', { hasText: gone }), gone).toHaveCount(0);
  }

  const day6 = page.locator('#trip-section-6 ~ .guangzhou-day__route');
  await day6.locator('.travel-route__more').click();
  await day6.getByRole('button', { name: 'Open the place card for Tianmen Cave (2 photos)' }).click();
  await settle(page);
  // For 350 ms after View photos the strip ignores clicks (a double tap's second tap), then works.
  // That guard compares Date.now() readings too (gallery-viewer.js), so the page's clock stands
  // still from before View photos, for the click that must be ignored, and then moves 400 ms on.
  // Timed against the real clock, a slow runner was past the guard and skipped the first check.
  await page.evaluate(() => { const at = Date.now(); Date.now = () => at; });
  await page.locator('.place-card').getByRole('button', { name: 'View 2 photos', exact: true }).last().click();
  const context = page.locator('.lightbox__context');
  await expect(context).toHaveText(/1 of 2 · Day 6$/);
  const image = page.locator('img.lightbox__image');
  // Both stops have two photos on Day 6. The counter alone cannot detect
  // a return to the first photo of Tianmen Cave instead of a change of stop.
  await expect(image).toHaveAttribute('src', /\/day6\/tianmen-cave(?:-\d+)?\./);
  await expect(page.locator('.lightbox__place-thumb')).toHaveCount(2);
  await page.getByRole('button', { name: 'Next media', exact: true }).click();
  await expect(context).toHaveText(/2 of 2 · Day 6$/);
  const nextStop = page.getByRole('button', { name: 'Next stop: Glass Skywalk' });
  await nextStop.click();
  await expect(context).toHaveText(/2 of 2 · Day 6$/);
  await expect(image).toHaveAttribute('src', /\/day6\/tianmen-stairway-view(?:-\d+)?\./);
  await page.evaluate(() => { const at = Date.now() + 400; Date.now = () => at; });
  await nextStop.click();
  await expect(context).toHaveText(/1 of 2 · Day 6$/);
  await expect(image).toHaveAttribute('src', /\/day6\/skywalk-couple(?:-\d+)?\./);
});

test('Back closes the lightbox, keeps the page and its scroll, and a quick reopen stays open', async ({ page }) => {
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const tile = page.locator('#main .content').nth(5);
  await tile.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await tile.click();
  const viewer = page.locator('.lightbox');
  await expect(viewer).toHaveClass(/is-visible/);
  await page.goBack();
  await expect(viewer).not.toHaveClass(/is-visible/);
  expect(page.url()).toContain('travel_2026_chengdu_zhangjiajie');
  // Back restores the scroll just after its popstate, so one early reading could miss it.
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);

  await tile.click();
  await expect(viewer).toHaveClass(/is-visible/);
  await armBack(page);
  await page.evaluate(() => { document.querySelector('.lightbox__close').click(); document.querySelectorAll('#main .content')[5].click(); });
  await backLanded(page);
  await expect(viewer).toHaveClass(/is-visible/);
});

// Place card (18 Nov 2026, mockup 6): a stop with photos or a price opens a card first. It takes
// the lightbox's one history entry and hands it on, so one Back closes whichever is showing.
const openStop = async (page, day, name) => {
  const route = page.locator('#trip-section-' + day + ' ~ .guangzhou-day__route');
  const more = route.locator('.travel-route__more');
  if (await more.isVisible()) await more.click();
  const stop = route.locator('.has-card', { hasText: name });
  await stop.click();
  return stop;
};

test('a stop with photos opens its place card, which hands its history entry to the lightbox', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const length = await page.evaluate(() => history.length);
  const stop = await openStop(page, 6, 'Tianmen Cave');
  const card = page.locator('.place-card');
  const sheet = card.getByRole('dialog', { name: 'Tianmen Cave' });
  await expect(card).toHaveClass(/is-visible/);
  await expect(sheet.locator('.place-card__eyebrow')).toHaveText('Day 6 · Stop 3');
  await expect(sheet.locator('.place-card__meta > [lang]')).toHaveText('天门洞');
  await expect(sheet.locator('.place-card__photos img')).toHaveCount(2);
  // Every photo is showing, so no "N photos" tile repeats the View button.
  await expect(sheet.locator('.place-card__more')).toHaveCount(0);
  await expect(sheet.locator('.place-card__price')).toHaveText('¥42 escalator, optional');
  await expect(sheet.locator('dt')).toHaveCount(0);
  await expect(sheet.locator('.place-card__close')).toBeFocused();
  const amap = sheet.getByRole('link', { name: '高德地图' });
  const google = sheet.getByRole('link', { name: 'Google Maps' });
  await expect(amap).toHaveAttribute('href', 'https://uri.amap.com/search?keyword=' + encodeURIComponent('天门洞'));
  await expect(google).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Tianmen Cave, 天门洞'));
  for (const link of [amap, google]) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');
  }
  expect(await page.evaluate(() => history.length)).toBe(length + 1);

  await settle(page);
  await sheet.locator('.place-card__view').click();
  const viewer = page.locator('.lightbox');
  await expect(viewer).toHaveClass(/is-visible/);
  await expect(card).not.toHaveClass(/is-visible/);
  await expect(page.locator('.lightbox__context')).toHaveText(/1 of 2 · Day 6$/);
  expect(await page.evaluate(() => history.length)).toBe(length + 1);

  await page.goBack();
  await expect(viewer).not.toHaveClass(/is-visible/);
  await expect(card).not.toHaveClass(/is-visible/);
  expect(page.url()).toContain('travel_2026_chengdu_zhangjiajie');
  await expect(stop).toBeFocused();
  await expect(page.locator('html')).not.toHaveClass(/place-card-open|lightbox-open/);
});

test('Escape, the backdrop, the close button and Back close the place card and keep the page', async ({ page }) => {
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const card = page.locator('.place-card');
  const stop = await openStop(page, 4, '72 Wonder Tower');
  await expect(card.locator('dt')).toHaveText(['Hours']);
  await expect(card.locator('.place-card__price')).toHaveText('S$12 night');
  await expect(card.locator('.place-card__price .travel-route__klook')).toBeVisible();
  await expect(card.locator('.place-card__photos img')).toHaveCount(4);
  await expect(card.locator('.place-card__more')).toHaveCount(0);
  // Only the 4:30 pm day/night split is solid across sources; one session a line, times unbroken.
  expect(await card.locator('dd').nth(0).evaluate(dd => dd.innerHTML)).toBe('Day ticket until 4:30&nbsp;pm<br>Night ticket from 4:30&nbsp;pm');
  await page.keyboard.press('Escape');
  await expect(card).not.toHaveClass(/is-visible/);
  await expect(stop).toBeFocused();

  await stop.click();
  await expect(card).toHaveClass(/is-visible/);
  await settle(page);
  await page.mouse.click(8, 450);
  await expect(card).not.toHaveClass(/is-visible/);

  await stop.click();
  await settle(page);
  await card.getByRole('button', { name: 'Close place card' }).click();
  await expect(card).not.toHaveClass(/is-visible/);

  await stop.click();
  await page.goBack();
  await expect(card).not.toHaveClass(/is-visible/);
  expect(page.url()).toContain('travel_2026_chengdu_zhangjiajie');
  // Each close stepped back over its entry, so a quick reopen stays open.
  await stop.click();
  await armBack(page);
  await page.keyboard.press('Escape');
  await stop.click();
  await backLanded(page);
  await expect(card).toHaveClass(/is-visible/);
});

test('a priced stop without photos opens a card with no photos or View button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const stop = page.locator('.has-card', { hasText: 'Bailong Elevator' });
  await expect(stop).not.toHaveClass(/has-photos/);
  await expect(stop).toHaveAttribute('aria-label', 'Open the place card for Bailong Elevator');
  await openStop(page, 5, 'Bailong Elevator');
  const card = page.locator('.place-card');
  await expect(card).toHaveClass(/is-visible/);
  await expect(card.locator('.place-card__title')).toHaveText('Bailong Elevator');
  await expect(card.locator('.place-card__photos, .place-card__view')).toHaveCount(0);
  await expect(card.locator('.place-card__price')).toHaveText('¥65 one way');
  await expect(card.locator('dd')).toHaveCount(0);
  await expect(card.getByRole('link')).toHaveText(['Google Maps', '高德地图']);
  // Stops with neither photos nor a price stay plain text.
  await expect(page.locator('.guangzhou-route__stop', { hasText: 'Dujiangyan' }).first()).not.toHaveAttribute('role', 'button');
});

// Fix round (18 Nov 2026, owner: "make sure it looks compact and tidy, especially on mobile").
test('the phone sheet stays compact: one row of photos, "+N" only past four, one primary button and quiet map links', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  await openStop(page, 4, '72 Wonder Tower');
  const sheet = page.locator('.place-card__sheet');
  await expect(page.locator('.place-card')).toHaveClass(/is-visible/);
  for (const [width, height] of [[390, 844], [320, 640]]) {
    if (width === 320) await page.setViewportSize({ width, height });
    const box = await sheet.boundingBox();
    expect(box.height, width + 'px sheet').toBeLessThanOrEqual(height * 0.6);
    const thumbs = await sheet.locator('.place-card__photos img:visible').evaluateAll(images => images.map(image => image.getBoundingClientRect().top));
    expect(thumbs, width + 'px thumbnails').toHaveLength(4);
    expect(new Set(thumbs).size, 'one row').toBe(1);
    await expect(sheet.locator('.place-card__more')).toHaveCount(0);
    // One full-width primary action; the map apps are two soft buttons side by side, 44px tall.
    const view = await sheet.locator('.place-card__view').boundingBox();
    expect(Math.round(view.height)).toBe(44);
    expect(view.width).toBeGreaterThan(box.width * 0.85);
    const links = await sheet.locator('.place-card__map').evaluateAll(items => items.map(item => item.getBoundingClientRect()));
    expect(links.map(r => Math.round(r.height))).toEqual([44, 44]);
    expect(links[0].top).toBeCloseTo(links[1].top, 0);
    expect(links[0].right).toBeLessThanOrEqual(links[1].left);
    const hours = await sheet.locator('dd').nth(0).evaluate(dd => dd.getBoundingClientRect().height / parseFloat(getComputedStyle(dd).lineHeight));
    expect(Math.round(hours), width + 'px hours lines').toBe(2);
  }
  await page.keyboard.press('Escape');

  // Seven photos: four thumbnails, the last marked +3.
  await openStop(page, 2, 'Red Panda Forest Park');
  const strip = page.locator('.place-card__photos');
  await expect(strip).toHaveAttribute('aria-label', 'View 7 photos');
  await expect(strip.locator('img')).toHaveCount(4);
  await expect(strip.locator('.place-card__more')).toHaveText('+3');
  const [last, more] = await page.evaluate(() => ['.place-card__photos img:last-of-type', '.place-card__more'].map(selector => {
    const rect = document.querySelector(selector).getBoundingClientRect();
    return [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)];
  }));
  expect(more).toEqual(last);
  await page.setViewportSize({ width: 390, height: 844 });
  await test.step('the fourth thumbnail has a dark layer with white text', async () => {
    const layer = await strip.locator('.place-card__more').evaluate(node => {
      const css = getComputedStyle(node);
      const rgba = css.backgroundColor.match(/[\d.]+/g).map(Number);
      const box = node.getBoundingClientRect();
      return { alpha: rgba[3], darkest: Math.max(rgba[0], rgba[1], rgba[2]), color: css.color, onTop: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === node };
    });
    expect(layer.alpha).toBeGreaterThanOrEqual(0.4);
    expect(layer.darkest).toBeLessThan(40);
    expect(layer.color).toBe('rgb(255, 255, 255)');
    expect(layer.onTop).toBe(true);
  });
});

test('a cancelled drag springs the sheet back, and a sheet left mid-drag reopens clean', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const stop = await openStop(page, 6, 'Tianmen Cave');
  const sheet = page.locator('.place-card__sheet');
  await expect(page.locator('.place-card')).toHaveClass(/is-visible/);
  const touch = (type, y) => sheet.evaluate((node, [type, y]) => {
    const point = new Touch({ identifier: 1, target: node, clientX: 200, clientY: y });
    node.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchmove' || type === 'touchstart' ? [point] : [], changedTouches: [point] }));
  }, [type, y]);
  const inline = () => sheet.evaluate(node => [node.style.transform, node.style.transition]);
  await touch('touchstart', 600);
  await touch('touchmove', 680);
  expect(await inline()).toEqual(['translateY(80px)', 'none']);
  await touch('touchcancel', 680);
  expect(await inline()).toEqual(['', '']);
  await expect(page.locator('.place-card')).toHaveClass(/is-visible/);

  // Closed with Escape mid-drag: the next open starts from no inline transform or transition.
  await touch('touchstart', 600);
  await touch('touchmove', 650);
  await page.keyboard.press('Escape');
  await expect(page.locator('.place-card')).not.toHaveClass(/is-visible/);
  await stop.click();
  await expect(page.locator('.place-card')).toHaveClass(/is-visible/);
  expect(await inline()).toEqual(['', '']);
  await context.close();
});

test('one or two photos fill the card at a real picture shape from the 800w file', async ({ page }) => {
  // Owner, 18 Nov 2026: a single photo was a thin, blurry strip ("really small and looks stretched").
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  for (const [day, name, count, ratio] of [[3, 'Dongmen Wharf', 1, 1.5], [6, 'Tianmen Cave', 2, 4 / 3]]) {
    await openStop(page, day, name);
    const images = page.locator('.place-card__photos img');
    await expect(images).toHaveCount(count);
    for (const image of await images.all()) {
      await expect(image).toHaveAttribute('src', /-800\.(webp|jpe?g|png)$/);
      const box = await image.boundingBox();
      expect(Math.abs(box.width / box.height - ratio)).toBeLessThan(0.05);
    }
    await page.keyboard.press('Escape');
  }
});

// Fix round 3 (18 Nov 2026 review): the second click of a double click, or a second quick tap,
// landed on the card that had just opened and closed it or opened the lightbox.
test('a double click or two quick taps on a stop leave its card open', async ({ browser, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const stop = page.locator('#trip-section-6 ~ .guangzhou-day__route .has-card', { hasText: 'Tianmen Cave' });
  await stop.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => typeof window.travelPlaceCard)).toBe('function');
  await stop.dblclick();
  await settle(page);
  await expect(page.locator('.place-card')).toHaveClass(/is-visible/);
  await expect(page.locator('.lightbox')).not.toHaveClass(/is-visible/);
  // Past the guard the card's own controls work as before.
  await page.locator('.place-card__close').click();
  await expect(page.locator('.place-card')).not.toHaveClass(/is-visible/);

  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const phone = await context.newPage();
  await phone.goto('/travel_2026_chengdu_zhangjiajie');
  const route = phone.locator('#trip-section-6 ~ .guangzhou-day__route');
  await route.locator('.travel-route__more').scrollIntoViewIfNeeded();
  await route.locator('.travel-route__more').tap();
  await expect.poll(() => phone.evaluate(() => typeof window.travelPlaceCard)).toBe('function');
  const box = await route.locator('.has-card', { hasText: 'Tianmen Cave' }).boundingBox();
  await phone.touchscreen.tap(box.x + 40, box.y + 10);
  await phone.waitForTimeout(60);
  await phone.touchscreen.tap(box.x + 40, box.y + 10);
  await phone.waitForTimeout(400);
  await expect(phone.locator('.place-card')).toHaveClass(/is-visible/);
  await expect(phone.locator('.lightbox')).not.toHaveClass(/is-visible/);
  await context.close();
});

// Fix round 3 (18 Nov 2026 review): a folded phone route was a wall of small grey lines. Folded,
// it is the summary and View all; the total and Klook lines come with the stops, and the numbered
// list replaces the summary. Desktop routes keep every line.
test('Chengdu phone and desktop routes, folding controls and single-photo rows', async ({ page }) => {
  const checkRow = async columns => {
    const tile = page.locator('#trip-section-1 ~ .journal-gallery-shell .travel-gallery__item, #trip-section-1 ~ .travel-gallery .travel-gallery__item');
    await expect(tile).toHaveCount(1);
    const row = await tile.evaluate(item => {
      const grid = item.parentElement;
      const style = getComputedStyle(grid);
      return {
        width: grid.clientWidth - parseFloat(style.paddingRight) - parseFloat(style.paddingLeft),
        gap: parseFloat(style.columnGap),
        tile: item.getBoundingClientRect().width
      };
    });
    expect(row.tile).toBeGreaterThan(0);
    expect(Math.abs(row.tile * columns + row.gap * (columns - 1) - row.width)).toBeLessThan(2);
  };
  const shown = route => route.evaluate(node => [...node.children].filter(child => child.getClientRects().length)
    .map(child => child.classList[0] || child.tagName.toLowerCase()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  await test.step('one photo fills the phone row', () => checkRow(1));
  const day5 = page.locator('#trip-section-5 ~ .guangzhou-day__route');
  const folded = ['strong', 'travel-route-summary', 'travel-route__more'];
  // Day 5 has a day total and the Klook tour line.
  const tours = await day5.locator('.travel-route__tour').count();
  expect(tours).toBeGreaterThan(0);
  const lines = ['travel-route', 'travel-route__total'].concat(Array(tours).fill('travel-route__tour'));
  expect(await shown(day5)).toEqual(folded);
  await day5.locator('.travel-route__more').click();
  expect(await shown(day5)).toEqual(['strong'].concat(lines, 'travel-route__more'));
  await day5.locator('.travel-route__more').click();
  expect(await shown(day5)).toEqual(folded);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  expect(await shown(day5)).toEqual(['strong'].concat(lines));
  await test.step('one desktop photo keeps its quarter tile', () => checkRow(4));
  // A stop with no subtitle used to sit a few pixels lower and look like a second row.
  for (const day of [1, 3]) {
    const route = page.locator(`#trip-section-${day} ~ .guangzhou-day__route`);
    await expect(route, `Day ${day}`).not.toHaveClass(/is-desktop-wrapped/);
    await expect(route.locator('.travel-route__more'), `Day ${day}`).toBeHidden();
  }
});

// One phone context with a fresh page each time (23 Dec 2026; it was three contexts). The walk
// is three photos, not fourteen: it starts on Day 2's last photo, so it still leaves that day's
// row and lands on Bon Appetit, the third photo of Day 3's.
test('closing the viewer lands on the tile of the photo last shown; the same photo keeps the place', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const how of ['close', 'back']) {
    const page = await context.newPage();
    await page.goto('/travel_2026_chengdu_zhangjiajie');
    await page.locator('#trip-section-2 ~ .journal-gallery-shell .content').last().click();
    await expect(page.locator('.lightbox')).toHaveClass(/is-visible/);
    await expect(page.locator('.lightbox__context')).toContainText('Day 2');
    for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next media', exact: true }).click();
    await expect(page.locator('.lightbox__caption')).toContainText('Bon Appetit');
    await expect(page.locator('.lightbox__context')).toContainText('Day 3');
    await armBack(page);
    if (how === 'close') await page.getByRole('button', { name: 'Close media viewer' }).click();
    else await page.goBack();
    await expect(page.locator('.lightbox')).not.toHaveClass(/is-visible/);
    await backLanded(page);
    const landed = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { title: a.querySelector('.content-title') && a.querySelector('.content-title').textContent, top: r.top, bottom: r.bottom }; });
    expect(landed.title, how).toBe('Bon Appetit');
    expect(landed.top, how).toBeGreaterThanOrEqual(0);
    expect(landed.bottom, how).toBeLessThanOrEqual(844);
    await page.close();
  }
  const page = await context.newPage();
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const tile = page.locator('#trip-section-2 ~ .journal-gallery-shell .content').first();
  await tile.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await tile.click();
  await armBack(page);
  await page.getByRole('button', { name: 'Close media viewer' }).click();
  await backLanded(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await context.close();
});

// Full review, 18 Nov 2026.
test('a reopen before the close\'s own Back lands keeps one entry, so the next Back stays on the journal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('about:blank');
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const tile = page.locator('.travel-gallery .content').nth(3);
  await tile.scrollIntoViewIfNeeded();
  await tile.tap();
  await expect(page.locator('.lightbox')).toHaveClass(/is-visible/);
  // Close and reopen in one task, inside the tap's user activation, before the Back's popstate.
  await armBack(page);
  await page.evaluate(() => { document.querySelector('.lightbox__close').click(); document.querySelectorAll('.travel-gallery .content')[3].click(); });
  await backLanded(page);
  await expect(page.locator('.lightbox')).toHaveClass(/is-visible/);
  await page.goBack();
  await expect(page.locator('.lightbox')).not.toHaveClass(/is-visible/);
  expect(page.url()).toContain('travel_2026_chengdu_zhangjiajie');
  await context.close();
});

test('closing lands on the last photo in bare-masonry journals too, and Back to route lands on the route', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/travel_2025_japan');
  // Three photos on from the ninth tile (23 Dec 2026; it was nine on from the third, to the same tile).
  await page.locator('.masonry .content').nth(8).click();
  await expect(page.locator('.lightbox')).toHaveClass(/is-visible/);
  for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next media', exact: true }).click();
  const shownSrc = await page.locator('img.lightbox__image').getAttribute('src');
  await armBack(page);
  await page.getByRole('button', { name: 'Close media viewer' }).click();
  await backLanded(page);
  await expect(page.locator('.masonry .content').nth(11)).toBeFocused();
  const focused = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return { src: (a.querySelector('img') || {}).currentSrc || '', top: r.top, bottom: r.bottom }; });
  expect(focused.top).toBeGreaterThanOrEqual(0);
  expect(focused.bottom).toBeLessThanOrEqual(844);
  expect(shownSrc.split('/').pop().replace(/-\d+w?\.\w+$|\.\w+$/, '')).toBe(focused.src.split('/').pop().replace(/-\d+w?\.\w+$|\.\w+$/, ''));

  await page.goto('/travel_2026_chengdu_zhangjiajie');
  // Red Panda Forest Park's fourth photo, then three on to its last (it was eight on from Panda Valley's third).
  await page.locator('#trip-section-2 ~ .journal-gallery-shell .content').nth(7).click();
  for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next media', exact: true }).click();
  await expect(page.locator('.lightbox__context')).toContainText('7 of 7');
  await armBack(page);
  await page.getByRole('button', { name: 'Back to the route' }).click();
  await backLanded(page);
  const route = await page.locator('#trip-section-2 ~ .guangzhou-day__route').evaluate(r => { const b = r.getBoundingClientRect(); return { top: b.top, bottom: b.bottom }; });
  expect(route.bottom).toBeGreaterThan(0);
  expect(route.top).toBeLessThan(844);
  await context.close();
});
