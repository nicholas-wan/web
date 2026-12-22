// The four pictures hidden in the homepage hero (hero-finds.js). See docs/contracts/home.md.
const { test, expect } = require('@playwright/test');

const LINKS = ['/work#agentic-ai', '/travel', '/personal', '/projects#squashbot'];
const open = (page, i) => page.locator('.hero-find__caption').nth(i);
const point = async (page, i) => { const b = await page.locator('.hero-find').nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
async function home(page) {
  await page.goto('/index');
  await expect(page.locator('#intro')).toHaveClass(/has-finds/);
}

test('a mouse finds four pictures in the hero, and each closes when it leaves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await home(page);
  await expect(page.locator('.hero-find')).toHaveCount(4);
  expect(await page.locator('.hero-find').evaluateAll(all => all.map(a => new URL(a.href).pathname + new URL(a.href).hash))).toEqual(LINKS);
  for (const i of [0, 3]) {
    await page.mouse.move(...await point(page, i), { steps: 4 });
    await expect(open(page, i)).toHaveCSS('opacity', '1');
    await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(1);
    // The caption is a link too, so moving on to it keeps the picture open.
    const caption = await open(page, i).boundingBox();
    await page.mouse.move(caption.x + caption.width / 2, caption.y + caption.height / 2, { steps: 4 });
    await page.waitForTimeout(500);
    await expect(open(page, i)).toHaveClass(/is-on/);
  }
  await page.mouse.move(720, 60, { steps: 4 });
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await page.mouse.move(...await point(page, 0), { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/work#agentic-ai$/);
});

// The fetch at the first hover is the page's own logic, the same in every engine, so WebKit skips this one.
test('each picture for a mouse is fetched at its first hover, and the plain one opens if it is missing', { tag: '@chromium-only' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // A smaller window draws its frames sooner, and a picture opens frame by frame. Nothing here is about size.
  await page.setViewportSize({ width: 1024, height: 768 });
  const asked = [], settled = [], errors = [], note = list => r => { const m = r.url().match(/hero-(work|travel|personal|projects)\.js/); if (m) list.push(m[1]); };
  page.on('request', note(asked));
  page.on('requestfinished', note(settled));
  page.on('requestfailed', note(settled));
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/hero-travel.js*', route => route.abort());
  await home(page);
  expect(asked).toEqual([]);
  const leave = async () => {
    await page.mouse.move(512, 60, { steps: 4 });
    await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  };
  for (const [i, id] of ['work', 'travel', 'personal', 'projects'].entries()) {
    const [x, y] = await point(page, i);
    const find = page.locator('.hero-find').nth(i);
    await page.mouse.move(x, y, { steps: 4 });
    await expect(open(page, i)).toHaveClass(/is-on/);
    expect(asked[i]).toBe(id);
    await expect.poll(() => settled).toContain(id);
    // The picture for a mouse has a squarer place to press. On a busy computer its file can come too late
    // for this hover (the plain picture opens after 900 ms), and only a closed picture can change. So
    // wait for the late file, leave, give the picture its second or so to close, and hover again. Every
    // picture took this second hover, and its 1.2 s, until 23 Dec 2026, in time or not.
    if (id !== 'travel' && await find.evaluate(a => a.style.borderRadius !== '22%')) {
      await page.waitForFunction(id => id in window.heroPictures, id);
      await leave();
      await page.waitForTimeout(1200);
      await page.mouse.move(x, y, { steps: 4 });
      await expect(open(page, i)).toHaveClass(/is-on/);
    }
    await page.mouse.move(x + 30, y + 20, { steps: 8 });
    // The mouse is the amber point, so its arrow hides. The plain picture keeps it.
    if (id === 'travel') await expect(find).not.toHaveCSS('cursor', 'none');
    else if (id !== 'projects') await expect(find).toHaveCSS('cursor', 'none');
    // The squash game keeps its score in the caption, and gives the line back when the mouse leaves.
    else await expect(open(page, i).locator('small')).toHaveText(/^(You \d|Game over)/);
    await leave();
    if (id === 'projects') await expect(open(page, i).locator('small')).toHaveText('Court bookings in Telegram');
  }
  // A picture that has closed opens again, still the one for a mouse. The first has had three others' time to close.
  await page.mouse.move(...await point(page, 0), { steps: 4 });
  await expect(open(page, 0)).toHaveClass(/is-on/);
  await expect(page.locator('.hero-find').first()).toHaveCSS('border-radius', '22%');
  await leave();
  expect(asked).toHaveLength(4);
  expect(errors).toEqual([]);
});

test('a first tap opens a picture and a second follows it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const asked = [];
  page.on('request', r => { if (/hero-(work|travel|personal|projects)\.js/.test(r.url())) asked.push(r.url()); });
  await home(page);
  await page.touchscreen.tap(...await point(page, 3));
  await expect(open(page, 3)).toHaveCSS('opacity', '1');
  await expect(page).toHaveURL(/\/index$/);
  // A tap on open ground closes it, and another picture takes its place.
  await page.touchscreen.tap(195, 330);
  await expect(page.locator('.hero-find__caption.is-on')).toHaveCount(0);
  await page.touchscreen.tap(...await point(page, 1));
  await expect(open(page, 1)).toHaveCSS('opacity', '1');
  await page.touchscreen.tap(...await point(page, 1));
  await expect(page).toHaveURL(/\/travel$/);
  // The pictures for a mouse are never fetched on a phone.
  expect(asked).toEqual([]);
  await context.close();
});

test('hidden pictures keep clear of the copy, the buttons and the bars', async ({ page }) => {
  // One page, resized. The pictures are laid out again 150 ms after the window changes, and at each of
  // these sizes they land exactly where a fresh load puts them (compared in both engines, 23 Dec 2026).
  // This loaded the page nine times. The clock is in hand for the two timers on the way: those 150 ms, and
  // the 90 ms a mouse must rest on a point before its picture opens. With less motion nothing else moves.
  await page.clock.install();
  for (const [width, height, count] of [[390, 844, 4], [360, 640, 4], [320, 568, 4], [430, 932, 4], [844, 390, 2], [820, 1180, 4], [1024, 768, 4], [1440, 900, 4], [1920, 1080, 4]]) {
    await page.setViewportSize({ width, height });
    if (width === 390) await home(page);
    else {
      await page.clock.runFor(160);
      await expect(page.locator('.hero-find[data-last-size]'), `${width}x${height}`).toHaveCount(0);
    }
    const finds = page.locator('.hero-find');
    await expect(finds, `${width}x${height}`).toHaveCount(count);
    // A new layout replaces these links, so the mark goes with the old one.
    await finds.first().evaluate(link => { link.dataset.lastSize = '1'; });
    for (let i = 0; i < count; i++) {
      await finds.nth(i).dispatchEvent('pointerenter', { pointerType: 'mouse' });
      await page.clock.runFor(120);
      await expect(open(page, i)).toHaveClass(/is-on/);
      const clash = await page.evaluate(i => {
        const text = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
        const caption = document.querySelectorAll('.hero-find__caption')[i].getBoundingClientRect();
        const hit = document.querySelectorAll('.hero-find')[i].getBoundingClientRect();
        const others = [text(document.querySelector('#intro h1')), text(document.querySelector('[data-scramble-source]')),
          ...[...document.querySelectorAll('#intro .portfolio-hero__cta, #intro .hero-about, #navPanelToggle, #nav')].map(e => e.getBoundingClientRect())].filter(r => r.width && r.height);
        const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const middle = { left: hit.left + hit.width / 2 - 20, right: hit.left + hit.width / 2 + 20, top: hit.top + hit.height / 2 - 20, bottom: hit.top + hit.height / 2 + 20 };
        return { caption: others.filter(r => meets(caption, r)).length, picture: others.filter(r => meets(middle, r)).length,
          inside: caption.left >= 0 && caption.right <= innerWidth && caption.bottom <= innerHeight, wide: document.documentElement.scrollWidth - innerWidth };
      }, i);
      expect(clash, `${width}x${height}, picture ${i}`).toEqual({ caption: 0, picture: 0, inside: true, wide: 0 });
    }
  }
});

test('reduced motion keeps the hero colour, the points and finished pictures', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await home(page);
  await expect(page.locator('canvas#nokey')).toBeVisible();
  const sample = i => page.evaluate(i => {
    const c = document.querySelector('.hero-field'), a = document.querySelectorAll('.hero-find')[i], r = a.getBoundingClientRect(), s = c.width / c.clientWidth;
    return c.toDataURL().length + ':' + c.getContext('2d').getImageData((r.x + r.width / 2) * s, (r.y + r.height / 2) * s, 1, 1).data[0];
  }, i);
  const before = await sample(0);
  // The waiting point is amber even with nothing moving.
  expect(Number(before.split(':')[1])).toBeGreaterThan(200);
  await page.mouse.move(...await point(page, 0), { steps: 4 });
  await expect(open(page, 0)).toHaveCSS('opacity', '1');
  const during = await sample(0);
  expect(during).not.toBe(before);
  await page.waitForTimeout(400);
  expect(await sample(0)).toBe(during);
  await page.keyboard.press('Escape');
  await expect.poll(() => sample(0)).toBe(before);
});

test('the field keeps its paths until the pictures arrive', async ({ page }) => {
  await page.route('**/hero-finds.js*', route => route.abort());
  // main.js asks for the file once the page has loaded. Wait for that request to fail, not for half a second.
  const refused = page.waitForEvent('requestfailed', request => /hero-finds\.js/.test(request.url()));
  await page.goto('/index');
  await refused;
  await expect(page.locator('#intro .hero-contour')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('#intro .hero-contour path')).toHaveCount(34);
});
