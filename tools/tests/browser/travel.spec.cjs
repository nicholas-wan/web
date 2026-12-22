const { test, expect } = require('@playwright/test');
const audit = require('./geometry.cjs');

// Each geometry check has its own page and viewport. The config's fullyParallel
// spreads the long trip sweeps across workers, so this file sets no mode itself.

async function settled(page) {
  await expect(page.locator('.travel-map__canvas')).toHaveAttribute('data-map-detail', /^(region|area|stop)$/);
  // Covers the map's fly-to, fade and debounced label measurement: wait until the
  // map has stopped interacting and no label, list entry or card has moved or
  // faded for 200 ms, instead of a fixed 700 ms. 200 ms is enough because the
  // suite runs with reduced motion (22 Dec 2026): travel-map.js then lands a
  // fly-to, hides the card and closes the overlay at once, so its 520 ms glide
  // and its 180 and 220 ms timers never start, and the 560 ms wait before a
  // trip's first card drops to 0. What is left is the 120 ms render settle,
  // which holds is-map-interacting and so cannot pass for quiet, then the 90 ms
  // label debounce plus a frame, then label fades of 150 ms that change on
  // every frame. The longest gap with work still pending is therefore about
  // 110 ms. It was 400 ms to cover the 220 ms close, which these tests never
  // run. Raise the window again if a test here turns reduced motion off.
  // Gives up after 10 s, naming what still moved.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const viewport = document.querySelector('.travel-map__viewport');
    if (!viewport) { reject(new Error('settled(): the page has no .travel-map__viewport')); return; }
    const snapshot = () => [viewport.classList.contains('is-map-interacting') ? 'map viewport still has is-map-interacting' : '', ...[...document.querySelectorAll('.travel-map__detail-label, .travel-map__place, .travel-map__label-list a, [data-map-detail-card]')].map(el => {
      const box = el.getBoundingClientRect();
      return `${el.className} "${(el.textContent || '').trim().slice(0, 40)}" ${box.left} ${box.top} ${box.width} ${box.height} ${getComputedStyle(el).opacity} ${el.hidden}`;
    })];
    const start = performance.now();
    let last = snapshot(), since = start, changed = 'nothing';
    const tick = () => {
      const now = performance.now(), current = snapshot();
      if (current.join('|') !== last.join('|')) {
        const index = current.findIndex((entry, i) => entry !== last[i]);
        changed = current[0] || (index < 0 ? `the number of map elements (${last.length - 1} to ${current.length - 1})` : `${last[index] || '(none)'} -> ${current[index]}`);
        last = current; since = now;
      }
      if (!current[0] && now - since >= 200) resolve();
      else if (now - start >= 10000) reject(new Error(`settled(): the map did not stay still for 200 ms within 10 s; last change: ${current[0] || changed}`));
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  expect((await page.evaluate(audit)).errors).toEqual([]);
}

// Each viewport's trip sweep runs as two tests, alternate trips in each (26 Nov
// 2026): one sweep took about 38 s and was the longest single test, so it set
// the length of a run (and of a CI shard) on its own.
for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1280, 900]]) for (const half of [0, 1]) {
  test(`travel geometry at ${width}x${height}, trips ${half ? 'second' : 'first'} half`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/travel');
    await page.evaluate(() => document.fonts.ready);
    const grid = page.locator(width<=736?'.mobile-journal-list':'.journal-chronology');
    await grid.scrollIntoViewIfNeeded();
    if(width>736) await expect(grid.locator('.chronology-trip')).toHaveCount(10);
    else await expect(grid.locator('.mobile-journal-row')).toHaveCount(10);
    expect(await page.locator('.travel-card').count()).toBe(10);
    if (width <= 600 && !half) {
      const card = page.locator('.mobile-journal-card').first();
      await expect(card.locator('.actions')).toBeHidden();
      const target = await card.locator('.mobile-journal-read').getAttribute('href');
      await card.locator('.mobile-journal-read').click();
      await expect(page).toHaveURL(new RegExp(target + '$'));
      await page.goBack();
    }
    if (width <= 520) await page.getByRole('button', { name: 'Open the interactive travel atlas', exact: true }).click();
    else await page.locator('.travel-map__viewport').scrollIntoViewIfNeeded();
    await settled(page);
    const picker = page.getByRole('combobox', { name: 'Explore a trip', exact: true });
    const trips = (await picker.locator('option').evaluateAll(options => options.map(o => o.value))).filter((_, i) => i % 2 === half);
    for (const trip of trips) {
      await picker.selectOption(trip);
      await settled(page);
      if (trip) {
        // Verify the whole itinerary before deliberately zooming into part of it.
        const stops = page.locator('.travel-map__detail--stop.is-trip-active');
        const count = await stops.count();
        expect(count).toBeGreaterThan(0);
        expect((await page.evaluate(audit)).labels).toBe(count);
        await expect(stops.locator('.travel-map__detail-number')).toHaveCount(count);
        expect(await stops.evaluateAll(links => {
          const bounds = document.querySelector('.travel-map__viewport').getBoundingClientRect();
          return links.filter(link => {
            const dot = link.querySelector('.travel-map__detail-dot').getBoundingClientRect();
            return dot.left < bounds.left || dot.top < bounds.top ||
              dot.right > bounds.right || dot.bottom > bounds.bottom;
          }).map(link => link.textContent);
        })).toEqual([]);
      }
      const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
      // A tightly clustered trip may already fit at the maximum zoom.
      if (await zoomIn.isEnabled()) await zoomIn.click();
      await settled(page);
      const stop = page.locator('.travel-map__detail.is-trip-active:not(.is-label-offscreen) .travel-map__detail-label, .travel-map__label-list:not([hidden]) a').filter({ visible: true }).first();
      if (trip && await stop.count()) {
        // Keyboard activation also covers destination accessibility.
        await stop.locator('..').press('Enter');
        await expect(page.locator('[data-map-detail-card]')).toBeVisible();
        await settled(page);
        await page.getByRole('button', { name: 'Close place details', exact: true }).click();
        await settled(page);
      }
      await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
      await settled(page);
    }
    if (width <= 520 && half) {
      await page.getByRole('button', { name: 'Close map', exact: true }).click();
      await page.getByRole('button', { name: 'Open the interactive travel atlas', exact: true }).click();
      await settled(page);
      await page.setViewportSize({ width: height, height: width });
      await settled(page);
    }
  });
}

