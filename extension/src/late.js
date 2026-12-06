// Latecomers, for the host of a Masterpiece. Gartic leaves whoever comes after the start waiting
// for the next game. Here the host's link (on the Party server) takes them instead to a room of
// their own, which a bot of the host's extension opens and runs in the background, with no tab:
// a connection to Gartic's game server, like the one Gartic's page opens. The bot draws a line,
// starts the game, presses Done when the host does, runs its room's album and brings the drawings
// back, and they go at the end of the host's album. Nobody else needs the extension.
// Gartic's side of it, seen live:
//   GET /api/server?language=xx -> "https://sNN.garticphone.com" (a new room's server)
//   wss://sNN.garticphone.com/socket.io/?EIO=4&transport=websocket: "0{..}" -> "40", "40{..}" ->
//   42[1,uid,nick,avatar,lang,0,code or null,null,null] -> 42[1,{user,users,code,...}]; "2" -> "3"
//   one uid is one player: a second connection with it takes the first one's place (error 7)
//   owner: 42[2,26,20] Masterpiece, 42[2,5] start; 42[2,2,user] someone came in
//   42[2,11,{turnNum}] drawing; 42[2,7,{t,d,v}] a line; 42[2,15,true] Done
//   Masterpiece is "host's decision": the owner's Done starts a clock (42[2,25]) and about 38 s
//   later the turn ends for everyone (42[2,24], the album); the owner then sends
//   42[2,23,{exhibition,..}], everyone gets each book (42[2,12,..]) and its pages (42[2,9,..]),
//   and the owner goes on to the next one (42[2,16,bookNum])

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const { el, icon } = P.ui;
  const MASTERPIECE = 20;
  const WAIT_MS = 10000;     // after the first latecomer comes in, for the others coming with them
  const NEXT_MS = 4000;      // a book of the bot's album stays this long once shown
  const BOOK_MS = 6500;      // a latecomer's book in the host's album
  const MOST_ROOMS = 20;     // per game
  const KEY = 'partyOnGartic.late';

  const T = {
    title: 'Latecomers',
    on: 'On', off: 'Off',
    copy: 'Copy', copied: 'Copied',
    offline: 'Party server offline',
    lobby: 'Share this link: until the game starts it brings people here',
    opening: 'Opening a room for latecomers...',
    ready: 'Room ready for latecomers',
    rooms: (r, n) => (r === 1 ? '1 room' : r + ' rooms') + ', ' + (n === 1 ? '1 latecomer' : n + ' latecomers'),
    closing: (n) => (n === 1 ? '1 latecomer' : n + ' latecomers') + ' finishing their drawing',
    collecting: 'Getting the latecomers\' drawings...',
    waiting: 'The latecomers\' drawings come at the end of the album',
    added: (n) => (n === 1 ? '1 drawing' : n + ' drawings') + ' of latecomers at the end of the album',
    none: 'No latecomers this game',
  };

  // ----- the host's link -----

  const rand = (n, abc) => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => abc[x % abc.length]).join(''); };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) {}
  function fresh() {
    saved.id = rand(8, 'abcdefghijkmnpqrstuvwxyz23456789');
    saved.secret = rand(32, '0123456789abcdef');
  }
  if (!saved.id || !saved.secret) fresh();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (_) {} };
  keep();

  const lang = () => { const l = location.pathname.split('/')[1] || ''; return /^[a-z]{2}(-[a-z]{2})?$/i.test(l) ? l.toLowerCase() : 'en'; };
  function linkUrl() {
    const u = P.net.url();
    if (!u) return '';
    return u.replace(/^ws/i, 'http').replace(/\/+$/, '') + '/' + saved.id;
  }

  // ----- bots -----

  // a WebSocket from a frame of our own: Gartic's page has its own patched (by us and by other
  // extensions, to watch or pace Gartic's lines), and a bot's line isn't the host's
  let frame = null;
  function NativeSocket() {
    if (!frame || !frame.isConnected) {
      frame = document.createElement('iframe');
      frame.style.cssText = 'display:none';
      frame.setAttribute('aria-hidden', 'true');
      document.documentElement.append(frame);
    }
    return frame.contentWindow.WebSocket;
  }

  function line() {
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    let x = 380 + Math.random() * 760, y = 260 + Math.random() * 330, a = Math.random() * Math.PI * 2;
    let px = Math.round(x), py = Math.round(y);
    const head = [1, 1, ['#000000', 6, 10], px, py];
    const pts = [];
    for (let i = 0, n = 24 + Math.floor(Math.random() * 16); i < n; i++) {
      a += (Math.random() - 0.5) * 0.5;
      x = clamp(x + Math.cos(a) * 12, 20, 1496);
      y = clamp(y + Math.sin(a) * 12, 20, 828);
      const rx = Math.round(x), ry = Math.round(y);
      pts.push(rx - px, ry - py);
      px = rx; py = ry;
    }
    return { head, full: head.concat(pts) };
  }

  function Bot(server, code, nick, avatar, lng, on) {
    const b = { code: code || '', me: null, owner: false, users: new Map(), turn: 0, closed: false, books: [], book: null, finished: false };
    const ws = new (NativeSocket())(server.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/socket.io/?EIO=4&transport=websocket');
    const uid = crypto.randomUUID();
    const emit = (...a) => { if (ws.readyState === 1) ws.send('42' + JSON.stringify(a)); };
    let nextTimer = 0, endTimer = 0;
    const players = () => [...b.users.values()].filter((u) => !u.viewer);

    function page(item) {
      if (!b.book) return;
      if (!item || (!item.type && !item.load)) {
        b.book.ended = true;
        if (b.owner) after();
        return;
      }
      if (item.load || !item.type) b.book.items.push(item);
      else b.book.items[b.book.items.length - 1] = item;
    }
    // the owner goes on to the next book, or the album is over
    function after() {
      clearTimeout(nextTimer);
      const n = b.book.num;
      nextTimer = setTimeout(() => {
        if (!b.book || b.book.num !== n) return;
        if (n < players().length - 1) {
          emit(2, 16, n);
          endTimer = setTimeout(finish, 8000); // no next book came: that was the last
        } else finish();
      }, NEXT_MS);
    }
    function finish() {
      if (b.finished) return;
      b.finished = true;
      clearTimeout(nextTimer);
      clearTimeout(endTimer);
      on('finished');
      setTimeout(() => b.close(), 10000);
    }

    ws.onmessage = (e) => {
      const d = e.data;
      if (typeof d !== 'string') return;
      if (d === '2') { ws.send('3'); return; }
      if (d.startsWith('0{')) { ws.send('40'); return; }
      if (d.startsWith('40')) { emit(1, uid, nick, avatar, lng, 0, code || null, null, null); return; }
      if (!d.startsWith('42')) return;
      let m;
      try { m = JSON.parse(d.slice(2)); } catch (_) { return; }
      if (m[0] === 1) {
        const st = m[1] || {};
        if (st.error || !st.user) { P.warn('Gartic did not take a latecomers\' room', st.error); b.close(); return; }
        b.me = st.user.id;
        b.owner = !!st.user.owner;
        b.code = st.code || b.code;
        for (const u of st.users || []) b.users.set(u.id, u);
        if (b.owner) emit(2, 26, MASTERPIECE);
        on('open');
        return;
      }
      if (m[0] !== 2) return;
      const ev = m[1], a = m[2];
      if (a && typeof a === 'object' && a.userLeft != null) { b.users.delete(a.userLeft); on('people'); }
      if (ev === 2 && a && a.id != null) { b.users.set(a.id, a); on('people'); }
      else if (ev === 11) {
        b.turn = a && a.turnNum || 0;
        on('turn');
        setTimeout(() => {
          const l = line();
          emit(2, 7, { t: b.turn, d: 1, v: l.head });
          setTimeout(() => emit(2, 7, { t: b.turn, d: 3, v: l.full }), 700);
        }, 2000 + Math.random() * 3000);
      } else if (ev === 24) {
        on('album');
        if (b.owner) setTimeout(() => emit(2, 23, { exhibition: 1, narration: 0, orientation: 1 }), 1500);
      } else if (ev === 12 && a) {
        clearTimeout(endTimer);
        b.book = { num: a.bookNum, author: a.bookAuthor, items: [], ended: false };
        if (a.bookAuthor && a.bookAuthor.id !== b.me) b.books.push(b.book);
      } else if (ev === 9) page(a);
    };
    ws.onclose = () => { if (!b.closed) { b.closed = true; on('closed'); } };
    ws.onerror = () => {};

    Object.assign(b, {
      people: () => players().filter((u) => u.id !== b.me).length,
      start: () => emit(2, 5),
      done: (v) => emit(2, 15, !!v),
      close() { clearTimeout(nextTimer); clearTimeout(endTimer); if (!b.closed) { b.closed = true; try { ws.close(); } catch (_) {} on('closed'); } },
    });
    return b;
  }

  // ----- the host's game -----

  const L = { phase: 'idle', rooms: [], ready: null, made: 0, books: null, ended: false, injecting: false, added: -1, target: undefined, creating: false };

  const data = () => G.store() && G.store().data;
  const isHost = () => !!(S.me && S.me.host);
  const masterpiece = () => { const d = data(); return !!(d && d.configs && d.configs.mode === MASTERPIECE); };
  const active = () => !!saved.on && isHost() && masterpiece();
  const people = () => L.rooms.reduce((n, r) => n + (r.bot.closed && !r.started ? 0 : r.bot.people()), 0);

  function target() {
    if (!saved.on || !isHost()) return null;
    if (L.phase === 'game') return L.ready && L.ready.bot.code && !L.ready.started ? L.ready.bot.code : null;
    return G.room() || null;
  }
  function tellServer(force) {
    const t = target();
    if (!force && t === L.target) return;
    if (P.net.send({ type: 'late', id: saved.id, secret: saved.secret, target: t, lang: lang() })) L.target = t;
  }

  async function openRoom() {
    if (L.phase !== 'game' || L.creating || L.made >= MOST_ROOMS) return;
    if (L.ready && !L.ready.started && !L.ready.bot.closed) return;
    L.creating = true;
    L.made++;
    try {
      const server = (await (await fetch('https://garticphone.com/api/server?language=' + lang())).text()).trim();
      if (!/^https:\/\/[a-z0-9.-]+\.garticphone\.com$/.test(server) || L.phase !== 'game') return;
      const d = data();
      const room = { started: false, timer: 0, collected: false, turn: false, doneAtTurn: false };
      room.bot = Bot(server, null, (S.me && S.me.nick) || 'Host', (d && d.user && d.user.avatar) || 0, lang(), (what) => roomEvent(room, what));
      L.rooms.push(room);
      L.ready = room;
    } catch (e) {
      P.warn('Could not open a room for latecomers', e);
    } finally {
      L.creating = false;
      redraw();
    }
  }

  function startRoom(room) {
    clearTimeout(room.timer);
    if (room.started || room.bot.closed) return;
    room.started = true;
    room.bot.start();
    if (L.ready === room) L.ready = null;
    tellServer();
    openRoom();
  }

  // Done only counts once the room's turn has begun (after Gartic's countdown)
  function roomDone(room) {
    if (room.bot.closed) return;
    if (room.turn) room.bot.done(true);
    else room.doneAtTurn = true;
  }

  function roomEvent(room, what) {
    if (what === 'open') tellServer();
    else if (what === 'turn') {
      room.turn = true;
      if (room.doneAtTurn || L.phase === 'closing') setTimeout(() => room.bot.done(true), 1000);
    }
    else if (what === 'people' && !room.started) {
      const n = room.bot.people();
      if (n && !room.timer) room.timer = setTimeout(() => { room.timer = 0; if (room.bot.people()) startRoom(room); }, WAIT_MS);
      if (!n && room.timer) { clearTimeout(room.timer); room.timer = 0; }
      if (n >= 12) startRoom(room);
    } else if (what === 'finished') {
      room.collected = true;
      inject();
    } else if (what === 'closed') {
      if (L.ready === room) { L.ready = null; if (L.phase === 'game') setTimeout(openRoom, 5000); }
      if (!room.collected) { room.collected = true; inject(); }
      tellServer();
    }
    redraw();
  }

  function reset(phase) {
    for (const r of L.rooms) { clearTimeout(r.timer); r.bot.close(); }
    Object.assign(L, { phase, rooms: [], ready: null, made: 0, books: null, ended: false, injecting: false, added: -1 });
    tellServer();
    redraw();
  }

  P.on('game', () => {
    if (!active()) return;
    reset('game');
    openRoom();
  });
  P.on('done', (on) => {
    if (!L.rooms.length) { if (L.phase === 'game' && on) L.phase = 'closing'; else if (L.phase === 'closing' && !on) L.phase = 'game'; tellServer(); redraw(); return; }
    if (L.phase === 'game' && on) {
      L.phase = 'closing';
      for (const r of L.rooms) {
        if (r.bot.closed) continue;
        if (r.started) roomDone(r);
        else if (r.bot.people()) { startRoom(r); roomDone(r); }
        else r.bot.close();
      }
    } else if (L.phase === 'closing' && !on) {
      L.phase = 'game';
      for (const r of L.rooms) { r.doneAtTurn = false; if (r.started && r.turn && !r.bot.closed) r.bot.done(false); }
      openRoom();
    }
    tellServer();
    redraw();
  });
  P.on('album', () => { if (L.phase === 'game' || L.phase === 'closing') { L.phase = 'album'; tellServer(); redraw(); } });
  P.on('lobby', () => { if (L.phase !== 'idle') reset('idle'); });

  // ----- the latecomers' books at the end of the host's album -----

  const players = () => { const d = data(); return d && Array.isArray(d.users) ? d.users.filter((u) => !u.viewer).length : 0; };
  P.on('delivered', (d) => {
    if (L.phase !== 'album' || L.ended || d !== '42[2,9,{}]') return;
    const s = data();
    if (s && s.bookNum >= players() - 1) {
      L.ended = true;
      inject();
      // a room whose album got stuck doesn't hold the others back
      setTimeout(() => { for (const r of L.rooms) r.collected = true; inject(); }, 120000);
    }
  });
  P.on('delivered', (d) => { if (L.injecting && d.startsWith('42[2,12,')) L.injecting = false; }); // the host went back

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function inject() {
    redraw();
    if (!L.ended || L.injecting || L.added >= 0 || !L.rooms.length) return;
    if (L.rooms.some((r) => r.started && !r.collected)) return;
    const books = [];
    L.rooms.forEach((r, ri) => r.bot.books.forEach((b) => { if (b.items.some((x) => x.type && x.data)) books.push({ ...b, ri }); }));
    L.added = books.length;
    if (!books.length) { redraw(); return; }
    L.injecting = true;
    await wait(3000); // the last real book stays on a little
    const give = (m) => P.socket.give('42' + JSON.stringify(m));
    const last = Math.max(0, players() - 1);
    let k = 0;
    for (const b of books) {
      if (!L.injecting) break;
      // other ids than the room's players: Gartic finds people by id
      const who = (u) => (u ? { ...u, id: 100000 + b.ri * 100 + (u.id || 0), owner: false } : u);
      give([2, 12, { bookNum: last, bookAuthor: who(b.author), timeline: [], theme: null }]);
      for (const item of b.items) {
        if (!item.type) continue;
        const it = { ...item, user: who(item.user) };
        const { data, ...ph } = it;
        await wait(600);
        if (!L.injecting) break;
        give([2, 9, { ...ph, load: true }, null]);
        await wait(700);
        if (!L.injecting) break;
        give([2, 9, it, null]);
      }
      await wait(BOOK_MS);
      if (!L.injecting) break;
      give([2, 9, {}]);
      k++;
      await wait(1500);
    }
    L.injecting = false;
    redraw();
  }

  // ----- the host's box -----

  let box = null, shownKey = '';
  function status() {
    if (!P.net.open()) return T.offline;
    if (L.phase === 'idle') return G.screen() === 'lobby' ? T.lobby : '';
    if (L.phase === 'game') {
      const started = L.rooms.filter((r) => r.started && !r.bot.closed);
      if (started.length) return T.rooms(started.length, people());
      return L.ready && L.ready.bot.code ? T.ready : T.opening;
    }
    if (L.phase === 'closing') return people() ? T.closing(people()) : T.none;
    if (L.added > 0) return T.added(L.added);
    if (L.added === 0 || !L.rooms.some((r) => r.started)) return T.none;
    return L.rooms.every((r) => !r.started || r.collected) ? T.waiting : T.collecting;
  }
  function redraw() { shownKey = ''; }
  function draw() {
    const show = isHost() && masterpiece() && ['lobby', 'draw', 'book'].includes(G.screen());
    if (!show) { if (box) box.remove(); box = null; shownKey = ''; return; }
    const below = !!window.PsOnGartic;
    const pill = S.party && G.screen() === 'draw';
    const url = linkUrl();
    const st = saved.on ? status() : '';
    const key = [below, pill, saved.on, url, st].join('|');
    if (key === shownKey && box && box.isConnected) return;
    shownKey = key;
    if (box) box.remove();
    const sw = el('button', { class: 'switch' + (saved.on ? ' on' : ''), 'aria-pressed': String(!!saved.on), onclick: toggle }, saved.on ? T.on : T.off);
    box = el('div', { class: 'ui late' + (below ? ' below' : '') + (pill ? ' second' : '') },
      el('div', { class: 'head' }, icon('late'), el('span', {}, T.title), sw));
    if (saved.on) {
      if (url) {
        const copy = el('button', { class: 'copy', onclick: () => { navigator.clipboard.writeText(url).then(() => { copy.lastChild.textContent = T.copied; setTimeout(() => { if (copy.isConnected) copy.lastChild.textContent = T.copy; }, 1500); }); } }, icon('copy'), el('span', {}, T.copy));
        // a narrow box breaks the address after a dot or a slash
        const parts = url.replace(/^https?:\/\//, '').split(/(?<=[./])/);
        box.append(el('div', { class: 'link' }, el('span', { title: url }, ...parts.flatMap((t, i) => (i ? [el('wbr'), t] : [t]))), copy));
      }
      if (st) box.append(el('p', {}, st));
    }
    P.ui.mount().append(box);
  }

  // in the space left of Gartic's frame, so its buttons and round counter stay in sight
  function fit() {
    if (!box) return;
    const frame = document.querySelector('.lobby, .draw, .book');
    const room = frame ? frame.getBoundingClientRect().left - 24 : 300;
    const w = Math.round(Math.max(180, Math.min(300, room))) + 'px';
    if (box.style.width !== w) box.style.width = w;
  }

  function toggle() {
    saved.on = !saved.on;
    keep();
    if (!saved.on) reset('idle');
    else if (masterpiece() && G.screen() === 'draw') { reset('game'); openRoom(); }
    tellServer(true);
    redraw();
  }

  P.on('net-open', () => { L.target = undefined; tellServer(true); redraw(); });
  P.on('net-close', redraw);
  P.on('server', (d) => {
    if (d.type !== 'late' || d.ok !== false) return;
    // the id is someone else's: a new one
    fresh();
    keep();
    L.target = undefined;
    tellServer(true);
    redraw();
  });

  function tick() {
    if (L.phase !== 'idle' && !isHost()) reset('idle');
    tellServer();
    draw();
    fit();
  }

  P.late = { start() { setInterval(P.safe(tick), 500); }, state: () => L, link: linkUrl };
})();
