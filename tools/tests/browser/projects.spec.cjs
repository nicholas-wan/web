const { test, expect, withHeldRequest } = require('./fixtures.cjs');

// Demo state and wording that no browser engine can change: these run in Chromium only. The webkit-smoke project
// leaves out this tag (playwright.config.cjs). Layout, fonts, motion, touch, focus, scrolling, lazy loading and dates stay in both.
const CHROMIUM_ONLY = { tag: '@chromium-only' };

// Desktop shows one project at a time; its rail tab brings a card into view.
async function show(page, id) {
  const tab = page.locator(`.app-rail [aria-controls="${id}"]`);
  if (await tab.isVisible()) await tab.click();
}

// Runs one check for each window size side by side, each in its own tab with its own fresh load. Only for checks whose
// sizes share nothing: they ran one after another on one page until 23 Dec 2026, and most of that time was clicks.
const sideBySide = (page, sizes, check) => Promise.all(sizes.map(async (size, i) => check(i ? await page.context().newPage() : page, size)));

test('Projects loads only the title cut and defers Packing code and styles until nearby', async ({ page }) => {
  const fonts = [], packing = [];
  page.on('request', request => {
    if (request.url().includes('/merriweather-')) fonts.push(request.url().split('/').pop());
    const url = new URL(request.url());
    const file = url.pathname.split('/').pop();
    if (/^projects-packing\.(css|js)$/.test(file)) packing.push(file + url.search);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#portfolio-title')).toHaveText('Side projects');
  expect(fonts).toEqual(['merriweather-projects.woff2']);
  await expect(page.locator('#squashbot [data-initialized]')).toBeVisible();
  expect(packing).toEqual([]);
  await page.locator('#travel-packing .app-demo').scrollIntoViewIfNeeded();
  await expect(page.locator('.pk-cname')).toHaveCount(3);
  expect(packing.sort()).toEqual([
    expect.stringMatching(/^projects-packing\.css\?v=[a-f0-9]+$/),
    expect.stringMatching(/^projects-packing\.js\?v=[a-f0-9]+$/)
  ]);
});

// Mono Squash is the fifth project (26 Dec 2026): a tab and a card of its own, last in the row. It has no phone demo:
// its stage is a silent rally and its button opens the match, which lives at its own address (tools/squash-pages).
for (const width of [375, 1366]) test('Mono Squash is a project of its own, with a rally for a stage and one link to the match, at ' + width, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width, height: 768 });
  await page.goto('/projects');
  const card = page.locator('#mono-squash'), play = card.locator('.pj-game__go');
  await expect(page.locator('.pj-game')).toHaveCount(0);
  await expect(page.locator('.app-grid > .app-card').last()).toHaveAttribute('id', 'mono-squash');
  await expect(page.locator('.app-rail__tab').last()).toHaveText('Mono Squash');
  if (width < 981) await page.locator('.pj-go [href="#mono-squash"]').click();
  else {
    await expect(card).toBeHidden();
    await page.locator('#tab-mono-squash').click();
    await expect(page).toHaveURL(/#mono-squash$/);
  }
  await expect(card).toBeVisible();
  await expect(card.locator('h2')).toHaveText('Mono Squash');
  await expect(play).toHaveText('Play');
  await expect(card.locator('.app-phone, .app-demo, .app-more')).toHaveCount(0);
  const places = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const small = [...document.querySelectorAll('#mono-squash *')].filter(el => !el.childElementCount && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 12);
    return { card: box('#mono-squash'), play: box('#mono-squash .pj-game__go'), clip: box('.pj-game__clip'), line: box('#mono-squash .app-why'), title: box('#mono-squash h2'),
      pager: box('.site-pager').top, small: small.length, overflow: document.documentElement.scrollWidth - innerWidth, height: innerHeight };
  });
  expect(places.play.height).toBeGreaterThanOrEqual(44);
  expect(places.overflow).toBeLessThanOrEqual(0);
  expect(places.small).toBe(0);
  expect(places.card.bottom).toBeLessThanOrEqual(places.pager + 1);
  // The clip keeps the court's shape and is never drawn wider than its 640 pixels.
  expect(Math.abs(places.clip.width / places.clip.height - 640 / 538)).toBeLessThan(0.02);
  expect(places.clip.width).toBeLessThanOrEqual(640);
  if (width < 981) {
    // Phone: name, button, clip, then the words, each at the page's left edge and the clip at its full width.
    expect(places.play.top).toBeGreaterThan(places.title.bottom);
    expect(places.clip.top).toBeGreaterThan(places.play.bottom);
    expect(places.line.top).toBeGreaterThan(places.clip.bottom);
    expect(Math.abs(places.clip.left - places.card.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(places.clip.width - places.card.width)).toBeLessThanOrEqual(1);
  } else {
    // Laptop: the words on the left as on the other four, the whole clip beside them on the first screen.
    expect(places.clip.left).toBeGreaterThan(Math.max(places.line.right, places.play.right));
    expect(places.clip.width).toBeGreaterThanOrEqual(480);
    expect(places.clip.bottom).toBeLessThanOrEqual(places.height);
    expect(places.clip.right).toBeLessThanOrEqual(places.card.right + 1);
  }
  // The test does not leave the site.
  await expect(play).toHaveAttribute('href', 'https://mono-squash.pages.dev/');
  await expect(card.locator('.pj-game__clip')).toHaveAttribute('href', 'https://mono-squash.pages.dev/');
  expect(errors).toEqual([]);
});

test('Mono Squash lets the viewer replay a shot and scrub its path over the rally', CHROMIUM_ONLY, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects#mono-squash');
  const card = page.locator('#mono-squash'), clip = card.locator('video');
  const choose = name => card.getByRole('button', { name, exact: true }).click();
  const slider = card.getByRole('slider', { name: 'Scrub the rally' });
  await expect(slider).toBeVisible();
  expect(await clip.evaluate(v => v.paused && !v.currentSrc)).toBe(true);
  await slider.press('End');
  await expect.poll(() => clip.evaluate(v => v.paused && !v.seeking && v.readyState >= 2 && Math.floor(v.currentTime * 24))).toBe(239);
  for (const [shot, from, end] of [['Volley drop',93,125], ['Boast',154,182], ['Into the nick',197,230]]) {
    await choose(shot);
    await expect(slider).toHaveAttribute('min', String(from));
    await expect(slider).toHaveAttribute('max', String(end));
    await expect.poll(() => clip.evaluate(v => !v.paused && v.playbackRate === .5)).toBe(true);
    await expect(slider).toHaveValue(String(end), { timeout: 8000 });
    await expect.poll(() => clip.evaluate(v => v.paused)).toBe(true);
    await slider.press('Home');
    await expect.poll(() => clip.evaluate(v => Math.floor(v.currentTime * 24))).toBe(from);
  }
  await slider.press('End');
  const path = () => card.locator('.pj-review canvas').evaluate(c => c.getContext('2d').getImageData(70,430,10,12).data.some(v => v));
  await expect.poll(path).toBe(true);
  await choose('Show shot path');
  await expect.poll(path).toBe(false);
  await choose('Full rally');
  await expect.poll(() => clip.evaluate(v => v.loop && !v.paused && v.playbackRate === 1)).toBe(true);
  await choose('Pause replay');
  await expect.poll(() => clip.evaluate(v => v.paused)).toBe(true);
});

test('Mono Squash shows the same drive at clearance and contact and resumes the rally on close', CHROMIUM_ONLY, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects#mono-squash');
  const clip = page.locator('.pj-game__clip video'), paused = () => clip.evaluate(video => video.paused);
  await expect.poll(paused).toBe(false);
  const trigger = page.getByRole('button', { name: 'Court movement' });
  await trigger.click();
  const move = page.getByRole('dialog', { name: 'Clearing a drive near the T' });
  await expect(move).toBeVisible();
  await expect.poll(paused).toBe(true);
  const slider = move.getByRole('slider');
  await move.getByRole('button', { name: 'At clearance' }).click();
  await expect(slider).toHaveValue('141');
  await move.getByRole('button', { name: 'At contact' }).click();
  await expect(slider).toHaveValue('162');
  await move.getByRole('button', { name: 'Close' }).click();
  await expect(trigger).toBeFocused();
  await expect.poll(paused).toBe(false);
});

// The rally costs nothing until its card shows: no file at the top of the page, one once the card is on screen, a
// pause when it leaves, and with reduced motion the still alone. Chromium only: it is the script's choices that are
// checked, and Playwright's WebKit on Windows cannot decode the file.
test('Mono Squash fetches its rally when its card shows, pauses it off screen and keeps it still for reduced motion', CHROMIUM_ONLY, async ({ page }) => {
  const watch = (tab, asked = new Set()) => {
    tab.on('request', request => { const file = new URL(request.url()).pathname.split('/').pop(); if (file.startsWith('squash-rally')) asked.add(file); });
    return asked;
  };
  const asked = watch(page), clip = page.locator('.pj-game__clip video');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  await expect(page.locator('#squashbot [data-initialized]')).toBeVisible();
  expect([...asked]).toEqual([]);
  await clip.scrollIntoViewIfNeeded();
  await expect.poll(() => clip.evaluate(video => !video.paused && video.currentTime > .6)).toBe(true);
  expect([...asked]).toEqual(['squash-rally-poster.webp', 'squash-rally.mp4']);
  expect(await clip.evaluate(video => video.muted && video.loop && video.playsInline)).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => clip.evaluate(video => video.paused)).toBe(true);
  // A re-recorded clip must stay a small file: 232 KB when it was added.
  const file = await page.request.get('/images/projects/squash-rally.mp4');
  expect((await file.body()).length).toBeLessThan(260 * 1024);

  // A laptop holds the card one tab away: the still comes once the page has loaded, the file only with the tab,
  // and the clip stops when another tab takes over.
  const desk = await page.context().newPage(), deskAsked = watch(desk), tabbed = desk.locator('.pj-game__clip video');
  await desk.setViewportSize({ width: 1366, height: 768 });
  await desk.emulateMedia({ reducedMotion: 'no-preference' });
  await desk.goto('/projects');
  await expect(tabbed).toHaveAttribute('poster', /squash-rally-poster\.webp/);
  expect([...deskAsked]).toEqual(['squash-rally-poster.webp']);
  await desk.locator('#tab-mono-squash').click();
  await expect.poll(() => tabbed.evaluate(video => !video.paused && video.currentTime > .6)).toBe(true);
  await desk.locator('#tab-nag-bot').click();
  await expect.poll(() => tabbed.evaluate(video => video.paused)).toBe(true);

  const calm = await page.context().newPage(), calmAsked = watch(calm), still = calm.locator('.pj-game__clip video');
  await calm.setViewportSize({ width: 390, height: 844 });
  await calm.emulateMedia({ reducedMotion: 'reduce' });
  await calm.goto('/projects');
  await still.scrollIntoViewIfNeeded();
  await expect(still).toHaveAttribute('poster', /squash-rally-poster\.webp/);
  await calm.waitForTimeout(500);
  expect(await still.evaluate(video => video.paused && !video.currentSrc)).toBe(true);
  expect([...calmAsked]).toEqual(['squash-rally-poster.webp']);
});

