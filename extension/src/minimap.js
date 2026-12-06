// While Gartic's zoom is on (its + and - keys, Cmd or Ctrl with the wheel, Ps On Gartic's buttons),
// a map of the whole paper in the bottom right corner of its frame: the party's drawing, the part on
// screen, and dots where the others are drawing. Pressing or dragging on it moves the view there.
// Gartic's zoom (pages/draw): .drawing gets "translate(-x px,-y px) scale(z)" from its top left
// corner. Its own pan and zoom start from x and y kept in a ref of its component (useRef([0, 0]),
// right after the pointer's), so moving the view sets that ref too.

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const { el } = P.ui;
  const GONE = 1500;   // ms without news and a dot goes
  const REDRAW = 200;  // ms between two copies of the drawing

  const T = { title: 'Press or drag to move the view' };

  let box = null, thumb = null, view = null, level = null;
  let raf = 0, drawnAt = 0, dragging = false;
  const others = new Map(); // a -> { x, y, at, dot }
  const refs = new WeakMap(); // .drawing -> Gartic's ref with x and y

  const clamp = (v) => Math.min(1, Math.max(0, v));

  function state() {
    const c = G.container();
    const main = G.canvas();
    const d = c && c.closest('.drawing');
    if (!d || !main || !main.offsetWidth || !main.offsetHeight) return null;
    const m = /translate\((-?[\d.e-]+)px,\s*(-?[\d.e-]+)px\)\s*scale\(([\d.e-]+)\)/.exec(d.style.transform || '');
    return {
      d, main,
      z: m ? +m[3] : 1, x: m ? -m[1] : 0, y: m ? -m[2] : 0,
      // the paper inside .drawing, before the zoom
      px: c.offsetLeft + main.offsetLeft, py: c.offsetTop + main.offsetTop, pw: main.offsetWidth, ph: main.offsetHeight,
    };
  }
  function here() {
    if (!S.party || !S.me || G.screen() !== 'draw') return null;
    const st = state();
    return st && st.z > 1.001 ? st : null;
  }

  function panRef(st) {
    const known = refs.get(st.d);
    if (known && Math.abs(known.current[0] - st.x) < 0.5 && Math.abs(known.current[1] - st.y) < 0.5) return known;
    const key = Object.keys(st.d).find((k) => k.startsWith('__reactFiber$'));
    let found = null;
    for (let f = key && st.d[key], i = 0; f && i < 6 && !found; f = f.return, i++) {
      for (let h = f.memoizedState, n = 0; h && typeof h === 'object' && 'next' in h && n < 80; h = h.next, n++) {
        const r = h.memoizedState;
        if (r && typeof r === 'object' && Object.keys(r).length === 1 && Array.isArray(r.current) && r.current.length === 2
          && Math.abs(r.current[0] - st.x) < 0.5 && Math.abs(r.current[1] - st.y) < 0.5) found = r; // the last one: the pointer's comes first
      }
    }
    if (found) refs.set(st.d, found);
    return found;
  }

  // the view centred on a point of the paper (fractions), within Gartic's own limits (pages/draw R())
  function moveTo(st, fx, fy) {
    const ref = panRef(st);
    if (!ref) { P.warn('Could not find Gartic\'s view to move it'); return; }
    let x = (st.px + fx * st.pw) * st.z - st.d.offsetWidth / 2;
    let y = (st.py + fy * st.ph) * st.z - st.d.offsetHeight / 2;
    x = Math.min(Math.max(x, 0), st.pw * st.z - st.pw);
    y = Math.min(Math.max(y, 0), st.ph * st.z - st.ph);
    ref.current[0] = x;
    ref.current[1] = y;
    st.d.style.transform = 'translate(' + -x + 'px,' + -y + 'px) scale(' + st.z + ')';
  }

  function go(e) {
    const st = here();
    if (!st) return;
    const r = thumb.getBoundingClientRect();
    moveTo(st, clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
    paint(state());
  }

  function build() {
    thumb = el('canvas');
    view = el('div', { class: 'view' });
    level = el('div', { class: 'level' });
    box = el('div', { class: 'ui map', title: T.title }, thumb, view, level);
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      box.setPointerCapture(e.pointerId);
      dragging = true;
      go(e);
    });
    box.addEventListener('pointermove', (e) => { if (dragging) { e.preventDefault(); go(e); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(t, () => { dragging = false; });
  }

  function set(s, k, v) { if (s[k] !== v) s[k] = v; }

  function paint(st) {
    if (!st) return;
    if (!box) build();
    if (!box.isConnected) P.ui.mount().append(box);

    const r = (st.d.parentElement || st.d).getBoundingClientRect();
    const w = Math.round(Math.min(240, Math.max(140, r.width * 0.22)));
    const h = Math.round(w * st.ph / st.pw);
    const s = box.style;
    set(s, 'width', w + 'px');
    set(s, 'height', h + 'px');
    set(s, 'left', Math.round(r.right - w - 12) + 'px');
    set(s, 'top', Math.round(r.bottom - h - 16) + 'px');

    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(1, Math.round((w - 6) * dpr)), ch = Math.max(1, Math.round((h - 6) * dpr));
    if (thumb.width !== cw || thumb.height !== ch) { thumb.width = cw; thumb.height = ch; drawnAt = 0; }
    const now = performance.now();
    if (now - drawnAt > REDRAW) {
      drawnAt = now;
      const ctx = thumb.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(P.canvas.layer() || st.main, 0, 0, cw, ch);
    }

    const vx = clamp((st.x / st.z - st.px) / st.pw), vy = clamp((st.y / st.z - st.py) / st.ph);
    const vr = clamp(((st.x + st.d.offsetWidth) / st.z - st.px) / st.pw), vb = clamp(((st.y + st.d.offsetHeight) / st.z - st.py) / st.ph);
    const v = view.style;
    set(v, 'left', (vx * 100).toFixed(2) + '%');
    set(v, 'top', (vy * 100).toFixed(2) + '%');
    set(v, 'width', ((vr - vx) * 100).toFixed(2) + '%');
    set(v, 'height', ((vb - vy) * 100).toFixed(2) + '%');
    const pct = Math.round(st.z * 100) + '%';
    if (level.textContent !== pct) level.textContent = pct;

    for (const [a, o] of others) {
      if (now - o.at > GONE || S.blocked.includes(a)) { drop(a); continue; }
      if (!o.dot) {
        o.dot = el('div', { class: 'dot' });
        o.dot.style.setProperty('--c', P.cursors.colour(a));
        box.append(o.dot);
      }
      set(o.dot.style, 'left', (o.x * 100).toFixed(2) + '%');
      set(o.dot.style, 'top', (o.y * 100).toFixed(2) + '%');
    }
  }

  function drop(a) {
    const o = others.get(a);
    if (o && o.dot) o.dot.remove();
    others.delete(a);
  }

  function hide() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    dragging = false;
    if (box && box.isConnected) box.remove();
  }

  function frame() {
    raf = 0;
    const st = here();
    if (!st) { hide(); return; }
    paint(st);
    raf = requestAnimationFrame(P.safe(frame));
  }

  P.on('cursors', (list) => {
    const now = performance.now();
    for (const c of list) {
      if (!c || typeof c.a !== 'string' || (S.me && c.a === S.me.a)) continue;
      if (c.up || typeof c.x !== 'number' || typeof c.y !== 'number') drop(c.a);
      else { const o = others.get(c.a) || {}; others.set(c.a, Object.assign(o, { x: c.x, y: c.y, at: now })); }
    }
  });

  function tick() {
    if (!here()) { hide(); return; }
    if (!raf) raf = requestAnimationFrame(P.safe(frame));
  }

  P.minimap = { start() { setInterval(P.safe(tick), 250); }, box: () => box };
})();
