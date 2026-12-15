const { test, expect } = require('@playwright/test');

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

for (const width of [320, 360, 390, 841, 1366]) {
  test(`journal covers stay legible and reach their chapters at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const [slug, [id, chapter]] of Object.entries(scenes)) {
      await test.step(slug, async () => {
        await page.goto('/' + slug);
        const cover = page.locator('.travel-journal__hero');
        const link = cover.locator('.story-scene');
        const target = '#trip-section-' + id;
        const isJapan = slug === 'travel_2025_japan';
        await expect(link).toHaveAttribute('href', isJapan ? fuji : target);
        await expect(link).toHaveAccessibleName(/^See /);
        await cover.locator('img.journal-banner').evaluate(async img => {
          await Promise.all([img.decode(), document.fonts.ready]);
        });
        const layout = await cover.evaluate(el => {
          const bounds = sel => el.querySelector(sel).getBoundingClientRect();
          const lede = el.querySelector('.travel-journal__lede');
          const lines = lede ? Math.round(lede.offsetHeight / parseFloat(getComputedStyle(lede).lineHeight)) : 0;
          const photo = bounds('.travel-journal__hero-image');
          const scene = bounds('.story-scene');
          const intro = Array.from(el.querySelectorAll('.journal-intro > *'), node => node.getBoundingClientRect());
          const smallestLabel = Math.min(...Array.from(el.querySelectorAll('.journal-intro__eyebrow, .date'),
            node => parseFloat(getComputedStyle(node).fontSize)));
          return {
            smallestLabel,
            left: photo.left, right: photo.right, lines,
            gap: bounds('.travel-journal__stats').top - photo.bottom,
            inside: [...intro, scene].every(r => r.left >= 0 && r.right <= innerWidth && r.top >= photo.top && r.bottom <= photo.bottom),
            overlaps: intro.some(r => r.right > scene.left && r.left < scene.right && r.bottom > scene.top && r.top < scene.bottom)
          };
        });
        expect(Math.abs(layout.left)).toBeLessThan(1);
        expect(Math.abs(layout.right - width)).toBeLessThan(1);
        expect(layout.gap).toBeGreaterThanOrEqual(-1);
        expect(layout.gap).toBeLessThan(36);
        expect(layout.inside).toBe(true);
        if (width <= 736) {
          expect(layout.smallestLabel).toBeGreaterThanOrEqual(12);
          expect(layout.lines).toBeLessThanOrEqual(width < 360 ? 2 : 1);
        }
        if (await cover.locator('.intro-short').count()) {
          await expect(cover.locator('.intro-short')).toBeVisible({ visible: width <= 736 });
          await expect(cover.locator('.intro-full')).toBeVisible({ visible: width > 736 });
        }
        expect(layout.overlaps).toBe(false);
        if (width > 840) await link.hover();
        await expect(link).toHaveCSS('color', 'rgb(255, 255, 255)');
        await link.click();
        const heading = page.locator(target);
        await expect(heading).toContainText(chapter);
        if (isJapan) {
          const photo = page.locator('img.lightbox__image');
          await expect(photo).toBeVisible();
          await expect(photo).toHaveAttribute('src', /day14_hakone\/fuji2(?:-\d+)?\./);
          await page.locator('.lightbox__close').click();
          await expect(page.locator('.lightbox')).toBeHidden();
          await link.click();
          await expect(photo).toBeVisible();
          await expect(photo).toHaveAttribute('src', /day14_hakone\/fuji2(?:-\d+)?\./);
          return;
        }
        await expect(heading).toBeInViewport();
        await expect.poll(() => heading.evaluate(h => {
          const nav = document.querySelector('.travel-section-nav');
          return h.getBoundingClientRect().top - nav.getBoundingClientRect().bottom;
        })).toBeGreaterThanOrEqual(-1);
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

test('Japan retains the Tokyo chapter link without the photo viewer', async ({ page }) => {
  await page.route('**/gallery.js*', route => route.abort());
  await page.goto('/travel_2025_japan');
  const link = page.locator('.story-scene');
  await expect(link).toHaveAttribute('href', '#trip-section-5');
  await link.click();
  await expect(page.locator('#trip-section-5')).toBeInViewport();
});
