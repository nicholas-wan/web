const { test, expect } = require('./fixtures.cjs');

// The trip-at-a-glance checks for all journals share the 390px visit in journal-covers.spec.cjs.
test('Chengdu notes what we paid on Klook: one-attraction tickets inline on their stop, the 2-day tour once on Day 5', async ({ page }) => {
  await page.goto('/travel_2026_chengdu_zhangjiajie');
  const tours = page.locator('.travel-route__tour');
  await expect(tours).toHaveCount(1);
  // Owner, 18 Nov 2026: a Klook booking for one attraction replaces its online price, inline with the mark.
  const klookPrices = page.locator('.travel-route__price:has(> .travel-route__klook)');
  await expect(klookPrices).toHaveText(['S$13', 'S$60 with feeding', 'S$12 night']);
  await expect(page.locator('#trip-section-2 ~ .guangzhou-day__route .travel-route__total')).toHaveText('About S$73 a person · what we paid on Klook');
  // The tour covers Days 5 and 6, so it is written once, on Day 5, or readers would add it twice.
  const tour = page.locator('#trip-section-5 ~ .guangzhou-day__route .travel-route__tour');
  await expect(tour).toHaveText('Klook tour, Days 5–6, with tickets: S$207 a person');
  await expect(tour.locator('.travel-route__klook')).toBeVisible();
  expect(await tour.evaluate(el => el.previousElementSibling.className)).toBe('travel-route__total');
  await expect(page.locator('#trip-section-6 ~ .guangzhou-day__route .travel-route__tour')).toHaveCount(0);
});

test('a small phone keeps trip facts and route labels at the text floor', async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto('/travel_2017_seoul');
  const sizes = await page.evaluate(() => {
    const stop = document.querySelector('.guangzhou-route__stop');
    return [getComputedStyle(document.querySelector('.travel-journal__stat')),
      getComputedStyle(stop.querySelector('span')), getComputedStyle(stop, '::before')].map(s => parseFloat(s.fontSize));
  });
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
});
