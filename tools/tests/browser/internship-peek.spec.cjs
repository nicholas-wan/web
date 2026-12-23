const {test,expect}=require('./fixtures.cjs');
const peek=(page,company)=>page.locator('[data-company="'+company+'"]');
const chip=root=>root.locator('.internship-demo-peek__chip');
const card=root=>root.locator('.internship-demo-card');

test('Cyber Detection plays the three full charts inline and pauses on request or off screen',async({page})=>{
 // Advance real animation frames at fixed intervals. A busy CI machine can
 // otherwise miss the packet, which crosses the graph in only 900 ms.
 await page.clock.install();
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
 // anomaly-peek.js caps each frame at 100 ms. Use that full interval for
 // long stretches between observations instead of drawing 1,062 frames.
 const advance=async ms=>{
  for(let left=ms;left>0;left-=100)await page.clock.fastForward(Math.min(100,left));
 };
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 const row=page.locator('.anomaly-peek');
 const bar=row.locator('[aria-pressed=true] span');
 const progress=()=>bar.evaluate(el=>el.style.transform);
 const selected=row.locator('.anomaly-card:visible');
 const pause=page.locator('.anomaly-play');
 await expect(row.locator('.anomaly-peek__chip')).toHaveCount(3);
 await expect(selected).toHaveAttribute('data-peek-card','site');
 await expect(selected).toHaveClass(/is-paused/);
 const h=(await row.boundingBox()).height;
 expect(h).toBeLessThan(240);
 await row.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const y=await page.evaluate(()=>scrollY);
 const tag=row.locator('.peek-tag').locator('..');
 await expect(selected).not.toHaveClass(/is-paused/);
 const start=await progress();
 await advance(5000);
 expect(await progress()).not.toBe(start);
 await expect(tag).toHaveCSS('opacity','1');
 await pause.click();
 await expect(pause).toHaveAccessibleName('Play charts');
 const held=await progress();
 await page.clock.runFor(250);
 expect(await progress()).toBe(held);
 await pause.click();
 // Each chart has an eight-second slot. Inspect the series at 9s and
 // the moving packet one second into the graph at 17s.
 await advance(4000);
 await expect(selected).toHaveAttribute('data-peek-card','series');
 await expect(selected.locator('.peek-line')).toBeVisible();
 await expect(selected.locator('.peek-flag').first()).toBeVisible();
 expect((await row.boundingBox()).height).toBe(h);
 await advance(8000);
 await expect(selected).toHaveAttribute('data-peek-card','graph');
 await expect(selected.locator('.peek-odd')).toBeVisible();
 const packet=selected.locator('.peek-odd-packet');
 await expect(packet).toHaveAttribute('visibility','visible');
 const position=()=>packet.evaluate(el=>[el.getAttribute('cx'),el.getAttribute('cy')]);
 const from=await position();
 await page.clock.runFor(100);
 await expect(packet).toHaveAttribute('visibility','visible');
 expect(await position()).not.toEqual(from);
 expect((await row.boundingBox()).height).toBe(h);
 expect(await page.evaluate(()=>scrollY)).toBe(y);
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
 await expect(selected).toHaveClass(/is-paused/);
 const offscreen=await progress();
 await page.clock.runFor(250);
 expect(await progress()).toBe(offscreen);
 await row.locator('[data-peek=site]').click();
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(tag).toHaveCSS('opacity','1');
 await expect(pause).toBeHidden();
 await expect(selected).toHaveClass(/is-paused/);
});

test('phone diagrams leave space for the opening and finish before the reading pause', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL, viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, reducedMotion: 'no-preference'
  });
  const page = await context.newPage();
  await page.goto('/work');
  for (const company of ['shopee', 'league', 'league-ab']) {
    const root = peek(page, company);
    await chip(root).evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await chip(root).tap();
    const svg = card(root).locator('.internship-demo-card__plot > svg:visible');
    await expect(svg).toBeVisible();
    const times = await svg.evaluate(scene => scene.getAnimations({ subtree: true })
      .filter(a => a.animationName).map(a => {
        const { delay, endTime } = a.effect.getComputedTiming();
        return { delay, endTime };
      }));
    expect(times.length).toBeGreaterThan(5);
    expect(Math.min(...times.map(t => t.delay))).toBeGreaterThanOrEqual(350);
    expect(Math.max(...times.map(t => t.endTime))).toBeLessThan(7000);
    await page.keyboard.press('Escape');
    await expect(card(root)).toBeHidden();
  }
  await context.close();
});

