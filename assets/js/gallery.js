(function () {
  var clips = Array.from(document.querySelectorAll('video.journal-animation'));
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Event pages (House, Pre-wedding) fit a large source to the window too.
  var isJournal = document.body.matches('.page-travel-journal,.page-event');
  // A supported AVIF that fails to load does not automatically fall back.
  // Let the original picture select the correct crop and format exactly once.
  document.querySelectorAll('.album-residence .cover-photo img, .album-residence .minis picture img, .page-travel-journal picture img').forEach(function (img) {
    var sources = img.parentElement.querySelectorAll('source[type="image/avif"]');
    if (!sources.length) return;
    function retryPicture() {
      if (img.currentSrc.endsWith('.avif')) sources.forEach(function (source) { source.remove(); });
    }
    img.addEventListener('error', retryPicture, { once: true });
    if (img.complete && !img.naturalWidth) retryPicture();
  });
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
      !image.closest('.guangzhou-journal__hero-image') &&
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


  /* Backfill alt text from each photo's caption so screen readers (and the
     lightbox trigger's aria-label below) announce the real place instead of a
     filename. Journal images carry .content-text / .content-title captions. */
  images.forEach(function (image) {
    if (image.getAttribute('alt')) return;
    var content = image.closest('.content');
    var cap = content && content.querySelector('.content-text, .content-title, .gallery-caption');
    if (cap && cap.textContent.trim()) image.setAttribute('alt', cap.textContent.trim());
  });

  /* The viewer itself is gallery-viewer.js (18 Dec 2026), outside the page's 80 KB ceiling: it
     loads once the page has, or at the first press on a photo. A tap before it arrives opens
     once it does, if under eight seconds old (only the latest tap counts). A failed load
     resets, so the next tap retries. */
  var viewerUrl = document.currentScript && document.currentScript.getAttribute('data-viewer');
  var viewer = null;
  var viewerScript = null;
  var viewerQueue = [];
  var waiting = null;
  var cardTap = null;
  // The next gesture supersedes a pending open, including a photo link whose
  // tile has landed but whose viewer is still loading. Leave the download alone.
  var cancelPendingOpen = function () {
    waiting = null;
    if (cardTap) {
      cardTap.place.stop.classList.remove('is-loading');
      cardTap = null;
    }
  };
  ['pointerdown', 'touchstart', 'wheel', 'keydown', 'hashchange', 'pagehide'].forEach(function (name) {
    window.addEventListener(name, cancelPendingOpen, { capture: true, passive: true });
  });
  var withViewer = function (then) {
    if (viewer) { if (then) then(); return; }
    if (then) viewerQueue.push(then);
    if (viewerScript || !viewerUrl) return;
    viewerScript = document.createElement('script');
    if (then) viewerScript.fetchPriority = 'high';
    viewerScript.src = viewerUrl;
    viewerScript.onerror = function () {
      viewerScript.remove();
      viewerScript = null;
      viewerQueue = [];
      cancelPendingOpen();
    };
    viewerScript.onload = function () {
      viewer = window.galleryViewer({
        galleryMedia: galleryMedia,
        mediaSections: mediaSections,
        sectionName: sectionName,
        isJournal: isJournal,
        reducedMotion: reducedMotion,
        playQuietly: playQuietly,
        revealPoster: revealPoster,
        warmAnimation: warmAnimation,
        warmImage: warmImage,
        syncAnimationPreference: syncAnimationPreference,
        placeOf: placeOf,
        placeGroups: placeGroups,
        placeKey: placeKey,
        focusTarget: focusTarget,
        stillOf: stillOf
      });
      viewerQueue.splice(0).forEach(function (then) { then(); });
    };
    document.head.appendChild(viewerScript);
  };
  var openViewer = function (index, trigger, onClose) {
    cancelPendingOpen();
    if (viewer) return viewer.open(index, trigger, onClose);
    waiting = { index: index, trigger: trigger, onClose: onClose, at: Date.now() };
    withViewer(function () {
      var tap = waiting;
      waiting = null;
      if (tap && Date.now() - tap.at < 8000) viewer.open(tap.index, tap.trigger, tap.onClose);
    });
  };
  var viewerShows = function () { return viewer ? viewer.shows() : 0; };
  if (document.readyState === 'complete') withViewer();
  else window.addEventListener('load', function () { withViewer(); }, { once: true });

  galleryMedia.forEach(function (media, index) {
    var trigger = media.closest('.content') || media;
    media.classList.add('journal-lightbox-trigger');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('aria-label', 'Open media: ' + (media.alt || media.getAttribute('aria-label') || ('journal item ' + (index + 1))));
    trigger.addEventListener('pointerdown', function () { withViewer(); }, { once: true, passive: true });
    trigger.addEventListener('click', function (event) { event.preventDefault(); openViewer(index, trigger); });
    trigger.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openViewer(index, trigger); } });
  });

  /* Route stops open their photos (18 Nov 2026, a visitor's request), on every journal; which
     photos a stop owns is worked out at placeKey below. A stop with photos or a price opens its
     place card; the others stay plain text. */
  // A map pin, its filter and its photos share the same route stop. Keep
  // the original name for map data even when a tab shows a translation.
  var mapPlaces = new WeakMap();
  var sectionName = function (heading, short) {
    if (!heading) return '';
    var title = heading.textContent.trim().replace(/^#\d+\s*-\s*/, '');
    var day = /^Day\s+\d+/i.exec(title);
    return day ? day[0] : (short && heading.dataset.navLabel) || title;
  };
  var placeGroups = [];
  var placeOf = [];
  var stillOf = function (media) {
    return media.tagName === 'VIDEO' ? media.getAttribute('data-poster') || media.getAttribute('poster') : (media.getAttribute('srcset') || '').split(' ')[0] || media.getAttribute('src');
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
  var cardScript = null;
  /* Only the latest tap waiting for the script runs, and only while its stop is still on screen,
     it is under eight seconds old and the lightbox has not opened meanwhile (even if it has
     closed again): a late card over the lightbox broke its one history entry. Three seconds
     dropped real taps on slow 3G (polish, 18 Nov 2026), so the tap asks for the script at high
     priority and dims the stop while it waits. A failed load resets, so the next tap retries,
     and the waiting tap opens the stop's photos. The card shares the viewer's one history entry,
     so it starts only once gallery-viewer.js is here too (18 Dec 2026). */
  var cardArrived = function () {
    var tap = cardTap;
    cardTap = null;
    if (!tap) return;
    tap.place.stop.classList.remove('is-loading');
    var box = tap.place.stop.getBoundingClientRect();
    if (Date.now() - tap.at > 8000 || tap.shows !== viewerShows() || box.bottom < 0 || box.top > window.innerHeight) return;
    if (cardApi) cardApi.open(tap.place);
    else if (tap.place.own.length) openPhotos(tap.place);
  };
  var loadCard = function (place) {
    if (place) cancelPendingOpen();
    if (cardApi) return place && cardApi.open(place);
    if (place) { cardTap = { place: place, at: Date.now(), shows: viewerShows() }; place.stop.classList.add('is-loading'); }
    withViewer(startCard);
    if (cardScript) return;
    var article = document.querySelector('[data-place-card]');
    if (!article) return;
    cardScript = document.createElement('script');
    cardScript.fetchPriority = 'high';
    cardScript.src = article.getAttribute('data-place-card');
    cardScript.onerror = function () { cardScript.remove(); cardScript = null; cardArrived(); };
    cardScript.onload = startCard;
    document.head.appendChild(cardScript);
  };
  var startCard = function () {
    if (cardApi || !viewer || !window.travelPlaceCard) return;
    cardApi = window.travelPlaceCard({
      stillOf: stillOf,
      photoCount: photoCount,
      sectionName: sectionName,
      openPhotos: openPhotos,
      focusTarget: focusTarget,
      claimEntry: viewer.claimEntry,
      releaseEntry: viewer.releaseEntry
    });
    viewer.cardBack(cardApi.closeFromHistory);
    cardArrived();
  };
  var openPhotos = function (place, at) {
    openViewer(galleryMedia.indexOf(place.own[at] || place.own[0]), place.stop);
    if (viewer) viewer.hold(350);
  };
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
    var preview = { name: place.name, count: own.length, src: first.dataset.thumb || stillOf(first) };
    mapPlaces.set(stop, preview);
    /* Tabs and the viewer name a Japanese stop by its English subtitle, as its captions do; a
       Chinese stop keeps its name, because its subtitle is pinyin (19 Dec 2026). */
    var group = { name: place.lang == 'ja' && place.sub || place.name, own: own, heading: heading, stop: stop };
    placeGroups.push(group);
    own.forEach(function (media) {
      placeOf[galleryMedia.indexOf(media)] = group;
      var tile = media.closest('.brick');
      if (tile) mapPlaces.set(tile, preview);
    });
    var thumb = document.createElement('img');
    thumb.className = 'travel-route__thumb';
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    // A route-only crop can avoid downloading a distant video poster for a tiny square.
    if (routePreview) {
      thumb.dataset.preview = preview.src;
      routePreview.observe(thumb);
    } else thumb.src = preview.src;
    stop.appendChild(thumb);
    stop.classList.add('has-photos');
  });
  /* Keep native swiping, with persistent progress and explicit phone controls. */
  var galleryRefreshers = [];
  var galleryWarmers = new Map();
  var galleryWarmup = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { galleryWarmers.get(entry.target)(entry.isIntersecting); });
  }, { rootMargin: (onPhone ? '50%' : imageAhead) + ' 0px' }) : null;
  Array.prototype.forEach.call(document.querySelectorAll('.guangzhou-day--compact .masonry'), function (gallery, galleryIndex) {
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
      return { name: group.name, stop: group.stop, tiles: group.own.filter(function (media) { return gallery.contains(media); }).map(function (media) { return media.closest('.brick'); }) };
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
        if (index) mapPlaces.set(chip, mapPlaces.get(place.stop));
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

  /* #photo=<path under images/travel, no extension>: travel-nav.js lands
     the tile, then opens it here. Match authored paths, not currentSrc. */
  window.travelGallery = {
    placeFor: function (element) { return mapPlaces.get(element); },
    sectionName: sectionName,
    photoCount: photoCount,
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
      openViewer(galleryMedia.indexOf(media), media.closest('.content') || media, onClose);
    },
    close: function () {
      cancelPendingOpen();
      return viewer ? viewer.close() : false;
    }
  };
}());