// Five tabs: the arrows, Home and End wrap through all of them, the row turns itself on from the fifth to the first,
// and the game's address in the bar opens its card, with no script error on the way (its card has no phone demo).
test('Five tabs: keys wrap through Mono Squash, the row turns on from it, and its bookmark opens it', CHROMIUM_ONLY, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const chosen = () => page.locator('.app-rail [aria-selected=true]');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects#mono-squash');
  await expect(chosen()).toHaveAttribute('id', 'tab-mono-squash');
  await expect(page.locator('.app-card:visible')).toHaveAttribute('id', 'mono-squash');
  await chosen().focus();
  for (const [key, id] of [['ArrowRight', 'tab-squashbot'], ['ArrowLeft', 'tab-mono-squash'], ['ArrowLeft', 'tab-travel-packing'], ['Home', 'tab-squashbot'], ['End', 'tab-mono-squash']]) {
    await page.keyboard.press(key);
    await expect(chosen()).toHaveAttribute('id', id);
  }
  await page.evaluate(() => { location.hash = '#nag-bot'; });
  await expect(chosen()).toHaveAttribute('id', 'tab-nag-bot');
  await page.evaluate(() => { location.hash = '#mono-squash'; });
  await expect(chosen()).toHaveAttribute('id', 'tab-mono-squash');
  // Set the row turning again, pointer clear of the rail and the clip: the fifth tab holds for one loop of the clip.
  await page.mouse.move(700, 760);
  await page.locator('.pj-play').click();
  await page.mouse.move(700, 760);
  expect(await page.locator('.app-rail').evaluate(rail => [rail.classList.contains('is-auto'), rail.classList.contains('is-hold'), rail.style.getPropertyValue('--dwell')])).toEqual([true, false, '10s']);
  await page.locator('.app-rail').evaluate(rail => { const end = new Event('animationend', { bubbles: true }); end.animationName = 'pj-fill'; rail.querySelector('[aria-selected=true]').dispatchEvent(end); });
  await expect(chosen()).toHaveAttribute('id', 'tab-squashbot');
  expect(errors).toEqual([]);
});

test('Projects has four equal apps, sample labels and safe source links between Work and Personal', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  await expect(page.locator('#nav .links li.active a')).toHaveText('Projects');
  await expect(page.locator('#nav .links a')).toHaveText(['About', 'Work', 'Projects', 'Personal', 'Travel']);
  await expect(page.locator('.app-card h2')).toHaveText(['SquashBot', 'Nag-bot', 'Finance tracker', 'Travel Packing', 'Mono Squash']);
  await expect(page.locator('.app-why')).toHaveCount(5);
  await expect(page.locator('.app-demo__reset')).toHaveCount(4);
  await expect(page.locator('.app-demo__skip')).toHaveCount(4);
  await expect(page.locator('#finance-tracker .f-top')).not.toContainText('Sample');
  await expect(page.locator('#nag-bot a.app-card__repo')).toHaveAttribute('href', 'https://github.com/nicholas-wan/tele-nagbot');
  // The private demo may link back to the on-page chooser only.
  await expect(page.locator('#finance-tracker a:not(.app-demo__skip)')).toHaveCount(1);
  await expect(page.locator('#finance-tracker .pj-up')).toHaveAttribute('href', '#side-projects');
  await expect(page.locator('.site-pager__link--previous')).toHaveAttribute('href', 'work');
  await expect(page.locator('.site-pager__link--next')).toHaveAttribute('href', 'personal');
});

test('Phone frames fit with reset, avoid overflow, and let scroll escape the list', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 659 });
  await page.goto('/projects');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  // Phones drop the floating return-to-top: it sat on the demos' buttons.
  await expect(page.locator('#return-to-top')).toBeHidden();
  const frames = await page.locator('.app-card:has(.app-demo)').evaluateAll(cards => cards.map(card => {
    const rect = selector => card.querySelector(selector).getBoundingClientRect();
    return { id: card.id, intro: rect('.app-card__intro').bottom, foot: rect('.app-card__foot').bottom,
      phone: rect('.app-phone').top, height: rect('figure.app-card__demo').height };
  }));
  expect(frames.map(frame => frame.id)).toEqual(['squashbot', 'nag-bot', 'finance-tracker', 'travel-packing']);
  for (const frame of frames) {
    expect(frame.intro, frame.id).toBeLessThan(frame.phone);
    expect(frame.height, frame.id).toBeGreaterThan(0);
    expect(frame.height, frame.id).toBeLessThan(659);
    expect(frame.foot, frame.id).toBeLessThan(frame.phone + 2);
  }
  const list = page.locator('.pk-scroll');
  await page.locator('#travel-packing .app-demo').scrollIntoViewIfNeeded();
  await expect(page.locator('.pk-cname')).toHaveCount(3);
  await list.evaluate(e => { e.scrollTop = e.scrollHeight; });
  // Older WebKit omits this property and uses its normal page scroll chaining.
  expect(await list.evaluate(e => getComputedStyle(e).getPropertyValue('overscroll-behavior-y'))).toMatch(/^(auto|)$/);
  const b = await list.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 20);
});

test('Squash booking updates the court Mini App and resets', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  const app = page.locator('#squashbot');
  await app.locator('.sq-chip').first().click();
  await expect(app.locator('[data-chat]')).toContainText('Confirm this squash booking');
  await app.getByRole('button', { name: 'Add booking', exact: false }).click();
  await expect(app.locator('[data-pm]')).toContainText('C4');
  await expect(app.locator('[data-chat]')).toContainText('Tomorrow · 9pm · C4 · 1 slot');
  await expect(app.locator('[data-chat] .sq-m--bot')).toHaveCount(2);
  await app.locator('[data-mini="courts"]').click();
  await expect(app.locator('.sq-mini')).toContainText('Court 4');
  await app.locator('.sq-mini [data-mk="tab"]').click();
  await expect(app.locator('.sq-mini')).toContainText('You owe Nicholas');
  await page.keyboard.press('Escape');
  await expect(app.locator('.sq-mini')).toBeHidden();
  await app.getByRole('button', { name: 'Start over SquashBot' }).click();
  await expect(app.locator('[data-pm]')).not.toContainText('C4');
});

test('SquashBot keeps the board, capacity indicators and Join or Undo in sync', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects#squashbot');
  const app = page.locator('#squashbot'), pin = app.locator('[data-pm]');
  const board = app.locator('[data-chat] .sq-tx').first(), mini = app.locator('.sq-mini');
  await expect(pin).toHaveText(/^📌 Courts .*C1 · 2 slots .*C2 · full .*C3 · 1 slot$/);
  await expect(board.locator('b').first()).toHaveText('Courts');
  await app.locator('[data-chat] [data-a="c"]').click();
  const courts = mini.locator('.sq-mr:has(.sq-date)'), first = courts.first();
  await expect(courts.locator('.sq-seats')).toHaveText(['2 slots left', 'No slots left', '1 slot left']);
  for (const [index, free] of [2, 0, 1].entries()) {
    await expect(courts.nth(index).locator('.sq-pips i')).toHaveCount(3);
    await expect(courts.nth(index).locator('.sq-pips .free')).toHaveCount(free);
  }
  await expect(courts.nth(1).getByRole('button')).toHaveCount(0);
  await first.getByRole('button', { name: 'Join' }).click();
  const receipt = mini.locator('.sq-confirm');
  await expect(receipt).toContainText('You are in.');
  await expect(first.locator('.sq-seats')).toHaveText('You’re in · 1 left');
  await expect(first.locator('.sq-pips .free')).toHaveCount(1);
  await expect(first.getByRole('button', { name: 'Leave' })).toBeVisible();
  await expect(pin).toContainText('C1 · 1 slot');
  await expect(board).toContainText('C1 · 1 slot');
  await receipt.getByRole('button', { name: /Undo/ }).click();
  await expect(receipt).toContainText('You are out. Your slot is free again.');
  await expect(receipt.getByRole('button', { name: /Undo/ })).toHaveCount(0);
  await expect(first.locator('.sq-pips .free')).toHaveCount(2);
  await expect(first.getByRole('button', { name: 'Join' })).toBeVisible();
  await expect(pin).toContainText('C1 · 2 slots');
  await expect(board).toContainText('C1 · 2 slots');
  await receipt.getByRole('button', { name: 'Dismiss confirmation' }).click();
  await expect(receipt).toHaveCount(0);
});

