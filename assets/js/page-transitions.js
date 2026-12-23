// Page changes: custom.css names the active-tab mark and, on desktop tab
// pages, the title; a view transition glides each to its place. Each sits
// out a change where it would fly: off-screen on either page, an #anchor
// landing, an event page (nav higher), home under its intro fade, or (the
// mark) home's bar at the foot of the screen. In
// <head> so pagereveal is heard and hero-seen set before paint.
(function () {
  try { if (sessionStorage.heroSeen) document.documentElement.classList.add('hero-seen'); } catch (e) {}
  // On a first visit to Home what lies under the hero waits a moment to be drawn (a-below in custom.css).
  // The first scroll, touch or key shows it at once.
  ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) {
    addEventListener(type, function () { document.documentElement.classList.add('is-touched'); }, { once: true, passive: true, capture: true });
  });

  // Native lazy loading can run before main.js reaches the journal tiles.
  // Release them even if the footer script never loads.
  document.documentElement.classList.add('preparing-photos');
  document.addEventListener('DOMContentLoaded', function () {
    document.documentElement.classList.remove('preparing-photos');
  });

  function named() {
    var list = [];
    var mark = document.querySelector('#nav .nav-active-mark');
    if (mark) list.push(mark);
    // Named only at 981px+ (custom.css); phones skip the reads (a journal
    // has an <h2> per day, each read a recalc).
    if (!window.matchMedia('(min-width: 981px)').matches) return list;
    var titles = document.querySelectorAll('#main h1, #main h2');
    var i;
    // Clear all inline names before any read, so reads share one recalc.
    for (i = 0; i < titles.length; i++) titles[i].style.viewTransitionName = '';
    for (i = 0; i < titles.length; i++) {
      if (getComputedStyle(titles[i]).viewTransitionName === 'page-title') list.push(titles[i]);
    }
    return list;
  }

  function settle(event, landing) {
    var transition = event.viewTransition;
    if (!transition) return;
    var els = named();
    els.forEach(function (el) { el.style.viewTransitionName = ''; });
    transition.ready.catch(function () {});
    transition.finished.catch(function () {});
    var body = document.body.classList;
    var skip = landing || body.contains('page-event') ||
      (body.contains('page-home') && body.contains('is-preload'));
    els.forEach(function (el) {
      var box = el.getBoundingClientRect();
      if (skip || box.bottom <= 0 || box.top >= window.innerHeight ||
          (el.className === 'nav-active-mark' && box.top > window.innerHeight / 2)) {
        el.style.viewTransitionName = 'none';
      }
    });
  }

  window.addEventListener('pageswap', function (event) { settle(event, false); });
  window.addEventListener('pagereveal', function (event) { settle(event, location.hash.length > 1); });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted) named().forEach(function (el) { el.style.viewTransitionName = ''; });
  });
})();
