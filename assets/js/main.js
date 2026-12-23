// Shared by photo search, place cards, the journal map and project demos.
// For text and double-quoted attributes in HTML templates.
const escapeHtml = value => String(value).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

// Let the browser handle modified clicks and alternate mouse buttons.
const isPlainClick = event => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

(function() {
	'use strict';

	var body = document.body;
	var wrapper = document.getElementById('wrapper');
	var header = document.getElementById('header');
	var nav = document.getElementById('nav');
	var main = document.getElementById('main');
	if (!body || !wrapper || !nav || !main) return;

	var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	var mobileNav = window.matchMedia('(max-width: 980px)');

	// The same anchors move into the phone sheet. Animate their artwork
	// once per interaction, without waiting for it before following the link.
	var artwork = document.querySelectorAll('#nav .nav-icon, #nav .site-mark, #header .site-mark, #nav .nav-social__icon, #intro .nav-icon');
	// A layout or motion preference change can hide an icon before the
	// first animation frame, in which case animationcancel never fires.
	function resetArtwork() {
		artwork.forEach(function(icon) { icon.classList.remove('is-moving'); });
	}
	reducedMotion.addEventListener('change', resetArtwork);
	artwork.forEach(function(icon) {
		var link = icon.closest('a');
		var hoverTimer;
		function play() {
			// Hidden icons cannot receive animationend after a layout change.
			if (!reducedMotion.matches && icon.getBoundingClientRect().width) icon.classList.add('is-moving');
		}
		function respond(event) {
			if (reducedMotion.matches || !event.isPrimary) return;
			// Ignore tabs crossed on the way to a different link. A press
			// starts immediately, even before the hover has settled.
			clearTimeout(hoverTimer);
			if (event.type === 'pointerdown') play();
			else if (event.pointerType === 'mouse') hoverTimer = setTimeout(play, 65);
		}
		function settle(event) {
			if (event.target === icon) icon.classList.remove('is-moving');
		}
		icon.addEventListener('animationend', settle);
		icon.addEventListener('animationcancel', settle);
		link.addEventListener('focus', function() { if (link.matches(':focus-visible')) play(); });
		link.addEventListener('pointerenter', respond);
		link.addEventListener('pointerleave', function() { clearTimeout(hoverTimer); });
		link.addEventListener('pointerdown', respond);
	});

	// Native lazy loading reaches several screens past the first view.
	// Reserve the same space until the row is close. Leave all sources intact
	// for no-script pages, gallery deep links and the full-size viewer.
	if ('IntersectionObserver' in window) {
		var selector = '.page-travel-journal .masonry .brick .content > img.content-image[loading="lazy"]';
		if (mobileNav.matches) selector += ', .personal-event-card__image > img:first-child[loading="lazy"], .app-more li > img[loading="lazy"]';
		var rows = main.querySelectorAll(selector);
		if (rows.length) {
			// Before gallery.js lays out the controls, the next chapter can be
			// about a row closer. Let its final layout decide the 560px warmup.
			// Projects also holds its screenshot row until the reader is closer.
			var margin = !mobileNav.matches || body.classList.contains('page-projects') ? '360px' : '560px 360px';
			var nearby = new IntersectionObserver(function(entries) {
				entries.forEach(function(entry) {
					if (!entry.isIntersecting) return;
					entry.target.classList.remove('awaiting-photo');
					nearby.unobserve(entry.target);
				});
			}, {rootMargin: margin});
			rows.forEach(function(image) {
				var box = image.parentElement;
				box.classList.add('awaiting-photo');
				nearby.observe(box);
			});
		}
	}

	// Reveal content once ready; the homepage waits for load (its intro).
	function revealPage() {
		window.setTimeout(function() {
			body.classList.remove('is-preload');
		}, 100);
	}
	if (body.classList.contains('page-home') && document.readyState !== 'complete')
		window.addEventListener('load', revealPage, { once: true });
	else revealPage();

	// Mobile sheet; its toggle leads the Tab order.
	var navPanelToggle = document.createElement('a');
	navPanelToggle.href = '#navPanel';
	navPanelToggle.id = 'navPanelToggle';
	navPanelToggle.setAttribute('aria-label', 'Open navigation menu');
	navPanelToggle.setAttribute('aria-controls', 'navPanel');
	navPanelToggle.setAttribute('aria-expanded', 'false');
	navPanelToggle.textContent = 'Menu';
	nav.after(navPanelToggle);

	var mobileContextBar = document.querySelector('.mobile-context-bar');
	if (mobileContextBar) {
		mobileContextBar.appendChild(navPanelToggle);
		navPanelToggle.classList.add('alt');
	}
	else if (body.classList.contains('page-home')) {
		body.prepend(navPanelToggle);
		navPanelToggle.classList.add('alt');
	}

	// The scroll-driven chrome shares one frame: all reads, then all writes.
	var returnToTop = document.getElementById('return-to-top'), foot = document.getElementById('footer');
	var chromeFrame = null;
	// Both floating controls follow the same direction threshold.
	var lastY = 0, readingDown = false;
	function stepAway(y) {
		if (Math.abs(y - lastY) < 8) return;
		readingDown = y > lastY;
		lastY = Math.max(0, y);
		var p = navPanelToggle.parentElement;
		if (p !== wrapper && p !== body) return;
		var limit = Math.min(160, document.documentElement.scrollHeight - innerHeight - 8);
		navPanelToggle.classList.toggle('is-scrolled-away',
			readingDown && y > limit && !panelOpen());
	}
	function renderChrome() {
		chromeFrame = null;
		var y = window.scrollY;
		// Headerless pages keep the solid pill.
		var alt = !header || header.getBoundingClientRect().bottom <= window.innerHeight * 0.05;
		var atFoot = foot && foot.offsetHeight ? foot.getBoundingClientRect().top < innerHeight - 70 :
			document.documentElement.scrollHeight - y - innerHeight < 50;

		navPanelToggle.classList.toggle('alt', alt);
		stepAway(y);
		// Leave phone content clear on the way down. A reverse swipe brings it back.
		if (returnToTop) returnToTop.classList.toggle('is-visible',
			y >= 50 && !atFoot && (!mobileNav.matches || !readingDown));
	}
	function queueChrome() {
		if (chromeFrame === null) chromeFrame = window.requestAnimationFrame(renderChrome);
	}
	window.addEventListener('scroll', queueChrome, { passive: true });
	window.addEventListener('resize', queueChrome, { passive: true });
	queueChrome();

	var navPanel = document.createElement('div');
	navPanel.id = 'navPanel';
	navPanel.setAttribute('role', 'dialog');
	navPanel.setAttribute('aria-modal', 'true');
	navPanel.setAttribute('aria-label', 'Site navigation');
	navPanel.tabIndex = -1;
	navPanel.setAttribute('aria-hidden', 'true');
	navPanel.innerHTML =
		'<span class="nav-panel__handle" aria-hidden="true"></span>' +
		'<nav></nav>' +
		'<a href="#navPanel" class="close" aria-label="Close navigation menu"></a>';
	body.appendChild(navPanel);
	var navPanelInner = navPanel.querySelector('nav');
	var navContent = Array.prototype.slice.call(nav.children);
	var panelDelay = 280;
	var previewLink;
	function panelOpen() {
		return body.classList.contains('is-navPanel-visible');
	}

	// The same five links stay usable while the optional shortcut module loads.
	var current = nav.querySelector('.links .active .nav-icon');
	var section = current && current.dataset.icon;
	var shortcuts = document.createElement('div');
	shortcuts.className = 'nav-shortcuts';
	var pending;
	function loadShortcuts() {
		if (!pending) pending = import('./nav-shortcuts.js?v=SHORTCUT_VERSION')
			.catch(function(error) { pending = null; console.warn('Navigation shortcuts unavailable', error); });
		return pending;
	}
	if ('showPopover' in HTMLElement.prototype) {
		nav.querySelectorAll('.links a').forEach(function(link) {
			var key = link.querySelector('.nav-icon').dataset.icon;
			if (key === 'index') return;
			var button = document.createElement('button');
			button.className = 'nav-expand';
			button.setAttribute('aria-label', link.textContent.trim() + ' shortcuts');
			button.setAttribute('aria-expanded', 'false');
			// A quick crossing should not open a menu. Leave enough time to
			// cross the gap from the tab to the popup, including diagonally.
			var tab = link.parentElement;
			var hoverTimer;
			var manual = false;
			var wasOpen;
			// A new document or a scrolling tab can enter a stationary pointer.
			// Start the delay on the first mouse move, once per visit to the tab.
			tab.addEventListener('pointermove', function(event) {
				if (event.pointerType !== 'mouse' || mobileNav.matches || manual || hoverTimer) return;
				var ready = loadShortcuts();
				var visit = hoverTimer = setTimeout(function() {
					ready.then(function(menu) {
						if (visit === hoverTimer && menu && tab.matches(':hover') && !mobileNav.matches) menu.show(button, key, true);
					});
				}, 180);
			});
			tab.addEventListener('pointerleave', function() {
				manual = false;
				clearTimeout(hoverTimer);
				hoverTimer = null;
				if (pending) pending.then(function(menu) { if (menu) menu.leave(button); });
			});
			tab.addEventListener('click', function() {
				// A deliberate toggle takes precedence until the mouse leaves.
				manual = tab.matches(':hover');
				clearTimeout(hoverTimer);
				hoverTimer = null;
			}, true);
			button.onpointerdown = function() { wasOpen = button.getAttribute('aria-expanded') === 'true'; };
			button.onclick = function(event) {
				loadShortcuts().then(function(menu) {
					if (!menu || mobileNav.matches) return;
					if ((event.detail && wasOpen) || button.getAttribute('aria-expanded') === 'true') menu.dismiss();
					else menu.show(button, key, false);
				});
			};
			link.after(button);
		});
	}
	function followShortcut() {
		if (location.hash.indexOf('#demo-') !== 0) return;
		loadShortcuts().then(function(menu) { if (menu) menu.land(); });
	}
	window.addEventListener('hashchange', followShortcut);
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', followShortcut);
	else followShortcut();

	// Safari and Firefox do not act on the Speculation Rules in the page foot
	// (14 Dec 2026). When the phone menu opens, fetch its other sections, as
	// the eager rule does for Chromium. Each page carries its styles, so the one
	// fetch is all its first paint needs; it lands in the HTTP cache, where the
	// tap's navigation finds it. Only the menu: a fetch begun on touch cannot
	// finish before the click on a slow line, and unlike Chromium's prefetch the
	// navigation cannot adopt it mid-flight, so it would download twice.
	// Chromium is told apart by userAgentData, not by
	// HTMLScriptElement.supports('speculationrules'): WebKit 27 answers true
	// there and still prefetched nothing.
	var warmed = {};
	var canWarm = window.fetch && !navigator.userAgentData &&
		!(navigator.connection && navigator.connection.saveData);
	function warm(link) {
		if (!canWarm || link.origin !== location.origin || warmed[link.pathname]) return;
		warmed[link.pathname] = true;
		fetch(link.origin + link.pathname, { credentials: 'same-origin' }).catch(function() { warmed[link.pathname] = false; });
	}

	function setPanelOpen(open) {
		previewLink = null;
		if (open) {
			if (!shortcuts.firstChild) shortcuts.textContent = 'Loading shortcuts…';
			loadShortcuts().then(function(menu) {
				if (!menu) shortcuts.textContent = '';
				else if (!previewLink && panelOpen()) menu.fill(shortcuts, section && section !== 'index' ? section : 'work');
			});
		}
		document.documentElement.classList.toggle('has-nav-gutter', open && window.innerWidth > document.documentElement.clientWidth);
		body.classList.toggle('is-navPanel-visible', open);
		if (open) Array.prototype.forEach.call(navPanel.querySelectorAll('.links a:not([aria-current])'), warm);
	}

	function closePanel() {
		if (!panelOpen()) return;
		setPanelOpen(false);
		window.setTimeout(function() { navPanel.scrollTop = 0; }, panelDelay);
	}

	navPanelToggle.addEventListener('click', function(event) {
		event.preventDefault();
		event.stopPropagation();
		setPanelOpen(!panelOpen());
	});
	navPanelToggle.addEventListener('keydown', function(event) {
		if (event.key === ' ' || event.key === 'Spacebar') {
			event.preventDefault();
			navPanelToggle.click();
		}
	});

	navPanel.addEventListener('click', function(event) {
		var link = event.target.closest('a');
		if (!link) { previewLink = null; return; }
		if (!isPlainClick(event)) return;
		// Only an explicit first tap counts. A second tap follows the anchor
		// immediately, even before the optional shortcuts module has arrived.
		var icon = link.querySelector('.nav-icon');
		if (icon && link !== previewLink && icon.dataset.icon !== 'index') {
			event.preventDefault();
			previewLink = link;
			loadShortcuts().then(function(menu) {
				if (previewLink !== link || !panelOpen()) return;
				if (menu) menu.fill(shortcuts, icon.dataset.icon);
				else location.assign(link.href);
			});
			return;
		}
		var href = link.getAttribute('href');
		if (!href || href === '#' || href === '#navPanel') {
			event.preventDefault();
			closePanel();
			return;
		}
		// Follow the link at once (14 Dec 2026). The sheet closes while the next
		// page arrives; it used to finish its 280ms slide before navigating, which
		// every phone visit paid.
		closePanel();
	});

	// (iOS sends no click for a tap on the dim)
	document.addEventListener('pointerup', function(event) {
		if (!panelOpen()) return;
		if (navPanel.contains(event.target) || navPanelToggle.contains(event.target)) return;
		closePanel();
	});

	var touchStartX = null;
	var touchStartY = null;
	navPanel.addEventListener('touchstart', function(event) {
		if (event.target.closest('.nav-entries')) { touchStartY = null; return; }
		if (!event.touches.length) return;
		touchStartX = event.touches[0].pageX;
		touchStartY = event.touches[0].pageY;
	}, { passive: true });
	navPanel.addEventListener('touchmove', function(event) {
		if (touchStartX === null || touchStartY === null || !event.touches.length) return;
		var diffX = touchStartX - event.touches[0].pageX;
		var diffY = touchStartY - event.touches[0].pageY;
		if (Math.abs(diffX) < 20 && diffY < -50) {
			touchStartX = null;
			touchStartY = null;
			closePanel();
		}
	}, { passive: true });

	var navPanelWasOpen = false;
	function syncNavPanelState() {
		var isOpen = panelOpen();
		navPanelToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
		navPanel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
		if (isOpen && !navPanelWasOpen) {
			// The dialog itself: WebKit rang a focused tile, which looked selected.
			var focusTries = 0;
			(function focusIntoPanel() {
				if (!panelOpen()) return;
				navPanel.focus({ preventScroll: true });
				if (document.activeElement !== navPanel && ++focusTries < 30)
					window.setTimeout(focusIntoPanel, 20);
			})();
		}
		else if (!isOpen && navPanelWasOpen && navPanel.contains(document.activeElement)) {
			navPanelToggle.focus({ preventScroll: true });
		}
		navPanelWasOpen = isOpen;
	}
	new MutationObserver(syncNavPanelState).observe(body, { attributes: true, attributeFilter: ['class'] });
	syncNavPanelState();

	window.addEventListener('keydown', function(event) {
		if (event.key === 'Escape' && panelOpen()) {
			event.preventDefault();
			closePanel();
			return;
		}
		if (event.key !== 'Tab' || !panelOpen()) return;
		var focusable = Array.prototype.filter.call(
			navPanel.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
			function(element) { return element.getClientRects().length > 0; }
		);
		if (!focusable.length) return;
		var first = focusable[0];
		var last = focusable[focusable.length - 1];
		if (!navPanel.contains(document.activeElement) || document.activeElement === navPanel) {
			event.preventDefault();
			(event.shiftKey ? last : first).focus();
		}
		else if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		}
		else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
		else {
			// Safari can skip links in Tab order; keep focus in the sheet.
			event.preventDefault();
			focusable[focusable.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1)].focus();
		}
	});

	function syncNavMode() {
		resetArtwork();
		var mobile = mobileNav.matches;
		var destination = mobile ? navPanelInner : nav;
		if (!mobile) closePanel();
		navContent.forEach(function(node) {
			if (mobile && node.classList.contains('icons')) return;
			destination.appendChild(node);
		});
		if (mobile) navPanelInner.querySelector('.links').after(shortcuts);
		else {
			shortcuts.remove();
			nav.querySelectorAll('.links a[aria-expanded]').forEach(function(a) {
				a.removeAttribute('aria-expanded');
				a.removeAttribute('role');
			});
		}
	}
	mobileNav.addEventListener('change', syncNavMode);
	syncNavMode();

	// Return-to-top: past 50px, and off the footer.
	if (returnToTop) {
		returnToTop.addEventListener('click', function(event) {
			event.preventDefault();
			window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
		});
	}
})();