test('Nag snooze, shared credit and half sheet work', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  await show(page, 'nag-bot');
  const app = page.locator('#nag-bot');
  await app.getByRole('button', { name: 'Snooze…', exact: false }).click();
  await app.getByRole('button', { name: '30m', exact: true }).click();
  await expect(app.locator('.n-live')).toContainText('Snoozed');
  await expect(app.locator('.n-pinmsg')).toHaveText('🐾 Chores · all caught up');
  await app.getByRole('button', { name: 'Done together', exact: false }).click();
  await expect(app.locator('.n-live')).toContainText('Nicholas & DodgerBlueee');
  await expect(app.locator('.n-pinmsg')).not.toContainText('nagging');
  await app.locator('.n-pinbtn').click();
  await expect(app.locator('.n-sheet')).toBeVisible();
  // A half sheet: well under the phone's height, whatever size the phone is drawn at.
  expect((await app.locator('.n-sheet').boundingBox()).height).toBeLessThan((await app.locator('.app-demo').boundingBox()).height * 0.65);
  await page.keyboard.press('Escape');
  await expect(app.locator('.n-pinbtn')).toBeFocused();
  await app.getByRole('button', { name: 'Start over Nag-bot' }).click();
  await expect(app.locator('.n-live')).toContainText('nag #2');
  await expect(app.locator('.n-pinmsg')).toHaveText('🐾 Chores · 1 due now');
});

test('Nag-bot groups illustrated chores and carries a quick Done into the pin and Stats', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects#nag-bot');
  const app = page.locator('#nag-bot'), sheet = app.locator('.n-sheet');
  const board = app.locator('.n-live .n-bubble').first();
  await expect(board).toContainText('Chores · 1 due now');
  await app.locator('.n-pinbtn').click();
  await expect(sheet.locator('.n-group')).toHaveText(['Due now 1', 'Upcoming 4']);
  await expect(sheet.locator('.n-emo svg')).toHaveCount(5);
  await expect(sheet.locator('.n-emo').first()).toHaveCSS('background-color', 'rgb(155, 117, 82)');
  await sheet.locator('[data-act="chore"][data-arg="poop"]').click();
  await expect(sheet.locator('.n-h')).toContainText('clear poop');
  await expect(sheet.locator('.n-h .n-emo svg')).toBeVisible();
  await expect(sheet.locator('.n-fam .n-emo svg')).toHaveCount(3);
  await sheet.locator('.n-sleft').click();
  await sheet.getByRole('button', { name: 'Stats' }).click();
  await expect(sheet.locator('.n-person .n-count')).toHaveText(['5', '4']);
  await sheet.getByRole('button', { name: 'Chores', exact: true }).click();
  await sheet.getByRole('button', { name: 'Done: wash the litter box' }).click();
  await expect(sheet.locator('.n-calm')).toContainText('All caught up');
  await expect(sheet.locator('.n-group')).toHaveText(['Upcoming 5']);
  await expect(app.locator('.n-pinmsg')).toHaveText('🐾 Chores · all caught up');
  await expect(board).toContainText('Chores · all caught up');
  await sheet.getByRole('button', { name: 'Stats' }).click();
  await expect(sheet.locator('.n-person .n-count')).toHaveText(['5', '5']);
  await expect(sheet.locator('.n-label').first()).toContainText('8 done');
  await expect(sheet.locator('.n-sec').last().locator('.n-emo svg')).toHaveCount(4);
});

test('Finance overview opens renewals and the net worth view independently of the last wealth selection', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects#finance-tracker');
  const app = page.locator('#finance-tracker .fd');
  await app.locator('summary').filter({hasText:'Coming up'}).click();
  await expect(app.getByText('Home insurance')).toBeVisible();
  await app.locator('.f-tab[data-tab="wealth"]').click();
  await app.getByRole('button', { name: 'Investments', exact: true }).click();
  await app.locator('.f-tab[data-tab="overview"]').click();
  await expect(app.getByText('Home insurance')).toBeHidden();
  await app.getByRole('button', { name: 'Net worth' }).click();
  await expect(app.locator('.f-title')).toHaveText('Wealth');
  await expect(app.getByRole('button', { name: 'Net worth' })).toHaveAttribute('aria-pressed', 'true');
  await expect(app.getByRole('slider')).toBeVisible();
});

test('Finance keeps the chosen tab on a second tap, the comparison open between months, and income in line with its statements', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // In January the year on show is over, so its forecast and floor are what was paid.
  await page.clock.install({ time: new Date('2027-01-10T10:00:00') });
  await page.goto('/projects#finance-tracker');
  const app = page.locator('#finance-tracker .fd');
  await app.locator('.f-compare summary').click();
  await app.locator('.f-picker select').selectOption('1');
  await expect(app.locator('.f-compare')).toHaveAttribute('open', '');
  for (const [tab, name] of [['wealth', 'Income'], ['wealth', 'Investments'], ['insurance', 'Partner'], ['activity', 'Games']]) {
    await app.locator(`.f-tab[data-tab="${tab}"]`).click();
    const button = app.locator('.f-seg').getByRole('button', { name, exact: true });
    await button.click(); await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  // Home's filters still clear on a second tap.
  await app.locator('.f-tab[data-tab="home"]').click();
  const covered = app.getByRole('button', { name: /^Covered/ });
  await covered.click(); await covered.click();
  await expect(app.locator('.f-scroll .f-tr')).toHaveCount(5);
  await app.locator('.f-tab[data-tab="wealth"]').click();
  await app.getByRole('button', { name: 'Income', exact: true }).click();
  const tiles = app.locator('.f-stats').first().locator('span');
  await expect(tiles.nth(0)).toContainText('S$38,770');
  await expect(tiles.nth(1)).toContainText('S$38,770');
});

test('Finance follows the selected statement through categories and keeps current balances separate', CHROMIUM_ONLY, async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/projects#finance-tracker');
  const app = page.locator('#finance-tracker .fd');
  const earlier = app.getByRole('button',{name:'Previous statement'});
  const later = app.getByRole('button',{name:'Next statement'});
  const total = app.locator('[data-tab=spending] .f-rv');
  await expect(later).toBeDisabled();
  const initial = await total.innerText();
  await earlier.click();
  await expect(total).not.toHaveText(initial);
  await expect(app.locator('.f-fig')).toHaveText('S$123,456');
  await earlier.click();
  await expect(earlier).toBeDisabled();
  await later.click();
  const month = await app.locator('.f-picker :checked').innerText();
  await app.locator('[data-tab=spending]').click();
  await expect(app.locator('.f-hint')).toContainText(month);
  const food = app.locator('.c-food .f-rv');
  await expect(food).toHaveText('S$305');
  await food.click();
  await expect(app.locator('.f-hint')).toContainText(month);
  await expect(app.locator('.f-sum')).toHaveText(/^S\$304\./);
  await app.locator('.f-tab[data-tab=wealth]').click();
  const chart = app.getByRole('slider');
  const cash = app.locator('.f-legend [data-group="0"]');
  await expect(cash).toContainText('S$20,096');
  await cash.click();
  await expect(cash).toHaveAttribute('aria-pressed','true');
  await chart.press('ArrowLeft');
  await expect(cash).not.toContainText('S$20,096');
  await expect(app.locator('.f-fig')).toHaveText('S$122,210');
  await app.getByRole('button',{name:'Hide amounts'}).click();
  await expect(chart).toHaveAttribute('aria-valuetext', /hidden/);
  await expect(cash).not.toHaveAccessibleName(/20,096/);
  await expect(cash.locator('.f-d')).toBeHidden();
});

