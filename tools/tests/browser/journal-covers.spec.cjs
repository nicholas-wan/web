const { test, expect } = require('./fixtures.cjs');
const journals = require('../../../journals/manifest.json');
const rgb = hex => 'rgb(' + hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(', ') + ')';

// The chapter remains the fallback when a scene opens its exact photo.
const fuji = '#photo=2025_japan/day14_hakone/fuji2';
// Chapter, name, trip facts and number of stops with photos.
const scenes = {
  travel_2017_seoul: [3, 'Soyanggang', '9 days · 7 stops · 11 photos', 7],
  travel_2019_siliconvalley: [3, 'Monterey', '9 months · 62 photos', 0],
  travel_2022_europe: [7, 'Lucerne', '11 days · 34 stops · 89 photos', 26],
  travel_2023_perth: [3, 'Rottnest Island', '11 days · 32 stops · 120 photos', 29],
  travel_2023_usacanada: [9, 'Niagara Falls', '19 days · 60 stops · 250 photos', 54],
  travel_2024_australia: [3, 'Great Ocean Road', '13 days · 40 stops · 86 photos', 30],
  travel_2024_germany: [3, 'Kleve', '23 days · 53 photos', 0],
  travel_2025_japan: [5, 'Tokyo', '17 days · 53 stops · 113 photos', 26],
  travel_2026_chengdu_zhangjiajie: [5, 'Wulingyuan', '7 days · 20 stops · 55 photos', 18],
  travel_2026_guangzhou: [5, 'Canton Tower', '6 days · 21 stops · 55 photos', 15]
};

// Read-only checks share the cover visit, so a change to one journal no
// longer loads the other nine. Stats are measured at the same 390px width.
// Check route ownership before opening the scene link on desktop.
async function checkTripStats(page, slug, line) {
  const stats = page.locator('.travel-journal__stats');
  await expect(stats).toHaveText(line);
  await expect(stats).toBeVisible();
  const { banner, row } = await stats.evaluate(node => ({
    banner: document.querySelector('.journal-banner').getBoundingClientRect(),
    row: node.getBoundingClientRect()
  }));
  // The fade can extend below the photograph to accommodate a longer introduction.
  expect(row.top).toBeGreaterThanOrEqual(banner.bottom - 1);
  expect(row.height).toBeLessThan(48);
  if (slug === 'travel_2026_chengdu_zhangjiajie') {
    await expect(stats.locator('b')).toHaveText(['7', '20', '55']);
    await expect(stats).not.toContainText(/[¥$]/);
    expect(banner.top).toBeLessThan(100);
    expect(row.top).toBeGreaterThan(banner.bottom);
    const date = await page.locator('.guangzhou-day__date').first().boundingBox();
    expect(date.y).toBeGreaterThan(row.bottom);
  }
}

async function checkRoutes(page, slug, count) {
  await expect(page.locator('.has-photos')).toHaveCount(count);
  if (slug === 'travel_2023_perth') {
    // Perth titles every Day 3 photo "Rottnest Island" and names the bay in the text, so the bay wins.
    const day3 = page.locator('#main h2[id^="trip-section-"]', { hasText: 'Day 3' }).first().locator('..');
    await expect(day3.locator('.has-photos', { hasText: 'Porpoise Bay' })).toHaveAttribute('aria-label', 'Open the place card for Porpoise Bay (4 photos)');
    await expect(day3.locator('.has-photos', { hasText: 'Rottnest Island' }).first()).toHaveAttribute('aria-label', 'Open the place card for Rottnest Island (5 photos)');
  }
  if (slug === 'travel_2022_europe') {
    // Accents fold: "Cologne // Hohenzollernbrücke".
    const day5 = page.locator('#main h2[id^="trip-section-"]', { hasText: 'Day 5' }).first().locator('..');
    await expect(day5.locator('.has-photos', { hasText: 'Hohenzollernbrücke' })).toHaveCount(1);
  }
  // These read-only place filter checks formerly opened four journals for
  // every one of their edits. Confirm the gallery ran before checking absence.
  if (!count) {
    await expect(page.locator('.journal-gallery-shell').first()).toBeAttached();
    await expect(page.locator('.journal-place-filter')).toHaveCount(0);
  }
  if (slug === 'travel_2025_japan') {
    await expect(page.locator('.travel-route-summary').first()).toContainText('Hiroshima Castle');
    const hiroshima = page.locator('section', { has: page.locator('h2', { hasText: 'Hiroshima' }) }).locator('.journal-place-filter button');
    await expect(hiroshima.first()).toHaveText(/^All\s*\d+$/);
    await expect(hiroshima.nth(1)).toHaveText(/^Atomic Bomb Dome\s*1$/);
  }
  if (slug === 'travel_2026_chengdu_zhangjiajie') {
    await expect(page.locator('.travel-route-summary').nth(2)).toHaveText('Chengdu IFS → Taikoo Li');
    await expect(page.locator('#trip-section-1 ~ .journal-gallery-shell')).toHaveCount(1);
    await expect(page.locator('#trip-section-1 ~ .journal-gallery-shell .journal-place-filter')).toHaveCount(0);
    await expect(page.locator('#trip-section-6 ~ .journal-gallery-shell .journal-place-filter')).toHaveCount(1);
  }
}