/*Canvas*/
// The stand-in contour field, drawn once per layout. Only opacity changes during playback.
(function () {
  var field = document.querySelector('.hero-contour');
  if (!field) return;
  var phone = window.matchMedia('(max-width: 736px)');
  function drawContours() {
    // Sample the same points as hero-finds so the handoff is continuous.
    var count = phone.matches ? 27 : 34, steps = phone.matches ? 168 : 288;
    var paths = document.createDocumentFragment();
    for (var j = 0; j < count; j++) {
      var i = 13 + 34 * j / (count - 1), d = '';
      for (var k = 0; k < steps; k++) {
        var a = k * Math.PI * 2 / steps;
        var r = 21 + i * 4 + Math.sin(a * 3 + i * .065) * i * .7 + Math.cos(a * 5 - i * .03) * i * .25;
        d += (k ? 'L' : 'M') + (260 + r * Math.cos(a)).toFixed(2) + ' ' + (260 + r * Math.sin(a)).toFixed(2);
      }
      var path = document.createElementNS(field.namespaceURI, 'path');
      path.setAttribute('d', d + 'Z');
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      path.style.setProperty('--n', j);
      paths.appendChild(path);
    }
    field.replaceChildren(paths);
  }
  // The pictures hidden in the field come after the page has loaded, with
  // their own lines. These paths stand in when that takes a while, and if
  // they never arrive. Drawing both cost a first visit about 40ms a frame.
  var finds = document.currentScript && document.currentScript.getAttribute('data-finds');
  setTimeout(function () {
    if (field.parentNode.classList.contains('has-finds')) return;
    drawContours();
    phone.addEventListener('change', drawContours);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) field.animate({ opacity: [0, 1] }, 500);
  }, finds ? 700 : 0);
  if (finds) {
    // Share the same loader for the field and its optional pictures. A slow
    // script can finish for the next hover. A failed one can be retried.
    function request(src) {
      return new Promise(function (done) {
        var script = document.createElement('script');
        script.onload = function () { done(true); };
        script.onerror = function () { script.remove(); done(false); };
        script.src = src;
        document.body.appendChild(script);
      });
    }
    var loads = {}, retry = {};
    window.heroPictures = {
      load: function (id, src, launch) {
        if (launch) { return request(src); }
        if (retry[id] > performance.now()) { return Promise.resolve(); }
        if (!loads[id]) {
          loads[id] = request(src).then(function (ok) {
            if (!ok) { delete loads[id]; retry[id] = performance.now() + 1000; }
          });
        }
        return Promise.race([loads[id], new Promise(function (done) {
          setTimeout(done, id === 'travel' ? 400 : 900);
        })]);
      }
    };
    window.addEventListener('load', function () { request(finds); });
  }
})();

