const { test, expect } = require('./fixtures.cjs');

const action = (page, name) => page.locator(`[data-act="${name}"]`);
const choices = page => page.locator('.yearKey').evaluateAll(keys => keys.map(k => k.value));
const fit = async page => {
  const button = await action(page, 'submit').boundingBox();
  expect(button.y + button.height).toBeLessThanOrEqual(page.viewportSize().height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
};

test('Travel opens the game with no automatic music, then reloads the daily hand', async ({ page }) => {
  // Keep both draws on the same game day even if midnight passes.
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00Z'));
  await page.setViewportSize({ width: 390, height: 844 });
  const music = [];
  page.on('request', request => { if (request.url().includes('.mp3')) music.push(request.url()); });
  await page.goto('/travel#travel-games');
  await page.locator('#travel-games .primary-game').click();
  await expect(page.locator('.tile')).toHaveCount(4);
  await expect(page.locator('a[href="/travel#travel-games"]')).toBeVisible();
  await action(page, 'daily').click();
  const photo = page.locator('.main-photo');
  await expect(photo).toBeVisible();
  const first = await photo.getAttribute('src');
  const years = await choices(page);
  expect(new Set(years).size).toBe(3);
  await page.goto('/play/?mode=daily');
  await expect(photo).toHaveAttribute('src', first);
  await expect(page.locator('.yearKey')).toHaveCount(3);
  expect(await choices(page)).toEqual(years);
  await expect(action(page, 'log')).toHaveCount(0);
  // A tap can score even on an empty sea. Check for drawn coastlines or
  // a decodable map background when the inline SVG is unavailable.
  const ground = page.locator('.planet .ground');
  await expect(ground).toBeVisible();
  expect(await ground.evaluate(async el => {
    if (el.querySelector('svg path')) return true;
    const url = getComputedStyle(el).backgroundImage.match(/^url\("(.+)"\)$/);
    if (!url) return false;
    const image = new Image();
    image.src = url[1];
    await image.decode();
    return image.naturalWidth > 0;
  })).toBe(true);
  await fit(page);
  await page.locator('.yearPick').first().click();
  await expect(action(page, 'submit')).toBeDisabled();
  await page.locator('.sea').click();
  await action(page, 'submit').click();
  await expect(page.locator('.answerTitle')).toBeVisible();
  expect(music).toEqual([]);
});

test('Direct years, free trip clues, zoom and replaying a shared set on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/play/?mode=age');
  const photos = [], ids = [];
  let firstYears;
  for (let round = 0; round < 5; round++) {
    const photo = page.locator('.main-photo');
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
    photos.push(await photo.getAttribute('src'));
    ids.push(await page.locator('.photoStage').getAttribute('data-id'));
    await expect(page.locator('.yearPick')).toHaveCount(3);
    if (!round) firstYears = await choices(page);
    await expect(action(page, 'submit')).toBeDisabled();
    await fit(page);
    if (!round) {
      await action(page, 'expand').click();
      await action(page, 'zoomUp').click();
      await expect(page.locator('.photoControls span')).toHaveText('160%');
      await page.locator('.viewer .dismiss').click();
      await action(page, 'log').click();
      await expect(action(page, 'useYear')).toHaveCount(3);
      await action(page, 'useYear').first().click();
      await expect(action(page, 'submit')).toBeEnabled();
    }
    await action(page, 'clue').click();
    await expect(page.locator('.yearKey:disabled')).toHaveCount(1);
    const excluded = await page.locator('.yearKey:disabled').inputValue();
    await page.locator('.yearPick:has(input:enabled)').first().click();
    await action(page, 'submit').click();
    const answer = page.locator('.dateStamp');
    await expect(answer).toBeVisible();
    await expect(answer).toHaveText(/^\s*\d{4}\s*$/);
    await expect(answer).not.toHaveText(excluded);
    await action(page, 'next').click();
  }
  await expect(page.locator('.recap')).toBeVisible();
  await action(page, 'copy').click();
  const url = new URL((await page.locator('textarea').inputValue()).split('\n').at(-1));
  expect(url.pathname).toBe('/play/');
  expect(url.searchParams.get('mode')).toBe('age');
  expect(url.searchParams.get('set')).toBe(ids.join('.'));
  await page.goto(url.href);
  await expect(page.locator('.modeName')).toContainText('Friend challenge');
  await expect(page.locator('.main-photo')).toHaveAttribute('src', photos[0]);
  expect(await choices(page)).toEqual(firstYears);
  expect(new Set(photos).size).toBe(5);
});