// The content column loses its outer gutters below 481px. Check the
// narrowest inset layout as well as the switch to a panoramic cover.
// One load a journal, resized through every width (23 Dec 2026): each width
// loaded all ten journals afresh, sixty loads for assertions that a resize
// reaches just as well. Each width starts as a new visit does: at the top, with
// no fragment, and the pointer off the cover. Checks that only read the page
// are asked for together, so a width costs a few round trips, not twenty.
const widths = [320, 360, 390, 481, 841, 1366];
for (const [slug, [id, chapter, stats, photoStops]] of Object.entries(scenes)) {
  test(`the ${slug} cover, trip facts, route photos and chapter link`, async ({ page }) => {
    await page.setViewportSize({ width: widths[0], height: 844 });
    await page.goto('/' + slug);
    const cover = page.locator('.travel-journal__hero');
    const link = cover.locator('.story-scene');
    const target = '#trip-section-' + id;
    const isJapan = slug === 'travel_2025_japan';
    const { theme } = journals.find(entry => entry.slug === slug);
    const shortIntro = await cover.locator('.intro-short').count();
    const heading = page.locator(target);
    for (const width of widths) {
      await test.step(width + 'px', async () => {
        await page.mouse.move(0, 0);
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => {
          history.replaceState(history.state, '', location.pathname);
          window.scrollTo(0, 0);
        });
        const measured = cover.evaluate(async el => {
          await Promise.all([el.querySelector('img.journal-banner').decode(), document.fonts.ready]);
          const bounds = sel => el.querySelector(sel).getBoundingClientRect();
          const lede = el.querySelector('.travel-journal__lede');
          const lines = lede ? Math.round(lede.offsetHeight / parseFloat(getComputedStyle(lede).lineHeight)) : 0;
          const photo = bounds('.travel-journal__hero-image');
          const scene = bounds('.story-scene');
          const sketch = bounds('.journal-sketch');
          const title = bounds('.travel-journal__title');
          const point = document.elementFromPoint(scene.left + scene.width / 2, scene.top + scene.height / 2);
          const intro = Array.from(el.querySelectorAll('.journal-intro > *'), node => node.getBoundingClientRect());
          const smallestLabel = Math.min(...Array.from(el.querySelectorAll('.journal-intro__eyebrow, .date'),
            node => parseFloat(getComputedStyle(node).fontSize)));
          return {
            scrollY: window.scrollY,
            hit: !!point?.closest('.story-scene'),
            sketchFits: sketch.width > 0 && (sketch.right <= title.left || sketch.left >= title.right + 4 || sketch.bottom <= title.top),
            date: el.querySelector('.date').textContent,
            smallestLabel,
            left: photo.left, right: photo.right, lines,
            gap: bounds('.travel-journal__stats').top - photo.bottom,
            inside: [...intro, scene].every(r => r.left >= 0 && r.right <= innerWidth && r.top >= photo.top && r.bottom <= photo.bottom),
            overlaps: intro.some(r => r.right > scene.left && r.left < scene.right && r.bottom > scene.top && r.top < scene.bottom)
          };
        });
        const [layout] = await Promise.all([
          measured,
          expect(link).toHaveAttribute('href', isJapan ? fuji : target),
          expect(link).toHaveAccessibleName(/^See /),
          expect(heading).toContainText(chapter),
          shortIntro && expect(cover.locator('.intro-short')).toBeVisible({ visible: width <= 736 }),
          shortIntro && expect(cover.locator('.intro-full')).toBeVisible({ visible: width > 736 }),
          expect(page.locator('.travel-section-nav a.is-active').first()).toHaveCSS('background-color', rgb(theme.accent)),
          expect(page.locator('.read-progress__fill')).toHaveCSS('background-color', rgb(theme.accent))
        ]);
        expect(layout.scrollY).toBe(0);
        expect(Math.abs(layout.left)).toBeLessThan(1);
        expect(Math.abs(layout.right - width)).toBeLessThan(1);
        expect(layout.gap).toBeGreaterThanOrEqual(-1);
        expect(layout.gap).toBeLessThan(36);
        expect(layout.inside).toBe(true);
        expect(layout.hit).toBe(true);
        expect(layout.sketchFits).toBe(true);
        expect(layout.date).toMatch(/^(?:\d{1,2}(?: [A-Z][a-z]{2})?|[A-Z][a-z]{2})(?: \d{4})? – (?:\d{1,2} )?[A-Z][a-z]{2} \d{4}$/);
        if (width <= 736) {
          expect(layout.smallestLabel).toBeGreaterThanOrEqual(12);
          expect(layout.lines).toBeLessThanOrEqual(width < 360 ? 2 : 1);
        }
        expect(layout.overlaps).toBe(false);
        if (width === 390) await test.step('trip facts below the banner', () => checkTripStats(page, slug, stats));
        if (width === 1366) await test.step('route photos and summaries', () => checkRoutes(page, slug, photoStops));
        if (width > 840) await link.hover();
        const lightLink = width <= 840 && theme.tone === 'light';
        await expect(link).toHaveCSS('color', rgb(lightLink ? theme.accent : theme.ink));
        await link.click();
        if (isJapan) {
          const photo = page.locator('img.lightbox__image');
          await expect(photo).toBeVisible();
          await expect(photo).toHaveAttribute('src', /day14_hakone\/fuji2(?:-\d+)?\./);
          await page.locator('.lightbox__close').click();
          await expect(page.locator('.lightbox')).toBeHidden();
          await link.click();
          await expect(photo).toBeVisible();
          await expect(photo).toHaveAttribute('src', /day14_hakone\/fuji2(?:-\d+)?\./);
          // Closed again, so the next width starts from the cover.
          await page.locator('.lightbox__close').click();
          await expect(page.locator('.lightbox')).toBeHidden();
          return;
        }
        await Promise.all([
          expect(heading).toBeInViewport(),
          expect.poll(() => heading.evaluate(h => {
            const nav = document.querySelector('.travel-section-nav');
            return h.getBoundingClientRect().top - nav.getBoundingClientRect().bottom;
          })).toBeGreaterThanOrEqual(-1)
        ]);
      });
    }
  });
}

