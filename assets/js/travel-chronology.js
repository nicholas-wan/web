/* Progressive enhancement for the static travel chronology. */
(() => {
  'use strict';
  const section = document.querySelector('.journal-chronology');
  const grid = document.querySelector('.travel-grid');
  const heading = document.querySelector('.travel-archive-heading');
  if (!section || !grid || !heading) return;
  const track = section.querySelector('.chronology-track');
  const scroller = section.querySelector('.chronology-scroll');
  const links = [...track.querySelectorAll('.chronology-trip')];
  const detail = section.querySelector('.chronology-detail');
  const controls = section.querySelector('.chronology-controls');
  const buttons = controls.querySelectorAll('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  links.forEach((link, i) => {
    const destination = link.getAttribute('href');
    const cardLink = [...grid.querySelectorAll('a.travel-card__image[href]')].find(a => a.getAttribute('href') === destination);
    const card = cardLink && cardLink.closest('.travel-card');
    if (!card) return;
    const name = link.querySelector('.chronology-label').textContent;
    const dates = card.querySelector('.date').textContent.trim();
    link.setAttribute('aria-label', name + ', ' + dates + ', ' + link.dataset.countries + '; open journal');
    const describe = () => { detail.textContent = name + ' · ' + dates + ' · ' + link.dataset.countries; };
    link.addEventListener('pointerenter', describe);
    link.addEventListener('focus', () => {
      describe();
      // Keep the whole label visible when moving between journals.
      const label = link.querySelector('.chronology-name').getBoundingClientRect();
      const bounds = scroller.getBoundingClientRect();
      if (label.left < bounds.left + 4) scroller.scrollLeft += label.left - bounds.left - 4;
      else if (label.right > bounds.right - 4) scroller.scrollLeft += label.right - bounds.right + 4;
    });
  });
  const updateControls = () => {
    buttons[0].disabled = scroller.scrollLeft <= 1;
    buttons[1].disabled = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2;
    controls.hidden = scroller.scrollWidth <= scroller.clientWidth + 2;
  };
  buttons.forEach((button, i) => button.addEventListener('click', () => scroller.scrollBy({ left: (i ? 1 : -1) * scroller.clientWidth * .8, behavior: reduced.matches ? 'instant' : 'smooth' })));
  scroller.addEventListener('scroll', updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(scroller);
  updateControls();
  const syncHidden = () => { section.hidden = heading.hidden; };
  new MutationObserver(syncHidden).observe(heading, { attributes: true, attributeFilter: ['hidden'] });
  syncHidden();
  let inView = false;
  const pause = () => section.classList.toggle('is-paused', !inView || document.hidden);
  document.addEventListener('visibilitychange', pause);
  new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    if (inView && !reduced.matches) section.classList.add('is-revealed');
    pause();
  }, { threshold: .2 }).observe(section);
  pause();
})();

