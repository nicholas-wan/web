// The squash match for two: two pages, host and guest, and the relay's own code (tools/squash-relay/worker.js)
// run in this process by local.mjs. The real relay is never called.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('./fixtures.cjs');

test.use({ reducedMotion: 'no-preference', viewport: { width: 1200, height: 760 } });

let relay;
test.beforeAll(async ({}, info) => {
  const { start } = await import(pathToFileURL(path.join(__dirname, '../../squash-relay/local.mjs')).href);
  relay = await start(0, new URL(info.project.use.baseURL).origin);
});
test.afterAll(() => relay?.stop());

// The page as built, with another address for the relay in its one place. '' is the option switched off.
async function prepare(page, address = 'ws://127.0.0.1:' + relay.port, warm = false) {
  const seen = { files: [], sockets: [], errors: [], missing: [] };
  page.on('request', r => seen.files.push(new URL(r.url()).pathname));
  // A phrase of the marker's that is asked for and is not there.
  page.on('response', r => { const file = new URL(r.url()).pathname; if (/\/audio\/marker\//.test(file) && !r.ok()) seen.missing.push(file); });
  page.on('websocket', socket => seen.sockets.push(socket.url()));
  page.on('pageerror', e => seen.errors.push(e.message));
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text) { (window.duoWall ||= new Set()).add(text); return draw.apply(this, arguments); };
  });
  await page.addInitScript(([at, warm]) => new MutationObserver((_, watch) => {
    const intro = document.getElementById('intro');
    if (!intro) return;
    intro.dataset.relay = at;
    // Straight to the first serve, but for the test of the warm-up.
    if (!warm) intro.removeAttribute('data-warmup');
    watch.disconnect();
  }).observe(document, { childList: true, subtree: true }), [address, warm]);
  // The match itself, for the tests only: which side this is, the court it draws, and each phrase the marker says.
  await page.route('**/squash-duo.js*', async route => {
    const from = await route.fetch(), text = await from.text(), mark = 'let line, end, last;', says = 'say(s, keys) {';
    for (const piece of [mark, says]) expect(text.split(piece)).toHaveLength(2);
    await route.fulfill({ response: from, body: text.replace(mark, mark + ' window.duoTest = () => end;').replace(says, says + ' (window.duoSaid ||= []).push(...keys);') });
  });
  return seen;
}
const lobby = page => page.locator('dialog.duo[open]');
// The levels, the length, the colour and the row for two are on the first screen.
const popup = page => page.locator('#intro');
const call = page => page.locator('.hero-find__caption').getAttribute('data-call');
async function levels(page) {
  await page.goto('/squash');
  await expect(popup(page)).toHaveAttribute('data-arena', '');
}
async function hosting(page) {
  await levels(page);
  await popup(page).getByRole('button', { name: 'Host a match' }).click();
  const code = lobby(page).locator('output');
  await expect(code).toHaveText(/^[B-DF-HJ-NP-TV-XZ]{4}$/);
  return code.textContent();
}
// Host and guest at one court, the guest in through the link.
async function both(browser, hues = [], warm = false) {
  const open = async hue => {
    const page = await (await browser.newContext()).newPage();
    // A colour picked on an earlier visit.
    if (hue) await page.addInitScript(hue => { localStorage['squash.colour'] ??= hue; }, hue);
    return [page, await prepare(page, undefined, warm)];
  };
  const [[host, a], [guest, b]] = [await open(hues[0]), await open(hues[1])];
  const code = await hosting(host);
  await guest.goto('/squash#' + code);
  for (const page of [host, guest]) await expect.poll(() => page.evaluate(() => !!window.duoTest?.()?.s?.game?.spot)).toBe(true);
  return { host, guest, code, errors: () => [...a.errors, ...b.errors], asked: () => [a, b].map(seen => seen.files.filter(file => /\/audio\/marker\//.test(file))), missing: () => [...a.missing, ...b.missing], close: () => Promise.all([host.context().close(), guest.context().close()]) };
}
const state = page => page.evaluate(() => {
  const { s } = window.duoTest(), g = s.game, cell = name => +document.querySelector(name)?.textContent.match(/\d+/)?.[0];
  return { score: [g.points, g.bot], shown: [cell('.court-score'), cell('.court-bot')], names: ['.court-score', '.court-bot'].map(name => document.querySelector(name)?.textContent.match(/[A-Za-z]+/)?.[0]), away: !!s.away, reel: !!s.reel, shot: g.duoShot, mine: !!g.yours, pause: g.pause, over: !!g.over };
});
// What the marker has said on this screen that names a player.
const named = page => page.evaluate(() => (window.duoSaid || []).filter(key => /p[12]|you|bot|rival/.test(key)));
const until = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 60000, polling: 20 });
// A review that has reached its decision card.
const told = page => page.evaluate(() => { const r = window.duoTest().s.reel; return !!(r?.k && r.told && r.parts[r.i].board); });
// A tab behind another one: the page is told it is hidden and draws nothing.
const cover = (page, on) => page.evaluate(on => {
  Object.defineProperty(document, 'hidden', { get: () => on, configurable: true });
  Object.defineProperty(document, 'visibilityState', { get: () => on ? 'hidden' : 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);
// Whoever serves, serves. The one who receives leaves the ball or plays it. `held` leaves behind what a hold-up
// leaves, on the ball that will be lost: so many seconds lost to the other player on the way to it. A ball that is
// simply missed cannot be reviewed (2.6); a tenth of a second is a question for the referee and too little for a let.
async function point(host, guest, answer, held) {
  const before = await state(host), server = await host.evaluate(() => window.duoTest().s.game.server) ? host : guest, other = server === host ? guest : host;
  await until(server, () => { const { s } = window.duoTest(); return s.waiting || s.game.serving && s.game.server; });
  await server.keyboard.press('j');
  await until(host, n => window.duoTest().s.game.duoShot > n, before.shot);
  await until(other, () => { const g = window.duoTest().s.game; return !g.pause && !g.yours && g.time > .1; });
  // A key of any kind, or two lost points without one would pause the match.
  await other.keyboard.press(answer ? 'j' : 'w');
  // One serve in fifteen or so cannot be returned: it dies in the corner, or the one swing misses on the wall. Then the point is just over.
  if (answer) await until(host, n => { const g = window.duoTest().s.game; return g.duoShot > n + 1 || g.pause > 0; }, before.shot);
  const returned = (await state(host)).shot > before.shot + 1;
  // The host keeps the match: the ball in the air there is the one nobody will play.
  if (held) await host.evaluate(held => { Object.assign(window.duoTest().s.game, held > 0 ? { blocked: held } : held); }, held);
  await until(host, () => { const g = window.duoTest().s.game; return g.pause > 0 && g.w - g.pause > .3; });
  return returned;
}

test('without a relay address the option is not on the page, and a match link does nothing', async ({ page }) => {
  const seen = await prepare(page, '');
  await levels(page);
  await expect(popup(page)).not.toContainText('Two players');
  await expect(popup(page).getByRole('button', { name: /match/ })).toHaveCount(0);
  await page.goto('/404');
  await page.goto('/squash#BCDFGH');
  await expect(page.getByRole('button', { name: 'Play game' })).toBeEnabled();
  await page.evaluate(() => new Promise(done => setTimeout(done, 300)));
  await expect(page.locator('dialog.duo')).toHaveCount(0);
  expect(seen.files.filter(file => /squash-duo/.test(file))).toEqual([]);
  expect(seen.sockets).toEqual([]);
});

test('a match against the bot fetches nothing for two, and the row keeps to its own keys', async ({ page }) => {
  const seen = await prepare(page);
  await levels(page);
  const button = name => popup(page).getByRole(/Best|Amber/.test(name) ? 'radio' : 'button', { name });
  for (const [width, height] of [[1440, 900], [1024, 600], [390, 667]]) {
    await page.setViewportSize({ width, height });
    for (const name of ['Host a match', 'Join a match']) await expect(button(name)).toBeInViewport({ ratio: 1 });
  }
  // Play game, the four levels, then one stop each for the length and the colour, and the row for two.
  await button('Play game').focus();
  for (const name of [/Club/, /Competitive/, /Pro/, /Champion/, 'Best of 3', 'Amber', 'Host a match', 'Join a match']) {
    await page.keyboard.press('Tab');
    await expect(button(name)).toBeFocused();
  }
  for (const [key, name] of [['Shift+Tab', 'Host a match'], ['Shift+Tab', 'Amber'], ['Shift+Tab', 'Best of 3']]) {
    await page.keyboard.press(key);
    await expect(button(name)).toBeFocused();
  }
  // Enter plays the level that is lit.
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog.court-focus')).toBeVisible();
  await page.keyboard.press('j');
  await expect.poll(() => call(page)).toMatch(/Your serve|Bot ·/);
  expect(seen.files.filter(file => /squash-duo|rival|marker\/[\w-]*p[12]/.test(file))).toEqual([]);
  expect(seen.sockets).toEqual([]);
  expect(seen.errors).toEqual([]);
});

test('a phone has no match for two, with or without a match link', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await context.newPage(), seen = await prepare(page);
  await page.goto('/squash#BCDFGH');
  await expect(page.getByRole('button', { name: 'Play game' })).toBeVisible();
  await page.evaluate(() => new Promise(done => setTimeout(done, 300)));
  await expect(page.getByText('Two players')).toHaveCount(0);
  expect(seen.files.filter(file => /squash-duo/.test(file))).toEqual([]);
  await context.close();
});

test('host and guest play points by the link: one score, each is You, and both serve and return', async ({ browser }) => {
  test.slow();
  const { host, guest, errors, asked, missing, close } = await both(browser);
  // The host is Player 1 and the guest Player 2, and each screen says which its player is.
  await expect.poll(() => call(host)).toMatch(/^You are Player 1, amber.*Press J to serve$/);
  await expect.poll(() => call(guest)).toBe('You are Player 2, amber · Rival serves first');
  // The marker opens with the same words on both: "Player 1 to serve, best of three games, love all."
  for (const page of [host, guest]) await expect.poll(() => named(page)).toEqual(['startp1']);
  // Only the server starts.
  await guest.keyboard.press('j');
  await guest.waitForTimeout(300);
  expect((await state(host)).shot).toBe(0);
  const served = new Set(), returned = new Set();
  for (let n = 0; n < 12 && (n < 3 || served.size < 2 || returned.size < 2); n++) {
    const who = await host.evaluate(() => window.duoTest().s.game.server) ? 'host' : 'guest';
    // A returned serve now and then, so that the serve changes hands.
    const answer = !returned.has(who === 'host' ? 'guest' : 'host') || served.size < 2;
    const played = await point(host, guest, answer);
    served.add(who);
    if (played) returned.add(who === 'host' ? 'guest' : 'host');
    const { score } = await state(host);
    await expect.poll(async () => (await state(guest)).score).toEqual([score[1], score[0]]);
    // The board counts up a moment after the call.
    for (const [page, mine] of [[host, score], [guest, [score[1], score[0]]]]) {
      await expect.poll(async () => (await state(page)).shown).toEqual(mine);
      expect((await state(page)).names).toEqual(['You', 'Rival']);
    }
  }
  expect([...served].sort()).toEqual(['guest', 'host']);
  expect([...returned].sort()).toEqual(['guest', 'host']);
  // Nobody is "you", "the bot" or "your rival" to the marker here, and every phrase she was asked for is there.
  for (const files of asked()) {
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter(file => /you|bot|rival/.test(file))).toEqual([]);
    for (const who of ['p1', 'p2']) expect(files).toContain('/assets/audio/marker/' + who + '.mp3');
  }
  expect(missing()).toEqual([]);
  expect(errors()).toEqual([]);
  await close();
});

test('a replay and a review stop both screens and start both again', async ({ browser }) => {
  test.slow();
  const { host, guest, errors, missing, close } = await both(browser);
  const reels = async on => { for (const page of [host, guest]) await expect.poll(async () => (await state(page)).reel, { timeout: 20000 }).toBe(on); };
  await point(host, guest, false);
  await guest.keyboard.press('r');
  await reels(true);
  await expect.poll(() => call(host)).toMatch(/^Replay/);
  // No key from either player ends it (the owner, 25 Dec 2026: "replays and reviews shouldnt be able to be skipped
  // by either player"). It runs to its end and both screens go on together.
  await expect.poll(() => call(guest)).toBe('Replay');
  await host.waitForTimeout(1000);
  for (const [page, keys] of [[host, ['j', 'Escape', 'Enter']], [guest, ['l', 'Escape', ' ']]]) for (const key of keys) await page.keyboard.press(key);
  await host.waitForTimeout(400);
  expect([(await state(host)).reel, (await state(guest)).reel]).toEqual([true, true]);
  await reels(false);
  // That ball was simply missed: neither screen has a case to review.
  expect(await Promise.all([host, guest].map(page => page.evaluate(() => !!window.duoTest().s.case)))).toEqual([false, false]);
  // Why depends on where the ball died: within reach of the guest the marker calls it not up, and says that instead.
  // Asked once the serve is on, so that the prompt for it cannot take the answer's place.
  await until(host, () => window.duoTest().s.game.serving);
  const short = await host.evaluate(() => !!window.duoTest().s.game.short);
  await guest.keyboard.press('v');
  await expect.poll(() => call(guest)).toBe('Nothing to review · ' + (short ? 'Not up calls are final' : 'You were not held up'));
  expect([(await state(host)).reel, (await state(guest)).reel]).toEqual([false, false]);
  await point(host, guest, false, .1);
  await until(guest, () => window.duoTest().s.case && window.duoTest().s.game.reviews[0]);
  const { score } = await state(host);
  await guest.keyboard.press('v');
  await reels(true);
  await expect.poll(() => call(guest)).toBe('Player review · You are Player 2');
  await expect.poll(() => call(host)).toBe('Rival review · Player 2');
  // Nor a review: it goes on to the decision by itself.
  await guest.keyboard.press('j');
  await host.keyboard.press('k');
  for (const page of [host, guest]) await expect.poll(() => call(page), { timeout: 20000 }).toMatch(/^(Decision stands|Overturned) · /);
  expect(await Promise.all([host, guest].map(told))).toEqual([true, true]);
  await reels(false);
  for (const page of [host, guest]) await expect.poll(() => page.evaluate(() => { const g = window.duoTest().s.game; return g.reviews[0] + g.appeals[0]; })).toBe(1);
  await expect.poll(async () => (await state(guest)).score).toEqual((await state(host)).score.slice().reverse());
  expect((await state(host)).score[0]).toBeLessThanOrEqual(score[0]);
  // The owner: "i need audio for player 1 or player 2 as well. player 1 has no reviews remaining". The guest asked, so
  // on both screens the marker says Player 2's review, the ruling, and how many reviews Player 2 has left.
  const heard = await named(host);
  expect(heard[0]).toBe('startp1');
  expect(heard.filter(key => /^ask-/.test(key))).toEqual([expect.stringMatching(/^ask-p2-(yes|no|stroke)$/)]);
  expect(heard.filter(key => /^left-/.test(key))).toEqual([expect.stringMatching(/^left-p2-[01]$/)]);
  expect(heard.filter(key => /you|bot|rival/.test(key))).toEqual([]);
  expect(await named(guest)).toEqual(heard);
  expect(missing()).toEqual([]);
  await point(host, guest, false);
  expect(errors()).toEqual([]);
  await close();
});

// A review of 26 Dec 2026: the guest read "Your side: right" on the left, and the reverse after the swap.
test('in the warm-up for two each screen names the side its player is on, before and after the sides change', async ({ browser }) => {
  const { host, guest, errors, close } = await both(browser, [], true);
  // Where this player stands and the side his wall has named.
  const side = page => page.evaluate(() => [window.duoTest().s.game.you.p[0] > 3.2 ? 'right' : 'left', [...window.duoWall].filter(text => /^Your side/.test(text)).join()]);
  const wall = (word, ...sides) => Promise.all([host, guest].map((page, i) => expect.poll(() => side(page), { timeout: 40000 }).toEqual([sides[i], 'Your side: ' + sides[i]]).then(() => expect.poll(() => page.evaluate(word => window.duoWall.has(word), word)).toBe(true))));
  await wall('WARM-UP', 'right', 'left');
  // The words are off the wall again before the sides change.
  for (const page of [host, guest]) await until(page, () => { const g = window.duoTest().s.game; return g.w - g.warmup.at > 3.5 && !window.duoWall.clear(); });
  await host.evaluate(() => { const k = window.duoTest().s.game.warmup; k.left = k.all / 2; k.tried = true; });
  await wall('SWAP SIDES', 'left', 'right');
  expect(errors()).toEqual([]);
  await close();
});

test('a review of a stroke given to the other player names the rival, and no word on either court is about a bot', async ({ browser }) => {
  test.slow();
  const { host, guest, errors, close } = await both(browser), server = await host.evaluate(() => window.duoTest().s.game.server) ? host : guest;
  // Whoever receives was held up for a second and would have got there: his stroke, and the server asks.
  await point(host, guest, false, { blocked: 1, could: 1, spare: 1 });
  expect((await call(server))).toMatch(/^Stroke/);
  await until(server, () => window.duoTest().s.case?.offer);
  await server.keyboard.press('v');
  await expect.poll(() => told(server), { timeout: 20000 }).toBe(true);
  const [mine, other] = await Promise.all([server, server === host ? guest : host].map(page => page.evaluate(() => [...window.duoWall])));
  expect(mine).toContain('ORIGINAL DECISION');
  expect(mine).toContain('TO RIVAL');
  expect(other).toContain('TO YOU');
  expect([...mine, ...other].filter(text => /\bbot\b/i.test(text))).toEqual([]);
  expect(errors()).toEqual([]);
  await close();
});

// The owner, 25 Dec 2026: "reviews should be seen by two players on hosted". The guest drew a review from its
// own pictures of the rally. A tab that was behind another during the rally, or reloaded after it, had none,
// and showed a still court while the host's screen ran the review.
test('a review is seen on both screens when one was covered during the rally, or reloaded after it', async ({ browser }) => {
  test.slow();
  const { host, guest, errors, close } = await both(browser);
  const film = page => page.evaluate(() => window.duoTest().s.film.length);
  const seen = async (asker, other) => {
    for (const page of [asker, other]) await expect.poll(async () => (await state(page)).reel, { timeout: 20000 }).toBe(true);
    const n = asker === host ? 1 : 2;
    await expect.poll(() => call(asker)).toBe('Player review · You are Player ' + n);
    await expect.poll(() => call(other)).toBe('Rival review · Player ' + n);
    for (const page of [asker, other]) await expect.poll(() => told(page), { timeout: 20000 }).toBe(true);
    for (const page of [asker, other]) expect(await call(page)).toMatch(/^(Decision stands|Overturned) · /);
    for (const page of [asker, other]) await expect.poll(async () => (await state(page)).reel, { timeout: 20000 }).toBe(false);
  };
  // One person, two tabs. The guest's is behind while the host serves, and nobody plays the serve.
  await cover(guest, true);
  await until(host, () => { const { s } = window.duoTest(); return s.waiting || s.game.serving && s.game.server; });
  await host.keyboard.press('j');
  // The serve is in the air, and the guest is held up for a moment on the way to it: a question for the review.
  await until(host, () => { const g = window.duoTest().s.game; return !g.pause && g.shot?.name === 'Serve' && g.time > .1; });
  await host.evaluate(() => { window.duoTest().s.game.blocked = .1; });
  await until(host, () => { const g = window.duoTest().s.game; return g.pause > 0 && g.w - g.pause > .3; });
  // Over to the guest's tab, which asks. The host's is behind now, and its match goes on.
  await cover(host, true);
  await cover(guest, false);
  await until(guest, () => { const { s } = window.duoTest(); return s.case && s.game.pause > 0; });
  // The rally it never drew is there to be shown again.
  expect(await film(guest)).toBeGreaterThan(8);
  await guest.keyboard.press('v');
  await expect.poll(async () => (await state(guest)).reel, { timeout: 20000 }).toBe(true);
  await cover(host, false);
  await seen(guest, host);
  // The host loses the next point and the guest reloads before the host asks.
  await point(host, guest, true, .1);
  await guest.reload();
  await expect.poll(() => guest.evaluate(() => !!window.duoTest?.()?.s?.game?.spot)).toBe(true);
  await guest.keyboard.press('w');
  for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(false);
  await host.keyboard.press('v');
  await seen(host, guest);
  for (const page of [host, guest]) await expect.poll(() => page.evaluate(() => { const g = window.duoTest().s.game; return g.reviews[0] + g.appeals[0]; })).toBe(0);
  expect(errors()).toEqual([]);
  await close();
});

test('the guest can leave and come back by the same link; when the host leaves the match is over', async ({ browser }) => {
  test.slow();
  const { host, guest, code, errors, close } = await both(browser);
  await point(host, guest, false);
  const { score } = await state(host), notes = 'Version ' + await host.evaluate(() => window.heroPictures.version) + ' What’s new';
  await guest.getByRole('button', { name: 'Exit game' }).click();
  await expect(guest.getByRole('button', { name: 'Play game' })).toBeFocused();
  await expect(guest.locator('.hero-find__caption small')).toHaveText('First to 11 against the bot');
  expect(new URL(guest.url()).hash).toBe('');
  await expect.poll(() => call(host)).toBe('Paused · The other player left. The link still works');
  await expect(host.locator('.court-rest')).toHaveText('PausedThe other player left. The link still worksGLow graphics: offQExit gameN' + notes);
  await host.keyboard.press('j');
  await host.waitForTimeout(300);
  expect((await state(host)).away).toBe(true);
  // A new address in the same tab, as when the link is pasted again.
  await guest.evaluate(link => { location.hash = link; }, code);
  await expect.poll(() => guest.evaluate(() => window.duoTest?.()?.s?.game?.points)).toBe(score[1]);
  await expect.poll(async () => (await state(guest)).score).toEqual([score[1], score[0]]);
  await guest.keyboard.press('w');
  for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(false);
  // Escape pauses both and Escape again takes both on, whoever presses it.
  for (const [one, two] of [[host, host], [guest, guest], [host, guest], [guest, host]]) {
    await one.keyboard.press('Escape');
    for (const page of [host, guest]) await expect(page.locator('.court-rest')).toHaveText('PausedJEscResumeGLow graphics: offQExit gameN' + notes);
    await host.waitForTimeout(500);
    await two.keyboard.press('Escape');
    for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(false);
    for (const page of [host, guest]) await expect(page.locator('.court-rest')).toBeEmpty();
    expect((await state(host)).score).toEqual(score);
  }
  await host.keyboard.press('Escape');
  for (const page of [host, guest]) await expect(page.locator('.court-rest')).toHaveText('PausedJEscResumeGLow graphics: offQExit gameN' + notes);
  // The notes are on the screen of whoever opened them. When the other one goes on, they close.
  for (const [one, two] of [[host, guest], [guest, host]]) {
    await one.keyboard.press('n');
    await expect(one.locator('.squash-latest .squash-all')).toBeVisible();
    await expect(two.locator('.squash-news')).toBeHidden();
    await one.keyboard.press('Escape');
    await expect(one.locator('.squash-news')).toBeHidden();
    for (const page of [host, guest]) expect((await state(page)).away).toBe(true);
    await one.keyboard.press('n');
    await expect(one.locator('.squash-news')).toBeVisible();
    await two.waitForTimeout(400);
    await two.keyboard.press('Escape');
    for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(false);
    await expect(one.locator('.squash-news')).toBeHidden();
    await one.waitForTimeout(400);
    await two.keyboard.press('Escape');
    for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(true);
    await one.waitForTimeout(400);
  }
  // A click on Resume is the J key, for the guest too.
  await guest.locator('.court-rest').getByRole('button', { name: 'Resume' }).click();
  for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(false);
  await host.keyboard.press('Escape');
  for (const page of [host, guest]) await expect.poll(async () => (await state(page)).away).toBe(true);
  // A reload leads back too.
  await guest.reload();
  await expect.poll(() => guest.evaluate(() => !!window.duoTest?.()?.s?.game?.spot)).toBe(true);
  await expect.poll(async () => (await state(guest)).score).toEqual([score[1], score[0]]);
  await host.locator('.is-playing').getByRole('button', { name: 'Exit game' }).click();
  await expect(host.getByRole('button', { name: 'Play game' })).toBeFocused();
  await expect(host.locator('dialog[open]')).toHaveCount(0);
  await expect(lobby(guest)).toContainText('The other player left.');
  await lobby(guest).getByRole('button', { name: 'Close' }).click();
  await expect(guest.getByRole('button', { name: 'Play game' })).toBeVisible();
  // Nothing of the match for two is left for the bot's.
  await guest.getByRole('button', { name: 'Play game' }).click();
  await expect(guest.locator('dialog.court-focus')).toBeVisible();
  await guest.keyboard.press('j');
  await expect.poll(() => call(guest)).toMatch(/Your serve|Bot ·/);
  await expect(guest.locator('.court-bot')).toHaveText(/^Bot/);
  expect(errors()).toEqual([]);
  await close();
});

test('a guest joins by code; wrong, short and full codes are said, and Escape goes back to the levels', async ({ browser }) => {
  const [host, guest, third] = await Promise.all([0, 1, 2].map(async () => { const page = await (await browser.newContext()).newPage(); await prepare(page); return page; }));
  const code = await hosting(host);
  const ask = async page => { await levels(page); await popup(page).getByRole('button', { name: 'Join a match' }).click(); await expect(lobby(page).getByLabel('Match code')).toBeFocused(); };
  const type = async (page, text) => { await lobby(page).getByLabel('Match code').fill(text); await page.keyboard.press('Enter'); };
  await ask(guest);
  await type(guest, 'BCD');
  await expect(lobby(guest).getByRole('alert')).toHaveText('That is not a match code.');
  await type(guest, code === 'BCDFGH' ? 'BCDFGJ' : 'BCDFGH');
  await expect(lobby(guest).getByRole('alert')).toHaveText('No match has that code.');
  await guest.keyboard.press('Escape');
  await expect(lobby(guest)).toHaveCount(0);
  await expect(popup(guest).getByRole('button', { name: 'Join a match' })).toBeFocused();
  await guest.keyboard.press('Enter');
  // Small letters and a space in the middle, as somebody types what was read out to them.
  await type(guest, code.toLowerCase().replace(/^../, '$& '));
  for (const page of [host, guest]) await expect.poll(() => page.evaluate(() => !!window.duoTest()?.s?.game?.spot)).toBe(true);
  await ask(third);
  await type(third, code);
  await expect(lobby(third).getByRole('alert')).toHaveText('That match already has two players.');
  await Promise.all([host, guest, third].map(page => page.context().close()));
});

// The owner, 25 Dec 2026: "two games on different version shouldnt be allowed to play".
test('two pages on different versions of the match are told which is older, and no court opens', async ({ browser }) => {
  const [host, guest] = await Promise.all([0, 1].map(async () => { const page = await (await browser.newContext()).newPage(); await prepare(page); return page; }));
  const code = await hosting(host);
  await levels(guest);
  await popup(guest).getByRole('button', { name: 'Join a match' }).click();
  await expect(lobby(guest).getByLabel('Match code')).toBeFocused();
  // The guest's page is an older build: it has not been reloaded since the last release.
  await guest.evaluate(() => { window.heroPictures.version = '0.9'; });
  await lobby(guest).getByLabel('Match code').fill(code);
  await guest.keyboard.press('Enter');
  await expect(lobby(guest).getByRole('alert')).toHaveText(/^The two games are different versions: yours is 0\.9, the other player’s [\d.]+\. Reload this page and start again\.$/);
  await expect(lobby(host).getByRole('alert')).toHaveText(/^The two games are different versions: yours is [\d.]+, the other player’s 0\.9\. Ask the other player to reload the page, then start again\.$/);
  for (const page of [host, guest]) expect(await page.evaluate(() => !!window.duoTest?.()?.s?.game)).toBe(false);
  await Promise.all([host, guest].map(page => page.context().close()));
});

test('when the relay does not answer the lobby says so and offers another try', async ({ page }) => {
  // Nothing listens on port 9 of this machine.
  const seen = await prepare(page, 'ws://127.0.0.1:9');
  await levels(page);
  await popup(page).getByRole('button', { name: 'Host a match' }).click();
  await expect(lobby(page).getByRole('alert')).toHaveText('The match server can’t be reached. Try again in a minute.', { timeout: 20000 });
  const tries = seen.sockets.length;
  await lobby(page).getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => seen.sockets.length).toBeGreaterThan(tries);
  await lobby(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(popup(page)).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test('the lobby says when the two-player file cannot be fetched, and the bot is still there', async ({ page }) => {
  await prepare(page);
  await page.route('**/squash-duo.js*', route => route.abort());
  await levels(page);
  await popup(page).getByRole('button', { name: 'Host a match' }).click();
  await expect(popup(page).getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.getByRole('button', { name: 'Play game' }).click();
  await expect(page.locator('dialog.court-focus')).toBeVisible();
});

test('each player is in the colour they picked on both screens, and two of the same see the other in mint', async ({ browser }) => {
  test.slow();
  const COLOURS = { mint: '#9df4de', blue: '#5c98ff', pink: '#ff66b8' };
  const { host, guest, errors, close } = await both(browser, [2, 4]), sees = (page, you, rival) => expect.poll(() => page.evaluate(() => { const { style } = document.querySelector('dialog.court-focus'); return [style.getPropertyValue('--you'), style.getPropertyValue('--bot')]; })).toEqual([COLOURS[you], COLOURS[rival]]);
  await sees(host, 'blue', 'pink');
  await sees(guest, 'pink', 'blue');
  await expect.poll(() => call(host)).toMatch(/^You are Player 1, blue/);
  await expect.poll(() => call(guest)).toMatch(/^You are Player 2, pink/);
  // The guest comes back in the host's own colour.
  await guest.evaluate(() => localStorage.setItem('squash.colour', 2));
  await guest.reload();
  await expect.poll(() => guest.evaluate(() => !!window.duoTest?.()?.s?.game?.spot)).toBe(true);
  await sees(host, 'blue', 'mint');
  await sees(guest, 'blue', 'mint');
  expect(errors()).toEqual([]);
  await close();
});

test('nothing the other player sends reaches the page as markup', async ({ browser }) => {
  const { host, guest, errors, close } = await both(browser);
  await host.evaluate(() => {
    const D = window.duoTest(), send = D.line.send;
    D.line.send = m => send({ ...m, said: ['<img src=x onerror="window.owned=1">Hello', false], revs: [['<img src=x onerror="window.owned=1">'], [1]], also: { __proto__: 1 } });
    D.s.wake?.();
  });
  await expect.poll(() => call(guest)).toContain('Hello');
  expect(await guest.evaluate(() => [!!window.owned, document.querySelectorAll('.court-focus img').length])).toEqual([false, 0]);
  // And the host takes only the keys of the game.
  await guest.evaluate(() => { for (const key of ['constructor', '__proto__', 'j<']) window.duoTest().key(key, true); });
  await host.waitForTimeout(400);
  expect((await state(host)).shot).toBe(0);
  expect(errors()).toEqual([]);
  await close();
});

// Seen live on 25 Dec 2026: a guest whose page had no size yet (a tab opened in the background) came in by the
// link, drew nothing and threw on every frame, and stayed that way once the page was shown.
test('a guest in by the link before the page has a size gets the court once it has one', async ({ browser }) => {
  const open = async () => { const page = await (await browser.newContext()).newPage(); return [page, await prepare(page)]; };
  const [[host, a], [guest, b]] = [await open(), await open()];
  const code = await hosting(host);
  await guest.addInitScript(() => {
    const Real = window.ResizeObserver;
    window.ResizeObserver = class extends Real { constructor(f) { super((...x) => window.sized && f(...x)); } };
    document.addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style id="none">.squash-court svg{display:none}</style>'));
  });
  await guest.goto('/squash#' + code);
  await expect(guest.getByRole('button', { name: 'Exit game' })).toBeVisible();
  await guest.waitForTimeout(600);
  expect(b.errors).toEqual([]);
  await guest.evaluate(() => { window.sized = true; document.getElementById('none').remove(); window.dispatchEvent(new Event('resize')); });
  await expect.poll(() => guest.evaluate(() => {
    const field = document.querySelector('canvas.hero-field'), w = field.width, h = field.height;
    // The middle of the window: the court, not the page round it.
    return !!w && !!h && field.getContext('2d').getImageData(w * .3, h * .3, w * .4, h * .4).data.some(v => v);
  })).toBe(true);
  await expect.poll(() => guest.evaluate(() => !!window.duoTest?.()?.s?.game?.spot)).toBe(true);
  await expect(guest.locator('.court-score')).toBeVisible();
  expect([...a.errors, ...b.errors]).toEqual([]);
  await Promise.all([host.context().close(), guest.context().close()]);
});
