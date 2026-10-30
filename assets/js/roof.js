/* AI SOLAR BOSS: procedural rooftop render.
   One orthographic aerial scene of a Philippine warehouse roof, drawn on <canvas>.
   Used twice: the hero (scroll scrubs panels onto the roof while the sun rises)
   and the Bill Splitter (the roof fills to the system size the visitor's bill buys).
   No images, no WebGL. Redraws only when state changes. */

(function (global) {
  'use strict';

  const DEG = Math.PI / 180;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  function mix(c1, c2, t) {
    const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16);
    const r = Math.round(lerp(a >> 16, b >> 16, t));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
    const bl = Math.round(lerp(a & 255, b & 255, t));
    return `rgb(${r},${g},${bl})`;
  }

  /* Seeded RNG so every visitor sees the same estate. */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- World (metres) ---------- */
  const MAIN = { x: 0, y: 0, L: 120, D: 70, H: 12 };
  const NEIGHBOURS = [
    { x: -78, y: -6, L: 54, D: 44, H: 9 },
    { x: 146, y: -18, L: 62, D: 48, H: 10 },
    { x: -66, y: 86, L: 46, D: 34, H: 7 },
    { x: 140, y: 92, L: 58, D: 40, H: 9 },
    { x: 26, y: -82, L: 76, D: 38, H: 11 },
    { x: -150, y: 40, L: 50, D: 60, H: 8 },
    { x: 222, y: 40, L: 40, D: 52, H: 8 },
    { x: 30, y: 128, L: 70, D: 30, H: 7 },
  ];
  const UNITS = [ /* rooftop HVAC / skylight blocks panels must avoid */
    { x: 18, y: 30, L: 6, D: 4, H: 1.6 },
    { x: 92, y: 12, L: 5, D: 5, H: 1.4 },
    { x: 60, y: 56, L: 8, D: 3.5, H: 1.2 },
  ];
  const TRUCKS = [
    { x: 30, y: 71, L: 2.6, D: 13, H: 3.8, c: '#d9d4c8' },
    { x: 36, y: 71, L: 2.6, D: 13, H: 3.8, c: '#9aa3ad' },
    { x: 46, y: 71, L: 2.6, D: 9, H: 3.2, c: '#c45a2a' },
  ];

  function buildPanels() {
    const out = [];
    const r = rng(7);
    const pw = 1.08, pd = 2.08, gx = 0.07, gy = 0.1, edge = 3, walk = 1.3;
    let y = edge, row = 0;
    while (y + pd <= MAIN.D - edge) {
      for (let x = edge; x + pw <= MAIN.L - edge; x += pw + gx) {
        const hit = UNITS.some(u => x + pw > u.x - 1 && x < u.x + u.L + 1 && y + pd > u.y - 1 && y < u.y + u.D + 1);
        if (hit) continue;
        /* Fill wave: sweeps from the far-left corner toward the camera-right. */
        const key = (x / MAIN.L) * 0.72 + (y / MAIN.D) * 0.28 + r() * 0.035;
        out.push({ x, y, w: pw, d: pd, key });
      }
      row++;
      y += pd + gy + (row % 4 === 0 ? walk : 0);
    }
    out.sort((a, b) => a.key - b.key);
    return out;
  }

  function buildTrees() {
    const r = rng(42), out = [];
    const boxes = [MAIN, ...NEIGHBOURS];
    let guard = 0;
    while (out.length < 70 && guard++ < 2000) {
      const x = lerp(-190, 300, r()), y = lerp(-120, 180, r());
      const inBox = boxes.some(b => x > b.x - 5 && x < b.x + b.L + 5 && y > b.y - 5 && y < b.y + b.D + 16);
      const onRoad = Math.abs(y - 78) < 6 || Math.abs(x - 130) < 6 || Math.abs(x + 12) < 5;
      if (!inBox && !onRoad) out.push({ x, y, r: lerp(2.2, 4.4, r()), h: lerp(5, 9, r()) });
    }
    return out;
  }

  const PANELS = buildPanels();
  const TREES = buildTrees();

  function RoofScene(canvas, options) {
    const opt = Object.assign({ framing: 'hero' }, options || {});
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    let cam = { a: 32 * DEG, e: 50 * DEG, s: 1, cx: 0, cy: 0, wx: 60, wy: 35, wz: 12 };
    let state = { fill: 0, sun: 0.4, cam: 0 };
    let dirty = true;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2);
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      dirty = true;
      draw();
    }

    function frame() {
      const t = ease(state.cam);
      const portrait = H > W * 1.05;
      cam.a = lerp(36, 24, t) * DEG;
      cam.e = lerp(54, 44, t) * DEG;
      const span = MAIN.L * Math.cos(cam.a) + MAIN.D * Math.sin(cam.a);
      let fit;
      if (opt.framing === 'mini') {
        fit = 0.86; cam.cx = W * 0.5; cam.cy = H * 0.5;
      } else if (portrait) {
        fit = lerp(0.8, 0.88, t); cam.cx = W * 0.44; cam.cy = H * lerp(0.7, 0.66, t);
      } else {
        fit = lerp(0.5, 0.6, t); cam.cx = W * lerp(0.66, 0.6, t); cam.cy = H * lerp(0.6, 0.56, t);
      }
      cam.s = (W * fit) / span;
    }

    function P(x, y, z) {
      const dx = x - cam.wx, dy = y - cam.wy;
      const sa = Math.sin(cam.a), ca = Math.cos(cam.a);
      return [
        cam.cx + (dx * ca - dy * sa) * cam.s,
        cam.cy + ((dx * sa + dy * ca) * Math.sin(cam.e) - (z - cam.wz) * Math.cos(cam.e)) * cam.s,
      ];
    }
    const depth = (b) => (b.x + b.L / 2 - cam.wx) * Math.sin(cam.a) + (b.y + b.D / 2 - cam.wy) * Math.cos(cam.a);

    function poly(pts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    }
    function quad(x, y, z, L, D) { return [P(x, y, z), P(x + L, y, z), P(x + L, y + D, z), P(x, y + D, z)]; }

    function hull(points) {
      const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up = [];
      for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
      for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    }

    function sunVec(sun) {
      const el = lerp(9, 42, sun) * DEG;
      const az = lerp(205, 228, sun) * DEG; /* light arriving from far-left */
      return { el, dx: Math.cos(az), dy: Math.sin(az) };
    }

    function shadow(b, sv, z0) {
      const len = Math.min(b.H / Math.tan(sv.el), 90);
      const ox = -sv.dx * len, oy = -sv.dy * len;
      const base = [[b.x, b.y], [b.x + b.L, b.y], [b.x + b.L, b.y + b.D], [b.x, b.y + b.D]];
      const pts = base.concat(base.map(([x, y]) => [x + ox, y + oy])).map(([x, y]) => P(x, y, z0 || 0));
      return hull(pts);
    }

    function box(b, sv, roofCol, wallA, wallB) {
      /* visible walls: +x face and +y face */
      const z0 = b.z0 || 0;
      ctx.beginPath(); poly([P(b.x + b.L, b.y, z0), P(b.x + b.L, b.y + b.D, z0), P(b.x + b.L, b.y + b.D, b.H), P(b.x + b.L, b.y, b.H)]);
      ctx.fillStyle = wallA; ctx.fill();
      ctx.beginPath(); poly([P(b.x, b.y + b.D, z0), P(b.x + b.L, b.y + b.D, z0), P(b.x + b.L, b.y + b.D, b.H), P(b.x, b.y + b.D, b.H)]);
      ctx.fillStyle = wallB; ctx.fill();
      ctx.beginPath(); poly(quad(b.x, b.y, b.H, b.L, b.D));
      ctx.fillStyle = roofCol; ctx.fill();
    }

    function draw() {
      if (!dirty || !W) return;
      dirty = false;
      frame();
      const sun = state.sun;
      const sv = sunVec(sun);
      const light = Math.sin(sv.el);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      /* Ground */
      ctx.fillStyle = mix('#0d1118', '#25231f', sun);
      ctx.fillRect(0, 0, W, H);
      ctx.beginPath(); poly(quad(-500, -400, 0, 1100, 900));
      ctx.fillStyle = mix('#111620', '#2b2924', sun); ctx.fill();

      /* Estate roads */
      ctx.fillStyle = mix('#161a22', '#34322d', sun);
      [[-500, 74, 1100, 9], [126, -400, 9, 900], [-16, -400, 8, 900], [-500, -36, 1100, 6]].forEach(([x, y, L, D]) => {
        ctx.beginPath(); poly(quad(x, y, 0, L, D)); ctx.fill();
      });
      /* lane marks */
      ctx.strokeStyle = `rgba(242,237,227,${0.08 + 0.1 * sun})`; ctx.lineWidth = Math.max(0.6, cam.s * 0.25);
      ctx.setLineDash([cam.s * 3, cam.s * 4]);
      ctx.beginPath(); { const a = P(-500, 78.5, 0), b = P(600, 78.5, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } ctx.stroke();
      ctx.setLineDash([]);
      /* yard apron in front of loading bay */
      ctx.beginPath(); poly(quad(10, 70, 0, 70, 4)); ctx.fillStyle = mix('#1b2029', '#3d3a34', sun); ctx.fill();

      /* Shadows */
      ctx.fillStyle = `rgba(0,0,0,${0.42 - 0.12 * sun})`;
      [MAIN, ...NEIGHBOURS, ...TRUCKS].forEach(b => { ctx.beginPath(); poly(shadow(b, sv)); ctx.fill(); });
      TREES.forEach(t => {
        const len = Math.min(t.h / Math.tan(sv.el), 40);
        const c = P(t.x - sv.dx * len * 0.55, t.y - sv.dy * len * 0.55, 0);
        ctx.beginPath(); ctx.ellipse(c[0], c[1], t.r * cam.s * 1.15, t.r * cam.s * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      });

      /* Buildings back-to-front */
      const roofN = mix('#2a2f37', '#8f8c85', sun);
      const wallA = mix('#161a20', '#4a4740', sun * 0.8);
      const wallB = mix('#1c2027', '#5b574f', sun * 0.8);
      const items = NEIGHBOURS.map(b => ({ b, d: depth(b), kind: 'n' }))
        .concat([{ b: MAIN, d: depth(MAIN), kind: 'm' }])
        .concat(TRUCKS.map(b => ({ b, d: depth(b) + 40, kind: 't' })))
        .concat(TREES.map(t => ({ b: t, d: depth({ x: t.x, y: t.y, L: 0, D: 0 }), kind: 'tree' })));
      items.sort((p, q) => p.d - q.d);

      for (const it of items) {
        if (it.kind === 'n') { box(it.b, sv, roofN, wallA, wallB); roofRibs(it.b, 0.05); }
        else if (it.kind === 'tree') drawTree(it.b);
        else if (it.kind === 't') { box(it.b, sv, it.b.c, mix('#20242b', '#55524b', sun), mix('#262a31', '#6a665d', sun)); }
        else drawMain(sv, light);
      }

      function drawTree(t) {
        const c = P(t.x, t.y, t.h * 0.6);
        const g = ctx.createRadialGradient(c[0] - t.r * cam.s * 0.4, c[1] - t.r * cam.s * 0.5, 0, c[0], c[1], t.r * cam.s * 1.2);
        g.addColorStop(0, mix('#1e3326', '#5b7a45', sun));
        g.addColorStop(1, mix('#0b1510', '#24361f', sun));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(c[0], c[1], t.r * cam.s, 0, Math.PI * 2); ctx.fill();
      }

      /* Atmosphere: warm dawn haze from the top, sun bloom top-left */
      const haze = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      haze.addColorStop(0, `rgba(${Math.round(lerp(120, 255, sun))},${Math.round(lerp(60, 170, sun))},${Math.round(lerp(40, 90, sun))},${lerp(0.55, 0.38, sun)})`);
      haze.addColorStop(1, 'rgba(11,12,14,0)');
      ctx.fillStyle = haze; ctx.fillRect(0, 0, W, H);

      const bx = W * 0.06, by = -H * lerp(0.05, 0.25, sun);
      const bloom = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(W, H) * 0.75);
      bloom.addColorStop(0, `rgba(255,190,90,${lerp(0.28, 0.5, sun)})`);
      bloom.addColorStop(0.35, `rgba(255,140,50,${lerp(0.10, 0.16, sun)})`);
      bloom.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = bloom; ctx.fillRect(0, 0, W, H);

      /* Vignette (keeps text legible on the left) */
      if (opt.framing === 'hero') {
        const v = ctx.createLinearGradient(0, 0, W, 0);
        v.addColorStop(0, 'rgba(11,12,14,0.86)');
        v.addColorStop(0.42, 'rgba(11,12,14,0.35)');
        v.addColorStop(0.7, 'rgba(11,12,14,0)');
        ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
        const vb = ctx.createLinearGradient(0, H * 0.7, 0, H);
        vb.addColorStop(0, 'rgba(11,12,14,0)'); vb.addColorStop(1, 'rgba(11,12,14,0.9)');
        ctx.fillStyle = vb; ctx.fillRect(0, H * 0.7, W, H * 0.3);
      }
    }

    function roofRibs(b, alpha) {
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = Math.max(0.5, cam.s * 0.08);
      ctx.beginPath();
      const step = cam.s < 2.5 ? 2 : 1;
      for (let x = b.x + 1; x < b.x + b.L; x += step) {
        const a = P(x, b.y, b.H), c = P(x, b.y + b.D, b.H);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
      }
      ctx.stroke();
    }

    function drawMain(sv, light) {
      const sun = state.sun, b = MAIN;
      box(b, sv, '#000', mix('#181c23', '#55514a', sun * 0.85), mix('#1f242c', '#6a655c', sun * 0.85));

      /* Roof metal with raking light */
      const r0 = P(b.x, b.y, b.H), r1 = P(b.x + b.L, b.y + b.D, b.H);
      const g = ctx.createLinearGradient(r0[0], r0[1], r1[0], r1[1]);
      g.addColorStop(0, mix('#3b414b', '#d8d4ca', sun));
      g.addColorStop(1, mix('#262b33', '#a9a59b', sun));
      ctx.beginPath(); poly(quad(b.x, b.y, b.H, b.L, b.D)); ctx.fillStyle = g; ctx.fill();
      roofRibs(b, 0.06 + 0.08 * light);

      /* Parapet edge highlight (rim light from the rising sun) */
      ctx.strokeStyle = `rgba(255,200,120,${0.25 + 0.35 * sun})`; ctx.lineWidth = Math.max(1, cam.s * 0.3);
      ctx.beginPath(); poly(quad(b.x, b.y, b.H, b.L, b.D)); ctx.stroke();

      /* Loading bay doors on the front face */
      ctx.fillStyle = mix('#0d1014', '#2b2a27', sun);
      for (let i = 0; i < 6; i++) {
        const x = 22 + i * 8;
        ctx.beginPath(); poly([P(x, b.y + b.D, 0), P(x + 5, b.y + b.D, 0), P(x + 5, b.y + b.D, 5), P(x, b.y + b.D, 5)]); ctx.fill();
      }

      /* Rooftop units */
      UNITS.forEach(u => box({ x: u.x, y: u.y, L: u.L, D: u.D, H: b.H + u.H, z0: b.H }, sv, mix('#4a505a', '#bdb8ad', sun), mix('#20242b', '#57534c', sun), mix('#272c34', '#6a665e', sun)));

      /* Panels */
      const total = PANELS.length;
      const nF = state.fill * (total + 40);
      const solid = clamp(Math.floor(nF) - 40, 0, total);
      if (solid > 0) {
        ctx.beginPath();
        for (let i = 0; i < solid; i++) { const p = PANELS[i]; poly(quad(p.x, p.y, b.H + 0.35, p.w, p.d)); }
        const pg = ctx.createLinearGradient(r0[0], r0[1], r1[0], r1[1]);
        pg.addColorStop(0, '#16233b'); pg.addColorStop(1, '#0b1322');
        ctx.fillStyle = pg; ctx.fill();
        ctx.strokeStyle = 'rgba(190,205,225,0.18)'; ctx.lineWidth = Math.max(0.35, cam.s * 0.05); ctx.stroke();

        /* Specular glint band sweeping with the sun */
        ctx.save(); ctx.clip();
        const gp = lerp(-0.3, 1.2, sun);
        const ga = P(lerp(b.x, b.x + b.L, gp) - 25, b.y, b.H), gb = P(lerp(b.x, b.x + b.L, gp) + 25, b.y + b.D, b.H);
        const gl = ctx.createLinearGradient(ga[0], ga[1], gb[0], gb[1]);
        gl.addColorStop(0, 'rgba(255,200,110,0)');
        gl.addColorStop(0.5, `rgba(255,214,140,${0.22 + 0.25 * sun})`);
        gl.addColorStop(1, 'rgba(255,200,110,0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      /* Panels landing: last 40 drop in from above */
      const end = Math.min(total, Math.ceil(nF));
      for (let i = solid; i < end; i++) {
        const p = PANELS[i];
        const t = clamp((nF - i) / 40, 0, 1);
        const z = b.H + 0.35 + (1 - ease(t)) * 7;
        ctx.globalAlpha = 0.25 + 0.75 * t;
        ctx.beginPath(); poly(quad(p.x, p.y, z, p.w, p.d));
        ctx.fillStyle = t < 1 ? '#2b4a7a' : '#16233b'; ctx.fill();
        ctx.strokeStyle = `rgba(255,190,90,${0.6 * (1 - t)})`; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function set(next) {
      let changed = false;
      for (const k in next) if (state[k] !== next[k]) { state[k] = next[k]; changed = true; }
      if (changed) { dirty = true; draw(); }
    }

    let ro;
    if ('ResizeObserver' in window) { ro = new ResizeObserver(resize); ro.observe(canvas); }
    else addEventListener('resize', resize);
    resize();

    return { set, resize, total: PANELS.length, get state() { return Object.assign({}, state); } };
  }

  RoofScene.PANEL_KW = 0.58;
  RoofScene.PANEL_COUNT = PANELS.length;
  global.RoofScene = RoofScene;
})(window);