test('Cyber Detection charts align with both outside edges of the three controls', async ({page}) => {
  await page.goto('/work');
  for (const width of [1920, 1366, 1024, 768, 430, 412, 390, 320]) {
    await page.setViewportSize({width, height: 960});
    const row = page.locator('.anomaly-peek');
    const thumbnails = row.locator('.anomaly-peek__mini:visible');
    await expect(thumbnails).toHaveCount(3);
    await expect(thumbnails.first()).toHaveCSS('height', width >= 981 ? '22px' : '18px');
    const height = (await row.boundingBox()).height;
    for (const key of ['site', 'series', 'graph']) {
      await page.locator('[data-peek="' + key + '"]').click();
      const panel = page.locator('#anomaly-card-' + key);
      await expect(panel).toBeVisible();
      await expect(row.locator('.anomaly-card:visible')).toHaveCount(1);
      await expect(row.locator('[aria-pressed=true]')).toHaveAttribute('data-peek', key);
      // One reading of the five boxes (five round trips until 23 Dec 2026).
      const [now, first, last, chart, drawing] = await panel.evaluate(el => {
        const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
        const all = document.querySelectorAll('.anomaly-peek__chip'), drawings = el.querySelectorAll('svg');
        if (drawings.length !== 1) throw new Error(drawings.length + ' drawings in the chart');
        return [el.closest('.anomaly-peek'), all[0], all[all.length - 1], el, drawings[0]].map(box);
      });
      expect(now.height).toBe(height);
      expect(first.height).toBeGreaterThanOrEqual(44);
      expect(drawing.height).toBeCloseTo(130, 0);
      expect(Math.abs(chart.x - first.x)).toBeLessThan(1);
      expect(Math.abs(chart.x + chart.width - last.x - last.width)).toBeLessThan(1);
      expect(chart.y).toBeGreaterThanOrEqual(last.y + last.height);
      await page.keyboard.press('Escape');
    }
  }
});

