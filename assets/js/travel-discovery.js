/* Small travel bootstrap: four postcards now, search and atlas at point of use. */
(function () {
  'use strict';
  var form = document.getElementById('photo-search'), input = form.q;
  var status = document.getElementById('photo-search-status');
  var retry = document.getElementById('photo-search-retry');
  var mixButton = document.querySelector('[data-explore-action="shuffle"]');
  function pendingMix(pending) {
    if (pending) mixButton.setAttribute('aria-disabled', 'true');
    else mixButton.removeAttribute('aria-disabled');
    mixButton.firstChild.textContent = pending ? 'Loading photos… ' : 'Another mix ';
  }
  var script, ready = false;
  var cardGrid = document.querySelector('.photo-explore__cards');
  var imageObserver = new ResizeObserver(function () {
    document.querySelectorAll('.photo-explore__cards img').forEach(function (img) {
      var width = img.getBoundingClientRect().width;
      // Phones cap at 160px (the journal-tile slot) so DPR-3 screens take the 480w file.
      if (width) img.sizes = (matchMedia('(max-width: 736px)').matches ? Math.min(width, 160) : width) + 'px';
    });
  });
  imageObserver.observe(cardGrid);
  function send() { form.dispatchEvent(new Event('explore')); }
  function loadSearch() {
    if (script) return;
    retry.setAttribute('aria-disabled', 'true');
    script = document.createElement('script');
    script.src = form.dataset.searchScript;
    script.onload = function () { ready = true; send(); };
    script.onerror = function () {
      pendingMix(false);
      script.remove(); script = null;
      status.textContent = 'Photo search is unavailable right now.';
      retry.removeAttribute('aria-disabled');
      retry.hidden = false;
    };
    document.body.appendChild(script);
  }
  retry.addEventListener('click', function () {
    // A click while a retry is pending, or once it has succeeded, must not
    // start another download (script clicks reach hidden buttons too).
    if (retry.hidden || retry.getAttribute('aria-disabled') === 'true') return;
    // Safari pointer activation does not focus buttons automatically.
    retry.focus({ preventScroll: true });
    if (ready) form.dispatchEvent(new Event('retry-search'));
    else { status.textContent = 'Loading photos…'; loadSearch(); }
  });
  // Keep the focus-only examples open through the click. WebKit blurs the
  // input on mouse down without moving focus to the link under the pointer.
  form.addEventListener('mousedown', function (e) {
    if (e.button === 0 && e.target.closest('.photo-search__example a')) e.preventDefault();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-explore-action]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    pendingMix(b === mixButton);
    form.dataset.exploreIntent = b.dataset.exploreAction === 'tag' ? 'tag:' + b.dataset.tag : b.dataset.exploreAction;
    status.textContent = 'Loading photos…';
    if (ready) send(); else loadSearch();
  });
  if (/[?&]q=/.test(location.search)) loadSearch();
  input.onfocus = input.onpointerdown = input.onkeydown = loadSearch;
  input.oninput = function () { pendingMix(false); delete form.dataset.exploreIntent; };
  // Composition and submit can begin before the lazy module has arrived.
  input.addEventListener('compositionstart', function () {
    pendingMix(false); delete form.dataset.exploreIntent;
    form.dataset.searchComposing = 'true';
  });
  input.addEventListener('compositionend', function () { delete form.dataset.searchComposing; });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!ready) { status.textContent = 'Loading photos…'; loadSearch(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) {
      e.preventDefault(); input.focus();
    }
  });

  var atlas = document.querySelector('.travel-atlas__layout'), mapScript, mapReady = false, pending;
  form.addEventListener('focusin', function () { pending = null; });
  var mapStatus = atlas.querySelector('.travel-map__status');
  function loadMap() {
    if (mapScript || mapReady) return;
    atlas.setAttribute('aria-busy', 'true');
    mapScript = document.createElement('script');
    mapScript.src = atlas.dataset.mapScript;
    mapScript.onload = function () {
      mapReady = true;
      atlas.removeAttribute('aria-busy');
      if (observer) observer.disconnect();
      if (pending && !atlas.hidden) { var action = pending; pending = null; action(); }
    };
    mapScript.onerror = function () {
      mapScript.remove(); mapScript = null; pending = null;
      atlas.removeAttribute('aria-busy');
      mapStatus.textContent = 'Map unavailable. Select a map control to try again, or browse the journals below.';
    };
    document.body.appendChild(mapScript);
  }
  // Warm on approach or focus, and replay an early activation after initialization.
  atlas.addEventListener('pointerdown', loadMap, true);
  atlas.addEventListener('focusin', loadMap);
  atlas.addEventListener('keydown', function (e) {
    if (mapReady || !(e.target.matches('.travel-map__viewport, [role="button"]')) ||
        !/^(Enter| |ArrowLeft|ArrowRight|ArrowUp|ArrowDown|\+|-|0)$/.test(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    pending = function () { e.target.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true })); };
    loadMap();
  }, true);
  ['click', 'change'].forEach(function (type) {
    atlas.addEventListener(type, function (e) {
      if (mapReady || e.target.closest('a')) return;
      var target = e.target;
      e.preventDefault(); e.stopImmediatePropagation();
      pending = function () {
        var marker = target.closest('.travel-map__marker');
        if (marker && type === 'click') marker.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        else target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      };
      loadMap();
    }, true);
  });
  var observer = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    if (!atlas.hidden && entries.some(function (entry) { return entry.isIntersecting; })) loadMap();
  }, { rootMargin: '120px' }) : null;
  if (observer) observer.observe(atlas); else loadMap();
}());
