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

  // Limit native lazy loading, which can reach several screens ahead.
  // main.js already handles narrow-screen photo covers. The eager cats
  // photograph and sketch never enter either observer.
  if ('IntersectionObserver' in window) {
    var artObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove('awaiting-art');
        artObserver.unobserve(entry.target);
      });
    }, { rootMargin: '560px 0px' });
    var deferred = '.memory-art img[loading="lazy"]';
    if (!singleRail.matches) deferred += ', .personal-event-card__image > img:first-child[loading="lazy"]';
    timeline.querySelectorAll(deferred).forEach(function (img) {
      img.parentElement.classList.add('awaiting-art');
      artObserver.observe(img.parentElement);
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
  reducedMotion.addEventListener('change', measurePaper);
  window.addEventListener('load', function () {
    pageLoaded = true;
    requestProgressUpdate();
  });

  measurePaper();
}());
