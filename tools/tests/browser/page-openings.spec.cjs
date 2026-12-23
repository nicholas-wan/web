const { test, expect } = require('./fixtures.cjs');
const journals = require('../../../journals/manifest.json');

// Work left this set on 15 Dec 2026: on its dark band the page name is one label line, "Experience / Selected work"
// (docs/contracts/work.md, "Dark band"). Personal, which shared Work's placement, is the reference now.
const openings = [
  ['/personal', '.personal-timeline__intro h1'],
  ['/projects', '.portfolio-headline h1']
];

// One page load for each of the next three tests, resized through its widths (23 Dec 2026). What
// they measure is CSS: the same boxes and styles came out of a fresh load and of a resize at every
// width. Each load is at a phone width, so Travel builds its phone journal list as a phone does.
test('page openings share title placement and typography at 320, 375 and 1366px', async ({ page }) => {
  const widths = [320, 375, 1366];
  const measured = new Map(widths.map(width => [width, []]));
  for (const [route, selector] of openings) {
    await page.setViewportSize({ width: widths[0], height: 900 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const title = page.locator(selector);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(title).toBeVisible();
      measured.get(width).push(await title.evaluate(el => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          x: box.left, y: box.top,
          typography: Object.fromEntries(['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'textTransform', 'color'].map(key => [key, style[key]]))
        };
      }));
    }
  }
  for (const [width, titles] of measured) {
    for (let i = 1; i < titles.length; i++) {
      const at = ' at ' + width + 'px';
      const left = titles[0].x;
      expect(Math.abs(titles[i].x - left), openings[i][0] + ' title left edge' + at).toBeLessThanOrEqual(1);
      // Projects fits the title beside its switcher and keeps the phone on screen.
      if (openings[i][0] === '/projects' && width > 980) {
        expect(titles[i].typography.fontFamily).toBe(titles[0].typography.fontFamily);
        expect(titles[i].y).toBeLessThan(titles[0].y);
        expect(titles[i].y).toBeGreaterThan(56);
        continue;
      }
      expect(Math.abs(titles[i].y - titles[0].y), openings[i][0] + ' title top edge' + at).toBeLessThanOrEqual(1);
      // Projects is the one dark page (owner, 9 Nov 2026), so only its title colour differs.
      const [want, got] = openings[i][0] === '/projects'
        ? [{ ...titles[0].typography, color: 'rgb(236, 237, 240)' }, titles[i].typography] : [titles[0].typography, titles[i].typography];
      expect(got, openings[i][0] + ' title style' + at).toEqual(want);
    }
  }
});

test('three featured journals have visible links and photos at 320, 375 and 1366px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/travel');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 1366]) {
    await test.step(width + 'px', async () => {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole('heading', { level: 1, name: 'Travel journals' })).toBeVisible();
      const links = page.locator('.travel-features a.trip-feature');
      await expect(links).toHaveCount(3);
      const slugs = await links.evaluateAll(items => items.map(link => link.getAttribute('href')));
      expect(new Set(slugs).size, 'different journals on all three cards').toBe(3);
      expect(journals.map(journal => journal.slug)).toEqual(expect.arrayContaining(slugs));
      if (width <= 736) {
        // Do not let a missing label group disappear from Math.min's input.
        await expect(links.locator('.trip-feature__meta')).toHaveCount(3);
        const dates = page.locator('.mobile-journal-card .date');
        await expect(dates).toHaveCount(journals.length);
        await expect(dates.first()).toBeVisible();
        const sizes = await page.locator('.trip-feature h1, .trip-feature__meta, .mobile-journal-card .date')
          .evaluateAll(labels => labels.map(label => parseFloat(getComputedStyle(label).fontSize)));
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
      }
      await Promise.all((await links.all()).map(async link => {
        await expect(link).toBeInViewport({ ratio: .99 });
        await expect(link.locator('img')).toBeVisible();
        await expect.poll(() => link.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
        expect(await link.evaluate(a => a.scrollHeight - a.clientHeight)).toBeLessThanOrEqual(1);
      }));
      await expect(page.locator('.journal-years')).toBeVisible();
    });
  }
});