test('Finance chart, masking, drill-down and the five phone tabs reset independently', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  await show(page, 'finance-tracker');
  // The phone's own figure: the laptop beside it (wide screens) copies the same page.
  const app = page.locator('#finance-tracker figure.app-card__demo');
  await app.scrollIntoViewIfNeeded();
  const chart = app.getByRole('slider');
  await chart.focus(); await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuenow', '10');
  await app.getByRole('button', { name: 'Hide amounts' }).click();
  await expect(app.getByRole('button', { name: 'Show amounts' })).toHaveAttribute('aria-pressed', 'true');
  await app.getByRole('button', { name: /Key spending/ }).click();
  await expect(app.locator('.f-key')).toHaveCount(5);
  await app.locator('.f-key').first().click();
  await expect(app.locator('.f-tr').first()).toBeVisible();
  await app.locator('.f-back').click();
  await app.locator('.f-back').click();
  await app.getByRole('button', { name: /Needs attention/ }).click();
  await expect(app.locator('.f-title')).toHaveText('Possible card testing');
  await expect(app.locator('.c-flag .f-tn > span:first-child')).toHaveText(['Uber', 'Spotify', 'Netflix']);
  for (const name of ['uber', 'spotify', 'netflix']) {
    const logo = app.locator(`.c-flag .f-ini[style*="${name}.png"]`);
    await expect(logo).toBeVisible();
    await logo.evaluate(el => {
      const image = new Image();
      image.src = getComputedStyle(el).backgroundImage.slice(5, -2);
      return image.decode();
    });
  }
  await app.locator('[data-act="risk"]').first().click();
  await expect(app.getByRole('dialog')).toContainText('not a fraud verdict');
  await expect(app.getByRole('dialog')).toHaveAttribute('aria-modal','true');
  await expect(app.getByRole('button', { name: 'I recognize this' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(app.locator('[data-act="risk"]').first()).toBeFocused();
  await expect(app.locator('.f-tab')).toHaveText(['Overview', 'Wealth', 'Insurance', 'Home', 'Activity']);
  await app.locator('.f-tab[data-tab="wealth"]').click();
  await app.getByRole('button', { name: 'Investments', exact: true }).click();
  await expect(app.locator('.f-scroll')).toContainText('numbers tally');
  await app.locator('.f-tab[data-tab="insurance"]').click();
  await app.getByRole('button', { name: 'Partner' }).click();
  await expect(app.locator('.f-scroll .f-why')).toHaveText('Cover short S$40k on death and S$40k on TPD');
  await app.locator('.f-tab[data-tab="home"]').click();
  await app.getByRole('button', { name: /No active cover/ }).click();
  await expect(app.locator('.f-scroll .f-tr')).toHaveCount(1);
  await app.getByRole('button', { name: 'Start over Finance tracker' }).click();
  await expect(app.locator('.f-title')).toHaveText('Overview');
  await expect(app.getByRole('slider')).toHaveAttribute('aria-valuenow', '11');
  await expect(app.getByRole('button', { name: 'Hide amounts' })).toBeVisible();
});

test('Companion devices follow their phones on wide screens and never load on narrow ones', CHROMIUM_ONLY, async ({ page }) => {
  const loads = [];
  page.on('request', (r) => { if (r.url().includes('projects-companions.js')) loads.push(r.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects');
  await show(page, 'finance-tracker');
  const fin = page.locator('#finance-tracker'), flow = fin.locator('.cpf-flow');
  await flow.scrollIntoViewIfNeeded();
  await expect(fin.locator('.cpn--flow')).toBeVisible();
  expect(loads).toHaveLength(1);
  expect(loads[0]).toMatch(/projects-companions\.js\?v=/);
  await expect(flow).toHaveClass(/is-run/);
  await expect(flow.locator('li > span:last-child')).toHaveText(['Bank PDFs downloaded', 'Checked on the PC', 'Synced to the iPhone']);
  await show(page, 'nag-bot');
  const nag = page.locator('#nag-bot');
  await nag.scrollIntoViewIfNeeded();
  await nag.locator('.n-kb button', { hasText: 'Done' }).first().click();
  await expect(nag.locator('.cpl-n')).toContainText('done by Nicholas');
  await show(page, 'squashbot');
  const sq = page.locator('#squashbot');
  await expect(sq.locator('.cpl-n')).toContainText('slots left on Court 1');
  const narrow = await page.context().newPage(), narrowLoads = [];
  // One cold visit for both scripts. projects.js starts both from the same
  // 1100px media query, including when an already open window grows.
  narrow.on('request', r => {
    const file = new URL(r.url()).pathname.split('/').pop();
    if (/^projects-(companions|laptop)\.js$/.test(file)) narrowLoads.push(file);
  });
  await narrow.setViewportSize({ width: 1024, height: 800 });
  await narrow.goto('/projects');
  await narrow.waitForLoadState('load');
  await expect(narrow.locator('.cpn').first()).toBeHidden();
  await expect(narrow.locator('#travel-packing .pkl')).toBeHidden();
  expect(narrowLoads).toHaveLength(0);
  await narrow.setViewportSize({ width: 1366, height: 900 });
  await show(narrow, 'travel-packing');
  await expect(narrow.locator('.pkl-cabin span')).toHaveCount(3);
  await narrow.getByRole('button', { name: 'Extended trip', exact: true }).click();
  await expect(narrow.locator('.pkl-cabin.extended')).toBeVisible();
  await expect(narrow.locator('.pk-status-title')).toHaveText('40 days to go');
  await expect(narrow.locator('.pkl-psay b')).toHaveText('40 days to go');
  expect(narrowLoads.sort()).toEqual(['projects-companions.js', 'projects-laptop.js']);
  await narrow.close();
});

test('Packing laptop follows the phone and resets on wide screens', CHROMIUM_ONLY, async ({ page }) => {
  const loads = [];
  page.on('request', (r) => { if (r.url().includes('projects-laptop.js')) loads.push(r.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects');
  await show(page, 'travel-packing');
  const app = page.locator('#travel-packing'), lap = app.locator('.pkl');
  await app.scrollIntoViewIfNeeded();
  await expect(lap).toBeVisible();
  expect(loads[0]).toMatch(/projects-laptop\.js\?v=/);
  await expect(lap.locator('.pkl-bar > span').first()).toHaveText('7 of 20 packed');
  await app.getByRole('checkbox', { name: 'Passport, essential', exact: true }).check();
  await app.getByRole('button', { name: 'More nights', exact: true }).click();
  await expect(lap.locator('.pkl-bar > span').first()).toHaveText('8 of 20 packed');
  await expect(lap.locator('.pkl-pill')).toContainText('5 nights');
  await expect(lap.locator('.pkl-row.is-packed .pkl-name', { hasText: 'Passport' })).toHaveCount(1);
  await app.getByRole('button', { name: 'Start over Travel Packing' }).click();
  await expect(lap.locator('.pkl-bar > span').first()).toHaveText('7 of 20 packed');
  expect(loads).toHaveLength(1);
});

test('Packing computes quantities, packs essentials, filters and resets', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  await show(page, 'travel-packing');
  const app = page.locator('#travel-packing');
  await app.scrollIntoViewIfNeeded();
  await expect(app.locator('.pk-cname')).toHaveText(['Basics', 'Hygiene', 'Clothes']);
  await app.getByRole('button', { name: 'More nights', exact: true }).click();
  await expect(app.locator('.pk-nlabel')).toHaveText('5 nights');
  await app.getByRole('checkbox', { name: 'Passport, essential', exact: true }).check();
  await expect(app.locator('.pk-plabel')).toContainText('8 of');
  await app.locator('.pk-lc').click();
  await expect(app.locator('[data-id="passport"]')).toHaveCount(0);
  await expect(app.locator('.pk-note')).toContainText('still to pack');
  await app.getByRole('button', { name: 'Start over Travel Packing' }).click();
  await expect(app.locator('.pk-nlabel')).toHaveText('4 nights');
  await expect(app.getByRole('checkbox', { name: 'Passport, essential', exact: true })).not.toBeChecked();
});

test('Previews serialize, resume after swipes and hand over after a tap', CHROMIUM_ONLY, async ({ page }) => {
  // The page's timers run on a test clock, in real time until the last step jumps ahead (22 Dec 2026).
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/projects');
  const app = page.locator('#squashbot .app-demo');
  await app.scrollIntoViewIfNeeded();
  await expect(app).toHaveAttribute('data-playing', '1');
  await expect(page.locator('[data-playing]')).toHaveCount(1);
  await app.dispatchEvent('pointerdown', { pointerId: 1 });
  await expect(page.locator('[data-playing]')).toHaveCount(0);
  await app.dispatchEvent('pointercancel', { pointerId: 1 });
  await expect(app).toHaveAttribute('data-playing', '1');
  // The resumed preview sends the first chip, which then leaves the row; the reader taps the second.
  await app.locator('.sq-chip').nth(1).click();
  await expect(app).toHaveAttribute('data-user', '1');
  await expect(app).not.toHaveAttribute('data-playing', '1');
  // A preview timer left running would press Add 4,100 + 170 ms after the preview resumed, and the pinned list would
  // show the court 450 ms later (preview(), press() and add() in projects.js). The 3.5 s wait here ended before that
  // since 8 Nov 2026, when the press moved from 3,000 ms, so the last check could not fail. 5.5 s of page time spans it.
  await page.clock.runFor(5500);
  await expect(app.locator('.sq-chat')).toContainText('Confirm this squash booking');
  await expect(app.locator('[data-pm]')).not.toContainText('C4');
});

test('A phone preview starts with three quarters visible and plays on through a short scroll', async ({ page }) => {
  // 13 Nov 2026 review: at 85% a 62%-screen flick jumped over a whole preview, and a 160px glance stopped one.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/projects');
  const app = page.locator('#squashbot .app-demo');
  // Clip the top quarter. Clipping the bottom instead let a downward wheel
  // reveal more of the phone and never tested the lower stop threshold.
  await app.evaluate(d => { const r = d.getBoundingClientRect(); scrollBy(0, r.top + r.height * .25); });
  await expect(app).toHaveAttribute('data-playing', '1');
  await expect(app).toBeInViewport({ ratio: .74 });
  await expect(app).not.toBeInViewport({ ratio: .76 });
  await page.mouse.wheel(0, 160);
  await expect(app).not.toBeInViewport({ ratio: .70 });
  await expect(app).toBeInViewport({ ratio: .40 });
  await expect(app).toHaveAttribute('data-playing', '1');
});

test('Desktop: a clicked tab plays at once, and focus in a card ends the carousel', CHROMIUM_ONLY, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects');
  await page.mouse.move(1434, 500);
  await page.locator('.app-rail [role=tab]').nth(2).click();
  await page.locator('#finance-tracker .app-demo').evaluate(d => scrollBy(0, d.getBoundingClientRect().bottom - innerHeight + 12));
  await expect(page.locator('#finance-tracker .app-demo')).toHaveAttribute('data-playing', '1');
  await page.locator('.app-rail [role=tab]').nth(3).click();
  // The hidden Finance preview stops once its card has faded, so Packing's starts within about a second.
  await expect(page.locator('#travel-packing .app-demo')).toHaveAttribute('data-playing', '1', { timeout: 2500 });
  // From here the page's timers run on a test clock, in real time until it is run ahead below (22 Dec 2026).
  await page.clock.install();
  await page.goto('/projects?fresh');
  await page.mouse.move(1434, 500);
  const rail = page.locator('.app-rail');
  await expect(rail).toHaveClass(/is-auto/);
  const link = page.locator('#squashbot a.app-card__repo');
  await link.focus();
  await expect(rail).not.toHaveClass(/is-auto/);
  // A late animationend from the cancelled fill must not advance the rail.
  // Dispatch it explicitly: shortening a cancelled animation and waiting
  // for it cannot exercise projects.js's stale-event guard.
  const tab = rail.locator('[aria-selected=true]');
  const fill = () => tab.evaluate(e => getComputedStyle(e, '::after').animationName);
  expect(await fill()).toBe('none');
  await tab.evaluate(el => el.dispatchEvent(new AnimationEvent('animationend', {
    animationName: 'pj-fill', pseudoElement: '::after', bubbles: true
  })));
  await page.clock.runFor(10000);
  expect(await fill()).toBe('none');
  await expect(rail.locator('[aria-selected=true]')).toHaveAttribute('aria-controls', 'squashbot');
  await expect(page.locator('#squashbot')).toBeVisible();
  await expect(link).toBeFocused();
});

test('Reset hover uses the project colour and demo headings do not change the page outline', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  const reset=page.getByRole('button',{name:'Start over SquashBot'});
  await reset.hover();
  await expect(reset).toHaveCSS('color', 'rgb(106, 178, 242)');
  await expect(page.locator('.app-demo h1, .app-demo h2, .app-demo h3, .app-demo [role="heading"]')).toHaveCount(0);
  await page.locator('.app-demo__skip').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#squashbot-why')).toBeFocused();
});

test('All four demos accept phone-sized interactions without clipped controls', async ({ page }) => {
  await page.setViewportSize({width:393,height:659});
  await page.goto('/projects');
  await page.locator('#squashbot .sq-chip').first().click();
  await page.locator('#squashbot [data-a="y"]').click();
  await expect(page.locator('#squashbot [data-pm]')).toContainText('C4');
  await page.locator('#nag-bot .app-demo').scrollIntoViewIfNeeded();
  await page.locator('#nag-bot').getByRole('button',{name:'Snooze…',exact:false}).click();
  await page.locator('#nag-bot').getByRole('button',{name:'30m',exact:true}).click();
  await expect(page.locator('#nag-bot .n-live')).toContainText('Snoozed');
  await page.locator('#finance-tracker .app-demo').scrollIntoViewIfNeeded();
  await page.locator('#finance-tracker [data-cat="flag"]').click();
  await page.locator('#finance-tracker [data-act="risk"]').first().click();
  await expect(page.locator('#finance-tracker .f-res')).toContainText('Read-only copy');
  await page.locator('#travel-packing .app-demo').scrollIntoViewIfNeeded();
  await page.locator('#travel-packing').getByRole('button',{name:'More nights',exact:true}).click();
  await expect(page.locator('#travel-packing .pk-nlabel')).toHaveText('5 nights');
  await page.locator('#travel-packing').getByRole('checkbox',{name:'Sports Shoes',exact:true}).check();
  await expect(page.locator('#travel-packing .pk-plabel')).toContainText('8 of');
});

test('Desktop shows one project at a time and the rail switches with clicks and arrow keys', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects');
  await expect(page.locator('.app-card:visible')).toHaveCount(1);
  await expect(page.locator('#squashbot')).toBeVisible();
  await page.locator('.app-rail [aria-controls="finance-tracker"]').click();
  await expect(page.locator('#finance-tracker')).toBeVisible();
  await expect(page.locator('#squashbot')).toBeHidden();
  // The phone shortcuts and a card's link back to them stay off the desktop page (from site-smoke, 22 Dec 2026).
  await expect(page.locator('.projects-picker')).toBeHidden();
  await expect(page.locator('#finance-tracker .pj-up')).toBeHidden();
  await expect(page.locator('.app-rail [aria-controls="finance-tracker"]')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#travel-packing')).toBeVisible();
  await expect(page.locator('.app-rail [aria-controls="travel-packing"]')).toBeFocused();
  await page.setViewportSize({ width: 393, height: 659 });
  await expect(page.locator('.app-rail')).toBeHidden();
  await expect(page.locator('.app-card:visible')).toHaveCount(5);
});

test('Desktop opens with the whole phone beside the intro, and switching apps moves nothing', CHROMIUM_ONLY, async ({ page }) => {
  await sideBySide(page, [[1366, 768], [1440, 900], [1024, 768]], async (page, [width, height]) => {
    await page.setViewportSize({ width, height });
    await page.goto('/projects');
    const where = () => page.evaluate(() => [...document.querySelectorAll('.app-rail, .app-card:not([hidden]) :is(.app-phone, h2, .app-card__foot)')].map(e => { const r = e.getBoundingClientRect(); return [e.tagName, Math.round(r.x), Math.round(r.y)]; }));
    const first = await where();
    const phone = await page.locator('#squashbot .app-phone').boundingBox();
    const rail = await page.locator('.app-rail').boundingBox();
    // The phone keeps its 280px drawing, sits below the rail and is whole in the first screen.
    expect(Math.round(phone.width)).toBe(280);
    expect(phone.y).toBeGreaterThan(rail.y + rail.height);
    expect(phone.y).toBeGreaterThanOrEqual(0);
    expect(phone.y + phone.height).toBeLessThanOrEqual(height);
    await page.locator('.app-rail [aria-controls="finance-tracker"]').click();
    expect(await where()).toEqual(first);
    // Down and Up also switch apps.
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#travel-packing')).toBeVisible();
    expect(await where()).toEqual(first);
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#finance-tracker')).toBeVisible();
    await page.evaluate(() => { location.hash = '#nag-bot'; });
    await expect(page.locator('#nag-bot')).toBeVisible();
    await page.evaluate(() => scrollTo(0, 0));
    expect(await where()).toEqual(first);
  });
});

test('Desktop tabs keep their positions and underline the chosen project', CHROMIUM_ONLY, async ({ page }) => {
  const looks = page => page.evaluate(() => [...document.querySelectorAll('.app-rail [role=tab]')].map(t => {
    const s = getComputedStyle(t), b = getComputedStyle(t.querySelector('b')), v = getComputedStyle(t.querySelector('svg')), line = getComputedStyle(t, '::before'), fill = getComputedStyle(t, '::after');
    const box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
    return { rows: [box(t), box(t.querySelector('svg')), box(t.querySelector('b'))], on: t.getAttribute('aria-selected') === 'true',
      box: [s.borderTopWidth, s.backgroundColor, s.boxShadow], name: [b.color, b.fontWeight], thumb: [v.opacity, v.boxShadow, v.outlineStyle, v.filter],
      line: [line.height, line.backgroundColor], fill: [fill.height, fill.backgroundColor, fill.animationName], accent: s.getPropertyValue('--app').trim() };
  }));
  const rgb = hex => `rgb(${hex.match(/\w\w/g).map(h => parseInt(h, 16)).join(', ')})`;
  await sideBySide(page, [[1366, 768], [1440, 900]], async (page, [width, height]) => {
    const look = () => looks(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width, height });
    await page.goto('/projects');
    await page.mouse.move(width - 5, height - 5);
    await expect(page.locator('.app-rail video')).toHaveCount(0);
    await expect(page.locator('.app-rail svg')).toHaveCount(5);
    expect(await page.locator('.app-rail svg').evaluateAll(icons => icons.every(i => i.getBBox().width > 0 && i.getBBox().height > 0))).toBe(true);
    // The page suppresses all animations while the initial styles settle.
    await expect(page.locator('body')).not.toHaveClass(/is-preload/);
    let rows = await look();
    expect(rows[0].on).toBe(true);
    const spacing = await page.locator('.app-rail__tab').evaluateAll(tabs => {
      const boxes = tabs.map(tab => tab.getBoundingClientRect());
      const gaps = boxes.slice(1).map((box, i) => box.left - boxes[i].right);
      return { spread: Math.max(...gaps) - Math.min(...gaps), clearance: boxes[0].bottom - tabs[0].querySelector('svg').getBoundingClientRect().bottom };
    });
    expect(spacing.spread).toBeLessThan(1);
    expect(spacing.clearance).toBeLessThanOrEqual(16);
    expect(rows[0].line[0]).toBe('2px');
    expect(rows[0].line[1]).not.toBe(rgb(rows[0].accent));
    expect(rows[0].fill).toEqual(['2px', rgb(rows[0].accent), 'pj-fill']);
    for (const r of rows.slice(2)) expect(r.thumb).toEqual(rows[1].thumb);
    const first = rows.map(r => r.rows);
    for (const id of ['nag-bot', 'finance-tracker', 'travel-packing', 'squashbot']) {
      await page.locator(`.app-rail [aria-controls="${id}"]`).click();
      await page.mouse.move(width - 5, height - 5);
      rows = await look();
      // Nothing moves when the selection changes.
      expect(rows.map(r => r.rows)).toEqual(first);
      for (const r of rows) {
        // No boxes: no border, fill or ring on any row.
        expect(r.box).toEqual(['0px', 'rgba(0, 0, 0, 0)', 'none']);
        if (r.on) {
          expect(r.name).toEqual(['rgb(255, 255, 255)', '650']);
          expect(r.thumb[0]).toBe('1');
          expect(r.line).toEqual(['2px', rgb(r.accent)]);
        } else {
          expect(r.name).toEqual(['rgb(187, 192, 200)', '500']);
          expect(r.thumb).toEqual(['0.82', 'none', 'none', 'none']);
          expect(r.line[0]).toBe('auto');
        }
      }
    }
    // The artwork brightens without moving its label.
    await page.locator('.app-rail [aria-controls="nag-bot"]').hover();
    rows = await look();
    expect(rows[1].name).toEqual(['rgb(237, 240, 245)', '500']);
    expect(rows[1].thumb[0]).toBe('1');
  });
});

test('Phones draw the demo as large as the handset allows and keep it with its caption', async ({ page }) => {
  // [viewport, smallest demo width expected]: a small phone keeps 0.88, taller ones grow with the screen.
  // The sizes come from the stylesheet alone, so one load is resized and each size is read in one go (a load and
  // nine readings for each size until 23 Dec 2026).
  await page.setViewportSize({ width: 375, height: 553 });
  await page.goto('/projects');
  for (const [width, height, least, most] of [[375, 553, 263, 265], [393, 659, 281, 300], [430, 746, 330, 345]]) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate(() => ({
      fits: document.documentElement.scrollWidth <= innerWidth, window: [innerWidth, innerHeight],
      apps: ['squashbot', 'travel-packing'].map(id => {
        const box = sel => document.querySelector(`#${id} ${sel}`).getBoundingClientRect();
        return { demo: box('.app-demo').width, figure: box('figure.app-card__demo').height, foot: box('.app-card__foot').bottom, phone: box('.app-phone').y };
      })
    }));
    expect(seen.window).toEqual([width, height]);
    expect(seen.fits).toBeTruthy();
    for (const app of seen.apps) {
      expect(app.demo).toBeGreaterThan(least);
      expect(app.demo).toBeLessThan(most);
      if (height > 553) expect(app.figure).toBeLessThan(height);
      expect(app.foot).toBeLessThan(app.phone + 2);
    }
  }
});

test('A single app heading leads into the demo action and reset on phones and tablets', async ({ page }) => {
  // All five widths are below the desktop layout and differ only in the stylesheet, so one load is resized and each
  // width's cards are read in one go (a load and 16 readings for each width until 23 Dec 2026).
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/projects');
  for (const width of [320, 360, 390, 768, 980]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('.pj-play')).toBeHidden();
    await expect(page.locator('.projects-picker')).toBeVisible();
    const seen = await page.evaluate(() => ({
      fits: document.documentElement.scrollWidth <= innerWidth, window: innerWidth,
      cards: [...document.querySelectorAll('.app-card:has(.app-demo)')].map(app => {
        const foot = app.querySelector('.app-card__foot'), resets = foot.querySelectorAll('.app-demo__reset'), hints = foot.querySelectorAll('.pj-try');
        const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
        return { id: app.id, headings: app.querySelectorAll('h2').length, pictures: foot.querySelectorAll('img').length,
          resets: resets.length, hints: hints.length, reset: box(resets[0]), hint: box(hints[0]) };
      })
    }));
    expect(seen.window).toBe(width);
    expect(seen.cards).toHaveLength(4);
    for (const { id, headings, pictures, resets, hints, reset, hint } of seen.cards) {
      expect([headings, pictures, resets, hints], id + ' at ' + width).toEqual([1, 0, 1, 1]);
      expect(reset.width * reset.height, id + ' at ' + width).toBeGreaterThan(0);
      expect(hint.width * hint.height, id + ' at ' + width).toBeGreaterThan(0);
      expect(reset.x).toBeGreaterThan(hint.x + hint.width);
      expect(reset.y).toBeLessThan(hint.y + hint.height);
      expect(reset.y + reset.height).toBeGreaterThan(hint.y);
      expect(reset.x + reset.width).toBeLessThanOrEqual(width);
    }
    expect(seen.fits).toBeTruthy();
  }
});

test('The four demo shortcuts open their advertised views and leave reset available', async ({ page }) => {
  await sideBySide(page, [390, 1366], async (page, width) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await page.goto('/projects');
    for (const [id, result] of [
      ['squashbot', '.sq-mini'],
      ['nag-bot', '.n-sheet'],
      ['finance-tracker', '.f-tab[data-tab="wealth"][aria-pressed="true"]'],
      ['travel-packing', '.pk-lc[aria-pressed="true"]']
    ]) {
      await show(page, id);
      const app = page.locator('#' + id);
      const shortcut = app.locator('.pj-try');
      if (id === 'finance-tracker') await expect(shortcut).toHaveText('View sample data');
      if (id === 'squashbot') {
        await app.locator('[data-pin]').click();
        await expect(app.locator('.sq-pinbtn')).toHaveAttribute('data-mini', 'tab');
      }
      await shortcut.click();
      await expect(app.locator(result)).toBeVisible();
      if (id === 'squashbot') {
        await expect(app.locator('[data-mk="courts"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(app.locator('.sq-pinbtn')).toHaveAttribute('data-mini', 'tab');
      } else if (id === 'travel-packing') {
        await shortcut.click();
        await expect(app.locator(result)).toBeVisible();
        await app.locator('.pk-lc').click();
        await expect(app.locator(result)).toBeHidden();
        await shortcut.click();
      }
      await expect(app.locator('.app-demo')).toBeInViewport({ ratio: .95 });
      await app.locator('.app-demo__reset').click();
      await expect(app.locator(result)).toBeHidden();
    }
  });
});

test('Desktop rotation can be stopped and a chosen project survives reload', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const rail = page.locator('.app-rail');
  await page.getByRole('button', { name: 'Pause rotation' }).click();
  await expect(rail).not.toHaveClass(/is-auto/);
  await page.getByRole('button', { name: 'Play rotation' }).click();
  await expect(rail).toHaveClass(/is-auto/);
  await show(page, 'nag-bot');
  await expect(page).toHaveURL(/#nag-bot$/);
  // Exercise the live preference change on the initialized page. After a
  // reload the tab can be visible before the first media-query notification.
  const play = page.locator('.pj-play');
  await expect(play).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(play).toHaveJSProperty('hidden', true);
  await expect(play).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(play).toBeVisible();
  await page.reload();
  await expect(page.locator('#nag-bot')).toBeVisible();
  await expect(rail.locator('[aria-controls="nag-bot"]')).toHaveAttribute('aria-selected', 'true');
  await expect(rail).toBeInViewport({ ratio: .95 });
  await expect(rail).not.toHaveClass(/is-auto/);
});

test('More features draws larger pictures, keeps a phone on every card, and pages with arrows where the row scrolls', async ({ page }) => {
  await sideBySide(page, [[390, 844, 3], [1024, 768, 2], [1440, 900, 0]], async (page, [width, height, pages]) => {
    await page.setViewportSize({ width, height });
    await page.goto('/projects');
    const more = page.locator('#squashbot .app-more'), nav = more.locator('.mf-nav'), cards = more.locator('li');
    await expect(cards).toHaveCount(3);
    if (width <= 980) {
      await expect(cards.first()).toBeHidden();
      await more.getByRole('button', { name: /Court bookings.*3 screenshots/ }).click();
    } else {
      await expect(more.locator('.mf-toggle')).toHaveCount(0);
    }
    await more.scrollIntoViewIfNeeded();
    const picture = cards.first().locator('img');
    await expect(picture).toBeVisible();
    const img = await picture.boundingBox();
    if (!pages) {
      // Three across inside the column, each picture filling its card.
      await expect(nav).toBeHidden();
      expect(img.width).toBeGreaterThan(320);
      expect(img.width).toBeLessThanOrEqual(400);
      // The widest window, the last of the three when they ran in turn, also ends without a sideways scroll.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      return;
    }
    if (width < 981) {
      // The picture stays smaller than the demo phone, and the next card peeks.
      expect(img.width).toBeLessThanOrEqual(290);
      expect((await cards.nth(1).boundingBox()).x).toBeLessThan(width);
    }
    await expect(nav).toBeVisible();
    const count = nav.locator('span'), [prev, next] = [nav.getByRole('button', { name: 'Previous features' }), nav.getByRole('button', { name: 'Next features' })];
    await expect(count).toHaveText(`1 / ${pages}`);
    await expect(prev).toBeDisabled();
    // The counter and arrows sit on the heading's centre line.
    const h = await more.locator('h3').boundingBox(), n = await next.boundingBox();
    expect(Math.abs(h.y + h.height / 2 - (n.y + n.height / 2))).toBeLessThan(3);
    await next.click();
    await expect(count).toHaveText(`2 / ${pages}`);
    await expect(prev).toBeEnabled();
    if (pages === 2) await expect(next).toBeDisabled();
    await prev.click();
    await expect(count).toHaveText(`1 / ${pages}`);
  });
});

test('On touch screens a demo list scrolls only after the demo is tapped', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 659 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/projects');
  const app = page.locator('#travel-packing'), list = app.locator('.pk-scroll');
  await app.locator('.app-demo').scrollIntoViewIfNeeded();
  await expect(app.locator('.pk-cname')).toHaveCount(3);
  expect(await list.evaluate(e => getComputedStyle(e).overflowY)).toBe('hidden');
  await app.getByRole('button', { name: 'More nights', exact: true }).tap();
  await expect(app.locator('.app-demo')).toHaveAttribute('data-user', '1');
  expect(await list.evaluate(e => getComputedStyle(e).overflowY)).toBe('auto');
  await context.close();
});

// On a held clock the preview starts 500 ms after the page was last still. A scroll or resize event that lands late
// restarts that wait (WebKit, 3 of 25 runs), so the clock steps on in 50 ms pieces until the preview is playing. The
// steps that follow count from its start and each has more than 50 ms to spare.
async function previewStarts(page, demo) {
  for (let i = 0; i < 20 && await demo.getAttribute('data-playing') !== '1'; i++) await page.clock.runFor(50);
  await expect(demo).toHaveAttribute('data-playing', '1');
}

test('Packing preview keeps what it changes on screen and any part of a row ticks it', async ({ page }) => {
  // The preview's taps are timers, so a held test clock steps to the middle of each state (it ran in real time, about
  // 7 s, until 23 Dec 2026). Counted from the preview's start, the nights read 6 from 2.85 s to 3.55 s and eSIM is
  // ticked from 5.4 s to 6.1 s; the preview ends at 6.5 s (preview() in projects-packing.js, choose() in projects.js).
  // The list's own smooth scrolls (asked for at 1.2 s, 4.3 s and 6.15 s) still run in real time: each wait below
  // allows what the preview allows, from the scroll's request to the end of the state that needs it.
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 393, height: 659 });
  await page.goto('/projects');
  const app = page.locator('#travel-packing'), demo = app.locator('.app-demo');
  await demo.evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - (innerHeight - e.getBoundingClientRect().height) / 2));
  // The demo's code arrives over the network; a preview then starts once the page has been still for 500 ms.
  await expect(demo).toHaveAttribute('data-initialized', '1', { timeout: 15000 });
  await page.clock.runFor(500);
  await previewStarts(page, demo);
  // One frame-by-frame wait checks the words and where they are together.
  const during = (text, timeout) => page.waitForFunction((text) => {
    const d = document.querySelector('#travel-packing .app-demo'), s = d.querySelector('.pk-scroll').getBoundingClientRect();
    const on = (e) => { const r = e && e.getBoundingClientRect(); return !!e && r.height > 0 && r.top >= s.top && r.bottom <= s.bottom; };
    const count = d.querySelector('[data-id="underwear"] output'), note = d.querySelector('.pk-note');
    // The nights change with the stepper and a Clothes count on screen together.
    if (text === '6 nights') return d.querySelector('.pk-nlabel').textContent.trim() === text && on(d.querySelector('.pk-nights')) && on(count) && count.textContent === '7';
    // eSIM is ticked where the reader can see it.
    return note.textContent.includes(text) && on(note) && !d.querySelector('[data-id="esim"]:not(.leaving)');
  }, text, { polling: 'raf', timeout });
  await page.clock.runFor(3200);
  await during('6 nights', 2350);
  await page.clock.runFor(2550);
  await during('5 essentials still to pack', 1800);
  await expect(demo).toHaveAttribute('data-playing', '1');
  await page.clock.runFor(800);
  await expect(demo).not.toHaveAttribute('data-playing', '1');
  await expect.poll(() => app.locator('.pk-scroll').evaluate(e => e.scrollTop)).toBe(0);
  await app.locator('[data-id="passport"] .pk-ti').click();
  await expect(app.getByRole('checkbox', { name: 'Passport, essential', exact: true })).toBeChecked();
});

