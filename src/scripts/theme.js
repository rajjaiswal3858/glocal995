// Glocal AI theme: Day / Night mode toggle. The mode is chosen before first paint by the inline
// script in the layout (saved choice, else the system preference); this wires up the header
// button, saves the choice, follows system changes until the visitor picks one, and keeps several
// open tabs in step.
(function () {
  var KEY = 'glocal-theme', root = document.documentElement;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { return root.getAttribute('data-theme') === 'night' ? 'night' : 'day'; }
  function sync() {
    var night = current() === 'night';
    var btns = document.querySelectorAll('[data-gx-mode]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', night ? 'true' : 'false');
      btns[i].setAttribute('aria-label', night ? 'Switch to day mode' : 'Switch to night mode');
      btns[i].setAttribute('title', night ? 'Day mode' : 'Night mode');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', night ? '#0F100D' : '#e9ebe5');
  }
  var timer;
  function apply(mode, animate) {
    if (mode !== 'day' && mode !== 'night') return;
    if (mode === current()) { sync(); return; }
    // While switching, per-element transitions are suspended (gx-switching): animating ~1,400 palette
    // colours on every element at once froze the home page for 10+ seconds. The smooth cross-fade
    // comes from a View Transition instead, which fades a snapshot of the page on the compositor.
    function swap() {
      root.classList.add('gx-switching');
      root.setAttribute('data-theme', mode);
      sync();
      clearTimeout(timer);
      timer = setTimeout(function () { root.classList.remove('gx-switching'); }, 60);
      document.dispatchEvent(new CustomEvent('gx:themechange', { detail: { mode: mode } }));
    }
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate && !still && document.startViewTransition) document.startViewTransition(swap);
    else swap();
  }
  window.glocalTheme = { get: current, set: function (m) { apply(m, true); try { localStorage.setItem(KEY, m); } catch (e) {} } };

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-gx-mode]');
    if (!btn) return;
    e.preventDefault();
    window.glocalTheme.set(current() === 'night' ? 'day' : 'night');
  });
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var onSys = function (ev) { if (!saved()) apply(ev.matches ? 'night' : 'day', true); };
    if (mq.addEventListener) mq.addEventListener('change', onSys); else if (mq.addListener) mq.addListener(onSys);
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY && e.newValue) apply(e.newValue, true); });
  sync();
})();

// Glocal AI theme: legibility pass for accent text. The same accent colour can land on a light or
// a dark surface and the build cannot know which, so here we look at the real background: light
// ash on a light surface deepens to deep olive, deep olive on a dark surface lifts to light
// ash, and light text left on a solid limed-ash surface (buttons painted through CSS variables the
// build cannot pair with their text) turns black.
// Runs again after every Day / Night switch, since surfaces change lightness between modes.
(function () {
  var DEEP = '#567426', LIFT = '#c5f27e', ON_SAGE = '#0f100d';
  function rgb(s) { var m = s && s.match(/[\d.]+/g); return m ? m.map(Number) : null; }
  function lum(c) {
    var a = [c[0], c[1], c[2]].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  // Limed ash: an olive, red and green level and both clearly above blue (the bone / white /
  // tech-black greys never are).
  function isSage(c) { return Math.abs(c[0] - c[1]) < 18 && Math.min(c[0], c[1]) > c[2] + 12; }
  // Pale accents: light ash.
  function isGold(c) { return isSage(c) && lum(c) > 0.33; }
  // Deep sage accent text.
  function isMagenta(c) { return isSage(c) && lum(c) < 0.25; }
  // A solid sage surface (a button or chip), light enough that light text on it is weak.
  function isSageSurface(c) { return isSage(c) && lum(c) > 0.15 && lum(c) < 0.6; }
  function bgOf(el) {
    // Only trust a surface painted by the element itself or a close container. Sections often
    // paint their background with ::before layers or images this cannot see; if nothing is found
    // before reaching <body>, leave the colour alone.
    for (var n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      var s = getComputedStyle(n);
      if (s.backgroundImage.indexOf('url(') > -1) return null;
      var pb = getComputedStyle(n, '::before');
      if (pb.content !== 'none' && pb.position === 'absolute' && parseFloat(pb.opacity) > 0.2 &&
          parseFloat(pb.width) >= n.offsetWidth * 0.8 && parseFloat(pb.height) >= n.offsetHeight * 0.8 && (pb.backgroundImage !== 'none' || rgb(pb.backgroundColor)[3] !== 0)) return null;
      var c = rgb(s.backgroundColor);
      if (c && (c.length < 4 || c[3] > 0.5)) return c;
      if (s.backgroundImage.indexOf('gradient') > -1) { // use the gradient's first opaque stop
        var stops = s.backgroundImage.match(/rgba?\([^)]*\)/g) || [];
        for (var k = 0; k < stops.length; k++) { var g = rgb(stops[k]); if (g.length < 4 || g[3] > 0.5) return g; }
      }
    }
    return null;
  }
  function fix(root) {
    var els = (root || document.body).querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.dataset.lxGold || !el.firstChild) continue;
      var hasText = false;
      for (var t = el.firstChild; t; t = t.nextSibling) if (t.nodeType === 3 && t.nodeValue.trim()) { hasText = true; break; }
      if (!hasText && el.tagName !== 'svg') continue;
      var cs = getComputedStyle(el), c = rgb(cs.color);
      if (!c || cs.webkitTextFillColor === 'rgba(15, 16, 13, 0)') continue;
      var gold = isGold(c), mag = !gold && isMagenta(c), ink = !gold && !mag && lum(c) < 0.06;
      var light = !gold && !mag && !ink && lum(c) > 0.6;
      if (!gold && !mag && !ink && !light) continue;
      var bg = bgOf(el);
      if (!bg) continue;
      // Light text on a solid sage surface: black, as on every other sage button.
      if (light) { if (isSageSurface(bg)) { el.style.setProperty('color', ON_SAGE, 'important'); el.dataset.lxGold = '1'; } continue; }
      // Ink that ended up on a solid dark accent surface (its light text was set by a descendant
      // rule the build could not pair with the surface): back to white.
      if (ink) { if (Math.max(bg[0], bg[1], bg[2]) - Math.min(bg[0], bg[1], bg[2]) > 18 && lum(bg) < 0.12) { el.style.setProperty('color', '#fff', 'important'); el.dataset.lxGold = '1'; } continue; }
      if (gold && isSageSurface(bg)) continue;   // pale accent on a sage button reads fine
      if (gold && lum(bg) > 0.6) { el.style.setProperty('color', DEEP, 'important'); el.dataset.lxGold = '1'; }
      else if (mag && lum(bg) < 0.06 && !isMagenta(bg)) { el.style.setProperty('color', LIFT, 'important'); el.dataset.lxGold = '1'; }
    }
  }
  function reset() {
    var done = document.querySelectorAll('[data-lx-gold]');
    for (var i = 0; i < done.length; i++) {
      // drop the override without animating, so fix() reads the element's own colour right away
      done[i].style.transition = 'none';
      done[i].style.removeProperty('color');
      delete done[i].dataset.lxGold;
    }
    if (done.length) void getComputedStyle(done[0]).color;
    for (var j = 0; j < done.length; j++) done[j].style.transition = '';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { fix(); });
  else fix();
  window.addEventListener('load', function () { fix(); });
  // Re-evaluate once the colour cross-fade has settled (computed colours are mid-transition before)
  var pending;
  document.addEventListener('gx:themechange', function () {
    clearTimeout(pending);
    pending = setTimeout(function () { reset(); fix(); }, 700);
  });
})();

