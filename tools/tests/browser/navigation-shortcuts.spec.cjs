const {test, expect, withHeldRequest} = require('./fixtures.cjs');

test('navigation under a stationary mouse leaves shortcuts closed until the mouse moves', async ({page, baseURL}) => {
  await page.setViewportSize({width:1366,height:844});
  // Use an absolute URL so there is no need for a throwaway visit to Travel.
  const personal = new URL('/personal', baseURL).href;
  // Frame navigation preserves the cursor over the same tab in the new document.
  await page.setContent(`<iframe style="position:fixed;inset:0;border:0;width:100%;height:100%" src="${personal}"></iframe>`);
  const frame = page.frame({url:personal});
  const work = frame.locator('#nav a[href="work"]');
  // A child frame can still be on Personal when click() resolves. Wait for
  // Work's document before starting any of its element assertions.
  await Promise.all([
    frame.waitForURL(new URL('/work',baseURL).href, {waitUntil:'domcontentloaded',timeout:20000}),
    work.click()
  ]);
  await expect(frame.locator('#portfolio-title')).toBeVisible();
  await expect(frame.locator('#nav a[href="work"] + .nav-expand')).toBeAttached();
  await expect(frame.locator('#nav a[href="work"]:hover')).toHaveCount(1);
  await page.waitForTimeout(450);
  const popup = frame.locator('.nav-shortcuts:popover-open');
  await expect(popup).toHaveCount(0);
  await work.hover({position:{x:10,y:20}});
  await expect(popup).toBeVisible();
  await popup.locator('a[href$="#demo-agentic"]').click();
  await expect(frame.locator('#agentic-ai .hn-stage')).toBeInViewport({ratio:.9});
  await expect(popup).toHaveCount(0);
});

