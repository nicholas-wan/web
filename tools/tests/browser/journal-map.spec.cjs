const { test, expect } = require('./fixtures.cjs');

// The pinned journal map (assets/js/journal-map.js; docs/contracts/journals.md,
// "Pinned map"). The shared config stores "journal-map-hidden" so every other
// spec keeps the plain layout; here the map shows, as it does for a new reader.
test.use({ storageState: { cookies: [], origins: [] } });

const PAGE = '/travel_2026_chengdu_zhangjiajie';
// The tile host is never reached from a test: a style with one background
// layer is enough for the map to load and for the route layers to sit on.
const STYLE = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }] };

async function open(page, { width = 1440, height = 800, tiles = 'ok', hash = '', path = PAGE } = {}) {
  const asked = [];
  page.on('request', request => asked.push(request.url()));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    if (tiles === 'ok' && /tiles\.openfreemap\.org\/styles\//.test(route.request().url())) return route.fulfill({ json: STYLE });
    return route.abort();
  });
  await page.setViewportSize({ width, height });
  await page.goto(path + hash);
  return asked;
}
const ready = page => page.waitForFunction(() => document.documentElement.classList.contains('is-journal-map-ready'));
const toDay = (page, n) => page.evaluate(n => {
  const heading = document.getElementById('trip-section-' + n);
  window.scrollTo(0, heading.getBoundingClientRect().top + window.scrollY - 110);
}, n);

test('at 1280px the map follows the day, restores the whole trip and remembers Hide map', async ({ page }) => {
  const asked = await open(page, { width: 1280 });
  await ready(page);
  await expect(page.locator('.journal-map__card')).toHaveText('Whole trip');
  await expect(page.locator('.journal-map__area')).toHaveCount(2);
  // Everything the map needs but the tiles comes from this site.
  expect(asked.filter(url => !url.startsWith('http://127.0.0.1') && !/tiles\.openfreemap\.org/.test(url))).toEqual([]);
  const layout = await page.evaluate(() => {
    const story = document.querySelector('.journal-map-days > section').getBoundingClientRect();
    const map = document.querySelector('.journal-map__panel').getBoundingClientRect();
    return { days: document.querySelectorAll('#main > .journal-map-days > section').length, gap: map.left - story.right, right: innerWidth - map.right, overflow: document.documentElement.scrollWidth - innerWidth };
  });
  expect(layout.days).toBe(7);
  expect(layout.gap).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeGreaterThanOrEqual(0);
  expect(layout.overflow).toBeLessThanOrEqual(0);

  await toDay(page, 5);
  await expect(page.locator('.journal-map__card')).toHaveText(/^Day 5 · 6 stops · \d+ km by road$/);
  await expect(page.locator('.travel-section-nav a.is-active')).toHaveAttribute('href', '#trip-section-5');
  // Merged pins may group non-adjacent stops. Match all names to their
  // route numbers so a duplicate and a missing stop cannot cancel out.
  const numbered = await page.locator('.journal-map .map-pin').evaluateAll(pins => pins.flatMap(pin => pin.dataset.names.split('|')));
  const stops = await page.locator('#trip-section-5 ~ .travel-journal__route [data-pin]').evaluateAll(nodes =>
    nodes.map(node => ({ name: node.textContent.trim(), number: node.dataset.pin })));
  expect(stops.map(stop => stop.number)).toEqual(['1', '2', '3', '4', '5', '6']);
  expect(numbered.sort()).toEqual(stops.map(stop => stop.name).sort());
  // The panel stays pinned under the day strip.
  const pinned = await page.evaluate(() => document.querySelector('.journal-map__panel').getBoundingClientRect().top - document.querySelector('.travel-section-nav').getBoundingClientRect().bottom);
  expect(pinned).toBeGreaterThanOrEqual(0);
  expect(pinned).toBeLessThan(40);

  // Scrolling back up to the cover returns to the whole trip.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.journal-map__card')).toHaveText('Whole trip');
  await test.step('Hide map restores the story and skips MapLibre on reload', () => checkHideMap(page, asked));
});

