const { test, expect } = require('./fixtures.cjs');

// One load a journal, resized through the three widths (23 Dec 2026): each width loaded all five
// journals afresh, and the grid's shape is the stylesheet's at whatever width the window has.
for (const trip of ['2026_guangzhou', '2026_chengdu_zhangjiajie', '2025_japan', '2022_europe', '2017_seoul']) {
  test(`tall journal photos preserve grid alignment on ${trip}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.goto('/travel_' + trip);
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 1000 });
      const tall = page.locator('.guangzhou-gallery__brick--tall');
      const count = await tall.count();
      expect(count, trip + ' should have tall photos at ' + width + 'px').toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const tile = tall.nth(i);
        await tile.scrollIntoViewIfNeeded();
        await tile.locator('img').evaluate(img => img.decode());
        const geometry = await tile.evaluate(el => {
          const box = el.getBoundingClientRect();
          const media = el.querySelector('.content-image').getBoundingClientRect();
          const content = el.querySelector('.content').getBoundingClientRect();
          const grid = getComputedStyle(el.parentElement);
          return {
            width: box.width, height: box.height, mediaHeight: media.height,
            contentHeight: content.height, gap: parseFloat(grid.rowGap),
            rows: grid.gridTemplateRows.split(' ').map(parseFloat)
          };
        });
        if (width > 736) {
          expect(Math.abs(geometry.height - (geometry.width * 1.5 + geometry.gap)), width + 'px').toBeLessThan(1);
          expect(Math.abs(geometry.mediaHeight - geometry.height), width + 'px').toBeLessThan(1);
          expect(Math.max(...geometry.rows) - Math.min(...geometry.rows), width + 'px').toBeLessThan(1);
        } else {
          expect(Math.abs(geometry.mediaHeight - geometry.width * 0.75), width + 'px').toBeLessThan(1);
          expect(Math.abs(geometry.contentHeight - geometry.height), width + 'px').toBeLessThan(1);
        }
      }
    }
  });
}