// Glocal AI particle infinity (home page): the infinity artwork rebuilt as a live 3D particle
// ribbon, keeping its shape. Particles stream along the figure-eight (dusty and scattered on the
// left loop, tight on the right, like the original artwork) in Glocal amber, crimson and magenta,
// with glowing nodes riding the loop. The ribbon sways gently in 3D but always faces forward, so it
// reads as an infinity. The pointer scatters nearby particles (they spring back), dragging tilts it
// (it eases back), a click sends out a pulse, and small controls zoom, reset and switch between
// Particles and Flow (comet streaks along the ribbon). The original <img> stays in place
// (invisible) so the box keeps its exact size; without this script the artwork shows as before.
// Pauses off-screen and in background tabs; reduced motion gets a still ribbon that can be tilted.
(function () {
  function init() {
    var img = document.querySelector('.hwh-pos-media img[src*="/infinite.png"]');
    if (!img || !window.CanvasRenderingContext2D) return;
    var host = img.parentElement;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    var cv = document.createElement('canvas');
    cv.className = 'gx-globe';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Interactive Glocal AI particle infinity');
    var ui = document.createElement('div');
    ui.className = 'gx-globe-ui';
    ui.innerHTML =
      '<button type="button" class="gx-globe-mode" data-g="mode" aria-pressed="false">Particle mode · click to toggle</button>' +
      '<div class="gx-globe-zoom">' +
      '<button type="button" data-g="in" aria-label="Zoom in">+</button>' +
      '<button type="button" data-g="out" aria-label="Zoom out">−</button>' +
      '<button type="button" data-g="reset" aria-label="Reset view">⟲</button></div>';
    host.appendChild(cv);
    host.appendChild(ui);
    host.removeAttribute('aria-hidden');
    img.setAttribute('aria-hidden', 'true');
    host.classList.add('gx-globe-on');

    var ctx = cv.getContext('2d');
    var W = 0, H = 0, BW = 0, BH = 0, dpr = 1, BLEED = 0.1;
    function size() {
      var r = host.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      BW = r.width; BH = r.height;
      W = BW * (1 + BLEED * 2); H = BH * (1 + BLEED * 2);
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      kick();
    }

    // ---- the ribbon: a lemniscate (x in -1..1) with a gentle depth twist between the loops
    var YS = 0.8;                                        // the artwork's flat proportions
    function curve(t, o) {
      var s = Math.sin(t), c = Math.cos(t), d = 1 + s * s;
      o.x = c / d; o.y = s * c / d * YS; o.z = 0.22 * s;
      return o;
    }
    function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }
    // Each particle keeps its own random offsets; how far they spread depends on where along the
    // ribbon it currently is (see spreadAt), so the left loop stays dusty and the right loop a set
    // of fine parallel strands as particles stream round.
    var N = window.innerWidth < 700 ? 1200 : 2200, pts = [], tmp = {}, tmp2 = {}, A = {};
    // per-frame buffers for batched drawing: CB colour bins x AB brightness bins
    var CB = 12, AB = 4, binCol = [], cnt = new Int32Array(CB * AB), start = new Int32Array(CB * AB), fillPos = new Int32Array(CB * AB);
    var PB = new Int16Array(N), order = new Int32Array(N), PX = new Float32Array(N), PY = new Float32Array(N), PR = new Float32Array(N), PX2 = new Float32Array(N), PY2 = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      var dust = Math.random();
      pts.push({ t: Math.random() * 6.2832, g1: gauss(), g2: gauss(), dust: dust * dust * (Math.random() < 0.12 ? 2.2 : 1),
        strand: ((Math.random() * 7) | 0) - 3, sp: 0.0014 + Math.random() * 0.0022,
        s: 0.35 + Math.random() * 0.75 + (Math.random() < 0.05 ? 0.9 : 0), ox: 0, oy: 0, vx: 0, vy: 0, tw: Math.random() * 6.28 });
    }
    var UV = { u: 0, v: 0 };
    function spreadAt(p, x) {
      var left = Math.max(0, -x), right = Math.max(0, x);
      var spread = 0.014 + 0.34 * Math.pow(left, 1.3) * p.dust;
      UV.u = p.g1 * spread * (1 - right) + (p.strand * 0.011 + p.g1 * 0.003) * right;
      UV.v = p.g2 * spread * 0.7;
      return UV;
    }
    var nodes = [{ t: 0.3, sp: 0.0065 }, { t: 2.4, sp: 0.0058 }, { t: 4.4, sp: 0.007 }];

    // ---- palettes: left loop amber -> crimson at the crossing -> magenta / blush on the right
    var PAL = {
      day: { ramp: [[197, 242, 126], [162, 234, 46], [93, 126, 41]], node: '#A2EA2E', halo: 'rgba(162, 234, 46,', halA: 0.28, alpha: 0.85, comp: 'source-over' },
      night: { ramp: [[231, 240, 217], [162, 234, 46], [197, 242, 126]], node: '#c5f27e', halo: 'rgba(231, 240, 217,', halA: 0.55, alpha: 0.9, comp: 'lighter' }
    };
    function ramp(p, t) {
      var a, b, u;
      if (t < 0.5) { a = p.ramp[0]; b = p.ramp[1]; u = t / 0.5; } else { a = p.ramp[1]; b = p.ramp[2]; u = (t - 0.5) / 0.5; }
      return [a[0] + (b[0] - a[0]) * u | 0, a[1] + (b[1] - a[1]) * u | 0, a[2] + (b[2] - a[2]) * u | 0];
    }

    // ---- view: a gentle sway; dragging tilts it and it eases back to face forward
    var tiltY = 0, tiltX = 0, vY = 0, vX = 0, zoom = 1, zoomT = 1, flow = false, clock = 0;
    var mx = -1e4, my = -1e4, over = false, drag = null, pulse = 0, raf = 0, last = 0, visible = true;
    var cyR, syR, cxR, sxR, cx, cy, S;
    function project(x, y, z, o) {
      var x1 = x * cyR + z * syR, z1 = -x * syR + z * cyR;
      var y2 = y * cxR - z1 * sxR, z2 = y * sxR + z1 * cxR;
      var pf = 1 / (1 - z2 * 0.28);
      o.x = cx + x1 * S * pf; o.y = cy + y2 * S * pf; o.z = z2;
      return o;
    }

    function frame(now) {
      raf = 0;
      var dt = Math.min(2.5, last ? (now - last) / 16.7 : 1); last = now;
      if (!still) clock += dt;
      var night = document.documentElement.getAttribute('data-theme') === 'night', P = night ? PAL.night : PAL.day;
      if (!drag) {
        tiltY += vY * dt; tiltX += vX * dt; vY *= Math.pow(0.9, dt); vX *= Math.pow(0.9, dt);
        tiltY += (0 - tiltY) * 0.035 * dt; tiltX += (0 - tiltX) * 0.035 * dt;
      }
      zoom += (zoomT - zoom) * 0.12 * dt;
      pulse *= Math.pow(0.92, dt);

      var swayY = still ? 0 : 0.16 * Math.sin(clock * 0.008), swayX = still ? 0 : 0.07 * Math.sin(clock * 0.0057 + 1);
      var ry = swayY + tiltY, rx = -0.08 + swayX + tiltX;
      cyR = Math.cos(ry); syR = Math.sin(ry); cxR = Math.cos(rx); sxR = Math.sin(rx);
      cx = W / 2; cy = H / 2 + BH * 0.065;              // where the artwork's crossing sits
      S = Math.min(BW * 0.475, BH * 0.9) * zoom;

      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = P.comp;
      // soft glow at the crossing
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(S * 0.9, Math.min(W, H) / 2));
      g.addColorStop(0, night ? 'rgba(162, 234, 46, 0.14)' : 'rgba(162, 234, 46, 0.06)');
      g.addColorStop(1, 'rgba(162, 234, 46, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // One pass: position every particle, then draw them batched by colour and brightness
      // (a single path fill per bucket instead of one per particle).
      var B = {};
      for (var q = 0; q < CB; q++) { var cq = ramp(P, (q + 0.5) / CB); binCol[q] = 'rgb(' + cq[0] + ',' + cq[1] + ',' + cq[2] + ')'; }
      cnt.fill(0);
      var scale = Math.min(1.4, S / 220 + 0.45), tw = now * 0.002;
      for (var i = 0; i < N; i++) {
        var p = pts[i];
        if (!still) p.t += p.sp * dt;
        curve(p.t, tmp); curve(p.t + 0.01, tmp2);
        // offset across the ribbon (in-plane normal) and in depth
        var tx = tmp2.x - tmp.x, ty = tmp2.y - tmp.y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
        var o2 = spreadAt(p, tmp.x), pu = o2.u, pv = o2.v, nx = -ty / tl, ny = tx / tl;
        project(tmp.x + nx * pu, tmp.y + ny * pu, tmp.z + pv, A);
        var push = 1 + pulse * (0.28 + 0.2 * Math.sin(p.tw));
        var sx = cx + (A.x - cx) * push, sy = cy + (A.y - cy) * push;
        // scatter away from the pointer, spring back home
        if (over) {
          var dx = sx + p.ox - mx, dy = sy + p.oy - my, d2 = dx * dx + dy * dy, rad = 60 + S * 0.18;
          if (d2 < rad * rad && d2 > 0.5) {
            var d = Math.sqrt(d2), f = (1 - d / rad) * 2.4 * dt;
            p.vx += dx / d * f + dy / d * f * 0.35; p.vy += dy / d * f - dx / d * f * 0.35;
          }
        }
        if (p.ox || p.oy || p.vx || p.vy) {
          p.vx += -p.ox * 0.045 * dt; p.vy += -p.oy * 0.045 * dt;
          p.vx *= Math.pow(0.86, dt); p.vy *= Math.pow(0.86, dt);
          p.ox += p.vx * dt; p.oy += p.vy * dt;
          if (Math.abs(p.ox) + Math.abs(p.oy) + Math.abs(p.vx) + Math.abs(p.vy) < 0.02) p.ox = p.oy = p.vx = p.vy = 0;
        }
        sx += p.ox; sy += p.oy;
        var depth = Math.max(0, Math.min(1, (A.z + 0.6) / 1.2));
        var lev = (depth * 0.7 + 0.3) * (0.75 + 0.25 * Math.sin(tw + p.tw));
        var ci = Math.min(CB - 1, ((tmp.x + 1) / 2 * CB) | 0), ai = Math.min(AB - 1, (lev * AB) | 0);
        var bk = ci * AB + ai;
        PB[i] = bk; cnt[bk]++;
        PX[i] = sx; PY[i] = sy; PR[i] = (0.7 + depth * 0.7) * p.s * scale;
        if (flow) {
          curve(p.t - 0.09, tmp2);
          project(tmp2.x + nx * pu, tmp2.y + ny * pu, tmp2.z + pv, B);
          PX2[i] = cx + (B.x - cx) * push + p.ox; PY2[i] = cy + (B.y - cy) * push + p.oy;
        }
      }
      // counting sort into buckets
      for (var b = 0, acc = 0; b < CB * AB; b++) { start[b] = acc; acc += cnt[b]; }
      fillPos.set(start);
      for (i = 0; i < N; i++) order[fillPos[PB[i]]++] = i;
      ctx.lineCap = 'round';
      for (b = 0; b < CB * AB; b++) {
        if (!cnt[b]) continue;
        ctx.globalAlpha = ((b % AB) + 0.5) / AB * P.alpha;
        ctx.beginPath();
        for (var j = start[b], e = start[b] + cnt[b]; j < e; j++) {
          var k = order[j], r = PR[k];
          if (flow) { ctx.moveTo(PX[k], PY[k]); ctx.lineTo(PX2[k], PY2[k]); }
          else if (r < 0.9) ctx.rect(PX[k] - r, PY[k] - r, r * 2, r * 2);
          else { ctx.moveTo(PX[k] + r, PY[k]); ctx.arc(PX[k], PY[k], r, 0, 6.2832); }
        }
        if (flow) { ctx.strokeStyle = binCol[(b / AB) | 0]; ctx.lineWidth = 1.15 * scale; ctx.stroke(); }
        else { ctx.fillStyle = binCol[(b / AB) | 0]; ctx.fill(); }
      }
      // glowing nodes riding the loop
      for (var n = 0; n < nodes.length; n++) {
        var o = nodes[n]; if (!still) o.t += o.sp * dt;
        curve(o.t, tmp); project(tmp.x, tmp.y, tmp.z, B);
        var px = cx + (B.x - cx) * (1 + pulse * 0.3), py = cy + (B.y - cy) * (1 + pulse * 0.3);
        var ns = (3.4 + (B.z + 0.6) * 1.8) * Math.min(1.4, S / 200 + 0.5);
        ctx.globalAlpha = 0.55 + Math.max(0, B.z) * 0.4;
        var hg = ctx.createRadialGradient(px, py, 0, px, py, ns * 4);
        hg.addColorStop(0, P.halo + P.halA + ')'); hg.addColorStop(1, P.halo + '0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(px, py, ns * 4, 0, 6.2832); ctx.fill();
        ctx.fillStyle = P.node; ctx.beginPath(); ctx.arc(px, py, ns, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      var settling = Math.abs(tiltX) + Math.abs(tiltY) > 0.002 || pulse > 0.01 || Math.abs(zoomT - zoom) > 0.002;
      if (visible && (!still || drag || over || settling)) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(frame); }

    // ---- pointer: hover scatter, drag to tilt, click to pulse
    function local(e) { var r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) * (W / r.width); my = (e.clientY - r.top) * (H / r.height); }
    cv.addEventListener('pointerenter', function (e) { over = true; local(e); kick(); });
    cv.addEventListener('pointerleave', function () { over = false; mx = my = -1e4; });
    cv.addEventListener('pointermove', function (e) {
      local(e);
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        tiltY = Math.max(-1.1, Math.min(1.1, tiltY + dx * 0.007)); tiltX = Math.max(-0.9, Math.min(0.9, tiltX + dy * 0.006));
        vY = dx * 0.002; vX = dy * 0.0015; drag.x = e.clientX; drag.y = e.clientY;
        if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 6) drag.moved = true;
      }
      kick();
    });
    cv.addEventListener('pointerdown', function (e) {
      local(e); over = true;
      drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      kick();
    });
    function end(e) {
      if (!drag) return;
      if (!drag.moved) pulse = 1;
      drag = null;
      if (e && e.pointerType !== 'mouse') { over = false; mx = my = -1e4; }
      kick();
    }
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);

    // ---- controls
    var modeBtn = ui.querySelector('[data-g="mode"]');
    ui.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var g = b.getAttribute('data-g');
      if (g === 'in') zoomT = Math.min(1.3, zoomT + 0.1);
      else if (g === 'out') zoomT = Math.max(0.6, zoomT - 0.1);
      else if (g === 'reset') { zoomT = 1; tiltX = tiltY = vX = vY = 0; flow = false; pulse = 0.6; }
      else if (g === 'mode') { flow = !flow; pulse = 0.5; }
      modeBtn.textContent = (flow ? 'Flow mode' : 'Particle mode') + ' · click to toggle';
      modeBtn.setAttribute('aria-pressed', flow ? 'true' : 'false');
      kick();
    });

    // ---- lifecycle
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[0].isIntersecting && !document.hidden; kick(); }, { rootMargin: '120px' }).observe(host);
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; kick(); });
    document.addEventListener('gx:themechange', kick);
    if (window.ResizeObserver) new ResizeObserver(size).observe(host);
    size();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Testimonial wall (home): each column of cards drifts slowly, alternating up and down, and loops
