/* Pre-wedding's close view (22 Dec 2026, owner: a full-screen viewer "defeats purpose of the binder"). Tapping a print
   leans in to the open book, as a reader does; a tap, Escape or Back leans out again. The photo never leaves its page and
   the book's own pages are the only way to the next one. gallery.js fetches this file in place of gallery-viewer.js and
   calls it the same way. Its styles are in the album-prewed bundle.

   What makes it read as leaning rather than zooming:
   - The eye travels, not the picture. Its distance to the page follows a smooth reach (minimum jerk), and the page's
     size is one over that distance, so it swells late and settles softly.
   - The table lies a book's thickness further away, so it grows a little less and slides a little less (parallax).
   - The head tips over the page on the way and is square to it on arrival.
   - The window light slides over the prints as the eye moves; the paper's fine texture shows only up close.
   - Everything on screen that is not on the table (menu, strip, arrows) steps aside. */
window.galleryViewer = function (g) {
  var book = document.getElementById('book');
  var table = document.querySelector('.table');
  var leaves = table.querySelector('.canopy');
  var DEPTH = 0.06;   // the book's thickness against the eye's first distance: about 2.5 cm at 40 cm
  var TIP = 2.6;      // degrees, halfway in
  var still = matchMedia('(prefers-reduced-motion: reduce)');

  var layer = document.createElement('div');
  layer.className = 'lean';
  layer.hidden = true;
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.innerHTML = '<div class="lean__shade"></div><p class="lean__hint" aria-hidden="true"></p><button class="lean__back" type="button" aria-label="Step back from the page">&times;</button>';
  document.body.appendChild(layer);
  var shade = layer.querySelector('.lean__shade');
  var hint = layer.querySelector('.lean__hint');
  var back = layer.querySelector('.lean__back');

  var clamp = function (value, low, high) { return Math.max(low, Math.min(high, value)); };
  var root = document.documentElement;
  var calm = function () { return still.matches || !book.animate; };
  var media = null, view = null, leaving = false, hinted = false, opens = 0, after = null, added = [];
  var wide = 0, high = 0; // the window, without its scrollbar, when the eye set off
  var eye = null;        // {x, y}: the point of the page straight ahead; s: how much larger the page looks
  var home, area, spots; // the eye at rest, the book, and where each moving layer starts
  var sheens = [];
  var flight = null;
  var animations = [];

  /* Where a layer is drawn for an eye. `depth` is how much further than the page it lies. */
  var draw = function (spot, at, depth, tip) {
    var s = (1 + depth) / (1 / at.s + depth);
    var cx = home.x - spot.x, cy = home.y - spot.y;
    return 'translate(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px) perspective(1500px) rotateX(' + (tip || 0).toFixed(3) + 'deg) translate(' +
      ((spot.x - at.x) * s).toFixed(2) + 'px,' + ((spot.y - at.y) * s).toFixed(2) + 'px) scale(' + s.toFixed(5) + ')';
  };
  // The light's streak sits where the window is mirrored in the print: it crosses the page as the eye does.
  var light = function (at) {
    var in_ = 1 - 1 / at.s;
    return 'translateX(' + (-46 + in_ * 78 + (at.x - home.x) / wide * 70).toFixed(2) + '%)';
  };
  var layers = function (at, tip) {
    return [[book, null, draw(spots.book, at, 0, tip)], [table, '::before', draw(spots.table, at, DEPTH, tip)], [leaves, null, draw(spots.leaves, at, DEPTH, tip)]]
      .concat(sheens.map(function (sheen) { return [sheen, null, light(at)]; }));
  };
  var set = function (at) {
    eye = at;
    layers(at, 0).forEach(function (item) {
      if (item[1]) table.style.setProperty('--far', item[2]);
      else item[0].style.transform = item[2];
    });
  };

  var reach = function (t) { return t * t * t * (10 - 15 * t + 6 * t * t); };
  var mix = function (a, b, k) { return a + (b - a) * k; };
  var along = function (f, t) {
    if (f.kind === 'settle') {
      var e = 1 - Math.pow(1 - t, 3);
      return { x: mix(f.from.x, f.to.x, e), y: mix(f.from.y, f.to.y, e), s: mix(f.from.s, f.to.s, e), tip: 0 };
    }
    // A reach that ends on a target peaks early and slows for longer; the gaze gets there before the head.
    var p = reach(Math.pow(t, 0.8));
    var q = reach(Math.pow(t, 0.68));
    if (f.kind === 'out') q = p;
    var s = 1 / mix(1 / f.from.s, 1 / f.to.s, p);
    /* Steer by where the target stands on screen, so it never swings out on the way. */
    var k = f.kind === 'out' ? p : q;
    return { x: mix(f.from.x, f.to.x, k), y: mix(f.from.y, f.to.y, k), s: s, tip: TIP * Math.sin(Math.PI * p) * (f.kind === 'out' ? 0.6 : 1) };
  };
  var stop = function () {
    if (!flight) return;
    var t = clamp((performance.now() - flight.start) / flight.time, 0, 1);
    var at = along(flight, t);
    flight = null;
    animations.splice(0).forEach(function (animation) { animation.onfinish = null; animation.cancel(); });
    set({ x: at.x, y: at.y, s: at.s });
  };
  var fly = function (to, kind, time, done) {
    stop();
    if (calm()) { set(to); if (done) done(); return; }
    var f = { from: eye, to: to, kind: kind, time: time, start: performance.now() };
    var steps = 26, frames = [];
    for (var i = 0; i <= steps; i += 1) { var at = along(f, i / steps); frames.push(layers(at, at.tip)); }
    set(to);
    frames[0].forEach(function (item, index) {
      var options = { duration: time, easing: 'linear', fill: 'backwards' };
      if (item[1]) options.pseudoElement = item[1];
      animations.push(item[0].animate(frames.map(function (frame) { return { transform: frame[index][2] }; }), options));
    });
    flight = f;
    animations[0].onfinish = function () { flight = null; animations = []; if (done) done(); };
  };

  // How far the eye may wander: over the book and some of the table beside it, never past the table.
  var within = function (at) {
    var axis = function (value, low, high, size, share) {
      var half = size / 2 / at.s, edge = size * share / at.s;
      low = Math.max(low - edge, 24) + half;
      high = Math.min(high + edge, size - 24) - half;
      return low > high ? (low + high) / 2 : clamp(value, low, high);
    };
    return { x: axis(at.x, area.left, area.right, wide, 0.2), y: axis(at.y, area.top, area.bottom, high, 0.08), s: at.s };
  };
  var CLOSEST = 4;

  // The page's own files are cut for reading distance; up close a sharper one takes over once it has decoded.
  var sharpen = function (scale) {
    Array.from(view.querySelectorAll('img')).sort(function (a) { return a === media ? -1 : 1; }).forEach(function (image) {
      var width = Math.ceil(image.parentNode.clientWidth * scale * 1.15);
      if ((image.leanWidth || 0) >= width) return;
      image.leanWidth = width;
      var source = image.parentNode.querySelector('source');
      var list = ((/\.avif$/.test(image.currentSrc) && source || image).getAttribute('srcset') || '').split(',').map(function (entry) {
        var parts = entry.trim().split(/\s+/);
        return { url: parts[0], width: parseInt(parts[1], 10) || 0 };
      });
      var pixels = width * (devicePixelRatio || 1);
      var want = list.filter(function (entry) { return entry.width >= pixels; })[0] || list[list.length - 1];
      var ready = new Image();
      ready.src = want.url;
      ready.decode().then(function () { if (source) source.sizes = width + 'px'; image.sizes = width + 'px'; }, function () {});
    });
  };

  var hush = function () { hint.style.opacity = ''; hint.getAnimations().forEach(function (animation) { animation.cancel(); }); };
  var sayHint = function () {
    if (hinted) return;
    hinted = true;
    hint.textContent = (wide <= 736 ? 'Tap' : 'Click') + ' to step back';
    if (calm()) { hint.style.opacity = 1; setTimeout(hush, 4000); return; }
    hint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 3800, delay: 800 });
  };

  // The last place pressed: people tap the face they want to see.
  var pressed = null;
  book.addEventListener('click', function (event) { pressed = event.detail ? { x: event.clientX, y: event.clientY, at: Date.now() } : null; }, true);

  /* The phone's Back leans out too. One history entry per lean, only after a real press (Chrome skips the rest). A lean
     begun before our own Back has landed takes its entry then, as in gallery-viewer.js. */
  var entry = false, pending = false, wanted = false;
  var takeEntry = function () {
    if (entry || (navigator.userActivation && !navigator.userActivation.isActive)) return;
    if (pending) { wanted = true; return; }
    history.pushState(history.state, '');
    entry = true;
  };
  window.addEventListener('popstate', function () {
    if (pending) {
      pending = false;
      if (wanted) { wanted = false; history.pushState(history.state, ''); entry = true; }
    } else if (entry) {
      entry = false;
      leave();
    }
  });

  var open = function (index) {
    var print = g.galleryMedia[index].closest('.view');
    if (media || !print) return;
    ++opens;
    media = g.galleryMedia[index];
    view = print;
    leaving = false;
    after = null;
    // The table fills the first screen. From further down the page the eye sets off from where it was.
    var down = window.scrollY;
    if (down) window.scrollTo({ top: 0, behavior: 'instant' });
    if (pressed) pressed.y += down;
    wide = root.clientWidth;
    high = window.innerHeight;
    var box = function (element) { var r = element.getBoundingClientRect(); return { x: r.left, y: r.top }; };
    home = { x: wide / 2, y: high / 2 };
    area = book.getBoundingClientRect();
    spots = { book: { x: area.left, y: area.top }, table: box(table), leaves: box(leaves) };
    print = media.parentNode.getBoundingClientRect();
    sheens = [];
    view.querySelectorAll('.ph').forEach(function (picture) {
      ['lustre', 'sheen'].forEach(function (name) {
        var part = document.createElement('i');
        part.className = name;
        added.push(picture.appendChild(part));
        if (name === 'sheen') sheens.push(part);
        else if (!calm()) part.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, {}], 700);
      });
    });
    set({ x: home.x, y: home.y + down, s: 1 });

    // Close enough that the print fills the screen; on small screens closer still, or leaning in would show nothing new.
    var least = wide <= 736 ? 1.8 : wide < 1100 ? 1.5 : 1.3;
    var scale = clamp(Math.min(wide * 0.95 / print.width, high * 0.95 / print.height), least, 2.4);
    var aim = pressed && Date.now() - pressed.at < 1000 ? pressed : { x: print.left + print.width / 2, y: print.top + print.height / 2 };
    pressed = null;
    // Centre a print that fits; on one that does not, keep to where it was tapped without leaving the print.
    var axis = function (value, low, top, half) { low += half; top -= half; return low > top ? (low + top) / 2 : clamp(value, low, top); };
    var target = within({ x: axis(aim.x, print.left, print.right, wide / 2 / scale), y: axis(aim.y, print.top, print.bottom, high / 2 / scale), s: scale });

    takeEntry();
    root.classList.add('leaning');
    root.classList.remove('leaning-out');
    layer.setAttribute('aria-label', 'Close view: ' + (media.alt || 'photo'));
    layer.hidden = false;
    back.focus({ preventScroll: true });
    layer.opened = Date.now();
    sharpen(scale);
    sayHint();
    if (!calm()) {
      shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-in' });
      back.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], 760);
    }
    fly(target, 'in', 760);
  };

  var leave = function (instantly) {
    if (!media || leaving) return false;
    leaving = true;
    wanted = false;
    if (entry) { entry = false; pending = true; history.back(); }
    clearTimeout(wheelRest);
    pointers.clear();
    held(false);
    hush();
    root.classList.add('leaning-out');
    var fades = [];
    var fade = function (part, frames) { fades.push(part.animate(frames, { duration: 520, fill: 'forwards' })); };
    var done = function () {
      [book, leaves].forEach(function (part) { part.style.transform = part.style.willChange = ''; });
      table.style.removeProperty('--far');
      added.splice(0).forEach(function (part) { part.remove(); });
      layer.hidden = true;
      fades.forEach(function (animation) { animation.cancel(); });
      root.classList.remove('leaning', 'leaning-out');
      var from = media, then = after;
      media = null;
      leaving = false;
      from.focus({ preventScroll: true });
      if (then) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: then, bubbles: true, cancelable: true }));
    };
    if (instantly === true || calm()) { stop(); done(); return true; }
    fade(shade, [{ opacity: 1 }, { opacity: 0 }]);
    fade(back, [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }]);
    added.forEach(function (part) { if (part.className === 'lustre') fade(part, [{}, { opacity: 0 }]); });
    fly({ x: home.x, y: home.y, s: 1 }, 'out', 640, done);
    return true;
  };

  var held = function (on) {
    layer.classList.toggle('is-held', on);
    [book, leaves].forEach(function (part) { part.style.willChange = on ? 'transform' : ''; });
  };
  // Closer or further about a point on screen.
  var toward = function (from, scale, px, py) {
    var ax = from.x + (px - home.x) / from.s, ay = from.y + (py - home.y) / from.s;
    return { x: ax - (px - home.x) / scale, y: ay - (py - home.y) / scale, s: scale };
  };
  var settle = function (at, time) {
    held(false);
    var to = within(at);
    if (Math.abs(to.x - eye.x) + Math.abs(to.y - eye.y) + Math.abs(to.s - eye.s) * 100 < 0.5) { set(to); return; }
    fly(to, 'settle', time || 420);
  };

  var pointers = new Map();
  var start = null;
  var begin = function () {
    var at = Array.from(pointers.values());
    start = { eye: eye, at: at.map(function (p) { return { x: p.x, y: p.y }; }), pinch: at.length > 1 };
    if (start.pinch) start.gap = Math.hypot(at[0].x - at[1].x, at[0].y - at[1].y) || 1;
  };
  layer.addEventListener('pointerdown', function (event) {
    if (leaving || event.button || event.target === back) return;
    event.preventDefault();
    try { layer.setPointerCapture(event.pointerId); } catch (error) { /* a played tap has no real pointer */ }
    if (!pointers.size) { layer.travel = 0; layer.many = false; layer.track = []; layer.moving = !!flight; }
    if (pointers.size > 1) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1) { layer.many = true; stop(); }
    begin();
  });
  layer.addEventListener('pointermove', function (event) {
    var point = pointers.get(event.pointerId);
    if (!point || leaving) return;
    point.x = event.clientX;
    point.y = event.clientY;
    if (start.pinch) {
      var at = Array.from(pointers.values());
      var gap = Math.hypot(at[0].x - at[1].x, at[0].y - at[1].y);
      var midX = (start.at[0].x + start.at[1].x) / 2, midY = (start.at[0].y + start.at[1].y) / 2;
      var next = toward(start.eye, clamp(start.eye.s * gap / start.gap, 1, CLOSEST * 1.1), midX, midY);
      next.x -= ((at[0].x + at[1].x) / 2 - midX) / next.s;
      next.y -= ((at[0].y + at[1].y) / 2 - midY) / next.s;
      held(true);
      hush();
      set(next);
      return;
    }
    var dx = point.x - start.at[0].x, dy = point.y - start.at[0].y;
    layer.travel = Math.max(layer.travel, Math.hypot(dx, dy));
    if (layer.travel < 8 && !layer.many) return;
    if (flight) { stop(); begin(); return; }
    held(true);
    hush();
    var want = { x: start.eye.x - dx / eye.s, y: start.eye.y - dy / eye.s, s: eye.s };
    var free = within(want);
    // Past the book the pull gets heavier.
    set({ x: free.x + (want.x - free.x) * 0.3, y: free.y + (want.y - free.y) * 0.3, s: eye.s });
    layer.track.push([performance.now(), point.x, point.y]);
    if (layer.track.length > 6) layer.track.shift();
  });
  var lift = function (event) {
    if (!pointers.delete(event.pointerId) || leaving) return;
    if (pointers.size) { begin(); return; }
    if (layer.many) {
      if (eye.s < 1.2) { held(false); leave(); } else { sharpen(eye.s); settle({ x: eye.x, y: eye.y, s: Math.min(eye.s, CLOSEST) }, 260); }
      return;
    }
    if (layer.travel >= 8 || event.type === 'pointercancel') {
      var first = layer.track[0], last = layer.track[layer.track.length - 1];
      var time = first && last ? last[0] - first[0] : 0;
      var glide = time > 0 && performance.now() - last[0] < 60 ? 190 / time / eye.s : 0;
      settle({ x: eye.x - (glide ? (last[1] - first[1]) * glide : 0), y: eye.y - (glide ? (last[2] - first[2]) * glide : 0), s: eye.s }, glide ? 620 : 300);
      return;
    }
    if (Date.now() - layer.opened > 350) leave(); // the second tap of a double tap is not a change of mind
  };
  layer.addEventListener('pointerup', lift);
  layer.addEventListener('pointercancel', lift);
  var wheelRest = 0;
  layer.addEventListener('wheel', function (event) {
    event.preventDefault();
    if (leaving || Date.now() - layer.opened < 500) return;
    stop();
    hush();
    var next = eye.s * Math.exp(-event.deltaY * (event.deltaMode ? 0.04 : 0.0016));
    if (next < 1.12) { leave(); return; }
    held(true);
    set(within(toward(eye, Math.min(next, CLOSEST), event.clientX, event.clientY)));
    clearTimeout(wheelRest);
    wheelRest = setTimeout(function () { if (media && !leaving) { held(false); sharpen(eye.s); } }, 160);
  }, { passive: false });
  back.addEventListener('click', function () { leave(); });
  document.addEventListener('keydown', function (event) {
    if (!media || event.altKey || event.ctrlKey || event.metaKey) return;
    var key = event.key;
    if (key === 'Tab') { event.preventDefault(); back.focus(); return; }
    if (/^(Home|End|Page)/.test(key)) { event.preventDefault(); return; }
    if (key === 'Escape' || key === 'Enter' || key === ' ') { event.preventDefault(); event.stopPropagation(); leave(); return; }
    // Turning the page takes a hand, so lean back first.
    if (key === 'ArrowLeft' || key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); if (!leaving) { after = key; leave(); } return; }
    if (key === 'ArrowUp' || key === 'ArrowDown') { event.preventDefault(); stop(); settle({ x: eye.x, y: eye.y + (key === 'ArrowUp' ? -90 : 90) / eye.s, s: eye.s }); return; }
    if (key === '+' || key === '=' || key === '-') {
      event.preventDefault();
      stop();
      var next = eye.s * (key === '-' ? 0.72 : 1.35);
      if (next < 1.12) { leave(); return; }
      next = Math.min(next, CLOSEST);
      sharpen(next);
      settle({ x: eye.x, y: eye.y, s: next });
    }
  }, true);
  // A phone's address bar coming or going is no reason to move; a turned screen lays the book out again underneath.
  window.addEventListener('resize', function () {
    if (media && (root.clientWidth !== wide || Math.abs(window.innerHeight - high) > 130)) { leaving = false; leave(true); }
  });

  return { open: open, close: leave, shows: function () { return opens; } };
};