test('internship peeks: hover previews, click pins, focus drops a foreign pin, Escape closes, reduced motion holds the final frame',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 const shopee=peek(page,'shopee'),league=peek(page,'league');
 await chip(shopee).hover();
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
 await expect(card(shopee)).toHaveClass(/is-playing/);
 // The pointer may move down onto the card and the preview stays; moving on
 // to the next row's chip, which the card lets the pointer through to, swaps.
 const from=await chip(shopee).boundingBox(),to=await chip(league).boundingBox();
 await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
 await page.mouse.move(from.x+from.width/2,from.y+from.height+40,{steps:8});
 await page.waitForTimeout(250);
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
 await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:12});
 await expect(chip(league)).toHaveAttribute('aria-expanded','true');
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
 await page.mouse.move(0,0);
 await expect(chip(league)).toHaveAttribute('aria-expanded','false');
 // Click pins; a hover on the other chip swaps the card and the pin returns.
 await chip(shopee).click();
 // The click frames the card one frame later and ignores hovers until the
 // pointer next moves. Move it away only after that frame: without a trace
 // slowing each call, the move came first and the dispatched hover below was
 // ignored (25 of 30 runs, 23 Dec 2026).
 await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 await page.mouse.move(0,0);
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
 await league.dispatchEvent('mouseenter');
 await expect(chip(league)).toHaveAttribute('aria-expanded','true');
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
 await league.dispatchEvent('mouseleave');
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
 await expect(chip(league)).toHaveAttribute('aria-expanded','false');
 // Keyboard focus on the other chip drops the pin, so after Tab moves on
 // nothing is open and nothing pops back from a stray hover.
 await chip(league).focus();
 await expect(chip(league)).toHaveAttribute('aria-expanded','true');
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
 await page.keyboard.press('Tab');
 await expect(chip(league)).toHaveAttribute('aria-expanded','false');
 await league.dispatchEvent('mouseenter');
 await league.dispatchEvent('mouseleave');
 await page.waitForTimeout(300);
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
 await expect(chip(league)).toHaveAttribute('aria-expanded','false');
 // Reduced motion: the scene opens on its final frame.
 await page.emulateMedia({reducedMotion:'reduce'});
 await league.dispatchEvent('mouseenter');
 await expect(card(league)).toHaveClass(/is-still/);
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-review')).toHaveCSS('opacity','1');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-review')).toHaveText('Risky profile');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-needle')).toHaveCSS('transform',/matrix\(-0\.97/);
 // Three signals: each frame's line is drawn to its bar, no frame is left on
 // the phone, the classifier's route is drawn to its leaf, and the flag is
 // pinned to the photo.
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-bar')).toHaveCount(3);
 await expect(league.locator('svg.league-brand-scene')).toHaveCount(2);
 for(const scene of await league.locator('svg.league-brand-scene').all()){
  await expect(scene.locator('.lg-keys text')).toHaveText(['Photo','Bio','Interests']);
  await expect(scene.locator('.lg-beams path')).toHaveCount(3);
  await expect(scene.locator('.lg-beams path').first()).toHaveCSS('opacity','0');
 }
 const leagueDesktop=league.locator('svg.league-brand-scene:not(.league-brand-scene--m)');
 expect(await leagueDesktop.locator('.lg-link').evaluateAll(es=>es.map(e=>getComputedStyle(e).strokeDashoffset))).toEqual(Array(3).fill('0px'));
 expect(await leagueDesktop.locator('.lg-frame').evaluateAll(es=>es.map(e=>getComputedStyle(e).opacity))).toEqual(Array(3).fill('0'));
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-route')).toHaveCSS('stroke-dashoffset','0px');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-caps text')).toHaveText(['Signals','Model','Risk']);
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-badge')).toHaveCSS('opacity','1');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-pick')).toHaveCSS('opacity','1');
 // Only the chosen leaf is lit; the phone's lettering is live text in the
 // League's own fonts (glyph-only subsets), not outlines.
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-leaf')).toHaveCSS('opacity','1');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-leafc')).toHaveCSS('opacity','0.35');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-mark text')).toHaveText(['THE','league']);
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-name')).toHaveText('James M.');
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-key text')).toHaveText(['Education','Profession','Interests','Groups']);
 const separators=await leagueDesktop.locator('.lg-sep').count();
 expect(separators).toBeGreaterThan(0);
 await expect(leagueDesktop.locator('.lg-seps rect')).toHaveCount(separators);
 expect(await page.evaluate(async()=>{await document.fonts.ready;return ['italic 900 8px "League Mark"','8px "League Serif"','italic 8px "League Serif"'].every(f=>document.fonts.check(f));})).toBe(true);
 await page.keyboard.press('Escape');
 // Shopee's final frame: the title highlight and every word row, with solid
 // model edges and chips that hide what they pass over. The story is one
 // model per language (owner, 26 Oct 2026): an Indonesian title, Indonesian
 // words only, and the Indonesian model in front of its unlabelled siblings.
 await shopee.dispatchEvent('mouseenter');
 await expect(card(shopee)).toHaveClass(/is-still/);
 await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-crop')).toHaveCSS('opacity','1');
 await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-slot')).toHaveCount(3);
 for(const svg of ['svg.sp-brand:not(.sp-brand--m)','svg.sp-brand--m']){
  await expect(shopee.locator(svg+' .sp-write')).toHaveCount(4);
  await expect(shopee.locator(svg+' .sp-complete')).toHaveCSS('opacity','1');
  await expect(shopee.locator(svg+' .sp-word')).toHaveText(['Sepatu','Lari','Pria']);
  await expect(shopee.locator(svg+' .sp-code')).toHaveText(['ID','ID','ID','ID']);
  await expect(shopee.locator(svg+' .sp-stack rect')).toHaveCount(4);
  await expect(shopee.locator(svg+' .sp-stack text')).toHaveCount(0);
  expect(await shopee.locator(svg).getAttribute('aria-label')).toMatch(/read by a text model/);
  expect(await shopee.locator(svg).textContent()).not.toMatch(/[฀-๿一-鿿]/);
 }
 await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-d-note tspan')).toHaveText(['Breaks the title','into tokens.','Predicts the','attributes.','Fills in the','product specs.']);
 for(const slot of await shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-slot').all())await expect(slot).toHaveCSS('opacity','1');
 const shopeeDesktop=shopee.locator('svg.sp-brand:not(.sp-brand--m)');
 expect(await shopeeDesktop.locator('.sp-edge').evaluateAll(es=>es.map(e=>getComputedStyle(e).strokeDasharray))).toEqual(Array(4).fill('none'));
 expect(await shopeeDesktop.locator('.sp-chip rect').evaluateAll(es=>es.map(e=>e.getAttribute('fill-opacity')))).toEqual(Array(3).fill(null));
 // The listing is set in Figtree (Shopee's own face is not free), in the
 // app's weights: medium title, regular meta, a dark value column.
 expect(await page.evaluate(async()=>{await document.fonts.ready;return ['400','500','700'].every(w=>document.fonts.check(w+' 11px Figtree'));})).toBe(true);
 await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-card .sp-title').first()).toHaveCSS('font-weight','500');
 await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-value').first()).toHaveCSS('fill','rgb(34, 34, 34)');
 await shopee.dispatchEvent('mouseleave');
 await page.keyboard.press('Escape');
 // The League's second peek, the A/B test, opens on its final frame: both
 // designs (A's border, B's badge) and two match-rate hills, apart.
 const ab=peek(page,'league-ab');
 await ab.dispatchEvent('mouseenter');
 await expect(card(ab)).toHaveClass(/is-still/);
 await expect(chip(ab)).toHaveText('A/B test a badge');
 // Simple on purpose (owner): no numbers, test jargon or verdict.
 const words=await ab.locator('svg.lgab-scene:not(.lgab-scene--m) text').allTextContents();
 expect(words).toEqual(expect.arrayContaining(['Match rate by design','How likely','Match rate','A · Border','B · Badge','Most compatible']));
 expect(words.join(' ')).not.toMatch(/\bCI\b|Ship|better|confidence|\d+%/);
 await expect(ab.locator('svg.lgab-scene')).toHaveCount(2);
 for(const scene of await ab.locator('svg.lgab-scene').all()){
  const story=await scene.evaluate(s=>s.getAttribute('aria-label')+' '+s.textContent);
  expect(story).not.toMatch(/significan|winner|is higher/i);
  await expect(scene.locator('.lgab-peak')).toHaveCount(2);
 }
 await expect(ab.locator('svg.lgab-scene:not(.lgab-scene--m) .lgab-badge')).toHaveCount(2);
 await expect(ab.locator('svg.lgab-scene:not(.lgab-scene--m) .lgab-hill')).toHaveCount(2);
 const peaks=await ab.locator('svg.lgab-scene:not(.lgab-scene--m) .lgab-hill').evaluateAll(hs=>hs.map(h=>h.getBoundingClientRect()));
 // Each hill spans 8 standard deviations; centres 1.25 apart: B only
 // slightly better (owner: "they have to be even closer").
 const mid=b=>b.left+b.width/2,gap=mid(peaks[1])-mid(peaks[0]);
 expect(gap).toBeGreaterThan(peaks[0].width*.1);
 expect(gap).toBeLessThan(peaks[0].width*.2);
 await expect(ab.locator('svg.lgab-scene:not(.lgab-scene--m) .lgab-cap text')).toHaveText(['Randomise','Measure']);
 // While playing, each hill and its label run on exactly their lane's curve,
 // so the chart moves with its bar (tools/scenes/league-ab-motion.py).
 await page.emulateMedia({reducedMotion:'no-preference'});
 await ab.dispatchEvent('mouseleave');
 await page.keyboard.press('Escape');
 await ab.dispatchEvent('mouseenter');
 await expect(card(ab)).toHaveClass(/is-playing/);
 const timing=await ab.evaluate(root=>['a','b'].map(k=>['.lgab-fill-','.lgab-hill-','.lgab-hx-','.lgab-tx-'].map(sel=>{
  const t=root.querySelector('svg.lgab-scene:not(.lgab-scene--m) '+sel+k).getAnimations()[0].effect.getTiming();return [t.delay,t.duration,t.easing].join();
 })));
 for(const arm of timing)expect(new Set(arm).size).toBe(1);
 // The phones and their explanation move together as the chart appears.
 const offsets=await ab.locator('.lgab-scene:not(.lgab-scene--m)').evaluate(svg=>{
  const pair=svg.querySelector('.lgab-pair'), note=svg.querySelector('.lgab-d-note-1');
  const centre=el=>{const r=el.getBoundingClientRect();return r.x+r.width/2;};
  const tracks=svg.getAnimations({subtree:true});
  return [800,1080,1320,1600].map(time=>{
   tracks.forEach(a=>{a.pause();a.currentTime=time;});
   return Math.abs(centre(pair)-centre(note));
  });
 });
 for(const offset of offsets)expect(offset).toBeLessThan(3);
 await page.emulateMedia({reducedMotion:'reduce'});
 await ab.dispatchEvent('mouseleave');
 await page.keyboard.press('Escape');
 // Each flying word lands as an exact copy of its row's word (same left edge,
 // width and baseline), so the handover into the word column never jumps.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await chip(shopee).click();
 await expect(card(shopee)).toHaveClass(/is-playing/);
 const landings=await shopee.evaluate(root=>{
  // Settle the word column first, then hold each chip at its landing mark.
  root.querySelector('.internship-demo-card').getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=8000;});
  return [1,2,3].map(i=>{
  const d=root.querySelector('svg.sp-brand:not(.sp-brand--m)'),c=d.querySelector('.sp-chip-'+i),a=c.getAnimations()[0];
  a.pause();a.currentTime=a.effect.getTiming().delay+a.effect.getTiming().duration*0.87;
  const t=c.querySelector('text').getBoundingClientRect(),w=d.querySelector('.sp-slot-'+i+' .sp-word').getBoundingClientRect();
  return Math.max(Math.abs(t.left-w.left),Math.abs(t.right-w.right),Math.abs(t.bottom-w.bottom));
 });});
 for(const gap of landings)expect(gap).toBeLessThan(0.6);
 // A chip only fades once its row is fully in, so a landing word never
 // blinks pale; chips pass behind rows that have already landed.
 const handovers=await shopee.evaluate(root=>[1,2,3].map(i=>{
  const d=root.querySelector('svg.sp-brand:not(.sp-brand--m)'),c=d.querySelector('.sp-chip-'+i).getAnimations()[0].effect,s=root.querySelector('.sp-slot-'+i).getAnimations()[0].effect;
  const fade=c.getTiming().delay+c.getTiming().duration*.865,full=s.getTiming().delay+s.getTiming().duration;
  return fade-full;
 }));
 for(const slack of handovers)expect(slack).toBeGreaterThanOrEqual(-5);
 expect(await shopee.evaluate(root=>!!(root.querySelector('svg.sp-brand:not(.sp-brand--m) .sp-chips').compareDocumentPosition(root.querySelector('svg.sp-brand:not(.sp-brand--m) .sp-words'))&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
 // The previous assertions pause the scene's animations mid-flight, so use
 // the button's click event to close it without waiting for visual stability.
 await chip(shopee).dispatchEvent('click');
 await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
 await expect(card(shopee)).toHaveAttribute('inert','');
 await expect(chip(league)).toHaveAttribute('aria-expanded','false');
 await expect(card(league)).toHaveAttribute('inert','');
});

test('phone internship peeks open inline, swap on one tap, and keep the thumbnail inside its pill',async({page})=>{
 for(const width of [390,360]){
  await page.setViewportSize({width,height:844});
  await page.goto('/work');
  const shopee=peek(page,'shopee'),league=peek(page,'league');
  await chip(shopee).click();
  await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
  await expect(card(shopee)).toHaveCSS('position','static');
  await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-result')).toHaveCSS('opacity','1');
  // Phones drop the floating return-to-top on the Work page (it sat on the tags and chips), as Personal does.
  const toTop=page.locator('#return-to-top');
  // Reverse direction so the shared button would otherwise return.
  await expect(toTop).toBeHidden();
  await page.evaluate(()=>scrollBy(0,-36));
  await expect(toTop).toHaveClass(/is-visible/);
  await expect(toTop).toBeHidden();
  // One tap on the other chip opens it, even though closing Shopee moves the chip.
  await chip(league).click();
  await expect(chip(league)).toHaveAttribute('aria-expanded','true');
  await expect(chip(shopee)).toHaveAttribute('aria-expanded','false');
  await expect(card(league)).toHaveCSS('position','static');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  for(const root of [shopee,league]){
   const pill=await root.locator('.internship-demo-peek__mini').boundingBox();
   const svg=await root.locator('.internship-demo-peek__mini svg').boundingBox();
   expect(svg.x+svg.width).toBeLessThanOrEqual(pill.x+pill.width+0.5);
   expect(svg.y+svg.height).toBeLessThanOrEqual(pill.y+pill.height+0.5);
  }
  await chip(league).click();
  await expect(chip(league)).toHaveAttribute('aria-expanded','false');
  await page.evaluate(()=>scrollBy(0,-36));
  await expect(toTop).toHaveCSS('pointer-events','auto');
  await expect(toTop).toHaveCSS('opacity','1');
 }
});

test('phone charts stay open while the page scrolls and a finger lands elsewhere; the chip closes them',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/work');
 const touchDown=()=>page.evaluate(()=>document.querySelector('#main').dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true})));
 for(const company of ['shopee','league','league-ab']){
  const root=peek(page,company);
  await chip(root).click();
  await expect(chip(root)).toHaveAttribute('aria-expanded','true');
  // A scroll starts with a finger down outside the card, then the chip leaves the screen.
  await touchDown();
  await page.evaluate(()=>scrollBy(0,1600));
  await page.waitForTimeout(150);
  await expect(chip(root)).toHaveAttribute('aria-expanded','true');
  await chip(root).evaluate(e=>e.scrollIntoView({block:'center'}));
  await chip(root).click();
  await expect(chip(root)).toHaveAttribute('aria-expanded','false');
 }
 // A manual chart choice also persists across scrolling.
 const site=page.locator('[data-peek="graph"]');
 await site.evaluate(e=>e.scrollIntoView({block:'center'}));
 await site.click();
 await touchDown();
 await page.evaluate(()=>scrollBy(0,1600));
 await expect(site).toHaveAttribute('aria-pressed','true');
});