// seamlessly (its set of cards is cloned, clones hidden from assistive tech). Page scrolling nudges
// the columns along, a column can be dragged and flicked, and the drift slows while hovered.
// Pauses off-screen; reduced motion keeps the wall still (dragging still works).
(function () {
  function init() {
    var sec = document.querySelector('.gx-tw');
    if (!sec) return;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var SPEED = 16 / 1000;                       // px per ms
    var cols = Array.prototype.map.call(sec.querySelectorAll('.gx-tw__col'), function (col, i) {
      var track = col.querySelector('.gx-tw__track'), set = track.querySelector('.gx-tw__set');
      return { col: col, track: track, set: set, dir: col.classList.contains('gx-tw__col--down') ? 1 : -1,
        y: 0, h: 0, v: 0, drag: null, phase: i * 137 };
    });
    function clone(c) {
      var need = Math.ceil(c.col.offsetHeight / Math.max(1, c.h)) + 2;
      var have = c.track.children.length;
      for (var k = have; k < need; k++) {
        var cl = c.set.cloneNode(true);
        cl.setAttribute('aria-hidden', 'true');
        Array.prototype.forEach.call(cl.querySelectorAll('a, button'), function (a) { a.setAttribute('tabindex', '-1'); });
        c.track.appendChild(cl);
      }
    }
    function measure() {
      cols.forEach(function (c) {
        c.h = c.set.offsetHeight;
        if (!c.h) return;
        clone(c);
        if (!c.ready) { c.y = -((c.phase % c.h)); c.ready = true; }
      });
    }
    function wrap(c) { if (c.h) { c.y %= c.h; if (c.y > 0) c.y -= c.h; } }
    function paint() { cols.forEach(function (c) { wrap(c); c.track.style.transform = 'translate3d(0,' + c.y.toFixed(2) + 'px,0)'; }); }

    var hover = false, slow = 1, visible = true, raf = 0, last = 0, lastScroll = window.scrollY;
    function frame(now) {
      raf = 0;
      var dt = Math.min(50, last ? now - last : 16); last = now;
      slow += ((hover ? 0.3 : 1) - slow) * Math.min(1, dt / 250);
      cols.forEach(function (c) {
        if (c.drag) return;
        c.v *= Math.pow(0.92, dt / 16);                    // flick momentum decays back to the drift
        c.y += (still ? 0 : c.dir * SPEED * slow * dt) + c.v * dt / 16;
      });
      paint();
      if (visible && (!still || cols.some(function (c) { return c.drag || Math.abs(c.v) > 0.01; }))) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function kick() { if (!raf && visible) raf = requestAnimationFrame(frame); }

    // page scroll nudges the columns along their own direction
    window.addEventListener('scroll', function () {
      var d = window.scrollY - lastScroll; lastScroll = window.scrollY;
      if (!visible || still) return;
      cols.forEach(function (c) { c.y += c.dir * Math.abs(d) * 0.035; });
      paint();
    }, { passive: true });

    // drag a column (vertical only); release with momentum
    cols.forEach(function (c) {
      c.col.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || e.target.closest('a')) return;
        c.drag = { y: e.clientY, t: performance.now(), vy: 0, pid: e.pointerId, moved: false };
        c.col.classList.add('is-dragging');
        kick();
      });
      c.col.addEventListener('pointermove', function (e) {
        if (!c.drag || e.pointerId !== c.drag.pid) return;
        var dy = e.clientY - c.drag.y, now = performance.now();
        if (!c.drag.moved && Math.abs(dy) > 4) { c.drag.moved = true; try { c.col.setPointerCapture(e.pointerId); } catch (err) {} }
        if (!c.drag.moved) return;
        c.y += dy; c.drag.vy = dy / Math.max(1, now - c.drag.t) * 16; c.drag.y = e.clientY; c.drag.t = now;
        paint();
      });
      function end(e) {
        if (!c.drag || (e && e.pointerId !== c.drag.pid)) return;
        c.v = Math.max(-40, Math.min(40, c.drag.vy));
        c.drag = null; c.col.classList.remove('is-dragging');
        kick();
      }
      c.col.addEventListener('pointerup', end);
      c.col.addEventListener('pointercancel', end);
      c.col.addEventListener('lostpointercapture', end);
    });
    sec.querySelector('.gx-tw__wall').addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { hover = true; kick(); } });
    sec.querySelector('.gx-tw__wall').addEventListener('pointerleave', function () { hover = false; kick(); });

    measure(); paint();
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); paint(); }).observe(sec);
    window.addEventListener('load', function () { measure(); paint(); });   // images change card heights
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[0].isIntersecting && !document.hidden; kick(); }, { rootMargin: '200px' }).observe(sec);
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; kick(); });
    kick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Smooth fade-ins for page sections as they scroll into view.
