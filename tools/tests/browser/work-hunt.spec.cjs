const {test,expect}=require('./fixtures.cjs');

// The Work page's threat hunt walkthrough (docs/contracts/work.md, "Work walkthrough").
// work-hunt.js listens for a hunt-seek event (milliseconds on the play clock) so a test can hold any moment.
// Three steps (Plan, Hunt, Flag; 15 Dec 2026): the run ends on the flag and its evidence in the analyst's pane.
// Trimmed cut (17 Dec 2026): 25.5s on the play clock, one query in the Hunt step and no pivot in the Flag step.
const LENGTH=25500;
const hunt=page=>page.locator('#agentic-ai .hunt');
const seek=(page,ms)=>hunt(page).evaluate((el,ms)=>el.dispatchEvent(new CustomEvent('hunt-seek',{detail:ms})),ms);
const open=async(page,width,height,motion='no-preference')=>{
 await page.emulateMedia({reducedMotion:motion});
 await page.setViewportSize({width,height});
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 await hunt(page).locator('.hn-stage').scrollIntoViewIfNeeded();
};
const progress=page=>hunt(page).evaluate(el=>[...el.querySelectorAll('.hn-caps li')].map(li=>li.dataset.state+':'+li.querySelector('.hn-bar-p i').style.getPropertyValue('--p')).join(' '));

test('the walkthrough plays on screen, pauses, replays a chosen step, ends on Replay and starts over',async({page})=>{
 await open(page,1366,900);
 const control=hunt(page).locator('.hn-ctrl'),steps=hunt(page).locator('.hn-caps li'),stage=hunt(page).locator('.hn-stage');
 await hunt(page).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 await expect(control).toHaveText('Pause');
 await expect(steps.first()).toHaveAttribute('data-state','now');
 const before=await progress(page);
 await expect.poll(()=>progress(page)).not.toBe(before);
 await control.click();
 await expect(control).toHaveText('Play');
 const held=await progress(page);
 await page.waitForTimeout(400);
 expect(await progress(page)).toBe(held);
 await control.click();
 await expect(control).toHaveText('Pause');
 // A step button replays from that step's start.
 await steps.nth(1).locator('button').click();
 await expect(steps.nth(1)).toHaveAttribute('data-state','now');
 await expect(steps.nth(0)).toHaveAttribute('data-state','past');
 await expect(steps.nth(2)).toHaveAttribute('data-state','next');
 await expect(control).toHaveText('Pause');
 // The end holds the final frame on the analyst's pane, with the AI's verdict and a review requested.
 await seek(page,LENGTH);
 await expect(control).toHaveText('Replay');
 await expect(stage).toHaveAttribute('data-lead','human');
 await expect(hunt(page).locator('.hn-caps li[data-state="done"]')).toHaveCount(3);
 await expect(hunt(page).locator('.hn-find .hn-tag')).toContainText('Threat');
 await expect(hunt(page).locator('.hn-chip-rv')).toHaveText('Review requested');
 await control.click();
 await expect(control).toHaveText('Pause');
 await expect(steps.first()).toHaveAttribute('data-state','now');
});

test('the walkthrough pauses off screen and in a short window still plays',async({page})=>{
 await open(page,1366,900);
 await hunt(page).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const first=await progress(page);
 await expect.poll(()=>progress(page)).not.toBe(first);
 await page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
 await expect(hunt(page)).toHaveAttribute('data-playing','false');
 const away=await progress(page);
 await page.waitForTimeout(500);
 expect(await progress(page)).toBe(away);
 // A window shorter than the walkthrough can never show 60% of it: most of the window is enough.
 await page.setViewportSize({width:844,height:390});
 await hunt(page).locator('.hn-stage').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 await expect(hunt(page)).toHaveAttribute('data-playing','true');
 const short=await progress(page);
 await expect.poll(()=>progress(page)).not.toBe(short);
});