test('crowded labels retain every destination in a scrollable list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel');
  await page.getByRole('button', { name: 'Open the interactive travel atlas', exact: true }).click();
  // Simulate much larger destination text: the local placement search cannot fit it.
  await page.addStyleTag({ content: '.travel-map__detail-label { font-size: 80px !important; }' });
  await page.locator('#travel-map-trip').selectOption('germany');
  await settled(page);
  const list = page.locator('.travel-map__label-list');
  await expect(list).toBeVisible();
  await expect(list.locator('a')).toHaveCount(8);
  await list.locator('a').last().click();
  await expect(page.locator('[data-map-detail-card]')).toBeVisible();
  await settled(page);
});

// The opening view used to skip collision layout entirely: Chengdu hid Korea.
for (const width of [600, 768, 1024, 1280, 1920]) {
  test(`opening atlas keeps every region label clear at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/travel');
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Reset map view', exact: true }).click();
    await settled(page);
    expect((await page.evaluate(audit)).labels).toBe(12);
    await expect(page.locator('.travel-map__marker--guangzhou .travel-map__place')).toHaveText('Guangzhou');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Reset map view', exact: true }).click();
    await settled(page);
    expect((await page.evaluate(audit)).labels).toBe(12);
  });
}

test('phone opens with regions and restores the selected route after reading a stop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/travel');
  await page.getByRole('button', { name: 'Open the interactive travel atlas' }).click();
  const canvas = page.locator('.travel-map__canvas');
  await expect(canvas).toHaveAttribute('data-map-detail', 'region');
  await settled(page);
  const picker = page.locator('#travel-map-trip');
  await picker.selectOption('germany');
  await settled(page);
  const route = await canvas.getAttribute('style');
  const stops = page.locator('.travel-map__detail--stop.is-trip-active');
  await stops.first().locator('.travel-map__detail-label').click();
  await settled(page);
  await expect(page.locator('[data-map-detail-title]')).toHaveText('Kalkar');
  expect((await page.evaluate(audit)).labels).toBe(8);
  await page.getByRole('button', { name: 'Next stop' }).click();
  await expect(page.locator('[data-map-detail-link]')).toHaveAttribute('href', 'travel_2024_germany#trip-section-2');
  await page.getByRole('button', { name: 'Close place details' }).click();
  await settled(page);
  await expect(picker).toHaveValue('germany');
  await expect(canvas).toHaveAttribute('style', route);
  expect((await page.evaluate(audit)).labels).toBe(8);
  await page.getByRole('button', { name: 'Reset map view' }).click();
  await expect(canvas).toHaveAttribute('data-map-detail', 'region');
  await expect(picker).toHaveValue('');
});