// Only opacity and transform are animated, so layout is never affected. Content stays visible
// if this script does not run, and motion is skipped for users who prefer reduced motion.
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Animate blocks no taller than the screen. A wrapper taller than that is never hidden as a
  // whole (it could never be "in view" enough to reveal); we descend into its children instead,
  // and leave it fully visible if no suitably sized children are found.
  var MAX_H = Math.max(window.innerHeight, 600) * 1.2;
  var targets = [];
  function collect(el, depth) {
    if (el.classList.contains('gx-tw')) return;   // the testimonial wall animates itself
    var h = el.offsetHeight;
    if (!h) return;
    var pos = getComputedStyle(el).position;
    if (pos === 'fixed' || pos === 'sticky') return;
    if (h <= MAX_H) { targets.push(el); return; }
    if (depth >= 5) return;
    var kids = Array.prototype.filter.call(el.children, function (k) { return k.offsetHeight > 0 && !/^(SCRIPT|STYLE|LINK)$/.test(k.tagName); });
    kids.forEach(function (k, i) {
      var before = targets.length;
      collect(k, depth + 1);
      // gentle cascade for siblings revealed together
      if (targets.length === before + 1 && kids.length <= 12) k.style.setProperty('--ob-delay', Math.min(i, 6) * 0.07 + 's');
    });
  }
  var roots = document.querySelectorAll('[data-elementor-type="wp-page"], [data-elementor-type="single-page"], [data-elementor-type="single-post"], [data-elementor-type="archive"]');
  roots.forEach(function (root) {
    if (root.closest('header, footer, .elementor-location-header, .elementor-location-footer')) return;
    Array.prototype.forEach.call(root.children, function (section) {
      if (section.matches('.e-con, .elementor-section, .elementor-element')) collect(section, 0);
    });
  });
  if (!targets.length) return;

  // Reveal by vertical position only: once a block's top has risen past the bottom of the
  // screen it is shown, whether or not it is horizontally visible (sliders, marquees, tabs and
  // clipped containers would otherwise never "intersect" and stay hidden).
  var pending = targets.slice();
  targets.forEach(function (el) { el.classList.add('ob-reveal'); });
  var ticking = false;
  function check() {
    ticking = false;
    var limit = window.innerHeight - 40;
    pending = pending.filter(function (el) {
      var r = el.getBoundingClientRect();
      // past the trigger line, or wholly on screen (covers small blocks at the very page end)
      if (r.top < limit || r.bottom <= window.innerHeight) { el.classList.add('ob-in'); return false; }
      return true;
    });
    if (!pending.length) {
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      clearInterval(timer);
      if (ro) ro.disconnect();
    }
  }
  // Late-loading embeds and images move content without any scroll event; re-check on layout
  // changes and on a slow timer while anything is still waiting to appear.
  var timer = setInterval(function () { onScroll(); }, 400);
  var ro = window.ResizeObserver ? new ResizeObserver(function () { onScroll(); }) : null;
  if (ro) {
    ro.observe(document.documentElement);
    roots.forEach(function (root) { ro.observe(root); });
  }
  window.addEventListener('load', onScroll);
  document.addEventListener('DOMContentLoaded', onScroll);
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(check); } }
  // Capture phase: some pages scroll <body> or an inner container rather than the window.
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('resize', onScroll);
  requestAnimationFrame(check);
  // Content revealed by tabs, accordions or route hashes appears without waiting for a scroll.
  document.addEventListener('click', function () { setTimeout(onScroll, 50); }, true);
  window.addEventListener('hashchange', onScroll);
  // Safety net: never leave anything hidden (e.g. when printing or jumping to an anchor).
  window.addEventListener('beforeprint', function () { targets.forEach(function (el) { el.classList.add('ob-in'); }); });
  setTimeout(function () {
    targets.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 0) el.classList.add('ob-in');
    });
  }, 1500);
})();

