const {test, expect} = require('@playwright/test');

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

test('early phone taps wait for shortcuts and still navigate if loading fails', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  for (const fail of [false,true]) {
    await page.goto('/work');
    let resume;
    const gate = new Promise(resolve => { resume = resolve; });
    await page.route('**/nav-shortcuts.js*', async route => {
      await gate;
      await (fail ? route.abort() : route.continue());
    }, {times:1});
    await page.locator('#navPanelToggle').click();
    await page.locator('#navPanel .links a[href="projects"]').click();
    resume();
    if (fail) await expect(page).toHaveURL(/\/projects$/);
    else {
      await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(4);
      await page.locator('#navPanel .links a[href="personal"]').press('Space');
      await expect(page.locator('#navPanel .nav-cards a')).toHaveCount(2);
    }
  }
});

test('phone sections preview in place before choosing a page or a demo', async ({browser}) => {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.goto('/index');
  await page.locator('#navPanelToggle').tap();
  const panel = page.locator('#navPanel');
  await expect(panel.locator('.nav-cards a')).toHaveCount(3);
  for (const [key,count] of [['projects',4],['personal',2],['travel',3],['work',3]]) {
    await panel.locator('.links a[href="'+key+'"]').tap();
    await expect(panel.locator('.nav-topic a')).toHaveAttribute('href',new RegExp('/'+key+'$'));
    await expect(panel.locator('.nav-cards a')).toHaveCount(count);
    await expect(page).toHaveURL(/\/index$/);
  }
  await panel.locator('.nav-cards a').nth(1).tap();
  await expect(page).toHaveURL(/\/work#demo-shopee$/);
  await expect(page.locator('#shopee-demo-card')).toBeInViewport();
  await page.close();
});

test('phone shortcuts open demos, albums and chapter lists on demand', async ({browser}) => {
  const page = await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const panel = page.locator('#navPanel');
  for (const [path,count] of [['work',3],['projects',4],['personal',2],['travel',3]]) {
    await page.goto('/'+path);
    await page.locator('#navPanelToggle').tap();
    await expect(panel.locator('.links a')).toHaveCount(5);
    await expect(panel.locator('.nav-cards a')).toHaveCount(count);
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    if (path === 'work') {
      await panel.locator('a[href$="#demo-shopee"]').tap();
      await expect(page.locator('#shopee-demo-card')).toBeInViewport();
    }
  }
  for (const [path,count] of [['house',11],['prewed',25],['travel_2025_japan',5]]) {
    await page.goto('/'+path);
    await page.locator('#navPanelToggle').tap();
    await panel.locator('.nav-shortcuts > button').tap();
    await expect(panel.locator('.nav-entries a')).toHaveCount(count);
    await panel.locator('.nav-entries a').last().tap();
    await expect(page.locator('body')).not.toHaveClass(/is-navPanel-visible/);
    await expect(page.locator(count === 5 ? '#trip-section-5' : '#main img.content-image').last()).toBeInViewport();
  }
  await page.close();
});