test('internship entries contain text and keep descriptions with tags at 320, 375, 768, 1024, 1366 and 1920px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/work');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 375, 768, 1024, 1366, 1920]) {
    await test.step(width + 'px', async () => {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('.internship-group').scrollIntoViewIfNeeded();
      const cards = await page.locator('.case-study--internship').evaluateAll(items => items.map(card => {
        const box = card.getBoundingClientRect();
        const overflow = [];
        // Range rectangles catch overflowing text even when a clipping ancestor
        // hides it or the element's own border box still fits the card.
        const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (!node.textContent.trim()) continue;
          // The peek scenes' labels live in a card that floats below the chip
          // on wider screens, past the entry by design; internship-peek.spec
          // checks that card on its own.
          if (node.parentElement.closest('.internship-demo-card')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.top < box.top - 1 || rect.bottom > box.bottom + 1) overflow.push(node.textContent.trim());
          }
        }
        const company = card.querySelector('.case-study__company').getBoundingClientRect();
        const body = card.querySelector('.internship-entry__body').getBoundingClientRect();
        const lede = card.querySelector('.case-study__lede').getBoundingClientRect();
        const tags = card.querySelector('.case-study__tags').getBoundingClientRect();
        return {
          id: card.id, top: box.top, bottom: box.bottom, left: box.left, width: box.width, overflow,
          description: card.querySelector('.case-study__lede').innerText.trim(),
          ledeHeight: lede.height, tagsHeight: tags.height,
          company: { left: company.left, right: company.right, top: company.top, bottom: company.bottom },
          body: { left: body.left, top: body.top },
          tagGap: tags.top - lede.bottom,
          expectedTagGap: parseFloat(getComputedStyle(card.querySelector('.case-study__tags')).marginTop),
          ledeSize: parseFloat(getComputedStyle(card.querySelector('.case-study__lede')).fontSize)
        };
      }));
      expect(cards).toHaveLength(3);
      for (const card of cards) {
        expect(card.overflow, card.id + ' text overflow').toEqual([]);
        expect(card.description, card.id + ' description').not.toBe('');
        expect(card.ledeHeight, card.id + ' description height').toBeGreaterThan(0);
        expect(card.tagsHeight, card.id + ' tags height').toBeGreaterThan(0);
        if (width <= 736) expect(card.ledeSize, card.id + ' phone text floor').toBeGreaterThanOrEqual(12);
        expect(Math.abs(card.left - cards[0].left), card.id + ' entry left edge').toBeLessThanOrEqual(1);
        expect(Math.abs(card.width - cards[0].width), card.id + ' entry width').toBeLessThanOrEqual(1);
        expect(Math.abs(card.tagGap - card.expectedTagGap), card.id + ' no stretched tag gap').toBeLessThanOrEqual(1);
        if (width > 736) {
          expect(card.body.left, card.id + ' description beside company').toBeGreaterThan(card.company.right);
          expect(Math.abs(card.body.top - card.company.top), card.id + ' columns top align').toBeLessThanOrEqual(1);
        } else {
          expect(card.body.top, card.id + ' description below company').toBeGreaterThan(card.company.bottom);
          expect(Math.abs(card.body.left - card.company.left), card.id + ' phone left edges').toBeLessThanOrEqual(1);
        }
      }
      for (let i = 1; i < cards.length; i++) {
        expect(cards[i].top, cards[i].id + ' follows previous entry').toBeGreaterThanOrEqual(cards[i - 1].bottom - 1);
      }
    });
  }
});

test('section and journal pagers tint only the destination on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [path, tint] of [
    ['/personal', 'rgb(12, 102, 99)'],
    ['/projects', 'rgb(95, 224, 210)'],
    ['/travel_2026_guangzhou', 'rgb(121, 65, 92)'],
    ['/travel_2025_japan', 'rgb(162, 45, 39)']
  ]) {
    await page.goto(path);
    const links = page.locator('.site-pager__link');
    await expect(links).toHaveCount(2);
    for (const link of await links.all()) {
      const label = link.locator('span');
      // Move the cursor off the pager before sampling. The previous page can
      // leave it on the same link when the next page is scrolled into view.
      await page.mouse.move(0, 0);
      const original = await label.evaluate(el => getComputedStyle(el).color);
      await expect(link.locator('strong')).not.toHaveCSS('color', tint);
      await link.hover();
      await expect(link).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(label).toHaveCSS('color', original);
      await expect(link.locator('strong')).toHaveCSS('color', tint);
    }
  }
});