test('pointing at a route stop lights its pin and its leg; a pin with a card opens the place card', async ({ page }) => {
  await open(page);
  await ready(page);
  // The ready flag is set before MapLibre unveils its canvas on first idle.
  // Wait for a visible map before moving the camera or pointing at its pins.
  await expect(page.locator('.journal-map__canvas')).toBeVisible();
  await toDay(page, 2);
  await expect(page.locator('.journal-map__card')).toHaveText(/^Day 2 /);
  const stops = page.locator('#trip-section-2 ~ .travel-journal__route .travel-route__stop');
  const hot = page.locator('.journal-map .map-pin.is-hot');
  await stops.nth(1).hover();
  await expect(hot).toHaveAttribute('data-names', 'Red Panda Forest Park');
  await expect(page.locator('.journal-map__leg')).toBeVisible();
  await expect(page.locator('.journal-map__leg')).toHaveText(/^Stop 1 to 2 · \d+ (k?m) · road$/);
  // Cross the gap to clear the previous highlight before pointing back at the route.
  await page.mouse.move(0, 0);
  await expect(hot).toHaveCount(0);
  const pin = page.locator('.journal-map .map-pin--pick[data-names="Panda Valley"]');
  await pin.hover({ position: { x: 13, y: 13 } });
  await expect(page.locator('#trip-section-2 ~ .travel-journal__route .travel-route__stop.is-map-on')).toHaveCount(1);
  await expect(stops.first()).toHaveClass(/is-map-on/);
  await pin.click();
  await expect(page.locator('.place-card')).toBeVisible();
  await expect(page.locator('.place-card__title')).toHaveText('Panda Valley');
});

async function checkHideMap(page, asked) {
  await toDay(page, 3);
  await expect(page.locator('.travel-section-nav a.is-active')).toHaveAttribute('href', '#trip-section-3');
  const before = await page.evaluate(() => document.getElementById('trip-section-3').getBoundingClientRect().top);
  await page.locator('.journal-map-toggle').click();
  await expect(page.locator('.journal-map-toggle')).toHaveText('Show map');
  await expect(page.locator('.journal-map-days')).toHaveCount(0);
  const days = page.locator('#main > section.travel-journal__day');
  await expect(days).toHaveCount(7);
  expect(await days.evaluateAll(nodes => nodes.filter(node => node.getAttribute('style')).length)).toBe(0);
  await expect(page.locator('[data-pin]')).toHaveCount(0);
  // The reader stays on the heading they were reading.
  await expect.poll(() => page.evaluate(() => document.getElementById('trip-section-3').getBoundingClientRect().top)).toBeCloseTo(before, 0);

  expect(asked.some(url => /maplibre-gl/.test(url))).toBe(true);
  asked.length = 0;
  await page.reload();
  await expect(page.locator('.journal-map-toggle')).toHaveText('Show map');
  expect(asked.some(url => /maplibre-gl/.test(url))).toBe(false);
  await page.locator('.journal-map-toggle').click();
  await ready(page);
  await expect(page.locator('#main > .journal-map-days > section')).toHaveCount(7);
}

for (const width of [390, 1279]) {
  test(`under 1280px there is no map and nothing of it is fetched (${width}px)`, async ({ page }) => {
    const asked = await open(page, { width, height: 844 });
    // travel-nav appends the map script synchronously during load. goto
    // waits for load. Check both the markup and the requests, and establish
    // that we reached a journal that actually supports the map.
    await expect(page.locator('[data-journal-map]')).toHaveCount(1);
    await expect(page.locator('script[src*="journal-map"]')).toHaveCount(0);
    expect(asked.filter(url => /journal-map|maplibre|assets\/data\/maps/.test(url))).toEqual([]);
    await expect(page.locator('.journal-map-toggle, .journal-map-days')).toHaveCount(0);
  });
}

async function expectPlainStory(page) {
  // An absent chip also passes toBeHidden before the loader has run.
  await expect(page.locator('.journal-map-toggle')).toHaveCount(1);
  await expect(page.locator('.journal-map-toggle')).toBeHidden();
  await expect(page.locator('.journal-map-days')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelectorAll('#main > section.travel-journal__day').length)).toBe(7);
  expect(await page.evaluate(() => localStorage.getItem('journal-map-hidden'))).toBeNull();
}

