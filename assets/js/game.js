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
    initLinkIcons();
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

  // One pass each time the phone links come into view. Leave the links
  // themselves at rest, so a tap always lands on the same target.
  function initLinkIcons() {
    const links = document.querySelector('.homepage-links');
    if (!links || !links.animate || !window.IntersectionObserver) return;
    const enabled = matchMedia('(max-width: 736px) and (prefers-reduced-motion: no-preference)');
    let tracks = [], visible = 0;
    function update() {
      if (!enabled.matches || !visible) {
        tracks.forEach(track => track.cancel());
        tracks = [];
        return;
      }
      if (tracks.length || visible < .9 || document.hidden) return;
      function move(name, step, frames) {
        const part = links.querySelector('.mark-' + name);
        if (!part) return;
        frames.easing = 'ease-in-out';
        tracks.push(part.animate(frames, {
          delay: 350 + step * 1850, duration: 1500
        }));
      }
      move('hairs', 0, {
        opacity: [0, 1, 1, 0],
        strokeDasharray: ['0 5.5', '5.5 0', '5.5 0', '0 5.5'],
        strokeDashoffset: [-2.75, 0, 0, -2.75]
      });
      move('ring', 0, { transform: ['none', 'scale(1.06)', 'scale(.96)', 'none'] });
      move('core', 0, { transform: ['none', 'scale(.74)', 'scale(.74)', 'none'] });
      move('left', 1, { transform: ['none', 'translateX(-2px)', 'translateX(-2px)', 'none'] });
      move('right', 1, { transform: ['none', 'translateX(2px)', 'translateX(2px)', 'none'] });
      move('slash', 1, { strokeDashoffset: [0, 0, .9, 0, 0] });
      move('heart', 2, { transform: ['none', 'scale(1.16)', 'scale(1.02)', 'scale(1.1)', 'none'] });
    }
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio;
      update();
    }, { threshold: [0, .9] }).observe(links);
    enabled.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
  }

  /* Animate the portrait and bio from their positions in the viewport. */
  function initIntroSwipe() {
    var section = document.querySelector('.intro-swipe');
    if (!section) { return; }
    if (reduce) { section.classList.add('is-static'); return; }
    var photo = section.querySelector('.intro-swipe__photo');
    // Use the untransformed portrait box as the reference. The album inside
    // it can move without changing the next frame's progress.
    function ease(value) {
      var t = Math.max(0, Math.min(1, value));
      return t * t * (3 - 2 * t);
    }
    function read() {
      var phone = window.innerWidth <= 736;
      var bounds = photo.getBoundingClientRect();
      if (!bounds.height) return;
      var travel = (window.innerHeight - bounds.top) / bounds.height;
      // Settle before the controls reach the viewport. A slow scroll, a
      // fling and a reversal all produce the same pose at the same height.
      var photoProgress = ease(travel / .86);
      var textProgress = phone ? ease((travel - .65) / .38)
                               : ease((travel - .06) / .76);
      return function () {
        section.style.setProperty('--p', textProgress.toFixed(4));
        section.style.setProperty('--photo-p', photoProgress.toFixed(4));
      };
    }
    addFrameJob(read);
    if ('ResizeObserver' in window) new ResizeObserver(queueFrame).observe(photo);
    read()();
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
    var caption = controls.querySelector('.album-caption');
    var position = document.createElement('span');
    position.className = 'album-position';
    position.setAttribute('aria-hidden', 'true');
    pictures.forEach(function () { position.appendChild(document.createElement('i')); });
    caption.after(position);
    var current = 0, turning = null, start = null, drag = null;
    function present(index) {
      current = index;
      var photo = pictures[index];
      pictures.forEach(function (p, i) {
        position.children[i].classList.toggle('is-active', i === index);
        p.classList.toggle('is-current', p === photo);
        p.setAttribute('aria-hidden', String(p !== photo));
      });
      controls.querySelector('small').textContent = 'Photo ' + (index + 1) + ' of ' + pictures.length + '. ';
      caption.textContent = photo.dataset.caption;
      caption.parentElement.href = photo.dataset.journal;
    }

    // Fade one layer over an opaque base. The incoming picture always
    // sits on top, so both directions use the same progress and easing.
    var TURN = 380, HURRY = 1.6;
    function startTurn(step, index, dragged) {
      var under = pictures[current];
      under.classList.add('is-under');
      var fade = pictures[index].animate({ opacity: [0, 1], zIndex: [2, 2] }, {
        duration: TURN, fill: 'both', easing: dragged ? 'linear' : 'cubic-bezier(.4, 0, .35, 1)'
      });
      var turn = {
        step: step,
        index: index,
        seek: function (part) {
          turn.part = part;
          fade.pause();
          fade.currentTime = part * TURN;
        },
        settle: function (keep) {
          var from = turn.part, to = keep ? 1 : 0;
          var duration = 80 + 200 * Math.abs(to - from);
          fade.effect.setKeyframes({ opacity: [from, to], zIndex: [2, 2] });
          fade.effect.updateTiming({ duration: duration, easing: 'cubic-bezier(.2, .65, .3, 1)' });
          fade.currentTime = 0;
          turn.run(1);
        },
        run: function (rate) {
          fade.playbackRate = rate;
          fade.play();
        },
        clear: function () {
          fade.onfinish = null;
          fade.cancel();
          under.classList.remove('is-under');
          frame.classList.remove('is-turning');
          turning = null;
        },
        end: function () {
          turn.clear();
          advance();
        }
      };
      fade.onfinish = turn.end;
      frame.classList.add('is-turning');
      turning = turn;
      return turn;
    }
    function showCaption() {
      caption.animate({ opacity: [0, 1] },
        { duration: 175, delay: 90, fill: 'backwards', easing: 'ease-out' });
    }

    /* Presses queue up: the running turn hurries along and the next follows,
       so quick presses never cut a photo off. */
    var waiting = 0, choosing = false;
    function move(step) {
      if (drag) return;
      var most = pictures.length - 1;
      waiting = Math.max(-most, Math.min(most, waiting + step));
      if (turning) turning.run(HURRY);
      else advance();
    }
    async function advance() {
      if (choosing || turning || drag || !waiting) return;
      choosing = true;
      var step = waiting > 0 ? 1 : -1;
      var index = current;
      // Pass over a photo that failed to load.
      for (var n = 1; n < pictures.length && index === current; n++) {
        var next = (current + step * n + pictures.length * n) % pictures.length;
        try { await pictures[next].decode(); } catch (error) {}
        if (pictures[next].naturalWidth) index = next;
      }
      choosing = false;
      // A swipe may have taken over while the photo decoded.
      if (turning || drag) return;
      if (Math.sign(waiting) !== step) return advance();
      waiting -= step;
      if (index === current) { waiting = 0; return; }
      if (reduce || !frame.animate) {
        present(index);
        advance();
        return;
      }
      var turn = startTurn(step, index, false);
      turn.run(waiting ? HURRY : 1);
      present(index);
      showCaption();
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
    // pointer when it takes over a vertical gesture. Once a swipe is clearly
    // sideways the dissolve follows the finger.
    function dropDrag(keep) {
      var turn = drag;
      drag = null;
      if (keep) {
        present(turn.index);
        showCaption();
      }
      turn.settle(keep);
    }
    // A short, deliberate flick can advance a photo. A slow drag must
    // cover more ground, and pulling back towards the origin cancels it.
    var suppressClick = false;
    frame.addEventListener('dragstart', function (event) { event.preventDefault(); });
    frame.addEventListener('click', function (event) {
      if (suppressClick && !event.target.closest('button')) event.stopPropagation();
    });
    frame.addEventListener('pointerdown', function (event) {
      if (drag) dropDrag(false);
      start = null;
      suppressClick = false;
      if (!event.isPrimary || event.button !== 0 || event.target.closest('a, button')) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY,
        at: event.timeStamp, width: frame.offsetWidth, farthest: 0 };
      frame.setPointerCapture(event.pointerId);
    });
    frame.addEventListener('pointermove', function (event) {
      if (!start || event.pointerId !== start.id) return;
      var dx = event.clientX - start.x;
      var distance = Math.abs(dx);
      var vertical = Math.abs(event.clientY - start.y);
      if (!start.locked) {
        if (Math.max(distance, vertical) < 9) return;
        suppressClick = true;
        if (distance < vertical * 1.35) { start = null; return; }
        start.locked = true;
      }
      start.farthest = Math.max(start.farthest, distance);
      if (reduce) return;
      var step = dx < 0 ? 1 : -1;
      if (drag && drag.step !== step) {
        drag.clear();
        drag = null;
      }
      if (!drag) {
        if (distance < 9 || turning) return;
        var index = (current + step + pictures.length) % pictures.length;
        if (!pictures[index].naturalWidth || !pictures[index].animate) return;
        waiting = 0;
        drag = startTurn(step, index, true);
      }
      drag.seek(Math.min(1, Math.max(0, (distance - 9) / (start.width * .54))));
    });
    frame.addEventListener('pointercancel', function () {
      start = null;
      if (drag) dropDrag(false);
    });
    frame.addEventListener('pointerup', function (event) {
      if (!start || event.pointerId !== start.id) return;
      var dx = event.clientX - start.x, distance = Math.abs(dx);
      var flick = distance >= 26 && distance >= start.farthest - 6 &&
        distance > (event.timeStamp - start.at) * .45;
      var swiped = (start.locked || distance > Math.abs(event.clientY - start.y) * 1.35) &&
        (distance >= Math.max(40, start.width * .18) || flick);
      start = null;
      if (swiped) suppressClick = true;
      if (drag && swiped && dx * drag.step > 0) {
        drag.clear();
        drag = null;
      }
      if (drag) dropDrag(swiped);
      else if (swiped) move(dx < 0 ? 1 : -1);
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
