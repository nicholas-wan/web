/* ==========================================================================
   Home page scroll effects, portrait album and easter egg.
   Loaded on the homepage; smaller route-specific bundles cover listings and journals.
   Everything degrades gracefully and respects prefers-reduced-motion.
   ========================================================================== */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* One frame for the homepage's scroll effects: each effect measures, then
     each writes, so no effect's write forces the next one's read to restyle
     the page. A job reads when called and returns its write, if any. */
  var frameJobs = [];
  var framePending = false;
  function runFrame() {
    framePending = false;
    var writes = frameJobs.map(function (job) { return job(); });
    writes.forEach(function (write) { if (write) { write(); } });
  }
  function queueFrame() {
    if (framePending) { return; }
    framePending = true;
    requestAnimationFrame(runFrame);
  }
  function addFrameJob(job) {
    if (!frameJobs.length) {
      window.addEventListener('scroll', queueFrame, { passive: true });
      window.addEventListener('resize', queueFrame, { passive: true });
    }
    frameJobs.push(job);
  }

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  ready(function () {
    initIntroFade();
    initIntroSwipe();
    initAlbum();
    initHeroBurst();
    initKonami();
    // The staged hero entrance has played; later views this visit start at rest.
    try { sessionStorage.setItem('heroSeen', '1'); } catch (e) {}
  });

  /* The intro fades once the main content crosses the old Scrollex handoff
     zones, and returns when scrolling up. Runs under reduced motion too. */
  function initIntroFade() {
    var intro = document.getElementById('intro');
    var main = document.getElementById('main');
    if (!intro || !main) return;
    addFrameJob(function () {
      var threshold = window.innerHeight * 0.23;
      var hidden = main.getBoundingClientRect().top <= threshold;
      return function () { intro.classList.toggle('hidden', hidden); };
    });
    queueFrame();
  }

  /* Animate the portrait and bio from their positions in the viewport. */
  function initIntroSwipe() {
    var section = document.querySelector('.intro-swipe');
    if (!section) { return; }
    if (reduce) { section.classList.add('is-static'); return; }
    var photo = section.querySelector('.intro-swipe__photo');
    var text = section.querySelector('.intro-swipe__text');
    // Desktop measures the settled photo and text. Phone offsets are CSS lengths.
    function measure() {
      if (window.innerWidth <= 736) return;
      var prev = section.style.getPropertyValue('--p');
      var prevPhoto = section.style.getPropertyValue('--photo-p');
      section.style.setProperty('--p', '1');
      section.style.setProperty('--photo-p', '1');
      var pr = photo.getBoundingClientRect();
      section.style.setProperty('--swipe-photo', ((window.innerWidth / 2) - (pr.left + pr.width / 2)).toFixed(1) + 'px');
      var tr = text.getBoundingClientRect();
      section.style.setProperty('--swipe-text', (window.innerWidth - tr.left + 32).toFixed(1) + 'px');
      if (prev) { section.style.setProperty('--p', prev); }
      else { section.style.removeProperty('--p'); }
      if (prevPhoto) { section.style.setProperty('--photo-p', prevPhoto); }
      else { section.style.removeProperty('--photo-p'); }
    }

    function read() {
      var phone = window.innerWidth <= 736;
      // Portrait tablets centre a short row. Finish as soon as the About article arrives.
      var articleTop = phone ? 0 : section.parentElement.getBoundingClientRect().top;
      var p = Math.min(1, Math.max(0, (window.innerHeight * 0.72 - articleTop) / (window.innerHeight * 0.55)));
      var textProgress = 1 - (1 - p) * (1 - p);
      /* On phones, begin the horizontal motion when the portrait itself first
         enters the bottom of the viewport. Waiting for the sticky section to
         reach the top made a visible sliver sit still for too long. */
      var photoProgress = textProgress;
      if (phone) {
        var sectionTop = section.getBoundingClientRect().top;
        var photoTop = photo.getBoundingClientRect().top;
        var settledPhotoTop = photoTop - Math.max(sectionTop, 0);
        var visibleTravel = Math.max(window.innerHeight - settledPhotoTop, 1);
        photoProgress = Math.min(1, Math.max(0, (window.innerHeight - photoTop) / visibleTravel));
        /* Bring the copy in just after the portrait starts moving. */
        textProgress = Math.max(0, Math.min(1, (photoProgress - 0.06) / 0.82));
      }
      return function () {
        section.style.setProperty('--p', textProgress.toFixed(4));
        section.style.setProperty('--photo-p', photoProgress.toFixed(4));
      };
    }
    function update() { read()(); }

    addFrameJob(read);
    /* A phone URL-bar resize changes only the height, and the phone photo's
       39svh width tracks the small viewport, which the URL bar never moves,
       so those resizes skip measure()'s forced layouts. Desktop sizes the photo
       by 62vh of a real window, so every desktop resize re-measures. read()
       takes the viewport height and always runs, in the shared next frame. */
    var measuredWidth = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth !== measuredWidth || window.innerWidth > 736) {
        measuredWidth = window.innerWidth;
        measure();
      }
    });
    if (document.readyState === 'complete') {
      measure();
    } else {
      // Image dimensions affect the rest layout; re-measure once loaded.
      window.addEventListener('load', measure);
      measure();
    }
    update();
  }

  /* ------------------------------------------------------------------ */
  /* Confetti / particle burst helper */
  /* ------------------------------------------------------------------ */
  var COLORS = ['#00e0e0', '#11807d', '#ffd166', '#ef476f', '#06d6a0', '#ffffff'];

  function burst(x, y, count, power) {
    if (reduce) { return; }
    var cv = document.createElement('canvas');
    cv.className = 'fx-canvas';
    var w = cv.width = window.innerWidth;
    var h = cv.height = window.innerHeight;
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var parts = [];
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (0.4 + Math.random()) * power;
      parts.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - power * 0.5,
        s: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: COLORS[(Math.random() * COLORS.length) | 0],
        life: 60 + (Math.random() * 40 | 0)
      });
    }
    var maxLife = 110;
    var frames = 0;
    (function anim() {
      frames++;
      ctx.clearRect(0, 0, w, h);
      var alive = false;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.vy += 0.16;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= 1;
        if (p.life > 0 && p.y < h + 30) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(Math.min(p.life / maxLife, 1), 0);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s);
          ctx.restore();
        }
      }
      if (alive && frames < 260) { requestAnimationFrame(anim); }
      else if (cv.parentNode) { cv.parentNode.removeChild(cv); }
    })();
  }

  /* ------------------------------------------------------------------ */
  /* About album and portrait click burst */
  /* ------------------------------------------------------------------ */
  function initAlbum() {
    var frame = document.querySelector('.album-frame');
    if (!frame) return;
    // Native image lazy loading reaches into About while the hero is visible.
    if (!('IntersectionObserver' in window)) return enableAlbum(frame);
    var observer = new IntersectionObserver(function (entries) {
      if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
      observer.disconnect();
      enableAlbum(frame);
    });
    observer.observe(frame);
  }

  function enableAlbum(frame) {
    var template = frame.querySelector('template');
    template.replaceWith(template.content);
    var controls = frame.querySelector('.album-controls');
    var pictures = Array.from(frame.querySelectorAll('img'));
    var current = 0, request = 0;
    function present(index) {
      var previous = pictures[current];
      current = index;
      var photo = pictures[index];
      pictures.forEach(function (p) {
        p.classList.toggle('is-previous', p === previous && p !== photo);
        p.classList.toggle('is-current', p === photo);
        p.setAttribute('aria-hidden', String(p !== photo));
      });
      controls.querySelector('small').textContent = 'Photo ' + (index + 1) + ' of ' + pictures.length + '. ';
      controls.querySelector('.album-caption').textContent = photo.dataset.caption;
    }
    async function move(step) {
      request = (request + step + pictures.length) % pictures.length;
      var index = request;
      var photo = pictures[index];
      try {
        await photo.decode();
      } catch (error) {
        if (!photo.naturalWidth) return;
      }
      if (request === index && index !== current) present(index);
    }
    controls.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (button) move(button === controls.querySelector('button') ? -1 : 1);
    });
    controls.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    });
    // Leave native scrolling and pinch zoom alone. The browser cancels a
    // pointer when it takes over a vertical gesture.
    var start;
    frame.addEventListener('pointerdown', function (event) {
      start = event.isPrimary && event.pointerType === 'touch' && !event.target.closest('button')
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    });
    frame.addEventListener('pointercancel', function () { start = null; });
    frame.addEventListener('pointerup', function (event) {
      if (!start || event.pointerId !== start.id) return;
      var dx = event.clientX - start.x;
      var dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.6)) move(dx < 0 ? 1 : -1);
    });
    present(0);
    controls.hidden = false;
  }

  function initHeroBurst() {
    var hero = document.querySelector('.intro-swipe__photo');
    if (!hero) { return; }
    hero.classList.add('is-interactive');
    hero.addEventListener('click', function (ev) {
      if (ev.target.closest('.album-controls')) return;
      burst(ev.clientX, ev.clientY, 60, 9);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Konami-code easter egg */
  /* ------------------------------------------------------------------ */
  function initKonami() {
    var seq = [38, 38, 40, 40, 37, 39, 37, 39, 66, 65];
    var pos = 0;
    document.addEventListener('keydown', function (e) {
      var key = e.keyCode || e.which;
      if (key === seq[pos]) {
        pos++;
        if (pos === seq.length) { pos = 0; unlock(); }
      } else {
        pos = (key === seq[0]) ? 1 : 0;
      }
    });
  }

  function unlock() {
    burst(window.innerWidth / 2, window.innerHeight * 0.32, 180, 13);
    toast('🏆 Achievement Unlocked — you found the secret!');
  }

  /* Toast queue: chapter-complete and achievement toasts can fire in the
     same instant, so show them one after another instead of clobbering. */
  var toastQueue = [];
  var toastActive = false;
  function toast(msg) {
    toastQueue.push(msg);
    if (!toastActive) { nextToast(); }
  }
  function nextToast() {
    if (!toastQueue.length) { toastActive = false; return; }
    toastActive = true;
    var t = document.createElement('div');
    t.className = 'game-toast';
    t.setAttribute('role', 'status');
    var msg = toastQueue.shift();
    document.body.appendChild(t);
    setTimeout(function () { t.textContent = msg; t.classList.add('is-visible'); }, 20);
    setTimeout(function () {
      t.classList.remove('is-visible');
      setTimeout(function () {
        if (t.parentNode) { t.parentNode.removeChild(t); }
        nextToast();
      }, 400);
    }, 3200);
  }
})();