test('Finance preview shows a flagged charge check, taps Done and back, and rests on Overview with Needs attention pulsing', async ({ page }) => {
  // The preview's taps are timers and its chart sweep counts animation frames, so a held test clock plays its 11 s in
  // five steps (it ran in real time, about 12 s, until 23 Dec 2026). Counted from the preview's start: the flagged list
  // shows at about 3.9 s, the check at 5.5 s, the sheet is gone by 9.5 s, Overview returns at 10.3 s and the preview
  // ends at 11 s (play() in projects-finance.js, choose() in projects.js). Each step lands inside the next state.
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/projects');
  const app = page.locator('#finance-tracker'), demo = app.locator('figure.app-card__demo .app-demo');
  await demo.evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - (innerHeight - e.getBoundingClientRect().height) / 2));
  // The demo's code arrives over the network; a preview then starts once the page has been still for 500 ms.
  await expect(demo).toHaveAttribute('data-initialized', '1', { timeout: 15000 });
  await expect(demo).not.toHaveAttribute('data-playing', '1');
  await page.clock.runFor(500);
  await previewStarts(page, demo);
  const title = demo.locator('.f-title');
  await expect(title).toHaveText('Overview');
  await page.clock.runFor(4700);
  await expect(title).toHaveText('Possible card testing');
  await expect(demo.locator('.f-sheet-wrap')).toBeHidden();
  await page.clock.runFor(1500);
  await expect(demo.locator('.f-sheet')).toContainText('Medium priority check');
  // The read-only note is for readers who tap; the preview drops it, and the drawer hugs its content.
  expect(await demo.locator('.f-res').evaluate(e => getComputedStyle(e).display)).toBe('none');
  const [sheetTop, phoneMid] = await demo.evaluate(d => [d.querySelector('.f-sheet').getBoundingClientRect().top, (r => r.top + r.height / 2)(d.getBoundingClientRect())]);
  expect(sheetTop).toBeGreaterThan(phoneMid);
  // Drawn at 0.9 so no Finance text lands under 10px on a phone (0.8 put 42% of it there).
  const sizes = await demo.evaluate(d => [...d.querySelectorAll('.fd *')].filter(e => e.offsetHeight && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
    .map(e => parseFloat(getComputedStyle(e).fontSize) * e.getBoundingClientRect().height / e.offsetHeight));
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(10);
  await page.clock.runFor(3750);
  await expect(demo.locator('.f-sheet-wrap')).toBeHidden();
  await expect(title).toHaveText('Possible card testing');
  await page.clock.runFor(850);
  await expect(title).toHaveText('Overview');
  await expect(demo).toHaveAttribute('data-playing', '1');
  await page.clock.runFor(200);
  await expect(demo).not.toHaveAttribute('data-playing', '1');
  await expect(demo.locator('.f-sheet-wrap')).toBeHidden();
  await expect(demo.locator('.f-tab[data-tab="overview"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await demo.locator('.is-bad .f-badge').evaluate(e => getComputedStyle(e).animationName)).toBe('f-beacon');
});

test('Desktop carousel holds only for the phone or the rail, and follows the hash', CHROMIUM_ONLY, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/projects');
  const rail = page.locator('.app-rail');
  await page.locator('#squashbot .app-demo').scrollIntoViewIfNeeded();
  // The first card is simply there; only a card that replaces another fades in.
  expect(await page.locator('#squashbot').evaluate(e => e.getAnimations().length)).toBe(0);
  // The pointer on the reasons no longer stops it; on the phone it does.
  await page.locator('#squashbot .app-why').first().hover();
  await expect(rail).toHaveClass(/is-auto/);
  await expect(rail).not.toHaveClass(/is-hold/);
  await page.locator('#squashbot .app-phone').hover();
  await expect(rail).toHaveClass(/is-hold/);
  await page.evaluate(() => { location.hash = '#nag-bot'; });
  await expect(page.locator('#nag-bot')).toBeVisible();
  await expect(page.locator('#squashbot')).toBeHidden();
  await expect(page.locator('.app-rail [aria-controls="nag-bot"]')).toHaveAttribute('aria-selected', 'true');
  await expect(rail).toHaveClass(/is-turn/);
});