/* v2: typewriter for the home "AI is all we do" cards. Each character is wrapped in a span that
   holds its place while hidden, so nothing reflows; a screen-reader copy carries the full text. */
(function initTypewriter() {
  var cards = document.querySelectorAll('.hwh-beliefs .hwh-belief');
  if (!cards.length) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;

  function split(el) {
    var text = el.textContent;
    var sr = document.createElement('span'); sr.className = 'gx-tw-sr'; sr.textContent = text;
    var vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
    var chars = [];
    for (var i = 0; i < text.length; i++) {
      var c = document.createElement('span'); c.className = 'gx-type-c'; c.textContent = text[i];
      vis.appendChild(c); chars.push(c);
    }
    el.textContent = ''; el.appendChild(sr); el.appendChild(vis);
    return chars;
  }

  var jobs = Array.prototype.map.call(cards, function (card) {
    var h = card.querySelector('.hwh-belief-h'), p = card.querySelector('p');
    return { card: card, parts: [h && { chars: split(h), speed: 38 }, p && { chars: split(p), speed: 15 }].filter(Boolean) };
  });

  function type(job, delay) {
    var queue = [];
    job.parts.forEach(function (part, k) {
      part.chars.forEach(function (c) { queue.push({ c: c, speed: part.speed }); });
      if (k < job.parts.length - 1) queue.push({ pause: 260 });
    });
    var prev = null, i = 0;
    function step() {
      if (i >= queue.length) { setTimeout(function () { if (prev) prev.classList.remove('is-cur'); }, 1600); return; }
      var q = queue[i++];
      if (q.pause) return setTimeout(step, q.pause * .7);
      if (prev) prev.classList.remove('is-cur');
      q.c.classList.add('is-on', 'is-cur'); prev = q.c;
      var ch = q.c.textContent, extra = /[.,]/.test(ch) ? 80 : 0;
      setTimeout(step, q.speed + extra + Math.random() * q.speed * .6);
    }
    setTimeout(step, delay);
  }

  // Each card starts when it is well inside the viewport; cards that arrive together type in a
  // gentle cascade rather than all at once.
  var lastStart = 0;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      var job = jobs.filter(function (j) { return j.card === e.target; })[0];
      if (!job || job.started) return;   // one entry list can hold the same card twice
      job.started = true;
      var now = Date.now(), at = Math.max(now + 300, lastStart + 450);
      lastStart = at;
      type(job, at - now);
    });
  }, { threshold: 0.6, rootMargin: '0px 0px -8% 0px' });
  jobs.forEach(function (j) { io.observe(j.card); });
})();

