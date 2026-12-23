const {test,expect}=require('./fixtures.cjs');
const BASE = 'http://127.0.0.1:' + (process.env.PW_PORT || '4321'); // matches playwright.config.cjs
// Tests tagged @chromium-only do not depend on the engine, or measure what only Chromium reports, so the
// webkit-smoke project leaves them out (23 Dec 2026). Before, WebKit still opened a page for each skipped one.
test('opening layout and four postcards exist before external scripts arrive',{tag:'@chromium-only'},async({page})=>{
 await page.route('**/*.js*',route=>route.abort());
 await page.goto('/travel');
 await expect(page.locator('html')).toHaveClass(/travel-timeline/);
 await expect(page.locator('html')).toHaveClass(/travel-phone-rail/);
 await expect(page.locator('.photo-explore__cards > a')).toHaveCount(4);
 await expect(page.locator('.photo-explore__cards > a').first()).toBeVisible();
});
// 13 Dec 2026: the journal cards painted until the chronology script hid them, so Browse photos jumped 950px (CLS 0.25-0.57).
for(const [width,height] of [[1024,768],[1440,900],[1920,1080],[390,844]])test(`Travel opens without a layout jump at ${width}`,{tag:'@chromium-only'},async({page,browserName})=>{
 test.skip(browserName!=='chromium','Only Chromium reports layout shifts.');
 await page.setViewportSize({width,height});
 // Hold the scripts back so the first paint always comes before them, as on a slow connection.
 await page.route('**/*.js*',async route=>{await new Promise(r=>setTimeout(r,400));await route.continue();});
 await page.addInitScript(()=>{window.shift=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)window.shift+=e.value;})).observe({type:'layout-shift',buffered:true});});
 await page.goto('/travel');
 await expect(page.locator('.journal-show-all')).toHaveCount(1);
 await page.waitForTimeout(500);
 expect(await page.evaluate(()=>window.shift)).toBeLessThan(0.05);
});
// One page loads Travel afresh at each width (23 Dec 2026; a page per width before). The phone widths come
// first and fetch no cover, so the covers are still uncached when 1366 asks for them.
test('travel deferred photos at 320, 390 and 1366',async({page})=>{for(const width of [320,390,1366])await test.step(`${width}px`,async()=>{
 await page.setViewportSize({width,height:844});await page.goto('/travel');
 const feature = page.locator('.trip-feature').first();
 await expect(feature.locator('h2')).toHaveText(width <= 736 ? 'Chengdu' : 'Chengdu & Zhangjiajie', {useInnerText:true});
 await expect(feature.locator('p')).toContainText('Zhangjiajie');
 const hidden=page.locator('.travel-grid > .travel-card img');
 await expect(hidden).toHaveCount(10);
 expect(await hidden.evaluateAll(es=>es.every(e=>!e.hasAttribute('src')&&!e.hasAttribute('srcset')))).toBe(true);
 // Phones (20 Nov 2026): each row is the scene as the trip's cover, with no photo; photos stay in the journal.
 if(width<=736)await expect(page.locator('.mobile-journal-card img, .journal-cover, .journal-flight')).toHaveCount(0);
 else{await expect(page.locator('.journal-cover.is-ready')).toHaveCount(10);
 await page.locator('.journal-show-all').click();const photo=page.locator('.journal-cover').first();
 await photo.scrollIntoViewIfNeeded();await expect.poll(()=>photo.evaluate(e=>e.naturalWidth)).toBeGreaterThan(0);}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 // The entire caption beside each phone illustration is a named journal link.
 if (width <= 736) {
   const row = page.locator('.mobile-journal-row').first();
   const read = row.locator('.mobile-journal-read');
   await expect(read).toHaveAccessibleName(/Read journal.*Chengdu.*Zhangjiajie/);
   await expect(row.locator('h2')).toHaveText('Chengdu', {useInnerText:true});
   await expect(row.locator('.mobile-journal-card > p')).toContainText('Zhangjiajie');
   expect((await read.boundingBox()).height).toBeGreaterThanOrEqual(44);
   // Every row keeps its Read journal link. A Seoul-only test also checked this until 22 Dec 2026; it aborted a
   // cover request that phones never make, so it went. travel-review covers a failed cover on wide screens.
   await expect(page.locator('.mobile-journal-row .mobile-journal-read:visible')).toHaveCount(10);
   await page.evaluate(() => document.fonts.ready);
   const rows = await page.locator('.mobile-journal-row').evaluateAll(items => items.map(item => {
     const scene = item.querySelector('.authored-scene').getBoundingClientRect();
     const note = item.querySelector('.mobile-journal-card > p');
     const title = item.querySelector('h2');
     return {
       name: title.textContent, width: item.getBoundingClientRect().width,
       art: scene.width, height: scene.height, gap: title.getBoundingClientRect().left - scene.right,
       clipped: note.scrollHeight > note.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1
     };
   }));
   expect(rows).toHaveLength(10);
   for (const r of rows) {
     expect(Math.abs(r.art - r.width * .375), r.name).toBeLessThan(1);
     expect(Math.abs(r.art - r.height * 1.5), r.name).toBeLessThan(1);
     expect(r.gap, r.name).toBeGreaterThanOrEqual(11);
     expect(r.clipped, r.name).toBe(false);
   }
 }
});});