test('Nag-bot and Finance dates follow the calendar, whatever today is', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-03-03T10:00:00') });
  await page.goto('/projects');
  // Wed 3 Mar 2027: Nag-bot's now is Sun 28 Feb, and Finance's statements run to Sun 28 Feb.
  await show(page, 'nag-bot');
  const nag = page.locator('#nag-bot');
  await nag.locator('.n-pinbtn').click();
  await nag.locator('[data-act="tab"][data-arg="stats"]').click();
  await expect(nag.locator('.n-label').first()).toHaveText(/^Week of Feb 22 · /);
  await expect(nag.locator('.n-app')).toContainText('Nicholas · Feb 28, 7:05 PM');
  await expect(nag.locator('.n-app')).toContainText('DodgerBlueee · Feb 27, 9:12 PM');
  // The lock screens (1100px and up) date themselves the same way: Nag-bot's Sunday, SquashBot's coming Friday.
  await nag.locator('.cpn--lock').scrollIntoViewIfNeeded();
  await expect(nag.locator('.cpl-d')).toHaveText('Sunday 28 February');
  await show(page, 'squashbot');
  await page.locator('#squashbot .cpn--lock').scrollIntoViewIfNeeded();
  await expect(page.locator('#squashbot .cpl-d')).toHaveText('Friday 5 March');
  await show(page, 'nag-bot');
  await show(page, 'finance-tracker');
  const fin = page.locator('#finance-tracker');
  await expect(fin.locator('.f-scroll')).toContainText('Feb 2027 against typical');
  await expect(fin.locator('.f-compare summary span')).toHaveText('Dec 2026–Feb 2027');
  await expect(fin.locator('.f-axis')).toHaveText('Mar ’26Feb ’27');
  await fin.locator('[data-cat="flag"]').click();
  await expect(fin.locator('.f-scroll .f-hint')).toHaveText('Sat 27 Feb · tap a charge for its check');
  await fin.locator('.f-tab[data-tab="activity"]').click();
  await expect(fin.locator('.f-day').first()).toHaveText('Sun 28 Feb');
  await fin.locator('.f-tab[data-tab="home"]').click();
  await expect(fin.locator('.f-scroll')).toContainText('Ends 2 Jun 2027');
  await expect(fin.locator('.f-scroll')).toContainText('Expired · 9 Dec 2026');
  await fin.locator('.f-tab[data-tab="wealth"]').click();
  await fin.getByRole('button', { name: 'Income' }).click();
  await expect(fin.locator('.f-scroll')).toContainText('2027 take-home pay so farS$6,590');
  await fin.getByRole('button', { name: 'Investments', exact: true }).click();
  await expect(fin.locator('.f-scroll')).toContainText('statement to 28 Feb 2027');
});

