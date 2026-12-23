const { test, expect } = require('./fixtures.cjs');
const audit = require('./geometry.cjs');

// Each viewport's geometry check has its own page. The config's fullyParallel
// spreads the trip sweeps across workers, so this file sets no mode itself.

// Every test here runs on Playwright's fake clock (23 Dec 2026). Time still
// flows as usual; settled() only jumps the map's own waits, which made up most
// of this file's run time: about 600 ms for each of some 300 settles.
test.beforeEach(async ({ page }) => { await page.clock.install(); });

// Runs in the page. Resolves to { pending } while the map still has work, or to
// { audit } with the geometry audit of the settled map.
const settledAudit = `(async () => {
  const map = document.querySelector('.travel-map');
  const viewport = map && map.querySelector('.travel-map__viewport');
  if (!viewport) throw new Error('settled(): the page has no .travel-map__viewport');
  const canvas = map.querySelector('.travel-map__canvas');
  // The clock fakes requestAnimationFrame, so an IntersectionObserver marks a real frame.
  const frame = () => new Promise(resolve => {
    const observer = new IntersectionObserver(() => { observer.disconnect(); resolve(); });
    observer.observe(map);
  });
  const fades = () => map.getAnimations({ subtree: true }).filter(a => a instanceof CSSTransition && a.playState !== 'finished');
  const busy = () => !/^(region|area|stop)$/.test(canvas.getAttribute('data-map-detail')) ? 'the map has not started (the canvas has no data-map-detail)'
    : viewport.classList.contains('is-map-interacting') ? 'the map viewport still has is-map-interacting'
    : canvas.hasAttribute('data-map-idle') ? '' : 'view or label work is still queued (the canvas has no data-map-idle)';
  for (let pass = 0; pass < 2; pass++) {
    if (!busy()) fades().forEach(fade => fade.finish());
    await frame();
    if (busy()) return { pending: busy() };
    if (!fades().length) return { audit: (${audit})() };
  }
  return { pending: fades().length + ' transitions started again after they were ended' };
})()`;

// Waits until the map is idle, checks the audit found no geometry error and returns the audit.
async function settled(page) {
  // travel-map.js puts data-map-idle on the canvas once no view or label work is
  // queued, and takes it off as soon as any is (its busy()). Wait for that stamp,
  // not for a quiet window. Each pass:
  // 1. Jumps the clock past the frame that applies a view, the 120 ms render
  //    settle and the 90 ms label debounce with its frame (242 ms in all).
  // 2. Ends the label and card fades, which run in real time (150 to 200 ms)
  //    whatever the clock says.
  // 3. Waits for a real frame, so a ResizeObserver or resize event the browser
  //    still owes the map can queue more work, and checks the stamp after it.
  // The suite runs with reduced motion, so the map lands a fly-to and closes a
  // card or the overlay at once. With motion on, the stamp also waits for the
  // 520 ms glide and the 180 and 220 ms closes; the passes repeat until then.
  // Gives up after 10 s, naming what is still pending.
  const start = Date.now();
  for (;;) {
    await page.clock.runFor(300);
    const result = await page.evaluate(settledAudit);
    if (result.audit) {
      expect(result.audit.errors).toEqual([]);
      return result.audit;
    }
    if (Date.now() - start >= 10000) throw new Error(`settled(): the map was still busy after 10 s: ${result.pending}`);
  }
}

