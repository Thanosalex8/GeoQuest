// The world map: drawing, pan, zoom and tapping.
// Coordinates are "map units": Miller projection, 10 units per degree, see tools/build-data.mjs.
window.WorldMap = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const X = (lon) => 1800 + 10 * (lon - 11);
  const Y = (lat) => 1100 - (1800 / Math.PI) * 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
  const area = (w, e, s, n) => [X(w), Y(n), X(e) - X(w), Y(s) - Y(n)];
  const AREAS = {
    WORLD: area(-169, 191, -56, 78), EU: area(-24, 45, 34.5, 71), AS: area(26, 146, -11, 55), AF: area(-19, 52, -35, 38),
    NA: area(-128, -58, 7, 62), SA: area(-82, -34, -55, 13), OC: area(112, 191, -47, 18),
  };
  const [WX, WY, WW, WH] = AREAS.WORLD;
  const MAX_K = 14, OVER = 1.8;

  const wrap = document.getElementById('map'), svg = document.getElementById('map-svg'), world = document.getElementById('world');
  const byId = new Map(GEO.countries.map((c) => [c.id, c]));
  const paths = new Map(), dots = new Map();
  let W = 1, H = 1;
  let v = { x: 1800, y: 900, k: 0.3 };       // what the player sees
  let drawn = { ...v };                       // what the SVG was last drawn at
  let home = AREAS.WORLD, anim = 0, onTap = null, first = true;
  let last = null;                            // box to refit when the layout changes; null once the player moves the map

  const make = (tag, cls, attrs) => {
    const e = document.createElementNS(NS, tag);
    e.setAttribute('class', cls);
    for (const a in attrs) e.setAttribute(a, attrs[a]);
    return world.appendChild(e);
  };
  make('path', 'other', { d: GEO.other });
  for (const c of GEO.countries) if (c.d) paths.set(c.id, make('path', 'c' + c.col, { d: c.d, 'data-id': c.id }));
  // Countries too small to see or tap get a dot, shown only while they are tiny on screen.
  for (const c of GEO.countries) if (Math.max(c.box[2], c.box[3]) < 60)
    dots.set(c.id, make('circle', 'c' + c.col, { cx: c.at[0], cy: c.at[1], 'data-id': c.id }));
  const isDot = (c, k) => dots.has(c.id) && Math.max(c.box[2], c.box[3]) * k < 13;

  // While moving, the drawn SVG is only shifted and scaled as a picture; draw() renders it sharp.
  function draw() {
    drawn = { ...v };
    svg.style.transform = '';
    world.setAttribute('transform', `translate(${W * OVER / 2 - v.x * v.k} ${H * OVER / 2 - v.y * v.k}) scale(${v.k})`);
    for (const [id, dot] of dots) {
      const show = isDot(byId.get(id), v.k);
      dot.style.display = show ? '' : 'none';
      if (show) dot.setAttribute('r', (v.k < 0.5 ? 4 : 5.5) / v.k);
    }
  }
  function shift() {
    svg.style.transform = `translate(${(drawn.x - v.x) * v.k}px, ${(drawn.y - v.y) * v.k}px) scale(${v.k / drawn.k})`;
  }
  const minK = () => Math.min(W / WW, H / WH) * 0.95;
  function clamp(p) {
    p.k = Math.min(MAX_K, Math.max(minK(), p.k));
    const mx = Math.max(0, (WW - W / p.k) / 2), my = Math.max(0, (WH - H / p.k) / 2);
    p.x = Math.min(WX + WW / 2 + mx, Math.max(WX + WW / 2 - mx, p.x));
    p.y = Math.min(WY + WH / 2 + my, Math.max(WY + WH / 2 - my, p.y));
    return p;
  }
  function moveTo(target, ms = 650) {
    cancelAnimationFrame(anim);
    const a = { ...v }, b = clamp({ ...target });
    if (ms === 0 || matchMedia('(prefers-reduced-motion:reduce)').matches) { v = b; return draw(); }
    if (b.k < a.k) { v = { ...b }; draw(); v = { ...a }; shift(); } else { draw(); }
    const t0 = performance.now();
    const frame = (now) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms)), e = 1 - (1 - t) ** 3;
      const k = a.k * (b.k / a.k) ** e;
      // Move so that the point which is fixed during the zoom stays fixed.
      const s = Math.abs(b.k - a.k) < 1e-6 ? e : (1 / a.k - 1 / k) / (1 / a.k - 1 / b.k);
      v = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, k };
      if (t < 1) { shift(); anim = requestAnimationFrame(frame); } else { v = b; draw(); }
    };
    anim = requestAnimationFrame(frame);
  }
  function show(box, ms, pad = 0.94) {
    moveTo({ x: box[0] + box[2] / 2, y: box[1] + box[3] / 2, k: Math.min(W / box[2], H / box[3]) * pad }, ms);
  }
  function around(id, factor, minSize) {
    const [x, y, w, h] = byId.get(id).box, s = Math.max(minSize, Math.max(w, h) * factor);
    return [x + w / 2 - s / 2, y + h / 2 - s / 2, s, s];
  }
  function zoomAt(px, py, f) {
    const k = Math.min(MAX_K, Math.max(minK(), v.k * f));
    const ux = v.x + (px - W / 2) / v.k, uy = v.y + (py - H / 2) / v.k;
    v = clamp({ x: ux - (px - W / 2) / k, y: uy - (py - H / 2) / k, k });
  }

  // ---- which country is under a tap ----
  function hit(cx, cy, touch) {
    const r = wrap.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
    const at = (x, y) => document.elementFromPoint(x, y)?.closest?.('#world path')?.dataset.id;
    let best = null, bestD = touch ? 20 : 12;
    for (const id of dots.keys()) {
      const c = byId.get(id);
      if (!isDot(c, v.k)) continue;
      const d = Math.hypot((c.at[0] - v.x) * v.k + W / 2 - px, (c.at[1] - v.y) * v.k + H / 2 - py);
      if (d < bestD) { best = id; bestD = d; }
    }
    const under = document.elementFromPoint(cx, cy);
    const direct = at(cx, cy);
    if (best && (bestD < 9 || !direct)) return best;
    if (direct) return direct;
    if (under?.classList.contains('other')) return 'OTHER';
    for (const rad of [5, 10]) for (let i = 0; i < 8; i++) {
      const id = at(cx + rad * Math.cos(i * Math.PI / 4), cy + rad * Math.sin(i * Math.PI / 4));
      if (id) return id;
    }
    return null;
  }

  // ---- gestures ----
  const ptr = new Map();
  let moved = 0, multi = false;
  const local = (e) => { const r = wrap.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.zoom')) return;
    if (anim) { cancelAnimationFrame(anim); anim = 0; draw(); }
    wrap.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, local(e));
    if (ptr.size === 1) { moved = 0; multi = false; } else multi = true;
  });
  wrap.addEventListener('pointermove', (e) => {
    const old = ptr.get(e.pointerId);
    if (!old) return;
    const now = local(e);
    if (ptr.size === 1) {
      moved += Math.hypot(now.x - old.x, now.y - old.y);
      if (moved > 6) {
        last = null;
        wrap.classList.add('dragging');
        v = clamp({ x: v.x - (now.x - old.x) / v.k, y: v.y - (now.y - old.y) / v.k, k: v.k });
      }
    } else if (ptr.size === 2) {
      last = null;
      const other = [...ptr].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(old.x - other.x, old.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
      const m0 = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 }, m1 = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      v = clamp({ x: v.x - (m1.x - m0.x) / v.k, y: v.y - (m1.y - m0.y) / v.k, k: v.k });
      if (d0 > 0) zoomAt(m1.x, m1.y, d1 / d0);
    }
    ptr.set(e.pointerId, now);
    shift();
  });
  const up = (e) => {
    if (!ptr.delete(e.pointerId) || ptr.size) return;
    wrap.classList.remove('dragging');
    draw();
    if (e.type === 'pointerup' && moved <= 6 && !multi && onTap) {
      const id = hit(e.clientX, e.clientY, e.pointerType !== 'mouse');
      if (id) onTap(id);
    }
  };
  wrap.addEventListener('pointerup', up);
  wrap.addEventListener('pointercancel', up);
  let wheelEnd;
  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelAnimationFrame(anim);
    last = null;
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.005)));
    shift();
    clearTimeout(wheelEnd); wheelEnd = setTimeout(draw, 120);
  }, { passive: false });
  const step = (f) => { last = null; moveTo({ ...v, k: v.k * f }, 220); };
  document.getElementById('zin').addEventListener('click', () => step(1.8));
  document.getElementById('zout').addEventListener('click', () => step(1 / 1.8));
  document.getElementById('zfit').addEventListener('click', () => go(home, 400));

  new ResizeObserver(() => {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h;
    cancelAnimationFrame(anim);
    if (last) show(last.box, first ? 0 : 350, last.pad); else { v = clamp(v); draw(); }
    first = false;
  }).observe(wrap);
  const go = (box, ms, pad) => { last = { box, pad }; show(box, ms, pad); };

  const lonlat = ([x, y]) => [x / 10 - 169, 2.5 * (Math.atan(Math.exp(0.8 * (1100 - y) * Math.PI / 1800)) - Math.PI / 4) * 180 / Math.PI];
  return {
    AREAS,
    setHome(key) { home = AREAS[key]; },
    showHome: (ms) => go(home, ms),
    focus: (id, factor = 3, min = 260, ms) => go(around(id, factor, min), ms, 1),
    // A wide box that contains the country but does not centre on it.
    hintArea(id) {
      const b = around(id, 3.2, 420), off = () => (Math.random() - 0.5) * 0.45 * b[2];
      go([b[0] + off(), b[1] + off(), b[2], b[3]], 600, 1);
    },
    mark(id, cls) { for (const m of [paths, dots]) m.get(id)?.classList.add(cls); const p = paths.get(id); if (p) { world.insertBefore(p, world.querySelector('circle')); } },
    clear() { for (const e of world.querySelectorAll('.hi,.good,.bad,.maybe')) e.classList.remove('hi', 'good', 'bad', 'maybe'); },
    set onTap(f) { onTap = f; document.body.classList.toggle('can-tap', !!f); },
    // Direction (0 = east, clockwise in eighths) and distance between two countries.
    bearing(from, to) {
      const a = byId.get(from).at, b = byId.get(to).at;
      const [lo1, la1] = lonlat(a), [lo2, la2] = lonlat(b), r = Math.PI / 180;
      const q = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
      const dir = (Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) + 8) % 8;
      return { dir, km: 2 * 6371 * Math.asin(Math.sqrt(q)) };
    },
  };
})();
