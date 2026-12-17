// Pinned journal map (16 Dec 2026): one street map beside the story from
// 1280px, pinned under the day strip. The day being read moves it; a chip at
// the end of the strip hides it and brings the plain layout back. Desktop
// only: the owner tried a small phone map and dropped it.
//
// travel-nav.js fetches this file after load, from the article's
// data-journal-map. data-map-files lists what this file fetches in turn:
// the journal's route data (journals/maps/<slug>.json), MapLibre GL's script
// and stylesheet (only once the map is shown), and journal-map.css.
// Nothing here names a journal: colours, flights and place names come from
// the data file. docs/contracts/journals.md, "Pinned map", has the rules.
(function () {
  var at = document.querySelector('[data-journal-map]');
  var main = document.getElementById('main');
  if (!at || !main || !at.dataset.mapFiles) return;
  var files = at.dataset.mapFiles.split('|');
  var html = document.documentElement;
  var wide = window.matchMedia('(min-width: 1280px)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var KEY = 'journal-map-hidden';
  var SNAP = ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'marginTop', 'marginBottom', 'borderTop', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat'];
  var PIN_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.200 7 13 7 13s7-7.800 7-13a7 7 0 0 0-7-7zm0 9.500A2.500 2.500 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/></svg>';
  var WORDS = { drive: 'road', walk: 'on foot', ride: 'cable car or lift' };
  var ROUTE = [['trip-drive-case', 'line-opacity'], ['trip-drive', 'line-opacity'], ['trip-walk', 'line-opacity'], ['trip-ride', 'line-opacity'], ['trip-flight', 'line-opacity'], ['trip-arrows', 'icon-opacity']];

  var data = null, days = [], P = {}, headings = [], sections = [], strip = null;
  var wrap = null, aside = null, toggleBtn = null, map = null, ready = false, building = false, libAsked = false;
  var shown = -2, shownView = -2, pinSet = null, extras = [], timer = 0, held = false, heldAt = -2, ticking = false, token = 0;
  var aliases = [], resizeTimer = 0, fitted = null, lastFrom = null, hidden = false, failed = false;
  var all = { drive: [], walk: [], ride: [], flight: [] }, areas = [], segs = {}, pend = null, seenIdx = -9, seenAt = 0, fitH = 0;

  // ---- Geometry: points are [lat, lon] --------------------------------------
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function lengthOf(path) { var t = 0; for (var i = 1; i < path.length; i++) t += km(path[i - 1], path[i]); return t; }
  // A flight is drawn as a shallow curve between its two airports.
  function arc(a, b) {
    var pts = [], c = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.16, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.16];
    for (var t = 0; t <= 1.0001; t += 0.025) pts.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]]);
    return pts;
  }
  function ll(p) { return [p[1], p[0]]; }
  function fc(paths) { return { type: 'FeatureCollection', features: paths.map(function (p) { return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p.map(ll) } }; }) }; }
  function legsOf(index) {
    var d = days[index], out = { drive: [], walk: [], ride: [], flight: [], km: 0, road: 0, foot: 0 };
    d.legs.forEach(function (leg) {
      out[leg.mode].push(leg.path);
      out.km += leg.km;
      if (leg.mode === 'drive') out.road += leg.km;
      if (leg.mode === 'walk') out.foot += leg.km;
    });
    if (d.flight) out.flight.push(arc(d.flight.from, d.flight.to));
    return out;
  }
  // One point per road leg of 1.5 km or more: its middle, and the way it heads
  // there (the chevron image points east, so north is -90). The owner asked
  // for few arrows (16 Dec 2026); more read as clutter.
  function arrowPts(paths) {
    var feats = [];
    paths.forEach(function (p) {
      var total = lengthOf(p), run = 0, i = 1;
      if (total < 1.5 || p.length < 2) return;
      while (i < p.length - 1 && run + km(p[i - 1], p[i]) < total / 2) { run += km(p[i - 1], p[i]); i++; }
      var a = p[Math.max(0, i - 3)], b = p[Math.min(p.length - 1, i + 2)];
      var bearing = Math.atan2((b[1] - a[1]) * Math.cos(p[i][0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI;
      feats.push({ type: 'Feature', properties: { r: bearing - 90 }, geometry: { type: 'Point', coordinates: ll(p[i]) } });
    });
    return { type: 'FeatureCollection', features: feats };
  }
  function esc(text) { return String(text).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  // ---- The basemap, recoloured to the journal's palette -----------------------
  function recolour() {
    map.getStyle().layers.forEach(function (l) {
      var id = l.id, casing = /casing/.test(id);
      function set(p, v) { try { map.setPaintProperty(id, p, v); } catch (e) {} }
      function hide() { map.setLayoutProperty(id, 'visibility', 'none'); }
      if (id === 'background') set('background-color', P.land);
      else if (id === 'natural_earth' || id === 'building-3d' || id === 'park_outline' || /hatching|one_way|road_area_pattern|shield/.test(id)) hide();
      else if (id === 'water') set('fill-color', P.water);
      else if (/^waterway/.test(id) && l.type === 'line') set('line-color', P.water);
      else if (id === 'park') { set('fill-color', P.park); set('fill-opacity', 1); set('fill-outline-color', P.park); }
      else if (id === 'landcover_wood') { set('fill-color', P.wood); set('fill-opacity', 0.9); }
      else if (id === 'landcover_grass') { set('fill-color', P.wood); set('fill-opacity', 0.6); }
      else if (id === 'landuse_residential') { set('fill-color', P.homes); set('fill-opacity', 0.7); }
      else if (/^landuse_/.test(id)) set('fill-color', P.use);
      else if (id === 'building') { set('fill-color', P.building); set('fill-outline-color', P.buildingLine); }
      else if (l.type === 'line' && /motorway/.test(id)) { set('line-color', casing ? P.highwayCase : P.highway); set('line-opacity', ['interpolate', ['linear'], ['zoom'], 5, 0.3, 9, 1]); }
      else if (l.type === 'line' && /trunk_primary/.test(id)) {
        set('line-color', ['interpolate', ['linear'], ['zoom'], 9.5, casing ? P.roadCase : P.road, 12, casing ? P.highwayCase : P.majorFill]);
        set('line-opacity', ['interpolate', ['linear'], ['zoom'], 5, 0.25, 9, 1]);
      }
      else if (l.type === 'line' && /(secondary|street|minor|link|service)/.test(id)) set('line-color', casing ? P.roadCase : P.road);
      else if (l.type === 'line' && /rail/.test(id)) set('line-color', P.rail);
      else if (l.type === 'line' && /path_pedestrian/.test(id)) set('line-color', P.roadCase);
      else if (l.type === 'line' && /boundary/.test(id)) set('line-color', P.border);
      else if (l.type === 'symbol') {
        if (/^poi/.test(id)) return hide();
        set('text-color', /water/.test(id) ? P.textWater : /^label_/.test(id) ? P.textStrong : P.text);
        set('text-halo-color', P.halo); set('text-halo-width', 1.4);
        // English first; the local name under city and town names.
        if (map.getLayoutProperty(id, 'text-field')) {
          var en = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
          map.setLayoutProperty(id, 'text-field', /label_city|label_town|airport/.test(id)
            ? ['case', ['has', 'name:nonlatin'], ['concat', en, '\n', ['get', 'name:nonlatin']], en] : en);
        }
      }
    });
  }
  function addLayers() {
    var round = { 'line-join': 'round', 'line-cap': 'round' };
    var caseWidth = ['interpolate', ['linear'], ['zoom'], 8, 6, 15, 10], lineWidth = ['interpolate', ['linear'], ['zoom'], 8, 4, 15, 7];
    ['drive', 'walk', 'ride', 'flight', 'arrowpts', 'leg', 'dots'].forEach(function (k) { map.addSource('trip-' + k, { type: 'geojson', data: fc([]) }); });
    map.addLayer({ id: 'trip-flight', type: 'line', source: 'trip-flight', paint: { 'line-color': P.text, 'line-width': 2.5, 'line-dasharray': [1.5, 2] } });
    map.addLayer({ id: 'trip-ride', type: 'line', source: 'trip-ride', paint: { 'line-color': P.route, 'line-width': 3, 'line-dasharray': [2, 1.6] } });
    map.addLayer({ id: 'trip-drive-case', type: 'line', source: 'trip-drive', layout: round, paint: { 'line-color': P.routeDark, 'line-width': caseWidth } });
    map.addLayer({ id: 'trip-drive', type: 'line', source: 'trip-drive', layout: round, paint: { 'line-color': P.route, 'line-width': lineWidth } });
    // Walks are a line of dots, rides a dashed line.
    map.addLayer({ id: 'trip-walk', type: 'line', source: 'trip-walk', layout: { 'line-cap': 'round' }, paint: { 'line-color': P.route, 'line-width': 5, 'line-dasharray': [0, 2] } });
    // The leg being pointed at, under the arrowheads.
    map.addLayer({ id: 'trip-leg-case', type: 'line', source: 'trip-leg', layout: round, paint: { 'line-color': '#fff', 'line-width': 11 } });
    map.addLayer({ id: 'trip-leg', type: 'line', source: 'trip-leg', layout: round, paint: { 'line-color': P.hot, 'line-width': 6 } });
    var c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = 20;
    x.beginPath(); x.moveTo(7, 4.5); x.lineTo(13, 10); x.lineTo(7, 15.5);
    x.lineJoin = 'round'; x.lineCap = 'round'; x.lineWidth = 2.6; x.strokeStyle = '#fff'; x.stroke();
    map.addImage('trip-arrow', x.getImageData(0, 0, 20, 20), { pixelRatio: 2 });
    map.addLayer({ id: 'trip-arrows', type: 'symbol', source: 'trip-arrowpts', layout: {
      'icon-image': 'trip-arrow', 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.95, 15, 1.2], 'icon-rotate': ['get', 'r'],
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map' } });
    // The route draws itself on from the first stop when a day arrives: one
    // line over all the day's legs, revealed along its length.
    map.addSource('trip-draw', { type: 'geojson', lineMetrics: true, data: fc([]) });
    map.addLayer({ id: 'trip-draw-case', type: 'line', source: 'trip-draw', layout: round, paint: { 'line-color': P.routeDark, 'line-width': caseWidth } });
    map.addLayer({ id: 'trip-draw', type: 'line', source: 'trip-draw', layout: round, paint: { 'line-color': P.route, 'line-width': lineWidth } });
    // The route's layers switch on and off in one frame (see the note at setTransition).
    ROUTE.forEach(function (r) { map.setPaintProperty(r[0], r[1] + '-transition', { duration: 0, delay: 0 }); });
    map.addLayer({ id: 'trip-dots', type: 'circle', source: 'trip-dots', paint: { 'circle-radius': 4, 'circle-color': P.pin, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  }

  // ---- Pins: a numbered drop per stop; near pins merge into one ---------------
  // "2–4" for a run of stops, "1,5" for two apart, "2+" for three or more that
  // are not a run (the pin's head has no room for "2,3,4,5,11").
  function numbers(items) {
    var n = items.map(function (x) { return x.n; }).sort(function (a, b) { return a - b; });
    if (n.length === 1) return String(n[0]);
    return n[n.length - 1] - n[0] === n.length - 1 ? n[0] + '–' + n[n.length - 1] : n.length > 2 ? n[0] + '+' : n.join(',');
  }
  // Pins are DOM markers, placed for the camera the map is heading to and made
  // again after every zoom, since stops merge and part with the zoom.
  function pins(index, cam) {
    var made = [], stopsOf = days[index].stops, quiet = stopsOf.length > 3;
    function clear() { made.forEach(function (m) { m.remove(); }); made = []; }
    function merc(lon, lat, z) {
      var size = 512 * Math.pow(2, z), r = lat * Math.PI / 180;
      return [(lon + 180) / 360 * size, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * size];
    }
    function draw() {
      clear();
      var z = cam ? cam.zoom : map.getZoom(), c = cam ? cam.center : map.getCenter(), width = map.getContainer().clientWidth;
      var mid = merc(c.lng, c.lat, z), groups = [];
      cam = null;
      stopsOf.forEach(function (s, i) {
        var m = merc(s.at[1], s.at[0], z), st = { s: s, n: i + 1, x: width / 2 + m[0] - mid[0], y: m[1] };
        var g = groups.filter(function (g) { return Math.hypot(g.x - st.x, g.y - st.y) < 32; })[0];
        if (g) g.items.push(st); else groups.push({ x: st.x, y: st.y, items: [st] });
      });
      groups.forEach(function (g) {
        var names = g.items.map(function (x) { return x.s.name; }), first = stopFor(index, names[0]);
        var canPick = g.items.length > 1 || !!(first && first.classList.contains('has-card'));
        // The label goes right of the pin unless it would run off the map and
        // the left side has more room; either way it wraps inside the map.
        var long = 7.2 * Math.max.apply(null, g.items.map(function (x) { return x.s.name.length + (x.s.zh ? x.s.zh.length * 1.7 + 1 : 0); }));
        var roomRight = width - g.x - 40, roomLeft = g.x - 40, left = long > roomRight && roomLeft > roomRight;
        var el = document.createElement('div');
        el.className = 'map-pin' + (quiet ? ' map-pin--quiet' : '') + (canPick ? ' map-pin--pick' : '') + (left ? ' is-left' : '');
        el.innerHTML = '<svg viewBox="0 0 27 43" width="27" height="43" aria-hidden="true"><path d="M13.500 0C6 0 0 6 0 13.400c0 10 13.500 29.600 13.500 29.600S27 23.400 27 13.400C27 6 21 0 13.500 0z" fill="' + P.pin + '" stroke="' + P.pinLine + '" stroke-width="1"/></svg>' +
          '<b class="map-pin__n' + (g.items.length > 1 ? ' is-many' : '') + '">' + numbers(g.items) + '</b><span class="map-pin__label" style="max-width:' + Math.max(90, left ? roomLeft : roomRight) + 'px">' +
          g.items.map(function (x) { return '<span class="map-pin__name">' + esc(x.s.name) + (x.s.zh ? ' <i>' + esc(x.s.zh) + '</i>' : '') + '</span>'; }).join('') + '</span>';
        el.dataset.names = names.join('|');
        if (canPick) el.addEventListener('click', function (e) { e.stopPropagation(); pick(g.items.map(function (x) { return x.s; })); });
        made.push(new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(ll(g.items[0].s.at)).addTo(map));
      });
      if (pend) waiting(true, pend[0], pend[1]);
    }
    map.on('zoomend', draw);
    draw();
    // (draw() ends by putting back the wait of a route still being drawn.)
    return { remove: function () { map.off('zoomend', draw); clear(); } };
  }

  // ---- The page beside the map ------------------------------------------------
  function nameOf(stop) { return (stop.querySelector('span') || stop).textContent.trim(); }
  function stopsIn(section) { return section.querySelectorAll('.travel-route__stop, .guangzhou-route__stop'); }
  function stopFor(index, name) {
    var stops = sections[index] ? stopsIn(sections[index]) : [];
    for (var i = 0; i < stops.length; i++) { if (nameOf(stops[i]) === name) return stops[i]; }
    return null;
  }
  function panel() { return aside.querySelector('.journal-map__panel'); }
  function measure() {
    html.style.setProperty('--map-vw', html.clientWidth + 'px');
    html.style.setProperty('--map-top', (strip ? Math.round(strip.getBoundingClientRect().height) : 58) + 'px');
    // The plain layout's photo width: the page column less its 4rem gutters.
    html.style.setProperty('--map-w0', (main.clientWidth - 8 * parseFloat(getComputedStyle(html).fontSize)) + 'px');
  }
  // The day sections are styled as direct children of #main, so each one's
  // spacing and divider is read first and carried into the wrapper.
  function snapshot() {
    var first = sections[0], date = first.querySelector('.travel-journal__date, .guangzhou-day__date');
    // The map starts level with Day 1's date line.
    html.style.setProperty('--map-lead', Math.round(date ? date.getBoundingClientRect().top - first.getBoundingClientRect().top : 14) + 'px');
    return sections.map(function (s) { var c = getComputedStyle(s), o = {}; SNAP.forEach(function (k) { o[k] = c[k]; }); if (parseFloat(c.borderTopWidth)) o.rule = [c.borderTopWidth, c.borderTopColor]; return o; });
  }
  function stepOut() {
    sections.forEach(function (s) { SNAP.forEach(function (k) { s.style[k] = ''; }); wrap.before(s); });
  }
  function stepIn() {
    var snaps = snapshot();
    sections.forEach(function (s, i) {
      var o = snaps[i];
      SNAP.forEach(function (k) { s.style[k] = o[k]; });
      // A day ruled with a border (Guangzhou) draws its line as the others do,
      // inset with the text; the first day's line is the trip line above it.
      if (o.rule) {
        s.style.borderTop = '0';
        s.style.paddingTop = 'calc(' + o.paddingTop + ' + ' + o.rule[0] + ')';
        if (i) { s.style.backgroundImage = 'linear-gradient(' + o.rule[1] + ',' + o.rule[1] + ')'; s.style.backgroundPosition = '50% 0'; s.style.backgroundRepeat = 'no-repeat'; }
      }
      wrap.appendChild(s);
    });
  }
  // travel-nav.js decides whether a long route folds by measuring its box, and
  // only measures again when the window's width changes (updateDesktopWrap).
  // The story column changes width without that, so the same measurement is
  // repeated here; keep the two in step.
  function nudge() {
    Array.prototype.forEach.call(main.querySelectorAll('.is-truncated'), function (group) {
      var route = group.querySelector('.travel-route, .guangzhou-route');
      if (!route) return;
      var stops = stopsIn(route);
      group.classList.remove('is-desktop-wrapped');
      var firstMiddle = stops.length ? stops[0].offsetTop + stops[0].offsetHeight / 2 : 0;
      group.classList.toggle('is-desktop-wrapped', Array.prototype.some.call(stops, function (stop) { return stop.offsetTop > firstMiddle; }));
      Array.prototype.forEach.call(route.querySelectorAll('i'), function (a) { var n = a.nextElementSibling; a.classList.toggle('is-line-end', !!n && n.offsetTop > a.offsetTop + a.offsetHeight); });
    });
  }
  // Showing or hiding the map reflows every gallery; keep the reader on the
  // same day heading, and check again once the photos have settled.
  function keeping(change) {
    var h = headings[Math.max(0, current())], before = h.getBoundingClientRect().top, left;
    // The later checks stand down once the reader has scrolled on, or a quick scroll after load would be pulled back.
    function hold() {
      if (left !== undefined && Math.abs(window.scrollY - left) > 1) return;
      var d = h.getBoundingClientRect().top - before;
      if (Math.abs(d) > 1) window.scrollBy(0, d);
      left = window.scrollY;
    }
    change();
    hold();
    requestAnimationFrame(function () { requestAnimationFrame(hold); });
    setTimeout(hold, 320);
  }
  function label() { toggleBtn.lastChild.textContent = hidden ? 'Show map' : 'Hide map'; }

  function makeAside() {
    wrap = document.createElement('div');
    wrap.className = 'journal-map-days';
    aside = document.createElement('aside');
    aside.className = 'journal-map';
    aside.setAttribute('aria-label', 'Trip map');
    aside.style.gridRow = '1 / span ' + sections.length;
    ['route', 'hot', 'card', 'label', 'pin', 'land'].forEach(function (k) { wrap.style.setProperty('--map-' + k, P[k]); });
    aside.innerHTML = '<div class="journal-map__panel"><div class="journal-map__canvas"></div><div class="journal-map__card"></div>' +
      (data.seal ? '<span class="journal-map__seal" aria-hidden="true">' + esc(data.seal) + '</span>' : '') +
      '<div class="journal-map__leg" hidden></div><button type="button" class="journal-map__reset" hidden>Back to route</button>' +
      '<button type="button" class="journal-map__trip" hidden>Whole trip</button>' +
      '<div class="journal-map__zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">&minus;</button></div>' +
      '<div class="journal-map__credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> &middot; <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a></div></div>';
    wrap.appendChild(aside);
    var zoom = aside.querySelectorAll('.journal-map__zoom button');
    zoom[0].addEventListener('click', function () { if (map) map.zoomIn(); });
    zoom[1].addEventListener('click', function () { if (map) map.zoomOut(); });
    aside.querySelector('.journal-map__reset').addEventListener('click', function () {
      if (map && fitted) map.easeTo({ center: fitted.center, zoom: fitted.zoom, duration: calm.matches ? 0 : 600 });
    });
    aside.querySelector('.journal-map__trip').addEventListener('click', function () {
      held = !held;
      heldAt = current();
      show(held ? -1 : heldAt, false);
    });
    aside.addEventListener('pointerover', function (e) {
      var pin = e.target.closest && e.target.closest('.map-pin');
      if (pin && pin._photo === undefined && shownView >= 0 && !pend) photoCard(pin);
    });
    // The wheel scrolls the page until the reader clicks or drags the map;
    // then it zooms the map until the pointer leaves it.
    panel().addEventListener('pointerleave', function () { if (map) map.scrollZoom.disable(); });
  }
  // Number the route stops as the pins are numbered, and note the other titles
  // a stop's photos carry (data-photos).
  function numberStops(on) {
    sections.forEach(function (s, i) {
      var names = days[i].stops.map(function (x) { return x.name; }), also = {};
      Array.prototype.forEach.call(stopsIn(s), function (stop) {
        var name = nameOf(stop), n = names.indexOf(name), tag = stop.querySelector('span') || stop;
        if (on && n >= 0) tag.setAttribute('data-pin', n + 1); else tag.removeAttribute('data-pin');
        (stop.getAttribute('data-photos') || '').split('|').forEach(function (t) { if (t.trim()) also[t.trim()] = name; });
      });
      aliases[i] = also;
    });
  }
  // On: the days step into the two-column wrapper. Off (hidden, a window under
  // 1280px, or a map that failed to load): the page is exactly as it was built.
  function isOn() { return wide.matches && !hidden && !failed; }
  function sync() {
    var on = isOn();
    if (toggleBtn) { toggleBtn.hidden = !wide.matches || failed; label(); }
    if (on === html.classList.contains('has-journal-map')) { if (on) { measure(); fitHeight(); } return; }
    keeping(function () {
      html.classList.toggle('has-journal-map', on);
      lastFrom = null; clearFocus();
      if (on) {
        if (!wrap) makeAside();
        measure();
        sections[0].before(wrap);
        stepIn();
      } else {
        clearTimeout(timer);
        token++;
        stepOut();
        wrap.remove();
      }
      numberStops(on);
      nudge();
    });
    if (!on) return;
    fitHeight();
    // Name the day at once; the map itself takes a moment to arrive.
    card(current());
    if (map) { map.resize(); shown = -2; shownView = -2; held = false; show(current(), true); } else build();
  }
  function toggle() {
    hidden = !hidden;
    try { if (hidden) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {}
    sync();
  }

  // The day being read, by the day strip's own rule (travel-nav.js): the last
  // heading above 30% of the screen, and the last day once the page ends. The
  // map and the strip's lit chip then change together, scrolling down or up.
  // -1 (the whole trip) until Day 1 gets there, though the strip already
  // lights its first chip.
  function current() {
    var line = window.innerHeight * 0.3, found = -1;
    if (sections[0].getBoundingClientRect().top > line) return -1;
    var lit = strip && strip.querySelector('a.is-active');
    if (lit) {
      var id = (lit.getAttribute('href') || '').slice(1);
      for (var j = 0; j < headings.length; j++) if (headings[j].id === id) return j;
    }
    for (var i = 0; i < sections.length; i++) { if (sections[i].getBoundingClientRect().top <= line) found = i; else break; }
    return found;
  }
  // Near the end of the page the days run out before the map does: shorten
  // the map so its card stays pinned instead of sliding up off the screen.
  function fitHeight() {
    if (!isOn() || !wrap) return;
    var box = panel(), top = parseFloat(getComputedStyle(box).top) || 72;
    var full = window.innerHeight - top - 16, room = wrap.getBoundingClientRect().bottom - top - 16;
    var h = Math.max(200, Math.min(full, room)), value = h < full - 1 ? Math.round(h) + 'px' : '';
    if (box.style.height !== value) box.style.height = value;
  }
  // Keep the route clear of the card, and of the part of the map that is off
  // the screen at the top of the page or cut short at the end.
  // How much of the panel is on the screen.
  function seen() { var r = panel().getBoundingClientRect(); return Math.min(r.bottom, window.innerHeight) - r.top; }
  function pad() {
    var box = aside.querySelector('.journal-map__card'), canvas = aside.querySelector('.journal-map__canvas');
    var r = panel().getBoundingClientRect(), h = canvas.clientHeight;
    var seen = Math.min(r.bottom, window.innerHeight) - r.top;
    var below = Math.max(0, Math.min(h - seen, h * 0.66));
    // Always leave the route a real share of the map: in a short window the
    // padding would otherwise swallow it and the fit would fail.
    var top = box.offsetTop + box.offsetHeight + 96, bottom = 78 + below, need = Math.max(180, h * 0.34);
    if (h - top - bottom < need) bottom = Math.max(24, h - top - need);
    if (h - top - bottom < 80) top = Math.max(24, h - bottom - 80);
    return { top: top, bottom: bottom, left: 52, right: 52 };
  }

  // A section's name: "Day 2" on day journals; a chapter journal names its
  // chapter's pill, as the place card does.
  function sectionName(i) {
    var h = headings[i], t = h.textContent.trim();
    return (/^Day\s+\d+/i.exec(t) || [h.dataset.navLabel || t])[0];
  }
  // The card: the day, its stops and how far, in one line.
  function card(index) {
    var bits = ['Whole trip'];
    if (index >= 0) {
      var d = days[index], n = d.stops.length, legs = legsOf(index);
      bits = [sectionName(index)];
      if (d.flight) bits.push(d.flight.text);
      if (n) bits.push(n + (n === 1 ? ' stop' : ' stops'));
      if (!d.flight && legs.road >= 1) bits.push(Math.round(legs.road) + ' km by road');
      else if (!d.flight && legs.foot >= 1) bits.push(Math.round(legs.foot) + ' km on foot');
    }
    var box = aside.querySelector('.journal-map__card'), seal = aside.querySelector('.journal-map__seal');
    box.textContent = bits.join(' · ');
    if (seal) { seal.style.left = (box.offsetLeft + box.offsetWidth - 39) + 'px'; seal.style.top = (box.offsetTop + (box.offsetHeight - 30) / 2) + 'px'; }
    var trip = aside.querySelector('.journal-map__trip'), back = held ? heldAt : index;
    trip.hidden = !held && (index < 0 || !days[index].stops.length);
    trip.textContent = held ? (back < 0 ? 'Back to the start' : 'Back to ' + sectionName(back)) : 'Whole trip';
  }
  // The reader's own photos of a stop: the day's gallery tiles titled with the
  // stop's name, or with a title the stop lists in data-photos.
  function photosOf(index, name) {
    var found = [];
    if (!sections[index]) return found;
    Array.prototype.forEach.call(sections[index].querySelectorAll('.brick'), function (brick) {
      var t = brick.querySelector('.content-title'), img = brick.querySelector('img.content-image');
      var title = t && t.textContent.trim();
      if (img && title && (title === name || aliases[index][title] === name)) found.push(img);
    });
    return found;
  }
  // Pointing at a pin shows a photo taken there, above the pin (below it near
  // the top of the map), kept inside the map's edges.
  function photoCard(pin) {
    pin._photo = null;
    var names = pin.dataset.names.split('|'), name = '', shots = [], total = 0;
    names.forEach(function (n) { var p = photosOf(shownView, n); total += p.length; if (!shots.length && p.length) { shots = p; name = n; } });
    if (!shots.length) return;
    // The route's own thumbnail for the stop is the chosen one; else the first
    // gallery photo titled with it, at its smallest size.
    var chosen = stopFor(shownView, name), thumb = chosen && chosen.querySelector('img.travel-route__thumb');
    var small = (thumb && thumb.getAttribute('src')) || (shots[0].getAttribute('srcset') || '').split(',')[0].trim().split(/\s+/)[0] || shots[0].getAttribute('src');
    var box = document.createElement('span'), pic = document.createElement('img'), cap = document.createElement('span');
    box.className = 'map-pin__photo';
    pic.alt = '';
    pic.src = small;
    cap.innerHTML = '<b></b><small>' + (names.length > 1 ? names.length + ' stops here · ' : '') + total + (total === 1 ? ' photo' : ' photos') + '</small>';
    cap.firstChild.textContent = names.length > 1 ? names.join(', ') : name;
    box.appendChild(pic); box.appendChild(cap);
    pin.appendChild(box);
    pin.classList.add('has-photo');
    pin._photo = box;
    var p = pin.getBoundingClientRect(), m = panel().getBoundingClientRect();
    var half = box.offsetWidth / 2, x = p.left + p.width / 2;
    box.style.marginLeft = Math.round(Math.max(m.left + 8 + half - x, Math.min(0, m.right - 8 - half - x))) + 'px';
    if (p.top - m.top < box.offsetHeight + 64) box.classList.add('is-below');
  }
  // A pin standing for several stops zooms in until they part; one stop opens
  // its place card, as a click on the route's stop does.
  function pick(items) {
    if (items.length > 1 && map.getZoom() < 16.5) {
      var b = new maplibregl.LngLatBounds();
      items.forEach(function (s) { b.extend(ll(s.at)); });
      if (km([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]) > 0.04) {
        map.fitBounds(b, { padding: pad(), maxZoom: 17, duration: calm.matches ? 0 : 600 });
        return;
      }
    }
    var stop = stopFor(shown, items[0].name);
    if (stop) stop.click();
  }
  // Jump to a day from the map (an area tag or another day's dot). Leaves
  // "Whole trip" first, and still shows the day if the page does not move.
  function goDay(d) {
    held = false;
    var id = '#' + headings[d].id;
    if (location.hash === id) headings[d].scrollIntoView(); else location.hash = id;
    setTimeout(function () { if (ready && !held && isOn()) show(current(), false); }, 450);
  }
  // Whole trip: a name and its days over each place the stops gather in.
  // "2–7, 16–17": the days an area was visited, as runs (a trip can leave a city and come back).
  function runs(list) {
    var out = [], a = list[0], b = a;
    list.slice(1).concat([-9]).forEach(function (n) { if (n === b + 1) { b = n; return; } out.push(a === b ? a + 1 : (a + 1) + '–' + (b + 1)); a = b = n; });
    return out.join(', ');
  }
  function areaPins() {
    areas.forEach(function (a) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'journal-map__area';
      var sub = a.first === a.last ? sectionName(a.first) : /^Day \d+$/.test(sectionName(a.first)) ? 'Days ' + runs(a.in) : a.in.length + ' chapters';
      el.innerHTML = (a.name ? '<b>' + esc(a.name) + '</b>' : '') + (sub === a.name ? '' : '<span>' + esc(sub) + '</span>');
      el.addEventListener('click', function (e) { e.stopPropagation(); goDay(a.first); });
      extras.push(new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -12] }).setLngLat([a.lon, a.lat]).addTo(map));
    });
    requestAnimationFrame(tagsIn);
  }
  // An area tag near the map's side slides in until the whole of it shows.
  function tagsIn() {
    if (shownView >= 0 || !aside) return;
    var box = panel().getBoundingClientRect();
    extras.forEach(function (m) {
      var r = m.getElement().getBoundingClientRect(), was = m.getOffset().x, left = r.left - was, right = r.right - was;
      var dx = left < box.left + 6 ? box.left + 6 - left : right > box.right - 6 ? box.right - 6 - right : 0;
      if (dx !== was) m.setOffset([dx, -12]);
    });
  }
  // The other days' stops stay as small dots; on the whole trip every stop is one.
  function dots(view) {
    var feats = [];
    days.forEach(function (d, i) { d.stops.forEach(function (s) { if (i !== view) feats.push({ type: 'Feature', properties: { day: i }, geometry: { type: 'Point', coordinates: ll(s.at) } }); }); });
    map.getSource('trip-dots').setData({ type: 'FeatureCollection', features: feats });
    map.setPaintProperty('trip-dots', 'circle-color', view < 0 ? P.pin : P.rail);
    map.setPaintProperty('trip-dots', 'circle-radius', view < 0 ? 4.5 : 3.5);
  }

  // ---- A day arrives: the route draws itself on -------------------------------
  function routeShown(on) { ROUTE.forEach(function (r) { map.setPaintProperty(r[0], r[1], on ? 1 : 0); }); }
  // gaps: the stretches of the drawn line ([from, to] as fractions) that join
  // two trips of one section which were not travelled as one; they stay clear.
  function reveal(t, gaps) {
    [['trip-draw-case', P.routeDark], ['trip-draw', P.route]].forEach(function (l) {
      var ex = ['step', ['line-progress'], l[1]], cut = t >= 1 ? 2 : Math.max(0.0005, t), last = 0, clear = 'rgba(0,0,0,0)';
      (gaps || []).forEach(function (g) {
        if (cut < 0 || g[0] <= last || g[0] >= cut || g[1] <= g[0]) return;
        ex.push(g[0], clear); last = g[0];
        if (g[1] < cut) { ex.push(g[1], l[1]); last = g[1]; } else cut = -1;
      });
      if (cut > last) ex.push(cut, clear);
      map.setPaintProperty(l[0], 'line-gradient', ex);
    });
  }
  // Pins wait for the drawn line to reach them, then drop in.
  function waiting(on, upTo, fracs) {
    pend = on ? [upTo, fracs] : null;
    var list = aside.querySelectorAll('.map-pin');
    for (var i = 0; i < list.length; i++) {
      var f = fracs ? Math.min.apply(null, list[i].dataset.names.split('|').map(function (n) { return fracs[n] === undefined ? 0 : fracs[n]; })) : 0;
      list[i].classList.toggle('is-waiting', on && f > upTo + 0.0001);
    }
  }
  function near(q, stop) { return !!stop && km(q, stop.at) < 0.15; }
  // First stop to last, at an even pace on the screen (3.4 ms a pixel, between
  // 1.2 and 3.6 s). The owner asked for calm: no moving marker, no sweep.
  function travel(view, run, wait) {
    map.getSource('trip-draw').setData(fc([]));
    routeShown(true);
    waiting(false);
    if (view < 0 || calm.matches) return;
    var pts = [], dist = [0], fracs = {}, d = days[view], k = 0, cur = 0, jumps = [], gaps = [], off = 0;
    // A leg that does not start where the last one ended begins another trip: the line is not drawn across.
    d.legs.forEach(function (leg) { if (pts.length && km(pts[pts.length - 1], leg.path[0]) > 0.15) jumps.push(pts.length); leg.path.forEach(function (q) { pts.push(q); }); });
    if (pts.length < 2) return;
    for (var i = 1; i < pts.length; i++) dist.push(dist[i - 1] + km(pts[i - 1], pts[i]));
    var total = dist[dist.length - 1];
    if (!total) return;
    jumps.forEach(function (j) { gaps.push([dist[j - 1] / total, dist[j] / total]); off += gaps[gaps.length - 1][1] - gaps[gaps.length - 1][0]; });
    // The pace runs over the drawn stretches only; along() gives the place on the whole line.
    function along(e) { var at = e * (1 - off); gaps.forEach(function (g) { if (at >= g[0]) at += g[1] - g[0]; }); return Math.min(1, at); }
    // Where along the line each stop is reached.
    // A leg that begins a trip (the first, or one after a gap) may start at any later stop, as in segsOf().
    d.legs.forEach(function (leg) {
      if (cur === 0 || jumps.indexOf(cur) >= 0) for (var j = Math.max(0, k - 1); j < d.stops.length; j++) if (near(leg.path[0], d.stops[j])) { if (fracs[d.stops[j].name] === undefined) fracs[d.stops[j].name] = dist[cur] / total; k = j + 1; break; }
      cur += leg.path.length;
      if (near(leg.path[leg.path.length - 1], d.stops[k])) { fracs[d.stops[k].name] = dist[cur - 1] / total; k++; }
    });
    // A stop no leg reaches (a day spent in one place) comes in with the stop before it.
    var lastF = 0;
    d.stops.forEach(function (st) { if (fracs[st.name] === undefined) fracs[st.name] = lastF; else lastF = fracs[st.name]; });
    map.getSource('trip-draw').setData(fc([pts]));
    reveal(0, gaps);
    routeShown(false);
    waiting(true, -1, fracs);
    var began = 0, long = 0, from = 0;
    function frame(now) {
      if (run !== token || !isOn()) return;
      if (!began) {
        began = now;
        // A way in that starts far outside the view (a train from the last city) is drawn from where it
        // comes into the map, or the reader watches nothing happen while the line crosses the country.
        var px = 0, last = null, step = Math.max(1, Math.floor(pts.length / 240)), box = map.getContainer(), into = -1, lastJ = 0, g0 = 0;
        function inView(x, y) { return x > -30 && y > -30 && x < box.clientWidth + 30 && y < box.clientHeight + 30; }
        for (var j = 0; j < pts.length; j += step) {
          var q = map.project(ll(pts[j]));
          if (into < 0 && inView(q.x, q.y)) {
            // Where between the last point outside and this one the line crosses into the map.
            var f = 1;
            if (last) for (var n = 1; n <= 40; n++) if (inView(last.x + (q.x - last.x) * n / 40, last.y + (q.y - last.y) * n / 40)) { f = (n - 1) / 40; break; }
            into = j; g0 = last ? (dist[lastJ] + (dist[j] - dist[lastJ]) * f) / total : 0;
            px = last ? Math.hypot(q.x - last.x, q.y - last.y) * (1 - f) : 0; last = q; lastJ = j; continue;
          }
          if (last && into >= 0) px += Math.hypot(q.x - last.x, q.y - last.y);
          last = q; lastJ = j;
        }
        if (g0 > 0) { var cut0 = 0; gaps.forEach(function (g) { if (g[1] <= g0) cut0 += g[1] - g[0]; }); from = Math.max(0, Math.min(0.95, (g0 - cut0) / (1 - off))); }
        else px *= 1 - off;
        long = Math.max(1200, Math.min(3600, px * 3.4));
      }
      var t = Math.min(1, (now - began) / long), e = t < 1 ? along(from + (1 - from) * (1 - Math.pow(1 - t, 1.7))) : 1;
      reveal(e, gaps);
      waiting(true, e, fracs);
      if (t < 1) { requestAnimationFrame(frame); return; }
      // Hand over to the real layers (dotted walks, dashed rides, chevrons).
      routeShown(true);
      waiting(false);
      map.getSource('trip-draw').setData(fc([]));
    }
    function start() { if (run === token && isOn()) requestAnimationFrame(frame); }
    // wait: milliseconds, or a function that is handed the start to call when the map is ready.
    if (typeof wait === 'function') wait(start); else setTimeout(start, wait);
  }
  function show(index, instant) {
    if (!ready) return;
    card(index);
    shown = index;
    // A day with no stops (the flight home) shows the whole trip.
    var view = index >= 0 && days[index].stops.length ? index : -1;
    if (view === shownView) {
      // The same view, but more or less of the panel is on screen than when it was fitted (the top of the
      // page, its end): fit it again, so no pin or area tag is left below the fold or under the panel's edge.
      if (instant || pend || !aside.querySelector('.journal-map__reset').hidden || Math.abs(seen() - fitH) <= 40) return;
      instant = 2;
    }
    var canvas = aside.querySelector('.journal-map__canvas'), bounds = new maplibregl.LngLatBounds();
    (view < 0 ? days : [days[view]]).forEach(function (d) { d.stops.forEach(function (s) { bounds.extend(ll(s.at)); }); });
    // A road that swings wide between two stops stays in view; the way in to the first stop does not count.
    if (view >= 0) { var sg = segsOf(view); Object.keys(sg).forEach(function (k) { if (+k) sg[k].forEach(function (leg) { leg.path.forEach(function (q) { bounds.extend(ll(q)); }); }); }); }
    var cam = map.cameraForBounds(bounds, { padding: pad(), maxZoom: 15 }) || map.cameraForBounds(bounds, { padding: 24, maxZoom: 15 });
    // No fit yet (the map has no size): leave the day unmarked so the next
    // scroll tries again.
    if (!cam) { shown = -2; return; }
    shownView = view;
    fitted = cam;
    fitH = seen();
    lastFrom = null; clearFocus();
    var here = map.getCenter(), run = ++token;
    // Far is judged on the screen as well: a glide of most of the panel's width, or of more than a zoom
    // level and a half, runs over tiles that have not loaded (5 km across Sydney at street zoom was blank).
    var to = map.project([cam.center.lng, cam.center.lat]), mid = map.project(here), dz = Math.abs(map.getZoom() - cam.zoom);
    var far = km([here.lat, here.lng], [cam.center.lat, cam.center.lng]) > 40 || dz > 1.6 || Math.hypot(to.x - mid.x, to.y - mid.y) > canvas.clientWidth * 0.8;
    function paint() {
      if (pinSet) { pinSet.remove(); pinSet = null; }
      extras.forEach(function (m) { m.remove(); });
      extras = [];
      var legs = view < 0 ? all : legsOf(view);
      ['drive', 'walk', 'ride', 'flight'].forEach(function (k) { map.getSource('trip-' + k).setData(fc(legs[k])); });
      map.getSource('trip-arrowpts').setData(view < 0 ? fc([]) : arrowPts(legs.drive));
      if (view < 0) areaPins(); else pinSet = pins(view, cam);
      dots(view);
    }
    map.stop();
    // Stopping a glide part-way must not offer "Back to route": the map is about to go there itself.
    aside.querySelector('.journal-map__reset').hidden = true;
    // 2: the same view fitted again (the panel grew or shrank at the page's end); no draw-on.
    if (instant === 2 && !calm.matches) { canvas.style.opacity = ''; paint(); travel(-1, run, 0); map.easeTo({ center: cam.center, zoom: cam.zoom, duration: 400 }); return; }
    if (instant || calm.matches) { canvas.style.opacity = ''; paint(); travel(-1, run, 0); map.jumpTo(cam); return; }
    // A short move glides; a long one (another city, or out to the whole trip)
    // dips and jumps, so the map never sweeps across blank country.
    if (!far) { canvas.style.opacity = ''; paint(); travel(view, run, 760); map.easeTo({ center: cam.center, zoom: cam.zoom, duration: 700 }); return; }
    canvas.style.opacity = '.35';
    setTimeout(function () {
      if (run !== token) return;
      paint();
      map.jumpTo(cam);
      // The map comes back, and the route starts to draw, once the new place's tiles are in (0.9 s at most).
      var back = false, begin = null;
      function arrive() { if (back || run !== token) return; back = true; canvas.style.opacity = ''; if (begin) setTimeout(begin, 220); }
      travel(view, run, function (start) { begin = start; });
      map.once('idle', arrive);
      setTimeout(arrive, 900);
    }, 140);
  }
  // A strip jump crosses several days: wait until the scrolling settles on one.
  // Always look again once it settles, since the strip lights its chip in its
  // own frame, which may come after this one.
  function follow() {
    ticking = false;
    if (!isOn()) return;
    fitHeight();
    if (!ready) return;
    function settle() {
      if (!ready || !isOn()) return;
      var index = current();
      if (held) { if (index === heldAt) return; held = false; if (index === shown) { card(index); return; } }
      if (index !== shown) show(index, false);
      else if (shownView > -2) show(index, false);
    }
    clearTimeout(timer);
    timer = setTimeout(settle, 150);
    // Scrolling that never pauses (a trackpad glide, a held wheel) would leave the map on a section long
    // gone: once the reader has been in one section for half a second, go there without waiting for a stop.
    var at = current(), now = Date.now();
    if (at !== seenIdx) { seenIdx = at; seenAt = now; }
    else if (at !== shown && now - seenAt > 500) { clearTimeout(timer); settle(); }
  }

  // ---- One place, lit everywhere ----------------------------------------------
  // The legs that arrive at each stop of a day. A leg can come in parts (a
  // drive to the cable-car station, then the ride), so parts gather until one
  // ends at the next stop. Key 0 is the way in to the first stop.
  function segsOf(index) {
    if (segs[index]) return segs[index];
    var d = days[index], out = {}, k = 0, cur = [];
    d.legs.forEach(function (leg) {
      if (!cur.length) for (var j = Math.max(0, k - 1); j < d.stops.length; j++) if (near(leg.path[0], d.stops[j])) { k = j + 1; break; }
      cur.push(leg);
      if (near(leg.path[leg.path.length - 1], d.stops[k])) { out[k] = cur; cur = []; k++; }
    });
    return (segs[index] = out);
  }
  function hideLeg() {
    if (aside) aside.querySelector('.journal-map__leg').hidden = true;
    if (ready) map.getSource('trip-leg').setData(fc([]));
  }
  // Light the leg that arrives at stop k (0-based) and say how far and how.
  function showLeg(index, k) {
    var legs = segsOf(index)[k];
    if (!legs || !ready) return hideLeg();
    var total = 0, how = [];
    legs.forEach(function (leg) { var w = leg.how || WORDS[leg.mode]; total += leg.km; if (how.indexOf(w) < 0) how.push(w); });
    map.getSource('trip-leg').setData(fc(legs.map(function (leg) { return leg.path; })));
    var box = aside.querySelector('.journal-map__leg'), top = aside.querySelector('.journal-map__card');
    box.textContent = (k ? 'Stop ' + k + ' to ' + (k + 1) : 'To stop 1') + ' · ' + (total < 1 ? Math.max(50, Math.round(total * 20) * 50) + ' m' : Math.round(total) + ' km') + ' · ' + how.join(', ');
    box.style.top = (top.offsetTop + top.offsetHeight + 6) + 'px';
    box.hidden = false;
  }
  function clearFocus() {
    var on = document.querySelectorAll('.map-pin.is-hot, .is-map-on, .brick.is-map-lit');
    for (var i = 0; i < on.length; i++) on[i].classList.remove('is-hot', 'is-photo', 'is-end', 'is-map-on', 'is-map-lit');
    hideLeg();
  }
  function canon(name) { return (aliases[shownView] && aliases[shownView][name]) || name; }
  function chipName(chip) { return chip.firstChild ? chip.firstChild.textContent.trim() : ''; }
  // Pointing at a pin, a route stop, a photo or a place tab of the day on the
  // map lights the other three; an arrow between two stops lights that leg.
  function point(e) {
    if (!e.target.closest) return;
    // While a route is drawing itself on, its pins are not there yet: nothing lights.
    if (!isOn() || pend) { if (lastFrom) { lastFrom = null; clearFocus(); } return; }
    var t = e.target, pin = t.closest('.journal-map .map-pin'), stop = !pin && t.closest('.travel-route__stop, .guangzhou-route__stop');
    var brick = !pin && !stop && t.closest('.brick'), chip = !pin && !stop && !brick && t.closest('.journal-place-filter__chip');
    var arrow = !pin && !stop && !brick && !chip && t.closest('.travel-route > i, .guangzhou-route > i');
    var from = pin || stop || brick || chip || arrow || null;
    if (from === lastFrom) return;
    lastFrom = from;
    clearFocus();
    var day = sections[shownView];
    if (!from || !day || (!pin && !day.contains(from))) return;
    var names = [], order = days[shownView].stops.map(function (x) { return x.name; }), list = aside.querySelectorAll('.map-pin'), i;
    function has(n) { return names.indexOf(n) >= 0; }
    function onPin(el) { return el.dataset.names.split('|').some(has); }
    if (arrow) {
      var prev = arrow.previousElementSibling, next = arrow.nextElementSibling;
      while (next && !next.matches('.travel-route__stop, .guangzhou-route__stop')) next = next.nextElementSibling;
      if (!prev || !next) return;
      names = [nameOf(prev), nameOf(next)];
      arrow.classList.add('is-map-on');
      showLeg(shownView, order.indexOf(names[1]));
      // The two ends lift without their name tags, which would collide.
      for (i = 0; i < list.length; i++) if (onPin(list[i])) list[i].classList.add('is-hot', 'is-end');
      return;
    }
    if (pin) names = pin.dataset.names.split('|');
    else if (stop) names = [nameOf(stop)];
    else if (chip) names = [canon(chipName(chip))];
    else { var title = brick.querySelector('.content-title'); if (title) names = [canon(title.textContent.trim())]; }
    // A pin or a stop also lights the leg that brought us there.
    if ((pin || stop) && order.indexOf(names[0]) >= 0) showLeg(shownView, order.indexOf(names[0]));
    for (i = 0; i < list.length; i++) {
      if (list[i] === pin || !onPin(list[i])) continue;
      list[i].classList.add('is-hot');
      // From the route or a place tab the pin also shows its photo; a photo
      // being pointed at needs no second copy.
      if (!brick) { list[i].classList.add('is-photo'); if (list[i]._photo === undefined) photoCard(list[i]); }
    }
    list = stopsIn(day);
    for (i = 0; i < list.length; i++) if (list[i] !== stop && list[i].offsetHeight > 4 && has(nameOf(list[i]))) list[i].classList.add('is-map-on');
    list = day.querySelectorAll('.journal-place-filter__chip');
    for (i = 0; i < list.length; i++) if (list[i] !== chip && has(canon(chipName(list[i])))) list[i].classList.add('is-map-on');
    if (brick) return;
    list = day.querySelectorAll('.brick');
    for (i = 0; i < list.length; i++) { var tt = list[i].querySelector('.content-title'); if (tt && has(canon(tt.textContent.trim()))) list[i].classList.add('is-map-lit'); }
  }

  // ---- The map itself -----------------------------------------------------------
  // If the map cannot load (its script or its tile host is down), step aside
  // for this visit: the plain layout, no chip, nothing remembered.
  function fail() {
    if (ready || failed) return;
    failed = true;
    if (map) { map.remove(); map = null; }
    sync();
  }
  function build() {
    if (map || building) return;
    if (!window.maplibregl) {
      if (libAsked) return;
      libAsked = true;
      var css = document.createElement('link'), js = document.createElement('script');
      css.rel = 'stylesheet'; css.href = files[2];
      js.src = files[1]; js.onload = function () { if (isOn()) build(); }; js.onerror = fail;
      document.head.appendChild(css); document.head.appendChild(js);
      return;
    }
    building = true;
    // The wheel scrolls the page; the buttons and a double click zoom.
    map = new maplibregl.Map({
      container: aside.querySelector('.journal-map__canvas'), style: data.style, attributionControl: false, scrollZoom: false,
      center: ll(areas[0] ? [areas[0].lat, areas[0].lon] : days[0].stops[0].at), zoom: 5, dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 0
    });
    // The basemap stays out of sight until it is drawn in the journal's colours at the first view.
    var veil = aside.querySelector('.journal-map__canvas');
    veil.style.visibility = 'hidden';
    function unveil() { if (!veil) return; var c = veil; veil = null; c.style.opacity = '0'; c.style.visibility = ''; requestAnimationFrame(function () { requestAnimationFrame(function () { c.style.opacity = ''; }); }); }
    map.on('error', function (e) { if (!ready && !(e && e.sourceId)) fail(); });
    // Twelve seconds of drawn frames, not of the clock: a tab opened in the background draws none, so the
    // map cannot load there, and a plain timer gave it up before the reader ever looked (17 Dec 2026).
    var drawn = 0, lastBeat = 0;
    requestAnimationFrame(function beat(now) {
      if (ready || failed) return;
      if (lastBeat) drawn += Math.min(1000, now - lastBeat);
      lastBeat = now;
      if (drawn > 12000) fail(); else requestAnimationFrame(beat);
    });
    map.on('load', function () {
      // Paint changes land at once: with the library's 300 ms fade the route blinked out when the drawn
      // line handed over to the real layers, and the next day's finished route flashed before its draw.
      if (map.setTransition) map.setTransition({ duration: 0, delay: 0 });
      recolour(); addLayers();
      // Another day's dot goes to that day.
      map.on('click', 'trip-dots', function (e) {
        var d = e.features && e.features[0] && e.features[0].properties.day;
        if (headings[d]) goDay(d);
      });
      map.on('mouseenter', 'trip-dots', function () { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'trip-dots', function () { map.getCanvas().style.cursor = ''; });
      map.on('click', function () { map.scrollZoom.enable(); });
      map.on('dragstart', function () { map.scrollZoom.enable(); });
      // Pins are made again after every zoom, losing what was lit.
      map.on('zoomend', function () { lastFrom = null; clearFocus(); });
      // Once the reader has zoomed or dragged away from the fitted view (a
      // merged pin's click zooms in too), offer the way back.
      map.on('moveend', function () {
        if (!fitted || map.isMoving()) return;
        tagsIn();
        var off = map.project([fitted.center.lng, fitted.center.lat]), mid = map.project(map.getCenter());
        var reset = aside.querySelector('.journal-map__reset');
        reset.hidden = Math.abs(map.getZoom() - fitted.zoom) <= 0.08 && Math.hypot(off.x - mid.x, off.y - mid.y) <= 12;
        reset.textContent = shownView < 0 ? 'Reset view' : 'Back to route';
      });
      ready = true;
      building = false;
      html.classList.add('is-journal-map-ready');
      if (!isOn()) { unveil(); return; }
      map.resize();
      show(current(), true);
      map.once('idle', unveil);
      setTimeout(unveil, 1500);
    });
  }

  function start() {
    days = data.days;
    P = data.palette;
    headings = days.map(function (d) { return document.getElementById(d.id); });
    // The data file and the page must agree on the days, or there is no map.
    if (!days.length || headings.indexOf(null) >= 0) return;
    sections = headings.map(function (h) { return h.parentElement; });
    strip = main.querySelector('.travel-section-nav');
    // The whole trip: every road, walk and ride, each flight once (there and
    // back is one line), and the
    // places the stops gather in (within 150 km), named from the data file.
    var flown = {};
    days.forEach(function (d, i) {
      var legs = legsOf(i);
      ['drive', 'walk', 'ride'].forEach(function (k) { all[k] = all[k].concat(legs[k]); });
      if (d.flight) { var fk = [d.flight.from + '', d.flight.to + ''].sort().join(); if (!flown[fk]) { flown[fk] = 1; all.flight = all.flight.concat(legs.flight); } }
      d.stops.forEach(function (s) {
        var a = areas.filter(function (a) { return km([a.lat, a.lon], s.at) < 150; })[0];
        if (!a) { a = { lat: s.at[0], lon: s.at[1], first: i, pts: [], in: [] }; areas.push(a); }
        a.pts.push(s);
        if (a.in.indexOf(i) < 0) a.in.push(i);
        a.last = i;
      });
    });
    areas.forEach(function (a) {
      a.lat = a.pts.reduce(function (t, s) { return t + s.at[0]; }, 0) / a.pts.length;
      a.lon = a.pts.reduce(function (t, s) { return t + s.at[1]; }, 0) / a.pts.length;
      var named = (data.areas || []).filter(function (x) { return km(x.at, [a.lat, a.lon]) < 150; })[0];
      a.name = named ? named.name : '';
    });
    try { hidden = !!localStorage.getItem(KEY); } catch (e) {}
    if (strip) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'journal-map-toggle';
      toggleBtn.innerHTML = PIN_ICON + '<span></span>';
      toggleBtn.addEventListener('click', toggle);
      strip.appendChild(toggleBtn);
    }
    wide.addEventListener('change', sync);
    window.addEventListener('resize', function () {
      if (!isOn()) return;
      measure(); fitHeight();
      clearTimeout(resizeTimer);
      // The site sizes its spacing from the window, so after a resize the
      // sections step out of the wrapper, are read again and step back in.
      resizeTimer = setTimeout(function () {
        if (!isOn()) return;
        stepOut(); stepIn(); measure(); nudge(); fitHeight();
        if (map) { map.resize(); if (ready) { var day = shown; shownView = -2; show(day, true); } }
      }, 160);
    });
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(follow); }
    }, { passive: true });
    document.addEventListener('pointerover', point);
    sync();
  }

  // The map's own stylesheet and the journal's route data, then the page.
  var waitingFor = 2;
  function arrived() { if (!--waitingFor && data) start(); }
  var sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = files[3];
  sheet.onload = arrived;
  document.head.appendChild(sheet);
  fetch(files[0]).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (json) { data = json; arrived(); }).catch(function () {});
}());
