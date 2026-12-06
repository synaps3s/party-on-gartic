// On the drawing screen: the party's drawing in place of Gartic's own canvas (hidden, still there),
// under the canvas Gartic draws the line in progress on. Gartic's bucket and dropper look at
// its own canvas only: while they're being used they're shown the party's drawing instead.

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const { el, icon } = P.ui;

  const T = {
    drawing: (n) => 'Party: ' + n + ' drawing together',
    solo: (x) => 'Party: you draw alone, ' + x + ' is on',
    short: (n) => 'Party: ' + n,
    shortSolo: 'Party: alone',
    shortOffline: 'Party: offline',
    offline: 'Party: reconnecting...',
    you: 'you',
    host: 'host',
    alone: 'alone',
    remove: 'Remove lines',
  };

  // Our canvas sits in a shadow root: Gartic's and other extensions' code looking for the
  // canvases in drawingContainer (Ps On Gartic does) keeps finding only Gartic's
  let host = null;     // <party-paper> in Gartic's drawingContainer
  let layer = null;    // our canvas, inside it
  let settled = null;  // the finished pieces, drawn once
  let hidden = null;   // Gartic's canvas we hid
  let raf = 0;

  // an element of ours exactly over Gartic's canvas (it moves and turns with the paper)
  function over(el, main) {
    const s = el.style;
    const w = main.offsetWidth + 'px', h = main.offsetHeight + 'px', x = main.offsetLeft + 'px', y = main.offsetTop + 'px';
    if (s.width !== w) s.width = w;
    if (s.height !== h) s.height = h;
    if (s.left !== x) s.left = x;
    if (s.top !== y) s.top = y;
  }

  function attach() {
    const box = G.container();
    const main = G.canvas();
    if (!box || !main) return false;
    if (!host) {
      host = document.createElement('party-paper');
      host.style.cssText = 'position:absolute;display:block;pointer-events:none;margin:0;padding:0';
      layer = document.createElement('canvas');
      layer.className = 'party-layer';
      layer.style.cssText = 'display:block;width:100%;height:100%';
      host.attachShadow({ mode: 'open' }).append(layer);
    }
    // first in the box: under the line in progress and the cursor
    if (host.parentNode !== box || box.firstChild !== host) { box.prepend(host); P.drawing.redrawAll(); }
    if (layer.width !== main.width || layer.height !== main.height) {
      layer.width = main.width;
      layer.height = main.height;
      settled = null;
    }
    over(host, main);
    if (hidden !== main) { restore(); hidden = main; }
    if (main.style.opacity !== '0') main.style.opacity = '0';
    return true;
  }

  function restore() {
    if (hidden) hidden.style.opacity = '';
    hidden = null;
  }
  function detach() {
    restore();
    if (host && host.parentNode) host.remove();
  }

  function paint() {
    raf = 0;
    if (!layer || !layer.isConnected) return;
    const w = layer.width, h = layer.height;
    if (!settled || settled.width !== w || settled.height !== h) {
      settled = document.createElement('canvas');
      settled.width = w;
      settled.height = h;
      P.drawing.redrawAll();
    }
    const sctx = settled.getContext('2d');
    const t = P.drawing.take();
    if (t.all) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalAlpha = 1;
      sctx.globalCompositeOperation = 'source-over';
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, w, h);
    }
    if (t.pieces.length) P.render.draw(sctx, t.pieces, 1, { width: w });
    const ctx = layer.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(settled, 0, 0);
    const live = P.drawing.live(w, h);
    if (live.length) P.render.draw(ctx, live, 1, { width: w });
  }
  const schedule = () => { if (!raf && layer && layer.isConnected) raf = requestAnimationFrame(paint); };
  P.on('drawing', schedule);

  // Gartic's bucket and dropper copy its canvas into a new one on the press (pages/draw: k(),
  // drawImage(canvas, 0, 0, w, h)) and read that copy, and so does Ps On Gartic's bucket
  // (features/fill.js, Gartic's bucket still the tool picked): they get ours instead
  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (src) {
    if (hidden && src === hidden && arguments.length === 5 && layer && layer.isConnected
      && this.canvas !== layer && this.canvas !== settled && ['fil', 'dropper'].includes(G.selectedTool())) {
      const args = [...arguments];
      args[0] = layer;
      return drawImage.apply(this, args);
    }
    return drawImage.apply(this, arguments);
  };

  // who's drawing, top left; the host can take someone's lines off
  let pill = null, open = false, shownKey = '';
  function updatePill(on) {
    if (!on) { if (pill) pill.remove(); pill = null; shownKey = ''; return; }
    const offline = !P.net.open();
    const list = S.members;
    const drawers = P.party.others().length;
    const below = !!window.PsOnGartic;
    const key = [below, offline, S.solo, open, S.me && S.me.host, S.blocked.join(','), list.map((m) => m.a + m.nick + m.host + m.solo).join('|')].join('/');
    if (key === shownKey && pill) return;
    shownKey = key;
    if (pill) pill.remove();
    const label = below ? (S.solo ? T.shortSolo : offline ? T.shortOffline : T.short(drawers))
      : S.solo ? T.solo(S.solo) : offline ? T.offline : T.drawing(drawers);
    const head = el('button', { onclick: () => { open = !open; shownKey = ''; } },
      icon(S.solo ? 'warn' : offline ? 'offline' : 'users'), el('span', {}, label), icon('chevron'));
    pill = el('div', { class: 'ui pill' + (below ? ' below' : '') + (S.solo ? ' solo' : offline ? ' offline' : '') }, head);
    if (open && !S.solo) {
      const ul = el('ul');
      for (const m of list) {
        const mine = S.me && m.a === S.me.a;
        const off = S.blocked.includes(m.a);
        const notes = [mine ? T.you : null, m.host ? T.host : null, m.solo ? T.alone + (typeof m.solo === 'string' ? ' (' + m.solo + ')' : '') : null].filter(Boolean).join(', ');
        const li = el('li', { class: off ? 'off' : '' }, el('span', {}, m.nick || '?'), notes ? el('em', {}, notes) : null);
        if (S.me && S.me.host && !mine && !off) {
          li.append(el('button', { title: T.remove, onclick: () => P.party.remove(m.a) }, icon('erase'), T.remove));
        }
        ul.append(li);
      }
      pill.append(ul);
    }
    P.ui.mount().append(pill);
  }
  P.on('party', () => { shownKey = ''; });

  function tick() {
    const here = S.party && S.me && G.screen() === 'draw';
    updatePill(here);
    if (here && !S.solo && attach()) schedule();
    else detach();
  }

  P.canvas = { start() { setInterval(P.safe(tick), 250); }, over, layer: () => (layer && layer.isConnected ? layer : null) };
})();
