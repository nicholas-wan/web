const { test, expect } = require('@playwright/test');

// Each cover points at the chapter containing the scene, including journals
// organised by place where the chapter number is unrelated to a day number.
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
        await expect(link).toHaveAttribute('href', target);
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
          return {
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
        if (width <= 736) expect(layout.lines).toBeLessThanOrEqual(width < 360 ? 2 : 1);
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
        await expect(heading).toBeInViewport();
        await expect.poll(() => heading.evaluate(h => {
          const nav = document.querySelector('.travel-section-nav');
          return h.getBoundingClientRect().top - nav.getBoundingClientRect().bottom;
        })).toBeGreaterThanOrEqual(-1);
      });
    }
  });
}