test('internship rows invite a hover (or a tap on phones), and the first chip of each row breathes whenever its charts are closed',async({page})=>{
 await page.goto('/work');
 const hints=page.locator('.case-study--internship .internship-demo-hint');
 await expect(hints).toHaveCount(2);
 await expect(hints.first()).toHaveText('Hover the chart to see it in action',{useInnerText:true});
 // The agency's walkthrough is always open in its card: no chip, hint or peek of its own.
 await expect(page.locator('#agentic-ai :is(.internship-demo-peek,.internship-demo-hint)')).toHaveCount(0);
 // Captions are above the interactive examples.
 for(const last of ['shopee','league-ab']){
  const h=await hints.nth(last==='shopee'?0:1).boundingBox(),c=await chip(peek(page,last)).boundingBox();
  expect(h.y+h.height).toBeLessThan(c.y);
 }
 const first=chip(peek(page,'shopee'));
 await first.scrollIntoViewIfNeeded();
 await expect(first).toHaveClass(/is-breathing/);
 await first.hover();
 await expect(first).not.toHaveClass(/is-breathing/);
 // Closed again, it breathes again.
 await page.mouse.move(0,0);
 await expect(chip(peek(page,'shopee'))).toHaveAttribute('aria-expanded','false');
 await expect(first).toHaveClass(/is-breathing/);
 await page.setViewportSize({width:390,height:844});
 await page.reload();
 await expect(hints.nth(1)).toHaveText('Tap a chart to see it in action',{useInnerText:true});
 {const h=await hints.nth(1).boundingBox(),c=await chip(peek(page,'league')).boundingBox();expect(h.y+h.height).toBeLessThan(c.y);}
});

