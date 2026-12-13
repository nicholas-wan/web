(function () {
  'use strict';

  var timeline = document.querySelector('[data-personal-timeline]');
  if (!timeline) return;

  var years = timeline.querySelector('[data-timeline-years]');
  /* Only the rail fill reads --timeline-progress; setting it on the years
     container invalidated every card's style on each scroll frame. */
  var progressFill = timeline.querySelector('[data-timeline-progress]');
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

  timeline.classList.add('is-enhanced');

  /* Focus and dimming change only opacity, transform, border and shadow. Cards
     never change size with scroll position (9 Nov 2026): the old fold/unfold
     moved the page under the card being read on 40% of desktop frames, and
     the FLIP handoffs, scroll pinning and velocity gates built to hide that
     could not. Nothing here writes scroll or changes layout. */
  function updateTimelineProgress() {
    scrollFrame = null;
    if (!years) return;

    var scrollY = window.scrollY;
    if (scrollY !== lastScrollY) scrollDirection = scrollY < lastScrollY ? -1 : 1;
    lastScrollY = scrollY;

    var viewport = window.innerHeight;
    var bounds = years.getBoundingClientRect();
    var readingLine = viewport * 0.94;
    var progress = (viewport * 0.62 - bounds.top) / Math.max(bounds.height, 1);
    progress = Math.max(0, Math.min(1, progress));
    if (progressFill) progressFill.style.setProperty('--timeline-progress', progress.toFixed(4));

    /* A lower reading line promotes the next card early while moving down. On
       reverse scroll, shift the line upward so the previous card takes focus
       without waiting until it reaches the middle of the viewport. */
    var readingFocusFactor = singleRail.matches
      ? (scrollDirection < 0 ? 0.44 : 0.5)
      : (scrollDirection < 0 ? 0.54 : 0.62);
    var readingFocus = viewport * readingFocusFactor;
    var dimAbove = viewport * 0.48;
    var undimBelow = viewport * 0.58;
    var eventBounds = [];
    var distances = [];
    var focusEvent = null;
    var focusDistance = Infinity;

    events.forEach(function (event, index) {
      var rect = event.getBoundingClientRect();
      eventBounds[index] = rect;
      distances[index] = Infinity;

      var eventRevealPoint = rect.top + Math.min(rect.height * 0.12, 32);
      var reached = eventRevealPoint <= readingLine;
      event.classList.toggle('is-past', rect.top + rect.height / 2 <= viewport * 0.62);

      /* The reveal is an entrance, not a state. Re-deriving it from position
         every frame meant scrolling up ran the entrance backwards: each card
         crossing back under the reading line faded to nothing and slid out
         through its 1.5rem offset, so an upward read dismantled the timeline
         card by card. The rail dot above still tracks position both ways.
         It starts as soon as any of the card is on screen: waiting for the
         reading line left cards blank or faint along the bottom edge. */
      if (reducedMotion.matches || reached || rect.top < viewport) event.classList.add('is-visible');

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

    /* At either end of the page the reading line cannot reach the first or
       last cards, so they would stay dimmed while parked in view. */
    var atEnd = scrollY + viewport >= document.documentElement.scrollHeight - 2;
    var atEdge = atEnd || scrollY <= 2;

    /* Phones dim every card but the one being read. Desktop dims only cards
       already read, with a band between the two lines so a card resting on
       the boundary does not flicker. */
    events.forEach(function (event, index) {
      var dimmed;

      if (singleRail.matches) {
        dimmed = event !== focusEvent;
      } else {
        dimmed = event.classList.contains('is-dimmed');
        if (eventBounds[index].bottom < dimAbove) dimmed = true;
        else if (eventBounds[index].bottom > undimBelow) dimmed = false;
        if (event === focusEvent) dimmed = false;
      }
      if (atEdge && eventBounds[index].top < viewport && eventBounds[index].bottom > 0) dimmed = false;

      event.classList.toggle('is-focus', event === focusEvent);
      event.classList.toggle('is-dimmed', dimmed && !reducedMotion.matches);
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
  window.addEventListener('resize', requestProgressUpdate);
  singleRail.addEventListener('change', requestProgressUpdate);
  reducedMotion.addEventListener('change', requestProgressUpdate);
  window.addEventListener('load', function () {
    pageLoaded = true;
    requestProgressUpdate();
  });

  updateTimelineProgress();
}());