test('crossing a tab quickly stays closed and choosing a Work demo from Personal closes the menu', async ({page}) => {
  await page.goto('/personal');
  const popup = page.locator('.nav-shortcuts:popover-open');
  const work = page.locator('#nav a[href="work"]');
  // A popup can open and disappear again during the 240 ms leave delay.
  // A single assertion after the delay would miss this flash.
  await page.evaluate(() => {
    window.shortcutOpenings = 0;
    document.addEventListener('beforetoggle', event => {
      if (event.newState === 'open' && event.target.matches('.nav-shortcuts')) window.shortcutOpenings++;
    }, true);
  });
  const box = await work.boundingBox();
  await page.mouse.move(box.x + 10, box.y + 15);
  await page.mouse.move(5,500);
  await page.waitForTimeout(300);
  await expect(popup).toHaveCount(0);
  expect(await page.evaluate(() => window.shortcutOpenings)).toBe(0);
  await work.hover();
  await expect(popup).toBeVisible();
  expect(await page.evaluate(() => window.shortcutOpenings)).toBe(1);
  // The new document imports its own shortcut module to handle the hash.
  // Wait for that download separately from the resulting scroll.
  const [shortcuts] = await Promise.all([
    page.waitForResponse('**/nav-shortcuts.js*', {timeout:15000}),
    popup.getByRole('link',{name:/Plan a threat hunt/}).click()
  ]);
  expect(shortcuts.ok()).toBe(true);
  expect(await shortcuts.finished()).toBeNull();
  await expect(page).toHaveURL(/\/work#demo-agentic$/);
  await expect(page.locator('#agentic-ai .hn-stage')).toBeInViewport({ratio:.9});
  await page.waitForTimeout(500);
  await expect(popup).toHaveCount(0);
  await expect(page.locator('#navPanel')).toBeHidden();
});

test('Escape after a chevron click stays closed through small movements on the same tab', async ({page}) => {
  await page.goto('/personal');
  const button = page.locator('#nav a[href="work"] + button');
  const popup = page.locator('.nav-shortcuts:popover-open');
  await button.click();
  await expect(popup).toBeVisible();
  const box = await button.boundingBox();
  await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await page.mouse.move(box.x + box.width / 2 - 2, box.y + box.height / 2);
  await page.waitForTimeout(350);
  await expect(popup).toHaveCount(0);
  await page.mouse.move(5,500);
  await button.hover();
  await expect(popup).toBeVisible();
});

test('desktop hover previews a section, follows the pointer into its menu and leaves labels clickable', async ({page}) => {
  await page.goto('/personal');
  const menu = page.locator('.nav-shortcuts:popover-open');
  const work = page.locator('#nav a[href="work"]');
  await work.hover();
  await expect(menu.locator('a')).toHaveCount(3);
  await menu.locator('a').last().hover();
  await page.waitForTimeout(320);
  await expect(menu).toBeVisible();
  await page.mouse.move(5,500);
  await expect(menu).toHaveCount(0);
  await work.hover();
  await expect(menu).toBeVisible();
  await page.locator('#nav a[href="projects"]').hover();
  await expect(menu.locator('.nav-topic')).toHaveText('Project demos');
  await page.locator('#nav a[href="personal"]').hover();
  await expect(menu.locator('a[href$="/house"]')).toContainText('10 photos');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await work.click();
  await expect(page).toHaveURL(/\/work$/);
});

for (const width of [390,1366]) test('Travel leads with the animated journals at '+width, async ({page}) => {
  await page.setViewportSize({width,height:844});
  await page.goto('/work');
  if (width < 981) {
    await page.locator('#navPanelToggle').click();
    await page.locator('#navPanel .links a[href="travel"]').click();
  } else await page.locator('#nav a[href="travel"]').hover();
  const links = page.locator('.nav-shortcuts:visible .nav-cards a');
  await expect(links.locator('strong')).toHaveText(['Animated journals','Trip map','Photo search']);
  await links.first().click();
  await expect(page).toHaveURL(/\/travel#demo-timeline$/);
  await expect(page.locator('#travel-archive-title')).toBeInViewport();
  if (width > 980) {
    const grid = page.locator('.journal-show-all');
    await grid.click();
    await expect(grid).toHaveAttribute('aria-pressed','true');
    await page.locator('#nav .links a[href="travel"]').hover();
    await links.first().click();
    await expect(grid).toHaveAttribute('aria-pressed','false');
  }
});

// Ensure the tap really happens during a pending import. Releasing the route
// immediately after click() can let a missing or late request go unnoticed.
async function withPendingShortcuts(page, fail, exercise) {
  await withHeldRequest(page, '**/nav-shortcuts.js*', async () => {
    await page.goto('/work');
    await page.locator('#navPanelToggle').tap();
    await exercise();
  }, { fail });
}

test.describe('Slow shortcut import', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('early phone taps wait for shortcuts and still navigate if loading fails', async ({page}) => {
    for (const fail of [false,true]) {
      await withPendingShortcuts(page, fail, async () => {
        await page.locator('#navPanel .links a[href="projects"]').tap();
        await expect(page).toHaveURL(/\/work$/);
        await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(0);
      });
      if (fail) await expect(page).toHaveURL(/\/projects$/);
      else {
        await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(5);
        await page.locator('#navPanel .links a[href="personal"]').press('Space');
        await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(2);
      }
    }
  });
});

test('modified link clicks leave the phone menu and its preview in place', async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/work');
  await page.locator('#navPanelToggle').click();
  const panel = page.locator('#navPanel');
  const preview = panel.locator('.nav-topic a');
  await expect(preview).toHaveAttribute('href', /\/work$/);
  // Observe cancellation after the site's handlers, then suppress real new tabs and downloads.
  const handled = await panel.locator('.links a[href="projects"]').evaluate(link =>
    [{ctrlKey:true}, {metaKey:true}, {shiftKey:true}, {altKey:true}, {button:1}].map(options => {
      let intercepted;
      window.addEventListener('click', event => {
        intercepted = event.defaultPrevented;
        event.preventDefault();
      }, {once:true});
      link.dispatchEvent(new MouseEvent('click', {bubbles:true, cancelable:true, ...options}));
      return intercepted;
    }));
  expect(handled).toEqual([false, false, false, false, false]);
  await expect(page.locator('#navPanelToggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(preview).toHaveAttribute('href', /\/work$/);
});

test('phone sections preview in place before choosing a page or a demo', async ({browser}) => {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.goto('/index');
  await page.locator('#navPanelToggle').tap();
  const panel = page.locator('#navPanel');
  await expect(panel.locator('.nav-cards a')).toHaveCount(3);
  for (const [key,count] of [['projects',5],['personal',2],['travel',3],['work',3]]) {
    await panel.locator('.links a[href="'+key+'"]').tap();
    await expect(panel.locator('.nav-topic a')).toHaveAttribute('href',new RegExp('/'+key+'$'));
    const shortcuts = panel.locator('.nav-cards a');
    await expect(shortcuts).toHaveCount(count);
    const artwork = shortcuts.locator(key === 'work' || key === 'travel' ? 'svg[aria-hidden=true]' : 'img[alt=""]');
    await expect(artwork).toHaveCount(count);
    await expect.poll(() => artwork.evaluateAll((nodes, count) => nodes.length === count && nodes.every(node => {
      const bounds = node.getBoundingClientRect();
      const loaded = node instanceof HTMLImageElement ? node.naturalWidth > 0 : node.getBBox().width > 0;
      return loaded && bounds.width >= 22 && bounds.right <= node.nextElementSibling.getBoundingClientRect().left;
    }), count)).toBe(true);
    await expect(page).toHaveURL(/\/index$/);
  }
  await panel.locator('.nav-cards a').nth(1).tap();
  await expect(page).toHaveURL(/\/work#demo-shopee$/);
  await expect(page.locator('#shopee-demo-card')).toBeInViewport();
  await page.close();
});

test('phone shortcuts open demos and chapter lists on demand', async ({browser}) => {
  const page = await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const panel = page.locator('#navPanel');
  for (const [path,count] of [['work',3],['projects',5],['personal',2],['travel',3]]) {
    await page.goto('/'+path);
    await page.locator('#navPanelToggle').tap();
    await expect(panel.locator('.links a')).toHaveCount(5);
    // Work and Travel each have three entries. A count alone cannot identify the active group.
    await expect(panel.locator('.nav-topic a')).toHaveAttribute('href', new RegExp('/' + path + '$'));
    await expect(panel.locator('.nav-cards a')).toHaveCount(count);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    if (path === 'work') {
      await panel.locator('a[href$="#demo-shopee"]').tap();
      await expect(page.locator('#shopee-demo-card')).toBeInViewport();
    }
  }
  // House and Pre-wedding are album pages with their own menus (20 and 21 Dec 2026), so a journal is the one page left with a list to open.
  await page.goto('/travel_2025_japan');
  await page.locator('#navPanelToggle').tap();
  await panel.locator('.nav-shortcuts > button').tap();
  await expect(panel.locator('.nav-entries a')).toHaveCount(5);
  await panel.locator('.nav-entries a').last().tap();
  await expect(page.locator('body')).not.toHaveClass(/is-navPanel-visible/);
  await expect(page.locator('#trip-section-5')).toBeInViewport();
  await page.close();
});

test.describe('Compact menu repeat taps', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a first tap previews and a second tap at the same spot opens the page', async ({ page }) => {
    const panel = page.locator('#navPanel');
    for (const [from, key] of [['index','work'], ['travel_2025_japan','projects'], ['work','personal'], ['personal','travel'], ['travel_2026_chengdu_zhangjiajie','work']]) {
      if (from.includes('chengdu')) await page.setViewportSize({ width: 320, height: 568 });
      await page.goto('/' + from);
      await page.locator('#navPanelToggle').tap();
      await expect(panel.locator('.nav-topic')).toBeVisible();
      const tile = panel.locator('.links a[href="' + key + '"]');
      await tile.tap({ trial: true });
      const box = await tile.boundingBox();
      const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await tap();
      await expect(tile).toHaveAttribute('aria-expanded', 'true');
      await expect(page).toHaveURL(new RegExp('/' + from + '$'));
      expect(Math.abs((await tile.boundingBox()).y - box.y)).toBeLessThan(1);
      await tap();
      await expect(page).toHaveURL(new RegExp('/' + key + '$'));
      await expect(page.locator('body')).not.toHaveClass(/is-navPanel-visible/);
    }
  });

  test('switching sections or reopening the menu resets the first tap', async ({ page }) => {
    await page.goto('/personal');
    const panel = page.locator('#navPanel');
    const travel = panel.locator('.links a[href="travel"]');
    await page.locator('#navPanelToggle').tap();
    await travel.tap();
    await panel.locator('.links a[href="work"]').tap();
    await travel.tap();
    await expect(travel).toHaveAttribute('aria-expanded', 'true');
    await panel.locator('.close').tap();
    await page.locator('#navPanelToggle').tap();
    await travel.tap();
    await expect(page).toHaveURL(/\/personal$/);
    await expect(travel).toHaveAttribute('aria-expanded', 'true');
    await travel.tap();
    await expect(page).toHaveURL(/\/travel$/);
  });

  test('two taps still work before shortcuts arrive', async ({ page }) => {
    await withPendingShortcuts(page, false, async () => {
      const tile = page.locator('#navPanel .links a[href="travel"]');
      await tile.tap();
      await expect(page).toHaveURL(/\/work$/);
      await tile.tap();
      await expect(page).toHaveURL(/\/travel$/);
    });
  });
});