test('smart zoom: a click near the bottom brings the whole card into view, keeps the chip on screen, and hover never scrolls',async({page})=>{
 // In the default reduced-motion context framing is immediate, one frame
 // after the click. The Work scenes sweeps below exercise the real eases.
 await Promise.all([['[data-company="shopee"] button','#shopee-demo-card'],['[data-company="league-ab"] button','#league-ab-card']].map(async([chipSel,cardSel],i)=>{
  const tab=i?await page.context().newPage():page;
  await tab.setViewportSize({width:1366,height:768});
  await tab.goto('/work');
  const c=tab.locator(chipSel),panel=tab.locator(cardSel);
  await tab.evaluate(()=>document.fonts.ready);
  await c.evaluate(e=>{const r=e.getBoundingClientRect();scrollBy({top:r.bottom-(innerHeight-120),behavior:'instant'});});
  const y=await tab.evaluate(()=>scrollY);
  await c.hover();
  await expect(panel).toBeVisible();
  await tab.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  expect(await tab.evaluate(()=>scrollY)).toBe(y);
  await c.click();
  await expect.poll(()=>tab.evaluate(()=>scrollY)).toBeGreaterThan(y);
  await expect(panel).toBeInViewport({ratio:1});
  await expect(c).toBeInViewport({ratio:1});
 }));
});

