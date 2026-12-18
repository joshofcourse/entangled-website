/* Entangled — brand intro page
   1. Intro: the line draws left to right while the camera follows it, loops into the e,
             then its trailing end retracts so only the e is left.
   2. Hero:  images fade in inside that drawn e. Scrolling swaps images/colours while the
             artwork drifts behind the fixed e. After the last image the e turns back into
             the line and runs off screen to the right.
   3. Story: words fill in from 20% opacity and the lines draw with the scroll. */
(function () {
  'use strict';

  var FRAME_W = 1440, FRAME_H = 920;
  var NARROW_W = 690;            // design width shown on narrow screens
  var NARROW_SHIFT = 22;         // extra camera travel so the e stays centred when narrow
  var CAM_END = 1810;            // camera x where the line's e sits in frame
  var LINE_X = -132;             // path offset inside the camera group
  var STUB_X = 485;              // frame x where the e's left stub is cut off
  var DRAW_MS = 2200;
  var RETRACT_MS = 560;          // trailing line pulling in to leave just the e
  var IMAGE_AT = 0.5;            // how far through that pull the first image starts fading in
  var CORNER = 16;               // corner radius on the line's two ends, the whole time
  var HALF_W = 78;               // half the line's stroke width
  var PARALLAX = 14;             // px (design units) the artwork drifts either side of centre per image
  var SETTLE_MS = 460;           // how long a new image takes to ease into place
  var HERO_ZOOM = 1.5;           // the whole hero stage grows to this scale across the hero scroll
  var STEPS = [0, 0.24, 0.48, 0.74, 1];   // hero scroll progress: image 1, 2, 3, then the line exits
  var BG = ['--bg-1', '--bg-2', '--bg-3', '--bg-intro'];
  var GLOW = ['--glow-1', '--glow-2', '--glow-3'];
  var EXIT = 3;

  // The line. D_MAIN ends on the e; D_EXIT carries it off the right of the screen.
  var D_MAIN = 'M -2000 1091 L 0 189.8 C 470 -22.2 556 653.8 980 653.8 C 1350 653.8 1305.94 308.24 1604 143.8 C 1836 15.8 2065.07 73.97 2341 175.3 C 2582 263.8 2731.82 247.56 2794 175.3 C 2920.5 28.3 2747.17 -93.7 2620 100.3 C 2492.83 294.3 2566 421.8 2687.5 436.8 C 2764.5 446.3 2828.5 395.3 2892.5 331.8';
  var D_EXIT = ' C 3016 215.8 3167 175.3 3395 175.3 L 4300 175.3';

  var root = document.documentElement;
  var body = document.body;
  var stage = document.getElementById('stage');
  var hero = document.getElementById('hero');
  var story = document.getElementById('story');
  var camera = document.getElementById('camera');
  var linePath = document.getElementById('linePath');
  var lineGlow = document.getElementById('lineGlow');
  var cameraGlow = document.getElementById('cameraGlow');
  var eEl = document.getElementById('e');
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /* ---------- Line geometry ---------- */
  linePath.setAttribute('d', D_MAIN);
  var lenE = linePath.getTotalLength();          // length at the end of the e
  linePath.setAttribute('d', D_MAIN + D_EXIT);
  var total = linePath.getTotalLength();
  lineGlow.setAttribute('d', D_MAIN + D_EXIT);
  var lenStub = lenE;                            // length where the e's left stub starts
  var stubLocalX = STUB_X + CAM_END - LINE_X;
  while (lenStub > 0 && linePath.getPointAtLength(lenStub).x > stubLocalX) lenStub -= 2;

  // Show only the stretch of line between lengths a and b. The stroke stops short of each end and a
  // filled end piece with rounded outer corners finishes it off.
  var capA = document.getElementById('capA');
  var capB = document.getElementById('capB');
  var lineA = 0, lineB = 0, capR = CORNER;
  function dashFor(a, b) {
    return '0 ' + a.toFixed(1) + ' ' + Math.max(0, b - a).toFixed(1) + ' ' + (total + 100);
  }
  // end piece at length `at`, facing along the line (dir 1) or back along it (dir -1)
  function capPath(path, at, dir, r, h) {
    // Built as a straight continuation of the stroke's own cut end (r back from `at`), so the two
    // always meet flush, even on tight curves.
    var base = at - dir * r;
    var B = path.getPointAtLength(base);
    var F = path.getPointAtLength(base + dir * 1.5), Q = path.getPointAtLength(base - dir * 1.5);
    var tx = F.x - Q.x, ty = F.y - Q.y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
    tx /= tl; ty /= tl;
    var P = { x: B.x + tx * r, y: B.y + ty * r };
    var nx = -ty, ny = tx, k = 0.5523, back = r + 3;
    var pt = function (t, n) { return (P.x + tx * t + nx * n).toFixed(2) + ' ' + (P.y + ty * t + ny * n).toFixed(2); };
    return 'M ' + pt(-back, h) + ' L ' + pt(-r, h) +
      ' C ' + pt(-r * (1 - k), h) + ' ' + pt(0, h - r * (1 - k)) + ' ' + pt(0, h - r) +
      ' L ' + pt(0, -(h - r)) +
      ' C ' + pt(0, -(h - r * (1 - k))) + ' ' + pt(-r * (1 - k), -h) + ' ' + pt(-r, -h) +
      ' L ' + pt(-back, -h) + ' Z';
  }
  function renderLine() {
    var a = lineA, b = lineB, r = capR;
    lineGlow.style.strokeDasharray = dashFor(a, b);
    if (r < 0.1 || b - a < 2 * r + 8) {
      linePath.style.strokeDasharray = dashFor(a, b);
      capA.setAttribute('d', '');
      capB.setAttribute('d', '');
      return;
    }
    linePath.style.strokeDasharray = dashFor(a + r, b - r);
    capA.setAttribute('d', capPath(linePath, a, -1, r, HALF_W));
    capB.setAttribute('d', capPath(linePath, b, 1, r, HALF_W));
  }
  function setLine(a, b) { lineA = a; lineB = b; renderLine(); }

  // The scroll-drawn lines further down: draw a path from its start up to `len`, with the same rounded tip.
  function addTip(path) {
    var tip = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    tip.setAttribute('class', 'tip');
    path.parentNode.insertBefore(tip, path.nextSibling);
    return tip;
  }
  function drawTo(path, tip, pathLen, len, halfW) {
    var r = len < 2 * CORNER + 8 ? 0 : CORNER;
    path.style.strokeDasharray = Math.max(0, len - r).toFixed(1) + ' ' + (pathLen + 100);
    tip.setAttribute('d', r ? capPath(path, len, 1, r, halfW) : '');
  }
  /* ---------- Stage scale ---------- */
  var state = -1;      // -1 = intro, 0..2 = images, 3 = line exits
  var scale = 1, visW = FRAME_W, shift = 0, cam = 0;
  function setCam(x) {
    cam = x;
    var tr = 'translate(' + (-x).toFixed(2) + ' 0)';
    camera.setAttribute('transform', tr);
    cameraGlow.setAttribute('transform', tr);
  }
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var w = vw < 900 ? NARROW_W : FRAME_W;
    scale = Math.min(vw / w, vh / FRAME_H);
    visW = vw / scale;                           // design units visible across the viewport
    shift = visW < 1100 ? NARROW_SHIFT : 0;
    stage.style.setProperty('--s', scale.toFixed(4));
    stage.style.setProperty('--ex', -shift + 'px');
    if (state >= 0) setCam(CAM_END + shift);
  }

  /* ---------- Hero state ---------- */
  var inStory = false, storyZone = 0, fillTimer = 0;
  function setBg(name, fade) {
    if (fade) {
      root.classList.add('bg-fade');
      setTimeout(function () { root.classList.remove('bg-fade'); }, 550);
    }
    root.style.setProperty('--bg', 'var(' + name + ')');
  }
  // images showing: once they have faded in over the white e, hide the line underneath
  function showImages(fromIntro) {
    body.classList.remove('is-intro', 'is-exit');
    if (!fromIntro) setLine(lenStub, lenE);      // (the intro is still pulling the tail in itself)
    clearTimeout(fillTimer);
    fillTimer = setTimeout(function () { body.classList.add('is-filled'); }, 380);
  }
  function setState(i) {
    if (i === state) return;
    var prev = state;
    state = i;
    if (i === EXIT) {
      clearTimeout(fillTimer);
      body.classList.remove('is-filled');
      body.classList.add('is-exit');             // images fade back to the white e
    } else {
      slides.forEach(function (sl, n) { sl.classList.toggle('is-on', n === i); });
      root.style.setProperty('--glow', 'var(' + GLOW[i] + ')');
      if (prev === -1 || prev === EXIT) showImages(prev === -1); else settle();
    }
    if (!inStory) setBg(BG[i], prev === -1 || prev === EXIT || i === EXIT);
  }

  /* ---------- Parallax inside the e ---------- */
  var drift = PARALLAX, kick = 0, kickStart = 0, kicking = false;
  function paint() {
    eEl.style.setProperty('--py', (drift + kick * 18).toFixed(2));
    eEl.style.setProperty('--ps', (1 + kick * 0.02).toFixed(4));
  }
  function settleFrame(now) {
    var t = clamp((now - kickStart) / SETTLE_MS, 0, 1);
    kick = Math.pow(1 - t, 3);
    paint();
    if (t < 1) requestAnimationFrame(settleFrame); else kicking = false;
  }
  function settle() {
    if (reduced) return;
    kick = 1;
    kickStart = performance.now();
    if (!kicking) { kicking = true; requestAnimationFrame(settleFrame); }
  }

  /* ---------- Intro ---------- */
  function endIntro() {
    root.classList.remove('is-locked');
    setCam(CAM_END + shift);
    setState(0);
    onScroll();
  }

  // first length along the line that is on screen for a given camera position
  function firstVisible(camX) {
    var left = FRAME_W / 2 - visW / 2 + camX - 110;
    var l = 0;
    while (l < lenE && linePath.getPointAtLength(l).x + LINE_X < left) l += 20;
    return Math.max(0, l - 20);
  }

  function playIntro() {
    var visLeft = FRAME_W / 2 - visW / 2;        // frame x of the viewport's left edge
    var camEnd = CAM_END + shift;
    var lead = visLeft + visW * 0.62;            // where the tip rides while the camera follows
    var start = firstVisible(0);                 // no time spent drawing off screen
    var tailFrom = 0;

    setLine(start, start);
    var t0 = null, last = null, t1 = null;
    function frame(now) {
      if (t0 === null) { t0 = now; last = now; }
      var k = 1 - Math.exp(-(now - last) / 90);  // frame-rate independent camera easing
      last = now;

      // 1. draw
      var t = clamp((now - t0) / DRAW_MS, 0, 1);
      var head = start + (lenE - start) * easeInOut(t);
      var tipX = linePath.getPointAtLength(head).x + LINE_X;
      var target = clamp(tipX - lead, 0, camEnd);
      if (t > 0.7) target = Math.max(target, cam);            // never drift back while the e loops
      var c = cam + (target - cam) * k;
      if (t === 1 && Math.abs(camEnd - c) < 0.5) c = camEnd;
      setCam(c);

      if (t < 1 || c !== camEnd) { setLine(start, head); requestAnimationFrame(frame); return; }

      // 2. retract the trailing line, leaving just the e; the first image starts fading in part-way
      if (t1 === null) { t1 = now; tailFrom = firstVisible(camEnd); body.classList.add('is-brand'); }
      var r = clamp((now - t1) / RETRACT_MS, 0, 1);
      if (r >= IMAGE_AT && state === -1) endIntro();
      if (state === EXIT) return;                              // scrolled away already: scroll owns the line now
      setLine(tailFrom + (lenStub - tailFrom) * easeInOut(r), lenE);
      if (r < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Story: word fill + line draw ---------- */
  var fills = Array.prototype.map.call(document.querySelectorAll('[data-fill]'), function (p) {
    var words = p.textContent.trim().split(/\s+/);
    p.setAttribute('aria-label', p.textContent.trim());
    p.textContent = '';
    var spans = words.map(function (w, i) {
      var s = document.createElement('span');
      s.className = 'w';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = w;
      p.appendChild(s);
      if (i < words.length - 1) p.appendChild(document.createTextNode(' '));
      return s;
    });
    return { el: p, spans: spans };
  });

  // wrap a line's svg in a band with a blurred copy underneath, for the glow
  function addGlow(svg, bandClass, glowClass, keep) {
    var band = svg.parentNode;
    if (bandClass) {
      band = document.createElement('div');
      band.className = bandClass;
      svg.parentNode.insertBefore(band, svg);
      band.appendChild(svg);
    }
    var glow = document.createElement('div');
    glow.className = glowClass;
    glow.setAttribute('aria-hidden', 'true');
    var copy = svg.cloneNode(false);
    copy.removeAttribute('id');
    copy.removeAttribute('class');
    var line = svg.querySelector(keep).cloneNode(false);
    line.removeAttribute('id');
    line.removeAttribute('class');
    line.removeAttribute('data-draw');
    copy.appendChild(line);
    glow.appendChild(copy);
    band.insertBefore(glow, svg);
    return glow;
  }

  var draws = Array.prototype.map.call(document.querySelectorAll('[data-draw]'), function (path) {
    var svg0 = path.ownerSVGElement;
    var glow = addGlow(svg0, 'story__band' + (svg0.classList.contains('story__line--2') ? ' story__band--2' : ''), 'story__glow', '[data-draw]');
    if (reduced) glow.style.setProperty('--p', 1);
    var len = path.getTotalLength();
    var tip = addTip(path);
    drawTo(path, tip, len, reduced ? len : 0, 75);
    return { el: path, svg: path.ownerSVGElement, len: len, glow: glow, tip: tip };
  });

  /* ---------- Closing: the last line sweeps across quickly and floods the page white ---------- */
  var OUTRO_MS = 700;
  var outro = document.getElementById('outro');
  var outroWave = document.getElementById('outroWave');
  var outroLine = document.getElementById('outroLine');
  var outroBg = document.getElementById('outroBg');
  addGlow(outroWave, '', 'outro__glow', '#outroLine');
  var outroLen = outroLine.getTotalLength();
  var outroDrawn = false, outroRun = 0;
  var outroTip = addTip(outroLine);
  function paintOutro(t) {
    var len = outroLen * t;
    drawTo(outroLine, outroTip, outroLen, len, 250);
    // the white background panel slides in from the right with its leading edge on the line's tip
    var x = t >= 1 ? 0 : outroLine.getPointAtLength(len).x;
    outroBg.style.setProperty('--tx', clamp(x / 1440 * 100, 0, 112).toFixed(2) + '%');
  }
  function setOutro(on) {
    if (on === outroDrawn) return;
    outroDrawn = on;
    outro.classList.toggle('is-drawn', on);
    var run = ++outroRun;
    if (!on || reduced) { paintOutro(on ? 1 : 0); return; }
    var t0 = null;
    requestAnimationFrame(function frame(now) {
      if (run !== outroRun) return;
      if (t0 === null) t0 = now;
      var t = clamp((now - t0) / OUTRO_MS, 0, 1);
      paintOutro(easeInOut(t));
      if (t < 1) requestAnimationFrame(frame);
    });
  }
  paintOutro(0);

  /* ---------- Scroll ---------- */
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;

    // Hero: progress through the pinned track
    if (state >= 0) {
      var track = hero.offsetHeight - vh;
      var p = clamp(-hero.getBoundingClientRect().top / track, 0, 1);
      stage.style.setProperty('--z', (reduced ? 1 : 1 + (HERO_ZOOM - 1) * p).toFixed(4));
      var i = p < STEPS[1] ? 0 : p < STEPS[2] ? 1 : p < STEPS[3] ? 2 : EXIT;
      setState(i);
      var q = (p - STEPS[i]) / (STEPS[i + 1] - STEPS[i]);
      if (i === EXIT) {
        // the head runs off to the right and the tail follows it through the e
        // (gone by 80% of the stretch: the story text is already rising over it by then)
        setLine(lenStub + (total - lenStub) * clamp((q - 0.06) / 0.74, 0, 1),
                lenE + (total - lenE) * clamp(q / 0.65, 0, 1));
      } else {
        // artwork drifts from +PARALLAX to -PARALLAX across each image's stretch of scroll
        drift = reduced ? 0 : PARALLAX * (1 - 2 * q);
        paint();
      }
    }

    // Background hands over to the story colours: brown through the first line, deep purple from the second
    var zone = story.getBoundingClientRect().top >= vh * 0.6 ? 0
      : draws[1].svg.getBoundingClientRect().top < vh * 0.85 ? 2 : 1;
    if (zone !== storyZone && state >= 0) {
      storyZone = zone;
      inStory = zone > 0;
      setBg(zone === 2 ? '--bg-story-2' : zone === 1 ? '--bg-story' : BG[state], true);
    }

    // The logo steps aside once the story text reaches it
    body.classList.toggle('in-story', story.getBoundingClientRect().top < vh * 0.3);

    // Closing line: plays once its top is well into view, resets if scrolled back above it
    var waveTop = outroWave.getBoundingClientRect().top;
    if (waveTop < vh * 0.72) setOutro(true); else if (waveTop > vh) setOutro(false);

    if (reduced) return;

    fills.forEach(function (f) {
      var r = f.el.getBoundingClientRect();
      // fills from when the block's top reaches 85% of the viewport until its bottom reaches 60%
      var p = clamp((vh * 0.85 - r.top) / (vh * 0.25 + r.height), 0, 1);
      var n = f.spans.length;
      f.spans.forEach(function (s, i) {
        s.style.opacity = (0.2 + 0.8 * clamp(p * (n + 1) - i, 0, 1)).toFixed(3);
      });
    });

    draws.forEach(function (d) {
      var r = d.svg.getBoundingClientRect();
      var p = clamp((vh * 0.95 - r.top) / (vh * 0.55 + r.height * 0.5), 0, 1);
      drawTo(d.el, d.tip, d.len, d.len * p, 75);
      d.glow.style.setProperty('--p', p.toFixed(3));
    });
  }
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }

  /* ---------- Review control: gradient glows on/off ---------- */
  var glowToggle = document.getElementById('glowToggle');
  // always loads switched off; the toggle only lasts until the next reload
  glowToggle.checked = false;
  function applyGlow() { root.classList.toggle('no-glow', !glowToggle.checked); }
  glowToggle.addEventListener('change', applyGlow);
  applyGlow();

  /* ---------- Boot ---------- */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  fit();
  setLine(0, 0);
  window.addEventListener('resize', function () { fit(); onScroll(); });
  window.addEventListener('scroll', onScroll, { passive: true });

  if (reduced) {
    fills.forEach(function (f) { f.spans.forEach(function (s) { s.style.opacity = 1; }); });
    body.classList.add('is-brand');
    endIntro();
  } else {
    root.classList.add('is-locked');
    // wait for the first image so the fade never lands on an empty e
    var first = slides[0].querySelector('img');
    var go = function () { playIntro(); };
    if (first.complete) go(); else { first.addEventListener('load', go); first.addEventListener('error', go); }
  }
})();