// One sweep of every trip per viewport again (23 Dec 2026). From 26 Nov 2026 each
// ran as two tests, alternate trips in each, because one sweep took about 38 s
// and set the length of a run on its own. With settled() on the idle stamp a
// whole sweep takes a few seconds, so the second page load cost more than it saved.
for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1280, 900]]) {
  test(`travel geometry at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/travel');
    await page.evaluate(() => document.fonts.ready);
    const grid = page.locator(width<=736?'.mobile-journal-list':'.journal-chronology');
    await grid.scrollIntoViewIfNeeded();
    if(width>736) await expect(grid.locator('.chronology-trip')).toHaveCount(10);
    else await expect(grid.locator('.mobile-journal-row')).toHaveCount(10);
    expect(await page.locator('.travel-card').count()).toBe(10);
    if (width <= 600) {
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
    const trips = await picker.locator('option').evaluateAll(options => options.map(o => o.value));
    // A missing option used to silently remove that itinerary from the sweep.
    const markers = await page.locator('.travel-map__marker[data-map-trip]').evaluateAll(es => es.map(e => e.dataset.mapTrip));
    expect(new Set(markers).size).toBe(10);
    expect([...trips].sort()).toEqual(['', ...new Set(markers)].sort());
    for (const trip of trips) {
      await picker.selectOption(trip);
      const fitted = await settled(page);
      if (trip) {
        // Verify the whole itinerary before deliberately zooming into part of it.
        // One reading of the settled map gives the stops, their numbers and any dot outside the view.
        const stops = await page.locator('.travel-map__detail--stop.is-trip-active').evaluateAll(links => {
          const bounds = document.querySelector('.travel-map__viewport').getBoundingClientRect();
          return {
            count: links.length,
            trips: [...new Set(links.map(link => link.dataset.mapTrip))],
            numbers: links.reduce((sum, link) => sum + link.querySelectorAll('.travel-map__detail-number').length, 0),
            outside: links.filter(link => {
              const dot = link.querySelector('.travel-map__detail-dot').getBoundingClientRect();
              return dot.left < bounds.left || dot.top < bounds.top ||
                dot.right > bounds.right || dot.bottom > bounds.bottom;
            }).map(link => link.textContent)
          };
        });
        expect(stops.count).toBeGreaterThan(0);
        expect(stops.trips).toEqual([trip]);
        expect(fitted.labels).toBe(stops.count);
        expect(stops.numbers).toBe(stops.count);
        expect(stops.outside).toEqual([]);
      }
      const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
      // A tightly clustered trip may already fit at the maximum zoom.
      if (await zoomIn.isEnabled()) {
        await zoomIn.click();
        await settled(page);
      }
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
    if (width <= 520) {
      await page.getByRole('button', { name: 'Close map', exact: true }).click();
      await page.getByRole('button', { name: 'Open the interactive travel atlas', exact: true }).click();
      await settled(page);
      await page.setViewportSize({ width: height, height: width });
      await page.waitForFunction(width => innerWidth === width, height);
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
// One page takes the five widths in turn (23 Dec 2026; each had its own page
// load before). Every check here follows a press of Reset map view, which lays
// the opening view out afresh for the window as it then is, so only the first
// width needs the load. The sweeps above cover the atlas as it first loads.
test('opening atlas keeps every region label clear at 600, 768, 1024, 1280 and 1920px', async ({ page }) => {
  for (const width of [600, 768, 1024, 1280, 1920]) await test.step(`${width}px`, async () => {
    await page.setViewportSize({ width, height: 1000 });
    if (width === 600) {
      await page.goto('/travel');
      await page.evaluate(() => document.fonts.ready);
    } else await page.waitForFunction(width => innerWidth === width, width);
    await page.getByRole('button', { name: 'Reset map view', exact: true }).click();
    expect((await settled(page)).labels).toBe(12);
    await expect(page.locator('.travel-map__marker--guangzhou .travel-map__place')).toHaveText('Guangzhou');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Reset map view', exact: true }).click();
    expect((await settled(page)).labels).toBe(12);
  });
});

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
  const reading = await settled(page);
  await expect(page.locator('[data-map-detail-title]')).toHaveText('Kalkar');
  expect(reading.labels).toBe(8);
  await page.getByRole('button', { name: 'Next stop' }).click();
  await expect(page.locator('[data-map-detail-link]')).toHaveAttribute('href', 'travel_2024_germany#trip-section-2');
  await page.getByRole('button', { name: 'Close place details' }).click();
  const restored = await settled(page);
  await expect(picker).toHaveValue('germany');
  await expect(canvas).toHaveAttribute('style', route);
  expect(restored.labels).toBe(8);
  await page.getByRole('button', { name: 'Reset map view' }).click();
  await expect(canvas).toHaveAttribute('data-map-detail', 'region');
  await expect(picker).toHaveValue('');
});
