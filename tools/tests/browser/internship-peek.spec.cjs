const {test,expect}=require('@playwright/test');
const peek=(page,company)=>page.locator('[data-company="'+company+'"]');
const chip=root=>root.locator('.internship-demo-peek__chip');
const card=root=>root.locator('.internship-demo-card');

test('internship peeks: hover previews, click pins, focus drops a foreign pin, Escape closes, reduced motion holds the final frame',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/experience');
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
  await page.goto('/experience');
  const shopee=peek(page,'shopee'),league=peek(page,'league');
  await chip(shopee).click();
  await expect(chip(shopee)).toHaveAttribute('aria-expanded','true');
  await expect(card(shopee)).toHaveCSS('position','static');
  await expect(shopee.locator('svg.sp-brand:not(.sp-brand--m) .sp-result')).toHaveCSS('opacity','1');
  // Phones drop the floating return-to-top on the Work page (it sat on the tags and chips), as Personal does.
  const toTop=page.locator('#return-to-top');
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
  await expect(toTop).toHaveCSS('pointer-events','auto');
  await expect(toTop).toHaveCSS('opacity','1');
 }
});

test('agentic AI chart: a click docks it in its card on desktop, it plays one ~16 s hunt in three narrative steps and replays, reduced motion holds the final frame, and phones get the stacked drawing',async({page})=>{
 const scene=root=>card(root).locator('svg.ag-scene:not(.ag-scene--m)');
 const phoneScene=root=>card(root).locator('svg.ag-scene--m');
 const shown=loc=>loc.evaluate(e=>+getComputedStyle(e).opacity);
 await page.setViewportSize({width:1366,height:768});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/experience');
 const root=peek(page,'agentic');
 await expect(chip(root)).toHaveAccessibleName('Hunt from a report');
 // Desktop: a click opens it inside the card, in the page's flow (17 Nov 2026); a hover does not.
 await root.dispatchEvent('mouseenter');
 await expect(card(root)).not.toHaveClass(/is-open/);
 await chip(root).click();
 await expect(card(root)).toHaveClass(/is-open/);
 await expect(card(root)).toHaveClass(/is-still/);
 await expect(card(root)).toHaveCSS('position','relative');
 await expect(scene(root)).toBeVisible();
 await expect(phoneScene(root)).toBeHidden();
 // Reduced motion holds the final frame: all three steps, the human and the second search's find shown; nothing
 // transient (the first query, the notes, glows, beams, Detection's old wire) is left on screen; the second query, the logs with their one lit result and the supervisor's wire to Detection stay. The dotted outline Detection leaves (owner) goes, with the line from it, as the new wire finishes half a second after Detection lands (7 Nov 2026, rounds 2 and 3: a lasting empty box read as a missing agent).
 for(const s of ['.ag-s0','.ag-s1','.ag-s2','.ag-ana','.ag-odo','.ag-tl-out','.ag-ring','.ag-qw','.ag-card','.ag-decides','.ag-wire2','.ag-q1'])expect(await shown(scene(root).locator(s))).toBe(1);
 for(const s of ['.ag-n0','.ag-pk','.ag-q0','.ag-gl0','.ag-gl1','.ag-wire-det','.ag-slot','.ag-ln1','.ag-cft'])expect(await shown(scene(root).locator(s))).toBe(0);
 for(const o of await scene(root).locator('.ag-b-glow, .ag-halo, .ag-beam, .ag-bar, .ag-tm, .ag-hk').evaluateAll(es=>es.map(e=>+getComputedStyle(e).opacity)))expect(o).toBe(0);
 // The final frame shows the second query typed out: its cover wiped away and its caret gone (it showed an empty strip until 5 Nov 2026).
 expect(await scene(root).locator('.ag-q1 .ag-qc').evaluate(e=>e.getBoundingClientRect().width)).toBeLessThan(1);
 expect(await shown(scene(root).locator('.ag-q1 .ag-qk'))).toBe(0);
 // The other 31 found stay faintly lit (5 Nov 2026; .25, the chart's waiting level, since 7 Nov 2026), so the unusual one reads as one of the 32.
 for(const o of await scene(root).locator('.ag-tl:not(.ag-tl-out)').evaluateAll(es=>es.map(e=>+getComputedStyle(e).opacity)))expect(o).toBeCloseTo(.25,2);
 // The count steps 4 a column with the beam (7 Nov 2026), each number right-aligned beside one "found" drawn once, so
 // nothing moves as it counts; it rests on 32. The logs are three opacity-only rects a tile, 32 tiles.
 await expect(scene(root).locator('.ag-odo .ag-cnv')).toHaveCount(8);
 await expect(scene(root).locator('.ag-odo .ag-cnv').last()).toHaveText('32');
 await expect(scene(root).locator('.ag-odo .ag-fd')).toHaveText('found');
 expect(await scene(root).locator('.ag-odo .ag-cnv').evaluateAll(es=>es.every(e=>e.getAttribute('text-anchor')==='end'))).toBe(true);
 await expect(scene(root).locator('.ag-logs .ag-t')).toHaveCount(32);
 const words=await scene(root).textContent();
 for(const s of ['Agentic Threat Hunting','From a ransomware report to one lead','Purpose-built agents','Equipped to adapt','Surface to the analyst','Supervisor','Hypothesis','Detection','Reporting','Ransomware report','Event logs','A local model does best with one job, so','each narrow agent gets only the tools','and context that job needs.','Only a human','No results can mean a bad query, not a','safe network. So the agent rewrites it,','checks the fix and searches again.','Fields and syntax checked','1 unusual','Agents flag what looks suspicious, with','analyst makes the call.','Scheduled Task','ATT&CK T1053.005','Analyst decides','A known attacker trick'])expect(words).toContain(s);
 const label=await scene(root).getAttribute('aria-label');
 expect(label.startsWith('An illustrative hunt.')).toBe(true);
 // The hunter's specifics are in the label, not on the chart.
 for(const s of ['schtasks.exe','event 4698','\\WinTaskUpdate','human analyst'])expect(label).toContain(s);
 // Generic and unquestionable: no real malware, internal component names, product names, counts of hits,
 // a root-level path as the reason, or the card's days-to-hours claim.
 const forbidden=/prime[- ]?th|SysUpdate|Evidence found|SPL crafter|Post-query|Splunk|root-level|days to hours|\bdays\b|\d+ hits|tokens?\b/i;
 expect(words).not.toMatch(forbidden);
 expect(label).not.toMatch(forbidden);
 // The card takes the text column's full width (990px at 1366: the floating 46rem card drew its sentences at 12px) and the drawing fills it.
 const c=await card(root).boundingBox(),d=await scene(root).boundingBox(),col=await page.locator('#agentic-ai').evaluate(a=>{const s=getComputedStyle(a);return a.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);});
 expect(Math.abs(c.width-d.width)).toBeLessThan(2);
 expect(Math.abs(c.width-col)).toBeLessThan(2);
 expect(c.width).toBeGreaterThan(960);
 await chip(root).click();
 await expect(card(root)).not.toHaveClass(/is-open/);
 // Playing: one hunt told as cause and effect, replayed by the shared loop once the final frame has held; no button, no story panel.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await chip(root).click();
 await expect(card(root)).toHaveClass(/is-playing/);
 const end=await card(root).evaluate(c=>Math.max(...c.getAnimations({subtree:true}).map(a=>a.effect.getComputedTiming().endTime).filter(Number.isFinite)));
 expect(end).toBeGreaterThan(11000);
 expect(end).toBeLessThan(17000);
 expect(await shown(scene(root).locator('.ag-s2'))).toBeLessThan(1);
 await expect(card(root).locator('.hsk-ctl')).toHaveCount(0);
 // The replay fades only what the run made: the report, the supervisor and the agents stay on screen through the seam (7 Nov 2026).
 await card(root).evaluate(c=>c.classList.add('is-fading'));
 await expect.poll(()=>scene(root).locator('.ag-run').first().evaluate(e=>+getComputedStyle(e).opacity)).toBe(0);
 for(const s of ['.ag-rep','.ag-hub','.ag-bh','.ag-br'])expect(await shown(scene(root).locator(s))).toBeGreaterThan(.5);
 await page.keyboard.press('Escape');
 await expect(chip(root)).toHaveAttribute('aria-expanded','false');
 // Phones: a tap opens it inline with the stacked drawing, and nothing scrolls sideways.
 await page.setViewportSize({width:390,height:844});
 await page.goto('/experience');
 await chip(root).click();
 // (in the flow, not floating; positioned, so its veil and edge take its own box: 10 Nov 2026)
 await expect(card(root)).toHaveCSS('position','relative');
 await expect(phoneScene(root)).toBeVisible();
 await expect(scene(root)).toBeHidden();
 // Phones draw the same full pictures above the words, stacked, and the whole drawing fits one phone screen
 // (owner, 1 Nov 2026, on an iPhone 16: "the whole animation is too long and cannot find the screen entirely").
 // (owner, 8 Nov 2026: "Should it take up slightly more of the screen to be readable?": it runs to the card's edges, as
 // wide as the article, and still fits an iPhone 16's 659px Safari viewport, less the 8px the page's framing keeps)
 // The card grows from scale(.92); visibility can resolve before that transition finishes.
 await expect.poll(async()=>{
  const phone=await phoneScene(root).boundingBox(), article=await page.locator('#agentic-ai').boundingBox();
  return phone.width-(article.width-4);
 }).toBeGreaterThan(0);
 const pb=await phoneScene(root).boundingBox(), ab=await page.locator('#agentic-ai').boundingBox();
 expect(pb.height).toBeGreaterThan(pb.width*1.5);
 expect(pb.width).toBeGreaterThan(ab.width-4);
 expect(pb.height*393/390).toBeLessThan(651);
 // The spotlight: once the tap has framed it, the rest of the page dims; scrolling it away lifts the dim for good.
 const spot=card(root);
 await expect(spot).toHaveClass(/is-spot/);
 // It takes the whole screen (owner, 8 Nov 2026: "needs to scroll a bit lower as doesnt take the full page"): a screen tall,
 // its top at the top; and it reads as lit ("the dim makes the screen a bit too dark. spotlight needs to be obvious"): a
 // lighter veil and a teal edge.
 await expect.poll(async()=>Math.abs((await spot.boundingBox()).y)).toBeLessThan(2);
 expect((await spot.boundingBox()).height).toBeGreaterThan(843);
 expect(await spot.evaluate(c=>getComputedStyle(c,'::before').boxShadow)).toContain('0.62');
 await expect.poll(()=>spot.evaluate(c=>+getComputedStyle(c,'::after').opacity)).toBe(1);
 expect(await spot.evaluate(c=>getComputedStyle(c,'::after').boxShadow)).toContain('rgba(40, 215, 197');
 // (8 Nov 2026 review: a phone-wide card hid a 1px .5 hairline, so the edge is 2px at .85; on a tall screen the drawing
 // sat at the top over about 200px of empty card, so it is centred)
 // (once its one swell of light on landing has settled)
 await expect.poll(()=>spot.evaluate(c=>getComputedStyle(c,'::after').boxShadow)).toMatch(/^rgba\(40, 215, 197, 0\.85\) 0px 0px 0px 2px inset/);
 const sb=await spot.boundingBox(), db=await phoneScene(root).boundingBox();
 expect(Math.abs((db.y-sb.y)-(sb.y+sb.height-db.y-db.height))).toBeLessThan(4);
 await page.evaluate(()=>scrollBy(0,400));
 await expect(spot).not.toHaveClass(/is-spot/);
 await page.evaluate(()=>scrollBy(0,-400));
 await page.waitForTimeout(300);
 await expect(spot).not.toHaveClass(/is-spot/);
 await expect(spot).toHaveClass(/is-open/);
 // The Menu pill stays away while the open card is under it, though the light has lifted (it had come back over the
 // chart's title on a scroll up).
 await expect(page.locator('#navPanelToggle')).toBeHidden();
 // A tap on the dimmed gutter beside the card lifts it (pointerup: iOS sends no click there).
 await chip(root).click();
 await chip(root).click();
 await expect(spot).toHaveClass(/is-spot/);
 await page.mouse.click(4, 420);
 await expect(spot).not.toHaveClass(/is-spot/);
 await expect(spot).toHaveClass(/is-open/);
 await expect(phoneScene(root).locator('.ag-t')).toHaveCount(32);
 await expect(phoneScene(root).locator('.ag-logo')).toHaveCount(1);
 // Phones join the steps on a spine (owner, 1 Nov 2026: "the connectivity between panels is not good on mobile"): three
 // numbers on it, the two runs between them that fill as each step's move travels, and Detection's traveller (the result
 // grows into the card itself, 7 Nov 2026), which shows only while it moves.
 await expect(phoneScene(root).locator('.ag-nd')).toHaveCount(3);
 await expect(phoneScene(root).locator('.ag-tk')).toHaveCount(2);
 await expect(phoneScene(root).locator('.ag-tv')).toHaveCount(1);
 for(const o of await phoneScene(root).locator('.ag-tv').evaluateAll(es=>es.map(e=>+getComputedStyle(e).opacity)))expect(o).toBe(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
// 17 Nov 2026 (owner: "do all", hunt-inline on lab/open-decisions): on a screen with a mouse the chart opens inside the
// dark card, in the flow, pushing the next case study down; nothing dims, and it stays open beside the hover charts.
test('agentic AI chart docks on desktop: a click unfolds it in the flow without a scroll jump, the chip, its close button or Escape folds it, other charts leave it open, and it replays',async({page})=>{
 const root=peek(page,'agentic'), c=card(root), next=page.locator('#cloud-analytics');
 await page.setViewportSize({width:1440,height:900});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/experience');
 const docTop=loc=>loc.evaluate(e=>e.getBoundingClientRect().top+scrollY);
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
 // A hover chart further down opens as usual and leaves the docked one open; an anomaly chart too, and Escape closes
 // that one first.
 const shopee=chip(peek(page,'shopee'));
 await shopee.scrollIntoViewIfNeeded();
 await page.mouse.move(5,5);   // (a glide locks hovers until the mouse itself moves)
 await shopee.hover();
 await expect(card(peek(page,'shopee'))).toHaveClass(/is-open/);
 await expect(c).toHaveClass(/is-open/);
 const site=page.locator('[data-peek="site"]');
 await site.scrollIntoViewIfNeeded();
 await site.click();
 await expect(site).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');
 await expect(site).toHaveAttribute('aria-expanded','false');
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
 // It replays like the other charts: the run, a 3 s hold, the rewind, and again.
 await chip(root).click();
 await expect(c).toHaveClass(/is-playing/);
 await expect(c).toHaveClass(/is-fading/,{timeout:25000});
 await expect(c).not.toHaveClass(/is-fading/,{timeout:3000});
 await expect(c).toHaveClass(/is-playing/);
 await expect(c).toHaveClass(/is-open/);
});
// Phones and touch keep the shipped inline card: a tap opens it, with no close button, the hint above the chip.
test('agentic AI chart: phones and touch tablets keep the inline card, with no close button',async({browser})=>{
 for(const [width,height] of [[390,844],[768,1024]]){
  const ctx=await browser.newContext({baseURL:test.info().project.use.baseURL,viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  await page.goto('/experience');
  const root=peek(page,'agentic'), c=card(root);
  await chip(root).tap();
  await expect(c).toHaveClass(/is-open/);
  await expect(c.locator('.ag-close')).toBeHidden();
  if(width<737)await expect(c).toHaveClass(/is-spot/);
  else expect(await c.evaluate(e=>Math.round(e.getBoundingClientRect().width))).toBe(await page.locator('#agentic-ai').evaluate(a=>Math.min(736,Math.round(a.clientWidth-parseFloat(getComputedStyle(a).paddingLeft)-parseFloat(getComputedStyle(a).paddingRight)))));
  const h=await page.locator('#agentic-ai .internship-demo-hint').boundingBox(),k=await chip(root).boundingBox();
  if(width<737){expect(h).toBeNull();await expect(chip(root)).toHaveAccessibleName('Play the threat hunt');}
  else expect(h.y+h.height).toBeLessThan(k.y);
  await chip(root).tap();
  await expect(c).not.toHaveClass(/is-open/);
  await ctx.close();
 }
});
// 10 Nov 2026 (owner: "fix", then "add the polish ones also", after a review that measured each of these on recordings).
test('agentic AI chart: a short phone shows all of it, reduced motion keeps its edge on the card, and it pauses off screen',async({page})=>{
 const root=peek(page,'agentic'), c=card(root), scene=c.locator('svg.ag-scene--m');
 // A short phone (375x548, an iPhone SE): the drawing narrows to fit the screen, so the lead card and the analyst are
 // on it (they sat 68px under the fold), and it never narrows below 85% of the card.
 await page.setViewportSize({width:375,height:548});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/experience');
 await chip(root).click();
 await expect.poll(async()=>Math.abs((await c.boundingBox()).y)).toBeLessThan(2);
 const sb=await scene.boundingBox(), cb=await c.boundingBox();
 expect(sb.y).toBeGreaterThanOrEqual(-1);
 expect(sb.y+sb.height).toBeLessThanOrEqual(549);
 expect(sb.width).toBeGreaterThan(cb.width*.85-1);
 // Reduced motion: the spotlight's edge is the card's own box (it drew 20px inside each side, through the step numbers).
 expect(await c.evaluate(e=>Math.abs(parseFloat(getComputedStyle(e,'::after').width)-e.getBoundingClientRect().width))).toBeLessThan(1);
 // A phone draws its two smallest strings at the labels' size; desktop keeps 9.
 for(const s of [/^Ransomware report$/,/^ATT&CK T1053\.005$/]){
  await expect(scene.locator('text',{hasText:s})).toHaveAttribute('font-size','10');
  await expect(c.locator('svg.ag-scene:not(.ag-scene--m) text',{hasText:s})).toHaveAttribute('font-size','9');
 }
 // The rewind brings a phone's faint Detection back in place in step 1; its lit copy stays out of it (it rose back over
 // the faint one and greyed after: a doubled badge, then a teal flash, on every loop).
 await c.evaluate(e=>e.classList.add('is-fading'));
 await page.waitForTimeout(450);
 expect(await scene.locator('.ag-tv1').evaluate(e=>+getComputedStyle(e).opacity)).toBe(0);
 expect(await scene.locator('.ag-det1').evaluate(e=>getComputedStyle(e).animationName)).toBe('ag-unghost');
 // Off screen the run pauses, and goes on from the same frame when it is back.
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/experience');
 await chip(root).click();
 await expect(c).toHaveClass(/is-playing/);
 const count=state=>c.evaluate((e,s)=>e.getAnimations({subtree:true}).filter(a=>a.animationName&&a.playState===s).length,state);
 await page.waitForTimeout(1800);
 expect(await count('running')).toBeGreaterThan(0);
 // Since 26 Nov 2026 the chart sits right after the rail, near the top of a phone, so the foot of the page takes it off screen.
 await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
 await expect.poll(()=>count('running')).toBe(0);
 expect(await count('paused')).toBeGreaterThan(0);
 await c.evaluate(e=>e.scrollIntoView({block:'start'}));
 await expect.poll(()=>count('paused')).toBe(0);
 expect(await count('running')).toBeGreaterThan(0);
});

test('phone charts stay open while the page scrolls and a finger lands elsewhere; the chip closes them',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/experience');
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
 // The anomaly charts already behave this way; keep them so.
 const site=page.locator('[data-peek="site"]');
 await site.evaluate(e=>e.scrollIntoView({block:'center'}));
 await site.click();
 await touchDown();
 await page.evaluate(()=>scrollBy(0,1600));
 await expect(site).toHaveAttribute('aria-expanded','true');
});

test('internship rows invite a hover (or a tap on phones), and the first chip of each row breathes whenever its charts are closed',async({page})=>{
 await page.goto('/experience');
 const hints=page.locator('.case-study--internship .internship-demo-hint');
 await expect(hints).toHaveCount(2);
 await expect(hints.first()).toHaveText('Hover the chart to see it in action',{useInnerText:true});
 // The agentic chart opens from a click on a screen with a mouse (it pushes the page down, so a hover never opens it),
 // and its call to action sits beside the chip; phones use one self-contained play button.
 await expect(page.locator('#agentic-ai .internship-demo-hint')).toHaveText('Click the chart to see it in action',{useInnerText:true});
 {const h=await page.locator('#agentic-ai .internship-demo-hint').boundingBox(),c=await chip(peek(page,'agentic')).boundingBox();expect(h.x).toBeGreaterThan(c.x+c.width);expect(Math.abs((h.y+h.height/2)-(c.y+c.height/2))).toBeLessThan(3);}
 // At 1101px and wider with a mouse each internship row's hint sits beside its chips too, after the last one (26 Nov 2026).
 for(const last of ['shopee','league-ab']){const h=await hints.nth(last==='shopee'?0:1).boundingBox(),c=await chip(peek(page,last)).boundingBox();expect(h.x).toBeGreaterThan(c.x+c.width);expect(Math.abs((h.y+h.height/2)-(c.y+c.height/2))).toBeLessThan(4);}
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
 await expect(chip(peek(page,'agentic'))).toHaveAccessibleName('Play the threat hunt');
 await expect(chip(peek(page,'agentic')).locator('.internship-demo-peek__mini')).toBeHidden();
 await page.setViewportSize({width:1366,height:768});
 await expect(chip(peek(page,'agentic'))).toHaveAccessibleName('Hunt from a report');
});

test('smart zoom: a click near the bottom eases the whole card into view, keeps the chip on screen, and hover never scrolls',async({page})=>{
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/experience');
 const lower=async loc=>{await loc.evaluate(e=>{const r=e.getBoundingClientRect();scrollBy(0,r.bottom-(innerHeight-120));});await page.waitForTimeout(150);};
 for(const [chipSel,cardSel] of [['[data-company="shopee"] button','#shopee-demo-card'],['[data-company="league-ab"] button','#league-ab-card'],['[data-peek="series"]','#anomaly-card-series']]){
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

// DSTA cards (26 Nov 2026): on desktop the tags sit with their text, not at the foot of the rail;
// on phones each card's charts follow the Problem / My role / Outcome rail, before the text.
test('DSTA cards keep tags with their text and put the charts after the rail on phones',async({page})=>{
 await page.goto('/experience');
 for(const id of ['agentic-ai','cloud-analytics']){
  const gap=await page.locator('#'+id).evaluate(c=>{const t=[...c.querySelectorAll('.case-study__writeup p, .case-study__lede')].pop().getBoundingClientRect();return c.querySelector('.case-study__tags').getBoundingClientRect().top-t.bottom;});
  expect(gap,id+' text to tags').toBeLessThan(24);
 }
 await page.setViewportSize({width:390,height:844});
 await page.reload();
 for(const [id,peekSel,textSel] of [['agentic-ai','.internship-demo-peek','.case-study__writeup'],['cloud-analytics','.anomaly-peek','.case-study__lede']]){
  const [afterRail,beforeText]=await page.locator('#'+id).evaluate((c,[p,t])=>{const rail=c.querySelector('.case-study__highlights').getBoundingClientRect(),pk=c.querySelector(p).getBoundingClientRect(),tx=c.querySelector(t).getBoundingClientRect();return [pk.top-rail.bottom,tx.top-pk.bottom];},[peekSel,textSel]);
  expect(afterRail,id+' charts after the rail').toBeGreaterThan(0);
  expect(beforeText,id+' charts before the text').toBeGreaterThan(0);
 }
 expect(await page.locator('#agentic-ai .internship-demo-peek__chip').evaluate(e=>e.getBoundingClientRect().bottom+scrollY)).toBeLessThan(844);
});