/* Hunt lens with sonar (11 Nov 2026, owner: "port A5", lab/index-motion A5),
   built on the owner-approved canvas: the drifting network and its signal hop
   stay. A faint lens (the pointer; a slow drift on touch, a tap aims it)
   reveals a hidden mesh. Four amber points wait in it, one for each hidden
   picture (hero-finds.js, 22 Dec 2026, plants them through window.heroNet and
   draws the contour lines on its own canvas above this one). A find warms, a
   signal walks two links to it, and one faint wave crosses the hero. Nothing
   is drawn over the hero text or an open picture. Paused off screen; under
   reduced motion the canvas only holds the page's background. */
(function network() {
  'use strict';

  var canvas = document.getElementById('nokey');
  if (!canvas) { return; }
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches) {
    motion.addEventListener('change', network, { once: true });
    return;
  }

  var ctx = canvas.getContext('2d');
  var compactCanvas = window.matchMedia('(max-width: 736px)').matches;
  var hover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var W = 0, H = 0, HB = 0, DPR = 1, PI2 = Math.PI * 2;
  var R = 2, LINK = compactCanvas ? 145 : 210, ball_limit = compactCanvas ? 9 : 14;
  var LR = 104, DLINK = compactCanvas ? 70 : 82, MAG = 0.3;
  var TEAL = '0,224,224', AMBER = '255,178,72', dim = 1;
  var balls = [], dust = [];
  var lens = { x: 0, y: 0, k: 0, on: 0, v: 0 };
  var ptr = { x: 0, y: 0, on: false }, tap = null;

  // The waiting points, each { key, found, seen, hint, mute, born }; pictures are the open and closing ones.
  var threats = [], pictures = [], quiet = false, seeded = false, nextFind = 0;
  // The ambient chain and a hunt run side by side; a hunt ends the chain at its next node.
  var HOP = 900, HOPS = 4, GAP = 1800, HUNT_HOP = 260, WARM = 240;
  var signal = null, hunt = null, nextAt = 0, last = 0;
  // Waves burst out and ease off, crossing the hero in DUR ms; at most one per 4s.
  var pings = [], firstPing = false, lastPing = 0, BAND = compactCanvas ? 46 : 64, DUR = compactCanvas ? 1500 : 1800;

  function rand(min, max) { return Math.random() * (max - min) + min; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function smooth(e0, e1, x) { var u = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return u * u * (3 - 2 * u); }
  function ease(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  function spawn() {
    var side = Math.floor(Math.random() * 4), b = { r: R, alpha: 1, phase: rand(0, 10), glow: 0 };
    if (side === 0) { b.x = rand(0, W); b.y = -R; b.vx = rand(-1, 1); b.vy = rand(0.1, 1); }
    else if (side === 1) { b.x = W + R; b.y = rand(0, H); b.vx = rand(-1, -0.1); b.vy = rand(-1, 1); }
    else if (side === 2) { b.x = rand(0, W); b.y = H + R; b.vx = rand(-1, 1); b.vy = rand(-1, -0.1); }
    else { b.x = -R; b.y = rand(0, H); b.vx = rand(0.1, 1); b.vy = rand(-1, 1); }
    return b;
  }

  // The hero text (name to role), from the glyphs, not their block boxes:
  // nothing is drawn across it. HB: the hero's foot (the desktop bar is below).
  var box = null, about = null;
  function measureText() {
    var intro = document.getElementById('intro');
    var parts = intro ? intro.querySelectorAll('h1, [data-scramble-source], .portfolio-hero__scramble-support') : [];
    var c = canvas.getBoundingClientRect();
    HB = intro ? Math.min(H || c.height, intro.getBoundingClientRect().bottom - c.top) : H;
    // Keep tappable points clear of the small portrait without extending
    // the main exclusion box over the entire lower half of the phone.
    var link = intro && intro.querySelector('.hero-about');
    var bounds = link && link.getBoundingClientRect();
    about = bounds && bounds.width ? { left: bounds.left - c.left - 8, right: bounds.right - c.left + 8,
      top: bounds.top - c.top - 8, bottom: bounds.bottom - c.top + 8 } : null;
    if (!parts.length) { box = null; return; }
    var l = 1e5, t = 1e5, r = -1e5, btm = -1e5;
    // For its first 240ms the summary waits above the screen (a-hold in
    // custom.css). Measured there, the box would cover the upper points.
    var held = intro.querySelector('.portfolio-hero__summary');
    held = held && parseFloat((getComputedStyle(held).translate || '').split(' ')[1]) || 0;
    Array.prototype.forEach.call(parts, function (el) {
      var range = document.createRange(); range.selectNodeContents(el);
      var q = range.getBoundingClientRect();
      if (!q.width) { return; }
      var up = held && el.closest('.portfolio-hero__summary') ? held : 0;
      l = Math.min(l, q.left); t = Math.min(t, q.top - up); r = Math.max(r, q.right); btm = Math.max(btm, q.bottom - up);
    });
    box = { x: l - c.left - 20, y: t - c.top - 20, w: r - l + 40, h: btm - t + 40 };
  }
  function boxDist(x, y) {
    if (!box) { return 1e4; }
    var dx = Math.max(box.x - x, 0, x - box.x - box.w), dy = Math.max(box.y - y, 0, y - box.y - box.h);
    return Math.sqrt(dx * dx + dy * dy);
  }

  function seedDust() {
    var n = Math.min(360, Math.round(W * H / (compactCanvas ? 3000 : 4000)));
    dust = [];
    for (var i = 0; i < n; i++) {
      var a = rand(0, PI2), v = rand(0.04, 0.14);
      dust.push({ x: rand(0, W), y: rand(0, H), vx: Math.cos(a) * v, vy: Math.sin(a) * v, hv: 0, ht: 0 });
    }
  }

  function initCanvas() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    LR = compactCanvas ? 104 : Math.max(110, Math.min(150, Math.min(r.width, r.height) * 0.17));
    W = Math.round(r.width) || document.documentElement.clientWidth; H = Math.round(r.height) || document.documentElement.clientHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    measureText();
    seedDust();
    // hero-finds.js plants the points again where the new layout wants them.
    hunt = null;
    threats.forEach(function (d) { dust.push(d); });
  }

  // The lens's drift with no pointer: an orbit around the text where the sides
  // have room, else a slow Lissajous in the larger free band.
  function patrolAt(a) {
    var b = box || { x: W / 2, y: H / 2, w: 0, h: 0 };
    if ((W - b.w) / 2 > LR * 1.7) {
      return [W / 2 + (W / 2 - LR * 0.9) * Math.cos(a), b.y + b.h / 2 + (H / 2 - LR * 0.6) * Math.sin(a) + H * 0.06 * Math.sin(2.7 * a)];
    }
    // The whole lens stays 16px inside the screen (27 Nov 2026, approved from lab/visual-ideas):
    // it drifted to 0.55 of its radius from the sides and 0.35 from the bottom, so edges cut its rim.
    var below = H - b.y - b.h >= b.y, lo = below ? b.y + b.h + LR * 0.9 : LR * 0.35, hi = below ? H - LR - 16 : b.y - LR * 0.9;
    return [W / 2 + (W / 2 - LR - 16) * Math.sin(a * 1.6), (lo + hi) / 2 + Math.max(0, (hi - lo) / 2) * Math.sin(a * 2.4 + 1)];
  }

  function plant(list) {
    var now = performance.now();
    dust = dust.filter(function (d) { return !d.threat; });
    hunt = null;
    pictures = list;
    threats = list.map(function (s, i) {
      return { x: s.x, y: s.y, px: s.x, py: s.y, hv: 0, ht: 0, threat: { key: s.id, of: s, turn: i, found: s.found ? 1 : 0, seen: 0, hint: 0, ph: rand(0, 6000), born: seeded ? now - 1000 : now } };
    });
    dust = dust.concat(threats);
    seeded = true;
  }
  function nearestHidden(p) {
    var best = null, bd = 1e9;
    threats.forEach(function (d) { if (!d.threat.found) { var dd = dist(d, p); if (dd < bd) { bd = dd; best = d; } } });
    return best ? { d: best, dd: bd } : null;
  }

  function stepLens(t, f) {
    var target, rate;
    if (ptr.on) {
      target = [ptr.x, ptr.y]; rate = 0.16;
      var m = nearestHidden(ptr); // close to a threat, the lens leans onto it
      if (m) { var pull = 0.5 * smooth(LR * 0.8, LR * 0.2, m.dd); target = [ptr.x + (m.d.x - ptr.x) * pull, ptr.y + (m.d.y - ptr.y) * pull]; }
    } else {
      target = patrolAt(t * 0.00016); rate = 0.035;
      if (tap) {
        var w = smooth(tap.t + 5000, tap.t + 8000, t);
        target = [tap.x + (target[0] - tap.x) * w, tap.y + (target[1] - tap.y) * w]; rate = 0.06;
        if (w >= 1) { tap = null; }
      }
    }
    if (!lens.on) { lens.x = target[0]; lens.y = target[1]; }
    var q = 1 - Math.pow(1 - rate, f);
    var mx = (target[0] - lens.x) * q, my = (target[1] - lens.y) * q;
    lens.x += mx; lens.y += my;
    lens.v += (Math.sqrt(mx * mx + my * my) / f - lens.v) * 0.15; // px per frame, smoothed
    // It arrives after the headline resolves, and is gone before its rim meets the text or the bar.
    lens.on = Math.min(1, lens.on + (t > 1900 ? 0.012 * f : 0));
    lens.k = lens.on * smooth(LR * 0.4, LR * 0.95, boxDist(lens.x, lens.y));
    if (HB && HB < H - 1) { lens.k *= smooth(HB + LR * 0.2, HB - LR * 0.6, lens.y); }
  }

  // Lens weight of a point: full in the inner third, nothing past the rim.
  function fall(x, y) { var dx = x - lens.x, dy = y - lens.y; return smooth(LR, LR * 0.35, Math.sqrt(dx * dx + dy * dy)) * lens.k; }
  // A slight fisheye: points inside the lens bulge outward, so it reads as glass.
  function place(p) {
    var dx = p.x - lens.x, dy = p.y - lens.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d >= LR || !lens.k) { p.px = p.x; p.py = p.y; return; }
    var u = 1 - d / LR, s = 1 + MAG * u * u * lens.k;
    p.px = lens.x + dx * s; p.py = lens.y + dy * s;
  }

  function neighbours(from) {
    return balls.filter(function (b) { return b !== from && dist(b, from) < LINK * 0.85; });
  }
  function startSignal(t) {
    var candidates = balls.filter(function (b) { return b.x > 0 && b.x < W && b.y > 0 && b.y < H && neighbours(b).length; });
    if (!candidates.length) { nextAt = t + 600; return; }
    var from = pick(candidates);
    signal = { from: from, to: pick(neighbours(from)), start: t, hops: 1, trail: [] };
    from.glow = 1;
  }

  // A hunt: the threat warms to amber, a signal walks two mesh links to it, a ring closes.
  function dustNear(p, skip) {
    return dust.filter(function (d) { return d !== p && !d.threat && skip.indexOf(d) < 0 && dist(d, p) < DLINK && boxDist(d.x, d.y) > 24 && d.x > 24 && d.x < W - 24 && d.y > 24 && d.y < H - 24; });
  }
  function startHunt(s, t) {
    var n1 = dustNear(s, []), path = [s];
    if (n1.length) {
      var a = pick(n1), n2 = dustNear(a, [s]).filter(function (d) { return dist(d, s) > DLINK * 0.6; });
      path = n2.length ? [pick(n2), a, s] : [a, s];
    }
    path.forEach(function (d) { d.ht = 1; });
    hunt = { s: s, path: path, start: t, hop: -1, trail: [], done: 0 };
    if (signal) { signal.hops = HOPS; }
  }
  // A hunt starts once the lens has rested on a waiting point.
  function lookForThreats(t, f) {
    var near = nearestHidden(lens), best = near && near.dd < LR * 0.6 ? near.d : null;
    threats.forEach(function (d) { if (d !== best) { d.threat.seen = 0; } });
    if (!best || hunt || t < nextFind || lens.k < 0.6 || lens.v > (ptr.on ? 6 : 3)) { if (best) { best.threat.seen = 0; } return; }
    best.threat.seen += f * 16.67;
    if (best.threat.seen > (ptr.on ? 60 : 700)) { startHunt(best, t); }
  }
  // Sonar: a wave from a find, or from the lens as it first appears.
  function radius(p, t) { var u = Math.min(1, (t - p.t) / DUR); return u < 0 ? -1 : (p.far + BAND) * (1 - Math.pow(1 - u, 2.6)); }
  function ping(x, y, t) {
    if (lastPing && t - lastPing < 4000) { return; }
    lastPing = t;
    pings.push({ x: x, y: y, t: t, prev: 0, far: Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) });
  }
  function stepPings(t) {
    if (!firstPing && lens.on > 0.15 && seeded) { firstPing = true; ping(lens.x, lens.y, t); }
    pings = pings.filter(function (p) { return t - p.t < DUR; });
    pings.forEach(function (p) {
      var r = radius(p, t), r0 = p.prev;
      p.prev = r;
      // The front is fast early on, so test everything it swept since the last frame.
      function crossed(x, y, pad) { var d = Math.hypot(x - p.x, y - p.y); return d >= r0 - pad && d < r + pad; }
      threats.forEach(function (d) {
        if (!d.threat.found && (!d.threat.hint || t - d.threat.hint > 3200) && crossed(d.x, d.y, BAND * 0.3)) { d.threat.hint = t; }
      });
      balls.forEach(function (b) { if (crossed(b.x, b.y, 6) && boxDist(b.x, b.y) > 30) { b.glow = Math.max(b.glow, 0.3); } });
    });
  }
  // How much a passing wave shows a point: a soft band, fainter far out.
  function waveAt(x, y, t) {
    var w = 0;
    pings.forEach(function (p) {
      var r = radius(p, t), off = Math.abs(Math.hypot(x - p.x, y - p.y) - r);
      if (off < BAND) { w = Math.max(w, 0.78 * smooth(BAND, 0, off) * (1 - 0.55 * smooth(0, p.far, r))); }
    });
    return w;
  }
  // A point is always visible, found or not, and brightens for a moment now and then. It fades in once.
  function waiting(d, t) {
    if (!d.threat) { return 0; }
    return (0.8 + 0.2 * Math.pow(Math.max(0, Math.sin(t / 900 + d.threat.ph)), 6)) * smooth(0, 900, t - d.threat.born);
  }
  function hintAt(d, t) { var e = t - d.threat.hint; return !d.threat.found && d.threat.hint ? smooth(0, 180, e) * (1 - smooth(500, 3200, e)) : 0; }

  function stepSignal(t) {
    if (!signal) {
      if (t >= nextAt) { startSignal(t); }
    } else {
      var p = (t - signal.start) / HOP;
      if (p >= 1) {
        signal.to.glow = 1;
        var opts = neighbours(signal.to).filter(function (b) { return b !== signal.from; });
        if (signal.hops >= HOPS || !opts.length || balls.indexOf(signal.to) < 0) { signal = null; nextAt = t + GAP; }
        else { signal = { from: signal.to, to: pick(opts), start: t, hops: signal.hops + 1, trail: signal.trail }; p = 0; }
      }
      if (signal) { follow(signal.from, signal.to, p, signal.trail); }
    }
    if (!hunt) { return; }
    var e = t - hunt.start - WARM, hop = Math.floor(e / HUNT_HOP);
    if (hunt.done) {
      // The next hunt may start 700ms after a find; this one's path fades on its own.
      if (t - hunt.done > 700) {
        var old = hunt.path; hunt = null; nextFind = t;
        window.setTimeout(function () { old.forEach(function (d) { if (!hunt || hunt.path.indexOf(d) < 0) { d.ht = 0; } }); }, 1700);
      }
      return;
    }
    if (e < 0) { return; }
    if (hop >= hunt.path.length - 1) { hunt.done = t; hunt.s.threat.found = t; ping(hunt.s.px, hunt.s.py, t); hunt.trail = []; return; }
    if (hop !== hunt.hop) { hunt.hop = hop; hunt.path[hop].glow = 1; }
    follow(hunt.path[hop], hunt.path[hop + 1], (e - hop * HUNT_HOP) / HUNT_HOP, hunt.trail);
  }
  function follow(from, to, p, trail) {
    var k = ease(Math.min(1, p)), x = from.px + (to.px - from.px) * k, y = from.py + (to.py - from.py) * k;
    trail.unshift({ x: x, y: y });
    trail.length = Math.min(trail.length, 10);
  }

  function line(a, b, style) {
    ctx.strokeStyle = style; ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
  }
  function dot(x, y, r, style) { ctx.fillStyle = style; ctx.beginPath(); ctx.arc(x, y, r, 0, PI2); ctx.fill(); }
  function ring(x, y, r, style, a0, a1) { ctx.strokeStyle = style; ctx.beginPath(); ctx.arc(x, y, r, a0 || 0, a1 === undefined ? PI2 : a1); ctx.stroke(); }
  function glow(x, y, r, rgb, a) {
    // Fade the stops themselves. Changing globalAlpha on a gradient makes
    // Chrome prepare a new GPU pipeline just as a picture starts to open.
    var alpha = ctx.globalAlpha, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + (a * alpha).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.globalAlpha = 1;
    dot(x, y, r, g);
    ctx.globalAlpha = alpha;
  }
  function lit(a, b, s) { return s && ((a === s.from && b === s.to) || (b === s.from && a === s.to)); }
  function clipText() {
    ctx.save();
    if (box) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip('evenodd'); }
  }
  function drawTrail(tr) {
    tr.forEach(function (pt, k) {
      dot(pt.x, pt.y, k === 0 ? 2.6 : 1.8, 'rgba(200,255,252,' + (k === 0 ? 1 : 0.45 * (1 - k / tr.length)).toFixed(3) + ')');
    });
  }
  // An amber point. One the visitor has not opened yet sends out a slow ring, the four of them in turn. An opened one
  // rests inside a teal ring. lift: how much brighter it is for now. hero-finds.js continues it at the same size.
  function amber(d, t, lift) {
    var s = d.threat.of, size = compactCanvas ? 3.2 : 4.2;
    // It grows and a ring closes on it as the mouse comes near, and it swells for a moment when a wave or a missed press reaches it.
    var near = d.near = (d.near || 0) + ((ptr.on && !quiet ? smooth(300, 60, Math.hypot(ptr.x - d.x, ptr.y - d.y)) : 0) - (d.near || 0)) * 0.16;
    if (near > 0.01) {
      glow(d.px, d.py, 34 + 26 * near, AMBER, 0.22 * near);
      ring(d.px, d.py, size + 6 + 34 * (1 - near), 'rgba(' + AMBER + ',' + (0.6 * near * near).toFixed(3) + ')');
    }
    size *= 1 + 0.5 * near + 0.6 * hintAt(d, t);
    glow(d.px, d.py, compactCanvas ? 20 : 34, AMBER, 0.32 * d.w + 0.12 * lift);
    if (s.found) { ring(d.px, d.py, size + 5, 'rgba(' + TEAL + ',' + (0.4 * d.w).toFixed(3) + ')'); }
    else {
      var u = (t / 3600 + 1 - d.threat.turn / 4) % 1 * 1.7;
      if (u < 1) { ring(d.px, d.py, size + (compactCanvas ? 22 : 38) * (1 - Math.pow(1 - u, 2)), 'rgba(' + AMBER + ',' + (0.6 * smooth(0, 0.12, u) * (1 - u) * d.w).toFixed(3) + ')'); }
    }
    dot(d.px, d.py, size, 'rgba(' + AMBER + ',' + (0.95 * d.w).toFixed(3) + ')');
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 0.8;
    clipText();
    // The network steps back while a picture is open.
    dim += ((quiet ? 0.16 : 1) - dim) * 0.07;
    // The lens: a barely-there pool of light with a faint rim.
    if (lens.k > 0.01) {
      var strength = dim * lens.k, g = ctx.createRadialGradient(lens.x, lens.y, 0, lens.x, lens.y, LR);
      g.addColorStop(0, 'rgba(' + TEAL + ',' + (0.045 * strength).toFixed(3) + ')');
      g.addColorStop(0.75, 'rgba(' + TEAL + ',' + (0.02 * strength).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + TEAL + ',0)');
      dot(lens.x, lens.y, LR, g);
      ring(lens.x, lens.y, LR * 0.97, 'rgba(' + TEAL + ',' + (0.07 * strength).toFixed(3) + ')');
    }
    ctx.globalAlpha = dim;

    // The hidden mesh, where the lens, a hunt or a passing wave shows it.
    var shown = [];
    for (var i = 0; i < dust.length; i++) {
      var d = dust[i];
      d.hv += (d.ht - d.hv) * 0.1;
      d.w = Math.max(fall(d.x, d.y), d.hv * 0.8, d.threat ? Math.max(waiting(d, t), 0.9 * hintAt(d, t)) : pings.length ? waveAt(d.x, d.y, t) : 0);
      if (d.w > 0.01 || d.threat) { place(d); }
      if (d.w > 0.01) { shown.push(d); }
    }
    for (i = 0; i < shown.length; i++) {
      for (var j = i + 1; j < shown.length; j++) {
        var a = shown[i], b = shown[j], f = dist(a, b) / DLINK;
        // A hunt's links are grey until its signal has crossed them, then teal.
        var ia = hunt && a.ht ? hunt.path.indexOf(a) : -1, ib = hunt && b.ht ? hunt.path.indexOf(b) : -1;
        var hop = ia >= 0 && ib >= 0 && Math.abs(ia - ib) === 1 ? Math.min(ia, ib) : -1;
        var w = Math.min(a.w, b.w);
        if (hop >= 0 && (hunt.done || hop <= hunt.hop)) { line(a, b, 'rgba(' + TEAL + ',' + ((hop === hunt.hop && !hunt.done ? 0.6 : 0.36) * w).toFixed(3) + ')'); }
        else if (f < 1 || hop >= 0) { line(a, b, 'rgba(160,190,190,' + (0.26 * w * Math.max(1 - f, hop >= 0 ? 0.6 : 0)).toFixed(3) + ')'); }
      }
    }
    shown.forEach(function (d) {
      if (d.threat) { return; } // drawn last, above the network and its soft edge
      if (d.glow > 0.02) { glow(d.px, d.py, 10, TEAL, 0.4 * d.glow); d.glow *= 0.94; }
      dot(d.px, d.py, 1.2, 'rgba(170,215,215,' + (0.7 * d.w).toFixed(3) + ')');
    });

    ctx.globalAlpha = dim;
    // The network, as before but kept off the text; the lens lifts what it covers by about 15%.
    for (i = 0; i < balls.length; i++) { place(balls[i]); balls[i].lw = fall(balls[i].x, balls[i].y); }
    for (i = 0; i < balls.length; i++) {
      for (j = i + 1; j < balls.length; j++) {
        a = balls[i]; b = balls[j]; f = dist(a, b) / LINK;
        if (f < 1) {
          line(a, b, lit(a, b, signal) ? 'rgba(' + TEAL + ',' + ((1 - f) * 0.7).toFixed(3) + ')'
            : 'rgba(150,150,150,' + ((1 - f) * 0.45 * (1 + 0.15 * Math.max(a.lw, b.lw))).toFixed(3) + ')');
        }
      }
    }
    balls.forEach(function (b) {
      if (b.glow > 0.02) { glow(b.px, b.py, 14, TEAL, 0.5 * b.glow); b.glow *= 0.94; }
      // Drifting dots give way to a waiting point.
      var near = threats.reduce(function (m, d) { return Math.min(m, Math.hypot(d.px - b.px, d.py - b.py)); }, 999);
      var calm = near > 110 ? 1 : 0.3 + 0.7 * near / 110;
      dot(b.px, b.py, R, 'rgba(' + TEAL + ',' + (calm * Math.min(1, Math.max(b.alpha + 0.15 * b.lw, b.glow))).toFixed(3) + ')');
    });

    if (signal && signal.trail.length) { drawTrail(signal.trail); }
    if (hunt && hunt.trail.length) { drawTrail(hunt.trail); }
    ctx.restore();

    // The network thins out behind About me, and none of it drifts through a picture.
    if (about) {
      ctx.save();
      ctx.translate((about.left + about.right) / 2, (about.top + about.bottom) / 2);
      ctx.scale((about.right - about.left) / 2 + 26, (about.bottom - about.top) / 2 + 16);
      erase(0, 0, 0.6, 1, 1);
      ctx.restore();
    }
    pictures.forEach(function (s) { if (s.k) { erase(s.x, s.y, s.r * 0.95 * s.z, s.r * 1.25 * s.z, Math.min(1, s.k * 2.2)); } });

    // Last, a soft edge around the clipped-out text: 8px rings, each erasing
    // what the rings outside it would have stacked up to. No network line ends
    // hard at the text, and the lens glass never shows a rectangular bite.
    if (box) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      for (var e = compactCanvas ? 40 : 64, n = 1; e > 0; e -= 8, n++) {
        ctx.fillStyle = 'rgba(0,0,0,' + (1 - Math.pow(compactCanvas ? 0.55 : 0.7, n)).toFixed(3) + ')';
        ctx.beginPath(); textRect(e); textRect(e - 8); ctx.fill('evenodd');
      }
      ctx.restore();
    }

    // The points stay points, not specks, while a picture is open. One is brighter for a moment after a wave, or as the lens finds it.
    ctx.globalAlpha = Math.max(dim, 0.42);
    threats.forEach(function (d) {
      var f = d.threat.found;
      if (!d.threat.mute) { amber(d, t, f ? 1 - smooth(0, 1600, t - f) : Math.max(hintAt(d, t), hunt && d === hunt.s ? smooth(0, WARM, t - hunt.start) : 0)); }
    });
    ctx.globalAlpha = 1;
  }
  function erase(x, y, r0, r1, a) {
    var g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-out';
    dot(x, y, r1, g);
    ctx.globalCompositeOperation = 'source-over';
  }
  function textRect(e) {
    if (ctx.roundRect) { ctx.roundRect(box.x - e, box.y - e, box.w + 2 * e, box.h + 2 * e, 24 + e); } else { ctx.rect(box.x - e, box.y - e, box.w + 2 * e, box.h + 2 * e); }
  }

  function update(f) {
    balls = balls.filter(function (b) {
      b.x += b.vx * f; b.y += b.vy * f;
      b.phase += 0.03 * f; b.alpha = Math.abs(Math.cos(b.phase));
      return b.x > -50 && b.x < W + 50 && b.y > -50 && b.y < H + 50;
    });
    if (balls.length < ball_limit) { balls.push(spawn()); }
    dust.forEach(function (d) {
      if (d.threat) { return; }
      d.x += d.vx * f; d.y += d.vy * f;
      if (d.ht) { return; }
      if (d.x < -10) { d.x += W + 20; } else if (d.x > W + 10) { d.x -= W + 20; }
      if (d.y < -10) { d.y += H + 20; } else if (d.y > H + 10) { d.y -= H + 20; }
    });
  }

  var canvasRunning = false, rafId = null, canvasOnScreen = true, covered = false, fieldVisibility;
  function frame(t) {
    if (!canvasRunning) { return; }
    if (t - last < window.heroNet.resting) {
      rafId = window.requestAnimationFrame(frame);
      return;
    }
    var f = last ? Math.min(3, (t - last) / 16.67) : 1;
    last = t;
    stepLens(t, f);
    balls.forEach(place);
    lookForThreats(t, f);
    stepPings(t);
    stepSignal(t);
    render(t);
    update(f);
    rafId = window.requestAnimationFrame(frame);
  }
  function start() {
    if (!motion.matches && !covered && !document.hidden && canvasOnScreen && !canvasRunning) { canvasRunning = true; last = 0; rafId = window.requestAnimationFrame(frame); }
  }
  function stop() {
    canvasRunning = false;
    if (rafId !== null) { window.cancelAnimationFrame(rafId); rafId = null; }
  }

  function pointFor(id) { return threats.filter(function (d) { return d.threat.key === id; })[0]; }
  // For hero-finds.js, on the same page.
  window.heroNet = {
    watch: function (fn) { fieldVisibility = fn; fn(canvasOnScreen); },
    plant: plant,
    at: pointFor,
    waves: function (t) { return pings.map(function (p) { return [p.x, p.y, radius(p, t), p.far]; }); },
    quiet: function (on) { quiet = on; },
    // The opaque match dialog covers this canvas without changing its intersection.
    cover: function (on) { covered = on; if (on) { stop(); } else { start(); } },
    find: function (id, x, y) {
      var d = pointFor(id);
      if (!d) { return; }
      if (!hover) { tap = { x: x, y: y, t: performance.now() }; }
      if (!d.threat.found && !(hunt && hunt.s === d)) { startHunt(d, performance.now()); }
    }
  };

  // The still field supplies its own points. Clear any last network frame
  // and discard waves before handing the picture over to it.
  motion.addEventListener('change', function () {
    if (!motion.matches) { start(); return; }
    stop();
    pings = [];
    window.heroNet.resting = 0;
    quiet = false;
    dim = 1;
    ctx.clearRect(0, 0, W, H);
  });
  initCanvas();
  for (var n = 0; n < (compactCanvas ? 11 : 20); n++) { var b0 = spawn(); b0.x = rand(0, W); b0.y = rand(0, H); balls.push(b0); }
  nextAt = 2600; // after the entrance and the headline scramble
  start();

  window.addEventListener('resize', function () {
    if (compactCanvas && canvas.getBoundingClientRect().width === W && Math.abs(canvas.getBoundingClientRect().height - H) < 160) { return; }
    initCanvas();
  });
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(measureText); }
  [900, 1400].forEach(function (ms) { window.setTimeout(measureText, ms); });
  if ('IntersectionObserver' in window) {
    // At About the sticky bar can cover the entire remaining strip of both canvases.
    var bar = document.getElementById('nav'), observer, inset;
    function observeHero() {
      var height = bar && getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
      if (inset === height) { return; }
      inset = height;
      if (observer) { observer.disconnect(); }
      observer = new IntersectionObserver(function (entries) {
        canvasOnScreen = entries[entries.length - 1].intersectionRatio >= 0.001;
        if (canvasOnScreen) { start(); } else { stop(); }
        if (fieldVisibility) { fieldVisibility(canvasOnScreen); }
      }, { rootMargin: -inset + 'px 0px 0px', threshold: 0.001 });
      observer.observe(canvas);
    }
    observeHero();
    window.addEventListener('resize', observeHero);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { stop(); } else { start(); } });

  // The hero text sits above the canvas, so listen on the document.
  function local(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r]; }
  if (hover) {
    document.addEventListener('pointermove', function (e) {
      if (covered || (e.pointerType !== 'mouse' && e.pointerType !== 'pen')) { return; }
      var p = local(e);
      ptr.x = p[0]; ptr.y = p[1];
      ptr.on = p[0] >= 0 && p[1] >= 0 && p[0] <= p[2].width && p[1] <= p[2].height;
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { ptr.on = false; });
  }
  // A tap on the hero (not on a link) aims the drifting lens there.
  document.addEventListener('click', function (e) {
    if (ptr.on || (e.target.closest && e.target.closest('a, button'))) { return; }
    var p = local(e);
    if (p[1] < 0 || p[1] > p[2].height) { return; }
    tap = { x: p[0], y: p[1], t: performance.now() };
  });
})();

/*Canvas end*/