/* Destination scenes: sequential visible tour, with manual interaction priority. */
(() => {
  'use strict';
  const section = document.querySelector('.journal-chronology');
  if (!section) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const entries = [];
  let active = null, hovered = null, inView = false, lastPlayed = null, keyboardPaused = false;
  let guideTimer;
  // The illustrations stay in place. Only the plane moves, on the same path as its dotted route.
  const track = section.querySelector('.chronology-track');
  const desktop = matchMedia('(min-width:1024px)');
  let flight = null, previous = null;
  // Only the tour changes direction. Links and tab order stay newest first.
  function tourOrder() {
    if (!desktop.matches || entries.length !== 10 || !entries[0].visible || !entries[5].visible) return entries;
    return entries.slice(0, 5).concat(entries.slice(5).reverse());
  }
  function clearFlight() {
    flight?.remove();
    flight = null;
    previous = null;
  }
  function flyTo(entry) {
    if (!desktop.matches || entry === previous || !CSS.supports('offset-path', 'path("M0 0 L1 1")')) return;
    const bounds = track.getBoundingClientRect();
    const to = entry.trip.getBoundingClientRect();
    const from = previous?.visible ? previous.trip.getBoundingClientRect() : null;
    clearFlight();
    previous = entry;
    if (!from || to.top < 40 || to.top >= innerHeight) return;

    // Horizontal legs run above the artwork. Vertical legs leave from its side.
    const sameRow = from.top === to.top;
    const sameColumn = from.left === to.left;
    const left = Math.abs(to.left - bounds.left) < 1;
    const right = Math.abs(to.right - bounds.right) < 1;
    let startX = from.left - bounds.left + from.width / 2;
    let x = to.left - bounds.left + to.width / 2;
    let startY = from.top - bounds.top - 11;
    let y = to.top - bounds.top - 11;
    const dx = x - startX;
    let route;
    if (sameRow) {
      route = `M${startX} ${startY} Q${startX + dx / 2} ${y - 23} ${x} ${y}`;
    } else if (sameColumn) {
      const halfHeight = entry.art.getBoundingClientRect().height / 2;
      startY = from.top - bounds.top + halfHeight;
      y = to.top - bounds.top + halfHeight;
      const mid = (startY + y) / 2;
      if (left || right) {
        // Bow out into the margin, mirrored on the return leg.
        startX = x = left ? -11 : bounds.width + 11;
        const controlX = x + (left ? -40 : 40);
        route = `M${startX} ${startY} Q${controlX} ${mid} ${x} ${y}`;
      } else {
        // A manual jump in an interior column banks back towards the image.
        const gap = parseFloat(getComputedStyle(track).columnGap);
        if (gap < 24) return;
        const side = to.right - bounds.left + gap / 2;
        startX = x = to.right - bounds.left + 6;
        route = `M${startX} ${startY} C${side} ${startY} ${side} ${startY} ${side} ${mid} S${side} ${y} ${x} ${y}`;
      }
    } else {
      // Diagonal hover or focus changes stay between rows, clear of the text.
      if (from.top < to.top) startY = from.bottom - bounds.top + 11;
      else y = to.bottom - bounds.top + 11;
      route = `M${startX} ${startY} C${startX + dx * .4} ${startY} ${x - dx * .4} ${y} ${x} ${y}`;
    }

    const layer = document.createElement('span');
    layer.className = 'journal-flight';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `<svg width="100%" height="100%">
      <path d="${route}" fill="none" stroke="currentColor" stroke-dasharray="3 5" stroke-linecap="round" stroke-width="1.5" opacity=".6"/>
      <circle cx="${startX}" cy="${startY}" r="2.6" fill="currentColor"/>
      <circle cx="${x}" cy="${y}" r="3" fill="white" stroke="currentColor" stroke-width="1.5"/>
    </svg>
    <svg class="journal-plane" width="22" height="21" viewBox="0 0 26 24">
      <path fill="currentColor" stroke="white" stroke-width="3" paint-order="stroke" d="M25 12c0-1.1-2.6-1.65-4-1.65h-5.2L9.3 1H6.7l3.5 9.35-6 .6L1.7 8H.4l1.1 4-1.1 4h1.3l2.5-2.95 6 .6L6.7 23h2.6l6.5-9.35H21c1.4 0 4-.55 4-1.65Z"/>
    </svg>`;
    const plane = layer.querySelector('.journal-plane');
    plane.style.offsetPath = `path("${route}")`;
    track.append(layer);
    flight = layer;
    const distance = layer.querySelector('path').getTotalLength();
    const duration = Math.min(2100, 1000 + distance * 1.1);
    plane.animate([
      { offsetDistance: '0%', opacity: 0 },
      { offsetDistance: '8%', opacity: 1, offset: .13 },
      { offsetDistance: '92%', opacity: 1, offset: .87 },
      { offsetDistance: '100%', opacity: 0 }
    ], { duration, easing: 'ease-in-out', fill: 'forwards' });
    const fade = layer.animate([{ opacity: 0 }, { opacity: 1, offset: .1 },
      { opacity: 1, offset: .82 }, { opacity: 0 }], duration + 120);
    fade.onfinish = () => {
      layer.remove();
      if (flight === layer) flight = null;
    };
  }
  window.addEventListener('resize', clearFlight);

  const stop = entry => {
    if (!entry) return;
    clearTimeout(entry.timer);
    clearTimeout(entry.intent);
    entry.run++;
    // Cancel only the outgoing animation. Removing is-active may start ambient motion.
    if (entry.art.classList.contains('is-active')) {
      entry.art.getAnimations({ subtree: true }).forEach(animation => animation.animationName && animation.cancel());
      entry.art.classList.remove('is-active');
    }
    if (active === entry) active = null;
  };
  const stopGuide = (preserve = null) => {
    clearTimeout(guideTimer);
    guideTimer = null;
    section.classList.remove('is-touring');
    if (active && active.automatic && active !== preserve) stop(active);
  };
  const stopAll = () => { clearFlight(); stopGuide(); entries.forEach(stop); };
  // Pointer focus can stay on an icon after the mouse leaves; only keyboard
  // focus keeps the tour paused once hover ends.
  const canGuide = () => inView && !section.hidden && !section.hasAttribute('data-photos') && !document.hidden && !reduced.matches && !hovered && !keyboardPaused;
  const play = (entry, automatic = false) => {
    entries.forEach(item => clearTimeout(item.intent));
    if (!entry.visible || document.hidden || reduced.matches || section.hidden || section.hasAttribute('data-photos')) return false;
    // Taking over the currently playing scene must not reset its pose.
    if (active === entry && !automatic) { entry.automatic = false; return true; }
    if (active && active !== entry) stop(active);
    stop(entry);
    active = entry;
    entry.automatic = automatic;
    entry.endsAt = performance.now() + entry.duration + 80;
    lastPlayed = entry;
    const run = entry.run;
    flyTo(entry);
    entry.art.classList.add('is-active');
    entry.timer = setTimeout(() => {
      if (entry.run === run) stop(entry);
    }, entry.duration + 80);
    return true;
  };
  const restTime = () => lastPlayed === tourOrder().at(-1) ? 2000 : 650;
  const schedule = delay => {
    clearTimeout(guideTimer);
    if (active && !active.automatic) delay = Math.max(delay, active.endsAt - performance.now() + restTime());
    if (canGuide()) guideTimer = setTimeout(() => { guideTimer = null; startSequence(); }, delay);
  };
  function startSequence() {
    if (!canGuide()) return;
    const order = tourOrder();
    const nextIndex = order.indexOf(lastPlayed) + 1;
    const visible = order.slice(nextIndex).concat(order.slice(0, nextIndex)).filter(entry => entry.visible);
    if (!visible.length) return;
    section.classList.add('is-touring');
    const step = index => {
      const entry = visible[index];
      if (!canGuide() || !entry.visible || !play(entry, true)) {
        stopGuide();
        schedule(2000);
        return;
      }
      const last = index === visible.length - 1;
      guideTimer = setTimeout(() => {
        if (last) schedule(2000);
        else guideTimer = setTimeout(() => step(index + 1), 650);
      }, entry.duration + 160);
    };
    step(0);
  }
  const observer = new IntersectionObserver(items => items.forEach(item => {
    const entry = entries.find(candidate => candidate.art === item.target);
    if (!entry) return;
    entry.visible = item.isIntersecting && item.intersectionRatio > .5;
    entry.art.classList.toggle('in-gallery-view', entry.visible);
    if (!entry.visible) {
      if (active === entry && entry.automatic) {
        // The next row may already be visible, with no new observer event to restart it.
        stopGuide();
        schedule(500);
      } else stop(entry);
    }
    if (entry.visible && document.activeElement === entry.trip && active !== entry) {
      stopGuide(); play(entry);
    } else if (entry.visible && !active && !guideTimer) schedule(500);
  }), { threshold: [0, .5, 1] });
  section.querySelectorAll('.authored-scene').forEach(art => {
    const trip = art.closest('.chronology-trip');
    const entry = { trip, art, duration: Number(art.dataset.duration), visible: false, run: 0 };
    entries.push(entry);
    observer.observe(art);
    trip.addEventListener('pointerenter', () => {
      keyboardPaused = false;
      hovered = entry;
      stopGuide(entry);
      entries.forEach(item => clearTimeout(item.intent));
      entry.intent = setTimeout(() => play(entry), 100);
    });
    trip.addEventListener('pointerleave', () => {
      if (hovered === entry) hovered = null;
      // A previous keyboard check can leave :focus-visible on the old icon.
      // Leaving a pointer interaction explicitly hands control back to the tour.
      keyboardPaused = false;
      clearTimeout(entry.intent);
      schedule(restTime());
    });
    trip.addEventListener('focus', () => { keyboardPaused = trip.matches(':focus-visible'); stopGuide(entry); play(entry); });
  });
  section.addEventListener('focusout', () => { keyboardPaused = false; setTimeout(() => schedule(restTime()), 0); });
  section.querySelector('.chronology-scroll').addEventListener('scroll', () => {
    stopGuide(); schedule(2000);
  }, { passive: true });
  new IntersectionObserver(items => {
    const wasInView = inView;
    inView = items[0].isIntersecting;
    if (inView && !wasInView) schedule(500);
    else if (!inView) stopAll();
  }, { threshold: [0, .5, 1] }).observe(section);
  new MutationObserver(() => {
    if (section.hidden || section.hasAttribute('data-photos')) stopAll(); else schedule(500);
  }).observe(section, { attributes: true, attributeFilter: ['hidden', 'data-photos'] });
  reduced.addEventListener('change', () => { stopAll(); schedule(2000); });
  document.addEventListener('visibilitychange', () => { stopAll(); if (!document.hidden) schedule(2000); });
  window.addEventListener('pagehide', stopAll);
})();