test.describe('Phone chapter picker', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the last chapter stays tappable over photos and gallery controls', async ({ page }) => {
    for (const slug of ['travel_2019_siliconvalley', 'travel_2024_australia', 'travel_2024_germany']) {
      await page.goto('/' + slug);
      await page.evaluate(() => document.fonts.ready);
      const picker = page.locator('.chapter-picker');
      await picker.locator('summary').tap();
      const last = picker.locator('a').last();
      const target = await last.getAttribute('href');
      await picker.locator('ul').evaluate(list => { list.scrollTop = list.scrollHeight; });
      await last.tap();
      await expect(picker).not.toHaveAttribute('open', '');
      await expect(page.locator(target)).toBeInViewport();
    }
  });
});

test('a slow gallery script keeps the next desktop chapter out of the opening download', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  await page.route('**/gallery.js*', async route => { await gate; await route.continue(); });
  const hits = [];
  page.on('request', req => { if (req.url().includes('panda-in-bamboo')) hits.push(req.url()); });
  const next = page.locator('.brick img[data-lead][src*="panda-in-bamboo"]');
  const first = page.locator('.brick img[src*="blue-tears-bridge"]').first();
  try {
    await page.goto('/travel_2026_chengdu_zhangjiajie', { waitUntil: 'commit' });
    // main.js releases the near wrapper. The preparing-photos class still
    // reserves the image itself until the parser reaches DOMContentLoaded.
    await expect(next.locator('..')).toHaveClass(/awaiting-photo/);
    await expect(first.locator('..')).not.toHaveClass(/awaiting-photo/);
    await expect(next.locator('..')).toHaveClass(/awaiting-photo/);
    expect(hits).toEqual([]);
  } finally {
    resume();
  }
  await page.waitForLoadState();
  await expect.poll(() => first.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(next.locator('..')).toHaveClass(/awaiting-photo/);
  await next.locator('..').scrollIntoViewIfNeeded();
  await expect.poll(() => next.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
});

test('Japan retains the Tokyo chapter link without the photo viewer', async ({ page }) => {
  await page.route('**/gallery.js*', route => route.abort());
  await page.goto('/travel_2025_japan');
  const link = page.locator('.story-scene');
  await expect(link).toHaveAttribute('href', '#trip-section-5');
  await link.click();
  await expect(page.locator('#trip-section-5')).toBeInViewport();
});

test('an AVIF load error preserves the journal banner and its phone crop', async ({ page }) => {
  const blocked = [];
  await page.route('**/*-phone-*.avif', route => {
    blocked.push(route.request().url());
    return route.abort();
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const slug of ['travel_2023_perth', 'travel_2024_germany', 'travel_2025_japan']) {
      // Japan offers AVIF only on phones. site-smoke checks its desktop JPEG.
      if (width > 736 && slug === 'travel_2025_japan') continue;
      blocked.length = 0;
      await page.goto('/' + slug);
      expect(blocked.some(url => url.includes('/' + slug.slice('travel_'.length) + '/')), slug + ' at ' + width + 'px should request AVIF').toBe(true);
      const image = page.locator('.travel-journal__hero picture img').first();
      await expect.poll(() => image.evaluate(i => i.complete && i.naturalWidth > 0 && i.currentSrc)).toMatch(
        slug === 'travel_2025_japan' && width === 390 ? /-phone-\d+\.webp$/ : /\.(webp|jpg)$/);
    }
  }
});
