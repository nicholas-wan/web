/* Travel map zoom, pan, progressive detail, and phone overlay. */
(function () {
  var viewport = document.querySelector('.travel-map__viewport');
  if (!viewport || typeof window.PointerEvent !== 'function') return;

  var map = viewport.closest('.travel-map');
  var canvas = viewport.querySelector('.travel-map__canvas');
  var mapImage = canvas ? canvas.querySelector('img') : null;
  var controls = map ? map.querySelector('.travel-map__controls') : null;
  if (!canvas || !controls) return;

  var MIN_SCALE = 1;
  // Bound geographic magnification independently of the screen width. The
  // actual SVG layout stays small even for the closest stops on the Rhine.
  var MAX_WORLD_WIDTH = 84000;
  var maxScale = function () {
    return MAX_WORLD_WIDTH / Math.max(1, baseCanvasWidth());
  };
  var DESKTOP_INITIAL_SCALE = 1.12;
  /* The zoom-out floor is the opening view, not the raw world map: the desktop
     crop exists to hide the empty polar margins, so zooming out past it only
     reveals blank space. Tracks the breakpoint via resetView. */
  var minScale = MIN_SCALE;
  var BUTTON_STEP = 1.5;
  var AREA_SCALE = 2.2;
  var STOP_SCALE = 4.2;

  var TRIPS = {
    'silicon-valley': {
      title: 'Silicon Valley',
      dates: 'August 2019 – April 2020',
      image: 'images/travel/2019_sv/SF_sutro_sunset.jpg',
      imageAlt: 'Sunset in San Francisco'
    },
    'usa-canada': {
      title: 'USA & Canada',
      dates: '10 – 28 October 2023',
      image: 'images/travel/2023_usa_canada/day9/falls2.jpg',
      imageAlt: 'Niagara Falls from the Canadian side'
    },
    europe: {
      title: 'Europe',
      dates: '22 October – 1 November 2022',
      image: 'images/travel/2022_europe/day7/switzerland10.jpeg',
      imageAlt: 'Snow-capped peaks and rocky ridges at Mount Titlis'
    },
    germany: {
      title: 'Germany',
      dates: '6 – 28 April 2024',
      image: 'images/travel/2024_germany/dusseldorf/dusseldorf4.jpg',
      imageAlt: 'Tree-lined Königsallee canal in Düsseldorf'
    },
    japan: {
      title: 'Japan',
      dates: '23 October – 8 November 2025',
      image: 'images/travel/2025_japan/day14_hakone/hakone1.jpg',
      imageAlt: 'Red lakeside torii at Hakone Shrine'
    },
    seoul: {
      title: 'Seoul',
      dates: '18 – 26 December 2017',
      image: 'images/travel/2017_seoul/namsan-tower.webp',
      imageAlt: 'Winter view over Seoul from Namsan Tower'
    },
    guangzhou: {
      title: 'Guangzhou',
      dates: '10 – 15 May 2026',
      image: 'images/travel/2026_guangzhou/day5/canton-tower-couple.webp',
      imageAlt: 'Nicholas and his wife at Canton Tower'
    },
    'chengdu-zhangjiajie': {
      title: 'Chengdu & Zhangjiajie',
      dates: '3 – 9 October 2026',
      image: 'images/travel/2026_chengdu_zhangjiajie/day2/red-panda-family.webp',
      imageAlt: 'Four red pandas leaning over a wooden rail in Dujiangyan'
    },
    perth: {
      title: 'Perth',
      dates: '28 June – 8 July 2023',
      image: 'images/travel/2023_perth/perth_card.jpg',
      imageAlt: 'Turquoise bay and rocky shore near Perth, with Perth lettered across the sky'
    },
    australia: {
      title: 'Australia',
      dates: '2 – 14 August 2024',
      image: 'images/travel/2024_australia/melbourne_12apostles/apostles3.jpg',
      imageAlt: 'Twelve Apostles at sunset'
    }
  };

  /* Projected destinations appear progressively with semantic zoom. */
  var DETAIL_POINTS = [
    /* Countries, states and larger areas. */
    ['area', 'California', 'travel_2019_siliconvalley#trip-section-1', 36.7783, -119.4179, 'silicon-valley'],
    ['area', 'Nevada', 'travel_2019_siliconvalley#trip-section-4', 38.8026, -116.4194, 'silicon-valley'],
    ['area', 'New York', 'travel_2023_usacanada#trip-section-2', 42.9538, -75.5268, 'usa-canada'],
    ['area', 'Massachusetts', 'travel_2023_usacanada#trip-section-6', 42.4072, -71.3824, 'usa-canada'],
    ['area', 'Washington, D.C.', 'travel_2023_usacanada#trip-section-14', 38.9072, -77.0369, 'usa-canada'],
    ['area', 'Ontario', 'travel_2023_usacanada#trip-section-9', 50.0, -85.0, 'usa-canada'],
    ['area', 'France', 'travel_2022_europe#trip-section-2', 46.2276, 2.2137, 'europe'],
    ['area', 'Belgium', 'travel_2022_europe#trip-section-3', 50.5039, 4.4699, 'europe'],
    ['area', 'Netherlands', 'travel_2022_europe#trip-section-4', 52.1326, 5.2913, 'europe'],
    ['area', 'Germany', 'travel_2022_europe#trip-section-5', 51.1657, 10.4515, 'europe'],
    ['area', 'Switzerland', 'travel_2022_europe#trip-section-7', 46.8182, 8.2275, 'europe'],
    ['area', 'North Rhine-Westphalia', 'travel_2024_germany#trip-section-1', 51.4332, 7.6616, 'germany'],
    ['area', 'Japan', 'travel_2025_japan#trip-section-1', 36.5, 138.0, 'japan'],
    ['area', 'South Korea', 'travel_2017_seoul#trip-section-1', 36.5, 127.8, 'seoul'],
    ['area', 'Guangdong', 'travel_2026_guangzhou#trip-section-1', 23.379, 113.763, 'guangzhou'],
    ['area', 'Sichuan', 'travel_2026_chengdu_zhangjiajie#trip-section-1', 30.6517, 104.0759, 'chengdu-zhangjiajie'],
    ['area', 'Hunan', 'travel_2026_chengdu_zhangjiajie#trip-section-4', 29.1170, 110.4792, 'chengdu-zhangjiajie'],
    ['area', 'Western Australia', 'travel_2023_perth#trip-section-2', -25.2744, 122.2983, 'perth'],
    ['area', 'Victoria', 'travel_2024_australia#trip-section-1', -37.4713, 144.7852, 'australia'],
    ['area', 'New South Wales', 'travel_2024_australia#trip-section-6', -31.2532, 146.9211, 'australia'],

    /* Individual journal stops at a useful world-map scale. */
    ['stop', 'Silicon Valley', 'travel_2019_siliconvalley#trip-section-1', 37.3875, -122.0575, 'silicon-valley'],
    ['stop', 'San Francisco', 'travel_2019_siliconvalley#trip-section-2', 37.7749, -122.4194, 'silicon-valley'],
    ['stop', 'Monterey', 'travel_2019_siliconvalley#trip-section-3', 36.6002, -121.8947, 'silicon-valley'],
    ['stop', 'Las Vegas', 'travel_2019_siliconvalley#trip-section-4', 36.1699, -115.1398, 'silicon-valley'],
    ['stop', 'Los Angeles', 'travel_2019_siliconvalley#trip-section-5', 34.0522, -118.2437, 'silicon-valley'],
    ['stop', 'New York City', 'travel_2023_usacanada#trip-section-2', 40.7128, -74.006, 'usa-canada'],
    ['stop', 'Boston', 'travel_2023_usacanada#trip-section-6', 42.3601, -71.0589, 'usa-canada'],
    ['stop', 'Washington, D.C.', 'travel_2023_usacanada#trip-section-14', 38.9072, -77.0369, 'usa-canada'],
    ['stop', 'Niagara Falls', 'travel_2023_usacanada#trip-section-9', 43.0962, -79.0377, 'usa-canada'],
    ['stop', 'Toronto', 'travel_2023_usacanada#trip-section-11', 43.6532, -79.3832, 'usa-canada'],
    ['stop', 'Paris', 'travel_2022_europe#trip-section-2', 48.8566, 2.3522, 'europe'],
    ['stop', 'Brussels', 'travel_2022_europe#trip-section-3', 50.8503, 4.3517, 'europe'],
    ['stop', 'Amsterdam', 'travel_2022_europe#trip-section-4', 52.3676, 4.9041, 'europe'],
    ['stop', 'Cologne · 2022', 'travel_2022_europe#trip-section-5', 50.9375, 6.9603, 'europe'],
    ['stop', 'Heidelberg', 'travel_2022_europe#trip-section-6', 49.3988, 8.6724, 'europe'],
    ['stop', 'Lucerne', 'travel_2022_europe#trip-section-7', 47.0502, 8.3093, 'europe'],
    ['stop', 'Zurich', 'travel_2022_europe#trip-section-8', 47.3769, 8.5417, 'europe'],
    ['stop', 'Kalkar', 'travel_2024_germany#trip-section-1', 51.7391, 6.2912, 'germany'],
    ['stop', 'Xanten', 'travel_2024_germany#trip-section-2', 51.6626, 6.4543, 'germany'],
    ['stop', 'Kleve', 'travel_2024_germany#trip-section-3', 51.7883, 6.1387, 'germany'],
    ['stop', 'Cologne · 2024', 'travel_2024_germany#trip-section-4', 50.9375, 6.9603, 'germany'],
    ['stop', 'Essen', 'travel_2024_germany#trip-section-5', 51.4556, 7.0116, 'germany'],
    ['stop', 'Rees', 'travel_2024_germany#trip-section-6', 51.7579, 6.3973, 'germany'],
    ['stop', 'Düsseldorf', 'travel_2024_germany#trip-section-7', 51.2277, 6.7735, 'germany'],
    ['stop', 'Duisburg', 'travel_2024_germany#trip-section-8', 51.4344, 6.7623, 'germany'],
    ['stop', 'Hiroshima', 'travel_2025_japan#trip-section-1', 34.3853, 132.4553, 'japan'],
    ['stop', 'Osaka & Nara', 'travel_2025_japan#trip-section-2', 34.6937, 135.5023, 'japan'],
    ['stop', 'Kyoto', 'travel_2025_japan#trip-section-3', 35.0116, 135.7681, 'japan'],
    ['stop', 'Nagoya', 'travel_2025_japan#trip-section-4', 35.1815, 136.9066, 'japan'],
    ['stop', 'Tokyo', 'travel_2025_japan#trip-section-5', 35.6762, 139.6503, 'japan'],
    ['stop', 'Seoul', 'travel_2017_seoul#trip-section-1', 37.5665, 126.9780, 'seoul'],
    ['stop', 'Nami Island', 'travel_2017_seoul#trip-section-2', 37.7914, 127.5255, 'seoul'],
    ['stop', 'Chuncheon', 'travel_2017_seoul#trip-section-3', 37.8813, 127.7300, 'seoul'],
    ['stop', 'Guangzhou', 'travel_2026_guangzhou#trip-section-1', 23.1291, 113.2644, 'guangzhou'],
    ['stop', 'Dujiangyan', 'travel_2026_chengdu_zhangjiajie#trip-section-2', 31.0010, 103.6194, 'chengdu-zhangjiajie'],
    ['stop', 'Chengdu', 'travel_2026_chengdu_zhangjiajie#trip-section-3', 30.5728, 104.0668, 'chengdu-zhangjiajie'],
    ['stop', 'Zhangjiajie', 'travel_2026_chengdu_zhangjiajie#trip-section-4', 29.1170, 110.4792, 'chengdu-zhangjiajie'],
    ['stop', 'Fremantle', 'travel_2023_perth#trip-section-2', -32.0569, 115.7439, 'perth'],
    ['stop', 'Rottnest Island', 'travel_2023_perth#trip-section-3', -32.0069, 115.5393, 'perth'],
    ['stop', 'Caversham', 'travel_2023_perth#trip-section-4', -31.875, 115.97, 'perth'],
    ['stop', 'Hyden', 'travel_2023_perth#trip-section-5', -32.443, 118.897, 'perth'],
    ['stop', 'Geraldton', 'travel_2023_perth#trip-section-6', -28.777, 114.614, 'perth'],
    ['stop', 'Kalbarri', 'travel_2023_perth#trip-section-7', -27.710, 114.165, 'perth'],
    ['stop', 'Greenough', 'travel_2023_perth#trip-section-8', -28.95, 114.73, 'perth'],
    ['stop', 'Perth', 'travel_2023_perth#trip-section-9', -31.9523, 115.8613, 'perth'],
    ['stop', 'Melbourne', 'travel_2024_australia#trip-section-1', -37.8136, 144.9631, 'australia'],
    ['stop', 'Phillip Island', 'travel_2024_australia#trip-section-2', -38.4835, 145.2310, 'australia'],
    ['stop', 'Great Ocean Road', 'travel_2024_australia#trip-section-3', -38.665, 143.105, 'australia'],
    ['stop', 'Werribee', 'travel_2024_australia#trip-section-4', -37.8999, 144.6611, 'australia'],
    ['stop', 'Grampians', 'travel_2024_australia#trip-section-5', -37.258, 142.481, 'australia'],
    ['stop', 'Sydney', 'travel_2024_australia#trip-section-6', -33.8688, 151.2093, 'australia'],
    ['stop', 'Blue Mountains', 'travel_2024_australia#trip-section-7', -33.712, 150.311, 'australia'],
    ['stop', 'Wollongong', 'travel_2024_australia#trip-section-9', -34.4278, 150.8931, 'australia']
  ];

  var X_MAX = Math.PI * 0.8707;
  var POLE = Math.PI / 2;
  var POLE_2 = POLE * POLE;
  var POLE_4 = POLE_2 * POLE_2;
  var Y_MAX = POLE * (1.007226 + POLE_2 * (0.015085 + POLE_4 * (-0.044475 + 0.028874 * POLE_2 - 0.005916 * POLE_4)));

  var projectCoordinate = function (latitude, longitude) {
    var lambda = longitude * Math.PI / 180;
    var phi = latitude * Math.PI / 180;
    var phi2 = phi * phi;
    var phi4 = phi2 * phi2;
    var rawX = lambda * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)));
    var rawY = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)));
    return { x: (rawX + X_MAX) / (2 * X_MAX) * 100, y: (Y_MAX - rawY) / (2 * Y_MAX) * 100 };
  };

  var setTeaserRoute = function (teaser) {
    var p = teaser.querySelector('[data-map-teaser-projection]');
    var r = p.firstElementChild;
    var a = projectCoordinate(48.8566, 2.3522);
    var b = projectCoordinate(35.6762, 139.6503);
    var x = b.x - a.x;
    var y = (b.y - a.y) * 0.52;
    p.style.cssText += '--x1:' + a.x + '%;--y1:' + a.y +
      '%;--x2:' + b.x + '%;--y2:' + b.y + '%';
    r.style.cssText += ';width:' + Math.hypot(x,y) + '%;transform:rotate(' + Math.atan2(y,x) + 'rad)';
  };

  var scale = 1;
  var tx = 0;
  var ty = 0;

  var zoomInBtn = controls.querySelector('[data-map-zoom="in"]');
  var zoomOutBtn = controls.querySelector('[data-map-zoom="out"]');
  var resetBtn = controls.querySelector('[data-map-zoom="reset"]');
  var teaser = document.querySelector('[data-map-open]');
  var closeBtn = map.querySelector('[data-map-close]');
  var regionsBar = map.querySelector('.travel-map__regions');
  var mobileMapQuery = window.matchMedia('(max-width: 520px)');
  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isFullscreen = false;
  var lastFocused = null;
  var fullscreenCloseTimer = 0;
  var flyFrame = 0;
  var detailLinks = [];
  var regionMarkers = Array.prototype.slice.call(canvas.querySelectorAll('.travel-map__marker'));
  var detailLevel = '';
  var labelLayoutFrame = 0;
  var labelLayoutTimer = 0;
  var applyFrame = 0;
  var renderSettleTimer = 0;
  // The canvas carries data-map-idle while no view or label work is queued, so
  // the browser tests can wait for the map itself, not for a quiet window.
  // Call busy() wherever work is queued; the label layout frame sets it again.
  var busy = function () { canvas.removeAttribute('data-map-idle'); };
  var committedScale = 1;
  var status = map.querySelector('.travel-map__status');
  /* Touch screens zoom by pinching; the markup keeps the wheel wording. */
  var hint = map.querySelector('.travel-map__hint');
  if (hint && window.matchMedia('(hover: none)').matches) hint.textContent = 'Pinch to zoom \u00b7 Drag to move';
  /* Qualified by tag: region markers and generated detail links carry
     data-map-trip too, and the markers precede the picker in the document. */
  var tripPicker = map.querySelector('select[data-map-trip]');
  var detailCard = map.querySelector('[data-map-detail-card]');
  var detailCardClose = map.querySelector('[data-map-detail-close]');
  var detailCardImage = map.querySelector('[data-map-detail-image]');
  var detailCardPosition = map.querySelector('[data-map-detail-position]');
  var detailCardTitle = map.querySelector('[data-map-detail-title]');
  var detailCardMeta = map.querySelector('[data-map-detail-meta]');
  var detailCardLink = map.querySelector('[data-map-detail-link]');
  var detailCardPrev = map.querySelector('[data-map-detail-prev]');
  var detailCardNext = map.querySelector('[data-map-detail-next]');
  var routeLayer = null;
  var routePath = null;
  var activeTrip = '';
  var selectedDetail = null;
  var selectedPoint = null;
  /* The view to glide back to when an open detail card is dismissed by a click
     on empty map space. Captured before the first auto-zoom of a selection
     session; invalidated by any manual zoom so a deliberate zoom is never
     silently undone. */
  var returnView = null;
  var detailCardHideTimer = 0;
  var detailImageRequest = 0;
  var sectionImageCache = {};
  var journalImageCache = {};

  var baseCanvasWidth = function () {
    return viewport.clientWidth;
  };

  var baseCanvasHeight = function () {
    return baseCanvasWidth() * 624 / 1200;
  };

  var positionRegionMarkers = function () {
    regionMarkers.forEach(function (marker) {
      var point = projectCoordinate(
        parseFloat(marker.getAttribute('data-map-lat')),
        parseFloat(marker.getAttribute('data-map-lon'))
      );
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      marker.style.left = point.x + '%';
      marker.style.top = point.y + '%';
      var leader = document.createElement('span');
      leader.className = 'travel-map__detail-leader';
      leader.setAttribute('aria-hidden', 'true');
      marker.appendChild(leader);
    });
  };

  var createRouteLayer = function () {
    var namespace = 'http://www.w3.org/2000/svg';
    routeLayer = document.createElementNS(namespace, 'svg');
    routeLayer.setAttribute('class', 'travel-map__route-layer');
    routeLayer.setAttribute('viewBox', '0 0 1200 624');
    routeLayer.setAttribute('preserveAspectRatio', 'none');
    routeLayer.setAttribute('aria-hidden', 'true');
    routePath = document.createElementNS(namespace, 'path');
    routePath.setAttribute('class', 'travel-map__route-path');
    routePath.setAttribute('vector-effect', 'non-scaling-stroke');
    routeLayer.appendChild(routePath);
    canvas.insertBefore(routeLayer, canvas.querySelector('.travel-map__marker'));
  };

  var createDetailPoints = function () {
    var layer = document.createElement('div');
    layer.className = 'travel-map__detail-layer';
    // Number stops in section order, matching the route rather than array order.
    var stopSequence = {};
    Object.keys(TRIPS).forEach(function (tripKey) {
      stopsForTrip(tripKey).forEach(function (stop, order) {
        stopSequence[DETAIL_POINTS.indexOf(stop)] = order + 1;
      });
    });
    DETAIL_POINTS.forEach(function (point, index) {
      var position = projectCoordinate(point[3], point[4]);
      var link = document.createElement('a');
      link.className = 'travel-map__detail travel-map__detail--' + point[0];
      link.href = point[2];
      link.style.left = position.x + '%';
      link.style.top = position.y + '%';
      link.setAttribute('data-map-level', point[0]);
      link.setAttribute('data-map-trip', point[5]);
      link.setAttribute('data-map-point', index.toString());
      link.setAttribute('aria-label', 'Show details for ' + point[1]);
      link.setAttribute('aria-controls', 'travel-map-detail-card');
      link.setAttribute('aria-expanded', 'false');
      link.setAttribute('tabindex', '-1');

      var dot = document.createElement('span');
      dot.className = 'travel-map__detail-dot';
      dot.setAttribute('aria-hidden', 'true');
      var label = document.createElement('span');
      label.className = 'travel-map__detail-label';
      if (point[0] === 'stop' && stopSequence[index]) {
        var number = document.createElement('span');
        number.className = 'travel-map__detail-number';
        number.setAttribute('aria-hidden', 'true');
        number.textContent = stopSequence[index];
        label.appendChild(number);
      }
      label.appendChild(document.createTextNode(point[1]));
      var leader = document.createElement('span');
      leader.className = 'travel-map__detail-leader';
      leader.setAttribute('aria-hidden', 'true');
      link.appendChild(dot);
      link.appendChild(leader);
      link.appendChild(label);
      link.addEventListener('click', function (event) {
        event.preventDefault();
        // Area dots are what phones actually see at the overlay's opening zoom,
        // so they must enter the trip like the region pins do.
        if (point[0] !== 'stop' && stopsForTrip(point[5]).length) {
          selectTripAndEnter(point[5]);
          return;
        }
        // A later stop's 44px halo can cover an earlier dot, so a tap off the
        // labels opens the stop whose dot is nearest (19 Dec 2026).
        var hit = link, nearest = Infinity;
        if (isFullscreen && (event.clientX || event.clientY) && !event.target.closest('.travel-map__detail-label')) {
          detailLinks.forEach(function (other) {
            if (other.getAttribute('tabindex') !== '0' || !other.offsetWidth) return;
            var box = other.getBoundingClientRect();
            var dx = event.clientX - box.left - box.width / 2, dy = event.clientY - box.top - box.height / 2;
            var reach = box.width * (0.5 + 1.15 / 0.72);
            var gap = Math.hypot(dx, dy);
            if (Math.abs(dx) <= reach && Math.abs(dy) <= reach && gap < nearest) { nearest = gap; hit = other; }
          });
        }
        if (hit !== link) { hit.click(); return; }
        showPointDetails(point, link);
      });
      layer.appendChild(link);
      detailLinks.push(link);
    });
    canvas.appendChild(layer);
  };

  var boxesOverlap = function (first, second, padding) {
    return first.left < second.right + padding && first.right + padding > second.left &&
      first.top < second.bottom + padding && first.bottom + padding > second.top;
  };

  var LABEL_DIRECTIONS = [
    { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 },
    { x: 1, y: -1 }, { x: -1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }
  ];
  var LABEL_DISTANCES = [0, 14, 28, 44, 62, 82, 104];

  var makeLabelCandidate = function (markerX, markerY, width, height, direction, distance) {
    var gap = 16 + distance;
    var left = direction.x > 0 ? gap : (direction.x < 0 ? -width - gap : -width / 2);
    var top = direction.y > 0 ? gap : (direction.y < 0 ? -height - gap : -height / 2);
    return {
      left: markerX + left,
      top: markerY + top,
      right: markerX + left + width,
      bottom: markerY + top + height,
      offsetX: left,
      offsetY: top
    };
  };

  var applyLabelCandidate = function (link, label, leader, candidate, width, height) {
    label.style.setProperty('--label-x', candidate.offsetX + 'px');
    label.style.setProperty('--label-y', candidate.offsetY + 'px');
    var centreX = candidate.offsetX + width / 2;
    var centreY = candidate.offsetY + height / 2;
    leader.style.setProperty('--leader-length', Math.hypot(centreX, centreY) + 'px');
    leader.style.setProperty('--leader-angle', Math.atan2(centreY, centreX) + 'rad');
    link.classList.remove('is-label-offscreen');
  };

  var labelList = document.createElement('div');
  labelList.className = 'travel-map__label-list';
  labelList.setAttribute('role', 'group');
  labelList.setAttribute('aria-label', 'Destinations in this view');
  labelList.hidden = true;
  map.appendChild(labelList);

  /* Use real rendered boxes, including controls. Never accept an overlap:
     search the remaining free space, then offer a scrollable list if full. */
  var layoutLabels = function () {
    labelLayoutFrame = labelLayoutTimer = 0;
    labelList.hidden = true;
    labelList.replaceChildren();
    map.classList.remove('is-label-list');
    var regional = detailLevel === 'region';
    var links = (regional ? regionMarkers : detailLinks).filter(function (link) {
      return (regional || link.dataset.mapLevel === detailLevel) &&
        (!activeTrip || link.dataset.mapTrip === activeTrip);
    });
    var labelSelector = regional ? '.travel-map__place' : '.travel-map__detail-label';
    links.forEach(function (link) { link.classList.remove('is-label-offscreen'); });
    if (mobileMapQuery.matches && !isFullscreen) return;
    var bounds = viewport.getBoundingClientRect();
    var occupied = Array.from(map.querySelectorAll('.travel-map__trip-picker, .travel-map__controls, .travel-map__close, .travel-map__regions, .travel-map__status, .travel-map__hint, .travel-map__detail-card')).filter(function (el) {
      return !el.hidden && el.getBoundingClientRect().width && getComputedStyle(el).visibility !== 'hidden';
    }).map(function (el) { return el.getBoundingClientRect(); });
    var obstacles = occupied.slice();
    // In a short view prefer the selected label before fitting its neighbours.
    if (selectedDetail && links.includes(selectedDetail)) {
      links.splice(links.indexOf(selectedDetail), 1);
      links.unshift(selectedDetail);
    }
    // Keep route lines legible. Sample only on a settled view, and allow a
    // crossing when every otherwise valid position would cover the line.
    var route = [];
    if (activeTrip && detailLevel === 'stop' && routePath.getAttribute('d')) {
      var length = routePath.getTotalLength();
      var matrix = routePath.getScreenCTM();
      for (var i = 0; matrix && i <= 128; i++) {
        var p = routePath.getPointAtLength(length * i / 128).matrixTransform(matrix);
        route.push({ left: p.x, right: p.x, top: p.y, bottom: p.y });
      }
    }
    // Keep the full hit area and exact coordinates in a cluster. Only the
    // visible disc shrinks. Reserve its original bounds for label placement.
    var pins = links.map(function (link) { return link.getBoundingClientRect(); });
    occupied.push.apply(occupied, pins);
    var visible = [];
    var failed = false;
    var mapTop = map.getBoundingClientRect().top;
    // Measure all labels before writing any, to avoid a layout per label.
    links.map(function (link) {
      var label = link.querySelector(labelSelector);
      return [link, label, label.getBoundingClientRect()];
    }).forEach(function (m, index) {
      var link = m[0], label = m[1], size = m[2];
      var leader = link.querySelector('.travel-map__detail-leader');
      var rect = pins[index];
      var nearest = pins.reduce(function (distance, other) {
        return rect === other ? distance : Math.min(distance, Math.hypot(other.left - rect.left, other.top - rect.top));
      }, Infinity);
      link.style.setProperty('--pin-scale', Math.min(1, Math.max(0.26, nearest / (rect.width + 4))));
      var x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
        link.classList.add('is-label-offscreen');
        return;
      }
      visible.push(link);
      var width = Math.ceil(size.width), height = Math.ceil(size.height);
      var clear = function (box) {
        return box.left >= bounds.left + 6 && box.right <= bounds.right - 6 &&
          box.top >= bounds.top + 6 && box.bottom <= bounds.bottom - 6 &&
          !occupied.some(function (other) { return boxesOverlap(box, other, 5); });
      };
      var selected, crossing;
      LABEL_DISTANCES.some(function (distance) {
        return LABEL_DIRECTIONS.some(function (direction) {
          var box = makeLabelCandidate(x, y, width, height, direction, distance);
          if (!clear(box)) return false;
          if (distance < 44 && route.some(function (point) { return boxesOverlap(box, point, 4); })) {
            if (!crossing) crossing = box;
            return false;
          }
          selected = box;
          return true;
        });
      });
      if (!selected) selected = crossing;
      // A finite local search can fail while distant space is still available.
      for (var top = bounds.top + 6; !selected && top + height <= bounds.bottom - 6; top += 6) {
        for (var left = bounds.left + 6; left + width <= bounds.right - 6; left += 6) {
          var box = { left: left, top: top, right: left + width, bottom: top + height,
            offsetX: left - x, offsetY: top - y };
          if (clear(box)) { selected = box; break; }
        }
      }
      if (!selected) { failed = true; return; }
      applyLabelCandidate(link, label, leader, selected, width, height);
      occupied.push(selected);
    });
    if (!failed) return;
    // Keep the geographic dots. List every in-view destination in the largest
    // control-free vertical band; scrolling preserves access in short windows.
    var start = bounds.top + 6, best = { top: start, height: 0 };
    obstacles.concat([{ top: bounds.bottom - 6, bottom: bounds.bottom }]).sort(function (a, b) {
      return a.top - b.top;
    }).forEach(function (box) {
      if (box.top - start - 6 > best.height) best = { top: start, height: box.top - start - 6 };
      start = Math.max(start, box.bottom + 6);
    });
    labelList.style.top = (best.top - mapTop) + 'px';
    labelList.style.maxHeight = Math.max(24, best.height) + 'px';
    visible.forEach(function (link) {
      var item = document.createElement('a');
      item.href = regional ? link.querySelector('a').href : link.href;
      item.textContent = regional ? link.querySelector(labelSelector).textContent : DETAIL_POINTS[link.dataset.mapPoint][1];
      item.addEventListener('click', function (event) {
        event.preventDefault();
        if (regional) selectTripAndEnter(link.dataset.mapTrip);
        else link.click();
      });
      labelList.appendChild(item);
    });
    labelList.hidden = false;
    map.classList.add('is-label-list');
  };

  var scheduleLabelLayout = function () {
    busy();
    if (labelLayoutFrame) window.cancelAnimationFrame(labelLayoutFrame);
    if (labelLayoutTimer) window.clearTimeout(labelLayoutTimer);
    /* Collision layout reads every visible label's geometry. Debounce it until
       zoom/pan input settles so touch gestures stay on the compositor path. */
    labelLayoutTimer = window.setTimeout(function () {
      labelLayoutFrame = window.requestAnimationFrame(function () {
        layoutLabels();
        if (!(applyFrame || flyFrame || renderSettleTimer || resizeFrame || detailCardHideTimer || fullscreenCloseTimer)) canvas.setAttribute('data-map-idle', '');
      });
    }, 90);
  };

  var stopsForTrip = function (tripKey) {
    return DETAIL_POINTS.filter(function (point) {
      return point[0] === 'stop' && point[5] === tripKey;
    }).sort(function (first, second) {
      var firstSection = parseInt((first[2].match(/trip-section-(\d+)/) || [0, 0])[1], 10);
      var secondSection = parseInt((second[2].match(/trip-section-(\d+)/) || [0, 0])[1], 10);
      return firstSection - secondSection;
    });
  };

  var renderRoute = function () {
    if (!routePath) return;
    var stops = stopsForTrip(activeTrip);
    if (stops.length < 2) {
      routePath.setAttribute('d', '');
      return;
    }
    var points = stops.map(function (stop) {
      var projected = projectCoordinate(stop[3], stop[4]);
      return { x: projected.x * 12, y: projected.y * 6.24 };
    });
    var path = 'M ' + points[0].x.toFixed(2) + ' ' + points[0].y.toFixed(2);
    for (var index = 1; index < points.length; index += 1) {
      var previous = points[index - 1];
      var next = points[index];
      var distance = Math.hypot(next.x - previous.x, next.y - previous.y);
      var bend = Math.min(14, distance * 0.09);
      var controlX = (previous.x + next.x) / 2;
      var controlY = (previous.y + next.y) / 2 - bend;
      path += ' Q ' + controlX.toFixed(2) + ' ' + controlY.toFixed(2) +
        ' ' + next.x.toFixed(2) + ' ' + next.y.toFixed(2);
    }
    routePath.setAttribute('d', path);
  };

  var updateStatus = function () {
    if (!status) return;
    var count = activeTrip ? stopsForTrip(activeTrip).length : 0;
    status.textContent = count
      ? count + (count === 1 ? ' stop' : ' stops')
      : (detailLevel === 'region' ? 'Select a destination'
        : detailLevel === 'area' ? 'Countries and states' : 'Journal stops');
  };

  var markerMatchesActiveTrip = function (marker) {
    return !activeTrip || marker.getAttribute('data-map-trip') === activeTrip;
  };

  /* focus() on an unrendered element is a silent no-op that leaves focus on
     <body>. offsetParent alone cannot answer "is this rendered": it goes null
     for display: none but stays set through visibility: hidden — and the
     detail links hide via visibility, so a focus fallback gated on
     offsetParent was dead for exactly the elements it was written for. */
  var canReceiveFocus = function (element) {
    if (!element || typeof element.focus !== 'function') return false;
    if (element.offsetParent === null) return false;
    return window.getComputedStyle(element).visibility !== 'hidden';
  };

  var syncDetailTabStops = function () {
    detailLinks.forEach(function (link) {
      var matchesLevel = link.getAttribute('data-map-level') === detailLevel;
      var matchesTrip = !activeTrip || link.getAttribute('data-map-trip') === activeTrip;
      link.setAttribute('tabindex', matchesLevel && matchesTrip ? '0' : '-1');
    });
    // Keyboard and pointer availability use the same level/trip predicate.
    regionMarkers.forEach(function (marker) {
      marker.firstElementChild.setAttribute('tabindex',
        detailLevel === 'region' && markerMatchesActiveTrip(marker) ? '0' : '-1');
    });
  };

  var updateDetailLevel = function () {
    // A tall phone already needs over 4x zoom to fill the screen. It should
    // still open at region level, with individual stops a deliberate zoom away.
    var zoom = isFullscreen && !activeTrip ? scale / minScale : scale;
    var nextLevel = zoom >= STOP_SCALE ? 'stop' : (zoom >= AREA_SCALE ? 'area' : 'region');
    if (nextLevel === detailLevel) return;
    detailLevel = nextLevel;
    canvas.setAttribute('data-map-detail', detailLevel);
    /* A detail card outlives the marker it describes: zooming out past that
       marker's level leaves the card reading "Stop 3 of 5" while the marker
       itself is no longer rendered, and closing it then had nowhere to return
       focus. Drop the selection when its own level goes away. */
    if (selectedDetail && selectedDetail.getAttribute('data-map-level') !== detailLevel) {
      closePointDetails(false, true);
    }
    syncDetailTabStops();
    updateStatus();
  };

  var clamp = function () {
    scale = Math.min(maxScale(), Math.max(minScale, scale));
    var minX = viewport.clientWidth - baseCanvasWidth() * scale;
    var minY = viewport.clientHeight - baseCanvasHeight() * scale;
    tx = Math.min(0, Math.max(minX, tx));
    ty = Math.min(0, Math.max(minY, ty));
  };

  /* Keep transforms on the compositor while the map moves, then commit most
     or all of the zoom into the SVG's CSS dimensions. This prompts a sharp
     vector rerender without making every gesture pay layout/paint costs. */
  var settleRenderScale = function () {
    renderSettleTimer = 0;
    var width = baseCanvasWidth();
    var maxLayoutScale = width ? Math.max(1, 7200 / width) : scale;
    committedScale = Math.min(scale, maxLayoutScale);
    canvas.style.width = (committedScale * 100) + '%';
    canvas.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + (scale / committedScale) + ')';
    canvas.style.setProperty('--map-scale', scale / committedScale);
    viewport.classList.remove('is-map-interacting');
    scheduleLabelLayout();
  };

  var scheduleRenderSettle = function () {
    viewport.classList.add('is-map-interacting');
    if (renderSettleTimer) window.clearTimeout(renderSettleTimer);
    renderSettleTimer = window.setTimeout(settleRenderScale, 120);
  };

  var apply = function () {
    applyFrame = 0;
    clamp();
    var zoomed = scale > 1.001;
    var transientScale = scale / committedScale;
    if (mapImage) mapImage.style.opacity = Math.min(1, Math.max(0.26, 10500 / (scale * baseCanvasWidth())));
    canvas.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + transientScale + ')';
    canvas.style.setProperty('--map-scale', transientScale);
    scheduleRenderSettle();
    updateDetailLevel();
    scheduleLabelLayout();
    viewport.classList.toggle('is-zoomed', zoomed);
    /* While zoomed the map owns touch gestures; at rest the page scrolls. */
    viewport.style.touchAction = isFullscreen || scale > minScale + 0.001 ? 'none' : 'pan-y';
    if (zoomInBtn) zoomInBtn.disabled = scale >= maxScale() - 0.001;
    if (zoomOutBtn) zoomOutBtn.disabled = scale <= minScale + 0.001;
    if (resetBtn && resetBtn.hidden) resetBtn.hidden = false;
  };

  var scheduleApply = function () {
    busy();
    if (applyFrame) return;
    applyFrame = window.requestAnimationFrame(apply);
  };

  /* Phones open the map as a full-screen overlay and never see the tiny
     letterboxed world strip: the overlay's zoom-out floor is the scale that
     fills the screen height, which already reads as country-level detail. */
  var fitHeightScale = function () {
    var height = baseCanvasHeight();
    if (!height) return MIN_SCALE;
    return Math.min(maxScale(), viewport.clientHeight / height);
  };

  var REGION_VIEWS = {
    americas: { lat: 41, lon: -98, scale: 5 },
    europe: { lat: 49.6, lon: 5.5, scale: 8 },
    asia: { lat: 29.5, lon: 122, scale: 6 },
    australia: { lat: -33.2, lon: 132.7, scale: 6 }
  };
  var OPENING_VIEW = { lat: 28, lon: 123 };

  var viewFor = function (lat, lon, targetScale) {
    targetScale = Math.min(maxScale(), Math.max(minScale, targetScale));
    var point = projectCoordinate(lat, lon);
    var width = baseCanvasWidth();
    var height = baseCanvasHeight();
    var targetTx = viewport.clientWidth / 2 - point.x / 100 * width * targetScale;
    var targetTy = viewport.clientHeight / 2 - point.y / 100 * height * targetScale;
    targetTx = Math.min(0, Math.max(viewport.clientWidth - width * targetScale, targetTx));
    targetTy = Math.min(0, Math.max(viewport.clientHeight - height * targetScale, targetTy));
    return { scale: targetScale, tx: targetTx, ty: targetTy };
  };

  var stopFly = function () {
    // Also drop a pending trip-entry card.
    window.clearTimeout(tripEntryTimer);
    if (flyFrame) {
      window.cancelAnimationFrame(flyFrame);
      flyFrame = 0;
    }
  };

  /* Glide to an explicit scale/tx/ty. apply() clamps every frame, so a caller
     may bias the destination (e.g. clear of the detail card) without pushing
     the canvas past its bounds. Reduced motion resolves instantly. */
  var animateView = function (target) {
    busy();
    stopFly();
    if (reducedMotionQuery.matches) {
      scale = target.scale;
      tx = target.tx;
      ty = target.ty;
      apply();
      return;
    }
    var from = { scale: scale, tx: tx, ty: ty };
    var start = null;
    var DURATION = 520;
    var step = function (now) {
      if (start === null) start = now;
      var t = Math.min(1, (now - start) / DURATION);
      var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      scale = from.scale + (target.scale - from.scale) * eased;
      tx = from.tx + (target.tx - from.tx) * eased;
      ty = from.ty + (target.ty - from.ty) * eased;
      apply();
      flyFrame = t < 1 ? window.requestAnimationFrame(step) : 0;
    };
    flyFrame = window.requestAnimationFrame(step);
  };

  var flyTo = function (lat, lon, targetScale, tyOffset, txOffset) {
    var target = viewFor(lat, lon, targetScale);
    // Nudge the destination; apply() clamps every frame, so the offset cannot
    // push the canvas past its bounds.
    target.tx += txOffset || 0;
    target.ty += tyOffset || 0;
    animateView(target);
  };

  // Fit the projected bounds, not the average location. A cluster close to
  // one end of a trip otherwise pushes the farthest stop outside the frame.
  var tripView = function (tripKey, sheetHeight) {
    var left = 1, right = 0, top = 1, bottom = 0;
    stopsForTrip(tripKey).forEach(function (stop) {
      var point = projectCoordinate(stop[3], stop[4]);
      left = Math.min(left, point.x / 100);
      right = Math.max(right, point.x / 100);
      top = Math.min(top, point.y / 100);
      bottom = Math.max(bottom, point.y / 100);
    });
    var width = baseCanvasWidth(), height = baseCanvasHeight();
    var availableWidth = isFullscreen ? width - 132 : width * 0.62;
    // The phone sheet occupies the bottom of the map. Fit between its top
    // and the picker, keeping both endpoints visible as the reader steps.
    var availableHeight = sheetHeight
      ? viewport.clientHeight - sheetHeight - 274
      : viewport.clientHeight - (isFullscreen ? 340 : 112);
    var targetScale = Math.min(
      right > left ? availableWidth / (width * (right - left)) : 10500 / width,
      bottom > top ? availableHeight / (height * (bottom - top)) : 10500 / width
    );
    // The world outline is intentionally simplified. Leave enough coastline
    // for context on longer trips but allow short itineraries to zoom closer.
    if (right - left > 0.012) targetScale = Math.min(targetScale, 21000 / width);
    targetScale = Math.min(maxScale(), Math.max(STOP_SCALE + 0.45, targetScale));
    return {
      scale: targetScale,
      tx: (width - (left + right) * width * targetScale) / 2,
      ty: (viewport.clientHeight - (top + bottom) * height * targetScale) / 2 +
        (sheetHeight ? (82 - sheetHeight) / 2 : 0)
    };
  };

  var fitTrip = function (tripKey) {
    var sheetHeight = isFullscreen && detailCard && !detailCard.hidden ? detailCard.offsetHeight : 0;
    animateView(tripView(tripKey, sheetHeight));
  };

  var closePointDetails = function (returnFocus, immediate) {
    /* Ending a selection also ends its return-glide contract. Callers that want
       to glide back (an outside click) read returnView into a local first. */
    returnView = null;
    if (detailCardHideTimer) window.clearTimeout(detailCardHideTimer);
    detailCardHideTimer = 0;
    var focusTarget = selectedDetail;
    if (selectedDetail) {
      selectedDetail.classList.remove('is-selected');
      selectedDetail.setAttribute('aria-expanded', 'false');
    }
    selectedDetail = null;
    selectedPoint = null;
    if (!detailCard || detailCard.hidden) return;
    detailCard.classList.remove('is-visible');
    var finish = function () {
      detailCard.hidden = true;
      scheduleLabelLayout();
      detailCardHideTimer = 0;
    };
    if (immediate === true || reducedMotionQuery.matches) finish();
    else {
      busy();
      detailCardHideTimer = window.setTimeout(finish, 180);
    }
    /* The link we came from may no longer be rendered — zooming out past its
       detail level leaves it visibility: hidden, and focus() on such an element
       is a silent no-op that drops focus to <body>. Fall back to a control that
       is always present. */
    if (returnFocus) {
      if (canReceiveFocus(focusTarget)) focusTarget.focus();
      else if (isFullscreen && closeBtn) closeBtn.focus();
      else if (viewport && typeof viewport.focus === 'function') viewport.focus();
    }
  };

  var setActiveTrip = function (tripKey, shouldFly) {
    if (tripKey && !TRIPS[tripKey]) return;
    if (activeTrip !== tripKey) closePointDetails(false, true);
    activeTrip = tripKey;
    canvas.classList.toggle('is-trip-selected', Boolean(activeTrip));
    detailLinks.forEach(function (link) {
      link.classList.toggle('is-trip-active', Boolean(activeTrip) &&
        link.getAttribute('data-map-trip') === activeTrip);
    });
    regionMarkers.forEach(function (marker) {
      var active = Boolean(activeTrip) && marker.getAttribute('data-map-trip') === activeTrip;
      marker.classList.toggle('is-trip-active', active);
      marker.firstElementChild.setAttribute('aria-expanded', String(active));
    });
    if (tripPicker && tripPicker.value !== activeTrip) tripPicker.value = activeTrip;
    setActiveRegion('');
    renderRoute();
    updateDetailLevel();
    syncDetailTabStops();
    updateStatus();
    scheduleLabelLayout();
    if (shouldFly && activeTrip) fitTrip(activeTrip);
  };

  var keepSelectedClearOfCard = function (link) {
    if (!isFullscreen || !detailCard || detailCard.hidden) return;
    var dot = link.querySelector('.travel-map__detail-dot');
    if (!dot) return;
    var dotRect = dot.getBoundingClientRect();
    var cardRect = detailCard.getBoundingClientRect();
    var safeBottom = cardRect.top - 28;
    if (dotRect.bottom > safeBottom) {
      ty -= dotRect.bottom - safeBottom;
      scheduleApply();
    }
  };

  /* Parse each journal once, keeping only each section's photo, so later stops
     from the same trip open without another parse mid-flight. */
  var loadJournalImages = function (pageHref) {
    return journalImageCache[pageHref] || (journalImageCache[pageHref] = window.fetch(pageHref, { credentials: 'same-origin' })
      .then(function (response) {
        if (!response.ok) throw new Error('Unable to load journal section');
        return response.text().then(function (markup) {
          var images = {};
          var mediaSelector = 'img.content-image, video[poster], video[data-poster], img';
          new window.DOMParser().parseFromString(markup, 'text/html').querySelectorAll('h2[id^="trip-section-"]').forEach(function (heading) {
            var section = heading.closest('.guangzhou-day');
            var media = section && section.querySelector(mediaSelector);
            var sibling = heading.nextElementSibling;
            while (!media && sibling && !sibling.matches('h2[id^="trip-section-"]')) {
              media = sibling.matches(mediaSelector) ? sibling : sibling.querySelector(mediaSelector);
              sibling = sibling.nextElementSibling;
            }
            if (media) images[heading.id] = {
              src: new URL(media.getAttribute('src') || media.getAttribute('poster') || media.getAttribute('data-poster'), response.url).href,
              alt: media.getAttribute('alt') || media.getAttribute('aria-label')
            };
          });
          return images;
        });
      }));
  };

  var loadSectionImage = function (point) {
    var targetParts = point[2].split('#');
    var cacheKey = point[2];
    if (sectionImageCache[cacheKey]) return sectionImageCache[cacheKey];
    sectionImageCache[cacheKey] = loadJournalImages(targetParts[0])
      .then(function (images) {
        var image = images[targetParts[1]];
        if (!image) throw new Error('Journal section has no photograph');
        return { src: image.src, alt: image.alt || point[1] + ' travel photograph' };
      })
      .catch(function () {
        return {
          src: TRIPS[point[5]].image,
          alt: TRIPS[point[5]].imageAlt
        };
      });
    return sectionImageCache[cacheKey];
  };

  var linkForPoint = function (point) {
    var pointIndex = DETAIL_POINTS.indexOf(point);
    for (var i = 0; i < detailLinks.length; i += 1) {
      if (parseInt(detailLinks[i].getAttribute('data-map-point'), 10) === pointIndex) return detailLinks[i];
    }
    return null;
  };

  /* Clamp at the route ends rather than wrapping: a trip is a linear sequence,
     so disabled controls read more clearly than a jump from last back to first.
     From a region (not itself a stop) forward still enters the route at stop 1. */
  var updateStepControls = function (stops, stopIndex) {
    if (!detailCardPrev || !detailCardNext) return;
    var hasSteps = stops.length > 1;
    detailCardPrev.parentElement.hidden = !hasSteps;
    detailCardPrev.disabled = !hasSteps || stopIndex <= 0;
    detailCardNext.disabled = !hasSteps || (stopIndex >= 0 && stopIndex >= stops.length - 1);
  };

  var stepDetail = function (delta) {
    if (!selectedPoint) return;
    var stops = stopsForTrip(selectedPoint[5]);
    if (stops.length < 2) return;
    var index = stops.indexOf(selectedPoint);
    var nextIndex = index < 0 ? (delta > 0 ? 0 : -1) : index + delta;
    if (nextIndex < 0 || nextIndex >= stops.length) return;
    var targetLink = linkForPoint(stops[nextIndex]);
    if (targetLink) showPointDetails(stops[nextIndex], targetLink);
  };

  /* Tapping a trip's region pin enters the trip like the picker does: fly to
     fit its stops, then reveal the first stop's detail card once the flight
     lands at stop level (showing it earlier would be closed by the detail-
     level change mid-flight). The activeTrip guard drops the deferred card if
     the visitor has reset, closed the overlay, or chosen another trip. */
  var tripEntryTimer = 0;
  var selectTripAndEnter = function (tripKey, key) {
    var stops = stopsForTrip(tripKey);
    // Record the pre-entry view before the fit begins so a later outside click
    // can glide back to it. setActiveTrip's own close clears returnView, so
    // re-establish it afterwards; the deferred first-stop card then keeps this
    // value rather than overwriting it with the post-fit view.
    var entryView = { scale: scale, tx: tx, ty: ty, trip: activeTrip };
    closePointDetails(false, true);
    setActiveTrip(tripKey, true);
    if (!stops.length) return;
    returnView = entryView;
    if (key) viewport.focus({ preventScroll: true });
    window.clearTimeout(tripEntryTimer);
    tripEntryTimer = window.setTimeout(function () {
      if (activeTrip !== tripKey) return;
      var firstStopLink = linkForPoint(stops[0]);
      if (firstStopLink) showPointDetails(stops[0], firstStopLink);
      // Enter or Space hid the pin that had focus; carry it to the card.
      if (key && !detailCard.hidden) detailCardClose.focus();
    }, reducedMotionQuery.matches ? 0 : 560);
  };

  var showPointDetails = function (point, link) {
    if (!detailCard || !TRIPS[point[5]]) return;
    if (detailCardHideTimer) window.clearTimeout(detailCardHideTimer);
    detailCardHideTimer = 0;
    if (selectedDetail && selectedDetail !== link) {
      selectedDetail.classList.remove('is-selected');
      selectedDetail.setAttribute('aria-expanded', 'false');
    }
    if (activeTrip !== point[5]) {
      var previous = { scale: scale, tx: tx, ty: ty, trip: activeTrip };
      setActiveTrip(point[5], false);
      returnView = previous;
    }
    selectedDetail = link;
    selectedPoint = point;
    link.classList.add('is-selected');
    link.setAttribute('aria-expanded', 'true');

    var trip = TRIPS[point[5]];
    var stops = stopsForTrip(point[5]);
    var stopIndex = stops.indexOf(point);
    updateStepControls(stops, stopIndex);
    detailCardPosition.textContent = point[0] === 'stop'
      ? 'Stop ' + (stopIndex + 1) + ' of ' + stops.length + ' · ' + trip.title
      : 'Region · ' + trip.title;
    detailCardTitle.textContent = point[1];
    detailCardMeta.textContent = trip.dates;
    detailImageRequest += 1;
    var imageRequest = detailImageRequest;
    detailCard.classList.add('is-image-loading');
    detailCardImage.removeAttribute('src');
    detailCardImage.alt = point[1] + ' journal photograph';
    loadSectionImage(point).then(function (image) {
      if (imageRequest !== detailImageRequest || selectedDetail !== link) return;
      /* Clear the loading state on failure too: a 404 (hosts that do not
         rewrite extensionless URLs) left the card stuck at opacity 0.24. */
      var settleImage = function () {
        detailCard.classList.remove('is-image-loading');
        detailCardImage.onload = null;
        detailCardImage.onerror = null;
      };
      detailCardImage.onload = settleImage;
      detailCardImage.onerror = settleImage;
      detailCardImage.src = image.src;
      detailCardImage.alt = image.alt;
    });
    detailCardLink.href = point[2];
    detailCardLink.setAttribute('aria-label', 'Open ' + point[1] + ' in the ' + trip.title + ' journal');
    var showsOnLeft = parseFloat(link.style.left) > 50;
    detailCard.classList.toggle('is-left', showsOnLeft);
    detailCard.hidden = false;
    if (point[0] === 'stop') {
      if (returnView === null) returnView = { scale: scale, tx: tx, ty: ty, trip: activeTrip };
      // Keep the route stationary when stepping through it on a phone. If a
      // reader explicitly zoomed closer, follow the selected stop at that zoom.
      var overview = tripView(point[5]);
      if (isFullscreen && scale <= overview.scale + 0.01) {
        fitTrip(point[5]);
      } else {
        var clearOffsetY = isFullscreen ? -Math.min(viewport.clientHeight * 0.12, 100) : 0;
        var clearOffsetX = isFullscreen ? 0
          : (showsOnLeft ? 1 : -1) * Math.min(viewport.clientWidth * 0.2, 180);
        flyTo(point[3], point[4], Math.max(scale, overview.scale * 1.2), clearOffsetY, clearOffsetX);
      }
    }
    scheduleLabelLayout();
    window.requestAnimationFrame(function () {
      detailCard.classList.add('is-visible');
      keepSelectedClearOfCard(link);
    });
  };

  var setActiveRegion = function (key) {
    if (!regionsBar) return;
    Array.prototype.forEach.call(regionsBar.querySelectorAll('[data-map-region]'), function (button) {
      button.classList.toggle('is-active', button.getAttribute('data-map-region') === key);
    });
  };

  /* The desktop atlas opens on a restrained crop that removes the unused
     polar margin while keeping every journal region visible. The phone
     overlay opens fit-to-height over East Asia instead. */
  var resetView = function () {
    stopFly();
    if (isFullscreen) {
      minScale = fitHeightScale();
      var opening = viewFor(OPENING_VIEW.lat, OPENING_VIEW.lon, minScale);
      scale = opening.scale;
      tx = opening.tx;
      ty = opening.ty;
      setActiveRegion('');
      apply();
      return;
    }
    var useDesktopCrop = window.matchMedia('(min-width: 981px)').matches;
    minScale = useDesktopCrop ? DESKTOP_INITIAL_SCALE : MIN_SCALE;
    scale = minScale;
    tx = useDesktopCrop ? (viewport.clientWidth - baseCanvasWidth() * scale) / 2 : 0;
    ty = useDesktopCrop ? -baseCanvasHeight() * .07 : 0;
    scheduleApply();
  };

  var finishFullscreenClose = function () {
    if (fullscreenCloseTimer) window.clearTimeout(fullscreenCloseTimer);
    fullscreenCloseTimer = 0;
    map.classList.remove('is-fullscreen', 'is-fullscreen-visible');
    map.removeAttribute('role');
    map.removeAttribute('aria-modal');
    map.removeAttribute('aria-label');
    map.removeAttribute('aria-hidden');
    document.body.classList.remove('is-map-fullscreen');
    resetView();
  };

  var openFullscreen = function (event) {
    if (isFullscreen) return;
    if (fullscreenCloseTimer) {
      window.clearTimeout(fullscreenCloseTimer);
      fullscreenCloseTimer = 0;
    }
    /* The full vector map stays out of the phone's initial critical path, then
       starts fetching as soon as the visitor asks to open the overlay. */
    if (mapImage) {
      mapImage.fetchPriority = 'low';
      mapImage.loading = 'eager';
    }
    isFullscreen = true;
    lastFocused = event && event.currentTarget === teaser ? teaser : document.activeElement;
    map.classList.add('is-fullscreen');
    map.setAttribute('role', 'dialog');
    map.setAttribute('aria-modal', 'true');
    map.setAttribute('aria-label', 'Interactive travel map');
    map.removeAttribute('aria-hidden');
    document.body.classList.add('is-map-fullscreen');
    /* Overlay layout must settle before the fit-to-height floor is measured. */
    busy();
    window.requestAnimationFrame(function () {
      resetView();
      /* A fast selector change can land before this first layout frame on a
         throttled/mobile browser. Preserve that choice instead of letting the
         delayed opening reset strand its route outside the viewport. */
      if (activeTrip) fitTrip(activeTrip);
      if (closeBtn) closeBtn.focus();
      window.requestAnimationFrame(function () {
        map.classList.add('is-fullscreen-visible');
      });
    });
  };

  var closeFullscreen = function (immediate) {
    if (!isFullscreen) {
      if (immediate === true && fullscreenCloseTimer) finishFullscreenClose();
      return;
    }
    isFullscreen = false;
    stopFly();
    map.classList.remove('is-fullscreen-visible');
    map.setAttribute('aria-hidden', 'true');
    setActiveTrip('', false);
    closePointDetails(false, true);
    setActiveRegion('');
    /* lastFocused is usually the teaser, display:none above 520px: after a
       rotation focus fell to <body>. Restore only to something rendered. */
    if (canReceiveFocus(lastFocused)) {
      lastFocused.focus();
    } else if (map && typeof map.focus === 'function') {
      /* A plain div is not focusable, so make it programmatically focusable
         first; -1 keeps it out of the Tab order. */
      map.setAttribute('tabindex', '-1');
      map.focus();
    }
    lastFocused = null;
    if (immediate === true || reducedMotionQuery.matches) finishFullscreenClose();
    else {
      busy();
      fullscreenCloseTimer = window.setTimeout(finishFullscreenClose, 220);
    }
  };

  /* Zoom keeping the viewport point (px, py) anchored. */
  var zoomAt = function (px, py, nextScale) {
    nextScale = Math.min(maxScale(), Math.max(minScale, nextScale));
    var ratio = nextScale / scale;
    tx = px - (px - tx) * ratio;
    ty = py - (py - ty) * ratio;
    scale = nextScale;
    /* Fully zoomed out returns to the opening composition. */
    if (!isFullscreen && scale <= minScale + 0.001) {
      tx = (viewport.clientWidth - baseCanvasWidth() * scale) / 2;
      ty = minScale > MIN_SCALE ? -baseCanvasHeight() * .07 : 0;
    }
    scheduleApply();
  };

  var zoomAtCenter = function (factor) {
    zoomAt(viewport.clientWidth / 2, viewport.clientHeight / 2, scale * factor);
  };

  controls.addEventListener('click', function (event) {
    var button = event.target.closest('[data-map-zoom]');
    if (!button) return;
    /* A manual zoom must not be overwritten by an in-flight fly-to. */
    stopFly();
    // A manual zoom invalidates the pending return-glide.
    returnView = null;
    var mode = button.getAttribute('data-map-zoom');
    if (mode === 'in') zoomAtCenter(BUTTON_STEP);
    else if (mode === 'out') zoomAtCenter(1 / BUTTON_STEP);
    else {
      setActiveTrip('', false);
      closePointDetails(false, true);
      resetView();
    }
  });

  if (teaser) {
    teaser.addEventListener('click', openFullscreen);
    setTeaserRoute(teaser);
    if (!reducedMotionQuery.matches) {
      var teaserReplayTimer = 0;
      var teaserInView = false;
      var playTeaser = function () {
        window.clearTimeout(teaserReplayTimer);
        teaser.classList.remove('is-previewing');
        void teaser.offsetWidth;
        if (teaserInView) teaser.classList.add('is-previewing');
      };
      var setTeaserVisibility = function (visible) {
        if (visible === teaserInView) return;
        teaserInView = visible;
        window.clearTimeout(teaserReplayTimer);
        if (visible) playTeaser();
        else teaser.classList.remove('is-previewing');
      };
      teaser.addEventListener('animationend', function (event) {
        if (event.target !== teaser || event.animationName !== 'travel-teaser-lift' || !teaserInView) return;
        teaserReplayTimer = window.setTimeout(playTeaser, 5000);
      });
      if ('IntersectionObserver' in window) {
        var teaserObserver = new window.IntersectionObserver(function (entries) {
          setTeaserVisibility(entries[0].intersectionRatio >= 0.55);
        }, { threshold: [0, 0.55] });
        teaserObserver.observe(teaser);
      } else {
        setTeaserVisibility(true);
      }
    }
  }
  if (closeBtn) closeBtn.addEventListener('click', closeFullscreen);
  // Restore the context the reader came from, including a chosen itinerary.
  var dismissDetailCard = function (returnFocus) {
    var restore = returnView;
    var focusStop = returnFocus && restore && restore.trip;
    closePointDetails(focusStop);
    setActiveTrip(restore && restore.trip || '', false);
    if (restore) animateView(restore);
    if (returnFocus && !focusStop && tripPicker) tripPicker.focus({ preventScroll: true });
  };
  if (detailCardClose) detailCardClose.addEventListener('click', function () { dismissDetailCard(true); });
  if (detailCardPrev) detailCardPrev.addEventListener('click', function () { stepDetail(-1); });
  if (detailCardNext) detailCardNext.addEventListener('click', function () { stepDetail(1); });
  if (tripPicker) {
    tripPicker.addEventListener('change', function () {
      closePointDetails(false, true);
      if (!tripPicker.value) {
        setActiveTrip('', false);
        resetView();
        return;
      }
      setActiveTrip(tripPicker.value, true);
    });
  }
  /* pointerup avoids iOS hover-only first taps; dragMoved protects pans. */
  regionMarkers.forEach(function (marker) {
    // Keep journal previews inside the map, above or below the pin so the
    // destination name and nearby east/west neighbours stay clickable.
    var placePreview = function () {
      if (isFullscreen || detailLevel !== 'region') return;
      var preview = marker.querySelector('.travel-map__marker-label');
      var bounds = viewport.getBoundingClientRect();
      var pin = marker.getBoundingClientRect();
      var w = preview.offsetWidth, h = preview.offsetHeight;
      var x = Math.max(bounds.left + 4, Math.min(bounds.right - w - 4, pin.left + (pin.width - w) / 2));
      var y = pin.top - bounds.top >= h + 18 ? pin.top - h - 14 : pin.bottom + 14;
      preview.style.left = (x - pin.left) + 'px';
      preview.style.top = (Math.min(y, bounds.bottom - h - 4) - pin.top + h / 2) + 'px';
    };
    marker.addEventListener('pointerenter', placePreview);
    marker.addEventListener('focusin', placePreview);
    var enterMarkerTrip = function (event) {
      if (dragMoved || event.target.closest('a')) return;
      var tripKey = marker.getAttribute('data-map-trip');
      if (!TRIPS[tripKey]) return;
      event.preventDefault();
      selectTripAndEnter(tripKey, event.key);
    };
    marker.addEventListener('pointerup', enterMarkerTrip);
    marker.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') enterMarkerTrip(event);
    });
  });
  if (regionsBar) {
    regionsBar.addEventListener('click', function (event) {
      var button = event.target.closest('[data-map-region]');
      if (!button) return;
      var view = REGION_VIEWS[button.getAttribute('data-map-region')];
      if (!view) return;
      setActiveTrip('', false);
      closePointDetails(false, true);
      setActiveRegion(button.getAttribute('data-map-region'));
      flyTo(view.lat, view.lon, Math.min(view.scale, minScale * 1.9));
    });
  }

  /* The overlay is a modal dialog: Escape closes it and Tab stays inside. */
  document.addEventListener('keydown', function (event) {
    var isEscape = event.key === 'Escape';
    if (isEscape && selectedDetail) {
      event.preventDefault();
      dismissDetailCard(true);
      return;
    }
    if (!isFullscreen) return;
    if (isEscape) {
      event.preventDefault();
      closeFullscreen();
      return;
    }
    if (event.key !== 'Tab') return;
    /* canReceiveFocus, not bare offsetParent: the detail links hide via
       visibility, which offsetParent cannot see, so all ~68 hidden links used
       to pass this filter and only their DOM position kept the wrap targets
       visible. Filter on what can actually take focus. */
    var focusables = Array.prototype.filter.call(
      map.querySelectorAll('a[href], button:not([disabled]):not([hidden]), [tabindex="0"]'),
      canReceiveFocus
    );
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (!map.contains(document.activeElement)) {
      /* Focus can leave the overlay by clicking a non-focusable region (the map
         canvas), landing on <body>. Without this branch the next Tab escapes to
         the page behind the modal; pull it back in, matching the lightbox and
         mobile-nav traps. */
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  /* Leaving the phone breakpoint (e.g. rotating to landscape past 520px)
     returns to the inline map so the overlay never strands itself. */
  var handleMobileChange = function (event) {
    if (!event.matches) closeFullscreen(true);
  };
  mobileMapQuery.addEventListener('change', handleMobileChange);

  /* Wheel and trackpad scrolling zoom around the pointer. Once the map reaches
     either limit, that same-direction gesture returns to normal page scroll. */
  viewport.addEventListener('wheel', function (event) {
    var nextScale = Math.min(maxScale(), Math.max(minScale, scale * Math.exp(-event.deltaY * 0.0018)));
    if (Math.abs(nextScale - scale) < 0.001) return;
    event.preventDefault();
    stopFly();
    returnView = null;
    var rect = viewport.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, nextScale);
  }, { passive: false });

  viewport.addEventListener('dblclick', function (event) {
    event.preventDefault();
    returnView = null;
    var rect = viewport.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, scale * 1.6);
  });

  /* Drag to pan + two-pointer pinch. */
  var pointers = new Map();
  var pinchStart = null;
  var dragMoved = false;
  var dragDistance = 0;

  var pinchInfo = function () {
    var pts = Array.from(pointers.values());
    return {
      dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2
    };
  };

  /* iOS Safari does not reliably fire dblclick for touch, so double-tap
     zoom is detected from the pointer stream instead. */
  var lastTap = { time: 0, x: 0, y: 0 };

  /* The controls, close button, region bar and trip picker are all siblings of
     the viewport, so none of these viewport listeners can ever see them as a
     target. The guards that used to test for them here were unreachable, and
     they hid the fact that a zoom press never reaches stopFly. */
  viewport.addEventListener('pointerdown', function (event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    stopFly();
    if (event.pointerType === 'touch' && pointers.size === 0) {
      var tapGap = event.timeStamp - lastTap.time;
      if (tapGap > 0 && tapGap < 350 &&
          Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30) {
        lastTap.time = 0;
        returnView = null;
        var tapRect = viewport.getBoundingClientRect();
        zoomAt(event.clientX - tapRect.left, event.clientY - tapRect.top, scale * 1.8);
      } else {
        lastTap = { time: event.timeStamp, x: event.clientX, y: event.clientY };
      }
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      var info = pinchInfo();
      pinchStart = { dist: info.dist, scale: scale };
    }
    if (pointers.size === 1) { dragMoved = false; dragDistance = 0; }
    /* Capture only once a pinch (or, below, a real drag) starts: capturing
       on every press retargets the eventual click to the viewport, which
       silently swallowed marker and journal-link taps while zoomed. */
    if (pointers.size === 2) viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener('pointermove', function (event) {
    var prev = pointers.get(event.pointerId);
    if (!prev) return;
    var next = { x: event.clientX, y: event.clientY };

    if (pointers.size === 2 && pinchStart) {
      returnView = null;
      pointers.set(event.pointerId, next);
      var info = pinchInfo();
      var rect = viewport.getBoundingClientRect();
      zoomAt(info.cx - rect.left, info.cy - rect.top, pinchStart.scale * (info.dist / pinchStart.dist));
      return;
    }

    if (pointers.size === 1 && scale > 1.001) {
      tx += next.x - prev.x;
      ty += next.y - prev.y;
      dragDistance += Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y);
      /* Threshold keeps a slightly-jittery tap on a marker working. */
      if (dragDistance > 5 && !dragMoved) {
        returnView = null;
        dragMoved = true;
        viewport.setPointerCapture(event.pointerId);
      }
      pointers.set(event.pointerId, next);
      scheduleApply();
    }
  });

  var releasePointer = function (event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = null;
    /* The drag's own click (if any) fires synchronously after pointerup;
       clear the flag afterwards so it can't swallow a later, unrelated click. */
    window.setTimeout(function () { dragMoved = false; }, 0);
  };
  viewport.addEventListener('pointerup', releasePointer);
  viewport.addEventListener('pointercancel', releasePointer);

  /* A pan drag must not activate the marker/link underneath on release. */
  viewport.addEventListener('click', function (event) {
    if (!dragMoved) return;
    dragMoved = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  /* A non-drag click on empty map space dismisses an open detail card and, if
     the visitor has not manually zoomed since the auto-zoom, glides back to the
     pre-selection view. Clicks on a marker, detail dot, or their popup links
     run their own select/navigate handlers instead. The capture-phase guard
     above has already swallowed a pan-release click before this fires. */
  viewport.addEventListener('click', function (event) {
    if (dragMoved || !selectedDetail) return;
    if (event.target.closest('.travel-map__detail, .travel-map__marker')) return;
    dismissDetailCard(false);
  });

  /* Keyboard focus moving to an off-screen marker: the browser nudges
     scrollLeft/scrollTop on the overflow-hidden viewport, which desyncs the
     transform. Undo that and pan the marker into view instead. */
  viewport.addEventListener('focusin', function (event) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    var marker = event.target.closest('.travel-map__marker, .travel-map__detail');
    if (!marker || scale <= 1.001 || pointers.size) return;
    var transientScale = scale / committedScale;
    var markerX = marker.offsetLeft * transientScale + tx;
    var markerY = marker.offsetTop * transientScale + ty;
    var pad = 40;
    if (markerX < pad) tx += pad - markerX;
    else if (markerX > viewport.clientWidth - pad) tx -= markerX - (viewport.clientWidth - pad);
    if (markerY < pad) ty += pad - markerY;
    else if (markerY > viewport.clientHeight - pad) ty -= markerY - (viewport.clientHeight - pad);
    scheduleApply();
  });

  /* The boxed inline map ignores height-only (URL-bar) resizes; orientation
     changes move the overlay's fit-to-height floor. */
  var resizeFrame = 0, resizeWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    if (resizeFrame || (!isFullscreen && window.innerWidth === resizeWidth)) return;
    busy();
    resizeFrame = window.requestAnimationFrame(function () {
      resizeFrame = 0;
      resizeWidth = window.innerWidth;
      if (isFullscreen) minScale = fitHeightScale();
      if (activeTrip) {
        if (selectedPoint) {
          returnView = Object.assign(tripView(activeTrip), { trip: activeTrip });
          showPointDetails(selectedPoint, selectedDetail);
        } else fitTrip(activeTrip);
      } else resetView();
    });
  });
  /* Crossing the desktop breakpoint changes the opening crop, and with it the
     zoom-out floor — re-establish the matching baseline view. */
  var desktopCrop = window.matchMedia('(min-width: 981px)');
  desktopCrop.addEventListener('change', resetView);
  positionRegionMarkers();
  createRouteLayer();
  createDetailPoints();
  resetView();
  // Back restores the picker's last value while the map restarts on all trips.
  var syncTripPicker = function () {
    if (tripPicker && tripPicker.value !== activeTrip) tripPicker.value = activeTrip;
  };
  syncTripPicker();
  window.addEventListener('pageshow', syncTripPicker);
  var labelObserver = new ResizeObserver(scheduleLabelLayout);
  [map, detailCard].forEach(function (el) { labelObserver.observe(el); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleLabelLayout);
}());