test('a map that cannot load steps aside: the built layout, and no chip', async ({ page }) => {
  const asked = await open(page, { tiles: 'down' });
  await expectPlainStory(page);
  expect(asked.some(url => /tiles\.openfreemap\.org\/styles\//.test(url)), 'the blocked style was requested').toBe(true);
});

test('when WebGL is unavailable the journal immediately restores the story without saving a preference', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.includes('webgl')) {
        window.webglBlocked = true;
        return null;
      }
      return getContext.call(this, type, ...args);
    };
  });
  await open(page);
  await expectPlainStory(page);
  expect(await page.evaluate(() => window.webglBlocked)).toBe(true);
  await expect(page.locator('[data-pin]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// The other mapped journals (17 Dec 2026). Seoul and Australia are in chapters,
// so the card names the chapter; Guangzhou keeps its days inside the article
// and rules them with a border, which the map layout has to carry.
for (const [path, days, second, card] of [
  ['/travel_2017_seoul', 3, 'trip-section-2', /^Nami Island · 2 stops · \d+ km by road$/],
  ['/travel_2024_australia', 10, 'trip-section-3', /^Great Ocean Road · 4 stops · \d+ km by road$/],
  ['/travel_2026_guangzhou', 6, 'trip-section-4', /^Day 4 · 2 stops · 1 km on foot$/],
  // Europe, Perth, USA & Canada and Japan (17 Dec 2026). Japan is in chapters and keeps them inside the article.
  ['/travel_2022_europe', 8, 'trip-section-2', /^Day 2 · 5 stops · \d+ km by road$/],
  ['/travel_2023_perth', 10, 'trip-section-5', /^Day 5 · 4 stops · \d+ km by road$/],
  ['/travel_2023_usacanada', 18, 'trip-section-3', /^Day 3 · 8 stops · \d+ km by road$/],
  ['/travel_2025_japan', 5, 'trip-section-2', /^Osaka & Nara · 11 stops · \d+ km by road$/]
]) {
  test(`the map sits beside the story and names the section on ${path}`, async ({ page }) => {
    const australia = path === '/travel_2024_australia';
    await open(page, { path, height: australia ? 880 : 800 });
    await ready(page);
    const layout = await page.evaluate(() => {
      const story = document.querySelector('.journal-map-days > section').getBoundingClientRect();
      const map = document.querySelector('.journal-map').getBoundingClientRect();
      const heading = document.querySelector('.journal-map-days h2').getBoundingClientRect();
      return { days: document.querySelectorAll('.journal-map-days > section').length, gap: map.left - story.right, right: innerWidth - map.right, inset: heading.left - story.left, overflow: document.documentElement.scrollWidth - innerWidth, borders: [...document.querySelectorAll('.journal-map-days > section')].filter(s => parseFloat(getComputedStyle(s).borderTopWidth)).length, pinned: getComputedStyle(document.querySelector('.journal-map__panel')).position };
    });
    expect(layout).toEqual({ days, gap: 20, right: 16, inset: 24, overflow: 0, borders: 0, pinned: 'sticky' });
    if (australia) await test.step('map pins and filters follow the place named in the caption', () => checkFitzroy(page));
    await page.evaluate(id => { const h = document.getElementById(id); window.scrollTo(0, h.getBoundingClientRect().top + scrollY - 140); }, second);
    await expect(page.locator('.journal-map__card')).toHaveText(card);
    // Hiding the map gives back the page exactly as it was built.
    await page.locator('.journal-map-toggle').click();
    await expect(page.locator('.journal-map-days')).toHaveCount(0);
    const headings = page.locator('#main h2[id^="trip-section-"]');
    await expect(headings).toHaveCount(days);
    expect(await headings.evaluateAll(nodes => nodes.filter(h => h.closest('section').getAttribute('style')).length)).toBe(0);
  });
}

async function checkFitzroy(page) {
  await expect(page.locator('.journal-map__canvas')).toBeVisible();
  await toDay(page, 1);
  const pin = page.locator('.map-pin[data-names="Fitzroy Gardens"]');
  const tab = page.locator('.journal-place-filter__chip').filter({ hasText: 'Fitzroy Gardens' });
  await pin.hover();
  await expect(pin.locator('.map-pin__photo small')).toHaveText('2 photos');
  await expect(tab).toHaveClass(/is-map-on/);
  const photos = page.locator('.brick.is-map-lit');
  await expect(photos.locator('.content-title')).toHaveText(['Melbourne', 'Melbourne']);
  await expect(photos.locator('.content-text')).toHaveText(['Fitzroy Gardens', 'Fitzroy Gardens']);
  await page.mouse.move(0, 0);
  await expect(photos).toHaveCount(0);
  await tab.hover();
  await expect(pin).toHaveClass(/is-hot/);
  await expect(photos).toHaveCount(2);
  // Start with a cold pin so the tab's highlight cannot satisfy the photo check.
  await page.mouse.move(0, 0);
  await expect(pin).not.toHaveClass(/is-hot/);
  await page.locator('.brick').filter({ hasText: 'Fitzroy Gardens' }).first().hover();
  await expect(pin).toHaveClass(/is-hot/);
  await expect(tab).toHaveClass(/is-map-on/);
  await page.mouse.move(0, 0);
}
