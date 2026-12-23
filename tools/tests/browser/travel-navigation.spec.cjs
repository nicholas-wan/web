const { test, expect } = require('./fixtures.cjs');

for (const width of [768, 1366]) {
  test(`map shortcut scrolls the document without trapping the Travel opening at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/travel');
    await page.evaluate(() => document.fonts.ready);
    const mapLink = page.locator('.travel-portal[data-portal="map"]');
    const search = await page.getByRole('searchbox').boundingBox();
    const map = await mapLink.boundingBox();
    expect(map.x + map.width).toBeLessThan(search.x);
    await mapLink.click();
    await expect(page.locator('.travel-atlas__layout')).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    expect(await page.locator('.travel-atlas').first().evaluate(el => el.scrollTop)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.locator('.travel-atlas').first().evaluate(el => el.scrollTop)).toBe(0);
    await expect(page.locator('.travel-portals')).toBeInViewport();
    await expect(page.getByRole('searchbox')).toBeInViewport();
  });
}

for (const width of [375, 1366]) {
  test(`journal shortcut clears search and restores the archive at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/travel?q=panda');
    await expect(page.locator('.photo-hit').first()).toBeVisible();
    await expect(page.locator('.travel-grid')).toBeHidden();
    await page.locator('.travel-portal[data-portal="journals"]').click();
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.locator('#photo-results')).toBeHidden();
    await expect(page.locator(width===375?'.mobile-journal-list':'.journal-chronology')).toBeVisible();
    await expect(page.locator('.travel-grid')).not.toHaveAttribute('inert');
    await expect(page.locator('#travel-archive-title')).toBeFocused();
    await expect(page.locator('#travel-archive-title')).toBeInViewport();
    expect(new URL(page.url()).searchParams.has('q')).toBe(false);
    if (width === 375) {
      await expect(page.locator('.journal-chronology')).toBeHidden();
    } else {
      await expect(page.locator('.journal-chronology')).toBeVisible();
      await expect(page.locator('.journal-chronology .chronology-trip')).toHaveCount(10);
      await expect(page.locator('.travel-grid')).toBeHidden();
    }
  });
}

test('phone map shortcut opens the atlas and its close control restores browsing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/travel');
  await page.locator('.travel-portal[data-portal="map"]').click();
  await expect(page.locator('body')).toHaveClass(/is-map-fullscreen/);
  await page.getByRole('button', { name: 'Close map', exact: true }).click();
  await expect(page.locator('body')).not.toHaveClass(/is-map-fullscreen/);
  expect(await page.locator('.travel-atlas').first().evaluate(el => el.scrollTop)).toBe(0);
});

