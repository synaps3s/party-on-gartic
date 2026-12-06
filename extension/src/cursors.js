// While someone draws, the others see where: a dot in that player's colour with their name, over
// the paper (it moves and turns with it). Positions go to the server a few times a second while
// the pen is down, as fractions of the paper; the server sends everyone's together.

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const EVERY = 80;   // ms between two positions sent
  const GONE = 1500;  // ms without news and the cursor goes
  const COLOURS = ['#e5484d', '#3e7bfa', '#2fa36b', '#f08c1a', '#8e4ec6', '#0ea5a5', '#d6409f', '#5b5bd6', '#c2410c', '#0f9d58', '#b4237a', '#2563eb'];

  const colour = (a) => {
    let h = 7;
    for (const ch of String(a)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return COLOURS[h % COLOURS.length];
  };
  const active = () => S.party && !S.solo && S.me && P.net.open() && G.screen() === 'draw' && !S.blocked.includes(S.me.a);

  // ----- mine -----

  // where the pointer is on the paper, 0..1 each way (Ps On Gartic can turn the paper: its own
  // maths give the point on the straight one)
  function paperPoint(e) {
    const main = G.canvas();
    if (!main) return null;
    const ps = window.PsOnGartic;
    let x = e.clientX, y = e.clientY, r;
    if (ps && ps.rotate && ps.rotate.on && ps.rotate.on()) {
      [x, y] = ps.rotate.toLayout(x, y);
      r = ps.rotate.layoutRect(main);
    } else r = main.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return [(x - r.left) / r.width, (y - r.top) / r.height];
  }
  const onPaper = (p) => p && p[0] >= 0 && p[1] >= 0 && p[0] <= 1 && p[1] <= 1;

  let down = false, last = 0, pending = null, timer = 0;
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!pending) return;
    last = performance.now();
    P.net.send({ type: 'cursor', x: +pending[0].toFixed(4), y: +pending[1].toFixed(4) });
    pending = null;
  }
  function push(p) {
    pending = p;
    const wait = EVERY - (performance.now() - last);
    if (wait <= 0) flush();
    else if (!timer) timer = setTimeout(flush, wait);
  }
  function lift() {
    if (!down) return;
    down = false;
    flush();
    P.net.send({ type: 'cursor', up: 1 });
  }

  // real input only: what other extensions replay to Gartic is the same stroke again
  window.addEventListener('pointerdown', (e) => {
    if (!e.isTrusted || !active() || (e.target && e.target.tagName === 'PARTY-ON-GARTIC')) return; // our map over the paper
    const p = paperPoint(e);
    if (!onPaper(p)) return;
    down = true;
    push(p);
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!down || !e.isTrusted) return;
    if (!active()) { lift(); return; }
    const p = paperPoint(e);
    if (p) push(p);
  }, true);
  for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (e.isTrusted) lift(); }, true);
  window.addEventListener('blur', lift);

  // ----- the others' -----

  const CSS = `
    :host { all: initial; }
    .c { position: absolute; width: 0; height: 0; transition: opacity 200ms; }
    .c.gone { opacity: 0; }
    .dot { position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%;
      background: var(--c); box-shadow: 0 0 0 2px #fff, 0 1px 4px rgba(0,0,0,.35); }
    .name { position: absolute; left: 9px; top: 7px; padding: 2px 7px 3px; border-radius: 9px; white-space: nowrap;
      background: var(--c); color: #fff; font: 700 12px/1.2 "Bold", system-ui, sans-serif; letter-spacing: .2px;
      box-shadow: 0 1px 4px rgba(0,0,0,.3); max-width: 160px; overflow: hidden; text-overflow: ellipsis; }
  `;

  let host = null, root = null;
  const shown = new Map(); // a -> { el, at }

  function attach() {
    const box = G.container();
    const main = G.canvas();
    if (!box || !main) return false;
    if (!host) {
      host = document.createElement('party-cursors');
      host.style.cssText = 'position:absolute;display:block;pointer-events:none;overflow:visible;z-index:5;margin:0;padding:0';
      root = host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = CSS;
      root.append(style);
    }
    // last in the box: over the lines and Gartic's own cursor
    if (host.parentNode !== box || box.lastChild !== host) box.append(host);
    P.canvas.over(host, main);
    return true;
  }
  function clear() {
    for (const s of shown.values()) s.el.remove();
    shown.clear();
    if (host && host.parentNode) host.remove();
  }

  const nickOf = (a) => { const m = S.members.find((x) => x.a === a); return m ? m.nick : ''; };

  function show(c) {
    let s = shown.get(c.a);
    if (!s) {
      const el = document.createElement('div');
      el.className = 'c';
      el.style.setProperty('--c', colour(c.a));
      const dot = document.createElement('div');
      dot.className = 'dot';
      const name = document.createElement('div');
      name.className = 'name';
      el.append(dot, name);
      root.append(el);
      s = { el, name, at: 0 };
      shown.set(c.a, s);
    }
    const nick = nickOf(c.a) || '?';
    if (s.name.textContent !== nick) s.name.textContent = nick;
    s.el.style.left = (c.x * 100) + '%';
    s.el.style.top = (c.y * 100) + '%';
    s.el.classList.remove('gone');
    s.at = performance.now();
  }
  function hide(a) {
    const s = shown.get(a);
    if (!s) return;
    shown.delete(a);
    s.el.classList.add('gone');
    setTimeout(() => s.el.remove(), 250);
  }

  P.on('cursors', (list) => {
    if (!active() || !attach()) return;
    for (const c of list) {
      if (!c || typeof c.a !== 'string' || (S.me && c.a === S.me.a)) continue;
      if (c.up || typeof c.x !== 'number' || typeof c.y !== 'number') { hide(c.a); P.drawing.trailEnd(c.a); }
      else { show(c); P.drawing.trail(c.a, c.x, c.y); }
    }
  });

  function tick() {
    if (!active()) { lift(); clear(); return; }
    if (shown.size) attach();
    const now = performance.now();
    for (const [a, s] of shown) if (now - s.at > GONE || S.blocked.includes(a)) hide(a);
  }

  P.cursors = { start() { setInterval(P.safe(tick), 300); }, colour };
})();
