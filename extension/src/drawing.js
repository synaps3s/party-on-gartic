// The party's drawing: every player's pieces in the order they arrived here. A line being drawn
// (live) is kept apart until its pen lifts, then it joins the drawing on top. Gartic sends a
// line's points once a second: in between, the line is drawn on to where that player's cursor
// is (cursors.js), and the real points take over as they come. Each player's "clear" and undo
// touch only their own pieces, as on their own sheet in Gartic.

(() => {
  const P = window.PartyOnGartic;
  const CLEAR = 12, NOTE = 10;

  let pieces = [];        // { a, v } in arrival order
  const live = new Map(); // a:id -> { a, v }
  const trails = new Map(); // a -> [[x, y], ...] cursor points (0..1) since that player's last points
  const TRAIL_TOOLS = [1, 2]; // pen and eraser: [tool, id, look, x, y, x, y, ...]
  let changed = 'all';    // 'all' | number of pieces already drawn | null

  const key = (a, id) => a + ':' + id;
  const tell = () => P.emit('drawing');

  // what shows: each player's pieces after their last clear, without notes
  function visible(list) {
    const lastClear = new Map();
    list.forEach((p, i) => { if (p.v[0] === CLEAR) lastClear.set(p.a, i); });
    return list.filter((p, i) => p.v[0] !== CLEAR && p.v[0] !== NOTE && !(lastClear.has(p.a) && i < lastClear.get(p.a)));
  }

  P.drawing = {
    reset(list = []) {
      pieces = list.map((p) => ({ a: p.a, v: p.v }));
      live.clear();
      trails.clear();
      changed = 'all';
      tell();
    },
    add(a, kind, v) {
      const k = key(a, v[1]);
      trails.delete(a);
      if (kind === 'live') { live.set(k, { a, v }); tell(); return; }
      live.delete(k);
      const at = pieces.findIndex((p) => p.a === a && p.v[1] === v[1]);
      if (at >= 0) { pieces.splice(at, 1); changed = 'all'; }
      pieces.push({ a, v });
      if (v[0] === CLEAR) changed = 'all';
      else if (changed === null) changed = pieces.length - 1;
      tell();
    },
    undo(a, id) {
      live.delete(key(a, id));
      trails.delete(a);
      const before = pieces.length;
      pieces = pieces.filter((p) => !(p.a === a && p.v[1] === id));
      if (pieces.length !== before) changed = 'all';
      tell();
    },
    removeAuthor(a) {
      for (const k of [...live.keys()]) if (k.startsWith(a + ':')) live.delete(k);
      trails.delete(a);
      pieces = pieces.filter((p) => p.a !== a);
      changed = 'all';
      tell();
    },
    // for the view: what to draw since last time ('all', or the pieces to add on top)
    take() {
      const c = changed;
      changed = null;
      if (c === 'all') return { all: true, pieces: visible(pieces).map((p) => p.v) };
      if (c === null) return { all: false, pieces: [] };
      return { all: false, pieces: pieces.slice(c).filter((p) => p.v[0] !== NOTE).map((p) => p.v) };
    },
    redrawAll() { changed = 'all'; },
    // the lines being drawn, each carried on to its player's cursor (w, h: the canvas)
    live(w, h) {
      const out = [];
      const mine = new Map();
      for (const p of live.values()) mine.set(p.a, (mine.get(p.a) || 0) + 1);
      for (const p of live.values()) {
        const t = trails.get(p.a);
        // one line at a time only: with several (Ps On Gartic's symmetry) it's not known which
        if (!t || !t.length || mine.get(p.a) !== 1 || !TRAIL_TOOLS.includes(p.v[0]) || p.v.length < 5) { out.push(p.v); continue; }
        // points after the first are steps from the one before (render.js trace)
        const v = p.v.slice();
        let lx = v[3], ly = v[4];
        for (let i = 5; i + 1 < v.length; i += 2) { lx += v[i]; ly += v[i + 1]; }
        for (const [fx, fy] of t) {
          const x = Math.round(fx * w), y = Math.round(fy * h);
          if (x === lx && y === ly) continue;
          v.push(x - lx, y - ly);
          lx = x; ly = y;
        }
        out.push(v);
      }
      return out;
    },
    // where a player's pen is now, and that it lifted
    trail(a, x, y) {
      let has = false;
      for (const p of live.values()) if (p.a === a) { has = true; break; }
      if (!has) return;
      const t = trails.get(a) || [];
      t.push([x, y]);
      if (t.length > 400) t.shift();
      trails.set(a, t);
      tell();
    },
    trailEnd(a) { if (trails.delete(a)) tell(); },
    // the drawing as it shows, in arrival order
    all: () => visible(pieces).map((p) => p.v),
    count: () => pieces.length,
  };
})();
