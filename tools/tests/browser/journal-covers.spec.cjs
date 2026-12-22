const { test, expect } = require('@playwright/test');
const journals = require('../../../journals/manifest.json');
const rgb = hex => 'rgb(' + hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(', ') + ')';

// The chapter remains the fallback when a scene opens its exact photo.
const fuji = '#photo=2025_japan/day14_hakone/fuji2';
const scenes = {
  travel_2017_seoul: [3, 'Soyanggang'],
  travel_2019_siliconvalley: [3, 'Monterey'],
  travel_2022_europe: [7, 'Lucerne'],
  travel_2023_perth: [3, 'Rottnest Island'],
  travel_2023_usacanada: [9, 'Niagara Falls'],
  travel_2024_australia: [3, 'Great Ocean Road'],
  travel_2024_germany: [3, 'Kleve'],
  travel_2025_japan: [5, 'Tokyo'],
  travel_2026_chengdu_zhangjiajie: [5, 'Wulingyuan'],
  travel_2026_guangzhou: [5, 'Canton Tower']
};

// The content column loses its outer gutters below 481px. Check the
// narrowest inset layout as well as the switch to a panoramic cover.
// One load a journal, resized through every width (23 Dec 2026): each width
// loaded all ten journals afresh, sixty loads for assertions that a resize
// reaches just as well. Each width starts as a new visit does: at the top, with
// no fragment, and the pointer off the cover. Checks that only read the page
// are asked for together, so a width costs a few round trips, not twenty.
const widths = [320, 360, 390, 481, 841, 1366];
for (const [slug, [id, chapter]] of Object.entries(scenes)) {
  test(`the ${slug} cover stays legible and reaches its chapter at every width`, async ({ page }) => {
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
  await page.route('**/*-phone-*.avif', route => route.abort());
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const slug of ['travel_2023_perth', 'travel_2024_germany', 'travel_2025_japan']) {
      await page.goto('/' + slug);
      const image = page.locator('.travel-journal__hero picture img').first();
      await expect.poll(() => image.evaluate(i => i.complete && i.naturalWidth > 0 && i.currentSrc)).toMatch(
        slug === 'travel_2025_japan' && width === 390 ? /-phone-\d+\.webp$/ : /\.(webp|jpg)$/);
    }
  }
});