test('Work separates DSTA headers, groups internship dates with employers and orders each phone card',async({page})=>{
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 for(const width of [1366,981,768,390,320]){
  await page.setViewportSize({width,height:844});
  const cards=await page.locator('.case-study').evaluateAll(cards=>cards.map(c=>{
   const rect=sel=>c.querySelector(sel).getBoundingClientRect();
   const heading=rect('.case-study__company, .case-study__company-context');
   return {id:c.id,internship:c.classList.contains('case-study--internship'),
    company:heading.bottom, right:heading.right, left:rect('h2').left, companyLeft:heading.left, titleRight:rect('h2').right,
    title:rect('h2').top, story:rect('.case-study__writeup, .case-study__lede').top};
  }));
  expect(cards.map(c=>c.id)).toEqual(expect.arrayContaining(['agentic-ai','cloud-analytics']));
  expect(cards.filter(c=>c.internship)).toHaveLength(3);
  for(const c of cards){
   if(c.internship && width>736){
    expect(c.left,c.id+' task beside employer at '+width).toBeGreaterThan(c.right);
    expect(c.title,c.id+' compact row at '+width).toBeLessThan(c.company);
    continue;
   }
   // On desktop the story is a left column and the agency and its dates sit on the right, level with the title
   // (the dark band, 15 Dec 2026; before it the agency was a left column).
   if(c.id==='agentic-ai' && width>980){
    expect(c.companyLeft,c.id+' employer right of the story at '+width).toBeGreaterThan(c.titleRight);
    expect(c.title,c.id+' story level with employer at '+width).toBeLessThan(c.company);
    continue;
   }
   // On the dark band the agency's role (the headline since round 12) leads, then the employer, the result and the story (15 Dec 2026).
   if(c.id==='agentic-ai') expect(c.title,c.id+' role before employer at '+width).toBeLessThan(c.company);
   else expect(c.title,c.id+' title at '+width).toBeGreaterThan(c.company);
   expect(c.story,c.id+' story at '+width).toBeGreaterThan(c.company);
  }
 }
 await page.setViewportSize({width:390,height:844});
 await page.reload();
 for(const [id,peekSel,textSel] of [['cloud-analytics','.anomaly-peek','.case-study__lede']]){
  const [afterResult,beforeText]=await page.locator('#'+id).evaluate((c,[p,t])=>{const result=c.querySelector('.case-study__result').getBoundingClientRect(),pk=c.querySelector(p).getBoundingClientRect(),tx=c.querySelector(t).getBoundingClientRect();return [pk.top-result.bottom,tx.top-pk.bottom];},[peekSel,textSel]);
  expect(afterResult,id+' charts after the result').toBeGreaterThan(0);
  expect(beforeText,id+' charts before the text').toBeGreaterThan(0);
 }
 // The agency's card reads result, account, the walkthrough, then capabilities (round 12, 15 Dec 2026: the demo before the tags).
 const order=await page.locator('#agentic-ai').evaluate(c=>['.case-study__result','.case-study__writeup','.hunt','.case-study__tags'].map(s=>{const b=c.querySelector(s).getBoundingClientRect();return [b.top,b.bottom]}));
 for(let i=1;i<order.length;i++) expect(order[i][0],'agentic-ai part '+i+' follows the one before').toBeGreaterThanOrEqual(order[i-1][1]);
});