// The seek event redraws the entire scene, including after a resize. Keep the
// phone, tablet and desktop sweeps parallel, with one load per group.
for(const widths of [[1920,1366,1024],[890,768],[390,320]]){
 test('the walkthrough keeps one height and fits at '+widths.join(', '),async({page})=>{
  await open(page,widths[0],900);
  for(const width of widths)await test.step(width+'px',async()=>{
   if(width!==widths[0]){
    await page.setViewportSize({width,height:900});
    await hunt(page).locator('.hn-stage').scrollIntoViewIfNeeded();
   }
   // Resize schedules layoutNow() on the next animation frame. Wait once
   // per width. Each hold() then paints synchronously with transitions off
   // on the stage. Finish any caption fades before measuring that moment.
   const frames=await hunt(page).evaluate(async(el,length)=>{
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const frames=[];
    for(let ms=0;ms<=length;ms+=1500){
     el.dispatchEvent(new CustomEvent('hunt-seek',{detail:ms}));
     for(const a of el.getAnimations({subtree:true}))if(a instanceof CSSTransition)a.finish();
     const stage=el.querySelector('.hn-stage').getBoundingClientRect(),pane=el.querySelector('.hn-pane').getBoundingClientRect();
     const spill=[...el.querySelectorAll('.hn-scene,.hn-learn-f,.hn-res,.hn-ask,.hn-plan li')].filter(s=>s.checkVisibility({opacityProperty:true})).map(s=>Math.round(s.getBoundingClientRect().bottom-pane.bottom)).filter(n=>n>1);
     // Only phones are held to the 12px floor, so wider windows skip the walk over every element.
     const small=innerWidth<=736?[...el.querySelectorAll('*')].filter(e=>e.children.length===0&&e.textContent.trim()&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&+getComputedStyle(e).opacity>.1&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className+' '+getComputedStyle(e).fontSize):[];
     frames.push({at:el.querySelector('.hn-seek').valueAsNumber,scene:el.querySelector('.hn-stage').dataset.scene,h:Math.round(el.getBoundingClientRect().height),stage:Math.round(stage.height),over:document.documentElement.scrollWidth-innerWidth,spill,small});
    }
    return frames;
   },LENGTH);
   expect(frames).toHaveLength(18);
   expect([...new Set(frames.map(m=>m.scene))]).toEqual(['report','plan','card']);
   const sizes=new Set();
   for(const [index,m] of frames.entries()){
    const ms=index*1500;
    expect(m.at,'the requested frame was painted').toBe(ms);
    expect(m.stage).toBeGreaterThan(0);
    sizes.add(m.h+'/'+m.stage);
    expect(m.over,'no sideways scroll at '+ms).toBeLessThanOrEqual(0);
    expect(m.spill,'every scene fits its panel at '+ms).toEqual([]);
    expect(m.small,'no phone text under 12px at '+ms).toEqual([]);
   }
   expect([...sizes],'one height for the whole run').toHaveLength(1);
  });
 });
}

test('a step button brings the scene back on screen on a phone; pausing leaves the page where it is',async({browser})=>{
 const page=await browser.newPage({viewport:{width:390,height:700},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 const stage=hunt(page).locator('.hn-stage'),step=hunt(page).locator('.hn-caps li .hn-num').nth(1);
 // The step row sits under the console: with it at the top of the screen the console is out of view.
 await step.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 expect(await stage.evaluate(el=>el.getBoundingClientRect().top)).toBeLessThan(0);
 await step.evaluate(el=>el.closest('button').addEventListener('click',()=>{
  window.huntLanded=false;
  document.addEventListener('scrollend',()=>{window.huntLanded=true;},{once:true});
 },{once:true}));
 await step.tap();
 await page.waitForFunction(()=>window.huntLanded,undefined,{timeout:5000});
 const inset=await page.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0);
 await expect.poll(()=>stage.evaluate(el=>Math.round(el.getBoundingClientRect().top))).toBeGreaterThanOrEqual(Math.floor(inset)-1);
 await expect(hunt(page).locator('.hn-caps li').nth(1)).toHaveAttribute('data-state','now');
 await expect(hunt(page)).toHaveAttribute('data-playing','true');
 const y=await page.evaluate(()=>scrollY);
 await hunt(page).locator('.hn-ctrl').evaluate(el=>el.click());
 await expect(hunt(page)).toHaveAttribute('data-playing','false');
 await page.waitForTimeout(400);
 expect(await page.evaluate(()=>scrollY)).toBe(y);
 await page.close();
});

test('without scripts the walkthrough shows its opening frame and no dead control',async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:1366,height:900}});
 const page=await context.newPage();
 await page.goto('/work');
 await expect(hunt(page).locator('.hn-stage')).toBeVisible();
 await expect(hunt(page).locator('.hn-paper')).toBeVisible();
 await expect(hunt(page).locator('.hn-caps li')).toHaveCount(3);
 await expect(hunt(page).locator('.hn-ctrl')).toBeHidden();
 await context.close();
});