/* v2: focus view for the home "What We Deliver" deck. Hovering the front card grows a copy of it
   into the centre of the screen over a dimmed page; scrolling keeps driving the deck, and the
   copy follows whichever card is in front. Pointer devices with hover only. */
(function initDeckFocus() {
  var deck = document.querySelector('[data-gx-deck]');
  // the carousel layout (data-deck-flow) has its own hover light instead of this focus view
  if (!deck || deck.hasAttribute('data-deck-flow') || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var cards = Array.prototype.slice.call(deck.querySelectorAll('.gx-deck-card'));
  var navItems = Array.prototype.slice.call(deck.querySelectorAll('[data-deck-go]'));
  var track = deck.querySelector('.gx-deck-track');
  if (cards.length < 2 || !track) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var N = cards.length, root = null, stage, pad, prevBtn, nextBtn, cap, current = null, shownIdx = -1;
  var open = false, closeTimer = 0, intentTimer = 0, cooldownUntil = 0, lastX = 0, lastY = 0;
  var CW = 380, CH = 418;

  function frontIdx() { for (var i = 0; i < N; i++) if (cards[i].classList.contains('is-front')) return i; return -1; }
  // the zoom stays inside the deck's outer frame: the copy grows until it fills the frame's height
  var frame = deck.querySelector('.gx-deck-stage');
  var FIT = 14, ARROW_OUT = 0;    // px kept clear inside the frame; arrows sit centred on its side edges
  function frameRect() { return frame.getBoundingClientRect(); }
  function scaleFor(fr) { return Math.max(1, Math.min((fr.height - 2 * FIT) / CH, (fr.width - 2 * FIT) / CW)); }
  function centre(fr) { return { x: fr.left + fr.width / 2, y: fr.top + fr.height / 2 }; }
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>';

  function build() {
    root = document.createElement('div');
    root.className = 'hwh gx-dz-root';
    root.innerHTML = '<div class="gx-dz-backdrop"></div><div class="gx-dz-stage"><div class="gx-dz-pad"></div>' +
      '<div class="gx-deck gx-dz"></div>' +
      '<button type="button" class="gx-dz-nav gx-dz-prev" aria-label="Previous capability" style="transform:scaleX(-1)">' + ARROW + '</button>' +
      '<button type="button" class="gx-dz-nav gx-dz-next" aria-label="Next capability">' + ARROW + '</button>' +
      '<p class="gx-dz-cap"></p></div>';
    document.body.appendChild(root);
    stage = root.querySelector('.gx-dz-stage'); pad = root.querySelector('.gx-dz-pad');
    prevBtn = root.querySelector('.gx-dz-prev'); nextBtn = root.querySelector('.gx-dz-next'); cap = root.querySelector('.gx-dz-cap');
    root.querySelector('.gx-dz-backdrop').addEventListener('click', close);
    prevBtn.addEventListener('click', function () { go(shownIdx - 1); });
    nextBtn.addEventListener('click', function () { go(shownIdx + 1); });
    // leaving the card + arrows area (the pad) closes, after a short grace period
    document.addEventListener('pointermove', function (e) {
      if (!open) return;
      var r = pad.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) scheduleClose(); else cancelClose();
    }, { passive: true });
  }

  function layout() {
    var fr = frameRect(), c = centre(fr), s = scaleFor(fr);
    // everything is placed around the frame's centre; the dimmed backdrop and the hover area are the frame itself
    stage.style.left = c.x + 'px'; stage.style.top = c.y + 'px';
    var bd = root.querySelector('.gx-dz-backdrop');
    bd.style.cssText = 'left:' + fr.left + 'px;top:' + fr.top + 'px;width:' + fr.width + 'px;height:' + fr.height + 'px';
    prevBtn.style.left = -(fr.width / 2 + ARROW_OUT) + 'px'; nextBtn.style.left = (fr.width / 2 + ARROW_OUT) + 'px';
    var reach = ARROW_OUT + 30;   // the hover area takes in the arrows on the frame edges
    pad.style.cssText = 'left:' + -(fr.width / 2 + reach) + 'px;top:' + -fr.height / 2 + 'px;width:' + (fr.width + 2 * reach) + 'px;height:' + fr.height + 'px';
    return s;
  }
  // offset from the frame's centre to a card's place on the page
  function offsetTo(r) { var c = centre(frameRect()); return { x: r.left + r.width / 2 - c.x, y: r.top + r.height / 2 - c.y }; }

  function makeCopy(i) {
    var c = cards[i].cloneNode(true);
    c.removeAttribute('id'); c.removeAttribute('style'); c.removeAttribute('aria-hidden');
    c.classList.remove('is-out'); c.classList.add('is-front');
    c.tabIndex = 0;
    return c;
  }

  function show(i, fromRect) {
    var host = root.querySelector('.gx-dz');
    var s = layout();
    var next = makeCopy(i);
    if (fromRect) {
      // grow out of the card's place on the page
      var o = offsetTo(fromRect);
      next.style.transform = 'translate(' + o.x + 'px,' + o.y + 'px) scale(' + (fromRect.width / CW) + ')';
    } else {
      next.style.transform = 'translateY(60px) scale(' + s * 0.92 + ')'; next.style.opacity = '0';
    }
    host.appendChild(next);
    void next.offsetWidth;
    next.style.transform = 'scale(' + s + ')'; next.style.opacity = '';
    if (current && current !== next) {
      var old = current;
      old.classList.add('is-leaving');
      old.style.transform = 'translateY(-60px) scale(' + s * 0.92 + ')';
      setTimeout(function () { old.remove(); }, 450);
    }
    current = next; shownIdx = i;
    prevBtn.disabled = i <= 0; nextBtn.disabled = i >= N - 1;
    var t = cards[i].querySelector('.gx-deck-title');
    cap.innerHTML = '<b>' + (i < 9 ? '0' : '') + (i + 1) + '</b> / ' + (N < 10 ? '0' : '') + N + ' &nbsp;·&nbsp; scroll to browse';
    if (t) current.setAttribute('aria-label', t.textContent);
  }

  function openFocus() {
    var i = frontIdx(); if (i < 0 || open) return;
    if (!root) build();
    open = true;
    root.style.display = 'block';
    show(i, reduce.matches ? null : cards[i].getBoundingClientRect());
    requestAnimationFrame(function () { root.classList.add('is-open'); });
    document.addEventListener('keydown', onKey);
  }
  function close() {
    if (!open) return;
    open = false; cancelClose(); cooldownUntil = Date.now() + 700;
    root.classList.remove('is-open');
    if (current) {
      var i = frontIdx(), r = i >= 0 ? cards[i].getBoundingClientRect() : null;
      if (r && !reduce.matches) {
        var o = offsetTo(r);
        current.style.transform = 'translate(' + o.x + 'px,' + o.y + 'px) scale(' + (r.width / CW) + ')';
      } else current.style.opacity = '0';
    }
    document.removeEventListener('keydown', onKey);
    setTimeout(function () { if (!open) { root.style.display = 'none'; root.querySelector('.gx-dz').innerHTML = ''; current = null; shownIdx = -1; } }, 520);
  }
  function scheduleClose() { if (!open || closeTimer) return; closeTimer = setTimeout(function () { closeTimer = 0; close(); }, 320); }
  function cancelClose() { if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; } }
  function onKey(e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') go(shownIdx + 1);
    else if (e.key === 'ArrowLeft') go(shownIdx - 1);
  }
  function go(i) {
    if (i < 0 || i >= N || !navItems[i]) return;
    navItems[i].click();   // scrolls the page to that card; the observer below swaps the copy
  }

  // follow the deck: swap the copy when the front card changes
  var mo = new MutationObserver(function () {
    if (!open) return;
    var i = frontIdx();
    if (i >= 0 && i !== shownIdx) show(i, null);
  });
  cards.forEach(function (c) { mo.observe(c, { attributes: true, attributeFilter: ['class'] }); });

  // close once the deck scrolls out of its pinned stretch
  addEventListener('scroll', function () {
    if (!open) return;
    var r = track.getBoundingClientRect();
    if (r.top > innerHeight * 0.35 || r.bottom < innerHeight * 0.65) close();
    else layout();   // keep the zoom on the frame as the pinned stage settles
  }, { passive: true });
  addEventListener('resize', function () { if (open && current) { var s = layout(); current.style.transform = 'scale(' + s + ')'; } });

  // hover intent: a real pointer movement resting on the front card for a moment
  deck.querySelector('.gx-deck-cards').addEventListener('pointermove', function (e) {
    var card = e.target.closest && e.target.closest('.gx-deck-card');
    if (open || Date.now() < cooldownUntil || !card || !card.classList.contains('is-front')) return;
    lastX = e.clientX; lastY = e.clientY;
    if (!intentTimer) intentTimer = setTimeout(function () {
      intentTimer = 0;
      // still resting on the front card? (hit-test the last pointer position)
      var el = document.elementFromPoint(lastX, lastY), c = el && el.closest && el.closest('.gx-deck-card');
      if (c && c.classList.contains('is-front') && deck.contains(c)) openFocus();
    }, 220);
  });
  deck.querySelector('.gx-deck-cards').addEventListener('pointerleave', function () { if (intentTimer) { clearTimeout(intentTimer); intentTimer = 0; } });
})();