test('each preview glow follows its trigger corners across layout changes',async({page})=>{
 await page.goto('/work');
 for (const width of [1366,981,980,390,320]){
  await page.setViewportSize({width,height:840});
  const buttons=await page.locator('.peek-glow').evaluateAll(glows=>glows.map(glow=>{
   const radius=e=>parseFloat(getComputedStyle(e).borderTopLeftRadius);
   return {label:glow.parentElement.innerText,base:radius(glow.parentElement),
    rings:[...glow.children].map(el=>radius(el)+parseFloat(getComputedStyle(el).left))};
  }));
  expect(buttons.length).toBeGreaterThanOrEqual(2);
  for(const {label,base,rings} of buttons){
   expect(rings).toHaveLength(6);
   for(const radius of rings) expect(radius,width+' '+label).toBeCloseTo(base,1);
  }
 }
});

test('companies lead internship rows and Shopee matches one League tile',async({page})=>{
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 for (const width of [320,390,768,980,1100,1101,1366,1920]){
  await page.setViewportSize({width,height:850});
  const rows=await page.locator('.case-study--internship').evaluateAll(cards=>cards.map(c=>{
   const size=sel=>parseFloat(getComputedStyle(c.querySelector(sel)).fontSize);
   return {company:size('.case-study__company-label'),task:size('h2'),
    tiles:[...c.querySelectorAll('.internship-demo-peek__chip')].map(b=>[b.offsetWidth,b.offsetHeight])};
  }));
  for(const row of rows) expect(row.company).toBeGreaterThan(row.task);
  const tiles=rows.flatMap(r=>r.tiles);
  expect(tiles).toHaveLength(3);
  expect(tiles[0],String(width)).toEqual(tiles[1]);
  expect(tiles[1],String(width)).toEqual(tiles[2]);
 }
});