test('seeking holds a finding and each evidence time goes back to its source',async({page})=>{
 await open(page,1366,900);
 const movie=hunt(page), slider=movie.locator('.hn-seek'),links=movie.locator('.hn-back');
 const scrub=ms=>slider.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},ms);
 await scrub(11000);
 await expect(movie.locator('.hn-time')).toHaveText('0:11 / 0:25');
 await expect(movie.locator('.hn-ctrl')).toHaveText('Play');
 await expect(movie.locator('.hn-run i')).toHaveCSS('animation-play-state','paused');
 await expect(links.nth(0)).toBeEnabled();
 await expect(links.nth(1)).toBeDisabled();
 await expect(movie.locator('.hn-count')).toHaveText('2 tasks');
 // the Flag caption keeps its verdict back until the AI flags the file
 await expect(movie.locator('.hn-caps li').nth(2).locator('strong')).toHaveText('Find the copy that doesn’t fit',{useInnerText:true});
 const y=await page.evaluate(()=>scrollY);
 // the report, query and process evidence, on the play clock
 for(const [k,ms] of [2690,12400,22040].entries()){
  await scrub(LENGTH);
  await expect(movie.locator('.hn-rv-s')).toHaveText('Awaiting the analyst’s decision');
  await links.nth(k).click();
  await expect(movie).toHaveAttribute('data-playing','false');
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  await expect(slider).toHaveValue(String(ms));
  await expect(movie.locator('.hn-trail li[data-on=true]')).toHaveCount(k+1);
 }
 expect(await page.evaluate(()=>scrollY)).toBe(y);
 await movie.locator('.hn-ctrl').click();
 await expect.poll(()=>slider.inputValue().then(Number)).toBeGreaterThan(22040);
 await scrub(LENGTH);
 await expect(movie.locator('.hn-caps li').nth(2).locator('strong')).toHaveText('The AI flags renamed PowerShell',{useInnerText:true});
});

test('a phone can start the hunt before it has scrolled into the autoplay area',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/work');
 await page.evaluate(()=>document.fonts.ready);
 const movie=hunt(page),button=movie.locator('.hn-ctrl');
 await expect(button).toHaveAttribute('aria-label','Play');
 await button.click();
 await expect(movie).toHaveAttribute('data-playing','true');
 await expect(button).toHaveAttribute('aria-label','Pause');
 await expect.poll(()=>movie.locator('.hn-seek').inputValue().then(Number)).toBeGreaterThan(0);
});

test('the phone slider rewinds and a change to reduced motion settles on the finding',async({page})=>{
 await open(page,390,844);
 const movie=hunt(page), slider=movie.locator('.hn-seek');
 await seek(page,LENGTH);
 const bar=await slider.boundingBox();
 await page.mouse.click(bar.x+bar.width*.53,bar.y+bar.height/2);
 await expect(movie.locator('.hn-ctrl')).toHaveText('Play');
 await expect(movie.locator('.hn-count')).toHaveText('2 tasks');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(movie.locator('.hn-player')).toBeHidden();
 await expect(movie.locator('.hn-stage')).toHaveAttribute('data-tone','threat');
 await expect(movie.locator('.hn-stage')).toHaveAttribute('data-lead','pane scope chain');
});