test('Earlier projects expands and closes without a backwards jump on phones', async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.goto('/work#earlier-projects');
  await page.evaluate(() => document.fonts.ready);
  const details = page.locator('details.earlier-work');
  await expect(page.locator('body')).not.toHaveClass(/is-preload/);
  await expect(details.locator('.project-samples')).toBeVisible();
  await details.evaluate(el => Promise.all([...el.querySelectorAll('img')].map(img => {
    img.loading = 'eager';
    return img.decode();
  })));
  for (const opening of [true, false]) {
    const heights = await details.evaluate(async el => {
      const samples = [el.offsetHeight];
      el.querySelector('summary').click();
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        samples.push(el.offsetHeight);
      // Chrome may start the fold late on a busy page. Record the whole
      // transition so the close does not start during the opening frame.
      } while (performance.now() - start < 460 || (performance.now() - start < 1500 &&
        el.getAnimations({ subtree: true }).some(a => a.transitionProperty && a.playState === 'running')));
      return samples;
    });
    const sign = opening ? 1 : -1;
    expect(sign * (heights.at(-1) - heights[0])).toBeGreaterThan(300);
    expect(heights.slice(1).every((h, i) => sign * (h - heights[i]) >= -1), heights.join(', ')).toBe(true);
  }
  await page.emulateMedia({reducedMotion: 'reduce'});
  await details.locator('summary').press('Enter');
  await expect(details.locator('.earlier-project-card')).toHaveCount(3);
  await expect(details.locator('.earlier-project-card').last()).toBeVisible();
  expect(await details.evaluate(el => el.getAnimations({subtree: true}).filter(a => a.transitionProperty).length)).toBe(0);
});

test.describe('Travel opening photos', () => {
  for (const [width, density, lead, side] of [
    [390, 3, 800, 480], [430, 3, 800, 480], [1366, 1, 800, 800], [1440, 2, 1200, 800], [1920, 1, 1200, 800]
  ]) {
    test.describe(width + 'px at ' + density + 'x', () => {
      test.use({ viewport: { width, height: 900 }, deviceScaleFactor: density });
      test('starts the lead in the head and downloads each visible image only once', async ({ page }) => {
        const requests = [];
        page.on('request', req => {
          if (req.resourceType() === 'image') requests.push(req.url());
        });
        await page.goto('/travel');
        const covers = page.locator('.trip-feature img');
        await expect(covers).toHaveCount(3);
        const photos = await covers.evaluateAll(els => Promise.all(els.map(async img => {
          await img.decode();
          return [img.currentSrc, img.loading, img.fetchPriority];
        })));
        expect(new Set(photos.map(([url]) => url)).size, 'different cover on each journal').toBe(3);
        await expect(page.locator('head link[rel=preload][as=image]')).toHaveCount(1);
        for (const [i, [url, loading, priority]] of photos.entries()) {
          expect(loading).toBe('eager');
          expect(priority).toBe(i === 0 ? 'high' : 'auto');
          expect(url.endsWith('-' + (i ? side : lead) + '.webp')).toBe(true);
          const stem = url.replace(/-\d+\.webp$/, '');
          expect(requests.filter(src => src.startsWith(stem))).toEqual([url]);
        }
        const via = await page.evaluate(src => performance.getEntriesByName(src)[0].initiatorType, photos[0][0]);
        expect(via).toBe('link');
      });
    });
  }
});

test('both Home actions fit on short landscape phones', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto('/');
  const buttons = page.locator('.portfolio-hero__actions .portfolio-hero__cta');
  await expect(buttons).toHaveCount(2);
  for (const [width, height] of [[568, 320], [667, 375], [736, 414], [737, 414]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    for (const button of await buttons.all()) {
      await expect(button).toBeInViewport({ ratio: .99 });
      expect(await button.evaluate(b => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
});