test('SquashBot dates start from the coming Friday, whatever today is', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T10:00:00') });
  await page.goto('/projects');
  const app = page.locator('#squashbot');
  // Wed 30 Dec 2026: the demo's Friday is 1 Jan 2027, and nothing in it is in the past.
  await expect(app.locator('[data-chat]')).toContainText('Sun 3 Jan · 10am–12pm · C1');
  await expect(app.locator('[data-pm]')).toContainText('Tue 5 Jan · 8pm · C2 · full');
  await expect(app.locator('[data-pm]')).toContainText('Thu 7 Jan · 7pm–8:30pm · C3 · 1 slot');
  await app.locator('.sq-chip', { hasText: 'court four sunday' }).click();
  await expect(app.locator('[data-chat]')).toContainText('Sun, 3 Jan 2027');
  await app.locator('[data-mini="courts"]').first().click();
  await expect(app.locator('.sq-mini .sq-date b')).toHaveText(['3', '5', '7']);
  await app.locator('.sq-mini [data-mk="tab"]').click();
  await expect(app.locator('.sq-mini')).toContainText('Court 4 · 29 Dec · 8pm–9pm');
});

test('Phones keep the kind line at 12px on one line, and a landscape phone still plays its preview', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    if (width === 320) await page.goto('/projects');
    await page.evaluate(() => document.fonts.ready);
    const kinds = await page.locator('.app-card__kind').evaluateAll(ks => ks.map(k => ({
      size: parseFloat(getComputedStyle(k).fontSize), width: k.clientWidth, over: k.scrollWidth - k.clientWidth
    })));
    expect(kinds).toHaveLength(5);
    for (const kind of kinds) {
      expect(kind.width).toBeGreaterThan(0);
      expect(kind.size).toBeGreaterThanOrEqual(12);
      expect(kind.over).toBeLessThanOrEqual(0);
    }
  }
  // 844x390: the demo is taller than the window, so it counts by the share of the window it fills.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/projects');
  const demo = page.locator('#squashbot figure.app-card__demo .app-demo');
  await demo.evaluate((e) => { const r = e.getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height / 2 - innerHeight / 2); });
  await expect(demo).toHaveAttribute('data-playing', '1', { timeout: 15000 });
});

test('Tab icons move once on hover or keyboard focus and respect reduced motion', CHROMIUM_ONLY, async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects');
  const tabs = page.locator('.app-rail__tab');
  const motion = tab => tab.locator('svg *').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).animationName).filter(n => n !== 'none'));
  for (const [i, action] of ['swing', 'paw', 'rise', 'depart'].entries()) {
    const tab = tabs.nth(i);
    await tab.hover();
    expect(await motion(tab)).toContain(action);
    await expect(tab.locator('b')).toHaveCSS('animation-name', 'none');
  }
  await page.mouse.move(0, 0);
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  expect(await motion(tabs.nth(1))).toContain('paw');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await tabs.nth(3).hover();
  expect(await motion(tabs.nth(3))).toEqual([]);
});