/* Switch between the illustrated journals and their photos. */
(() => {
  const timeline = document.querySelector('.journal-chronology');
  const grid = document.querySelector('.travel-grid');
  const archive = document.querySelector('.travel-archive-heading');
  if (!timeline || !grid || !archive) return;
  grid.classList.add('compact-journals');
  // Leave the fallback grid intact for the phone rail and no-script links.
  // Put the photographs inside the desktop scenes so neither captions nor links move.
  const wide = matchMedia('(min-width:737px)');
  const covers = new Map([...grid.querySelectorAll('.travel-card__image')].map(link =>
    [link.getAttribute('href'), link.querySelector('img[data-journal-src]')]));
  function preparePhotos(intent) {
    if (!wide.matches || timeline.hidden || document.hidden) return;
    const connection = navigator.connection;
    if (!intent && (connection?.saveData || /2g|3g/.test(connection?.effectiveType))) return;
    for (const trip of timeline.querySelectorAll('.chronology-trip')) {
      const scene = trip.querySelector('.authored-scene');
      const existing = scene.querySelector('.journal-cover');
      if (existing) {
        if (intent && !existing.complete) existing.fetchPriority = 'high';
        continue;
      }
      const source = covers.get(trip.getAttribute('href'));
      if (!source) continue;
      const image = source.cloneNode(false);
      const { journalSrc, journalSrcset } = image.dataset;
      delete image.dataset.journalSrc;
      delete image.dataset.journalSrcset;
      image.className = 'journal-cover';
      image.loading = 'eager';
      image.fetchPriority = intent ? 'high' : 'low';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.addEventListener('load', async () => {
        try { await image.decode(); } catch { if (!image.naturalWidth) return; }
        image.classList.add('is-ready');
        if (timeline.hasAttribute('data-photos') && wide.matches && !reduced.matches) {
          const delay = Math.max(0, (revealAt.get(image) || 0) - performance.now());
          fade(image, 0, 1, delay);
        }
      });
      scene.append(image);
      image.srcset = journalSrcset;
      image.src = journalSrc;
    }
  }
  const warm = () => {
    if (!wide.matches) return;
    if (window.requestIdleCallback) requestIdleCallback(() => preparePhotos(false), { timeout: 900 });
    else setTimeout(() => preparePhotos(false), 200);
  };
  if (document.readyState === 'complete') warm();
  else window.addEventListener('load', warm, { once: true });
  wide.addEventListener('change', warm);

  // Start beside the switch and let whole frames follow diagonally.
  // Use the actual positions so the stagger follows the shorter tablet rows too.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const track = timeline.querySelector('.chronology-track');
  const revealAt = new WeakMap();
  const stopFades = () => {
    timeline.querySelectorAll('.journal-cover').forEach(cover => {
      cover.getAnimations().forEach(animation => animation.cancel());
      revealAt.delete(cover);
    });
  };
  reduced.addEventListener('change', stopFades);
  wide.addEventListener('change', stopFades);

  function fade(cover, from, to, delay) {
    if (from === to) return;
    cover.animate({ opacity: [from, to] }, {
      delay, duration: 164, easing: 'cubic-bezier(.5,.04,.24,1)', fill: 'backwards'
    });
  }

  function cascade(showPhotos) {
    if (reduced.matches || !wide.matches) return;
    const bounds = track.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const desktop = matchMedia('(min-width:1024px)').matches;
    const start = performance.now();
    const covers = [...track.querySelectorAll('.journal-cover')].map(cover => {
      const rect = cover.getBoundingClientRect();
      const across = (bounds.right - rect.right) / bounds.width;
      const down = (rect.top - bounds.top) / bounds.height;
      const delay = Math.max(0, Math.round(desktop ? across * 220 + down * 128 : across * 94 + down * 236));
      return { cover, delay, opacity: Number(getComputedStyle(cover).opacity) };
    });
    // On a second click, turn smoothly from the currently visible blend.
    const interrupted = covers.some(({ cover }) => cover.getAnimations().length);
    for (const { cover, delay, opacity } of covers) {
      cover.getAnimations().forEach(animation => animation.cancel());
      const wait = interrupted ? 0 : delay;
      if (cover.classList.contains('is-ready')) fade(cover, opacity, Number(showPhotos), wait);
      else if (showPhotos) revealAt.set(cover, start + wait);
    }
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'journal-show-all';
  toggle.textContent = 'Show photo grid';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('pointerenter', () => preparePhotos(true));
  toggle.addEventListener('focus', () => preparePhotos(true));
  toggle.addEventListener('click', () => {
    const open = !timeline.hasAttribute('data-photos');
    if (open) preparePhotos(true);
    cascade(open);
    timeline.toggleAttribute('data-photos', open);
    toggle.setAttribute('aria-pressed', String(open));
    toggle.textContent = open ? 'Show illustrations' : 'Show photo grid';
  });
  archive.querySelector('p').replaceWith(toggle);

  const years = document.createElement('select');
  years.className = 'journal-years';
  years.setAttribute('aria-label', 'Jump to a journal year');
  years.add(new Option('Jump to year', ''));
  const trips = [...timeline.querySelectorAll('.chronology-trip')];
  const seen = new Set();
  trips.forEach((trip, i) => {
    const year = trip.dataset.start.slice(0, 4);
    if (seen.has(year)) return;
    seen.add(year);
    years.add(new Option(year, String(i)));
  });
  years.addEventListener('change', () => {
    if (!years.value) return;
    const i = Number(years.value);
    const target = trips[i].offsetWidth ? trips[i] : document.querySelectorAll('.mobile-journal-row .chronology-trip')[i];
    years.value = '';
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  archive.querySelector('.journal-years-label').after(years);
})();

(()=>{
 const source=document.querySelector('.journal-chronology'),grid=document.querySelector('.travel-grid');if(!source||!grid)return;
 const list=document.createElement('section');list.className='mobile-journal-list';list.setAttribute('aria-label','Travel journals timeline');
 const entries=[...source.querySelectorAll('.chronology-trip')].map((trip,i)=>{
  const original=[...grid.querySelectorAll('.travel-card')].find(c=>c.querySelector('a').getAttribute('href')===trip.getAttribute('href'));if(!original)return null;
  const row=document.createElement('article');row.className='mobile-journal-row';const icon=trip.cloneNode(true);icon.removeAttribute('aria-controls');icon.hidden=false;

  const art=icon.querySelector('.authored-scene');art.classList.remove('is-active');
  // One copy of each scene: the phone row borrows the desktop SVG instead of duplicating it.
  const home=trip.querySelector('.authored-scene');art.querySelector('svg')?.remove();
  // Phones (20 Nov 2026, owner's pick from lab/travel-phone-rows): the scene is the trip's cover; under it the name,
  // month, note and a Read journal link. No photo here (a drawing beside a photo confused readers); photos stay in the journal.
  const card=original.cloneNode(true);card.className='mobile-journal-card';card.removeAttribute('style');card.removeAttribute('data-reveal');card.querySelectorAll('noscript').forEach(n=>n.remove());card.querySelector('.actions')?.remove();card.querySelector('header p')?.remove();
  card.querySelector('a.travel-card__image,a.image')?.remove();const date=card.querySelector('header .date');if(date)date.textContent=trip.querySelector('.chronology-date').textContent;
  const read=document.createElement('a');read.className='mobile-journal-read';read.href=trip.getAttribute('href');read.textContent='Read journal: '+card.querySelector('h2').textContent;card.append(read);
  row.append(icon,card);list.append(row);return {row,icon,art,home,index:i,visible:false};
 }).filter(Boolean);grid.before(list);
 const media=matchMedia('(max-width:736px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');let frame;
 // Each scene's single SVG lives in whichever presentation is showing (phone rail or desktop timeline).
 // The artwork arrives later (see below); each row picks its SVG up on scenes-ready.
 const share=()=>{entries.forEach(e=>{e.svg=e.svg||e.home.querySelector('svg');if(e.svg)(media.matches?e.art:e.home).append(e.svg);});window.travelRail?.reset();update();};share();media.addEventListener('change',share);source.addEventListener('scenes-ready',share);
 // travel-rail.js decides which scenes play and how (9 Nov 2026).
 function update(){window.travelRail?.update({entries,media,reduced,list});}
 function requestUpdate(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;update();});}
  const observer=new IntersectionObserver(requestUpdate,{threshold:[0,.5,1]});entries.forEach(e=>observer.observe(e.art));
 window.addEventListener('scroll',requestUpdate,{passive:true});window.addEventListener('resize',requestUpdate);
 media.addEventListener('change',update);reduced.addEventListener('change',update);document.addEventListener('visibilitychange',update);
 new MutationObserver(()=>{list.hidden=grid.hidden;update();}).observe(grid,{attributes:true,attributeFilter:['hidden']});

})();

/* Scene artwork (8 Nov 2026): the build ships the ten SVGs as one cached file, fetched once a scene
   is on screen or the page has loaded, into the fixed desktop slots (no layout shift);
   scenes-ready hands each one to the phone rail. */
(()=>{
 const source=document.querySelector('.journal-chronology[data-scenes]');if(!source)return;let pending;
 const effects=document.currentScript.dataset.effects;
 const load=()=>{if(pending)return;pending=(self.scenes||fetch(source.dataset.scenes)).then(r=>{if(!r.ok)throw r;return r.text();}).then(text=>{
  const t=document.createElement('template');t.innerHTML=text;const svgs=[...t.content.firstElementChild.children];
  source.querySelectorAll('.chronology-trip .authored-scene').forEach((art,i)=>svgs[i]&&art.append(svgs[i]));observer.disconnect();source.dispatchEvent(new Event('scenes-ready'));
  import(new URL(effects,document.baseURI).href).catch(()=>{});
 },()=>{pending=self.scenes=null;});};
 // A failed fetch retries on the next scene on screen.
 const observer=new IntersectionObserver(items=>items.some(i=>i.isIntersecting)&&load());document.querySelectorAll('.authored-scene').forEach(a=>observer.observe(a));
 // Wider screens start the fetch in the head (build.ps1); phones wait for load.
 if(document.readyState==='complete'||matchMedia('(min-width:737px)').matches)load();else addEventListener('load',load);
})();

/* Look closer (21 Oct 2026): a quiet loupe appears on the scene a reader is on (hover or focus on
   desktop, the playing scene on phones); it opens that scene large in a dialog. Opt-in only. */
(() => {
 const scenes=[...document.querySelectorAll('.chronology-trip .authored-scene')];
 if(!scenes.length||!window.HTMLDialogElement)return;
 const loupe=document.createElement('button');loupe.type='button';loupe.className='scene-loupe';
 loupe.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.4"/><path d="m10.1 10.1 3.6 3.6"/></svg>';
 const viewer=document.createElement('dialog');viewer.className='scene-viewer';viewer.setAttribute('aria-labelledby','sv-name');
 viewer.innerHTML='<button class="scene-viewer__close" type="button" aria-label="Close">&times;</button><div class="scene-viewer__art"></div><p class="scene-viewer__meta"><strong id="sv-name"></strong><span></span><a>Read journal &rarr;</a></p>';
 document.body.append(viewer);
 const box=viewer.children[1],[name,date,link]=viewer.children[2].children,phone=matchMedia('(max-width:736px)');
 let scene=null,hide,loop;
 const place=s=>{clearTimeout(hide);scene=s;const trip=s.closest('.chronology-trip');if(trip.nextSibling!==loupe)trip.after(loupe);
  // The photo grid hides the loupe even when the pointer is over a trip.
  if (!loupe.offsetParent) { loupe.classList.remove('is-shown'); return; }
  const r=s.getBoundingClientRect(),p=loupe.offsetParent.getBoundingClientRect();
  loupe.style.left=(r.right-p.left-28)+'px';loupe.style.top=(r.top-p.top+6)+'px';
  loupe.setAttribute('aria-label','Look closer at '+trip.querySelector('.chronology-label').textContent);loupe.classList.add('is-shown');};
 const away=e=>{if(e&&(e.relatedTarget===loupe||loupe.contains(e.relatedTarget)))return;hide=setTimeout(()=>loupe.classList.remove('is-shown'),300);};
 scenes.forEach(s=>{const trip=s.closest('.chronology-trip');
  trip.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')place(s);});trip.addEventListener('pointerleave',away);
  trip.addEventListener('focus',()=>place(s));trip.addEventListener('blur',away);
  // A tap also places it, so phones still offer it when reduced motion stops playback.
  trip.addEventListener('click',()=>{if(phone.matches)place(s);});});
 loupe.addEventListener('pointerenter',()=>clearTimeout(hide));loupe.addEventListener('pointerleave',away);loupe.addEventListener('blur',away);
 // Phones have no hover: the loupe rides on the focused scene.
 new MutationObserver(list=>list.forEach(m=>{if(phone.matches&&m.target.classList.contains('is-focus')&&m.target.closest('.mobile-journal-row'))place(m.target);}))
  .observe(document.querySelector('.mobile-journal-list')||document.body,{subtree:true,attributes:true,attributeFilter:['class']});
 loupe.addEventListener('click',()=>{if(!scene)return;const trip=scene.closest('.chronology-trip'),art=scene.cloneNode(true);
  art.querySelector('.journal-cover')?.remove();
  art.style.background=getComputedStyle(scene,'::before').backgroundImage;
  // The original may sit in a hidden presentation, so paint-server IDs must be the clone's own.
  // Index once. Walking every path for each gradient made the loupe slow on dense drawings.
  const ids=new Set();
  art.querySelectorAll('[id]').forEach(el=>{ids.add(el.id);el.id='zoom-'+el.id;});
  art.querySelectorAll('*').forEach(n=>{
   for(const a of n.attributes){
    const v=a.value;
    if(v.includes('url(#'))a.value=v.replace(/url\(#([^)]+)\)/g,(url,id)=>ids.has(id)?'url(#zoom-'+id+')':url);
    else if(a.localName==='href'&&v.startsWith('#')&&ids.has(v.slice(1)))a.value='#zoom-'+v.slice(1);
   }
  });
  art.classList.add('is-active');box.replaceChildren(art);
  // Page rules keyed on scene IDs (Chengdu's "#cdg stop", "#cdm path") no longer match the renamed clone, and
  // its cloud gradient fell back to black stops: carry their results onto the clone inline.
  const src=scene.querySelectorAll('*');art.querySelectorAll('*').forEach((n,i)=>{if(!src[i]||!n.closest('[id]'))return;const a=getComputedStyle(src[i]),b=getComputedStyle(n);
   ['fill','stroke','stop-color','stop-opacity','opacity','transform'].forEach(p=>{const v=a.getPropertyValue(p);if(v!==b.getPropertyValue(p))n.style.setProperty(p,v);});});
  name.textContent=trip.querySelector('.chronology-label').textContent;date.textContent=trip.querySelector('.chronology-date').textContent;link.href=trip.getAttribute('href');
  viewer.showModal();
  loop=setInterval(()=>{art.classList.remove('is-active');void art.getBoundingClientRect();art.classList.add('is-active');},(Number(scene.dataset.duration)||6200)+1500);});
 viewer.children[0].addEventListener('click',()=>viewer.close());
 viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close();});
 viewer.addEventListener('close',()=>{clearInterval(loop);box.replaceChildren();});
})();

/* CSS backgrounds ignore loading=lazy: attach the full vector map on approach. */
(() => {
 const atlas=document.querySelector('.travel-atlas__layout');
 const warm=()=>{atlas.style.setProperty('--travel-map-art','url("../../images/travel/world-map.svg")');observer.disconnect();};
 const observer=new IntersectionObserver(items=>{if(!atlas.hidden&&items.some(e=>e.isIntersecting))warm();},{rootMargin:'200px'});
 observer.observe(atlas);atlas.addEventListener('pointerdown',warm,{once:true});atlas.addEventListener('focusin',warm,{once:true});
})();