// The timeline's geometry is checked at eight widths; focusing a stop, clicking through to its
// journal and coming back at two of them (23 Dec 2026). Which journal a stop names and opens does
// not depend on the width, and each click and return was two more page loads: 768px has the
// four-row layout and 1366px the two-row one.
// The other six widths share one page load, resized in place. The layout under test is CSS, the
// scroller's controls follow a ResizeObserver, and every width here is on the desktop side of the
// 737px switch, so the phone rail is never built: the boxes measured after a resize were the same
// as after a fresh load at each of the six widths.
const checkTimeline = async (page, width, selectTrips) => {
  const timeline = page.locator('.journal-chronology');
  await timeline.scrollIntoViewIfNeeded();
  await expect(timeline).toBeVisible();
  const trips = timeline.locator('.chronology-trip');
  await expect(trips).toHaveCount(10);
  await expect(trips.locator('.chronology-note:visible')).toHaveCount(10);
  await expect(timeline.locator('.authored-scene > svg')).toHaveCount(10);
  // Polled: under a loaded machine the scene was once measured before it was laid out.
  await expect.poll(() => timeline.locator('.cr-liberty-glint').evaluate(glint => {
    const glow = glint.getBoundingClientRect();
    const scene = glint.closest('svg').getBoundingClientRect();
    return glow.top >= scene.top + 1 && glow.left >= scene.left && glow.right <= scene.right;
  })).toBe(true);
  const fitting = await timeline.evaluate(el => {
    const scroller = el.querySelector('.chronology-scroll');
    const bounds = el.querySelector('.chronology-track').getBoundingClientRect();
    return {
      overflow: scroller.scrollWidth - scroller.clientWidth,
      labels: [...el.querySelectorAll('.chronology-name')].map(name => {
        const box = name.getBoundingClientRect();
        return box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
      })
    };
  });
  expect(fitting.overflow).toBeLessThanOrEqual(1);
  await expect(timeline.locator('.chronology-controls')).toBeHidden();
  expect(fitting.labels).toHaveLength(10);
  expect(fitting.labels.every(Boolean)).toBe(true);
  const scenes = await trips.evaluateAll(es => es.map(trip => {
    const art = trip.querySelector('.authored-scene').getBoundingClientRect();
    const scroll = trip.closest('.chronology-track').getBoundingClientRect();
    return {x:art.x, y:art.y, width:art.width, height:art.height, fits:art.left >= scroll.left - 1 && art.right <= scroll.right + 1 && art.top >= scroll.top - 1 && art.bottom <= scroll.bottom + 1};
  }));
  const rows = new Map();
  for (const scene of scenes) {
    expect(scene.width).toBeGreaterThanOrEqual(150);
    if (width >= 1280) expect(scene.width).toBeGreaterThanOrEqual(185);
    if (width >= 1024) expect(scene.width).toBeLessThanOrEqual(245);
    expect(scene.width / scene.height).toBeCloseTo(1.5, 1);
    expect(scene.fits).toBe(true);
    const y = Math.round(scene.y);
    if (!rows.has(y)) rows.set(y, []);
    const row = rows.get(y);
    if (row.length) expect(scene.x).toBeGreaterThan(row.at(-1).x + row.at(-1).width);
    row.push(scene);
  }
  expect([...rows.values()].map(row => row.length)).toEqual(width >= 1024 ? [5, 5] : width >= 900 ? [3, 4, 3] : [2, 3, 3, 2]);
  const hrefs = await trips.evaluateAll(es => es.map(e => e.getAttribute('href')));
  const cardHrefs = await page.locator('.travel-grid .travel-card__image').evaluateAll(es => es.map(e => e.getAttribute('href')));
  expect([...hrefs].sort()).toEqual([...cardHrefs].sort());
  const starts = await trips.evaluateAll(es => es.map(e => e.dataset.start));
  // Newest trip first (20 Oct 2026).
  expect(starts).toEqual([...starts].sort().reverse());
  for (const trip of selectTrips ? [trips.first(), trips.last()] : []) {
    // Keep a stationary pointer from generating a hover as scrolling restores
    // the timeline; this assertion exercises keyboard focus independently.
    await page.mouse.move(0, 0);
    await trip.focus();
    const name = await trip.locator('.chronology-label').innerText();
    const href = await trip.getAttribute('href');
    const card = page.locator('.travel-card').filter({ has: page.locator(`a[href="${href}"]`) });
    const dates = await card.locator('.date').innerText();
    await expect(timeline.locator('.chronology-detail')).toContainText(name);
    await expect(timeline.locator('.chronology-detail')).toContainText(dates);
    // A click on the scene, name or date opens the journal (owner, 18 Nov 2026).
    await trip.locator('.chronology-name').click();
    await expect(page).toHaveURL(new RegExp('/' + href + '$'));
    await page.goBack();
    await expect(page).toHaveURL(/\/travel(?:#.*)?$/);
    await timeline.scrollIntoViewIfNeeded();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
};

for (const width of [768, 1366]) {
  test(`timeline endpoints fit and trip selection finds the matching journal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto('/travel');
    await checkTimeline(page, width, true);
  });
}

test('timeline endpoints fit at 737, 844, 981, 1024, 1280 and 1920px', async ({ page }) => {
  await page.setViewportSize({ width: 737, height: 1080 });
  await page.goto('/travel');
  for (const width of [737, 844, 981, 1024, 1280, 1920]) {
    await test.step(width + 'px', async () => {
      await page.setViewportSize({ width, height: 1080 });
      await checkTimeline(page, width, false);
    });
  }
});

test('the laptop archive fits all ten journals and their short captions after a jump', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/travel');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('[data-portal="journals"]').click();
  await expect(page.locator('#travel-archive-title')).toBeInViewport();
  const notes = page.locator('.journal-chronology .chronology-note');
  await expect(notes).toHaveCount(10);
  await expect.poll(() => notes.evaluateAll(els => els.filter(el => {
    const b = el.getBoundingClientRect();
    return b.height > 0 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth;
  }).length)).toBe(10);
  expect(await notes.evaluateAll(els => els.every(el =>
    el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))))).toBe(true);
});

test('timeline dates stay unadorned and open their matching journal', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 1080 });
  await page.goto('/travel');
  const trip = page.locator('.journal-chronology .chronology-trip').last();
  const date = trip.locator('.chronology-date');
  await date.hover();
  // Decorations on an ancestor paint through descendants even when the date's
  // own computed style says none, so check the full clickable label chain.
  expect(await date.evaluate(el => {
    for (let node = el; node; node = node.parentElement) {
      if (getComputedStyle(node).textDecorationLine.includes('underline')) return false;
      if (node.classList.contains('chronology-trip')) break;
    }
    return true;
  })).toBe(true);
  const href = await trip.getAttribute('href');
  await date.click();
  await expect(page).toHaveURL(new RegExp('/' + href + '$'));
});

test('a phone tap on a cover scene or its name opens the journal', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  await page.goto('/travel');
  const row = page.locator('.mobile-journal-row').first();
  await row.scrollIntoViewIfNeeded();
  const trip = row.locator('.chronology-trip');
  const href = await trip.getAttribute('href');
  // The name is under the card's stretched Read journal link, so tap where a finger would.
  const name = await row.locator('.mobile-journal-card h2').boundingBox();
  await page.touchscreen.tap(name.x + 12, name.y + name.height / 2);
  await expect(page).toHaveURL(new RegExp('/' + href + '$'));
  await page.goBack();
  await expect(page).toHaveURL(/\/travel(?:#.*)?$/);
  await row.scrollIntoViewIfNeeded();
  await row.locator('.authored-scene').tap();
  await expect(page).toHaveURL(new RegExp('/' + href + '$'));
  await page.close();
});

test.describe('destination scene interactions', () => {
  // In order, on one worker (23 Dec 2026): these scenes run on real timers, observers and
  // animations, and 35 of the last 77 tests CI had to retry were in this block, each time with
  // the file's other tests loading the same machine beside it.
  test.describe.configure({ mode: 'default' });
  test.use({ reducedMotion: 'no-preference' });

  // A scene plays 100 ms after the pointer arrives, and only if its IntersectionObserver has
  // already marked it visible (travel-chronology.js, play); a pointer that then stays put never
  // asks again. Hovering straight after a scroll raced that observer on a busy machine, so wait
  // for the mark first.
  const hoverScene = async (trip, target = trip) => {
    await trip.scrollIntoViewIfNeeded();
    await expect(trip.locator('.authored-scene')).toHaveClass(/in-gallery-view/);
    await target.hover();
  };

  // The route removes itself when its fade ends, sometimes between two
  // geometry reads on CI. Hold only that fade while sampling the real path.
  const holdFlightForMeasurements = gallery => gallery.locator('.chronology-track').evaluate(track => {
    new MutationObserver(() => {
      const fade = track.querySelector('.journal-flight')?.getAnimations()[0];
      if (!fade || fade.playState !== 'running') return;
      fade.pause();
      fade.currentTime = fade.effect.getTiming().duration / 2;
    }).observe(track, { childList: true });
  });

  test('visible gallery tours clockwise, rests, and repeats without reordering links', async ({ page }) => {
    await page.clock.install();
    // Freeze before the tour starts so the loop boundary is exact.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.setViewportSize({ width: 1366, height: 1500 });
    await page.goto('/travel');
    await page.mouse.move(0, 0);
    await page.locator('.journal-chronology').scrollIntoViewIfNeeded();
    const scenes = page.locator('.journal-chronology .authored-scene');
    const active = page.locator('.journal-chronology .authored-scene.is-active');
    await expect(page.locator('.journal-chronology .in-gallery-view')).toHaveCount(10);
    await page.clock.runFor(500);
    const durations = await scenes.evaluateAll(es => es.map(e => Number(e.dataset.duration)));
    const links = () => page.locator('.journal-chronology .chronology-trip').evaluateAll(es => es.map(e => e.href));
    const original = await links();
    const clockwise = [0, 1, 2, 3, 4, 9, 8, 7, 6, 5];
    // Jump from timer to timer (22 Dec 2026). The tour runs on setTimeout alone
    // (travel-chronology.js), and runFor fired every faked animation frame across
    // about 133 s of fake time, which took 37 s. fastForward runs an overdue
    // timer at the moment it lands, so a timer that came early would hide inside
    // one long jump and the loop boundary would no longer add the whole tour up.
    // Each jump therefore stops 1 ms short, as the loop boundary does: a scene's
    // handover (its length plus 160 ms) and each 650 ms rest must come due on
    // that last millisecond.
    for (const index of clockwise) {
      await expect(scenes.nth(index)).toHaveClass(/is-active/);
      await expect(active).toHaveCount(1);
      // The active style ends at +80 ms, 80 ms before the guide hands off.
      // A scene ending immediately used to pass the check at +160 ms.
      await page.clock.fastForward(durations[index] + 79);
      await expect(scenes.nth(index)).toHaveClass(/is-active/);
      await page.clock.fastForward(1);
      await expect(active).toHaveCount(0);
      await page.clock.fastForward(79);
      await page.clock.fastForward(1);
      await expect(active).toHaveCount(0);
      if (index !== clockwise.at(-1)) {
        await page.clock.fastForward(649);
        await expect(active).toHaveCount(0);
        await page.clock.fastForward(1);
      }
    }
    await page.clock.fastForward(1999);
    await expect(active).toHaveCount(0);
    await page.clock.fastForward(1);
    await expect(scenes.first()).toHaveClass(/is-active/);
    await expect(active).toHaveCount(1);
    expect(await links()).toEqual(original);
  });

  test('the next visible row takes over after scrolling away from the playing trip', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 960 });
    await page.goto('/travel');
    await page.mouse.move(0, 0);
    const scenes = page.locator('.journal-chronology .authored-scene');
    await page.locator('.journal-chronology').scrollIntoViewIfNeeded();
    await expect(scenes.first()).toHaveClass(/is-active/);
    await expect(scenes.nth(5)).toHaveClass(/in-gallery-view/);
    await scenes.first().evaluate(el => scrollBy({ top: el.getBoundingClientRect().bottom, behavior: 'instant' }));
    await expect(scenes.first()).not.toHaveClass(/is-active/);
    await expect(scenes.nth(5)).toHaveClass(/is-active/);
  });

  for (const width of [1024, 1366]) {
    test(`outer turns connect the outer sides of the illustrations at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/travel');
      const gallery = page.locator('.journal-chronology');
      await holdFlightForMeasurements(gallery);
      const trips = gallery.locator('.chronology-trip');
      for (const [from, to] of [[4, 9], [5, 0]]) {
        for (const index of [from, to]) {
          await hoverScene(trips.nth(index));
          await expect(trips.nth(index).locator('.authored-scene')).toHaveClass(/is-active/);
        }
        const dots = gallery.locator('.journal-flight circle');
        await expect(dots).toHaveCount(2);
        for (const [i, index] of [from, to].entries()) {
          const tile = await trips.nth(index).locator('.authored-scene').boundingBox();
          const dot = await dots.nth(i).boundingBox();
          expect(dot.x + dot.width / 2).toBeCloseTo(from === 4 ? tile.x + tile.width + 11 : tile.x - 11, 0);
          expect(dot.y + dot.height / 2).toBeCloseTo(tile.y + tile.height / 2, 0);
        }
        const mid = await gallery.locator('.journal-plane').evaluate(el => {
          const flight = el.getAnimations()[0];
          flight.pause();
          flight.currentTime = flight.effect.getTiming().duration / 2;
          return el.getBoundingClientRect().toJSON();
        });
        const tile = await trips.nth(from).boundingBox();
        if (from === 4) expect(mid.left).toBeGreaterThan(tile.x + tile.width);
        else expect(mid.right).toBeLessThan(tile.x);
        expect(mid.left).toBeGreaterThan(0);
        expect(mid.right).toBeLessThan(width);
        await gallery.locator('.journal-flight').evaluate(el => el.getAnimations()[0].finish());
        await expect(gallery.locator('.journal-flight')).toHaveCount(0);
      }
    });
  }

  test('flights follow the gap, yield to photos and respect reduced motion', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 850 });
    await page.goto('/travel');
    const gallery = page.locator('.journal-chronology');
    await gallery.scrollIntoViewIfNeeded();
    await holdFlightForMeasurements(gallery);
    const trips = gallery.locator('.chronology-trip');
    const plane = gallery.locator('.journal-plane');
    await hoverScene(trips.first());
    await expect(trips.first().locator('.authored-scene')).toHaveClass(/is-active/);
    const checkDestination = async index => {
      const tile = trips.nth(index);
      await expect(gallery.locator('.journal-flight circle')).toHaveCount(2);
      const target = await tile.boundingBox();
      const centre = await gallery.locator('.journal-flight circle').last().evaluate(dot => {
        const box = dot.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      });
      expect(Math.abs(centre.x - (target.x + target.width / 2))).toBeLessThan(1);
      expect(Math.min(Math.abs(centre.y - target.y), Math.abs(centre.y - target.y - target.height))).toBeCloseTo(11, 0);
      await expect(tile.locator('.authored-scene')).toHaveClass(/is-active/);
    };
    await expect(plane).toHaveCount(0);
    await hoverScene(trips.nth(2));
    await expect(trips.nth(2).locator('.authored-scene')).toHaveClass(/is-active/);
    await checkDestination(2);
    await expect(plane).toHaveCount(1);
    const positions = await plane.evaluate(el => {
      const movement = el.getAnimations()[0];
      movement.pause();
      return [.2, .5, .8].map(progress => {
        movement.currentTime = movement.effect.getTiming().duration * progress;
        return el.getBoundingClientRect().toJSON();
      });
    });
    expect(positions[0].x).toBeLessThan(positions[1].x);
    expect(positions[1].x).toBeLessThan(positions[2].x);
    expect(positions[1].y).toBeLessThan(positions[0].y);
    const row = await trips.first().boundingBox();
    expect(positions.every(r => r.bottom <= row.y)).toBe(true);
    await hoverScene(trips.nth(6));
    await expect(trips.nth(6).locator('.authored-scene')).toHaveClass(/is-active/);
    await checkDestination(6);
    const mid = await plane.evaluate(el => {
      const movement = el.getAnimations()[0];
      movement.pause();
      movement.currentTime = movement.effect.getTiming().duration / 2;
      return el.getBoundingClientRect().toJSON();
    });
    expect(mid.top).toBeGreaterThan(row.y + row.height);
    expect(mid.bottom).toBeLessThan((await trips.nth(6).boundingBox()).y);
    await hoverScene(trips.nth(1));
    await expect(trips.nth(1).locator('.authored-scene')).toHaveClass(/is-active/);
    const upper = await trips.nth(1).locator('.authored-scene').boundingBox();
    await expect(gallery.locator('.journal-flight circle')).toHaveCount(2);
    const middleStop = await gallery.locator('.journal-flight circle').last().boundingBox();
    expect(middleStop.x + middleStop.width / 2).toBeCloseTo(upper.x + upper.width + 6, 0);
    expect(middleStop.y + middleStop.height / 2).toBeCloseTo(upper.y + upper.height / 2, 0);
    const toggle = page.locator('.journal-show-all');
    await toggle.click();
    await expect(plane).toHaveCount(0);
    await expect(gallery.locator('.is-active')).toHaveCount(0);
    await trips.nth(4).hover();
    await expect(gallery.locator('.scene-loupe')).toBeHidden();
    await toggle.click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await trips.first().hover();
    await expect(plane).toHaveCount(0);
  });

  test('background details yield to interaction and reduced motion', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1500 });
    await page.goto('/travel');
    const gallery = page.locator('.journal-chronology');
    await gallery.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const details = () => gallery.locator('.authored-scene:not(.is-active)').evaluateAll(scenes =>
      scenes.filter(scene => scene.getAnimations({ subtree: true }).some(a =>
        a.animationName && a.playState === 'running')).length);
    await expect.poll(details).toBe(5);
    await hoverScene(gallery.locator('.chronology-trip').first());
    await expect.poll(details).toBe(0);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await gallery.locator('.chronology-trip').nth(1).focus();
    await expect.poll(details).toBe(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(gallery.locator('.is-active')).toHaveCount(0);
    await expect.poll(details).toBe(0);
  });

  test('hover and keyboard focus share one finite active scene', async ({ page }) => {
    // The clock keeps real time except for two jumps (22 and 23 Dec 2026). A scene
    // ends on its own setTimeout (travel-chronology.js), so the 14 s this test
    // used to sit through is a jump to that timer, and the 2.2 s after it, in
    // which the tour's rests of 650 ms and 2 s would come due, is a second jump.
    // Only the fades that follow a scene are real time (up to 700 ms of CSS,
    // which no clock can jump): the last check waits for them to end, for no
    // longer than the 2.2 s it used to sleep.
    await page.clock.install();
    await page.setViewportSize({ width: 1366, height: 1080 });
    await page.goto('/travel');
    await page.locator('.journal-chronology').scrollIntoViewIfNeeded();
    const trips = page.locator('.journal-chronology .chronology-trip');
    const active = page.locator('.journal-chronology .authored-scene.is-active');
    await hoverScene(trips.first(), trips.first().locator('.chronology-name'));
    await expect(trips.first().locator('.authored-scene')).toHaveClass(/is-active/);
    await expect(active).toHaveCount(1);
    await expect(page.locator('.journal-chronology')).not.toHaveClass(/is-touring/);
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await trips.nth(1).focus();
    await expect(trips.nth(1).locator('.authored-scene')).toHaveClass(/is-active/);
    await expect(trips.first().locator('.authored-scene')).not.toHaveClass(/is-active/);
    await expect(active).toHaveCount(1);
    await page.clock.fastForward(14000); // the second trip is Guangzhou, a 12.4 s loop
    // Read once. The clock runs on, so a check that retries would allow more than those 14 s.
    expect(await active.count()).toBe(0);
    // Keyboard focus retains manual control after its finite scene ends.
    await page.clock.fastForward(2200);
    // Read once, as above: a tour that restarted would have a scene active at this instant.
    expect(await active.count()).toBe(0);
    await expect(page.locator('.journal-chronology')).not.toHaveClass(/is-touring/);
    const running = () => page.locator('.journal-chronology .authored-scene').evaluateAll(es =>
      es.flatMap(e => e.getAnimations({ subtree: true })).filter(a => a.playState === 'running').length);
    await expect.poll(running, { intervals: [50], timeout: 2200 }).toBe(0);
    await test.step('changing motion preference interrupts a fresh hover and prevents replay', async () => {
      await hoverScene(trips.first(), trips.first().locator('.chronology-name'));
      await expect(trips.first().locator('.authored-scene')).toHaveClass(/is-active/);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(active).toHaveCount(0);
      await page.mouse.move(0, 0);
      await page.keyboard.press('Tab');
      await trips.nth(1).focus();
      await expect(active).toHaveCount(0);
      expect(await running()).toBe(0);
    });
  });

  test('a quiet loupe opens the scene a reader is on without changing the tile link', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1080 });
    await page.goto('/travel');
    await page.locator('.journal-chronology').scrollIntoViewIfNeeded();
    const loupe = page.locator('.scene-loupe');
    await expect(loupe).toHaveCount(0);
    await page.locator('.journal-chronology a[href="travel_2022_europe"] .authored-scene').hover();
    await expect(loupe).toHaveClass(/is-shown/);
    await expect(loupe).toHaveAttribute('aria-label', 'Look closer at Europe');
    await loupe.click();
    const viewer = page.locator('dialog.scene-viewer');
    await expect(viewer).toHaveJSProperty('open', true);
    await expect(viewer.locator('svg .da-paris-light')).toHaveCount(1);
    await expect(viewer.locator('.scene-viewer__meta a')).toHaveAttribute('href', 'travel_2022_europe');
    expect(await viewer.locator('svg').evaluate(svg => svg.getBoundingClientRect().width)).toBeGreaterThan(500);
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveJSProperty('open', false);
    await page.mouse.move(0, 0);
    await page.locator('.journal-chronology a[href="travel_2024_germany"]').focus();
    await page.keyboard.press('Tab');
    await expect(loupe).toBeFocused();
    await expect(loupe).toHaveAttribute('aria-label', 'Look closer at Germany');
    await page.keyboard.press('Enter');
    await expect(viewer).toHaveJSProperty('open', true);
    await expect(viewer.locator('svg .da-cologne-lower').first()).toBeAttached();
  });

  test('phones show each scene beside its caption with no loupe; the scene on the reading line glows', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/travel');
    const row = page.locator('.mobile-journal-row').filter({ has: page.locator('a[href="travel_2023_perth"]') });
    await row.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(row.locator('.authored-scene')).toHaveClass(/is-focus/);
    await expect(page.locator('.mobile-journal-row .authored-scene.is-focus')).toHaveCount(1, { timeout: 8000 });
    await expect(page.locator('.mobile-journal-row .scene-loupe')).toBeHidden();
    await expect(page.locator('.mobile-journal-row .chronology-note:visible')).toHaveCount(0);
    await expect.poll(() => page.locator('.mobile-journal-row .authored-scene.is-focus').evaluate(e => getComputedStyle(e).boxShadow)).toContain('22px');
  });

});
