(function () {
  var clips = Array.from(document.querySelectorAll('video.journal-animation'));
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Event pages (House, Pre-wedding) fit a large source to the window too.
  var isJournal = document.body.matches('.page-travel-journal,.page-event');
  /* Phones flick through several screens a second, so they start photos and
     posters about two screens ahead; desktop keeps its margins (Nov 2026). */
  var onPhone = window.matchMedia('(max-width: 736px)').matches;
  var imageAhead = onPhone ? '1800px' : '900px';
  var posterAhead = onPhone ? '1800px' : '600px';
  /* The build renames each animation's autoplay attribute to data-autoplay,
     because the attribute makes the browser download every video at page load.
     Playback starts here instead, and only once the animation is near the
     viewport; leaving again pauses it so long journals do not keep dozens of
     offscreen loops decoding. */
  var playQuietly = function (video) {
    var playback = video.play();
    if (playback) playback.catch(function () {});
  };
  var syncAnimation = function (video) {
    if (reducedMotion.matches) {
      video.pause();
      video.currentTime = 0;
    } else if (video.__nearViewport && !document.hidden && !document.body.classList.contains('lightbox-open')) {
      playQuietly(video);
    } else {
      video.pause();
    }
  };
  var syncAnimationPreference = function () {
    clips.forEach(syncAnimation);
  };
  /* The build moves each animation's poster to data-poster: a poster
     attribute is fetched at page load even under preload="none", so a long
     journal paid for every animation's still before the visitor scrolled
     (USA/Canada: 37 posters, ~1.5 MB). Attach it only as the animation nears
     the viewport, and before the lightbox shows the same video. */
  var revealPoster = function (video) {
    if (!video.poster && video.dataset.poster) video.poster = video.dataset.poster;
  };
  /* The build writes each <source> as data-src: WebKit froze 2-3 s after
     load with 37 sources (USA & Canada). A fresh <source> resumes selection
     under preload="none"; load() makes Chromium fetch the whole clip. */
  var attachSource = function (video, playing) {
    var source = video.querySelector('source[data-src]');
    if (!source || source.getAttribute('src') || (video.__detached && !playing)) return;
    var fresh = source.cloneNode();
    fresh.setAttribute('src', source.getAttribute('data-src'));
    video.replaceChild(fresh, source);
    video.__detached = false;
  };
  /* Leaving drops a running download; only playback reattaches it. */
  var detachSource = function (video) {
    var source = video.querySelector('source[src]');
    if (!source || video.networkState !== 2 || video.readyState > 3) return;
    video.__detached = true;
    source.removeAttribute('src');
    video.load();
  };
  var warmAnimation = function (video, playing) {
    revealPoster(video);
    attachSource(video, playing);
  };
  if (clips.length) {
    // Printing shows every animation as its still, reached or not.
    addEventListener('beforeprint', function () { clips.forEach(revealPoster) })
    if ('IntersectionObserver' in window) {
      var animationWarmup = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) warmAnimation(entry.target);
        });
      }, { rootMargin: posterAhead });
      /* Play (and download) after 300ms at half visible: one pixel let a
         swipe start every clip it passed (Europe: 0.8 MB, Nov 2026). */
      var animationPlayback = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          var video = entry.target;
          clearTimeout(video.__dwell);
          if (entry.intersectionRatio >= 0.5) {
            video.__dwell = setTimeout(function () {
              warmAnimation(video, true);
              video.__nearViewport = true;
              syncAnimation(video);
            }, 300);
          } else if (!entry.isIntersecting) {
            video.__nearViewport = false;
            syncAnimation(video);
            detachSource(video);
          }
        });
      }, { threshold: [0, 0.5] });
      clips.forEach(function (video) { animationWarmup.observe(video); animationPlayback.observe(video); });
    } else {
      clips.forEach(function (video) { video.__nearViewport = true; warmAnimation(video); });
      syncAnimationPreference();
    }
    reducedMotion.addEventListener('change', syncAnimationPreference);
    document.addEventListener('visibilitychange', syncAnimationPreference);
  }

  var images = Array.from(document.querySelectorAll('#main img')).filter(function (image) {
    return !image.classList.contains('countrylogo') &&
      !image.hasAttribute('data-lightbox-ignore') &&
      // The journal banner is a hero, not a gallery photo: it should not get a
      // zoom cursor or open the lightbox. Exclude it by class, with the hero
      // container as belt-and-braces in case the class ever moves.
      !image.classList.contains('journal-banner') &&
      !image.closest('.travel-journal__hero-image, .guangzhou-journal__hero-image') &&
      !image.closest('.travel-section-nav, .travel-pagination, .site-pager');
  });
  var galleryMedia = images.concat(clips).sort(function (left, right) {
    return left.compareDocumentPosition(right) & 4 ? -1 : 1;
  });
  if (!galleryMedia.length) return;
  var journalHeadings = isJournal ? Array.from(document.querySelectorAll('#main h2[id^="trip-section-"]')) : [];
  // Both lists are in document order. Advance once through the days.
  var headingIndex = 0;
  var mediaSections = galleryMedia.map(function (media) {
    while (headingIndex < journalHeadings.length &&
      (journalHeadings[headingIndex].compareDocumentPosition(media) & 4)) headingIndex++;
    return journalHeadings[headingIndex - 1] || null;
  });

  /* Lazy loading can leave a blank tile after a quick scroll: warm photos
     ahead of the reader at low priority (behind, half a screen: both ways,
     a day jump loaded ~31 at once, the landing photo last; Nov 2026). */
  var warmImage = function (image) {
    if (image.loading !== 'lazy') return;
    // A swipe or viewer jump can reach a tile before the page observer does.
    image.parentElement.classList.remove('awaiting-photo');
    image.fetchPriority = 'low';
    image.loading = 'eager';
  };
  if ('IntersectionObserver' in window) {
    var lastY = scrollY, down = true, deferred = new Set(), recheck = null;
    var phoneAlbum = onPhone && document.body.classList.contains('page-event');
    var openingMargin = phoneAlbum ? 360 : document.body.classList.contains('page-travel-journal') ? 560 : (onPhone ? 850 : 900);
    var wanted = function (rect) {
      // Keep the opening photos ahead of the longer warmup used once scrolling.
      if (!scrollY && rect.top > innerHeight + openingMargin) return false;
      return down ? rect.bottom > -innerHeight / 2 : rect.top < innerHeight * 1.5;
    };
    var warm = function (target) {
      deferred.delete(target);
      warmImage(target.tagName === 'IMG' ? target : target.querySelector('img.content-image'));
      imageWarmup.unobserve(target);
    };
    var imageWarmup = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) deferred.delete(entry.target);
        else if (wanted(entry.boundingClientRect)) warm(entry.target);
        else deferred.add(entry.target);
      });
    }, { rootMargin: imageAhead });
    window.addEventListener('scroll', function () {
      var y = scrollY, first = !lastY;
      if (y !== lastY) down = y > lastY;
      lastY = y;
      if (recheck || !deferred.size) return;
      recheck = setTimeout(function () {
        recheck = null;
        deferred.forEach(function (image) { if (wanted(image.getBoundingClientRect())) warm(image); });
      }, first ? 0 : 150);
    }, { passive: true });
    images.forEach(function (image) {
      if (image.loading !== 'lazy') return;
      // Offscreen photos have no box until released. Their fixed-ratio
      // wrapper still intersects, so fast scrolls can warm the next row.
      var box = image.parentElement;
      if (phoneAlbum && image.closest('.brick:nth-child(n+3)')) {
        // The albums mix portrait and landscape shots. Reserve each one's
        // exact slot while the first two photos have the connection.
        box.style.setProperty('--photo-ratio', image.getAttribute('width') + ' / ' + image.getAttribute('height'));
        box.classList.add('awaiting-photo');
      }
      imageWarmup.observe(box.classList.contains('awaiting-photo') ? box : image);
    });
  }

  /* Arrowing used to stall on a photo whose tile had not loaded (no
     currentSrc, so the 250-600 KB original). Warm the tiles either side so
     their responsive file is cached. Cold journals and event pages start with
     their smallest preview; other galleries pick by width times pixels. */
  var responsiveCandidate = function (media, targetWidth) {
    var fallback = media.getAttribute('src');
    var srcset = media.getAttribute('srcset');
    if (!srcset) return fallback;
    var fit = null;
    var largest = null;
    srcset.split(',').forEach(function (entry) {
      var parts = entry.trim().split(/\s+/);
      var candidate = { url: parts[0], width: parseInt(parts[1], 10) || 0 };
      if (!largest || candidate.width > largest.width) largest = candidate;
      if (candidate.width >= targetWidth && (!fit || candidate.width < fit.width)) fit = candidate;
    });
    return (fit || largest || { url: fallback }).url;
  };
  var lightboxSource = function (media) {
    if (media.currentSrc) return media.currentSrc;
    if (isJournal) return responsiveCandidate(media, 1);
    var pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
    return responsiveCandidate(media, (media.clientWidth || 320) * pixelRatio);
  };
  var warmNeighbours = function (index) {
    [1, -1, 2, -2].forEach(function (offset) {
      var media = galleryMedia[(index + offset + galleryMedia.length) % galleryMedia.length];
      if (media.tagName === 'VIDEO') revealPoster(media);
      else warmImage(media);
    });
  };

  /* Backfill alt text from each photo's caption so screen readers (and the
     lightbox trigger's aria-label below) announce the real place instead of a
     filename. Journal images carry .content-text / .content-title captions. */
  images.forEach(function (image) {
    if (image.getAttribute('alt')) return;
    var content = image.closest('.content');
    var cap = content && content.querySelector('.content-text, .content-title, .gallery-caption');
    if (cap && cap.textContent.trim()) image.setAttribute('alt', cap.textContent.trim());
  });

  var overlay = document.createElement('div');
  overlay.className = 'lightbox';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Media viewer');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = '<button class="lightbox__close" type="button" aria-label="Close media viewer">&times;</button>' +
    '<div class="lightbox__tools" role="group" aria-label="Image controls">' +
      '<button class="lightbox__zoom-out" type="button" aria-label="Zoom out" disabled>&minus;</button>' +
      '<button class="lightbox__zoom-in" type="button" aria-label="Zoom in">&plus;</button>' +
      '<button class="lightbox__rotate" type="button" aria-label="Use landscape view" aria-pressed="false" hidden>&#8635;</button>' +
      '<button class="lightbox__info" type="button" aria-label="Show caption" aria-expanded="false" aria-controls="lightbox-caption" hidden>i</button>' +
    '</div>' +
    '<button class="lightbox__previous" type="button" aria-label="Previous media">&#8592;</button>' +
    '<figure class="lightbox__figure"><div class="lightbox__viewport"><img class="lightbox__image" alt="" draggable="false"><video class="lightbox__image lightbox__video" role="button" tabindex="0" aria-label="Pause animation" loop muted playsinline hidden></video></div><figcaption id="lightbox-caption" class="lightbox__caption" aria-live="polite" aria-atomic="true"></figcaption><div class="lightbox__place" hidden></div></figure>' +
    '<button class="lightbox__next" type="button" aria-label="Next media">&#8594;</button>';
  document.body.appendChild(overlay);

  var current = 0;
  var viewport = overlay.querySelector('.lightbox__viewport');
  var viewerImage = overlay.querySelector('img.lightbox__image');
  viewerImage.fetchPriority = 'high';
  viewerImage.decoding = 'async';
  var viewerVideo = overlay.querySelector('.lightbox__video');
  var caption = overlay.querySelector('.lightbox__caption');
  var placeBar = overlay.querySelector('.lightbox__place');
  var tools = overlay.querySelector('.lightbox__tools');
  var rotateButton = overlay.querySelector('.lightbox__rotate');
  var infoButton = overlay.querySelector('.lightbox__info');
  var zoomOutButton = overlay.querySelector('.lightbox__zoom-out');
  var zoomInButton = overlay.querySelector('.lightbox__zoom-in');
  var phonePortrait = window.matchMedia('(max-width: 600px) and (orientation: portrait)');
  var currentSource = null;
  var currentIsVideo = false;
  var rotation = 0;
  var fitScale = 1;
  var zoomLevel = 1;
  var panX = 0;
  var panY = 0;
  var captionOpen = false;
  var lastImageTap = 0;
  var swapCount = 0;
  var imageRequest = 0;
  var navigationDirection = 1;
  /* Keep a bounded decoded working set, not full originals or the whole trip. */
  var fittedImages = [];
  var fittedSource = function (source) {
    var width = Number(source.getAttribute('width')) || source.naturalWidth || 1;
    var height = Number(source.getAttribute('height')) || source.naturalHeight || 1;
    var slot = Math.min(viewport.clientWidth, viewport.clientHeight * width / height);
    return responsiveCandidate(source, slot * Math.min(window.devicePixelRatio || 1, 2));
  };
  var findFitted = function (url) {
    return fittedImages.filter(function (entry) { return entry.url === url; })[0];
  };
  var prepareFitted = function (source, priority) {
    var url = fittedSource(source);
    var entry = findFitted(url);
    if (entry) {
      fittedImages.splice(fittedImages.indexOf(entry), 1);
      fittedImages.push(entry);
      if (priority === 'high') entry.image.fetchPriority = 'high';
      return entry;
    }
    var image = new Image();
    entry = { url: url, image: image, ready: false };
    entry.promise = new Promise(function (resolve) {
      var cancelled = false;
      entry.dispose = function () {
        cancelled = true;
        image.onload = image.onerror = null;
        image.removeAttribute('src');
        resolve(null);
      };
      var failed = function () {
        var index = fittedImages.indexOf(entry);
        if (index !== -1) fittedImages.splice(index, 1);
        entry.dispose();
      };
      image.onload = function () {
        var decoded = image.decode ? image.decode() : Promise.resolve();
        decoded.then(function () {
          if (cancelled) return;
          entry.ready = true;
          image.onload = image.onerror = null;
          resolve(entry);
        }, failed);
      };
      image.onerror = failed;
    });
    fittedImages.push(entry);
    while (fittedImages.length > 5) fittedImages.shift().dispose();
    image.decoding = 'async';
    image.fetchPriority = priority;
    image.src = url;
    return entry;
  };
  var clearFittedImages = function () {
    fittedImages.forEach(function (entry) { entry.dispose(); });
    fittedImages = [];
  };
  /* Start the current fitted image immediately, with one directional neighbour
     in parallel. Waiting for the current decode starved fast mobile swipes.
     The remaining neighbours wait for decode; all share the five-entry cache. */
  var fitUpgrade = function () {
    var request = ++imageRequest;
    fittedImages.forEach(function (entry) { entry.image.fetchPriority = 'low'; });
    if (!currentSource || zoomLevel > 1) return;
    var source = currentSource;
    var valid = function () {
      return request === imageRequest && currentSource === source && zoomLevel === 1 && overlay.classList.contains('is-visible');
    };
    var neighbours = function () {
      [navigationDirection, 2 * navigationDirection, -navigationDirection].forEach(function (offset) {
        var media = galleryMedia[(current + offset + galleryMedia.length) % galleryMedia.length];
        if (media !== source && media.tagName !== 'VIDEO') prepareFitted(media, 'low');
      });
    };
    var present = function (entry) {
      if (!valid()) return;
      if (entry && viewerImage.src !== entry.image.src) viewerImage.src = entry.image.src;
      neighbours();
    };
    var start = function () {
      if (!valid()) return;
      if (currentIsVideo) { neighbours(); return; }
      var entry = prepareFitted(source, 'high');
      if (entry.ready) present(entry);
      else {
        var next = galleryMedia[(current + navigationDirection + galleryMedia.length) % galleryMedia.length];
        if (next !== source && next.tagName !== 'VIDEO') prepareFitted(next, 'low');
        entry.promise.then(present);
      }
    };
    start();
  };
  var clamp = function (value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  };
  var sourceDimensions = function () {
    if (!currentSource) return { width: 0, height: 0 };
    return {
      width: currentSource.naturalWidth || Number(currentSource.getAttribute('width')) || viewerImage.naturalWidth || 0,
      height: currentSource.naturalHeight || Number(currentSource.getAttribute('height')) || viewerImage.naturalHeight || 0
    };
  };
  var canUseLandscapeView = function () {
    var dimensions = sourceDimensions();
    return !currentIsVideo && phonePortrait.matches && dimensions.width > dimensions.height * 1.12;
  };
  var transformedBounds = function () {
    var quarterTurn = Math.abs(rotation) % 180 === 90;
    var scale = fitScale * zoomLevel;
    return {
      width: (quarterTurn ? viewerImage.clientHeight : viewerImage.clientWidth) * scale,
      height: (quarterTurn ? viewerImage.clientWidth : viewerImage.clientHeight) * scale
    };
  };
  var clampPan = function () {
    var bounds = transformedBounds();
    var maxX = Math.max(0, (bounds.width - viewport.clientWidth) / 2);
    var maxY = Math.max(0, (bounds.height - viewport.clientHeight) / 2);
    panX = clamp(panX, -maxX, maxX);
    panY = clamp(panY, -maxY, maxY);
  };
  var renderMediaTransform = function () {
    clampPan();
    viewerImage.style.setProperty('--lightbox-pan-x', panX + 'px');
    viewerImage.style.setProperty('--lightbox-pan-y', panY + 'px');
    viewerImage.style.setProperty('--lightbox-rotation', rotation + 'deg');
    viewerImage.style.setProperty('--lightbox-scale', fitScale * zoomLevel);
    rotateButton.setAttribute('aria-pressed', rotation ? 'true' : 'false');
    rotateButton.setAttribute('aria-label', rotation ? 'Return to normal view' : 'Use landscape view');
    var zoomOutDisabled = zoomLevel <= 1;
    var zoomInDisabled = zoomLevel >= 3;
    /* A button that disables itself while it holds focus drops keyboard focus to
       <body>. Hand focus to the opposite zoom button first (it is always enabled
       at either limit) so keyboard operation and Tab order survive. */
    if (zoomOutDisabled && document.activeElement === zoomOutButton) zoomInButton.focus();
    else if (zoomInDisabled && document.activeElement === zoomInButton) zoomOutButton.focus();
    zoomOutButton.disabled = zoomOutDisabled;
    zoomInButton.disabled = zoomInDisabled;
    viewport.classList.toggle('is-zoomed', zoomLevel > 1);
  };
  var calculateFitScale = function () {
    fitScale = 1;
    if (!rotation && !isJournal) return;
    if (!viewerImage.clientWidth || !viewerImage.clientHeight) return;
    var rotatedWidth = rotation ? viewerImage.clientHeight : viewerImage.clientWidth;
    var rotatedHeight = rotation ? viewerImage.clientWidth : viewerImage.clientHeight;
    fitScale = Math.min(viewport.clientWidth / rotatedWidth, viewport.clientHeight / rotatedHeight);
  };
  var renderCaptionState = function () {
    var collapsed = Boolean(rotation);
    var revealed = collapsed && captionOpen;
    overlay.classList.toggle('is-caption-collapsed', collapsed);
    caption.classList.toggle('is-revealed', revealed);
    caption.inert = collapsed && !revealed;
    var hideInfo = !collapsed || !caption.textContent.trim();
    if (hideInfo) handOffFocusBeforeHiding(infoButton);
    infoButton.hidden = hideInfo;
    infoButton.setAttribute('aria-expanded', revealed ? 'true' : 'false');
    infoButton.setAttribute('aria-label', revealed ? 'Hide caption' : 'Show caption');
  };
  var zoomImage = null;
  var clearZoomImage = function () {
    if (zoomImage) zoomImage.removeAttribute('src');
    zoomImage = null;
  };
  var resetMediaTransform = function () {
    clearZoomImage();
    rotation = 0;
    fitScale = 1;
    zoomLevel = 1;
    panX = 0;
    panY = 0;
    captionOpen = false;
    lastImageTap = 0;
    renderCaptionState();
    renderMediaTransform();
  };
  /* Hiding an element that holds focus drops keyboard focus to <body> just as
     disabling one does, and it is the more common transition: arrowing from a
     zoomed photo to a video hides the whole tools group, and rotating a phone
     hides the landscape toggle. Hand focus to the close button, which is the
     one control present for every kind of media. */
  var handOffFocusBeforeHiding = function (element) {
    if (!element || element.hidden) return;
    if (element === document.activeElement || element.contains(document.activeElement)) {
      closeButton.focus();
    }
  };
  var syncMediaTools = function () {
    var canRotate = canUseLandscapeView();
    if (rotation && !canRotate) resetMediaTransform();
    if (currentIsVideo) handOffFocusBeforeHiding(tools);
    if (!canRotate) handOffFocusBeforeHiding(rotateButton);
    tools.hidden = currentIsVideo;
    rotateButton.hidden = !canRotate;
    renderCaptionState();
    renderMediaTransform();
  };
  var setZoom = function (nextZoom) {
    zoomLevel = clamp(nextZoom, 1, 3);
    if (zoomLevel > 1) ++imageRequest;
    if (zoomLevel > 1 && currentSource && currentSource.src && viewerImage.src !== currentSource.src && !zoomImage) {
      var source = currentSource;
      var image = zoomImage = new Image();
      image.fetchPriority = 'high';
      image.src = source.src;
      image.decode().then(function () {
        if (zoomImage === image && currentSource === source && zoomLevel > 1) viewerImage.src = image.src;
      }, function () { if (zoomImage === image) clearZoomImage(); });
    }
    if (zoomLevel === 1) {
      clearZoomImage();
      panX = 0;
      panY = 0;
      if (isJournal) fitUpgrade();
    }
    renderMediaTransform();
  };
  var toggleLandscapeView = function () {
    clearZoomImage();
    rotation = rotation ? 0 : 90;
    zoomLevel = 1;
    panX = 0;
    panY = 0;
    captionOpen = false;
    renderCaptionState();
    calculateFitScale();
    renderMediaTransform();
    if (isJournal) fitUpgrade();
  };
  /* aria-modal tells assistive tech the page behind the dialog is gone, so
     focus must actually move into the dialog on open, stay inside it while it
     is up, and land back on the opening photo on close. */
  var lastTrigger = null;
  var afterClose = null;
  var closeButton = overlay.querySelector('.lightbox__close');
  /* The clips are muted GIF-style loops, so native scrub/fullscreen chrome is
     pure noise. The whole frame is a play/pause button instead: keyboard
     operable, and labelled with the action it performs. The label tracks real
     playback state (loop, reduced-motion) so a pause affordance always survives
     (WCAG pause-stop-hide) — including the reduced-motion case, which opens the
     clip paused with the toggle as the only way to ever start it. */
  var syncVideoLabel = function () {
    viewerVideo.setAttribute('aria-label', viewerVideo.paused ? 'Play animation' : 'Pause animation');
  };
  var toggleVideo = function () {
    if (viewerVideo.paused) {
      playQuietly(viewerVideo);
    } else {
      viewerVideo.pause();
    }
  };
  viewerVideo.addEventListener('click', toggleVideo);
  viewerVideo.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      toggleVideo();
    }
  });
  viewerVideo.addEventListener('play', syncVideoLabel);
  viewerVideo.addEventListener('pause', syncVideoLabel);
  var lockedScrollY = 0;
  var lockedWidth = 0;
  var landing = null;
  var inPopstate = false;
  var toRoute = null;
  /* A reopen before our own Back's popstate arrives pushes nothing then: the pending Back would
     pop that entry instead, leaving the viewer with none, so the next close left the page (full
     review, 18 Nov 2026). The popstate pushes it once the Back has landed. */
  var wantEntry = false;
  var takeEntry = function () {
    var gesture = !navigator.userActivation || navigator.userActivation.isActive;
    if (historyEntry || !gesture) return;
    if (pendingBack) { wantEntry = true; return; }
    history.pushState(history.state, '');
    historyEntry = true;
  };
  var lockedAnchor = null;
  var lockedTop = 0;
  var lockBackgroundScroll = function () {
    lockedScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    lockedWidth = window.innerWidth;
    lockedAnchor = lastTrigger;
    lockedTop = lastTrigger ? lastTrigger.getBoundingClientRect().top : 0;
    document.documentElement.classList.add('lightbox-open');
    document.body.style.setProperty('--lightbox-scroll-offset', '-' + lockedScrollY + 'px');
    document.body.classList.add('lightbox-open');
    syncAnimationPreference();
  };
  var unlockBackgroundScroll = function () {
    document.documentElement.classList.remove('lightbox-open');
    document.body.classList.remove('lightbox-open');
    syncAnimationPreference();
    document.body.style.removeProperty('--lightbox-scroll-offset');
    window.scrollTo(0, lockedScrollY);
    /* Opened from a journal tile, closing lands on the tile of the photo last shown, as photo
       apps do (owner, 18 Nov 2026, mockup K4); it takes focus too. Opened from a route stop, or
       on the same photo, the reading position holds. Turned while open, the old offset points
       elsewhere in the new layout, so the photo or stop goes back where it was on screen
       (polish, 18 Nov 2026). Both run again after Back's own scroll restore (popstate). */
    var anchor = lockedAnchor;
    var top = lockedTop;
    var shown = galleryMedia[current] && galleryMedia[current].closest('.content');
    var route = toRoute;
    toRoute = null;
    landing = null;
    /* Back to route lands on the route even when a tile opened the viewer. Any journal gallery
       counts, bare .masonry ones (Japan, Guangzhou, Australia) too (full review, 18 Nov 2026). */
    if (route) {
      lastTrigger = route;
      landing = function () { focusTarget(route).scrollIntoView({ block: 'center', behavior: 'instant' }); };
    } else if (anchor && anchor.closest('.page-travel-journal .travel-gallery, .page-travel-journal .masonry') && shown && shown !== anchor && shown.getClientRects().length) {
      lastTrigger = shown;
      landing = function () { shown.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); };
    } else if (anchor && window.innerWidth !== lockedWidth && anchor.getClientRects().length) {
      /* The old top can sit below a shorter screen: keep the anchor on it. */
      landing = function () { window.scrollBy(0, anchor.getBoundingClientRect().top - Math.max(0, Math.min(top, window.innerHeight - anchor.offsetHeight - 8))); };
    }
    if (landing) landing();
    lockedAnchor = null;
  };
  var close = function () {
    ++imageRequest;
    clearFittedImages();
    viewerVideo.pause();
    resetMediaTransform();
    /* Leave no gesture state behind for the next open: escaping mid-drag used to
       keep is-interacting (and its transition: none) applied, and an unexpired
       suppression window made the reopened viewer ignore its first click. */
    cancelGesture();
    ignoreClickUntil = 0;
    pointerDownTarget = null;
    overlay.classList.remove('is-visible');
    overlay.setAttribute('aria-hidden', 'true');
    unlockBackgroundScroll();
    wantEntry = false;
    if (historyEntry) { historyEntry = false; pendingBack = true; history.back(); }
    else if (!inPopstate) landing = null;
    if (lastTrigger) { focusTarget(lastTrigger).focus({ preventScroll: true }); lastTrigger = null; }
    if (afterClose) afterClose();
    afterClose = null;
  };
  /* Counts show() calls, so a card tap still waiting for place-card.js can tell that the lightbox
     opened meanwhile, even if it has closed again since. */
  var shows = 0;
  var show = function (index) {
    ++imageRequest;
    ++shows;
    var opening = !overlay.classList.contains('is-visible');
    /* A swipe-down close leaves the figure where it was dropped during the fade. */
    if (opening) resetDismiss();
    navigationDirection = opening || index > current ? 1 : -1;
    current = (index + galleryMedia.length) % galleryMedia.length;
    var source = galleryMedia[current];
    var isVideo = source.tagName === 'VIDEO';
    var accessibleName = source.alt || source.getAttribute('aria-label') || 'Gallery media';
    currentSource = source;
    currentIsVideo = isVideo;
    /* Moving between photos must not animate the outgoing zoom or pan down to
       the incoming fit: the 220ms transform transition read as the viewer
       dragging its feet. Opening keeps its fade. */
    if (!opening) {
      viewerImage.style.transition = 'none';
      var swap = ++swapCount;
      setTimeout(function () { if (swap === swapCount) viewerImage.style.transition = ''; }, 80);
    }
    resetMediaTransform();
    if (isVideo) {
      viewerImage.onload = null;
      handOffFocusBeforeHiding(viewerImage);
      viewerImage.hidden = true;
      viewerVideo.hidden = false;
      warmAnimation(source);
      viewerVideo.src = source.currentSrc || source.querySelector('source').getAttribute('data-src');
      viewerVideo.poster = source.poster;
      if (reducedMotion.matches) viewerVideo.pause();
      else {
        playQuietly(viewerVideo);
      }
      syncVideoLabel();
    } else {
      viewerVideo.pause();
      /* The video is itself focusable (it is the tap/keyboard play-pause
         control), so arrowing video-to-still hides the very element holding
         focus — the same drop the tools handoff covers, on the more common
         path. This was the case the original finding led with. */
      handOffFocusBeforeHiding(viewerVideo);
      viewerVideo.hidden = true;
      viewerImage.hidden = false;
      warmImage(source);
      viewerImage.alt = accessibleName;
      viewerImage.onload = function () {
        viewerImage.style.transition = 'none';
        syncMediaTools();
        calculateFitScale();
        renderMediaTransform();
        requestAnimationFrame(function () { requestAnimationFrame(function () { viewerImage.style.transition = ''; }); });
      };
      var prepared = isJournal && findFitted(fittedSource(source));
      viewerImage.src = prepared && prepared.ready ? prepared.image.src : lightboxSource(source);
    }
    /* Caption = place + detail. `.content-title` is often the city (repeated
       across dozens of photos) and `.content-text` the actual location, so show
       both, de-duplicated, rather than just the first match (which was the city). */
    var content = source.closest('.content');
    var parts = [];
    if (content) {
      var titleEl = content.querySelector('.content-title');
      var textEl = content.querySelector('.content-text, .gallery-caption');
      if (titleEl) parts.push(titleEl.textContent.trim());
      if (textEl) parts.push(textEl.textContent.trim());
    } else {
      var figCaption = source.closest('figure') ? source.closest('figure').querySelector('figcaption') : null;
      if (figCaption) parts.push(figCaption.textContent.trim());
    }
    parts = parts.filter(function (part, index) { return part && parts.indexOf(part) === index; });
    if (!parts.length) parts.push(accessibleName);
    handOffFocusBeforeHiding(caption);
    caption.textContent = parts.join(' · ');
    var heading = mediaSections[current];
    if (heading) {
      var sectionMedia = galleryMedia.filter(function (item, index) { return mediaSections[index] === heading; });
      var day = /^Day\s+\d+/i.exec(heading.textContent.trim());
      caption.insertAdjacentHTML('beforeend', '<span class="sr-only"> ·</span>');
      var context = document.createElement('span');
      context.className = 'lightbox__context';
      var dayLabel = day ? day[0] : heading.textContent.trim().replace(/^#\d+\s*-\s*/, '');
      context.textContent = ' ' + dayLabel + ' · ' + (sectionMedia.indexOf(source) + 1) + ' of ' + sectionMedia.length;
      /* A photo of a route stop counts within that place instead (18 Nov 2026), naming the
         place only when the caption above does not already (`2 of 2 · Day 6`). */
      var group = placeOf[current];
      if (group) context.textContent = ' ' + (group.own.indexOf(source) + 1) + ' of ' + group.own.length + (placeKey(parts[0]) === placeKey(group.name) ? '' : ' at ' + group.name) + ' · ' + dayLabel;
      caption.appendChild(context);
    }
    if (context && textEl && textEl.dataset.placeTag) {
      var journal = source.closest('[data-place-tags]');
      if (journal) import(new URL(journal.dataset.placeTags, document.baseURI).href).then(function (tags) {
        // A swipe may have replaced this caption while the module loaded.
        if (context.parentNode === caption && overlay.classList.contains('is-visible')) tags.render(context, textEl.dataset.placeTag, parts[0]);
      }, function () { /* Keep the readable caption offline. */ });
    }
    renderPlace(placeOf[current], source);
    syncMediaTools();
    warmNeighbours(current);
    overlay.setAttribute('aria-hidden', 'false');
    overlay.classList.add('is-visible');
    if (isJournal) fitUpgrade();
    if (opening) {
      /* Before the lock, so the entry keeps the reader's scroll position. */
      /* Only for an open the reader made: Chromium skips entries pushed without a gesture
         (the #photo= auto-open), so Back would leave the page anyway. */
      takeEntry();
      lockBackgroundScroll();
      closeButton.focus();
    }
  };
  /* Back closes the lightbox instead of leaving the page (18 Nov 2026: a
     visitor's back swipe left the journal). Opening adds one same-URL entry;
     Back pops it and closes, and closing any other way steps back over it. */
  var historyEntry = false;
  /* The popstate of our own history.back() can land after a quick reopen has pushed a
     new entry; it must not close that viewer. */
  var pendingBack = false;
  /* The place card shares the entry: it hands it to the lightbox, so one Back closes either. */
  var placeCardBack = null;
  window.addEventListener('popstate', function () {
    if (pendingBack) {
      pendingBack = false;
      if (wantEntry) { wantEntry = false; history.pushState(history.state, ''); historyEntry = true; }
    }
    else if (historyEntry) {
      historyEntry = false;
      inPopstate = true;
      if (overlay.classList.contains('is-visible')) close();
      else if (placeCardBack) placeCardBack();
      inPopstate = false;
    }
    /* Back restores the scroll it saved at open just after this event: land once more after it. */
    var again = landing;
    landing = null;
    if (again) requestAnimationFrame(function () { requestAnimationFrame(again); });
  });

  /* At the fitted scale, one-finger horizontal gestures keep circular
     previous/next navigation. Once an image is zoomed, that same gesture pans
     instead. Two fingers always zoom. Native touch events remain the iPhone
     path; Pointer Events add pen and mouse panning without double-firing touch. */
  var SWIPE_THRESHOLD = 48;
  var SWIPE_AXIS_RATIO = 1.25;
  var SWIPE_CLICK_SLOP = 10;
  var swipePointerId = null;
  var swipeTouchId = null;
  var swipeStartX = 0;
  var swipeStartY = 0;
  var gestureMode = null;
  var pointerMode = null;
  var pointerCaptured = false;
  var pointerDownTarget = null;
  var startPanX = 0;
  var startPanY = 0;
  var pinchStartDistance = 0;
  var pinchStartZoom = 1;
  var ignoreClickUntil = 0;
  var touchDistance = function (first, second) {
    var deltaX = second.clientX - first.clientX;
    var deltaY = second.clientY - first.clientY;
    return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  };
  var touchById = function (touches, identifier) {
    for (var index = 0; index < touches.length; index += 1) {
      if (touches[index].identifier === identifier) return touches[index];
    }
    return null;
  };
  /* Swipe down to close (18 Nov 2026, mockup 3). At the fitted scale, a one-finger
     drag whose first movement past the slop is mostly downward carries the figure
     and fades the backdrop and controls, so the page shows through. Release past
     a third of the screen, or a downward flick, closes through close(); anything
     shorter springs back. Upward drags stay plain swipes, and the landscape view
     is left out: there the reader holds the phone sideways and screen-vertical is
     their horizontal. Inline styles only, so gallery.css carries nothing. The controls, caption
     and place strip go as soon as the drag locks as a dismiss: fading with it, the half-clear
     caption smeared over the page text behind (18 Nov 2026 review). */
  var figure = overlay.querySelector('.lightbox__figure');
  var dismissFaded = Array.prototype.filter.call(overlay.children, function (child) { return child !== figure; }).concat(caption, placeBar);
  var swipeAxisLocked = false;
  var dismissTimer = 0;
  var flickY = 0;
  var flickTime = 0;
  var dragLastY = 0;
  var lastTime = 0;
  var paintDismiss = function (deltaX, deltaY) {
    var progress = Math.min(1, Math.max(0, deltaY) / window.innerHeight);
    figure.style.transform = 'translate3d(' + deltaX + 'px,' + (deltaY > 0 ? deltaY : deltaY / 4) + 'px,0) scale(' + Math.max(0.75, 1 - progress * 0.4) + ')';
    overlay.style.backgroundColor = 'rgba(8, 10, 14, ' + (0.98 * Math.max(0, 1 - progress * 2)).toFixed(3) + ')';
  };
  var resetDismiss = function () {
    clearTimeout(dismissTimer);
    figure.style.transform = figure.style.transition = '';
    overlay.style.backgroundColor = overlay.style.transition = '';
    dismissFaded.forEach(function (element) { element.style.opacity = element.style.transition = ''; });
  };
  var endDismiss = function (closing) {
    gestureMode = null;
    var still = reducedMotion.matches;
    if (closing) {
      /* The figure stays where it was dropped while the overlay's own fade runs. */
      close();
    } else {
      /* The figure's CSS transition carries the spring; the backdrop needs its own. */
      if (!still) overlay.style.transition = 'opacity var(--motion-standard) ease, background-color var(--motion-standard) ease, visibility 0s linear var(--motion-standard)';
      figure.style.transform = figure.style.transition = '';
      overlay.style.backgroundColor = '';
      dismissFaded.forEach(function (element) { element.style.opacity = ''; });
    }
    clearTimeout(dismissTimer);
    if (still) resetDismiss();
    else dismissTimer = setTimeout(resetDismiss, 320);
  };
  var cancelGesture = function () {
    if (gestureMode === 'dismiss') endDismiss(false);
    swipeAxisLocked = false;
    swipePointerId = null;
    swipeTouchId = null;
    gestureMode = null;
    pointerMode = null;
    pointerCaptured = false;
    viewport.classList.remove('is-interacting');
  };
  var startsOnControl = function (target) {
    /* Also treat the revealed, scrollable caption as a control so a horizontal
       drag inside it scrolls the panel instead of triggering prev/next. */
    return target.closest && target.closest('button, .lightbox__caption');
  };
  var completeSwipe = function (endX, endY, event) {
    var deltaX = endX - swipeStartX;
    var deltaY = endY - swipeStartY;
    var horizontalDistance = Math.abs(deltaX);
    var verticalDistance = Math.abs(deltaY);
    cancelGesture();
    if (Math.max(horizontalDistance, verticalDistance) >= SWIPE_CLICK_SLOP) {
      ignoreClickUntil = Date.now() + 500;
    }
    if (horizontalDistance < SWIPE_THRESHOLD || horizontalDistance <= verticalDistance * SWIPE_AXIS_RATIO) return;
    if (event.cancelable) event.preventDefault();
    show(current + (deltaX < 0 ? 1 : -1));
  };

  overlay.addEventListener('touchstart', function (event) {
    /* A second finger mid-drag springs the figure back before pinching. */
    if (gestureMode === 'dismiss') cancelGesture();
    swipeAxisLocked = false;
    /* Two fingers anywhere zoom the photo, never the page behind (polish, 18 Nov 2026). */
    var pinchable = !currentIsVideo && event.touches.length === 2;
    if (!overlay.classList.contains('is-visible') || (!pinchable && startsOnControl(event.target))) {
      cancelGesture();
      return;
    }
    if (pinchable) {
      gestureMode = 'pinch';
      pinchStartDistance = touchDistance(event.touches[0], event.touches[1]) || 1;
      pinchStartZoom = zoomLevel;
      viewport.classList.add('is-interacting');
      ignoreClickUntil = Date.now() + 500;
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (event.touches.length !== 1) {
      cancelGesture();
      return;
    }
    var touch = event.touches[0];
    swipeTouchId = touch.identifier;
    swipeStartX = touch.clientX;
    swipeStartY = touch.clientY;
    if (!currentIsVideo && zoomLevel > 1 && viewport.contains(event.target)) {
      gestureMode = 'pan';
      startPanX = panX;
      startPanY = panY;
      viewport.classList.add('is-interacting');
    } else {
      gestureMode = 'swipe';
    }
  }, { passive: false });
  overlay.addEventListener('touchmove', function (event) {
    if (gestureMode === 'pinch' && event.touches.length >= 2) {
      if (event.cancelable) event.preventDefault();
      setZoom(pinchStartZoom * touchDistance(event.touches[0], event.touches[1]) / pinchStartDistance);
      return;
    }
    if (gestureMode === 'swipe' || gestureMode === 'dismiss') {
      var moved = touchById(event.touches, swipeTouchId);
      if (!moved) return;
      var deltaX = moved.clientX - swipeStartX;
      var deltaY = moved.clientY - swipeStartY;
      if (gestureMode === 'swipe') {
        /* Lock the axis on the first movement past the slop. */
        if (swipeAxisLocked || Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_CLICK_SLOP) return;
        swipeAxisLocked = true;
        if (zoomLevel > 1 || rotation || deltaY <= Math.abs(deltaX) * SWIPE_AXIS_RATIO) return;
        gestureMode = 'dismiss';
        clearTimeout(dismissTimer);
        figure.style.transition = 'none';
        overlay.style.transition = '';
        dismissFaded.forEach(function (element) { element.style.transition = 'opacity 120ms'; element.style.opacity = 0; });
        flickY = dragLastY = moved.clientY;
        flickTime = lastTime = event.timeStamp;
      }
      if (event.cancelable) event.preventDefault();
      /* Keep a sample about 100ms old for the release speed. */
      if (event.timeStamp - flickTime > 100) { flickY = dragLastY; flickTime = lastTime; }
      dragLastY = moved.clientY;
      lastTime = event.timeStamp;
      paintDismiss(deltaX, deltaY);
      return;
    }
    if (gestureMode !== 'pan') return;
    var touch = touchById(event.touches, swipeTouchId);
    if (!touch) return;
    if (event.cancelable) event.preventDefault();
    panX = startPanX + touch.clientX - swipeStartX;
    panY = startPanY + touch.clientY - swipeStartY;
    renderMediaTransform();
    /* Match completeSwipe's slop. Rewriting this on every move with no distance
       floor meant a finger resting mid-pan kept the suppression window alive,
       which swallowed the next deliberate tap — including double-tap-to-unzoom. */
    if (Math.max(Math.abs(touch.clientX - swipeStartX), Math.abs(touch.clientY - swipeStartY)) >= SWIPE_CLICK_SLOP) {
      ignoreClickUntil = Date.now() + 500;
    }
  }, { passive: false });
  overlay.addEventListener('touchend', function (event) {
    if (gestureMode === 'pinch') {
      if (event.touches.length < 2) {
        cancelGesture();
        renderMediaTransform();
      }
      return;
    }
    if (gestureMode === 'pan') {
      if (!touchById(event.touches, swipeTouchId)) {
        cancelGesture();
        renderMediaTransform();
      }
      return;
    }
    if (gestureMode === 'dismiss') {
      var lifted = touchById(event.changedTouches, swipeTouchId);
      if (!lifted) return;
      var dropped = lifted.clientY - swipeStartY;
      var speed = (lifted.clientY - flickY) / Math.max(16, event.timeStamp - flickTime);
      ignoreClickUntil = Date.now() + 500;
      if (event.cancelable) event.preventDefault();
      endDismiss(dropped > window.innerHeight / 3 || (dropped >= SWIPE_THRESHOLD && speed > 0.5));
      cancelGesture();
      return;
    }
    if (gestureMode !== 'swipe' || swipeTouchId === null) return;
    for (var index = 0; index < event.changedTouches.length; index += 1) {
      var touch = event.changedTouches[index];
      if (touch.identifier === swipeTouchId) {
        completeSwipe(touch.clientX, touch.clientY, event);
        return;
      }
    }
    cancelGesture();
  }, { passive: false });
  overlay.addEventListener('touchcancel', cancelGesture, { passive: true });

  overlay.addEventListener('pointerdown', function (event) {
    /* Recorded for every pointer type, including the touch path that returns
       just below: the backdrop-close test needs to know where the interaction
       began, not only where its click landed. */
    pointerDownTarget = event.target;
    if (!overlay.classList.contains('is-visible') || startsOnControl(event.target)) return;
    if (event.pointerType === 'touch') return;
    var canPan = !currentIsVideo && zoomLevel > 1 && viewport.contains(event.target);
    if (!canPan && event.pointerType !== 'pen') return;
    if (!event.isPrimary) {
      cancelGesture();
      return;
    }
    swipePointerId = event.pointerId;
    swipeStartX = event.clientX;
    swipeStartY = event.clientY;
    pointerMode = canPan ? 'pan' : 'swipe';
    startPanX = panX;
    startPanY = panY;
    if (canPan) viewport.classList.add('is-interacting');
    /* Capture is deliberately NOT taken here. While it is active the
       compatibility mouse events retarget to the overlay, so a press that never
       moved still produced a click at the overlay: on a zoomed image that
       matched the backdrop-close test and shut the viewer, and it starved the
       image's own double-click zoom-out handler, which only ever sees clicks
       targeted at the image. Pen was worse — it captured on every press, so any
       pen tap on a photo or video closed the viewer. Defer capture to the first
       movement past the click slop, below. */
  });
  overlay.addEventListener('pointermove', function (event) {
    if (event.pointerId !== swipePointerId) return;
    /* Deferring capture opens a hole the old capture-on-pointerdown could not
       have: release outside the window before reaching the slop and pointerup
       is never delivered, so the gesture state survives. The next buttonless
       hover move would then match swipePointerId and pan with no button held,
       re-arming the click suppression forever. A tracked mouse or pen with no
       buttons down is by definition not mid-gesture — clear and stop. */
    if (event.buttons === 0) {
      cancelGesture();
      return;
    }
    var travelled = Math.max(Math.abs(event.clientX - swipeStartX), Math.abs(event.clientY - swipeStartY));
    if (!pointerCaptured && travelled >= SWIPE_CLICK_SLOP) {
      pointerCaptured = true;
      /* Capture is an enhancement — it keeps a drag alive outside the window —
         so it must never be able to take the gesture down with it. It throws
         NotFoundError when the pointer is no longer active, and now that the
         call sits mid-gesture rather than at pointerdown, an unguarded throw
         would abandon the pan and the click suppression for the rest of it. */
      try {
        if (overlay.setPointerCapture) overlay.setPointerCapture(event.pointerId);
      } catch (error) { /* capture unavailable; the gesture still works */ }
    }
    if (pointerMode !== 'pan') return;
    event.preventDefault();
    panX = startPanX + event.clientX - swipeStartX;
    panY = startPanY + event.clientY - swipeStartY;
    renderMediaTransform();
    /* Only a real drag should suppress the click it produces. Arming this on
       sub-slop jitter made a steady hand's second tap vanish. */
    if (travelled >= SWIPE_CLICK_SLOP) ignoreClickUntil = Date.now() + 500;
  });
  overlay.addEventListener('pointerup', function (event) {
    if (event.pointerId !== swipePointerId) return;
    if (pointerMode === 'pan') {
      if (pointerCaptured) ignoreClickUntil = Date.now() + 500;
      cancelGesture();
      renderMediaTransform();
    } else {
      completeSwipe(event.clientX, event.clientY, event);
    }
  });
  overlay.addEventListener('pointercancel', cancelGesture);
  overlay.addEventListener('click', function (event) {
    if (Date.now() >= ignoreClickUntil) return;
    /* Scoped to non-controls. This runs in the capture phase, so
       stopImmediatePropagation here ends the propagation path outright rather
       than merely blocking the same-node backdrop listener it was aimed at:
       unscoped, it left the close, previous, next and zoom buttons dead for half
       a second after any pan, pinch or swipe — exactly when a visitor who has
       just finished a gesture reaches for them. */
    if (startsOnControl(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  rotateButton.addEventListener('click', toggleLandscapeView);
  infoButton.addEventListener('click', function () {
    captionOpen = !captionOpen;
    renderCaptionState();
  });
  zoomOutButton.addEventListener('click', function () { setZoom(zoomLevel - 0.5); });
  zoomInButton.addEventListener('click', function () { setZoom(zoomLevel + 0.5); });
  viewerImage.addEventListener('click', function () {
    var now = Date.now();
    if (now - lastImageTap < 320) setZoom(zoomLevel > 1 ? 1 : 2);
    lastImageTap = now;
  });
  /* WebKit can fire resize before the portrait query flips (seen 18 Nov 2026 once the place
     strip changed the layout), leaving the landscape view on: the query's own change re-checks. */
  phonePortrait.addEventListener('change', function () {
    if (!overlay.classList.contains('is-visible')) return;
    syncMediaTools();
    calculateFitScale();
    renderMediaTransform();
  });
  window.addEventListener('resize', function () {
    if (!overlay.classList.contains('is-visible')) return;
    syncMediaTools();
    calculateFitScale();
    renderMediaTransform();
    if (isJournal) fitUpgrade();
  });

  galleryMedia.forEach(function (media, index) {
    var trigger = media.closest('.content') || media;
    media.classList.add('journal-lightbox-trigger');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('aria-label', 'Open media: ' + (media.alt || media.getAttribute('aria-label') || ('journal item ' + (index + 1))));
    trigger.addEventListener('click', function (event) { event.preventDefault(); lastTrigger = trigger; show(index); });
    trigger.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); lastTrigger = trigger; show(index); } });
  });

  /* Route stops open their photos (18 Nov 2026, a visitor's request), on every journal; which
     photos a stop owns is worked out at placeKey below. A stop with photos or a price opens its
     place card; the others stay plain text. */
  /* The place's own photos as a strip under the caption, and at its last photo a
     way on: the next stop of the day with photos, or back to the route. The
     viewer never closes by itself. */
  var placeGroups = [];
  var placeOf = [];
  var stillOf = function (media) {
    return media.tagName === 'VIDEO' ? media.getAttribute('data-poster') || media.getAttribute('poster') : (media.getAttribute('srcset') || '').split(' ')[0] || media.getAttribute('src');
  };
  var placeButton = function (className, label, action) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', function () { if (Date.now() >= ignoreClickUntil) action(); });
    placeBar.appendChild(button);
    return button;
  };
  var renderPlace = function (group, source) {
    var hadFocus = placeBar.contains(document.activeElement);
    buildPlace(group, source);
    if (hadFocus) (placeBar.querySelector('.is-current, .lightbox__place-next') || closeButton).focus();
  };
  var buildPlace = function (group, source) {
    placeBar.textContent = '';
    placeBar.hidden = !group;
    if (!group) return;
    var at = group.own.indexOf(source);
    if (group.own.length > 1) group.own.forEach(function (media, index) {
      var thumb = placeButton('lightbox__place-thumb' + (index === at ? ' is-current' : ''), 'Photo ' + (index + 1) + ' of ' + group.own.length + ' at ' + group.name, function () { show(galleryMedia.indexOf(media)); });
      var still = document.createElement('img');
      still.alt = '';
      still.src = stillOf(media);
      thumb.appendChild(still);
    });
    if (at !== group.own.length - 1) return;
    var next = placeGroups[placeGroups.indexOf(group) + 1];
    if (next && next.heading === group.heading) {
      placeButton('lightbox__place-next', 'Next stop: ' + next.name, function () { show(galleryMedia.indexOf(next.own[0])); }).textContent = 'Next: ' + next.name + ' →';
    }
    else placeButton('lightbox__place-next', 'Back to the route', function () { toRoute = group.stop; close(); }).textContent = 'Back to route';
  };
  /* Place card (18 Nov 2026, mockup 6): a stop with photos or a price opens a card first, a
     bottom sheet on phones and a centred card on desktop, with its photos, price, hours and
     map links. It takes the lightbox's one history entry and, on View photos, hands that entry
     on, so one Back closes whichever is showing and returns to the route. */
  var photoCount = function (count) { return count + (count === 1 ? ' photo' : ' photos'); };
  /* The card itself lives in place-card.js (18 Nov 2026), outside the page's 80 KB ceiling: it
     loads as the first route box with a card stop nears the screen (the box, not its stops, which
     a folded phone route hides), or on the first tap, from the versioned URL the build writes
     into the article's data-place-card. These hooks keep the lightbox's one history entry in
     this file. */
  var cardApi = null;
  var cardWatch = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
    cardWatch.disconnect();
    cardWatch = null;
    /* Never ahead of the page's own load: a card route near the top held the load event. */
    if (document.readyState === 'complete') loadCard();
    else window.addEventListener('load', function () { loadCard(); }, { once: true });
  }, { rootMargin: '600px 0px' }) : null;
  var cardTap = null;
  var cardScript = null;
  /* Only the latest tap waiting for the script runs, and only while its stop is still on screen,
     it is under eight seconds old and the lightbox has not opened meanwhile (even if it has
     closed again): a late card over the lightbox broke its one history entry. Three seconds
     dropped real taps on slow 3G (polish, 18 Nov 2026), so the tap asks for the script at high
     priority and dims the stop while it waits. A failed load resets, so the next tap retries,
     and the waiting tap opens the stop's photos. */
  var cardArrived = function () {
    var tap = cardTap;
    cardTap = null;
    if (!tap) return;
    tap.place.stop.classList.remove('is-loading');
    var box = tap.place.stop.getBoundingClientRect();
    if (Date.now() - tap.at > 8000 || tap.shows !== shows || box.bottom < 0 || box.top > window.innerHeight) return;
    if (cardApi) cardApi.open(tap.place);
    else if (tap.place.own.length) openPhotos(tap.place);
  };
  var loadCard = function (place) {
    if (cardApi) return place && cardApi.open(place);
    if (cardTap) cardTap.place.stop.classList.remove('is-loading');
    if (place) { cardTap = { place: place, at: Date.now(), shows: shows }; place.stop.classList.add('is-loading'); }
    if (cardScript) return;
    var article = document.querySelector('[data-place-card]');
    if (!article) return;
    cardScript = document.createElement('script');
    cardScript.fetchPriority = 'high';
    cardScript.src = article.getAttribute('data-place-card');
    cardScript.onerror = function () { cardScript.remove(); cardScript = null; cardArrived(); };
    cardScript.onload = function () {
      cardApi = window.travelPlaceCard({
        stillOf: stillOf,
        photoCount: photoCount,
        openPhotos: openPhotos,
        focusTarget: focusTarget,
        claimEntry: takeEntry,
        releaseEntry: function () { wantEntry = false; if (historyEntry) { historyEntry = false; pendingBack = true; history.back(); } }
      });
      placeCardBack = cardApi.closeFromHistory;
      cardArrived();
    };
    document.head.appendChild(cardScript);
  };
  /* A second quick tap on View photos would land on the viewer's Next button where it was. */
  var openPhotos = function (place, at) { lastTrigger = place.stop; show(galleryMedia.indexOf(place.own[at] || place.own[0])); ignoreClickUntil = Date.now() + 350; };
  /* Where focus goes back to from a place or its photos (also place-card.js's hook): the stop,
     or, when a folded phone route hides it, the route's View all button, else the route box
     itself. Anything else that opened the lightbox gets focus back as is. */
  var focusTarget = function (place) {
    var stop = place.stop || place;
    var route = stop.closest('.guangzhou-day__route');
    if (!route || stop.getClientRects().length) return stop;
    var more = route.querySelector('.travel-route__more');
    if (more && more.getClientRects().length) return more;
    route.tabIndex = -1;
    return route;
  };
  /* Every journal, no opt-in (18 Nov 2026, owner: Chengdu's changes on all of them). Names
     compare without case, spaces, punctuation or accents (Köln, Dōngshānkǒu); NFKD splits Hangul
     into jamo, which stay too. A stop answers to its name, its subtitle when that is the same name
     in the other script (Chengdu's Chinese, Japan's English), and the |-separated titles in its
     data-photos. A malformed stop with no name is skipped, so it cannot stop the rest of this file. */
  var placeKey = function (text) { return (text || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9ᄀ-ᇿ぀-鿿]+/g, ''); };
  var stops = [];
  if (isJournal) document.querySelectorAll('.guangzhou-route__stop').forEach(function (stop) {
    var name = stop.querySelector('span');
    var sub = stop.querySelector('small:not(.travel-route__price)');
    if (name) stops.push({ stop: stop, name: name, sub: sub, heading: journalHeadings.filter(function (h) { return h.compareDocumentPosition(stop) & 4; }).pop(),
      keys: [name.textContent, sub && /\W/.test(placeKey(sub.textContent)) != /\W/.test(placeKey(name.textContent)) && sub.textContent].concat((stop.dataset.photos || '').split('|')).map(placeKey).filter(Boolean) });
  });
  /* A photo belongs to the first stop of its day that its caption text names, else its title:
     older journals title photos with the city and name the place in the text (Toronto / CN
     Tower), Chengdu titles them with the place. A caption mixing scripts also answers to each
     script alone ("Atomic Bomb Dome 原爆ドーム"). Exact on purpose: substring matching gave most
     stops every photo of their day. First, so a stop repeated on one day keeps its photos. */
  var ownerOf = galleryMedia.map(function (media, index) {
    var owner;
    ['text', 'title'].some(function (field) {
      var key = placeKey(((media.closest('.content') || media).querySelector('.content-' + field) || {}).textContent);
      var labels = [key, key.replace(/\W/g, ''), key.replace(/\w/g, '')];
      return owner = stops.find(function (entry) { return entry.heading == mediaSections[index] && entry.keys.some(function (k) { return labels.includes(k); }); });
    });
    return owner;
  });
  // Folded stops can be many chapters away. Only give visible rows a source.
  var routePreview = onPhone && 'IntersectionObserver' in window && new IntersectionObserver(function (entries) {
    entries.forEach(function (item) {
      if (!item.isIntersecting) return;
      var thumb = item.target;
      thumb.src = thumb.dataset.preview;
      routePreview.unobserve(thumb);
    });
  }, { rootMargin: '350px 0px' });
  stops.forEach(function (entry) {
    var stop = entry.stop;
    var heading = entry.heading;
    var own = galleryMedia.filter(function (media, index) { return ownerOf[index] === entry; });
    var price = stop.querySelector('.travel-route__price');
    if (!own.length && !price) return;
    /* The Chinese name (Amap's keyword; Amap shows only with one) from the stop's name or
       subtitle marked zh; the card shows the subtitle, marked zh-Hans only when it is that name. */
    var zh = stop.querySelector('[lang^="zh"]:not(.travel-route__price)');
    var place = {
      stop: stop,
      name: entry.name.textContent.trim(),
      lang: entry.name.lang,
      zh: zh && zh.textContent.trim(),
      sub: entry.sub && entry.sub.textContent.trim(),
      price: price && price.textContent.trim(),
      klook: price && (price.querySelector('.travel-route__klook') || 0).className,
      hours: stop.dataset.hours,
      day: heading,
      at: Array.prototype.indexOf.call(stop.parentNode.querySelectorAll('.guangzhou-route__stop'), stop) + 1,
      own: own
    };
    stop.classList.add('has-card');
    if (cardWatch) cardWatch.observe(stop.closest('.guangzhou-day__route') || stop);
    stop.setAttribute('role', 'button');
    stop.setAttribute('tabindex', '0');
    stop.setAttribute('aria-haspopup', 'dialog');
    stop.setAttribute('aria-label', 'Open the place card for ' + place.name + (own.length ? ' (' + photoCount(own.length) + ')' : ''));
    var open = function () { loadCard(place); };
    stop.addEventListener('click', open);
    stop.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
    if (!own.length) return;
    var first = own[0];
    var group = { name: place.name, own: own, heading: heading, stop: stop };
    placeGroups.push(group);
    own.forEach(function (media) { var index = galleryMedia.indexOf(media); if (!placeOf[index]) placeOf[index] = group; });
    var thumb = document.createElement('img');
    thumb.className = 'travel-route__thumb';
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    // A route-only crop can avoid downloading a distant video poster for a tiny square.
    if (routePreview) {
      thumb.dataset.preview = first.dataset.thumb || stillOf(first);
      routePreview.observe(thumb);
    } else thumb.src = first.dataset.thumb || stillOf(first);
    stop.appendChild(thumb);
    stop.classList.add('has-photos');
  });
  /* Keep native swiping, with persistent progress and explicit phone controls. */
  var galleryRefreshers = [];
  var galleryWarmers = new Map();
  var galleryWarmup = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { galleryWarmers.get(entry.target)(entry.isIntersecting); });
  }, { rootMargin: (onPhone ? '50%' : imageAhead) + ' 0px' }) : null;
  Array.prototype.forEach.call(document.querySelectorAll('.travel-gallery--compact, .guangzhou-day--compact .masonry'), function (gallery, galleryIndex) {
    var shell = document.createElement('div');
    var controls = document.createElement('div');
    var counter = document.createElement('div');
    var tiles = Array.from(gallery.querySelectorAll('.brick'));
    if (!tiles.length) return;
    gallery.setAttribute('role', 'list');
    gallery.setAttribute('aria-label', tiles.length + ' photos');
    tiles.forEach(function (tile) { tile.setAttribute('role', 'listitem'); });

    shell.className = 'journal-gallery-shell';
    gallery.parentNode.insertBefore(shell, gallery);
    shell.appendChild(gallery);

    controls.className = 'journal-gallery-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Photo gallery navigation');
    gallery.id = gallery.id || 'journal-gallery-' + galleryIndex;
    counter.className = 'journal-gallery-count';
    counter.setAttribute('role', 'status');
    counter.setAttribute('aria-atomic', 'true');
    controls.appendChild(counter);
    var buttons = [-1, 1].map(function (direction) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'journal-gallery-arrow';
      button.setAttribute('aria-label', direction < 0 ? 'Previous photo' : 'Next photo');
      button.setAttribute('aria-controls', gallery.id);
      button.innerHTML = '<span aria-hidden="true">' + (direction < 0 ? '&#8249;' : '&#8250;') + '</span>';
      button.addEventListener('click', function () {
        var state = measure();
        var target = Math.max(0, Math.min(tiles.length - 1, state.nearest + direction));
        var left = gallery.scrollLeft + tiles[target].getBoundingClientRect().left - gallery.getBoundingClientRect().left;
        gallery.scrollTo({ left: left, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      });
      controls.appendChild(button);
      return button;
    });
    /* A single photo needs no counter or arrows (1 / 1 beside two dead buttons). A place tab that
       leaves one photo keeps the row, so switching tabs never moves the gallery. */
    if (tiles.length > 1) shell.insertBefore(controls, gallery);
    var measure = function () {
      var left = gallery.getBoundingClientRect().left;
      var nearest = 0;
      var distance = Infinity;
      var max = gallery.scrollWidth - gallery.clientWidth;
      tiles.forEach(function (tile, index) {
        var delta = Math.abs(tile.getBoundingClientRect().left - left);
        if (delta < distance) { distance = delta; nearest = index; }
      });
      if (max > 4 && gallery.scrollLeft >= max - 2) nearest = tiles.length - 1;
      return { nearest: nearest, start: gallery.scrollLeft < 2, end: gallery.scrollLeft >= max - 2, scrollable: max > 4 };
    };
    var apply = function (state) {
      var label = (state.nearest + 1) + ' / ' + tiles.length;
      if (counter.textContent !== label) counter.textContent = label;
      buttons[0].disabled = !state.scrollable || state.start;
      buttons[1].disabled = !state.scrollable || state.end;
      buttons.forEach(function (button, index) {
        if (button.disabled && document.activeElement === button && !buttons[1 - index].disabled) {
          buttons[1 - index].focus({ preventScroll: true });
        }
      });
      warmAhead(state);
    };

    // A viewport observer cannot see through a horizontal scrollport's clip.
    // Prepare a small window explicitly, only in galleries near the reader.
    var nearViewport = !galleryWarmup;
    var warmAhead = function (state) {
      if (!nearViewport || !state.scrollable) return;
      [0, 1, 2, -1].forEach(function (offset) {
        var tile = tiles[state.nearest + offset];
        var media = tile && tile.querySelector('img, video');
        if (!media) return;
        if (media.tagName === 'VIDEO') warmAnimation(media);
        else {
          warmImage(media);
          if (!offset) media.fetchPriority = 'auto';
        }
      });
    };
    if (galleryWarmup) {
      galleryWarmers.set(gallery, function (near) {
        nearViewport = near;
        if (near) apply(measure());
      });
      galleryWarmup.observe(gallery);
      // Far galleries start from what the markup says (scrolled to the first photo) and measure
      // once they come near: reading every tile of every gallery on load forced a long layout on
      // phones (USA & Canada, Oct 2026).
      apply({ nearest: 0, start: true, end: tiles.length < 2, scrollable: tiles.length > 1 });
    }

    /* Split so a resize can read every gallery before writing any: alternating
       reads and writes forced one layout per gallery (up to 36 per journal). */
    var scrollFrame = null;
    gallery.addEventListener('scroll', function () {
      if (scrollFrame !== null) return;
      scrollFrame = requestAnimationFrame(function () { scrollFrame = null; apply(measure()); });
    }, { passive: true });
    galleryRefreshers.push(function () {
      if (!nearViewport) return function () {};
      var state = measure();
      return function () { apply(state); };
    });

    /* Place chips (18 Nov 2026, mockup 5 in lab/journal-ux-mockups): a day whose photos belong
       to two or more route stops gets All, then one chip per stop in route order. A chip hides
       the other tiles, so the phone counter and arrows count only what is left; the lightbox
       keeps the whole journal. The place chips sit in their own row after All, which phones
       scroll while All stays put (at 320px a scrolled row hid it; 18 Nov 2026 review). */
    var places = placeGroups.map(function (group) {
      return { name: group.name, tiles: group.own.filter(function (media) { return gallery.contains(media); }).map(function (media) { return media.closest('.brick'); }) };
    }).filter(function (place) { return place.tiles.length; });
    if (places.length > 1) {
      var allTiles = tiles;
      var filter = document.createElement('div');
      filter.className = 'journal-place-filter';
      filter.setAttribute('role', 'group');
      filter.setAttribute('aria-label', 'Show photos by place');
      var row = document.createElement('div');
      row.className = 'journal-place-filter__places';
      [{ name: 'All', tiles: allTiles }].concat(places).forEach(function (place, index) {
        var chip = document.createElement('button');
        var count = document.createElement('span');
        chip.type = 'button';
        chip.className = 'journal-place-filter__chip';
        chip.setAttribute('aria-pressed', String(!index));
        chip.textContent = place.name + ' ';
        count.textContent = place.tiles.length;
        chip.appendChild(count);
        chip.addEventListener('click', function () {
          filter.querySelectorAll('button').forEach(function (other) { other.setAttribute('aria-pressed', String(other === chip)); });
          tiles = place.tiles;
          allTiles.forEach(function (tile) { tile.hidden = tiles.indexOf(tile) < 0; });
          gallery.setAttribute('aria-label', tiles.length + ' photos');
          gallery.scrollLeft = 0;
          apply(measure());
          /* Phones scroll the place tabs: bring the chosen one wholly into view, clear of the fade
             at All's edge (2rem) and of the screen edge. Never scrollIntoView (iPhone Safari). */
          if (!index || row.scrollWidth <= row.clientWidth) return;
          var port = row.getBoundingClientRect();
          var box = chip.getBoundingClientRect();
          var by = Math.min(0, box.left - port.left - 32) || Math.max(0, box.right - port.right + 16);
          if (by) row.scrollBy({ left: by, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
        });
        (index ? row : filter).appendChild(chip);
      });
      filter.appendChild(row);
      row.addEventListener('scroll', function () { row.classList.toggle('is-scrolled', row.scrollLeft > 2); }, { passive: true });
      shell.insertBefore(filter, controls);
    }
  });
  var refreshGalleries = function () {
    galleryRefreshers.map(function (measure) { return measure(); }).forEach(function (apply) { apply(); });
  };
  if (galleryRefreshers.length) requestAnimationFrame(refreshGalleries);
  /* Gallery overflow depends on width alone, so a phone URL-bar resize
     (height only) leaves the controls as they are. */
  var galleryWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    if (!galleryRefreshers.length || window.innerWidth === galleryWidth) return;
    galleryWidth = window.innerWidth;
    requestAnimationFrame(refreshGalleries);
  });

  overlay.querySelector('.lightbox__close').addEventListener('click', close);
  overlay.querySelector('.lightbox__previous').addEventListener('click', function () { show(current - 1); });
  overlay.querySelector('.lightbox__next').addEventListener('click', function () { show(current + 1); });
  /* The figure now fills most of the screen, so the empty letterbox area beside
     the image is the viewport rather than the overlay. Close on either, but not
     on the image, video, caption, or buttons (each is a deeper target). */
  overlay.addEventListener('click', function (event) {
    /* Consume the recorded press: each click should answer for its own
       pointerdown only. Left in place, a press on a control would also veto a
       later click that had no pointerdown at all (assistive tech and scripts
       synthesize clicks directly). */
    var pressTarget = pointerDownTarget;
    pointerDownTarget = null;
    if (Date.now() < ignoreClickUntil) return;
    /* Close only when the interaction both began and ended on empty space. The
       click target alone cannot decide this: a drag that starts on the media can
       release anywhere, and while a pointer is captured the click retargets to
       the overlay regardless of where it really landed. */
    if (pressTarget && pressTarget !== overlay && pressTarget !== viewport) return;
    if (event.target === overlay || event.target === viewport) close();
  });
  document.addEventListener('keydown', function (event) {
    if (!overlay.classList.contains('is-visible')) return;
    if (event.key === 'Escape') close();
    /* Once zoomed, the arrows pan the photo as a drag does; otherwise a
       keyboard user could only ever see the centre of a zoomed image. */
    var panStep = !currentIsVideo && zoomLevel > 1 &&
      { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (panStep) {
      event.preventDefault();
      panX += panStep[0] * viewport.clientWidth * 0.2;
      panY += panStep[1] * viewport.clientHeight * 0.2;
      renderMediaTransform();
      return;
    }
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
    if (event.key === 'Tab') {
      var focusable = overlay.querySelectorAll('button:not([hidden]):not(:disabled), a[href], video:not([hidden])');
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (!overlay.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  /* #photo=<path under images/travel, no extension>: travel-nav.js lands
     the tile, then opens it here. Match authored paths, not currentSrc. */
  window.travelGallery = {
    find: function (id) {
      try { id = decodeURIComponent(id); } catch (error) { return null; }
      /* Photo ids drop the extension, animation ids keep `.mp4` (a still and
         an animation can share a basename, e.g. SF_sutro). Match the id's
         basename against authored paths, then let the extension decide which
         kind of tile is wanted. */
      var isVideo = /\.mp4$/i.test(id);
      var base = isVideo ? id.slice(0, -4) : id;
      var tail = new RegExp('/' + base.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') + '(-poster)?\\.\\w+(?=[?#\\s]|$)');
      return galleryMedia.filter(function (media) {
        if ((media.tagName === 'VIDEO') !== isVideo) return false;
        var source = media.querySelector('source');
        return tail.test([media.getAttribute('src'), media.getAttribute('srcset'), source && source.getAttribute('data-src'), media.getAttribute('data-poster')].join(' '));
      })[0] || null;
    },
    open: function (media, onClose) {
      lastTrigger = media.closest('.content') || media;
      show(galleryMedia.indexOf(media));
      afterClose = onClose;
    },
    close: function () {
      var open = overlay.classList.contains('is-visible');
      if (open) close();
      return open;
    }
  };
}());
