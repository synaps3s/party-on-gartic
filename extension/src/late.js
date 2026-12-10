// Latecomers, for the host of a Masterpiece. Gartic leaves whoever comes after the start waiting
// for the next game. Here the host's link (on the Party server) takes them instead to a room of
// their own, which a bot of the host's extension opens and runs in the background, with no tab:
// a connection to Gartic's game server, like the one Gartic's page opens. The bot draws a line,
// starts the game, presses Done when the host does, runs its room's album and brings the drawings
// back, and they go at the end of the host's album. Nobody else needs the extension.
// A room for Twitch or Discord accounts (its code starts with 1 or 2) gets latecomers' rooms of the
// same kind: the bot comes in with the host's Gartic login, so the latecomers sign in too. The login
// goes only to a Gartic server; a room that comes out of another kind is closed at once. No
// moderator sees the latecomers' drawings: they go through the moderator's checks (moderator.js)
// before the host's album shows them.
// Gartic's side of it, seen live:
//   GET /api/server?language=xx -> "https://sNN.garticphone.com" (a new room's server)
//   wss://sNN.garticphone.com/socket.io/?EIO=4&transport=websocket: "0{..}" -> "40", "40{..}" ->
//   42[1,uid,nick,avatar,lang,0,code or null,login or null,null] -> 42[1,{user,users,code,...}]; "2" -> "3"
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
  const MOST_ROOMS = 20;     // per game
  const LATE_IDS = 100000;   // their ids in the host's list of players (album.js leaves them out)
  const KEY = 'partyOnGartic.late';

  const T = {
    title: 'Latecomers',
    on: 'On', off: 'Off',
    copy: 'Copy', copied: 'Copied',
    offline: 'Party on Gartic server offline',
    connecting: 'Connecting...',
    lobby: 'Share this link: until the game starts it brings people here',
    opening: 'Opening a room for latecomers...',
    ready: 'Room ready for latecomers',
    rooms: (r, n) => (r === 1 ? '1 room' : r + ' rooms') + ', ' + (n === 1 ? '1 latecomer' : n + ' latecomers'),
    closing: (n) => (n === 1 ? '1 latecomer' : n + ' latecomers') + ' finishing their drawing',
    collecting: 'Getting the latecomers\' drawings...',
    added: (n) => (n === 1 ? '1 latecomer' : n + ' latecomers') + ' in the album, after your players',
    none: 'No latecomers this game',
    elsewhere: 'Your link is on your Masterpiece in another Gartic tab',
    here: 'Use it here',
    signin: 'Your Gartic login has run out: sign in again for a room for latecomers',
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
  // the same link and switch in every Gartic tab
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try { saved = JSON.parse(e.newValue) || saved; } catch (_) {}
    redraw();
  });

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

  function Bot(server, code, nick, avatar, lng, login, on) {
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
      if (d.startsWith('40')) { emit(1, uid, nick, avatar, lng, 0, code || null, login || null, null); return; }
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
      crowd: () => players().filter((u) => u.id !== b.me),
      people: () => players().filter((u) => u.id !== b.me).length,
      start: () => emit(2, 5),
      done: (v) => emit(2, 15, !!v),
      close() { clearTimeout(nextTimer); clearTimeout(endTimer); if (!b.closed) { b.closed = true; try { ws.close(); } catch (_) {} on('closed'); } },
    });
    return b;
  }

  // ----- the host's game -----

  const L = { phase: 'idle', rooms: [], ready: null, made: 0, target: undefined, creating: false, signin: false };

  const data = () => G.store() && G.store().data;
  const isHost = () => !!(S.me && S.me.host);
  const masterpiece = () => { const d = data(); return !!(d && d.configs && d.configs.mode === MASTERPIECE); };
  const active = () => !!saved.on && isHost() && masterpiece();
  const people = () => L.rooms.reduce((n, r) => n + (r.bot.closed && !r.started ? 0 : r.bot.people()), 0);

  // One link, and maybe more Gartic tabs: it goes to one Masterpiece, the one the host had in
  // sight last, unless the one holding it is in a game. The tab holding it keeps a note here,
  // fresh while it's open (timers of tabs out of sight can run once a minute).
  const TAB = rand(8, 'abcdefghijkmnpqrstuvwxyz23456789');
  const HOLD = KEY + '.tab';
  function holder() {
    try { const h = JSON.parse(localStorage.getItem(HOLD) || 'null'); return h && Date.now() - h.at < 90000 ? h : null; } catch (_) { return null; }
  }
  const mine = () => { const h = holder(); return !!h && h.tab === TAB; };
  function hold(on) {
    try {
      if (on) {
        if (!mine()) L.target = undefined;
        localStorage.setItem(HOLD, JSON.stringify({ tab: TAB, at: Date.now(), busy: L.phase !== 'idle' }));
      } else if (mine()) localStorage.removeItem(HOLD);
    } catch (_) {}
  }
  function claim() {
    const h = holder();
    const seen = document.visibilityState === 'visible' && document.hasFocus();
    if (active() && (!h || h.tab === TAB || (seen && !h.busy))) hold(true);
    else if (L.phase !== 'idle' && h && h.tab === TAB) hold(true);
  }
  window.addEventListener('pagehide', () => hold(false));

  function target() {
    if (!saved.on || !isHost()) return null;
    if (L.phase === 'game') return L.ready && L.ready.bot.code && !L.ready.started ? L.ready.bot.code : null;
    if (L.phase === 'idle' && !masterpiece()) return null;
    return G.room() || null;
  }
  function tellServer(force) {
    if (!mine()) return;
    const t = target();
    if (!force && t === L.target) return;
    if (P.net.send({ type: 'late', id: saved.id, secret: saved.secret, target: t, lang: lang() })) L.target = t;
  }

  // 0 anyone, 1 Twitch accounts, 2 Discord accounts: the first character of the room's code
  const kindOf = (code) => (/^[12]/.test(code || '') ? code[0] : '0');
  // the login Gartic's own page sends when it makes a room, from its session on garticphone.com
  async function login() {
    try {
      const s = await (await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })).json();
      return s && typeof s.code === 'string' && s.code.length < 8192 ? s.code : null;
    } catch (_) { return null; }
  }

  async function openRoom() {
    if (L.phase !== 'game' || L.creating || L.made >= MOST_ROOMS || L.signin) return;
    if (L.ready && !L.ready.started && !L.ready.bot.closed) return;
    L.creating = true;
    L.made++;
    try {
      const server = (await (await fetch('https://garticphone.com/api/server?language=' + lang())).text()).trim();
      if (!/^https:\/\/[a-z0-9.-]+\.garticphone\.com$/.test(server) || L.phase !== 'game') return;
      const kind = kindOf(G.room());
      const key = kind === '0' ? null : await login();
      // never an open room in place of one for accounts
      if (kind !== '0' && !key) { L.signin = true; return; }
      if (L.phase !== 'game') return;
      const d = data();
      const room = { kind, started: false, timer: 0, collected: false, turn: false, doneAtTurn: false };
      room.bot = Bot(server, null, (S.me && S.me.nick) || 'Host', (d && d.user && d.user.avatar) || 0, lang(), key, (what) => roomEvent(room, what));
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
    if (what === 'open' && kindOf(room.bot.code) !== room.kind) {
      // Gartic made another kind of room: the login has run out
      P.warn('The latecomers\' room is not for the same accounts as the game: closed');
      L.signin = true;
      if (L.ready === room) L.ready = null;
      room.bot.close();
    } else if (what === 'open') tellServer();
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
    } else if (what === 'closed') {
      if (L.ready === room) { L.ready = null; if (L.phase === 'game') setTimeout(openRoom, 5000); }
      room.collected = true;
      tellServer();
    }
    redraw();
  }

  function reset(phase) {
    for (const r of L.rooms) { clearTimeout(r.timer); r.bot.close(); }
    leave();
    Object.assign(L, { phase, rooms: [], ready: null, made: 0, signin: false });
    tellServer();
    redraw();
  }

  P.on('game', () => {
    if (!active() || !mine()) return;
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
  P.on('lobby', () => { if (L.phase !== 'idle') reset('idle'); });

  // ----- the latecomers in the host's album -----
  // From the album's start they're in Gartic's list of players, after the room's own, as people
  // coming in without Gartic's sound (42[2,2,user,true]; 42[2,3,{userLeft},true] takes them out).
  // Gartic highlights the player whose number is the book's, so after the room's last book it
  // offers Next, theirs come as the next books, and the last one's ends the album. Gartic's server
  // is done with its album by then: their books are played from here, at the pace of Gartic's
  // automatic album (recorded), or with the host's own Show and Next in an album by hand.

  const DRAWING = 1;
  const PACE = {
    auto: { first: 1000, page: 1000, between: 3000, end: 4000, next: 3400 },
    hand: { first: 300, page: 0, between: 300, end: 300 },
    again: { first: 200, page: 200, between: 200, end: 300 },
  };
  const STUCK_MS = 120000; // a room whose album got stuck: its books show empty after this
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const give = (m) => P.socket.give('42' + JSON.stringify(m));
  const listed = () => { const d = data(); return d && Array.isArray(d.users) ? d.users.filter((u) => !u.viewer) : []; };
  const automatic = () => { const d = data(); return !d || (d.bookAutomatic !== false && d.bookAutomatic !== 0); };
  // other ids than the room's players: Gartic finds people by id
  const who = (ri, u) => (u ? { ...u, id: LATE_IDS + ri * 100 + (u.id || 0), owner: false, viewer: false } : u);

  let crowd = []; // this album's latecomers, in the list's order: { ri, id in their room, user }
  let shown = []; // their ids in Gartic's list
  let listedAt = 0;
  const roomCount = () => listed().filter((u) => !shown.includes(u.id)).length;

  function gather() {
    crowd = [];
    L.rooms.forEach((r, ri) => {
      if (!r.started) return;
      for (const u of r.bot.crowd()) crowd.push({ ri, id: u.id, user: who(ri, u) });
    });
  }
  // and again if Gartic's list lost them; Gartic takes them in on its next render
  function list() {
    if (Date.now() - listedAt < 2000) return;
    const have = new Set(listed().map((u) => u.id));
    let gave = false;
    for (const c of crowd) {
      if (have.has(c.user.id)) continue;
      if (!shown.includes(c.user.id)) shown.push(c.user.id);
      give([2, 2, c.user, true]);
      gave = true;
    }
    if (gave) listedAt = Date.now();
  }
  function unlist() {
    for (const id of shown) give([2, 3, { userLeft: id }, true]);
    shown = [];
    listedAt = 0;
  }

  // a latecomer's pages as their room's album gave them to the bot, once through the moderator's
  // checks; null while it's still going
  const checked = new WeakMap(); // book -> its pages, checked
  function pages(c) {
    const r = L.rooms[c.ri];
    if (!r) return [];
    const b = r.bot.books.find((x) => x.author && x.author.id === c.id);
    if (b && b.ended) {
      if (!checked.has(b)) {
        const items = b.items.filter((x) => x.type && !x.load).map((x) => ({ ...x, user: who(c.ri, x.user) }));
        checked.set(b, null);
        // checks that failed let no drawing through
        P.moderator.clean(items).then((x) => checked.set(b, x), (e) => {
          P.warn('latecomers\' pages', e);
          checked.set(b, items.map((x) => (x.type === DRAWING ? { ...x, data: [], block: true } : x)));
        });
      }
      return checked.get(b);
    }
    return r.collected || r.bot.closed ? [] : null;
  }

  // what's on screen: -1 a book of Gartic's server, -2 the room's last book again (shown from here,
  // so its Next goes to the latecomers), k latecomer k's book; a new play() stops the one before
  let at = -1, playing = 0, poke = null, asked = false, started = false, autoTimer = 0;
  const seen = new Set(); // their books shown to the end once: shown whole when the host comes back
  let real = [], serverBook = -1, serverEnded = false; // the server's book on screen, as it came

  async function play(k, how) {
    const me = ++playing;
    const live = () => playing === me && L.phase === 'album';
    const pace = PACE[how];
    const c = crowd[k];
    clearTimeout(autoTimer);
    started = true;
    at = k;
    poke = null;
    asked = false;
    const pos = listed().findIndex((u) => u.id === c.user.id);
    give([2, 12, { bookNum: pos >= 0 ? pos : roomCount() + k, bookAuthor: c.user, timeline: [], theme: null }]);
    const placeholder = (it) => give([2, 9, { id: it.id, user: it.user, type: it.type, active: true, block: false, load: true }, null]);
    await wait(pace.first);
    if (!live()) return;
    placeholder({ id: 0, user: c.user, type: DRAWING });
    const since = Date.now();
    let items;
    while (!(items = pages(c))) {
      if (Date.now() - since > STUCK_MS) { L.rooms[c.ri].collected = true; continue; }
      await wait(400);
      if (!live()) return;
    }
    // drew nothing: a blank page, as Gartic shows it
    if (!items.length) items = [{ id: 0, user: c.user, type: DRAWING, data: [], active: true, block: false }];
    for (let i = 0; i < items.length; i++) {
      if (i) { await wait(pace.between); if (!live()) return; placeholder(items[i]); }
      if (how !== 'hand') await wait(pace.page);
      else if (asked) asked = false;
      else await new Promise((r) => { poke = r; });
      if (!live()) return;
      give([2, 9, items[i], null]);
    }
    await wait(pace.end);
    if (!live()) return;
    give([2, 9, {}]);
    seen.add(k);
    redraw();
    if (how === 'auto' && k + 1 < crowd.length) {
      await wait(PACE.auto.next);
      if (live()) play(k + 1, 'auto');
    }
  }
  function back() {
    playing++;
    clearTimeout(autoTimer);
    at = -2;
    poke = null;
    for (const d of real) P.socket.give(d);
    redraw();
  }
  function leave() {
    playing++;
    clearTimeout(autoTimer);
    at = -1;
    poke = null;
    asked = false;
    started = false;
    real = [];
    serverBook = -1;
    serverEnded = false;
    seen.clear();
    if (shown.length) unlist();
    crowd = [];
  }

  P.on('album', () => {
    if (L.phase !== 'game' && L.phase !== 'closing') return;
    L.phase = 'album';
    gather();
    setTimeout(() => { if (L.phase === 'album') list(); }, 1000);
    tellServer();
    redraw();
  });

  P.on('delivered', (d) => {
    if (L.phase !== 'album') return;
    if (d.startsWith('42[2,12,')) {
      real = [d];
      serverEnded = false;
      try { serverBook = JSON.parse(d.slice(2))[2].bookNum; } catch (_) {}
      if (at !== -1) { playing++; at = -1; poke = null; }
      clearTimeout(autoTimer);
      list();
    } else if (d.startsWith('42[2,9,')) {
      real.push(d);
      if (d !== '42[2,9,{}]') return;
      serverEnded = true;
      // an automatic album goes on to them by itself, the first time
      if (!started && crowd.length && automatic() && serverBook >= roomCount() - 1) {
        autoTimer = setTimeout(() => { if (at === -1 && serverEnded && !started && L.phase === 'album') play(0, 'auto'); }, PACE.auto.next);
      }
    }
  });

  // Gartic's buttons on their books, and its Next at the end of the room's last book; Gartic's
  // server, done with its album, hears only the Previous from the room's last book on
  P.socket.hold((d) => {
    if (L.phase !== 'album' || !crowd.length) return false;
    let m;
    try { m = JSON.parse(d.slice(2)); } catch (_) { return false; }
    const ev = m[1];
    const how = (k) => (seen.has(k) ? 'again' : automatic() ? 'auto' : 'hand');
    if (at === -1) {
      if (ev === 16 && serverEnded && m[2] >= roomCount() - 1) { play(0, how(0)); return true; }
      return false;
    }
    if (at === -2) { if (ev === 16) { play(0, how(0)); return true; } return false; }
    if (ev === 16) { if (at + 1 < crowd.length) play(at + 1, how(at + 1)); return true; }
    if (ev === 17) { if (at > 0) play(at - 1, 'again'); else back(); return true; }
    if (ev === 9) { if (poke) { const p = poke; poke = null; p(); } else asked = true; return true; }
    return false;
  });

  // ----- the host's box -----

  let box = null, shownKey = '';
  function status() {
    if (!P.net.open()) return P.net.failed() ? T.offline : T.connecting;
    if (L.phase === 'idle') return G.screen() === 'lobby' ? T.lobby : '';
    if (L.signin && L.phase !== 'album') return T.signin;
    if (L.phase === 'game') {
      const started = L.rooms.filter((r) => r.started && !r.bot.closed);
      if (started.length) return T.rooms(started.length, people());
      return L.ready && L.ready.bot.code ? T.ready : T.opening;
    }
    if (L.phase === 'closing') return people() ? T.closing(people()) : T.none;
    if (!crowd.length) return T.none;
    return crowd.every((c) => pages(c)) ? T.added(crowd.length) : T.collecting;
  }
  function redraw() { shownKey = ''; }
  function draw() {
    const show = isHost() && masterpiece() && ['lobby', 'draw', 'book'].includes(G.screen());
    if (!show) { if (box) box.remove(); box = null; shownKey = ''; return; }
    const below = !!window.PsOnGartic;
    const pill = S.party && G.screen() === 'draw';
    const url = linkUrl();
    const here = mine();
    const st = saved.on ? (here ? status() : T.elsewhere) : '';
    const key = [below, pill, saved.on, here, url, st].join('|');
    if (key === shownKey && box && box.isConnected) return;
    shownKey = key;
    if (box) box.remove();
    const sw = el('button', { class: 'switch' + (saved.on ? ' on' : ''), 'aria-pressed': String(!!saved.on), onclick: toggle }, saved.on ? T.on : T.off);
    box = el('div', { class: 'ui late' + (below ? ' below' : '') + (pill ? ' second' : '') },
      el('div', { class: 'head' }, icon('late'), el('span', {}, T.title), sw));
    if (saved.on && !here) {
      box.append(el('p', {}, st), el('button', { class: 'copy', onclick: () => { hold(true); tellServer(true); redraw(); } }, el('span', {}, T.here)));
    } else if (saved.on) {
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
    if (saved.on) hold(true);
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
    if (L.phase !== 'idle' && (!isHost() || !saved.on)) reset('idle');
    if (active()) P.net.start();
    claim();
    tellServer();
    // no Masterpiece here any more: the link goes nowhere until a tab has one
    if (L.phase === 'idle' && !active()) hold(false);
    draw();
    fit();
  }

  P.late = { start() { setInterval(P.safe(tick), 500); }, state: () => L, link: linkUrl };
})();
