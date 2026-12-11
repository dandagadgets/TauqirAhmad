/* Scroll film — a procedural particle film scrubbed by scroll position.
   ~2,000 points of light morph through five shapes as the visitor scrolls:
   scattered light → a drop of blood → a beating heart → an ECG trace →
   the medical cross. Everything is drawn on one canvas; no video frames,
   so the whole film weighs a few kilobytes. */

(() => {
  const canvas = document.getElementById("film");
  const track = document.getElementById("track");
  if (!canvas || !track) return;
  const ctx = canvas.getContext("2d");
  const captions = [...document.querySelectorAll(".caption")];
  const cue = document.getElementById("scroll-cue");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const TEAL = [62, 230, 207];
  const CORAL = [255, 108, 120];
  const BG = "#05080a";

  /* ── seeded randomness: the film looks the same on every visit ── */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let rand = mulberry32(1122);

  /* ── shapes, in unit space (≈ -1…1, y down) ───────────────── */

  // Rasterise a filled path, then sample points from its edge and its body.
  function sampleRaster(draw, n, edgeShare) {
    const S = 360, c = S / 2, u = S * 0.45;
    const oc = document.createElement("canvas");
    oc.width = oc.height = S;
    const o = oc.getContext("2d");
    o.fillStyle = "#fff";
    draw(o, c, u);
    const data = o.getImageData(0, 0, S, S).data;
    const inside = (x, y) => x >= 0 && y >= 0 && x < S && y < S && data[(y * S + x) * 4 + 3] > 128;
    const edge = [], body = [];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        if (!inside(x, y)) continue;
        const isEdge = !inside(x - 2, y) || !inside(x + 2, y) || !inside(x, y - 2) || !inside(x, y + 2);
        (isEdge ? edge : body).push(x, y);
      }
    }
    const out = new Float32Array(n * 2);
    const nEdge = Math.round(n * edgeShare);
    for (let i = 0; i < n; i++) {
      const src = i < nEdge && edge.length ? edge : body;
      const k = Math.floor(rand() * (src.length / 2)) * 2;
      out[i * 2] = (src[k] + rand() - c) / u;
      out[i * 2 + 1] = (src[k + 1] + rand() - c) / u;
    }
    return shuffle(out);
  }

  function shuffle(arr) {
    const n = arr.length / 2;
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const ax = arr[i * 2], ay = arr[i * 2 + 1];
      arr[i * 2] = arr[j * 2]; arr[i * 2 + 1] = arr[j * 2 + 1];
      arr[j * 2] = ax; arr[j * 2 + 1] = ay;
    }
    return arr;
  }

  function drawDrop(o, c, u) {
    o.beginPath();
    o.moveTo(c, c - 0.98 * u);
    o.bezierCurveTo(c + 0.14 * u, c - 0.62 * u, c + 0.6 * u, c - 0.16 * u, c + 0.6 * u, c + 0.3 * u);
    o.arc(c, c + 0.3 * u, 0.6 * u, 0, Math.PI, false);
    o.bezierCurveTo(c - 0.6 * u, c - 0.16 * u, c - 0.14 * u, c - 0.62 * u, c, c - 0.98 * u);
    o.fill();
  }

  function drawHeart(o, c, u) {
    o.beginPath();
    for (let i = 0; i <= 240; i++) {
      const t = (i / 240) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3;
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 2.5;
      const px = c + (x / 16.5) * u, py = c + (y / 16.5) * u;
      i ? o.lineTo(px, py) : o.moveTo(px, py);
    }
    o.fill();
  }

  function drawCross(o, c, u) {
    const arm = 0.4 * u, len = 0.96 * u, r = 0.11 * u;
    const rr = (x, y, w, h) => {
      o.beginPath();
      o.moveTo(x + r, y);
      o.arcTo(x + w, y, x + w, y + h, r);
      o.arcTo(x + w, y + h, x, y + h, r);
      o.arcTo(x, y + h, x, y, r);
      o.arcTo(x, y, x + w, y, r);
      o.fill();
    };
    rr(c - arm, c - len, arm * 2, len * 2);
    rr(c - len, c - arm, len * 2, arm * 2);
  }

  // ECG: points laid along a PQRST polyline, two and a half beats wide.
  function sampleECG(n) {
    const beat = [
      [0, 0], [0.1, 0], [0.14, -0.1], [0.18, 0], [0.27, 0], [0.3, 0.12],
      [0.34, -1], [0.38, 0.34], [0.41, 0], [0.53, 0], [0.61, -0.22], [0.69, 0], [1, 0],
    ];
    const pts = [];
    const beats = 2.6, x0 = -1.62, span = 3.24;
    for (let b = 0; b < Math.ceil(beats); b++) {
      for (const [fx, fy] of beat) {
        const x = x0 + ((b + fx) / beats) * span;
        if (x > x0 + span + 1e-6) break;
        pts.push([x, fy * 0.62 + 0.08]);
      }
    }
    const seg = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      seg.push(l); total += l;
    }
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      let d = rand() * total, k = 0;
      while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
      const a = pts[k], b = pts[k + 1], f = d / seg[k];
      const nx = -(b[1] - a[1]) / seg[k], ny = (b[0] - a[0]) / seg[k];
      const j = (rand() - 0.5) * 0.028;
      out[i * 2] = a[0] + (b[0] - a[0]) * f + nx * j;
      out[i * 2 + 1] = a[1] + (b[1] - a[1]) * f + ny * j;
    }
    return out;
  }

  function sampleScatter(n) {
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand());
      out[i * 2] = Math.cos(a) * r * 2.4;
      out[i * 2 + 1] = Math.sin(a) * r * 1.5;
    }
    return out;
  }

  /* ── the timeline: shape holds and morphs, in scroll fractions ── */
  const KEYS = [
    { s: "scatter", at: 0.0 }, { s: "scatter", at: 0.07 },
    { s: "drop", at: 0.22 }, { s: "drop", at: 0.32 },
    { s: "heart", at: 0.46 }, { s: "heart", at: 0.56 },
    { s: "ecg", at: 0.69 }, { s: "ecg", at: 0.79 },
    { s: "cross", at: 0.92 }, { s: "cross", at: 1.0 },
  ];
  const TINT = { scatter: 0, drop: 1, heart: 0.85, ecg: 0, cross: 0 };

  /* ── particles ─────────────────────────────────────────────── */
  let N = 0, shapes = {}, P = null;

  function build() {
    rand = mulberry32(1122);
    N = window.innerWidth < 720 ? 1200 : 2200;
    shapes = {
      scatter: sampleScatter(N),
      drop: sampleRaster(drawDrop, N, 0.5),
      heart: sampleRaster(drawHeart, N, 0.55),
      ecg: sampleECG(N),
      cross: sampleRaster(drawCross, N, 0.6),
    };
    P = {
      delay: new Float32Array(N), swirlA: new Float32Array(N), swirlR: new Float32Array(N),
      size: new Float32Array(N), alpha: new Float32Array(N), ph: new Float32Array(N), fq: new Float32Array(N),
    };
    for (let i = 0; i < N; i++) {
      P.delay[i] = rand();
      P.swirlA[i] = rand() * Math.PI * 2;
      P.swirlR[i] = 0.25 + rand() * 0.75;
      P.size[i] = 0.55 + rand() ** 2 * 1.5;
      P.alpha[i] = 0.35 + rand() * 0.6;
      P.ph[i] = rand() * Math.PI * 2;
      P.fq[i] = 0.4 + rand() * 0.9;
    }
  }

  // Pre-rendered glow sprites from teal to coral.
  const SPRITES = [];
  const STEPS = 8;
  function makeSprites() {
    for (let k = 0; k < STEPS; k++) {
      const m = k / (STEPS - 1);
      const col = TEAL.map((v, j) => Math.round(v + (CORAL[j] - v) * m));
      const s = document.createElement("canvas");
      s.width = s.height = 32;
      const g = s.getContext("2d");
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.18, `rgba(${col},0.95)`);
      grad.addColorStop(0.45, `rgba(${col},0.28)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      SPRITES.push(s);
    }
  }

  /* ── layout ────────────────────────────────────────────────── */
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    const wantN = window.innerWidth < 720 ? 1200 : 2200;
    if (wantN !== N) build();
  }

  // Unit space → pixels, per shape (the ECG spans the width, the rest sit centred).
  function transform(name) {
    const m = Math.min(W, H);
    const mobile = W < 720;
    const cy = H * (mobile ? 0.4 : 0.5);
    if (name === "ecg") {
      // desktop: trace rides high so its caption can sit underneath
      const sx = (W * (mobile ? 0.5 : 0.46)) / 1.62;
      return { cx: W / 2, cy: H * 0.4, sx, sy: Math.min(sx, m * 0.3) };
    }
    if (name === "cross") {
      // final card: the cross lifts and shrinks to leave room for the closing line
      const s = m * (mobile ? 0.3 : 0.2);
      return { cx: W / 2, cy: H * (mobile ? 0.4 : 0.32), sx: s, sy: s };
    }
    if (name === "scatter") return { cx: W / 2, cy: H / 2, sx: Math.max(W, H) * 0.32, sy: Math.max(W, H) * 0.32 };
    const s = m * (mobile ? 0.3 : 0.27);
    return { cx: W / 2, cy, sx: s, sy: s };
  }

  /* ── easing helpers ────────────────────────────────────────── */
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  function segment(p) {
    for (let k = 0; k < KEYS.length - 1; k++) {
      if (p <= KEYS[k + 1].at) {
        const a = KEYS[k], b = KEYS[k + 1];
        return { a: a.s, b: b.s, t: clamp01((p - a.at) / (b.at - a.at)) };
      }
    }
    const last = KEYS[KEYS.length - 1].s;
    return { a: last, b: last, t: 1 };
  }

  // Heartbeat: a quick double pulse once per ~1.1s.
  function beat(time) {
    const ph = (time % 1.1) / 1.1;
    const pulse = (c, w) => Math.exp(-(((ph - c) / w) ** 2));
    return pulse(0.06, 0.035) + 0.55 * pulse(0.2, 0.04);
  }

  /* ── draw ──────────────────────────────────────────────────── */
  function draw(p, time) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    const { a, b, t } = segment(p);
    const A = shapes[a], B = shapes[b];
    const ta = transform(a), tb = transform(b);
    const morphing = a !== b;
    const m = Math.min(W, H);
    const live = reduced ? 0 : 1;

    // heart pulse, growing in as the heart forms and fading as it leaves
    const heartPresence = a === "heart" && b === "heart" ? 1 : b === "heart" ? ease(t) : a === "heart" ? 1 - ease(t) : 0;
    const pulse = 1 + 0.045 * beat(time) * heartPresence * live;
    // ECG scan head sweeping left → right
    const ecgPresence = a === "ecg" && b === "ecg" ? 1 : b === "ecg" ? ease(t) : a === "ecg" ? 1 - ease(t) : 0;
    const scanX = -1.7 + ((time * 0.55) % 1) * 3.6;

    // soft halo behind the subject
    const tint = TINT[a] + (TINT[b] - TINT[a]) * ease(t);
    const col = TEAL.map((v, j) => Math.round(v + (CORAL[j] - v) * tint));
    const halo = ctx.createRadialGradient(W / 2, tb.cy, 0, W / 2, tb.cy, m * 0.62);
    const haloA = a === "scatter" && b === "scatter" ? 0.05 : 0.11 + 0.05 * (pulse - 1) * 20;
    halo.addColorStop(0, `rgba(${col},${haloA.toFixed(3)})`);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = "lighter";
    const unit = Math.max(0.8, m / 700);
    for (let i = 0; i < N; i++) {
      let ti = morphing ? ease(clamp01((t - P.delay[i] * 0.35) / 0.65)) : t;
      if (!morphing) ti = 1;
      const ax = A[i * 2], ay = A[i * 2 + 1], bx = B[i * 2], by = B[i * 2 + 1];
      let x0 = ta.cx + ax * ta.sx, y0 = ta.cy + ay * ta.sy;
      let x1 = tb.cx + bx * tb.sx, y1 = tb.cy + by * tb.sy;
      if (a === "heart") { x0 = ta.cx + ax * ta.sx * pulse; y0 = ta.cy + ay * ta.sy * pulse; }
      if (b === "heart") { x1 = tb.cx + bx * tb.sx * pulse; y1 = tb.cy + by * tb.sy * pulse; }

      let x = x0 + (x1 - x0) * ti;
      let y = y0 + (y1 - y0) * ti;

      // mid-morph swirl: the shape dissolves into a storm, then settles
      if (morphing) {
        const s = Math.sin(Math.PI * ti) * P.swirlR[i] * m * 0.22;
        const ang = P.swirlA[i] + ti * 2.2;
        x += Math.cos(ang) * s;
        y += Math.sin(ang) * s;
      }
      // idle shimmer
      const drift = (a === "scatter" && b === "scatter" ? 6 : 1.1) * live;
      x += Math.sin(time * P.fq[i] + P.ph[i]) * drift * unit;
      y += Math.cos(time * P.fq[i] * 0.8 + P.ph[i]) * drift * unit;

      let size = P.size[i] * 7 * unit;
      let alpha = P.alpha[i];
      if (ecgPresence > 0 && live) {
        const ux = (x - tb.cx) / tb.sx;
        const d = Math.abs(ux - scanX);
        const boost = Math.max(0, 1 - d / 0.22) * ecgPresence;
        alpha = Math.min(1, alpha + boost * 0.9);
        size *= 1 + boost * 0.9;
      }
      const mi = TINT[a] + (TINT[b] - TINT[a]) * ti;
      ctx.globalAlpha = alpha;
      ctx.drawImage(SPRITES[Math.round(mi * (STEPS - 1))], x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /* ── captions (scroll-fraction windows, from the scroll-site engine) ── */
  function updateCaptions(p) {
    for (const el of captions) {
      const tIn = +el.dataset.in, tHold = +el.dataset.hold, tOut = +el.dataset.out;
      const rise = Math.max((tHold - tIn) * 0.4, 0.008);
      const fall = Math.max((tOut - tHold) * 0.6, 0.008);
      let o = 0;
      if (p >= tIn && p <= tOut) o = clamp01(Math.min((p - tIn) / rise, 1) * Math.min((tOut - p) / fall, 1));
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0.01 ? "visible" : "hidden";
      el.style.setProperty("--drift", `${((p - tHold) * -40).toFixed(1)}px`);
    }
    if (cue) cue.style.opacity = p < 0.02 ? 1 : 0;
  }

  /* ── loop ──────────────────────────────────────────────────── */
  function progress() {
    const max = track.offsetHeight - window.innerHeight;
    return max > 0 ? clamp01(window.scrollY / max) : 0;
  }

  let smooth = progress(), last = performance.now();
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.5) || 0.016;
    last = now;
    const target = progress();
    smooth += (target - smooth) * (1 - Math.exp(-dt * 9));
    if (Math.abs(target - smooth) < 0.0004) smooth = target;
    // only paint while the film is on screen
    if (track.getBoundingClientRect().bottom > 0) {
      draw(smooth, now / 1000);
      updateCaptions(smooth);
    }
    requestAnimationFrame(tick);
  }

  makeSprites();
  resize();
  window.addEventListener("resize", resize);
  document.documentElement.classList.add("film-ready");
  requestAnimationFrame(tick);
})();