test.describe('mobile reading animation',()=>{
 test.use({hasTouch:true,reducedMotion:'no-preference'});
 // The fake clock controls settling and replays. CSS animation time stays real.
 const rail=page=>{
  const scenes=page.locator('.mobile-journal-list .authored-scene');
  const scroll=async how=>{await page.evaluate(async how=>{const p=new Promise(r=>addEventListener('scroll',r,{once:true}));
   how.by?scrollBy(0,how.by):document.querySelectorAll('.mobile-journal-list .authored-scene')[how.to].scrollIntoView({block:'center'});await p;},how);await page.waitForTimeout(100);await page.clock.runFor(32);};
  const anims=i=>scenes.nth(i).evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.animationName).map(a=>({t:Math.round(a.currentTime),state:a.playState,rate:a.playbackRate})));
  const states=async i=>[...new Set((await anims(i)).map(a=>a.state))];
  return {scenes,scroll,anims,states,active:page.locator('.mobile-journal-list .is-active'),focus:page.locator('.mobile-journal-list .is-focus')};
 };
 test('a drag leaves incoming scenes static; the stop starts them; two passes, then a rest',async({page})=>{
  await page.clock.install();await page.setViewportSize({width:390,height:844});await page.goto('/travel');
  const {scenes,scroll,anims,states,active,focus}=rail(page);
  await expect(page.locator('.mobile-journal-list .authored-scene > svg')).toHaveCount(10);
  // The journals lead the page (21 Nov 2026), so the first scene is on the opening screen and the only one playing.
  await page.clock.pauseAt(Date.now()+1000);await expect(active).toHaveCount(1);await expect(scenes.nth(0)).toHaveClass(/is-active/);
  // Keep the still artwork through a drag, even if a frame takes longer than 140ms.
  await page.evaluate(()=>dispatchEvent(Object.assign(new Event('touchstart'),{touches:[{}]})));
  await scroll({to:3});
  await page.clock.runFor(250);
  await expect(scenes.nth(3)).not.toHaveClass(/is-active/);
  await expect(focus).toHaveCount(0);
  expect(await anims(3)).toEqual([]);
  expect(await states(0)).toEqual(['paused']);
  await page.evaluate(()=>dispatchEvent(Object.assign(new Event('touchend'),{touches:[]})));
  await page.clock.runFor(125);
  expect(await anims(3)).toEqual([]);
  // On release wait for stillness, then play the focused scene at its opening speed.
  await page.clock.runFor(27);
  await expect(focus).toHaveCount(1);await expect(scenes.nth(3)).toHaveClass(/is-focus/);
  expect(await states(3)).toEqual(['running']);
  expect(await page.locator('.mobile-journal-list .is-active').evaluateAll(es=>Math.max(...es.flatMap(e=>e.getAnimations({subtree:true}).map(a=>a.playbackRate))))).toBe(3);
  await page.clock.runFor(1000);
  const steady=await anims(3);
  expect(steady.length).toBeGreaterThan(0);
  expect(steady.every(a=>a.rate===1)).toBe(true);
  // Repeats rewind to frame 0 in place, not to the opening point, and the class list does not flap.
  await scenes.nth(3).evaluate(el=>{
   window.sceneClassChanges=0;window.rewinds=[];
   new MutationObserver(r=>{window.sceneClassChanges+=r.length;}).observe(el,{attributes:true,attributeFilter:['class']});
   // CSS time is real. Sample at the actual seek, before a busy runner can advance the drawing.
   el.addEventListener('scene-clock',()=>{
    const clocks=el.getAnimations({subtree:true}).filter(a=>a.animationName);
    if(clocks.some(a=>a.playState==='running'))window.rewinds.push(clocks.map(a=>[Math.round(a.currentTime),a.playState]));
   });
  });
  // Advance one timer at a time. Rendering thousands of intermediate frames under a fake
  // clock can spend seconds of real time between a seek and a subsequent assertion.
  const checkRewind=async count=>{
   const passes=await page.evaluate(()=>window.rewinds);
   expect(passes).toHaveLength(count);
   expect(passes[count-1].length).toBeGreaterThan(0);
   for(const [time,state] of passes[count-1]){expect(time).toBe(0);expect(state).toBe('running');}
  };
  await page.clock.fastForward(19430);await checkRewind(1);
  await page.clock.fastForward(25500);await checkRewind(2);
  // After the second pass it plays on to a lit frame and rests there, still in colour with its ring.
  await page.clock.fastForward(11350);
  expect(await states(3)).toEqual(['paused']);expect(await page.evaluate(()=>window.sceneClassChanges)).toBe(0);
  // WebKit once resolved this pause against a bogus clock and parked the ferry at -11s, off the tile.
  await page.waitForTimeout(100);
  const resting=await anims(3);
  expect(resting.length).toBeGreaterThan(0);
  expect(resting.every(a=>a.t>=0)).toBe(true);
  // A nudge (even a quick one) leaves it resting; about a row of scrolling plays it again.
  await scroll({by:60});await page.clock.runFor(200);expect(await states(3)).toEqual(['paused']);
  await scroll({by:140});await page.clock.runFor(200);expect(await states(3)).toEqual(['running']);
  // Reduced motion clears every scene; scrolling the rail away stops them.
  await page.emulateMedia({reducedMotion:'reduce'});await expect(active).toHaveCount(0);await expect(focus).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'no-preference'});await expect(focus).toHaveCount(1);
  // The page's foot (photos and map) is off the rail since the journals lead the page (21 Nov 2026).
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(100);await page.clock.runFor(200);await expect(active).toHaveCount(0);
 });
 test('Sydney wake follows the ferry after its animation clock finishes and rewinds',async({page})=>{
  // The fake clock keeps real time until the jump below, which only brings the rail's loop timer forward.
  // CSS animation time stays real and the wake's frames keep their real pace (22 Dec 2026).
  await page.clock.install();await page.setViewportSize({width:390,height:680});await page.goto('/travel');
  const scene=rail(page).scenes.nth(3);
  await expect(scene.locator('.dl-ferry')).toHaveCount(1);
  await scene.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const wake=scene.locator('canvas.water-layer').first();
  await expect(wake).toBeAttached();
  // Force the clock to finish before the rail timer fires. The rail seeks the same
  // objects back to zero, so neither class changes nor animationstart can be relied on.
  await expect(scene).toHaveClass(/is-focus/);
  await expect.poll(()=>scene.evaluate(el=>el.getAnimations({subtree:true}).find(a=>a.animationName==='dl-ferry-pass').currentTime)).toBeGreaterThan(7400);
  await scene.evaluate(el=>{
   const ferry=el.getAnimations({subtree:true}).find(a=>a.animationName==='dl-ferry-pass');
   ferry.finish();
  });
  // Step three frames first, so the wake's drawing loop sees the finished clock and lets the scene go, as it had
  // long done when this waited in real time. If the jump landed first, a loop that was never dropped would keep
  // drawing and hide a rewind the wake failed to pick up.
  await page.clock.runFor(48);
  // The rail rewinds about 18.6s after the scene starts (schedule in travel-rail.js). This used to poll for it
  // for up to 32s of real time. Jump 27s and leave the poll its usual 5s, so the limit is the same 32s.
  await page.clock.fastForward(27000);
  await expect.poll(()=>scene.evaluate(el=>el.getAnimations({subtree:true}).find(a=>a.animationName==='dl-ferry-pass').currentTime)).toBeLessThan(5000);
  const position=()=>wake.evaluate(el=>el.style.transform);
  const start=await position();
  await expect.poll(position).not.toBe(start);
 });
 // The ferry starts where the still drawing has it, so starting the scene never makes it jump or pop in:
 // Sydney's ferry waits at the rail's opening point.
 for(const [i,sel,name] of [[3,'.dl-ferry','Sydney']])test(`the ${name} ferry starts where the still drawing has it`,async({page})=>{
  await page.clock.install();await page.setViewportSize({width:390,height:844});await page.goto('/travel');
  const {scenes,scroll}=rail(page),boat=scenes.nth(i).locator(sel);
  await expect(page.locator('.mobile-journal-list .authored-scene > svg')).toHaveCount(10);
  await page.clock.pauseAt(Date.now()+1000);
  await scenes.nth(i).evaluate(el=>el.scrollIntoView({block:'center'}));const still=await boat.boundingBox();
  await scroll({to:i-1});await scroll({to:i});await expect(scenes.nth(i)).not.toHaveClass(/is-active/);
  const held=await boat.boundingBox();expect(Math.abs(held.x-still.x)).toBeLessThan(1);
 });
 // main.css switches every animation off under body.is-preload for about 100ms after load. A scene the rail started
 // then held no animations: it played one pass by itself and never looped, rested or paused (10 Nov 2026).
 test('a reload with the rail on screen still hands the rail its scenes',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/travel');
  const {scenes}=rail(page),times=()=>scenes.nth(3).evaluate(el=>el.getAnimations({subtree:true}).filter(a=>a.animationName).map(a=>a.currentTime));
  await expect(page.locator('.mobile-journal-list .authored-scene > svg')).toHaveCount(10);
  await scenes.nth(3).evaluate(el=>el.scrollIntoView({block:'center'}));await expect(scenes.nth(3)).toHaveClass(/is-active/);
  // WebKit only restores a scroll position it has had a moment to record.
  await page.waitForTimeout(800);await page.reload();await expect(scenes.nth(3)).toHaveClass(/is-active/);
  // The rail opens Australia 5.625s in; left to themselves its animations start from 0.
  let opening;
  await expect.poll(async()=>{opening=await times();return opening.length;}).toBeGreaterThan(0);
  expect(Math.min(...opening)).toBeGreaterThanOrEqual(5625);
 });
});