test('Phone picker shows four shortcuts and the first demo before loading feature screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const images = [];
  page.on('request', r => { if (r.resourceType() === 'image') images.push(new URL(r.url()).pathname); });
  await page.route('**/main.js*', async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.continue();
  });
  await page.goto('/projects');
  await page.evaluate(() => document.fonts.ready);
  const actions = page.locator('.pj-go a');
  await expect(actions).toHaveText(['Nag-bot', 'Finance', 'Packing', 'Game']);
  // A short label keeps its project's full name for screen readers (from site-smoke, 22 Dec 2026).
  await expect(page.locator('.projects-picker').getByRole('link', { name: 'Finance tracker', exact: true })).toHaveAttribute('href', '#finance-tracker');
  await expect(page.locator('.projects-picker').getByRole('link', { name: 'Travel Packing', exact: true })).toHaveAttribute('href', '#travel-packing');
  await expect(page.locator('.projects-picker').getByRole('link', { name: 'Mono Squash', exact: true })).toHaveAttribute('href', '#mono-squash');
  await expect(page.locator('#squashbot h2')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#squashbot .app-phone')).toBeInViewport({ ratio: 0.6 });
  expect((await page.locator('.pj-go').boundingBox()).height).toBeLessThanOrEqual(76);
  await expect(actions.locator('img')).toHaveCount(0);
  for (const action of await actions.all()) {
    await expect(action).toBeInViewport({ ratio: 1 });
    await expect(action.locator('span')).toBeVisible();
  }
  expect(images.filter(url => url.endsWith('picker-scenes.svg'))).toHaveLength(1);
  expect(images.filter(url => url.endsWith('cats-4-480.webp'))).toHaveLength(1);
  expect(images.some(url => /squashbot-(mini|slots)/.test(url))).toBe(false);
  const feature = page.locator('#squashbot .app-more li').first();
  const toggle = page.locator('#squashbot .mf-toggle');
  await toggle.scrollIntoViewIfNeeded();
  await expect(feature).toBeHidden();
  expect(images.some(url => /squashbot-(mini|slots)/.test(url))).toBe(false);
  const height = await toggle.evaluate(button => {
    button.click();
    return button.closest('section').querySelector('li').offsetHeight;
  });
  expect(height).toBeGreaterThan(300);
  await expect.poll(() => feature.locator('img').evaluate(e => e.naturalWidth)).toBeGreaterThan(0);
  expect(await feature.evaluate(e => e.offsetHeight)).toBe(height);
});

test('Compact project links keep their artwork and text clear on smaller phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/projects');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 700 });
    const cards = await page.locator('.pj-go a').evaluateAll(links => links.map(link => {
      const card = link.getBoundingClientRect();
      const label = link.querySelector('span').getBoundingClientRect();
      const art = getComputedStyle(link, '::before');
      return { top: card.top, height: card.height, room: card.width - label.width,
        artHeight: parseFloat(art.height), labelHeight: label.height };
    }));
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.top).toBe(cards[0].top);
      expect(card.room).toBeGreaterThan(8);
      expect(card.artHeight).toBeGreaterThan(30);
      expect(card.labelHeight).toBeLessThan(22);
      expect(card.height).toBeGreaterThanOrEqual(48);
      expect(card.height).toBeLessThanOrEqual(76);
    }
  }
});

test.describe('Phone project navigation', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });

  test('All projects restores the site name and chooser without leaving a tile selected', async ({ page }) => {
    await page.goto('/projects');
    const picker = page.locator('.projects-picker');
    const nag = picker.getByRole('link', { name: 'Nag-bot', exact: true });
    const resting = await nag.evaluate(a => getComputedStyle(a).boxShadow);
    await nag.tap();
    await expect(page).toHaveURL(/#nag-bot$/);
    await expect(page.locator('#nag-bot h2')).toBeInViewport();
    await page.locator('#nag-bot .pj-up').tap();
    await expect(page).toHaveURL(/#side-projects$/);
    await expect(page.locator('#header .site-name')).toBeInViewport({ ratio: 1 });
    await expect(picker).toBeInViewport({ ratio: 1 });
    await expect(nag).toHaveCSS('box-shadow', resting);
  });

  test('Each demo keeps its own screenshot toggle and return link on a narrow phone', async ({ page }) => {
    await page.goto('/projects#nag-bot');
    await expect(page.locator('#nag-bot h2')).toBeInViewport();
    await expect(page.locator('.app-phone:visible')).toHaveCount(4);
    await expect(page.locator('.mf-toggle[aria-expanded=false]')).toHaveCount(4);
    for (const card of await page.locator('.app-card:has(.app-demo)').all()) {
      const indicators = card.locator('.demo-status[aria-hidden=true] use');
      await expect(indicators).toHaveAttribute('href', '#pj-status');
      expect(await indicators.evaluate(icon => icon.getBBox().width)).toBeGreaterThan(50);
      const toggle = card.locator('.mf-toggle'), list = card.locator('.app-more ul');
      await expect(toggle).toContainText('3 screenshots');
      await expect(list).toBeHidden();
      await toggle.tap();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(list).toBeVisible();
      await expect(card.locator('.mf-nav')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await toggle.tap();
      await expect(list).toBeHidden();
      await expect(card.locator('.pj-up')).toBeVisible();
    }
    await expect(page).toHaveURL(/#nag-bot$/);
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('#nag-bot .app-more ul')).toBeVisible();
    await expect(page.locator('.mf-toggle')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(page.locator('.mf-toggle[aria-expanded=false]')).toHaveCount(4);
  });
});

test('SquashBot validates clocks, preserves both endpoints and refuses overnight bookings', CHROMIUM_ONLY, async ({ page }) => {
  await page.goto('/projects');
  const app = page.locator('#squashbot');
  const send = async text => {
    await app.locator('.sq-in').fill('court 3 sat ' + text);
    await app.locator('.sq-snd').click();
    await expect(app.locator('.sq-bub').last()).toContainText('court 3 sat ' + text);
  };
  const draft = app.locator('.sq-bub').last();
  for (const bad of ['8:75pm', '13pm', '8pm-9:65pm']) {
    await send(bad);
    await expect(draft).toContainText('What time?');
    await expect(app.locator('.sq-key[data-a=y]')).toHaveCount(0);
  }
  for (const [range, expected] of [['19:00-20:30','7pm–8:30pm'],['8-9:30pm','8pm–9:30pm'],['11-1pm','11am–1pm']]) {
    await send(range);
    await expect(draft).toContainText('Time: ' + expected);
  }
  await send('9pm-12am');
  await app.locator('.sq-key[data-a=y]').click();
  await expect(draft).toContainText('Courts close at 10pm');
  await expect(app.locator('[data-pm]')).not.toContainText('12am');
});

test('bookmarks open the correct project gallery on entry and on a hash change', async ({ page }) => {
  await page.setViewportSize({ width:1366,height:768 });
  await page.goto('/projects#finance-more');
  await expect(page.locator('#finance-more')).toBeInViewport();
  await expect(page.locator('#tab-finance-tracker')).toHaveAttribute('aria-selected','true');
  await page.goto('/projects#packing-more');
  await expect(page.locator('#packing-more')).toBeInViewport();
  await page.setViewportSize({ width:390,height:844 });
  // Let the phone layout land before the hash changes. Without a trace slowing
  // each call, WebKit took the jump while it was still laying out the resize
  // and missed the heading (5 of 15 runs, 23 Dec 2026).
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.goto('/projects#nagbot-more');
  await expect(page.locator('#nagbot-more button')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('#nagbot-more')).toBeInViewport();
  // SquashBot mounts near the viewport. A jump straight to Nag-bot can skip it.
  await page.locator('#squashbot .app-demo').scrollIntoViewIfNeeded();
  for (const selector of ['.sq-tm','.n-who small','.n-date']) {
    const label = page.locator(selector).first();
    await label.scrollIntoViewIfNeeded();
    expect(await label.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
  }
});

test('Finance tabs keep 12px phone labels after scaling and fit the active label', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/projects#finance-tracker');
  const finance = page.locator('#finance-tracker .app-demo');
  await expect(finance).toHaveAttribute('data-initialized', '1');
  const tabs = finance.locator('.f-tab');
  await expect(tabs).toHaveCount(5);
  for (const [width, height] of [[320, 568], [390, 844], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await tabs.first().scrollIntoViewIfNeeded();
    const insurance = tabs.filter({ hasText: 'Insurance' });
    await insurance.click();
    await expect(insurance).toHaveAttribute('aria-pressed','true');
    await expect.poll(() => tabs.evaluateAll(buttons => buttons.length === 5 && buttons.every(button => {
      const size = parseFloat(getComputedStyle(button).fontSize);
      const scale = button.getBoundingClientRect().height / button.offsetHeight;
      return size >= 12 && size * scale >= 11.99 && button.scrollWidth <= button.clientWidth;
    }))).toBe(true);
  }
});

test('Start over clears actions queued before the Finance demo arrives', async ({ page }) => {
  const card = page.locator('#finance-tracker');
  await withHeldRequest(page, '**/projects-finance.js*', async () => {
    // WebKit waits for the delayed module before firing load.
    await page.goto('/projects#finance-tracker', { waitUntil: 'domcontentloaded' });
    await card.locator('.pj-try').click();
    await card.locator('.app-demo__reset').click();
    await expect(card.locator('.app-demo')).toHaveAttribute('aria-busy','true');
  });
  await expect(card.locator('.app-demo')).toHaveAttribute('data-initialized','1');
  const selected = card.locator('.f-tab[aria-pressed=true]');
  await expect(selected).toHaveText('Overview');
  await card.locator('.pj-try').click();
  await expect(selected).toHaveText('Wealth');
});