test('short windows keep the menu inside the viewport and the last shortcut reachable', async ({ page }) => {
  await page.setViewportSize({width:568,height:320});
  await page.goto('/work');
  await page.locator('#navPanelToggle').click();
  const panel = page.locator('#navPanel');
  for (const key of ['projects','travel','personal','work']) {
    await panel.locator('.links a[href="' + key + '"]').click();
    await expect(panel.locator('.nav-shortcuts')).toHaveAttribute('data-section',key);
    await expect(panel.locator('.nav-cards a').last()).toBeInViewport({ratio:1});
  }
  await page.setViewportSize({width:1100,height:280});
  await page.locator('#nav a[href="travel"] + button').click();
  const menu = page.locator('.nav-shortcuts:popover-open');
  await expect(menu).toBeInViewport({ratio:1});
  const last = menu.locator('.nav-cards a').last();
  expect(await menu.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  await expect(last).toBeInViewport({ratio:1});
});

// Squash is a page of its own, not a fifth demo (25 Dec 2026): the menu lists it last and opens that page.
for (const width of [390,1366]) test('the Projects menu lists Squash and opens its page at '+width, async ({page}) => {
  await page.setViewportSize({width,height:844});
  await page.goto('/work');
  if (width < 981) {
    await page.locator('#navPanelToggle').click();
    await page.locator('#navPanel .links a[href="projects"]').click();
  } else await page.locator('#nav a[href="projects"]').hover();
  const links = page.locator('.nav-shortcuts:visible .nav-cards a');
  await expect(links.locator('strong')).toHaveText(['SquashBot','Nag-bot','Finance tracker','Travel Packing','Mono Squash']);
  await expect.poll(() => links.last().locator('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  // The match is at an address of its own (tools/squash-pages); the test does not leave the site.
  await expect(links.last()).toHaveAttribute('href', 'https://mono-squash.pages.dev/');
});

test('a late album viewer cannot open behind the phone menu', async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  await withHeldRequest(page, '**/gallery-viewer.js*', async () => {
    // Pre-wedding became the book with its own menu (21 Dec 2026); a journal still pairs the viewer with the shared one.
    await page.goto('/travel_2025_japan');
    await page.locator('img.content-image').first().click();
    await expect(page.locator('.lightbox')).toHaveCount(0);
    await page.locator('#navPanelToggle').click();
    await expect(page.locator('#navPanel .nav-topic')).toBeVisible();
  });
  await expect(page.locator('.lightbox')).toHaveCount(1);
  await expect(page.locator('#navPanel .nav-topic')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/lightbox-open/);
  await page.locator('#navPanel .close').click();
  await page.locator('img.content-image').first().click();
  await expect(page.locator('.lightbox')).toHaveClass(/is-visible/);
});
