// Gartic's connection: our own lines as they go out, the moments of the game as they come in, and
// the album pages, which Gartic gets with the party drawing.
// 42[2,7,{t,d,v}]: d 1 starts a piece (or adds a whole one: shapes, fills, redo), d 3 is a line's
// points so far (every second while drawing, and once more when the pen lifts), d 2 undoes piece v.

(() => {
  const P = window.PartyOnGartic;
  const isGartic = (ws) => { try { return /garticphone\.com/.test(ws.url); } catch (_) { return false; } };
  const LINES = [1, 2, 10]; // pen, eraser, note: the tools that send their points while drawing

  // the pen is down between pointerdown and pointerup; Gartic sends the last d 3 on mouseup,
  // after these capture listeners have run
  let down = false;
  for (const t of ['pointerdown', 'mousedown', 'touchstart']) window.addEventListener(t, () => { down = true; }, true);
  for (const t of ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel']) window.addEventListener(t, () => { down = false; }, true);
  window.addEventListener('blur', () => { down = false; });

  // A line still being drawn stays open until its last points go out. Another extension can hold
  // messages back (Ps On Gartic queues them under Gartic's limit): the last points of a line may
  // then leave with the pen already down for the next one. So a line is also finished when
  // another piece starts, or when nothing new of it has come for a while.
  const SETTLE_MS = 1500;
  const open = new Map(); // piece id -> { v, t, timer }
  function close(id) {
    const o = open.get(id);
    if (o) { clearTimeout(o.timer); open.delete(id); }
    return o;
  }
  function settle(id) {
    const o = close(id);
    if (o) P.emit('own', { kind: 'final', v: o.v, t: o.t });
  }

  function own(d) {
    const m = JSON.parse(d.slice(2))[2];
    if (!m || typeof m !== 'object') return;
    if (m.d === 2) { close(+m.v); P.emit('own', { kind: 'undo', id: +m.v, t: m.t }); return; }
    if (!Array.isArray(m.v) || typeof m.v[0] !== 'number') return;
    const id = m.v[1];
    for (const k of [...open.keys()]) if (k !== id) settle(k);
    if (LINES.includes(m.v[0]) && down) {
      close(id);
      open.set(id, { v: m.v, t: m.t, timer: setTimeout(() => settle(id), SETTLE_MS) });
      P.emit('own', { kind: 'live', v: m.v, t: m.t });
      return;
    }
    close(id);
    P.emit('own', { kind: 'final', v: m.v, t: m.t });
  }

  function heard(e) {
    const d = e.data;
    if (typeof d !== 'string' || !d.startsWith('42[2,')) return;
    if (/^42\[2,5[,\]]/.test(d)) P.emit('game');
    else if (d.startsWith('42[2,11,')) { try { P.emit('turn', JSON.parse(d.slice(2))[2]); } catch (_) {} }
    else if (/^42\[2,24[,\]]/.test(d)) P.emit('album');
    else if (/^42\[2,20[,\]]/.test(d)) P.emit('lobby');
  }

  const listening = new WeakSet();
  function listen(ws) {
    if (listening.has(ws)) return;
    listening.add(ws);
    ws.addEventListener('message', heard);
  }

  // Gartic reads its messages through onmessage (engine.io): the album's can be changed or held
  // back there for Gartic alone, other extensions listening with addEventListener get them as sent
  const onmessage = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage');
  let reader = null; // Gartic's own, on its latest connection: { ws, fn }
  function filter(ws) {
    let fn = null;
    Object.defineProperty(ws, 'onmessage', {
      configurable: true,
      get: () => fn,
      set(f) {
        fn = f;
        if (typeof f === 'function') reader = { ws, fn: f };
        onmessage.set.call(ws, typeof f !== 'function' ? f : function (e) {
          let d = e.data;
          if (typeof d === 'string' && d.startsWith('42[2,')) {
            try { d = P.album.incoming(d); } catch (err) { P.warn('Could not put the party drawing in the album', err); d = e.data; }
            if (d === null) return undefined;
          }
          const out = f.call(this, d === e.data ? e : new MessageEvent('message', { data: d, origin: e.origin, lastEventId: e.lastEventId }));
          if (typeof d === 'string' && d.startsWith('42[2,')) P.emit('delivered', d);
          return out;
        });
      },
    });
  }

  try {
    window.WebSocket = new Proxy(window.WebSocket, {
      construct(target, args, newTarget) {
        const ws = Reflect.construct(target, args, newTarget);
        try { if (/garticphone\.com/.test(String(args[0]))) { listen(ws); filter(ws); } } catch (_) {}
        return ws;
      },
    });
  } catch (e) { P.warn('Cannot watch Gartic\'s connection', e); }

  // a message to Gartic as if its server had sent it (latecomers' books at the end of the album);
  // hold: a look at what Gartic sends, true keeps it here, a string goes instead
  const holds = [];
  P.socket = {
    give(d) {
      if (!reader || reader.ws.readyState !== 1) return false;
      reader.fn.call(reader.ws, new MessageEvent('message', { data: d }));
      return true;
    },
    hold(fn) { holds.push(fn); },
  };

  const send = WebSocket.prototype.send;
  WebSocket.prototype.send = function (d) {
    if (typeof d === 'string' && isGartic(this)) {
      listen(this);
      if (d.startsWith('42[2,')) {
        for (const fn of holds) {
          let r = false;
          try { r = fn(d); } catch (e) { P.warn(e); }
          if (r === true) return undefined;
          if (typeof r === 'string') d = r;
        }
      }
      if (d.startsWith('42[2,7,')) { try { own(d); } catch (e) { P.warn('Could not read a line', e); } }
      else if (d.startsWith('42[2,15,')) P.emit('done', d === '42[2,15,true]');
    }
    return send.call(this, d);
  };
})();