test('no JavaScript retains ten visible journal covers',{tag:'@chromium-only'},async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const page=await context.newPage();await page.goto(BASE + '/travel');await expect(page.locator('.travel-card img:visible')).toHaveCount(10);await context.close();
});

// Scene artwork ships as one cached file (8 Nov 2026): phones fetch it after load and the rail
// borrows each single SVG; wider screens reuse the head's fetch, so the file is fetched once.
// A short window keeps every scene off the first screen: with one on screen (390x844 since 21 Nov 2026) the file is fetched as soon as it shows.
test('scene artwork waits for load on phones and fills each visible slot once',async({page})=>{
 const requests=[];page.on('request',r=>{if(r.url().includes('travel-scenes.svg'))requests.push(r.url());});
 // The compact shortcut row puts the first scene at 517px. Keep this test below it so it exercises the load trigger.
 await page.setViewportSize({width:390,height:430});await page.goto('/travel');
 expect((await page.locator('.mobile-journal-list .authored-scene').first().boundingBox()).y).toBeGreaterThan(430);
 await expect(page.locator('.mobile-journal-list .authored-scene > svg')).toHaveCount(10);
 await expect(page.locator('.journal-chronology .authored-scene > svg')).toHaveCount(0);
 const timing=await page.evaluate(()=>({load:performance.getEntriesByType('navigation')[0].loadEventStart,scenes:performance.getEntriesByType('resource').find(e=>e.name.includes('travel-scenes.svg')).startTime}));
 expect(timing.scenes).toBeGreaterThanOrEqual(timing.load);expect(requests).toHaveLength(1);
 await page.setViewportSize({width:1280,height:900});
 await expect(page.locator('.journal-chronology .authored-scene > svg')).toHaveCount(10);
 await expect(page.locator('.mobile-journal-list .authored-scene > svg')).toHaveCount(0);
 expect(requests).toHaveLength(1);
});
test('wider screens fetch the scene artwork once',{tag:'@chromium-only'},async({page})=>{
 // WebKit never matched the old as=fetch preload and fetched twice; the head's fetch is reused (15 Nov 2026).
 const requests=[];page.on('request',r=>{if(r.url().includes('travel-scenes.svg'))requests.push(r.url());});
 await page.setViewportSize({width:1280,height:900});await page.goto('/travel');
 await expect(page.locator('.journal-chronology .authored-scene > svg')).toHaveCount(10);
 await page.waitForLoadState('load');expect(requests).toHaveLength(1);
});