for (const [width,height] of [[390,844],[1366,900]]) {
 test('Work chart choices centre smoothly from three positions at '+width,async({browser})=>{
  const phone=width<737;
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'no-preference'});
  await page.goto('/work');
  await page.evaluate(()=>document.fonts.ready);
  const row=page.locator('.anomaly-peek');
  // Native smooth scrolling can coalesce into a single event on headless
  // Windows. Record the browser request as well as the observed positions.
  if(phone) await page.evaluate(()=>{
   const scroll=window.scrollTo.bind(window);
   window.scrollTo=(...args)=>{
    if(args[0]?.behavior==='smooth') window.smoothTarget=args[0].top;
    return scroll(...args);
   };
  });
  for(const [name,start] of [['series',.84],['graph',.16],['site',.5]]){
   const button=row.locator('[data-peek="'+name+'"]');
   await button.evaluate((el,start)=>{
    const b=el.getBoundingClientRect();
    scrollBy(0,b.top+b.height/2-innerHeight*start);
    window.smoothTarget=null;
    window.positions=[scrollY];
    window.onscroll=()=>window.positions.push(scrollY);
   },start);
   if(phone) await button.tap(); else await button.click();
   await expect(button).toHaveAttribute('aria-pressed','true');
   // Looked at every 50 ms: the default gaps grow to a second, longer than the ease itself.
   await expect.poll(()=>row.evaluate(el=>{
    const b=el.getBoundingClientRect();
    const inset=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
    return Math.abs((b.top+b.bottom-innerHeight-inset)/2);
   }),{intervals:[50]}).toBeLessThan(8);
   const startY=await page.evaluate(()=>window.positions[0]);
   if(phone){
    const target=await page.evaluate(()=>window.smoothTarget);
    expect(target).toBeGreaterThan(0);
    expect(Math.abs(target-startY)).toBeGreaterThan(8);
    await expect.poll(()=>page.evaluate(()=>scrollY),{intervals:[50]}).toBeCloseTo(target,0);
   }
   const ys=await page.evaluate(()=>[...window.positions,scrollY]);
   if(!phone) expect(new Set(ys).size).toBeGreaterThan(2);
   const direction=Math.sign(ys.at(-1)-ys[0]);
   for(let i=1;i<ys.length;i++) expect((ys[i]-ys[i-1])*direction).toBeGreaterThanOrEqual(-1);
  }
  await page.close();
 });
}

for (const [width,height] of [[390,844],[1366,900]]) {
 test('Work scenes settle consistently from high, middle and low at '+width,async({browser})=>{
  const phone=width<737;
  const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'no-preference'});
  // Each scene and starting height still gets its own fresh load, but the nine run side by side in nine tabs
  // (one after another until 23 Dec 2026, about 1.8 s each): no landing depends on another tab.
  const land=async(company,start)=>{
   const page=await context.newPage();
   const root=peek(page,company);
   const button=chip(root);
   await page.goto('/work');
   await page.evaluate(()=>document.fonts.ready);
   await button.evaluate((el,start)=>{
    const b=el.getBoundingClientRect();
    scrollBy(0,b.top+b.height/2-innerHeight*start);
   },start);
   await page.waitForTimeout(300);
   if(phone) await button.tap(); else await button.click();
   await expect(card(root)).toBeVisible();
   // Wait for the landing to end (a fixed 1.2 s wait until 22 Dec 2026): the page and the card must hold still for
   // six looks 50 ms apart, 4 s at most. The desktop ease starts a frame after the click and runs for up to a second;
   // a phone may issue its smooth scroll again 520 ms after the tap (zoom.frame in internship-peek.js), so there only
   // looks from 600 ms on count.
   const settled=await card(root).evaluate((el,phone)=>new Promise(resolve=>{
    const began=performance.now();
    let last='',still=0;
    (function look(){
     const b=el.getBoundingClientRect(),now=scrollY+' '+b.top+' '+b.height,waited=performance.now()-began;
     still=now===last&&waited>=(phone?600:0)?still+1:0;
     last=now;
     if(still>=6||waited>=4000)resolve(still>=6);else setTimeout(look,50);
    })();
   }),phone);
   expect(settled,company+' from '+start+' must settle within 4 seconds').toBe(true);
   const box=await card(root).boundingBox();
   expect(box.y,company).toBeGreaterThanOrEqual(phone?0:55);
   expect(box.y+box.height,company).toBeLessThanOrEqual(height);
   return Math.round(box.y);
  };
  await Promise.all(['shopee','league','league-ab'].map(async company=>{
   const landings=await Promise.all([.16,.5,.84].map(start=>land(company,start)));
   expect(Math.max(...landings)-Math.min(...landings),company+' '+landings).toBeLessThan(10);
  }));
  await context.close();
 });
}
