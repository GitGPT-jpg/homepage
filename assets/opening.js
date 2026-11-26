// Opening film, about 25 s, six shots: Earth over South America -> dive to Santiago (real-time 3D: Mapocho, Gran Torre,
// Andes) -> over the ridge and across the Atlantic on the globe -> Beijing, the Temple of Heaven axis and the Hall of
// Prayer for Good Harvests -> pull back to Earth -> digitize and unfold into the live dotted map.
// Needs WebGL2. The 3D city scenes load in the background; without them the globe shots still play.
// Falls back to a pre-rendered poster without WebGL2.
(function () {
  'use strict';
  const map = window.ZT && window.ZT.map;
  const opening = document.getElementById('opening');
  if (!map || !opening) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || location.hash || document.hidden) {
    map.finishOpening();
    return;
  }

  const poster = opening.querySelector('.orbit-poster');
  const canvas = opening.querySelector('.orbit-gl');
  const canvas3 = opening.querySelector('.orbit-3d');
  const skip = document.getElementById('opening-skip');
  const timers = [];
  const events = new AbortController();
  const listen = {signal: events.signal};
  const RAD = Math.PI / 180;
  const BEIJING = window.ZT.geo.PLACES.beijing, SANTIAGO = window.ZT.geo.PLACES.santiago;
  // Timeline in ms. Phases: intro+dive (globe), Santiago (3D), transit (globe), Beijing (3D), pull-back + unfold (globe).
  const SRC = document.currentScript && document.currentScript.src;
  const P = {dive0: 1700, dive1: 4600, scl: 6400, transit: 2400, bj: 6600};
  const B0 = P.dive1, C0 = B0 + P.scl, D0 = C0 + P.transit, E0 = D0 + P.bj;
  const T = {dig0: E0 + 1700, dig1: E0 + 3100, unf0: E0 + 3300, unf1: E0 + 5300};
  const R_GLOBE = .43, R_FLAT = .42;
  const HANDOFF = T.unf1, GONE = 1250;
  const DAY = .82, LEVELS = 10;
  let finished = false, raf = 0, globe = null, scene3d = null, film = null, sceneState = 'loading';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  function release(immediate) {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    timers.forEach(clearTimeout);
    events.abort();
    if (globe) globe.dispose();
    if (scene3d) scene3d.dispose();
    opening.remove();
    if (immediate) map.finishOpening();
  }

  function handoff() {
    map.begin();
    document.documentElement.classList.add('settled');
    opening.classList.add('fade');
    timers.push(setTimeout(() => release(false), GONE));
  }

  function playPoster() {
    opening.classList.add('poster', 'rolling');
    timers.push(setTimeout(handoff, 2950));
  }

  const easeIO = t => .5 - Math.cos(Math.PI * t) / 2;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  // Sphere position of a map dot: same orthographic projection the globe shader uses.
  function onSphere(lon, lat, lat0, lon0, cx, cy, r) {
    const la = lat * RAD, dl = (lon - lon0) * RAD, l0 = lat0 * RAD;
    const cl = Math.cos(la);
    return {
      x: cx + r * cl * Math.sin(dl),
      y: cy - r * (Math.cos(l0) * Math.sin(la) - Math.sin(l0) * cl * Math.cos(dl)),
      z: Math.sin(l0) * Math.sin(la) + Math.cos(l0) * cl * Math.cos(dl)
    };
  }

  const DIVE_PITCH = .9;
  const V = (la, lo) => [Math.cos(la * RAD) * Math.cos(lo * RAD), Math.cos(la * RAD) * Math.sin(lo * RAD), Math.sin(la * RAD)];
  // Great-circle point between Santiago and Beijing, t in 0..1.
  function arc(t) {
    const A = V(SANTIAGO.lat, SANTIAGO.lon), B = V(BEIJING.lat, BEIJING.lon);
    const d = Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)), sd = Math.sin(d);
    const f = Math.sin((1 - t) * d) / sd, g = Math.sin(t * d) / sd;
    const x = f * A[0] + g * B[0], y = f * A[1] + g * B[1], z = f * A[2] + g * B[2];
    return {x, y, z, lat: Math.asin(z) / RAD, lon: Math.atan2(y, x) / RAD};
  }

  function playGlobe() {
    opening.classList.add('globe', 'rolling');
    const overlay = opening.querySelector('.orbit-dots');
    const ctx = overlay.getContext('2d');
    const miller = window.ZT.geo.millerLat;
    const t0 = performance.now();
    let w = 0, h = 0, s = 1, dots = null, stale = true, frames = 0, refreshed = false;
    const stageEl = document.getElementById('stage');

    function size() {
      const cw = innerWidth, ch = innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      s = Math.min(dpr, Math.sqrt(9e6 / (cw * ch)));
      w = Math.round(cw * s);
      h = Math.round(ch * s);
      globe.resize(w, h);
      overlay.width = w;
      overlay.height = h;
      loadDots();
      stale = false;
    }

    // Snapshot of the live map's dots. Taken again right before the unfold so the target is exactly what the map shows at handoff.
    function loadDots() {
      const d = map.dots();
      dots = d && d.n ? d : null;
      if (dots) {
        dots.lat = new Float32Array(dots.n);
        for (let i = 0; i < dots.n; i++) dots.lat[i] = miller(dots.wy[i]);
      }
      refreshed = true;
    }

    const capScl = opening.querySelector('.orbit-caption-scl'), capBj = opening.querySelector('.orbit-caption-bj');
    let shift = 0, decided = 0, handed = false, cw3 = 0, ch3 = 0;

    function loadScenes() {
      if (!canvas3 || !SRC) { sceneState = 'failed'; return; }
      const base = SRC.replace(/[^/?#]*([?#].*)?$/, '');
      Promise.all([import(base + 'film.js'), import(base + 'scene3d.js')]).then(async ([f, sc]) => {
        const sc3 = await sc.createScenes(canvas3);
        if (finished) { sc3.dispose(); return; }
        film = f; scene3d = sc3; size3();
        sceneState = 'ready';
      }).catch(() => { sceneState = 'failed'; });
    }

    function size3() {
      const cw = innerWidth, ch = innerHeight;
      const d = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(4.5e6 / (cw * ch)));
      cw3 = cw; ch3 = ch;
      scene3d.resize(Math.round(cw * d), Math.round(ch * d), d);
    }

    // Vertical fov widens on portrait screens so the tower and the hall stay in frame.
    function fov(f) {
      const asp = innerWidth / innerHeight;
      if (asp >= 1) return f;
      return Math.min(95, 2 / RAD * Math.atan(Math.tan(f * RAD / 2) * Math.min(2.2, Math.pow(1 / asp, .75))));
    }

    function view3(which, c) {
      if (!scene3d) return;
      if (cw3 !== innerWidth || ch3 !== innerHeight) size3();
      scene3d.render(which, c.p, c.g, fov(c.f), c.r || 0);
    }

    // A 3D phase that is not ready in time is cut, so the film jumps to the next globe phase.
    function decide(t) {
      if (decided === 0 && t >= B0) { decided = 1; if (sceneState !== 'ready') shift += P.scl; }
      else if (decided === 1 && t >= D0) { decided = 2; if (sceneState !== 'ready') shift += P.bj; }
    }

    function frame(now) {
      if (finished) return;
      decide(now - t0 + shift);
      decide(now - t0 + shift);
      const t = now - t0 + shift;
      if (stale && ++frames > 2) size();
      else if (!w) size();
      if (!refreshed && t > T.unf0 - 400) loadDots();
      const m = Math.min(w, h);
      const drift = 1 - smooth(seg(t, 0, P.dive0));
      let lat = SANTIAGO.lat * (1 - .6 * drift), lon = SANTIAGO.lon + 35 * drift;
      let cam = null;
      const dive = smooth(seg(t, P.dive0, B0));
      if (dive > 0) cam = {h: Math.exp(lerp(Math.log(60), Math.log(1.6), dive)), pitch: DIVE_PITCH * dive * .8, roll: 0, spd: dive * .5};
      const spin = easeIO(seg(t, C0, D0));
      if (spin > 0) {
        const a = arc(spin), b = arc(Math.min(spin + .01, 1));
        lat = a.lat; lon = a.lon;
        const k = smooth(seg(spin, 0, .22)) * (1 - smooth(seg(spin, .72, 1)));
        cam = null;
        if (k > 0) {
          const la = a.lat * RAD, lo = a.lon * RAD;
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const dN = -Math.sin(la) * Math.cos(lo) * dx - Math.sin(la) * Math.sin(lo) * dy + Math.cos(la) * dz;
          const dE = -Math.sin(lo) * dx + Math.cos(lo) * dy;
          cam = {h: Math.exp(lerp(Math.log(60), Math.log(1.13), k)), pitch: DIVE_PITCH * k, roll: Math.atan2(dE, dN) * k, spd: k * (.4 + .6 * Math.sin(spin * Math.PI))};
        }
      }
      // 3D layer: Santiago in B0..C0, Beijing in D0..E0, with short cross-fades into and out of the globe.
      let a3 = 0, which = '', c3 = null;
      if (scene3d && sceneState === 'ready') {
        if (t >= B0 - 300 && t < C0 + 300) {
          which = 'scl';
          const u = clamp(t - B0, 0, P.scl);
          c3 = film.sclPath(u);
          a3 = smooth(seg(t, B0 - 300, B0 + 200)) * (1 - smooth(seg(t, C0 - 250, C0 + 300)));
        } else if (t >= D0 - 300 && t < E0 + 700) {
          which = 'bj';
          const u = clamp(t - D0, 0, film.BJ_MS);
          c3 = film.bjPath(u);
          a3 = smooth(seg(t, D0 - 300, D0 + 200)) * (1 - smooth(seg(t, E0 - 100, E0 + 700)));
        }
      }
      if (c3 && a3 > 0) view3(which, c3);
      if (canvas3) canvas3.style.opacity = a3.toFixed(3);
      opening.classList.toggle('scene3', a3 > .5);
      capScl.classList.toggle('show', t > B0 + 3300 && t < B0 + 5900);
      capBj.classList.toggle('show', t > D0 + 3500 && t < D0 + 5900);
      const r = lerp(R_GLOBE, R_FLAT, smooth(seg(t, T.dig0, T.dig1)));
      const R = m * r;
      const dig = smooth(seg(t, T.dig0, T.dig1));
      const unf = seg(t, T.unf0, T.unf1);
      const fadeIn = smooth(seg(t, 0, 500));
      const gAlpha = fadeIn * (1 - smooth(seg(t, T.unf0, T.unf0 + 700)));
      if (a3 < .999) globe.draw(w / 2, h / 2, R, lat * RAD, lon * RAD, gAlpha, dig, t, cam);
      ctx.clearRect(0, 0, w, h);
      if (a3 < .5) {
        pin(SANTIAGO, [255, 179, 71], seg(t, 500, 1100) * (1 - seg(t, P.dive0 + 600, P.dive0 + 1100)), t, lat, lon, R);
        pin(SANTIAGO, [255, 179, 71], seg(t, C0 - 100, C0 + 300) * (1 - seg(t, C0 + 900, C0 + 1300)), t, lat, lon, R);
        pin(BEIJING, [95, 225, 255], seg(t, D0 - 900, D0 - 300) * (1 - seg(t, D0 - 100, D0 + 200)) + seg(t, E0 + 500, E0 + 1000) * (1 - seg(t, E0 + 1700, E0 + 2100)), t, lat, lon, R);
      }
      if (dots && dig > 0) paint(lat, lon, R, dig, unf);
      if (dig > .5) opening.classList.add('digital');
      if (!handed && t >= HANDOFF) { handed = true; handoff(); }
      if (t < HANDOFF + 100) raf = requestAnimationFrame(frame);
    }

    // Location marker: dot, two expanding rings and a short leader to the caption side.
    function pin(place, c, a, t, lat0, lon0, R) {
      if (a <= .01) return;
      const p = onSphere(place.lon, place.lat, lat0, lon0, w / 2, h / 2, R);
      if (p.z <= 0) return;
      const u = s, col = c.join(',');
      ctx.save();
      ctx.globalAlpha = a;
      for (let k = 0; k < 2; k++) {
        const ph = ((t / 1600) + k * .5) % 1;
        ctx.strokeStyle = 'rgba(' + col + ',' + (.8 * (1 - ph)).toFixed(3) + ')';
        ctx.lineWidth = 1.5 * u;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (8 + 34 * ph) * u, 0, 6.2832);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(' + col + ',.85)';
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9 * u, 0, 6.2832);
      for (let q = 0; q < 4; q++) {
        const dx = Math.cos(q * 1.5708), dy = Math.sin(q * 1.5708);
        ctx.moveTo(p.x + dx * 14 * u, p.y + dy * 14 * u);
        ctx.lineTo(p.x + dx * 22 * u, p.y + dy * 22 * u);
      }
      ctx.stroke();
      ctx.shadowColor = 'rgba(' + col + ',.9)';
      ctx.shadowBlur = 14 * u;
      ctx.fillStyle = 'rgb(' + col + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.6 * u, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }

    function paint(lat0, lon0, R, dig, unf) {
      const n = dots.n, cx = w / 2, cy = h / 2;
      // Map dots are in stage coordinates; the overlay covers the viewport.
      const sr = stageEl.getBoundingClientRect(), ox = sr.left * s, oy = sr.top * s;
      const bins = Array.from({length: LEVELS}, () => []);
      const base = Math.max(1, R * .0045);
      for (let i = 0; i < n; i++) {
        const p = onSphere(dots.wx[i], dots.lat[i], lat0, lon0, cx, cy, R);
        const fx = dots.x[i] * s + ox, fy = dots.y[i] * s + oy;
        // Stagger the unfold from the left edge of the flat map to the right.
        const delay = clamp((dots.x[i] + sr.left) / innerWidth, 0, 1) * .35;
        const e = smooth(clamp((unf - delay) / .65, 0, 1));
        const front = clamp(p.z * 5, 0, 1);
        const vis = lerp(front, 1, e);
        const a = dots.a[i] * DAY * vis * dig;
        if (a < .02) continue;
        const rad = lerp(base * (.4 + .6 * Math.max(p.z, 0)), dots.r[i] * s, e);
        const bin = clamp(Math.round(a / DAY * (LEVELS - 1)), 0, LEVELS - 1);
        bins[bin].push(lerp(p.x, fx, e), lerp(p.y, fy, e), rad);
      }
      for (let b = 0; b < LEVELS; b++) {
        const arr = bins[b];
        if (!arr.length) continue;
        ctx.fillStyle = 'rgba(' + Math.round(lerp(120, 160, unf)) + ',' + Math.round(lerp(190, 186, unf)) + ',' +
          Math.round(lerp(255, 226, unf)) + ',' + ((b / (LEVELS - 1)) * DAY * Math.min(1, dig * 1.2)).toFixed(3) + ')';
        ctx.beginPath();
        for (let k = 0; k < arr.length; k += 3) {
          ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
          ctx.arc(arr[k], arr[k + 1], arr[k + 2], 0, 6.2832);
        }
        ctx.fill();
      }
    }

    window.addEventListener('resize', () => { stale = true; frames = 0; refreshed = false; }, listen);
    raf = requestAnimationFrame(frame);
    loadScenes();
  }

  function start() {
    if (finished) return;
    clearTimeout(failsafe);
    failsafe = setTimeout(() => release(true), HANDOFF + 14000);
    timers.push(failsafe);
    if (globe) playGlobe(); else playPoster();
  }

  function usePoster() {
    globe = null;
    poster.addEventListener('load', start, {once: true, signal: events.signal});
    poster.addEventListener('error', () => release(true), listen);
    poster.sizes = '(max-aspect-ratio: 1/1) 166vw, max(101vw, 152vh)';
    poster.srcset = 'assets/orbit-1280.webp 1280w, assets/orbit-2160.webp 2160w, assets/orbit-4096.webp 4096w';
    poster.src = 'assets/orbit-1280.webp';
  }

  window.ZT_openingReady = true;
  document.documentElement.classList.add('is-opening');
  skip.addEventListener('click', () => release(true), listen);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') release(true);
    if (e.key === 'Tab' && opening.classList.contains('rolling') && !opening.classList.contains('fade')) {
      e.preventDefault();
      skip.focus();
    }
  }, listen);
  window.addEventListener('hashchange', () => release(true), listen);
  motion.addEventListener('change', e => { if (e.matches) release(true); }, listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(true); }, listen);
  let failsafe = setTimeout(() => release(true), 20000);
  timers.push(failsafe);

  try {
    globe = window.ZTGlobe && window.ZTGlobe.create(canvas);
  } catch (err) {
    globe = null;
  }
  if (globe) {
    globe.load().then(start, () => { if (!finished) { if (globe) globe.dispose(); usePoster(); } });
  } else {
    usePoster();
  }
})();