test('a phone search example opens matching photos and returns on clear',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/travel');
 await page.getByRole('searchbox').focus();
 const example=page.locator('#photo-search-example a').first();
 await example.click();
 await expect(page.locator('#photo-search-input')).toHaveValue('red pandas');
 await expect(page.locator('#photo-search-status')).toContainText(/photos match/);
 await page.locator('.photo-search__clear').click();
 await expect(example).toBeVisible();
});

test.describe('phone shortcuts below an empty search', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  // One page, loaded afresh for each shortcut (23 Dec 2026; a page per shortcut before).
  test('All journals, Browse photos and Explore map each open on the first tap after focusing search', async ({ page }) => {
    for (const name of ['All journals', 'Browse photos', 'Explore map']) await test.step(name, async () => {
      await page.goto('/travel');
      await page.evaluate(() => document.fonts.ready);
      const input = page.getByRole('searchbox');
      const examples = page.locator('#photo-search-example');
      const form = page.locator('#photo-search');
      const height = (await form.boundingBox()).height;
      await input.tap();
      await expect(examples).toBeVisible();

      // A scripted click skips the blur between press and release.
      await page.locator('.travel-portals').getByRole('link', { name, exact: true }).tap();
      if (name === 'Explore map') {
        await expect(page.locator('body')).toHaveClass(/is-map-fullscreen/);
        await page.getByRole('button', { name: 'Close map', exact: true }).click();
      } else {
        if (name === 'All journals') await expect(page.locator('#travel-archive-title')).toBeFocused();
        else await expect(page).toHaveURL(/#photo-explore-title$/);
        await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
      }
      await expect(examples).toBeHidden();
      await expect.poll(async () => (await form.boundingBox()).height).toBe(height);
    });
  });
});

test('Travel paints matching previews while the full banner is still on the way', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(/tianzi-panorama-banner|canton-tower-sunset-banner|japan_banner_japan/, async route => {
    await gate;
    await route.continue();
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/travel', { waitUntil: 'domcontentloaded' });
    const features = page.locator('.trip-feature');
    await expect(features).toHaveCount(3);
    const ready = await features.evaluateAll(links => Promise.all(links.map(async link => {
      const full = link.querySelector('img'), style = getComputedStyle(link);
      const preview = new Image();
      const source = style.backgroundImage.match(/data:image\/webp;base64,[\w+/=]+/);
      if (!source || full.complete || style.backgroundPosition !== getComputedStyle(full).objectPosition) return false;
      preview.src = source[0];
      await preview.decode();
      return preview.naturalWidth > 0;
    })));
    expect(ready).toEqual([true, true, true]);
  } finally {
    release();
  }
  await page.locator('.trip-feature img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
  const preload = page.locator('link[rel=preload][as=script]');
  await expect(preload).toHaveAttribute('href', await page.locator('script[src*="/main.js"]').getAttribute('src'));
  await expect(preload).toHaveAttribute('media', '(max-width: 980px)');
});
