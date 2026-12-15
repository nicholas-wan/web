/* Work shows one full detection chart at a time. Start with phishing,
   advance only in view and use the same clock for the plot and its progress. */
(function () {
  'use strict';
  var root = document.querySelector('.anomaly-peek');
  if (!root) { return; }
  var NS = 'http://www.w3.org/2000/svg';
  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = !!(motionQuery && motionQuery.matches);

  function el(name, attrs, parent) {
    var node = document.createElementNS(NS, name);
    for (var k in attrs) { node.setAttribute(k, attrs[k]); }
    if (parent) { parent.appendChild(node); }
    return node;
  }
  function ease(f) { return f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2; }
  function lerp(a, b, f) { return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
  function clamp(f) { return Math.max(0, Math.min(1, f)); }

  // ---- Simulated signal ----
  // Uniform noise on ±6 has sigma 6/sqrt(3); the normal range is the expected
  // level ± 3 sigma, which plain noise never leaves. Two periodic anomalies.
  var SIGMA = 6 / Math.sqrt(3), BAND = 3 * SIGMA, MAX = 120;
  function expected(t) { return 58 + 20 * Math.sin(t / 9) + 7 * Math.sin(t / 3.1); }
  function noise(t) { var s = Math.sin(t * 12.9898 + 78.233) * 43758.5453; return ((s - Math.floor(s)) * 2 - 1) * 6; }
  function sample(t) {
    var v = expected(t) + noise(t);
    if (t % 37 === 19) { v += 7 * SIGMA; } else if (t % 53 === 30) { v -= 6 * SIGMA; }
    return v;
  }

  // ---- Full time-series chart ----
  function createSeries(host) {
    var svg = el('svg', { 'aria-hidden': 'true', focusable: 'false' }, host);
    var clipId = 'peek-clip-' + Math.random().toString(36).slice(2, 8);
    var clipRect = el('rect', {}, el('clipPath', { id: clipId }, el('defs', {}, svg)));
    var key = el('g', { class: 'peek-key' }, svg);
    el('rect', { x: 0, y: -8, width: 14, height: 8, rx: 2, class: 'peek-band' }, key);
    el('text', { x: 20, y: 0 }, key).textContent = 'Expected range';
    el('circle', { cx: 124, cy: -4, r: 4, fill: '#bb5d0d' }, key);
    el('text', { x: 134, y: 0 }, key).textContent = 'Outlier';
    var axis = el('line', { class: 'peek-axis' }, svg);
    var slide = el('g', {}, el('g', { 'clip-path': 'url(#' + clipId + ')' }, svg));
    var band = el('path', { class: 'peek-band' }, slide);
    var mid = el('path', { class: 'peek-mid' }, slide);
    var line = el('path', { class: 'peek-line' }, slide);
    var flags = el('g', {}, slide);
    var W = 0, H = 130, N = 60, dx = 0, pad = { top: 20, right: 6, bottom: 30, left: 6 };
    var t0 = 0, phase = 0, reveal = 0, STEP = 900;
    function y(v) { return pad.top + (H - pad.top - pad.bottom) * (1 - v / MAX); }
    function x(i) { return pad.left + i * dx; }
    function layout() {
      W = Math.round(host.clientWidth) || 300;
      key.setAttribute('transform', 'translate('+Math.max(0,(W - 174)/2)+' 126)');
      N = Math.max(30, Math.round(W / 6.5));
      dx = (W - pad.left - pad.right) / (N - 1);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
      clipRect.setAttribute('x', pad.left); clipRect.setAttribute('y', 0);
      clipRect.setAttribute('width', (W - pad.left - pad.right) * ease(reveal)); clipRect.setAttribute('height', H);
      axis.setAttribute('x1', pad.left); axis.setAttribute('x2', W - pad.right);
      axis.setAttribute('y1', H - pad.bottom + 0.5); axis.setAttribute('y2', H - pad.bottom + 0.5);
      draw();
    }
    function draw() {
      var top = '', bottom = '', m = '', l = '';
      flags.textContent = '';
      for (var i = 0; i <= N; i++) {
        var t = t0 + i, e = expected(t), v = sample(t), px = x(i).toFixed(1);
        top += (i ? 'L' : 'M') + px + ' ' + y(e + BAND).toFixed(1);
        m += (i ? 'L' : 'M') + px + ' ' + y(e).toFixed(1);
        l += (i ? 'L' : 'M') + px + ' ' + y(v).toFixed(1);
        var z = (v - e) / SIGMA;
        if (Math.abs(z) > 3) {
          var fx = x(i), fy = y(v);
          var ring = el('circle', { class: 'peek-pulse', cx: fx, cy: fy, r: 4.5 }, flags);
          ring.style.animationDelay = (-(performance.now() % 1600)).toFixed(0) + 'ms';
          el('circle', { class: 'peek-flag', cx: fx, cy: fy, r: 4.5 }, flags);
          var label = el('text', { class: 'peek-label', x: fx, y: fy + (z > 0 ? -10 : 19), 'text-anchor': 'middle' }, flags);
          label.textContent = (z > 0 ? '+' : '−') + Math.abs(z).toFixed(1) + 'σ';
        }
      }
      for (var j = N; j >= 0; j--) { bottom += 'L' + x(j).toFixed(1) + ' ' + y(expected(t0 + j) - BAND).toFixed(1); }
      band.setAttribute('d', top + bottom + 'Z');
      mid.setAttribute('d', m);
      line.setAttribute('d', l);
      slide.setAttribute('transform', 'translate(' + (-phase * dx).toFixed(2) + ' 0)');
    }
    return {
      layout: layout,
      open: function (still) {
        phase = t0 = 0;
        reveal = still ? 1 : 0;
        layout();
      },
      tick: function (dt) {
        if (reveal < 1) {
          reveal = Math.min(1, reveal + dt / 1250);
          clipRect.setAttribute('width', (W - pad.left - pad.right) * ease(reveal));
          return;
        }
        phase += dt / STEP;
        if (phase >= 1) { t0 += Math.floor(phase); phase %= 1; draw(); }
        else { slide.setAttribute('transform', 'translate(' + (-phase * dx).toFixed(2) + ' 0)'); }
      }
    };
  }

  // ---- Full graph chart: usual links, packets, an unusual link that comes and goes ----
  var NODES = [[0.10, 0.28], [0.08, 0.72], [0.27, 0.50], [0.30, 0.14], [0.26, 0.88],
    [0.70, 0.18], [0.90, 0.38], [0.68, 0.62], [0.90, 0.80], [0.52, 0.36]];
  var EDGES = [[0, 2], [1, 2], [3, 2], [4, 2], [2, 9], [9, 5], [9, 7], [5, 6], [7, 8], [6, 8], [0, 3], [1, 4], [9, 6], [2, 7]];
  var ODD = [[4, 5], [3, 8], [1, 6], [0, 7]];
  function createGraph(host) {
    var svg = el('svg', { 'aria-hidden': 'true', focusable: 'false' }, host);
    var CYCLE = 6500, GROW = 600, TRAVEL = 900, HOLD = 3600, FADE = 600;
    var W = 0, H = 130, pts = [];
    var edgeEls = EDGES.map(function () { return el('line', { class: 'peek-edge' }, svg); });
    var odd = el('path', { class: 'peek-odd', fill: 'none' }, svg);
    var nodeEls = NODES.map(function () { return el('circle', { class: 'peek-node', r: 4 }, svg); });
    var packets = [0, 1, 2].map(function () { return el('circle', { class: 'peek-packet', r: 2.2 }, svg); });
    var oddPacket = el('circle', { class: 'peek-odd-packet', r: 3 }, svg);
    var ring = el('circle', { class: 'peek-ring', r: 4 }, svg);
    var label = el('text', { class: 'peek-label', 'text-anchor': 'middle' }, svg);
    label.textContent = 'Unusual link';
    var gt = 0, nextPacket = 0, live = [], bends = [];
    // An unusual link bows just enough to miss other nodes; its label sits
    // where it crosses the fewest usual links.
    function bez(a, k, b, f) { return lerp(lerp(a, k, f), lerp(k, b, f), f); }
    function bend(pair, lw) {
      var a = pts[pair[0]], b = pts[pair[1]], m = lerp(a, b, 0.5), len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      var nx = (a.y - b.y) / len, ny = (b.x - a.x) / len, best = null;
      for (var i0 = 0; i0 < 21; i0++) {
        var s = (i0 % 2 ? -4 : 4) * Math.ceil(i0 / 2);
        if (best && best.gap >= 14) { break; }
        var k = { x: m.x + nx * s * 2, y: m.y + ny * s * 2 }, gap = Infinity;
        for (var i = 1; i < 24; i++) {
          var q = bez(a, k, b, i / 24);
          if (q.y < 6 || q.y > H - 6) { gap = -1; }
          pts.forEach(function (n, j) { if (j !== pair[0] && j !== pair[1]) { gap = Math.min(gap, Math.hypot(q.x - n.x, q.y - n.y)); } });
        }
        if (!best || gap > best.gap) { best = { k: k, gap: gap }; }
      }
      var k = best.k, lab = null;
      [0.5, 0.42, 0.58, 0.34, 0.66].forEach(function (f) {
        var q = bez(a, k, b, f);
        // Above the curve first; then below, or beside it where it runs steep.
        [[0, -7], [0, 15], [lw / 2 + 8, 4], [-lw / 2 - 8, 4]].forEach(function (o) {
          var x = Math.max(lw / 2 + 3, Math.min(W - lw / 2 - 3, q.x + o[0])), y = Math.max(13, Math.min(H - 3, q.y + o[1])), hits = 0;
          function hit(p) { if (Math.abs(p.x - x) < lw / 2 + 6 && p.y > y - 15 && p.y < y + 6) { hits++; } }
          EDGES.forEach(function (e) { for (var i = 0; i <= 40; i++) { hit(lerp(pts[e[0]], pts[e[1]], i / 40)); } });
          for (var i = 0; i <= 60; i++) { hit(bez(a, k, b, i / 60)); }
          pts.forEach(function (n) { hit(n); hit({ x: n.x, y: n.y - 4 }); hit({ x: n.x, y: n.y + 4 }); });
          if (!lab || hits < lab.hits) { lab = { x: x, y: y, hits: hits }; }
        });
      });
      return { k: k, lab: lab };
    }
    function layout() {
      W = Math.round(host.clientWidth) || 300;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
      pts = NODES.map(function (p) { return { x: 12 + p[0] * (W - 24), y: 18 + p[1] * (H - 36) }; });
      EDGES.forEach(function (e, k) {
        edgeEls[k].setAttribute('x1', pts[e[0]].x); edgeEls[k].setAttribute('y1', pts[e[0]].y);
        edgeEls[k].setAttribute('x2', pts[e[1]].x); edgeEls[k].setAttribute('y2', pts[e[1]].y);
      });
      nodeEls.forEach(function (n, k) { n.setAttribute('cx', pts[k].x); n.setAttribute('cy', pts[k].y); });
      var lw = 66;
      try { lw = label.getComputedTextLength() || lw; } catch (e) {}
      bends = ODD.map(function (pair) { return bend(pair, lw); });
      render(false);
    }
    function render(withPackets) {
      if (withPackets && gt >= nextPacket) {
        var e = EDGES[(Math.floor(gt / 420) * 5) % EDGES.length];
        live.push({ e: Math.floor(gt / 420) % 2 ? e : [e[1], e[0]], start: gt });
        nextPacket = gt + 420;
      }
      live = live.filter(function (p) { return gt - p.start < 1100; });
      packets.forEach(function (c, k) {
        // Keep ordinary traffic quiet while the unusual link travels.
        var p = withPackets && live[k];
        c.style.opacity = (0.26 + 0.74 * ease(clamp((gt % CYCLE - GROW - TRAVEL) / 600))).toFixed(2);
        if (!p) { c.setAttribute('visibility', 'hidden'); return; }
        var q = lerp(pts[p.e[0]], pts[p.e[1]], ease((gt - p.start) / 1100));
        c.setAttribute('cx', q.x.toFixed(1)); c.setAttribute('cy', q.y.toFixed(1)); c.setAttribute('visibility', 'visible');
      });
      var c = gt % CYCLE, pick = Math.floor(gt / CYCLE) % ODD.length, pair = ODD[pick], bd = bends[pick];
      var a = pts[pair[0]], b = pts[pair[1]];
      var fade = c > HOLD ? 1 - ease(clamp((c - HOLD) / FADE)) : 1;
      edgeEls.forEach(function (edge) { edge.style.opacity = (1 - 0.6 * fade * ease(clamp(c / GROW))).toFixed(2); });
      // Grow along the bow: the first part of the curve, cut at f.
      var f = ease(Math.min(1, c / GROW)), end = bez(a, bd.k, b, f), kf = lerp(a, bd.k, f);
      odd.setAttribute('d', 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + 'Q' + kf.x.toFixed(1) + ' ' + kf.y.toFixed(1) + ' ' + end.x.toFixed(1) + ' ' + end.y.toFixed(1));
      odd.style.opacity = fade.toFixed(3);
      var tp = (c - GROW) / TRAVEL;
      if (tp > 0 && tp < 1) {
        var q = bez(a, bd.k, b, ease(tp));
        oddPacket.setAttribute('cx', q.x.toFixed(1)); oddPacket.setAttribute('cy', q.y.toFixed(1)); oddPacket.setAttribute('visibility', 'visible');
      } else { oddPacket.setAttribute('visibility', 'hidden'); }
      var rp = (c - GROW - TRAVEL) / 1200;
      if (rp > 0 && rp < 1) {
        ring.setAttribute('cx', b.x); ring.setAttribute('cy', b.y);
        ring.setAttribute('r', (4 + rp * 10).toFixed(1)); ring.style.opacity = (0.9 * (1 - rp)).toFixed(3);
        ring.setAttribute('visibility', 'visible');
      } else { ring.setAttribute('visibility', 'hidden'); }
      nodeEls.forEach(function (n, k) { n.classList.toggle('is-odd', k === pair[1] && c > GROW + TRAVEL && fade > 0); });
      label.setAttribute('x', bd.lab.x.toFixed(1));
      label.setAttribute('y', bd.lab.y.toFixed(1));
      label.style.opacity = (ease(clamp((c - GROW) / 300)) * fade).toFixed(3);
    }
    return {
      layout: layout,
      open: function (still) {
        gt = still ? GROW + TRAVEL + 1300 : 0;
        nextPacket = 0;
        live = [];
        layout();
      },
      tick: function (dt) { gt += dt; render(true); }
    };
  }

  // ---- Phishing domains: a copy lifts off a real sign-in page; a hyphen for
  // a dot and an altered logo are marked, each named in a key as it shows
  // (owner, Oct 2026). Unnumbered: what differs, not the detector's steps.
  var TEAL = '#11807d', AMBER = '#c46d1c', INK = '#20343d', SOFT = '#d7e4e2';
  function dash(node, f) { node.setAttribute('stroke-dashoffset', (1 - f).toFixed(3)); node.setAttribute('visibility', f > 0 ? 'visible' : 'hidden'); }
  function drawable(node) { node.setAttribute('pathLength', 1); node.setAttribute('stroke-dasharray', '1 1'); return node; }
  function createSite(host) {
    var caption = host.parentElement.querySelector('.anomaly-card__note');
    var prompt = caption.textContent;
    var svg = el('svg', { 'aria-hidden': 'true', focusable: 'false' }, host);

    var depthId='depth-'+Math.random().toString(36).slice(2,8), defs=el('defs',{},svg);
    var surface=el('linearGradient',{id:depthId+'surface',x1:0,y1:0,x2:0,y2:1},defs);
    el('stop',{offset:0,'stop-color':'#ffffff'},surface);el('stop',{offset:1,'stop-color':'#f4f7f5'},surface);
    var buttonGradient=el('linearGradient',{id:depthId+'button',x1:0,y1:0,x2:0,y2:1},defs);
    el('stop',{offset:0,'stop-color':'#249b91'},buttonGradient);el('stop',{offset:1,'stop-color':'#076b69'},buttonGradient);
    // Pages sit 6 higher than before the key, so the plot keeps its 130.
    var W = 0, H = 130, PY = 8, PH = 104, pw = 0, x0 = 4, x1 = 0, t = 0, DUR = 4800, LOOP = 10000;
    var pages = [], marks = {}, swapX = 0, swapW = 0, tx = 22;
    // A dot swapped for a hyphen (eservices.example.sg -> eservices-example.sg).
    // Narrow bars use the shorter "my" pair rather than cutting the address.
    var NAMES = ['eservices', 'my'], name = NAMES[0];
    function fill(p) {
      p.url.textContent = name + (p.fake ? '' : '.example.sg');
      if (!p.fake) { return; }
      p.swap = el('tspan', {}, p.url); p.swap.textContent = '-';
      p.url.appendChild(document.createTextNode('example.sg'));
    }
    function page(fake) {
      var g = el('g', {}, svg), p = { g: g };
      p.shadow = el('rect',{y:PY+3,height:PH,rx:9,fill:'#173e35',opacity:0.10},g);
      p.box = el('rect', { y: PY, height: PH, rx: 9, fill: 'url(#'+depthId+'surface)', stroke: '#bbd0c8', 'stroke-width': 1.2 }, g);
      // Compact browser chrome, inside the existing card footprint.
      p.chrome = el('path',{fill:'#e8efec'},g);
      [9,14,19].forEach(function(x){el('circle',{cx:x,cy:PY+5.5,r:1.35,fill:'#91aaa0'},g);});
      p.tab = el('path',{fill:'#fff',stroke:'#d5e1db','stroke-width':0.65},g);
      p.divider = el('path',{fill:'none',stroke:'#d8e4de','stroke-width':0.7},g);
      p.bar = el('rect', { x: 6, y: PY + 12, height: 18, rx: 4, fill: '#f2f8f7' }, g);
      p.bar.setAttribute('stroke','#ffffff');p.bar.setAttribute('stroke-width','0.8');
      p.lock = el('g', {}, g);
      el('path', { d: 'M12 ' + (PY + 15) + 'v-2a2.5 2.5 0 0 1 5 0v2', fill: 'none', stroke: TEAL, 'stroke-width': 1.2, opacity: 0.7 }, p.lock);
      el('rect', { x: 11, y: PY + 14.5, width: 7, height: 5, rx: 1.2, fill: TEAL, opacity: 0.7 }, p.lock);
      if(fake){p.highlight=el('rect',{y:PY+14,height:16,rx:2,fill:AMBER,opacity:0},g);}
      p.url = el('text', { class: 'peek-url', x: 22, y: PY + 25.5 }, g);
      p.logo = el('circle', { r: fake ? 9 : 10, fill: fake ? '#2a9d8a' : TEAL }, g);
      p.tick = el('path', { fill: 'none', stroke: '#fff', 'stroke-width': fake ? 2.4 : 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      p.title = el('rect', { y: PY + 62, height: 5, rx: 2.5, fill: INK, opacity: 0.78 }, g);
      p.field = el('rect', { x: 12, y: PY + 73, height: 10, rx: 3, fill: 'none', stroke: SOFT }, g);
      p.button = el('rect', { x: 12, y: PY + 88, height: 11, rx: 4, fill: TEAL }, g);
      p.button.setAttribute('fill','url(#'+depthId+'button)');
      p.field.setAttribute('fill','#ffffff');p.field.setAttribute('stroke','#c5d8d0');
      p.edge=el('path',{fill:'none',stroke:'#ffffff','stroke-width':1,opacity:0.8},g);
      p.fake = fake;
      return p;
    }
    pages = [page(false), page(true)];
    var real = pages[0], fake = pages[1], stroke = { fill: 'none', stroke: AMBER, 'stroke-width': 1.5, 'stroke-linecap': 'round' };
    ['url', 'logo', 'outline'].forEach(function (k) { marks[k] = drawable(el('path', stroke, svg)); });
    marks.outline.setAttribute('stroke-width', 1.8);
    // Compare the same features on both pages, then retain only the differences.
    var referenceMark = drawable(el('path', {fill:'none',stroke:TEAL,'stroke-width':1.5,'stroke-linecap':'round'}, svg));
    var comparisonLink = drawable(el('path', {fill:'none',stroke:TEAL,'stroke-width':1,'stroke-dasharray':'2 3',opacity:0.45}, svg));
    var referenceLogo = drawable(el('path', {fill:'none',stroke:TEAL,'stroke-width':1,opacity:0.6}, svg));
    var tag = el('g', {}, svg);
    var tagBox = el('rect', { width: 64, height: 16, rx: 8, fill: AMBER }, tag);
    var tagText = el('text', { class: 'peek-tag', 'text-anchor': 'middle' }, tag);
    tagText.textContent = 'Phishing';
    // The key: each entry's swatch repeats its mark (a marked character, a ring).
    function keyItem(label, ring) {
      var g = el('g', {}, svg), k = { g: g };
      if (ring) { el('circle', { cx: 5, cy: -4, r: 4.5, fill: 'none', stroke: AMBER, 'stroke-width': 1.5 }, g); }
      else {
        el('rect', { x: 1.5, y: -10, width: 7, height: 11, rx: 1.5, fill: AMBER, opacity: 0.18 }, g);
        el('path', { d: 'M2 0.5h6', stroke: AMBER, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, g);
        el('text', { class: 'peek-url', x: 5, y: -1.5, 'text-anchor': 'middle', style: 'fill:' + AMBER }, g).textContent = '-';
      }
      k.text = el('text', { class: 'peek-key', x: 15 }, g);
      k.text.textContent = label;
      return k;
    }
    var legend = [keyItem('Domain squatting', false), keyItem('Altered logo', true)];
    function layout() {
      W = Math.round(host.clientWidth) || 300;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
      // The narrowest phones tighten the gap and padding so the address fits.
      var narrow = W < 240, gap = Math.max(narrow ? 6 : 14, Math.min(24, W * 0.06)), inset = narrow ? 3 : 6;
      x0 = narrow ? 2 : 4; pw = (W - 2 * x0 - gap) / 2; x1 = x0 + pw + gap; tx = narrow ? 17 : 22;
      pages.forEach(function (p) {
        p.url.setAttribute('x', tx); p.url.setAttribute('letter-spacing', narrow ? -0.2 : 0);
        p.lock.setAttribute('transform', 'translate(' + (tx - 22) + ' 6)');
        p.bar.setAttribute('x', inset); p.bar.setAttribute('width', pw - 2 * inset);
        var cx = pw / 2 + (p.fake ? 2 : 0), cy = PY + (p.fake ? 45 : 44);
        p.chrome.setAttribute('d','M0 '+(PY+9)+'Q0 '+PY+' 9 '+PY+'H'+(pw-9)+'Q'+pw+' '+PY+' '+pw+' '+(PY+9)+'V'+(PY+33)+'H0Z');
        p.tab.setAttribute('d','M27 '+(PY+10)+'L29 '+(PY+3)+'H'+Math.min(65,pw-10)+'L'+Math.min(68,pw-7)+' '+(PY+10)+'Z');
        p.divider.setAttribute('d','M1 '+(PY+33)+'H'+(pw-1));
        p.box.setAttribute('width', pw);p.shadow.setAttribute('width',pw);
        p.edge.setAttribute('d','M5 '+(PY+8)+'Q5 '+(PY+2)+' 11 '+(PY+2)+'H'+(pw-11));
        p.logo.setAttribute('cx', cx); p.logo.setAttribute('cy', cy);
        // The copy's check is tipped 14 degrees: just enough to slip past an exact match.
        p.tick.setAttribute('d', 'M' + (cx - 6) + ' ' + cy + 'l4 4 8-9');
        if (p.fake) { p.tick.setAttribute('transform', 'rotate(-14 ' + cx + ' ' + cy + ')'); }
        p.title.setAttribute('x', pw * 0.25); p.title.setAttribute('width', pw * 0.5);
        p.field.setAttribute('width', pw - 24); p.button.setAttribute('width', pw - 24);
      });
      var room = pw - inset - tx - (narrow ? 3 : 6);
      name = NAMES[0]; pages.forEach(fill);
      try {
        if (fake.url.getComputedTextLength() > room) { name = NAMES[1]; pages.forEach(fill); }
        if (fake.url.getComputedTextLength() > room) { pages.forEach(function (p) { p.url.setAttribute('letter-spacing', -0.45); }); }
      } catch (e) {}
      // Underline the hyphen (at least 6px wide); estimate while hidden.
      try { swapX = fake.url.getSubStringLength(0, name.length); swapW = fake.url.getSubStringLength(name.length, 1); } catch (e) { swapX = 0; }
      if (!swapX) { swapX = 54; swapW = 4; }
      if (swapW < 6) { swapX -= (6 - swapW) / 2; swapW = 6; }
      marks.url.setAttribute('d', 'M' + (x1 + tx + swapX).toFixed(1) + ' ' + (PY + 29) + 'h' + swapW.toFixed(1));
      fake.highlight.setAttribute('x',tx+swapX-2);fake.highlight.setAttribute('width',swapW+4);
      var referenceX = x0 + tx + swapX, candidateX = x1 + tx + swapX;
      referenceMark.setAttribute('d', 'M'+referenceX+' '+(PY+29)+'h'+swapW);
      comparisonLink.setAttribute('d', 'M'+(referenceX+swapW/2)+' '+(PY+32)+'H'+(candidateX+swapW/2));
      var lx = x1 + pw / 2 + 2, ly = PY + 45;
      referenceLogo.setAttribute('d', 'M'+(x0+pw/2)+' '+(PY+29)+'a15 15 0 1 1-.01 0');
      // The key ends under the copy's right edge when it fits, else centres;
      // a tight bar narrows the gap between entries rather than wrap.
      var kw = legend.map(function (k) { var w = 0; try { w = k.text.getComputedTextLength(); } catch (e) {} return 15 + (w || 80); });
      var kgap = Math.max(8, Math.min(16, W - 4 - kw[0] - kw[1])), kspan = kw[0] + kgap + kw[1];
      var kx = x1 + pw - kspan >= x0 + pw + 2 ? x1 + pw - kspan : Math.max(2, (W - kspan) / 2);
      legend[0].x = kx; legend[1].x = kx + kw[0] + kgap;
      marks.logo.setAttribute('d', 'M' + lx + ' ' + (ly - 15) + 'a15 15 0 1 1-.01 0');
      var r = 9, w = pw - 2 * r, h = PH - 2 * r;
      marks.outline.setAttribute('d', 'M' + (x1 + r) + ' ' + PY + 'h' + w + 'a9 9 0 0 1 9 9v' + h + 'a9 9 0 0 1-9 9h-' + w + 'a9 9 0 0 1-9-9v-' + h + 'a9 9 0 0 1 9-9z');
      tagBox.setAttribute('x', x1 + pw - 64); tagBox.setAttribute('y', PY - 8);
      tagText.setAttribute('x', x1 + pw - 32); tagText.setAttribute('y', PY + 4);
      render();
    }
    function render() {
      var c = reduce ? DUR : t % LOOP;
      var note = c >= 3450 && c < 9500 ? 'A hyphen replaces a dot. The logo changes, too.' : prompt;
      if (caption.textContent !== note) caption.textContent = note;
      var split = ease(clamp((c-250)/1050));
      var clear = reduce ? 1 : 1-ease(clamp((c-9500)/500));
      // Start as one centred window. Keep it still until the copy separates,
      // then hold both addresses in place through the comparison.
      var mid = (x0 + x1) / 2, spread = split * clear;
      real.g.setAttribute('transform','translate('+lerpX(x0)+' 0)');
      fake.g.setAttribute('transform','translate('+lerpX(x1)+' 0)');
      fake.g.style.opacity=(clamp(split * 3)*clear).toFixed(3);
      function lerpX(end) { return (mid + (end - mid) * spread).toFixed(2); }
      // Attention follows corresponding punctuation, making the substitution legible.
      var address=ease(clamp((c-1450)/450));
      var relation=ease(clamp((c-1650)/650));
      var altered=ease(clamp((c-2050)/450));
      var comparisonFade=reduce?0:1-clamp((c-2900)/600);
      dash(referenceMark,address);referenceMark.style.opacity=(comparisonFade*clear).toFixed(3);
      dash(comparisonLink,relation);comparisonLink.style.opacity=(0.32*comparisonFade*clear).toFixed(3);
      dash(marks.url,altered);fake.highlight.style.opacity=(0.18*altered*clear).toFixed(3);fake.swap.setAttribute('fill',altered>0.1?AMBER:INK);
      // A second paired comparison distinguishes the copied emblem from the reference.
      var logo=ease(clamp((c-2800)/650));
      dash(referenceLogo,logo);referenceLogo.style.opacity=((reduce?0:0.5*(1-clamp((c-3650)/650)))*clear).toFixed(3);
      dash(marks.logo,logo);
      dash(marks.outline,ease(clamp((c-3700)/700)));
      Object.keys(marks).forEach(function(k){marks[k].style.opacity=clear.toFixed(3);});
      var tg=ease(clamp((c-4350)/350));
      tag.style.opacity=(tg*clear).toFixed(3);
      tag.setAttribute('transform','translate(0 '+(2*(1-tg)).toFixed(2)+')');
      // Each key entry settles in as its own mark finishes, then holds.
      [ease(clamp((c-2300)/450)),ease(clamp((c-3200)/450))].forEach(function(f,i){
        legend[i].g.style.opacity=(f*clear).toFixed(3);
        legend[i].g.setAttribute('transform','translate('+legend[i].x.toFixed(1)+' '+(PY+PH+15+2*(1-f)).toFixed(2)+')');
      });
    }
    return {
      layout: layout,
      open: function (still) { t = still ? DUR : 0; layout(); },
      tick: function (dt) {
        t = (t + dt) % LOOP;
        if (t < DUR || t >= 9500) render();
      }
    };
  }

  // A single fixed-height stage. Choosing a chart takes it out of rotation.
  var play = root.parentElement.querySelector('.anomaly-play');
  var makers = { site: createSite, series: createSeries, graph: createGraph };
  var charts = Array.from(root.querySelectorAll('[data-peek]'), function (button, index) {
    var panel = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', function () {
      automatic = false;
      select(index);
    });
    return {
      button: button,
      bar: button.querySelector('span'),
      panel: panel,
      make: makers[button.dataset.peek]
    };
  });
  var active, current, elapsed, last, frame;
  var visible = !('IntersectionObserver' in window);
  var paused = false, automatic = true;
  var duration = 8000;

  function select(index) {
    if (active) {
      active.panel.hidden = true;
      active.button.setAttribute('aria-pressed', 'false');
      active.bar.style.transform = '';
    }
    current = index;
    active = charts[index];
    active.panel.hidden = false;
    active.button.setAttribute('aria-pressed', 'true');
    if (!active.chart) active.chart = active.make(active.panel.querySelector('.anomaly-card__plot'));
    active.chart.open(reduce || paused);
    elapsed = 0;
    sync();
  }

  function progress() {
    active.bar.style.transform = 'scaleX(' + (automatic && !reduce ? elapsed / duration : 1) + ')';
  }
  function tick(now) {
    var dt = Math.min(100, now - last);
    last = now;
    if (automatic) {
      elapsed += dt;
      if (elapsed >= duration) {
        select((current + 1) % charts.length);
        return;
      }
      progress();
    }
    active.chart.tick(dt);
    frame = window.requestAnimationFrame(tick);
  }
  function sync() {
    var running = visible && !document.hidden && !paused && !reduce;
    window.cancelAnimationFrame(frame);
    active.panel.classList.toggle('is-paused', !running);
    progress();
    if (running) {
      last = performance.now();
      frame = window.requestAnimationFrame(tick);
    }
  }

  play.addEventListener('click', function () {
    paused = !paused;
    play.setAttribute('aria-label', paused ? 'Play charts' : 'Pause charts');
    play.classList.toggle('is-paused', paused);
    sync();
  });
  select(0);
  if (!visible) {
    new IntersectionObserver(function (entries) {
      visible = entries[entries.length - 1].intersectionRatio >= 0.45;
      sync();
    }, { threshold: 0.45 }).observe(root);
  }
  document.addEventListener('visibilitychange', sync);
  motionQuery.addEventListener('change', function () {
    reduce = motionQuery.matches;
    select(current);
  });
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () { active.chart.layout(); }).observe(root);
  }
  if (document.fonts) document.fonts.ready.then(function () { active.chart.layout(); });
})();
