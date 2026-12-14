const {test,expect}=require('@playwright/test');
const peek=(page,company)=>page.locator('[data-company="'+company+'"]');
const chip=root=>root.locator('.internship-demo-peek__chip');
const card=root=>root.locator('.internship-demo-card');

test('Cyber Detection plays the three full charts inline and pauses on request or off screen',async({page})=>{
 // Advance real animation frames at fixed intervals. A busy CI machine can
 // otherwise miss the packet, which crosses the graph in only 900 ms.
 await page.clock.install();
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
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
 await page.clock.runFor(5000);
 await expect(tag).toHaveCSS('opacity','1');
 await pause.click();
 await expect(pause).toHaveAccessibleName('Play charts');
 const held=await progress();
 await page.clock.runFor(250);
 expect(await progress()).toBe(held);
 await pause.click();
 // Each chart has an eight-second slot. Inspect the series at 9s and
 // the moving packet one second into the graph at 17s.
 await page.clock.runFor(4000);
 await expect(selected.locator('.peek-line')).toBeVisible();
 await expect(selected.locator('.peek-flag').first()).toBeVisible();
 expect((await row.boundingBox()).height).toBe(h);
 await page.clock.runFor(8000);
 await expect(selected.locator('.peek-odd')).toBeVisible();
 await expect(selected.locator('.peek-odd-packet')).toHaveAttribute('visibility','visible');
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
  const chips = page.locator('.anomaly-peek__chip');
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
      expect((await row.boundingBox()).height).toBe(height);
      const [first, last, chart] = await Promise.all([chips.first().boundingBox(), chips.last().boundingBox(), panel.boundingBox()]);
      expect(first.height).toBeGreaterThanOrEqual(44);
      expect((await panel.locator('svg').boundingBox()).height).toBeCloseTo(130, 0);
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
 for(const scene of await league.locator('svg.league-brand-scene').all()){
  await expect(scene.locator('.lg-keys text')).toHaveText(['Photo','Bio','Interests']);
  await expect(scene.locator('.lg-beams path')).toHaveCount(3);
  await expect(scene.locator('.lg-beams path').first()).toHaveCSS('opacity','0');
 }
 for(const link of await league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-link').all())await expect(link).toHaveCSS('stroke-dashoffset','0px');
 for(const frame of await league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-frame').all())await expect(frame).toHaveCSS('opacity','0');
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
 await expect(league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-seps rect')).toHaveCount(await league.locator('svg.league-brand-scene:not(.league-brand-scene--m) .lg-sep').count());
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
 for(const edge of await shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-edge').all())await expect(edge).toHaveCSS('stroke-dasharray','none');
 for(const rect of await shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-chip rect').all())expect(await rect.getAttribute('fill-opacity')).toBeNull();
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

test('agentic hunt shows evidence before review and explains uncertainty without shifting the card',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 for(const width of [1366,900]){
  await page.setViewportSize({width,height:844});
  await page.goto('/work');
  const root=peek(page,'agentic'), c=card(root), scene=c.locator('.ag-scene');
  if(width < 981) await chip(root).click();
  await expect(c).toHaveClass(/is-playing/);
  await expect(c.locator('.hunt-control')).toHaveText('Pause');
  await page.waitForTimeout(750);
  expect(await scene.evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.animationName?.startsWith('ag-')).every(a=>a.playbackRate===0.5))).toBe(true);
  const seek=ms=>scene.evaluate((e,t)=>e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=t;}),ms);
  await expect(scene.locator('.voice > span')).toHaveText(['Hypothesis agent','Detection agent','Report agent']);
  await expect(scene.locator('.voice > svg')).toHaveCount(3);
  const dispatch=scene.locator('.orchestrator');
  await expect(dispatch.locator('circle')).toHaveCount(1);
  await expect(dispatch.locator('path')).toHaveCount(3);
  const label=scene.locator('.ag-step').first().locator('text.mint');
  await expect(label).toHaveText('Orchestrator agent');
  expect(await label.evaluate(el=>el.getBoundingClientRect().right <
    el.parentNode.querySelector('.role circle').getBoundingClientRect().left)).toBe(true);
  await seek(1850);
  await expect(scene.locator('.checking')).toHaveCSS('opacity','1');
  await expect(scene.locator('.checking + .arrive')).toHaveCSS('opacity','0');
  await seek(3000);
  await expect(scene.locator('.checking')).toHaveCSS('opacity','0');
  await expect(scene.locator('.checking + .arrive')).toHaveCSS('opacity','1');
  const finding = scene.locator('.ag-step').nth(1).locator('.arrive').filter({hasText:'1 rare task'});
  await expect(finding).toHaveCSS('opacity','0');
  await expect(scene.locator('.voice p').nth(1)).toHaveCSS('opacity','1');
  const explanation=scene.locator('.voice p span');
  await expect(explanation).toContainText('One task is set to start it later.');
  await expect(explanation).toHaveCSS('opacity','0');
  await seek(3850);
  await expect(finding).toHaveCSS('opacity','1');
  await expect(explanation).toHaveCSS('opacity','1');
  await expect(scene.locator('.ag-step .task-clock.flagged')).toHaveCount(2);
  await expect(scene.locator('.pending')).toHaveCSS('opacity','1');
  await expect(scene.locator('.verdict')).toHaveCSS('opacity','0');
  const report=scene.locator('.voice p').last();
  await expect(report).toHaveCSS('opacity','0');
  const height=(await scene.boundingBox()).height;
  // The clock crosses the gutter before the evidence sheet takes it over.
  await seek(4160);
  const flight=scene.locator('.transfer');
  const clocks=scene.locator('.task-clock.flagged circle');
  const center=async el=>{const b=await el.boundingBox();return b.x+b.width/2;};
  await expect(flight).toHaveCSS('opacity','1');
  expect(await center(flight)).toBeGreaterThan(await center(clocks.first()));
  expect(await center(flight)).toBeLessThan(await center(clocks.last()));
  await expect(scene.locator('.task-clock.flagged').last()).toHaveCSS('opacity','0');
  await seek(4580);
  await expect(flight).toHaveCSS('opacity','0');
  await expect(scene.locator('.task-clock.flagged').last()).toHaveCSS('opacity','1');
  await expect(scene.locator('.verdict')).toHaveCSS('opacity','0');
  await seek(6500);
  await expect(scene.locator('.pending')).toHaveCSS('opacity','0');
  await expect(scene.locator('.verdict')).toHaveCSS('opacity','1');
  await expect(report).toHaveCSS('opacity','1');
  await expect(report).toContainText('routine update');
  expect((await scene.boundingBox()).height).toBe(height);
 }
});

test('agentic AI chart docks on desktop: a click unfolds it in the flow without a scroll jump, the chip, its close button or Escape folds it, other charts leave it open, and it replays',async({page})=>{
 const root=peek(page,'agentic'), c=card(root), next=page.locator('#cloud-analytics');
 await page.setViewportSize({width:1440,height:900});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 const docTop=loc=>loc.evaluate(e=>e.getBoundingClientRect().top+scrollY);
 await expect(c).toHaveClass(/is-open/);
 await expect(chip(root)).toBeHidden();
 expect(await page.evaluate(()=>scrollY)).toBe(0);
 const control=c.locator('.hunt-control');
 await expect(control).toHaveText('Pause');
 await control.click();
 await expect(control).toHaveText('Resume');
 await control.click();
 await expect(control).toHaveText('Pause');
 await c.locator('.ag-close').click();
 await expect(c).not.toHaveClass(/is-open/);
 // The chip low on the screen, as a reader meets it. Hovering it opens nothing and moves nothing.
 await chip(root).evaluate(e=>scrollBy(0,e.getBoundingClientRect().bottom-(innerHeight-80)));
 await page.waitForTimeout(150);
 const y0=await page.evaluate(()=>scrollY), n0=await docTop(next);
 await chip(root).hover();
 await page.waitForTimeout(400);
 await expect(c).not.toHaveClass(/is-open/);
 expect(await page.evaluate(()=>scrollY)).toBe(y0);
 // A click: the card unfolds in the flow and the next case study moves down by its height, in steps no frame reverses;
 // the page eases only as far as the card's foot needs, keeping the chip on screen under the bar.
 await page.evaluate(()=>{window.__f=[];const n=document.querySelector('#cloud-analytics'),t0=performance.now();const f=()=>{window.__f.push([scrollY,n.getBoundingClientRect().top+scrollY]);if(performance.now()-t0<1300)requestAnimationFrame(f);};requestAnimationFrame(f);});
 await chip(root).click();
 await expect(c).toHaveClass(/is-playing/);
 await page.waitForTimeout(1400);
 const f=await page.evaluate(()=>window.__f);
 for(let i=1;i<f.length;i++){expect(f[i][0]).toBeGreaterThanOrEqual(f[i-1][0]-0.5);expect(f[i][1]).toBeGreaterThanOrEqual(f[i-1][1]-0.5);}
 const cb=await c.boundingBox(), kb=await chip(root).boundingBox();
 expect(Math.abs((await docTop(next))-n0-cb.height-(cb.y-kb.y-kb.height))).toBeLessThan(4);
 expect(cb.y+cb.height).toBeLessThanOrEqual(900);
 expect(kb.y).toBeGreaterThanOrEqual(80);
 await expect(c).toHaveCSS('position','relative');
 await expect(chip(root)).toHaveAttribute('aria-expanded','true');
 // Nothing dims, and the call to action steps back while it is open.
 expect(await c.evaluate(e=>getComputedStyle(e,'::before').content)).toBe('none');
 await expect(page.locator('#agentic-ai .internship-demo-hint')).toHaveCSS('opacity','0');
 // Escape dismisses the floating preview first. The inline detection chart stays visible.
 const shopee=chip(peek(page,'shopee'));
 await shopee.scrollIntoViewIfNeeded();
 await page.mouse.move(5,5);   // (a glide locks hovers until the mouse itself moves)
 await shopee.hover();
 await expect(card(peek(page,'shopee'))).toHaveClass(/is-open/);
 await expect(c).toHaveClass(/is-open/);
 await page.keyboard.press('Escape');
 await expect(card(peek(page,'shopee'))).not.toHaveClass(/is-open/);
 const site=page.locator('[data-peek="site"]');
 await site.scrollIntoViewIfNeeded();
 await site.click();
 await expect(site).toHaveAttribute('aria-pressed','true');
 await expect(c).toHaveClass(/is-open/);
 // Escape again, from well past the chip: the chart folds and the page eases back to the chip.
 await page.keyboard.press('Escape');
 await expect(c).not.toHaveClass(/is-open/);
 await expect.poll(async()=>(await chip(root).boundingBox()).y).toBeGreaterThan(60);
 // A second click on the chip folds it; so does the round close button, which hands focus back to the chip.
 await chip(root).click();
 await expect(c).toHaveClass(/is-open/);
 await chip(root).click();
 await expect(c).not.toHaveClass(/is-open/);
 await expect(chip(root)).toHaveAttribute('aria-expanded','false');
 await chip(root).click();
 await page.waitForTimeout(1200);
 const x=c.locator('.ag-close');
 await expect(x).toBeVisible();
 const xb=await x.boundingBox();
 expect(xb.x+xb.width).toBeLessThan(cb.x+cb.width);
 expect(xb.y-cb.y).toBeLessThan(40);
 await x.click();
 await expect(c).not.toHaveClass(/is-open/);
 await expect(chip(root)).toBeFocused();
 // Across 737px the docked card and the phone card are different layouts: an open one closes.
 await chip(root).click();
 await expect(c).toHaveClass(/is-open/);
 await page.setViewportSize({width:700,height:900});
 await expect(c).not.toHaveClass(/is-open/);
 await page.setViewportSize({width:1440,height:900});
 await expect(chip(root)).toBeHidden();
 await expect(c).toHaveClass(/is-open/);
 // The last frame stays until the reader replays the sequence.
 await expect(control).toHaveText('Replay',{timeout:18000});
 await page.waitForTimeout(600);
 await expect(c.locator('.verdict')).toHaveCSS('opacity','1');
 await control.click();
 await expect(control).toHaveText('Pause');
 await expect(c.locator('.verdict')).toHaveCSS('opacity','0');
 await expect(c).toHaveClass(/is-open/);
});
test('the Work walkthrough follows layout changes without overriding a desktop dismissal',async({page})=>{
 const root=peek(page,'agentic'), c=card(root);
 const resize=width=>page.setViewportSize({width,height:960});
 await resize(390);
 await page.goto('/work');
 await chip(root).click();
 await c.getByRole('button',{name:'Next'}).click();
 await expect(c.locator('.ag-step:visible')).toHaveCount(1);
 await resize(1366);
 await expect(chip(root)).toBeHidden();
 await expect(c.locator('.ag-step:visible')).toHaveCount(3);
 await expect(c.locator('.ag-step[aria-hidden]')).toHaveCount(0);
 await resize(390);
 await expect(c).toBeHidden();
 await resize(900);
 await expect(chip(root)).toHaveAccessibleName('Hunt from a report');
 await resize(981);
 await expect(c).toBeVisible();
 await expect(chip(root)).toBeHidden();
 await c.locator('.ag-close').click();
 await resize(390);
 await expect(chip(root)).toHaveAccessibleName('View the walkthrough');
 await resize(1366);
 await expect(chip(root)).toHaveAccessibleName('Hunt from a report');
 await expect(c).toBeHidden();
});
// Phones and touch keep the shipped inline card: a tap opens it, with no close button, the hint above the chip.
test('agentic AI chart: phones and touch tablets keep the inline card, with no close button',async({browser})=>{
 for(const [width,height] of [[390,844],[768,1024]]){
  const ctx=await browser.newContext({baseURL:test.info().project.use.baseURL,viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  await page.goto('/work');
  const root=peek(page,'agentic'), c=card(root);
  await chip(root).tap();
  await expect(c).toHaveClass(/is-open/);
  await expect(c.locator('.ag-close')).toBeHidden();
  if(width<737)await expect(c.locator('.hunt-steps')).toBeVisible();
  else expect(await c.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(await page.locator('#agentic-ai').evaluate(a=>Math.min(736,Math.round(a.clientWidth-parseFloat(getComputedStyle(a).paddingLeft)-parseFloat(getComputedStyle(a).paddingRight)))));
  const h=await page.locator('#agentic-ai .internship-demo-hint').boundingBox(),k=await chip(root).boundingBox();
  if(width<737){expect(h).toBeNull();await expect(chip(root)).toHaveAccessibleName('View the walkthrough');}
  else expect(h.y+h.height).toBeLessThan(k.y);
  await chip(root).tap();
  await expect(c).not.toHaveClass(/is-open/);
  await ctx.close();
 }
});
// 10 Nov 2026 (owner: "fix", then "add the polish ones also", after a review that measured each of these on recordings).
test('phone walkthrough animates only the selected step and keeps controls in place', async({page})=>{
 for (const [width,height,reducedMotion] of [[320,568,'no-preference'],[375,548,'reduce'],[390,844,'no-preference']]){
  await page.setViewportSize({width,height});
  await page.emulateMedia({reducedMotion});
  await page.goto('/work');
  const root=peek(page,'agentic'), c=card(root);
  await chip(root).click();
  const reduced=reducedMotion==='reduce';
  const control=c.locator('.hunt-control');
  await expect(c).toHaveClass(reduced ? /is-still/ : /is-playing/);
  await expect(control).toBeVisible({visible:!reduced});
  await expect(c).toBeInViewport({ratio:.98});
  await page.waitForTimeout(550);
  const next=c.locator('.hunt-steps button').last(), back=c.locator('.hunt-steps button').first();
  const top=await next.evaluate(e=>e.getBoundingClientRect().top+scrollY);
  const at=async n=>{
   const steps=c.locator('.ag-step');
   for(let i=0;i<3;i++)await expect(steps.nth(i)).toBeVisible({visible:n===i});
   await expect(c.locator('.hunt-steps span')).toHaveText((n+1)+' of 3');
   await expect(next).toHaveAccessibleName(n===2?'Done':'Next');
   await expect(next.locator('svg')).toHaveCount(n===2?0:1);
   expect((await next.boundingBox()).height).toBeGreaterThanOrEqual(44);
   const states=()=>steps.evaluateAll(nodes=>nodes.map(step=>step.getAnimations({subtree:true}).some(a=>a.playbackRate===.8)));
   await expect.poll(states).toEqual([0,1,2].map(i=>!reduced&&i===n));
   const hidden=c.locator('.ag-step[aria-hidden=true]');
   expect(await hidden.evaluateAll(nodes=>nodes.flatMap(el=>el.getAnimations({subtree:true})).length)).toBe(0);
   if(reduced) expect(await c.locator('.ag-scene').evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);
   expect(Math.abs(await next.evaluate(e=>e.getBoundingClientRect().top+scrollY)-top)).toBeLessThan(2);
  };
  await at(0); await expect(back).toBeDisabled();
  await next.click(); await at(1);
  await back.click(); await at(0);
  await next.click(); await next.click(); await at(2);
  if(!reduced){
   await control.click();
   await expect(control).toHaveText('Resume');
   await control.click();
   await expect(control).toHaveText('Replay',{timeout:8000});
  }
  await expect(c.locator('.voice p').last()).toHaveCSS('opacity','1');
  await expect(c.locator('.voice p').last()).toContainText('routine update');
  await at(2);
  // The clock arrives where the search left it and lands on the report.
  const path=await c.locator('.handover').evaluate(g=>{
   const track=g.getAnimations().find(a=>a.animationName==='ag-handover');
   if(!track)return null;
   const positions=[0,200,400].map(t=>{
    track.currentTime=t;
    return Math.round(new DOMMatrix(getComputedStyle(g).transform).m41);
   });
   track.finish();
   return positions;
  });
  if(reduced) expect(path).toBeNull();
  else {
   expect(path[0]).toBe(236);
   expect(path[1]).toBeGreaterThan(0);
   expect(path[1]).toBeLessThan(path[0]);
   expect(path[2]).toBe(0);
  }
  if(!reduced){
   await control.click();
   await expect(control).toHaveText('Pause');
   await at(2);
  }
  await expect(next).toHaveText('Done');
  await next.click();
  await expect(chip(root)).toHaveAttribute('aria-expanded','false');
  await expect(c).toBeHidden();
 }
});

test('desktop walkthrough pauses while outside the viewport',async({page})=>{
 const root=peek(page,'agentic'), c=card(root), scene=c.locator('.ag-scene');
 await page.setViewportSize({width:1366,height:768});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 const count=state=>scene.evaluate((e,s)=>e.getAnimations({subtree:true}).filter(a=>a.animationName&&a.playState===s).length,state);
 await expect.poll(()=>count('running')).toBeGreaterThan(0);
 await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
 await expect.poll(()=>count('running')).toBe(0);
 expect(await count('paused')).toBeGreaterThan(0);
 await c.evaluate(e=>e.scrollIntoView({block:'center'}));
 await expect.poll(()=>count('running')).toBeGreaterThan(0);
});

test('phone charts stay open while the page scrolls and a finger lands elsewhere; the chip closes them',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/work');
 const touchDown=()=>page.evaluate(()=>document.querySelector('#main').dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true})));
 for(const company of ['shopee','league','league-ab','agentic']){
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
 await page.locator('#agentic-demo-card .ag-close').click();
 // Reopening takes an explicit click,
 // and its call to action sits beside the chip; phones use one self-contained play button.
 await expect(page.locator('#agentic-ai .internship-demo-hint')).toHaveText('Click the chart to see it in action',{useInnerText:true});
 {const h=await page.locator('#agentic-ai .internship-demo-hint').boundingBox(),c=await chip(peek(page,'agentic')).boundingBox();expect(h.x).toBeGreaterThan(c.x+c.width);expect(Math.abs((h.y+h.height/2)-(c.y+c.height/2))).toBeLessThan(3);}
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
 await expect(page.locator('#agentic-ai .internship-demo-hint')).toBeHidden();
 await expect(chip(peek(page,'agentic'))).toHaveAccessibleName('View the walkthrough');
 await expect(chip(peek(page,'agentic')).locator('.internship-demo-peek__mini svg')).toBeVisible();
 await page.setViewportSize({width:1366,height:768});
 await expect(page.locator('#agentic-demo-card')).toBeVisible();
 await expect(chip(peek(page,'agentic'))).toBeHidden();
});

test('smart zoom: a click near the bottom eases the whole card into view, keeps the chip on screen, and hover never scrolls',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/work');
 const lower=async loc=>{await loc.evaluate(e=>{const r=e.getBoundingClientRect();scrollBy(0,r.bottom-(innerHeight-120));});await page.waitForTimeout(150);};
 for(const [chipSel,cardSel] of [['[data-company="shopee"] button','#shopee-demo-card'],['[data-company="league-ab"] button','#league-ab-card']]){
  const c=page.locator(chipSel);
  await lower(c);
  const y=await page.evaluate(()=>scrollY);
  await c.hover();
  await page.waitForTimeout(500);
  expect(await page.evaluate(()=>scrollY)).toBe(y);
  await c.click();
  await page.waitForTimeout(1300);
  const box=await page.locator(cardSel).boundingBox(),chipBox=await c.boundingBox();
  expect(box.y+box.height).toBeLessThanOrEqual(768);
  expect(chipBox.y).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.mouse.move(0,0);
 }
});

test('Replay from a chosen step restarts the matching evidence and resumes the walkthrough',async({page})=>{
 await page.setViewportSize({width:1366,height:850});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 const c=page.locator('#agentic-demo-card');
 await c.locator('.hunt-control').click();
 await c.getByRole('button',{name:'Replay from Hand off for review'}).click();
 await expect(c.locator('.hunt-control')).toHaveText('Pause');
 const time=()=>c.locator('.ag-scene').evaluate(el=>el.getAnimations({subtree:true}).find(a=>a.animationName==='ag-grow').currentTime);
 await expect.poll(time).toBeGreaterThanOrEqual(4050);
 await expect(c.locator('.verdict')).toHaveCSS('opacity','1');
 await c.getByRole('button',{name:'Replay from Check the schedule'}).click();
 await expect(c.locator('.verdict')).toHaveCSS('opacity','0');
 expect(await time()).toBeGreaterThanOrEqual(1650);
 expect(await time()).toBeLessThan(3400);
 await c.getByRole('button',{name:'Replay from Read the report'}).click();
 await expect.poll(time).toBeLessThan(1550);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(c.locator('.ag-seek:visible')).toHaveCount(0);
 await expect(c.locator('.verdict')).toHaveCSS('opacity','1');
});

test('Work separates DSTA headers, groups internship dates with employers and brings phone demos forward',async({page})=>{
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('#agentic-demo-card .ag-close').click();
 await expect(page.locator('#agentic-demo-card')).toBeHidden();
 for(const width of [1366,981,768,390,320]){
  await page.setViewportSize({width,height:844});
  const cards=await page.locator('.case-study').evaluateAll(cards=>cards.map(c=>{
   const rect=sel=>c.querySelector(sel).getBoundingClientRect();
   const heading=rect('.case-study__company, .case-study__company-context');
   return {id:c.id,internship:c.classList.contains('case-study--internship'),
    company:heading.bottom, right:heading.right, left:rect('h2').left,
    title:rect('h2').top, story:rect('.case-study__writeup, .case-study__lede').top};
  }));
  for(const c of cards){
   if(c.internship && width>736){
    expect(c.left,c.id+' task beside employer at '+width).toBeGreaterThan(c.right);
    expect(c.title,c.id+' compact row at '+width).toBeLessThan(c.company);
    continue;
   }
   expect(c.title,c.id+' title at '+width).toBeGreaterThan(c.company);
   expect(c.story,c.id+' story at '+width).toBeGreaterThan(c.company);
  }
 }
 await page.setViewportSize({width:390,height:844});
 await page.reload();
 for(const [id,peekSel,textSel] of [['agentic-ai','.internship-demo-peek','.case-study__writeup'],['cloud-analytics','.anomaly-peek','.case-study__lede']]){
  const [afterResult,beforeText]=await page.locator('#'+id).evaluate((c,[p,t])=>{const result=c.querySelector('.case-study__result').getBoundingClientRect(),pk=c.querySelector(p).getBoundingClientRect(),tx=c.querySelector(t).getBoundingClientRect();return [pk.top-result.bottom,tx.top-pk.bottom];},[peekSel,textSel]);
  expect(afterResult,id+' charts after the result').toBeGreaterThan(0);
  expect(beforeText,id+' charts before the text').toBeGreaterThan(0);
 }
 expect(await page.locator('#agentic-ai .internship-demo-peek__chip').evaluate(e=>e.getBoundingClientRect().bottom+scrollY)).toBeLessThan(600);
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
   await expect.poll(()=>row.evaluate(el=>{
    const b=el.getBoundingClientRect();
    const inset=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
    return Math.abs((b.top+b.bottom-innerHeight-inset)/2);
   })).toBeLessThan(8);
   const startY=await page.evaluate(()=>window.positions[0]);
   if(phone){
    const target=await page.evaluate(()=>window.smoothTarget);
    expect(target).toBeGreaterThan(0);
    expect(Math.abs(target-startY)).toBeGreaterThan(8);
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeCloseTo(target,0);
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
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'no-preference'});
  for(const company of ['agentic','shopee','league','league-ab']){
   const root=peek(page,company);
   const button=company==='agentic'&&!phone ? root.locator('.ag-seek').nth(1) : chip(root);
   const landings=[];
   for(const start of [.16,.5,.84]){
    await page.goto('/work');
    await page.evaluate(()=>document.fonts.ready);
    await button.evaluate((el,start)=>{
     const b=el.getBoundingClientRect();
     scrollBy(0,b.top+b.height/2-innerHeight*start);
    },start);
    await page.waitForTimeout(300);
    if(phone) await button.tap(); else await button.click();
    await expect(card(root)).toBeVisible();
    await page.waitForTimeout(1200);
    const box=await card(root).boundingBox();
    expect(box.y,company).toBeGreaterThanOrEqual(phone?0:55);
    expect(box.y+box.height,company).toBeLessThanOrEqual(height);
    landings.push(Math.round(box.y));
   }
   expect(Math.max(...landings)-Math.min(...landings),company+' '+landings).toBeLessThan(10);
  }
  await page.close();
 });
}
