(function () {
  'use strict';

  var timeline = document.querySelector('[data-personal-timeline]');
  if (!timeline) return;

  var years = timeline.querySelector('[data-timeline-years]');
  var events = Array.prototype.slice.call(timeline.querySelectorAll('[data-timeline-event]'));
  var galleryEvents = events.filter(function (event) {
    return event.querySelector('.personal-event-card__image--slideshow');
  });
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Chromium drops a list's change event if the list is read after the
  // setting flips and before the event is sent, as the scroll code does on
  // every frame. Listen on a second list that nothing else reads.
  var motionChange = window.matchMedia('(prefers-reduced-motion: reduce)');
  var singleRail = window.matchMedia('(max-width: 980px)');
  var scrollFrame = null;
  var pageLoaded = document.readyState === 'complete';
  var focusedEvent = null;
  var scrollDirection = 1;
  var lastScrollY = window.scrollY;

  // Keep only the cover and the next frame ready on touch. Preserve all
  // animation delays by leaving later images in their original slots.
  var touch = window.matchMedia('(hover: none)');
  var waiting = new WeakMap();
  function loadFrame(image) {
    var source = waiting.get(image);
    if (!source) return;
    waiting.delete(image);
    if (source.set) image.srcset = source.set;
    image.src = source.src;
    image.loading = 'eager';
    image.style.visibility = '';
  }
  function warmGallery(event) {
    // Desktop reveals all lazy frames together on hover or keyboard focus.
    if (!touch.matches || !event || event.dataset.galleryWarm === 'true') return;
    event.dataset.galleryWarm = 'true';
    event.querySelectorAll('.personal-event-card__image--slideshow img').forEach(function (image, index) {
      if (!index) image.fetchPriority = 'high';
      if (index >= 2) image.fetchPriority = 'low';
      if (index < 2 || image.complete) {
        image.loading = 'eager';
        return;
      }
      waiting.set(image, {src: image.getAttribute('src'), set: image.getAttribute('srcset')});
      image.style.visibility = 'hidden';
      image.removeAttribute('srcset');
      image.removeAttribute('src');
    });
  }

  // Each frame starts at opacity zero. Hold the outgoing photo there until
  // the next one is ready, then prepare one more if the reader stayed.
  timeline.addEventListener('animationstart', function (startEvent) {
    var image = startEvent.target;
    if (reducedMotion.matches || image.tagName !== 'IMG' || !image.previousElementSibling) return;
    var slideshow = image.closest('.personal-event-card__image--slideshow');
    if (!slideshow) return;
    loadFrame(image);
    var resume = function () {
      image.removeEventListener('load', resume);
      image.removeEventListener('error', resume);
      if (!image.naturalWidth) {
        // Keep the cover instead of repeatedly fading to a broken photo.
        slideshow.querySelectorAll('img').forEach(function (frame) { frame.style.animationName = 'none'; });
      } else if (!reducedMotion.matches && (!touch.matches || slideshow.closest('.is-gallery-active'))) {
        loadFrame(image.nextElementSibling);
      }
      slideshow.classList.remove('is-awaiting-frame');
    };
    if (image.complete) return resume();
    slideshow.classList.add('is-awaiting-frame');
    image.fetchPriority = 'high';
    image.addEventListener('load', resume);
    image.addEventListener('error', resume);
  });

  // Each sketch draws itself once as the reader reaches it, pencil first and
  // wash after. An inline copy of the SVG is drawn in the image's box and
  // stays, so nothing shifts at the end. The image is the fallback for reduced
  // motion, a failed request, or a sketch the reader has already passed.
  var DRAW_MS = 1800;
  var PENCIL_END = 0.74;
  var WASH_START = 0.34;
  var probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  var NUMBER = '([-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:e[-+]?\\d+)?)';
  var RELATIVE_MOVE = new RegExp('^m\\s*' + NUMBER + '[\\s,]*' + NUMBER + '[\\s,]*([\\s\\S]*)$', 'i');

  // One path often holds many pen strokes. Split it at each move so they can
  // follow one another; a relative move needs the last pen position.
  function penStrokes(d) {
    var last = null;
    return d.trim().split(/(?=[Mm])/).map(function (part) {
      if (part[0] === 'm' && last) {
        var move = RELATIVE_MOVE.exec(part);
        probe.setAttribute('d', last);
        var end = probe.getPointAtLength(probe.getTotalLength());
        part = 'M' + (end.x + Number(move[1])) + ' ' + (end.y + Number(move[2])) +
          (/^[-+.\d]/.test(move[3]) ? 'l' : '') + move[3];
      }
      last = part;
      return part;
    });
  }

  function isDark(colour) {
    var hex = /^#([0-9a-f]{6})$/i.exec(colour);
    if (!hex) return true;
    var n = parseInt(hex[1], 16);
    return (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 < 105;
  }

  // Long contours take longer, short marks flick in and neighbours overlap.
  function scheduleMarks(marks, from, to) {
    var total = marks.reduce(function (sum, mark) { return sum + mark.weight; }, 0);
    var before = 0;
    marks.forEach(function (mark) {
      mark.time = Math.min((to - from) * 0.4, 0.05 + mark.weight * 0.011);
      mark.start = from + (to - from - mark.time) * (before / total);
      before += mark.weight;
    });
  }

  function layOutSketch(art, text) {
    var svg = document.importNode(new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, true);
    svg.setAttribute('class', 'memory-art__drawing');
    art.appendChild(svg);
    var scaleOf = function (shape) {
      var m = shape.getScreenCTM();
      return m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) : 1;
    };
    var pageScale = scaleOf(svg);
    var pencil = [];
    var wash = [];
    // Measure every shape before changing any: each change would make the
    // next measurement lay the page out again (three times slower on phones).
    var shapes = Array.from(svg.querySelectorAll('path, circle'));
    var scales = shapes.map(function (shape) { return scaleOf(shape) / pageScale; });
    shapes.forEach(function (shape, index) {
      var stroke = shape.getAttribute('stroke');
      if (!stroke || shape.tagName !== 'path') {
        wash.push({ node: shape, opacity: Number(shape.getAttribute('opacity') || 1), weight: 9 });
        return;
      }
      // Opacity moves to a group, so split strokes still blend as one path.
      var scale = scales[index];
      var group = document.createElementNS(svg.namespaceURI, 'g');
      ['opacity', 'transform'].forEach(function (name) {
        if (shape.hasAttribute(name)) group.setAttribute(name, shape.getAttribute(name));
        shape.removeAttribute(name);
      });
      var marks = Number(shape.getAttribute('stroke-width') || 1) * scale <= 2.6 && isDark(stroke) ? pencil : wash;
      penStrokes(shape.getAttribute('d')).forEach(function (d) {
        var line = shape.cloneNode(false);
        line.setAttribute('d', d);
        group.appendChild(line);
        var length = line.getTotalLength();
        marks.push({ node: line, length: length, weight: 2 + Math.sqrt(length * scale) });
      });
      shape.replaceWith(group);
    });
    scheduleMarks(pencil, 0, PENCIL_END);
    scheduleMarks(wash, WASH_START, 1);
    var all = pencil.concat(wash);
    all.forEach(function (mark) { mark.node.style.display = 'none'; });
    return all;
  }

  function paintMark(mark, t) {
    var p = Math.min(1, (t - mark.start) / mark.time);
    if (p <= 0) return true;
    var style = mark.node.style;
    style.display = '';
    if (mark.opacity) {
      style.opacity = mark.opacity * p;
    } else {
      // The extra gap keeps a round cap from showing ahead of the pen.
      style.strokeDasharray = p < 1 ? mark.length + ' ' + (mark.length + 60) : '';
      style.strokeDashoffset = p < 1 ? mark.length * (1 - p) * (1 - p * 0.35) : '';
    }
    return p < 1;
  }

  function showSketchImage(art) {
    art.classList.remove('to-draw', 'awaiting-art');
    var drawing = art.querySelector('.memory-art__drawing');
    if (drawing) drawing.remove();
  }

  function prepareSketch(art) {
    if (!art.sketch) {
      art.sketch = fetch(art.querySelector('img').getAttribute('src')).then(function (response) {
        if (!response.ok) throw new Error('Sketch ' + response.status);
        return response.text();
      }).then(function (text) {
        return art.classList.contains('to-draw') ? layOutSketch(art, text) : [];
      });
      art.sketch.catch(function () { showSketchImage(art); });
    }
    return art.sketch;
  }

  function drawSketch(art) {
    prepareSketch(art).then(function (marks) {
      // Count at most 50ms a frame, so a hidden tab or a slow frame pauses
      // the pen instead of jumping to the finished sketch.
      var elapsed = 0;
      var last = null;
      requestAnimationFrame(function step(now) {
        if (last !== null) elapsed += Math.min(50, now - last);
        last = now;
        var t = elapsed / DRAW_MS;
        marks = marks.filter(function (mark) { return paintMark(mark, t); });
        if (marks.length) requestAnimationFrame(step);
      });
    }, function () {});
  }

  // Limit native lazy loading, which can reach several screens ahead.
  // main.js already handles narrow-screen photo covers. The eager cats
  // photograph never enters either observer.
  if ('IntersectionObserver' in window) {
    var sketches = reducedMotion.matches ? [] : Array.from(timeline.querySelectorAll('.memory-art'));
    var artObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        artObserver.unobserve(entry.target);
        if (entry.target.classList.contains('to-draw')) prepareSketch(entry.target);
        else entry.target.classList.remove('awaiting-art');
      });
    }, { rootMargin: '560px 0px' });
    var deferred = '.memory-art img[loading="lazy"]';
    if (!singleRail.matches) deferred += ', .personal-event-card__image > img:first-child[loading="lazy"]';
    timeline.querySelectorAll(deferred).forEach(function (img) {
      img.parentElement.classList.add('awaiting-art');
      artObserver.observe(img.parentElement);
    });

    function settleSketch(art, passed) {
      if (art.settled) return;
      art.settled = true;
      drawObserver.unobserve(art);
      edgeObserver.unobserve(art);
      if (passed) showSketchImage(art);
      else drawSketch(art);
    }
    // Wait until the whole sketch sits above the bottom quarter of the
    // screen, where the reader is looking, rather than at the very edge.
    var drawObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var passed = !entry.isIntersecting && entry.boundingClientRect.bottom < 0;
        if (passed || entry.intersectionRatio >= 0.95) settleSketch(entry.target, passed);
      });
    }, { rootMargin: '0px 0px -25% 0px', threshold: [0, 0.95] });
    // The opening sketch, and one too near the end of the page ever to leave
    // the bottom quarter (tall or zoomed-out screens), draw once whole on screen.
    var edgeObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.intersectionRatio < 0.95) return;
        var box = entry.boundingClientRect;
        var lowest = document.documentElement.scrollHeight - window.innerHeight * 0.25;
        if (entry.target === sketches[0] || box.bottom - box.height * 0.05 + window.scrollY > lowest) {
          settleSketch(entry.target, false);
        }
      });
    }, { threshold: 0.95 });
    sketches.forEach(function (art) {
      art.classList.add('to-draw');
      drawObserver.observe(art);
      edgeObserver.observe(art);
    });
    motionChange.addEventListener('change', function (event) {
      if (!event.matches) return;
      drawObserver.disconnect();
      edgeObserver.disconnect();
      sketches.forEach(showSketchImage);
    });
  }

  // One colour per year. Measure the group centres only when the layout
  // changes. Fading the fixed layers avoids repainting every card on scroll.
  var layers = document.querySelectorAll('.paper-light i');
  var stops = [];
  var opacity = Array.from(layers, function () { return 0; });
  var paperFrame = null;
  var previousTime = 0;

  function measurePaper() {
    var height = window.innerHeight;
    var span = Math.max(1, document.documentElement.scrollHeight - height);
    var top = window.scrollY;
    stops = Array.from(years.querySelectorAll('.personal-timeline-year__events'), function (group, i) {
      if (i === 0) return 0;
      if (i === layers.length) return span;
      var rect = group.getBoundingClientRect();
      return top + rect.top + rect.height / 2 - height * 0.52;
    });
    if (paperFrame !== null) cancelAnimationFrame(paperFrame);
    paperFrame = null;
    previousTime = 0;
    if (!reducedMotion.matches) paintPaper(performance.now(), true);
    requestProgressUpdate();
  }

  function paintPaper(now, snap) {
    paperFrame = null;
    if (reducedMotion.matches) return;
    var elapsed = previousTime ? Math.min(32, now - previousTime) : 16.67;
    var rate = snap ? 1 : 1 - Math.exp(-elapsed / 105);
    var y = window.scrollY;
    var moving = false;
    layers.forEach(function (layer, i) {
      var progress = (y - stops[i]) / Math.max(1, stops[i + 1] - stops[i]);
      var t = Math.max(0, Math.min(1, progress));
      var goal = t * t * (3 - 2 * t);
      if (goal === opacity[i]) return;
      var next = opacity[i] + (goal - opacity[i]) * rate;
      opacity[i] = Math.abs(goal - next) < 0.0015 ? goal : next;
      layer.style.opacity = opacity[i].toFixed(4);
      if (opacity[i] !== goal) moving = true;
    });
    previousTime = moving ? now : 0;
    if (moving) paperFrame = requestAnimationFrame(paintPaper);
  }

  function updateTimelineProgress() {
    scrollFrame = null;
    var scrollY = window.scrollY;
    if (scrollY !== lastScrollY) scrollDirection = scrollY < lastScrollY ? -1 : 1;
    lastScrollY = scrollY;

    var viewport = window.innerHeight;
    if (!reducedMotion.matches && paperFrame === null) paintPaper(performance.now());

    /* A lower reading line promotes the next card early while moving down. On
       reverse scroll, shift the line upward so the previous card takes focus
       without waiting until it reaches the middle of the viewport. */
    var readingFocusFactor = singleRail.matches
      ? (scrollDirection < 0 ? 0.44 : 0.5)
      : (scrollDirection < 0 ? 0.54 : 0.62);
    var readingFocus = viewport * readingFocusFactor;
    var distances = [];
    var focusEvent = null;
    var focusDistance = Infinity;

    events.forEach(function (event, index) {
      var rect = event.getBoundingClientRect();
      distances[index] = Infinity;

      event.classList.toggle('is-past', rect.top + rect.height / 2 <= viewport * 0.62);
      if (reducedMotion.matches || rect.bottom <= 0 || rect.top >= viewport) return;
      distances[index] = Math.abs((rect.top + rect.bottom) / 2 - readingFocus);
      if (distances[index] < focusDistance) {
        focusDistance = distances[index];
        focusEvent = event;
      }
    });

    /* Keep the current card until its successor is clearly nearer, so focus
       does not flicker between two cards near the reading line. */
    var heldIndex = events.indexOf(focusedEvent);
    var focusMargin = scrollDirection < 0 ? 16 : 48;
    if (heldIndex !== -1 && distances[heldIndex] !== Infinity &&
        focusEvent !== focusedEvent && focusDistance > distances[heldIndex] - focusMargin) {
      focusEvent = focusedEvent;
    }
    focusedEvent = focusEvent;

    events.forEach(function (event) {
      event.classList.toggle('is-focus', event === focusEvent);
    });

    var activeGallery = null;
    var activeGalleryDistance = Infinity;

    if (!reducedMotion.matches) {
      galleryEvents.forEach(function (event) {
        var cardBounds = event.querySelector('.personal-event-card').getBoundingClientRect();
        var isInReadingBand = cardBounds.bottom > viewport * 0.15 && cardBounds.top < viewport * 0.9;
        /* Let a sliver of the next card load just its cover. On phones wait
           until it reaches the lower third to warm the next image.
           The active gallery always warms below, including on fast jumps. */
        if (pageLoaded && cardBounds.top < viewport * (singleRail.matches ? 0.67 : 1) && cardBounds.bottom > 0) warmGallery(event);
        var distance = event === focusEvent
          ? -1
          : Math.abs((cardBounds.top + cardBounds.bottom) / 2 - readingFocus);

        if (isInReadingBand && distance < activeGalleryDistance) {
          activeGallery = event;
          activeGalleryDistance = distance;
        }
      });
    }

    galleryEvents.forEach(function (event) {
      event.classList.toggle('is-gallery-active', event === activeGallery);
    });
    warmGallery(activeGallery);
  }

  function requestProgressUpdate() {
    if (scrollFrame !== null) return;
    scrollFrame = window.requestAnimationFrame(updateTimelineProgress);
  }

  window.addEventListener('scroll', requestProgressUpdate, { passive: true });
  window.addEventListener('resize', measurePaper);
  window.addEventListener('pageshow', measurePaper);
  if ('ResizeObserver' in window) new ResizeObserver(measurePaper).observe(years);
  singleRail.addEventListener('change', requestProgressUpdate);
  motionChange.addEventListener('change', measurePaper);
  window.addEventListener('load', function () {
    pageLoaded = true;
    requestProgressUpdate();
  });

  measurePaper();
}());
