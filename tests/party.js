// Two players in the bench's fake Gartic room, each in their own headless Chrome with Party on
// Gartic loaded, and the Party server running here: lobby tile, Party on, one drawing for both,
// bucket on the shared drawing, the album. Run: node tests/party.js
// PARTY_MODE=off: a host and a player with Party mode off in the popup: no tile, no room on the
// server, the Latecomers box and link on Masterpiece only, a latecomer's book in the album.
// ROOM_CODE=1BANC001: the bench's room is for Twitch accounts, so the latecomers' room must be too;
// LATE_REPLY=0 with it: Gartic makes an open room for the bot (its login ran out), which is closed.
// It needs the Gartic bench (a recorded Gartic client and a fake Gartic server), which is not in
// this repo: GARTIC_BENCH points to it.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const BENCH = process.env.GARTIC_BENCH || path.join(__dirname, '..', '..', 'strumenti', 'banco-gartic');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(path.join(BENCH, 'node_modules', 'playwright-core'));
const { Recording } = require(path.join(BENCH, 'lib', 'recording'));
const { FakeGartic } = require(path.join(BENCH, 'lib', 'fake-gartic'));
const { startWeb, SOCKET_HOST } = require(path.join(BENCH, 'lib', 'web'));

const EXTENSION = path.join(__dirname, '..', 'extension');
// PSOG=1: the host also has Ps On Gartic on (its look: PSOG_LOOK, 'gartic' by default)
const PSOG = process.env.PSOG === '1' ? (process.env.PS_ON_GARTIC || path.join(__dirname, '..', '..', 'ps-on-gartic', 'extension')) : null;
const PSOG_LOOK = process.env.PSOG_LOOK || 'gartic';
// a port of its own: the live server may be on 8790
const PORT = +process.env.PARTY_PORT || 8799;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, extra = '') => { results.push([ok, name]); console.log((ok ? 'OK   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

async function player(web, name, withPsog = false, partyMode = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-' + name + '-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: true, ignoreDefaultArgs: ['--disable-extensions'], ignoreHTTPSErrors: true,
    viewport: { width: 1500, height: 900 },
    args: ['--enable-unsafe-extension-debugging', `--host-resolver-rules=MAP garticphone.com 127.0.0.1:${web.port}, MAP ${SOCKET_HOST} 127.0.0.1:${web.port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`, '--ignore-certificate-errors'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXTENSION });
  const isOurs = (w) => w.url().includes(id);
  const sw = ctx.serviceWorkers().find(isOurs) || await ctx.waitForEvent('serviceworker', { predicate: isOurs, timeout: 5000 }).catch(() => null);
  if (!sw) throw new Error('no service worker for ' + name);
  await sw.evaluate(([u, on]) => chrome.storage.local.set(on ? { server: u, partyMode: true } : { server: u }), ['ws://127.0.0.1:' + PORT, partyMode]);
  if (withPsog) {
    await cdp.send('Extensions.loadUnpacked', { path: PSOG });
    await ctx.addInitScript(([look]) => {
      if (location.hostname === 'garticphone.com' && window.top === window && !localStorage.getItem('ps-on-gartic:settings')) {
        localStorage.setItem('ps-on-gartic:settings', JSON.stringify({ lookChosen: true, look }));
      }
    }, [PSOG_LOOK]);
  }
  const ours = (u) => u.hostname === 'garticphone.com' || u.hostname === SOCKET_HOST;
  await ctx.route((u) => /^https?:/.test(u.protocol) && !ours(u), (r) => r.abort('blockedbyclient').catch(() => {}));
  const page = ctx.pages()[0] || await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (/Party on Gartic|Ps On Gartic/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource/.test(m.text()))) logs.push(name + ' ' + m.type() + ' ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => logs.push(name + ' pageerror ' + e.message));
  await sleep(500);
  await page.goto('https://garticphone.com/');
  return { name, ctx, page, logs, dir };
}

const party = (p, fn) => p.page.evaluate(fn);
// Gartic's own buttons, also when Ps On Gartic keeps them out of sight
const press = (p, sel) => p.page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);

async function paper(p) {
  return p.page.evaluate(() => {
    const c = document.querySelector('.draw .core .drawingContainer party-paper') || document.querySelector('.draw .core .drawingContainer canvas');
    const r = c.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
}
async function stroke(p, pts, steps = 12) {
  const r = await paper(p);
  const at = ([fx, fy]) => [r.x + r.w * fx, r.y + r.h * fy];
  await p.page.mouse.move(...at(pts[0]));
  await p.page.mouse.down();
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    for (let i = 1; i <= steps; i++) await p.page.mouse.move(...at([a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]));
  }
  await p.page.mouse.up();
}
// colour of the party layer at a point (fractions of the paper)
const pixel = (p, fx, fy) => p.page.evaluate(([fx, fy]) => {
  const h = document.querySelector('party-paper');
  const c = h && h.shadowRoot.querySelector('canvas');
  if (!c) return null;
  const d = c.getContext('2d').getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data;
  return [d[0], d[1], d[2]];
}, [fx, fy]);

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
  const serverLog = [];
  server.stdout.on('data', (d) => serverLog.push(String(d).trim()));
  server.stderr.on('data', (d) => serverLog.push('ERR ' + String(d).trim()));
  await sleep(600);

  const recording = new Recording();
  // ALBUM=hand: the host goes through the album, with a bot (outside the party) as third player;
  // ALBUM=hand-party: the host goes through the album, everyone in the party
  const BY_HAND = /^hand/.test(process.env.ALBUM || '');
  const WITH_BOT = process.env.ALBUM === 'hand';
  const game = new FakeGartic({ modes: recording.modes(), bots: WITH_BOT ? 1 : 0, botsAfter: 2, screens: [5], turnMs: 120000, code: process.env.ROOM_CODE });
  const web = await startWeb({ recording, game });
  const players = [];
  try {
    if (process.env.PARTY_MODE === 'off') {
      const A = await player(web, 'A', false, false);
      players.push(A);
      await A.page.click('button:has-text("START")');
      await A.page.waitForSelector('.lobby', { timeout: 15000 });
      const B = await player(web, 'B', false, false);
      players.push(B);
      await B.page.click('button:has-text("START")');
      await B.page.waitForSelector('.lobby', { timeout: 15000 });
      await sleep(3000);
      check('Party mode off: no Party tile', !(await A.page.$('.lobby .party-tile')));
      check('Party mode off: not in a room on the Party server', !serverLog.some((l) => /hello/.test(l)));
      check('Party mode off: no connection to the server yet', !(await party(A, () => PartyOnGartic.net.open())));
      check('Gartic took Masterpiece from its own list', await party(A, () => PartyOnGartic.gartic.pickGame(PartyOnGartic.gartic.MASTERPIECE)));
      const box = await A.page.waitForFunction(() => { const h = document.querySelector('party-on-gartic'); return h && h.shadowRoot.querySelector('.late .switch'); }, null, { timeout: 5000 }).catch(() => null);
      check('the Latecomers box on Masterpiece', !!box);
      await party(A, () => document.querySelector('party-on-gartic').shadowRoot.querySelector('.late .switch').click());
      check('Latecomers on in a Masterpiece: connected', !!(await A.page.waitForFunction(() => PartyOnGartic.net.open(), null, { timeout: 8000 }).catch(() => null)));
      check('the player, not a host, stays off the server', !(await party(B, () => PartyOnGartic.net.open())));
      await A.page.screenshot({ path: path.join(OUT, 'party-mode-off.png') });

      // the link follows the room only while it has Masterpiece
      const lateId = await party(A, () => JSON.parse(localStorage.getItem('partyOnGartic.late')).id);
      const room = await party(A, () => PartyOnGartic.gartic.room());
      const linkTo = async () => { const r = await fetch('http://127.0.0.1:' + PORT + '/' + lateId, { redirect: 'manual' }); return r.status === 302 ? r.headers.get('location') : ''; };
      await sleep(1500);
      check('the link goes to the Masterpiece room', (await linkTo()).endsWith('/' + room), await linkTo());
      const other = await party(A, () => { const g = PartyOnGartic.gartic.games().find((x) => x.mode !== PartyOnGartic.gartic.MASTERPIECE); return g ? g.mode : null; });
      await party(A, () => PartyOnGartic.gartic.showPresets());
      check('another game picked', await A.page.evaluate((m) => PartyOnGartic.gartic.pickGame(m), other), 'mode ' + other);
      await sleep(1500);
      check('then the link goes nowhere', !(await linkTo()));
      await party(A, () => PartyOnGartic.gartic.pickGame(PartyOnGartic.gartic.MASTERPIECE));
      await sleep(1500);
      check('Masterpiece again: the link is back', (await linkTo()).endsWith('/' + room));
      const second = await A.ctx.newPage();
      await second.goto('https://garticphone.com/');
      await sleep(3000);
      check('another Gartic tab, not in a Masterpiece, leaves the link alone', (await linkTo()).endsWith('/' + room));
      await second.close();

      // the bot's room: Gartic's /api/server and a game server for it are played here, and its
      // login, if the room is for accounts, comes from Gartic's session
      const kind = /^[12]/.test(room) ? room[0] : '0';
      const lateCode = (process.env.LATE_REPLY || kind) + 'LATE001';
      const joins = [];
      let sessions = 0;
      await A.ctx.route((u) => u.pathname.startsWith('/api/server'), (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'https://s99.garticphone.com' }));
      await A.ctx.route((u) => u.pathname === '/api/auth/session', (r) => { sessions++; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 'TEST-LOGIN' }) }); });
      await A.ctx.routeWebSocket(/s99\.garticphone\.com\/socket\.io/, (ws) => {
        ws.send('0{"sid":"late","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
        ws.onMessage((m) => {
          if (m === '40') ws.send('40{"sid":"late2"}');
          else if (String(m).startsWith('42[1,')) {
            joins.push(JSON.parse(String(m).slice(2)));
            ws.send('42' + JSON.stringify([1, { user: { id: 1, nick: 'Host', owner: true, viewer: false }, users: [{ id: 1, nick: 'Host', owner: true, viewer: false }], code: lateCode }]));
          }
        });
      });
      await A.page.click('.lobby button:has-text("START")');
      const yes = A.page.locator('button:has-text("YES") >> visible=true').first();
      try { await yes.waitFor({ state: 'visible', timeout: 3000 }); await sleep(300); await yes.click(); } catch (_) {}
      await A.page.waitForSelector('.draw .core .drawingContainer canvas', { timeout: 15000 });
      await sleep(3000);
      const login = joins[0] && joins[0][7];
      if (kind === '0') check('an open room: the bot comes in with no login, and Gartic\'s session isn\'t read', joins.length === 1 && login === null && sessions === 0, JSON.stringify({ joins: joins.length, login, sessions }));
      else check('a room for accounts: the bot comes in with the host\'s login, to Gartic\'s server', joins.length === 1 && login === 'TEST-LOGIN', JSON.stringify({ joins: joins.length, login }));
      if (lateCode[0] === kind) check('the link takes latecomers to the bot\'s room', (await linkTo()).endsWith('/' + lateCode), await linkTo());
      else {
        const said = await party(A, () => document.querySelector('party-on-gartic').shadowRoot.querySelector('.late').textContent);
        check('Gartic made an open room for it: closed, the link goes nowhere, the host is told', !(await linkTo()) && /sign in again/i.test(said) && joins.length === 1, said);
      }

      // a latecomer: the bench's Gartic has one room, so the bot's room is put where the bot would
      // have opened it, with Zoe's book in it. She covered something up with a white box.
      await party(A, () => {
        const L = PartyOnGartic.late.state();
        const zoe = { id: 2, nick: 'Zoe', avatar: 11, owner: false, viewer: false, points: 0, change: 0, alert: false };
        const data = [[1, 1, ['#000000', 10, 10], 400, 300, 200, 0, 0, 200, -200, 0, 0, -200],
          [1, 2, ['#000000', 24, 10], 900, 550, 100, 0, 100, 0], [6, 3, ['#ffffff', 1, 10], 870, 510, 1140, 600]];
        const book = { num: 1, author: zoe, ended: true, items: [{ id: 0, user: zoe, type: 1, data, active: true, block: false }] };
        L.rooms.push({ started: true, collected: true, timer: 0, turn: true, doneAtTurn: false, bot: { closed: false, finished: false, code: '0ZOE0001', books: [book], crowd: () => [zoe], people: () => 1, close() { this.closed = true; }, done() {}, start() {} } });
      });
      for (const p of [A, B]) await stroke(p, [[0.3, 0.3], [0.6, 0.6]]);
      await sleep(1200);
      for (const p of [A, B]) await press(p, '.draw .bottom .content-button button');
      await game.waitFor((e) => e.kind === 'album-wait', 15000);
      await sleep(1500);
      await A.page.evaluate((hand) => PartyOnGartic.gartic.store().emit(23, { exhibition: hand ? 0 : 1, narration: 0, orientation: 1 }), BY_HAND);
      const book = () => {
        const d = PartyOnGartic.gartic.store().data;
        const users = d.users.filter((u) => !u.viewer);
        const buttons = [...document.querySelectorAll('.book button')].map((b) => b.textContent.trim()).filter(Boolean);
        return { author: d.bookAuthor && d.bookAuthor.nick, num: d.bookNum, users: users.map((u) => u.nick), highlighted: users[d.bookNum] && users[d.bookNum].nick, pages: (d.timeline || []).filter((x) => x.data).length, buttons };
      };
      const button = (re) => A.page.evaluate((src) => { const b = [...document.querySelectorAll('.book button')].find((x) => new RegExp(src, 'i').test(x.textContent)); if (b) b.click(); return !!b; }, re);
      const show = () => party(A, () => { const s = PartyOnGartic.gartic.store(); s.emit(9, s.data.timeline.length - 1); });
      await game.waitFor((e) => e.kind === 'book' && e.book === 0, 15000);
      await sleep(1500);
      let r = await party(A, book);
      check('Zoe in the players\' list from the album\'s start, after the room\'s players', r.users.length === 3 && r.users[2] === 'Zoe' && r.num === 0 && r.highlighted === r.author && r.author !== 'Zoe', JSON.stringify(r));
      await A.page.screenshot({ path: path.join(OUT, 'latecomer-listed-first-book.png') });
      if (BY_HAND) {
        await show();
        await game.waitFor((e) => e.kind === 'book-end' && e.book === 0, 15000);
        await sleep(800);
        await party(A, () => PartyOnGartic.gartic.store().emit(16, 0));
        await game.waitFor((e) => e.kind === 'book' && e.book === 1, 15000);
        await sleep(800);
        await show();
        await game.waitFor((e) => e.kind === 'book-end' && e.book === 1, 15000);
        await sleep(1000);
        r = await party(A, book);
        check('by hand: "next" after the room\'s last book, for Zoe', r.num === 1 && r.buttons.some((t) => /next/i.test(t)), JSON.stringify(r));
        await button('next');
        await A.page.waitForFunction(() => { const d = PartyOnGartic.gartic.store().data; return d.bookAuthor && d.bookAuthor.nick === 'Zoe'; }, null, { timeout: 10000 });
        await sleep(1500);
        r = await party(A, book);
        check('by hand: Zoe\'s page waits for the host\'s show', r.author === 'Zoe' && r.highlighted === 'Zoe' && r.pages === 0, JSON.stringify(r));
        await show();
      } else {
        await game.waitFor((e) => e.kind === 'album-end', 60000);
        const t = Date.now();
        await A.page.waitForFunction(() => { const d = PartyOnGartic.gartic.store().data; return d.bookAuthor && d.bookAuthor.nick === 'Zoe'; }, null, { timeout: 15000 });
        const gap = Date.now() - t;
        check('automatic: Zoe\'s book follows the room\'s last one as Gartic\'s next would', gap > 2500 && gap < 6000, gap + ' ms');
      }
      await A.page.waitForFunction(() => { const d = PartyOnGartic.gartic.store().data; return d.bookAuthor && d.bookAuthor.nick === 'Zoe' && (d.timeline || []).some((x) => x.data); }, null, { timeout: 60000 });
      await sleep(1000);
      r = await party(A, book);
      check('Zoe highlighted on her book', r.users.length === 3 && r.users[2] === 'Zoe' && r.highlighted === 'Zoe' && r.pages === 1, JSON.stringify(r));
      const ids = await party(A, () => PartyOnGartic.gartic.store().data.timeline.find((x) => x.data).data.map((p) => p[1]));
      check('what she covered up isn\'t in her page: no moderator saw it', JSON.stringify(ids) === '[1,3]', JSON.stringify(ids));
      await A.page.waitForFunction(() => [...document.querySelectorAll('.book button')].some((b) => /back|previous/i.test(b.textContent)), null, { timeout: 15000 }).catch(() => {});
      r = await party(A, book);
      check('her book ends the album', !r.buttons.some((t) => /next/i.test(t)), JSON.stringify(r.buttons));
      await A.page.screenshot({ path: path.join(OUT, 'latecomer-listed.png') });
      const unknownBefore = game.events.filter((e) => e.kind === 'unknown').length;
      await button('back|previous');
      await sleep(1500);

      r = await party(A, book);
      check('back: the room\'s last book, with "next" to Zoe', r.author !== 'Zoe' && r.num === 1 && r.highlighted === r.author && r.users.includes('Zoe') && r.pages > 0 && r.buttons.some((t) => /next/i.test(t)), JSON.stringify(r));
      check('Gartic\'s server heard nothing of it', game.events.filter((e) => e.kind === 'unknown').length === unknownBefore);
      await button('next');
      await sleep(2500);
      r = await party(A, book);
      check('next: Zoe\'s book again', r.author === 'Zoe' && r.highlighted === 'Zoe', JSON.stringify(r));
      await A.page.waitForFunction(() => [...document.querySelectorAll('.book button')].some((b) => /new|lobby/i.test(b.textContent)), null, { timeout: 15000 }).catch(() => {});
      await button('new|lobby');
      await A.page.waitForSelector('.lobby', { timeout: 15000 }).catch(() => {});
      await sleep(1000);
      const left = await party(A, () => PartyOnGartic.gartic.store().data.users.map((u) => u.nick));
      check('back in the lobby: Zoe off the list', left.length === 2 && !left.includes('Zoe'), JSON.stringify(left));
      return;
    }
    const A = await player(web, 'A', !!PSOG);
    players.push(A);
    await A.page.click('button:has-text("START")');
    await A.page.waitForSelector('.lobby', { timeout: 15000 });
    const B = await player(web, 'B');
    players.push(B);
    await B.page.click('button:has-text("START")');
    await B.page.waitForSelector('.lobby', { timeout: 15000 });

    // the tile, for everyone with the extension; only the host can pick it
    await A.page.waitForSelector('.lobby .party-tile', { timeout: 8000 });
    check('Party tile in the host\'s lobby', true);
    await B.page.waitForSelector('.lobby .party-tile', { timeout: 8000 });
    check('Party tile in the guest\'s lobby too', true);
    // three copies of Gartic's Masterpiece picture (13 KB each), not the fallback drawing
    const picture = await B.page.waitForFunction(() => {
      const bg = document.querySelector('.party-tile figure').style.backgroundImage;
      return bg.startsWith('url("data:image/svg+xml,') && bg.length > 30000;
    }, null, { timeout: 5000 }).catch(() => null);
    check('tile picture made of three Masterpiece pictures', !!picture);
    await B.page.click('.lobby .party-tile .game');
    await sleep(800);
    check('the guest cannot turn Party on', !(await party(B, () => PartyOnGartic.state.party)));
    await B.page.mouse.move(1, 1);
    await sleep(500);
    await B.page.locator('.lobby .list').screenshot({ path: path.join(OUT, 'guest-tile.png') });
    const joined = await party(A, () => PartyOnGartic.state.members.length);
    check('both on the Party server', joined === 2, 'members ' + joined);

    await A.page.click('.lobby .party-tile .game');
    await A.page.waitForFunction(() => PartyOnGartic.state.party, null, { timeout: 8000 });
    check('Party on for the host', true, 'mode ' + await party(A, () => PartyOnGartic.gartic.mode()));
    await B.page.waitForFunction(() => PartyOnGartic.state.party, null, { timeout: 5000 });
    check('Party on for the guest', true);
    check('guest banner', !!(await B.page.waitForFunction(() => { const h = document.querySelector('party-on-gartic'); return h && h.shadowRoot.querySelector('.banner'); }, null, { timeout: 3000 }).catch(() => null)));

    // Start (Gartic asks "Yes?" with few players)
    await A.page.click('.lobby button:has-text("START")');
    const yes = A.page.locator('button:has-text("YES") >> visible=true').first();
    try { await yes.waitFor({ state: 'visible', timeout: 3000 }); await sleep(300); await yes.click(); } catch (_) {}
    await game.waitFor((e) => e.kind === 'turn', 15000);
    await A.page.waitForSelector('.draw .core party-paper', { timeout: 15000 });
    await B.page.waitForSelector('.draw .core party-paper', { timeout: 15000 });
    check('party layer on both drawing screens', true);
    await sleep(1500);
    await A.page.screenshot({ path: path.join(OUT, 'draw-A.png') });

    for (const p of [A, B]) await p.page.evaluate(() => { window.__own = []; PartyOnGartic.on('own', (o) => __own.push(o.kind + ':' + (o.v ? o.v[0] + ':' + o.v[1] + ':' + o.v.length : o.id) + ':' + PartyOnGartic.party.drawing())); });
    // A: a closed square; B: a line across the middle
    await stroke(A, [[0.3, 0.3], [0.6, 0.3], [0.6, 0.7], [0.3, 0.7], [0.3, 0.3]], 10);
    // B: a line across the bottom, with A looking for B's cursor halfway through it
    const rb = await paper(B);
    const atB = (fx, fy) => [rb.x + rb.w * fx, rb.y + rb.h * fy];
    const bNick = await party(B, () => PartyOnGartic.state.me.nick);
    await B.page.mouse.move(...atB(0.1, 0.85));
    await B.page.mouse.down();
    for (let i = 1; i <= 8; i++) { await B.page.mouse.move(...atB(0.1 + 0.4 * i / 8, 0.85)); await sleep(30); }
    const cursor = await A.page.waitForFunction(() => {
      const h = document.querySelector('.drawingContainer party-cursors');
      const c = h && h.shadowRoot.querySelector('.c:not(.gone)');
      return c ? { name: c.textContent, left: c.style.left, top: c.style.top } : null;
    }, null, { timeout: 3000 }).then((h) => h.jsonValue()).catch(() => null);
    check('A sees B\'s cursor with B\'s name while B draws', !!cursor && cursor.name === bNick && Math.abs(parseFloat(cursor.top) - 85) < 3, JSON.stringify(cursor));
    const liveLen = await party(A, () => { const l = PartyOnGartic.drawing.live(1516, 848); return l.length ? l[0].length : 0; });
    check('B\'s line drawn on A up to B\'s cursor', liveLen > 7, liveLen + ' numbers in the live line');
    await A.page.screenshot({ path: path.join(OUT, 'cursor-A.png') });
    for (let i = 1; i <= 8; i++) await B.page.mouse.move(...atB(0.5 + 0.4 * i / 8, 0.85));
    await B.page.mouse.up();
    const gone = await A.page.waitForFunction(() => {
      const h = document.querySelector('.drawingContainer party-cursors');
      return !h || !h.shadowRoot.querySelector('.c:not(.gone)');
    }, null, { timeout: 2500 }).then(() => true).catch(() => false);
    check('B\'s cursor goes when B lifts the pen', gone);
    await sleep(1200);
    console.log('A own', await A.page.evaluate(() => __own.join(' ')), 'B own', await B.page.evaluate(() => __own.join(' ')));
    for (const p of [A, B]) await p.page.screenshot({ path: path.join(OUT, 'lines-' + p.name + '.png') });
    console.log('server pieces', JSON.stringify(game.pieces().map((e) => [e.user, e.d, e.tool, e.id, e.kept])));
    const ca = await party(A, () => PartyOnGartic.drawing.count());
    const cb = await party(B, () => PartyOnGartic.drawing.count());
    // Ps On Gartic's pen may send a stroke as several pieces: the same count on both is what matters
    check('both have both lines', ca === cb && ca >= 2, 'A ' + ca + ', B ' + cb);
    const aSeesB = await pixel(A, 0.5, 0.85);
    const bSeesA = await pixel(B, 0.45, 0.3);
    check('A sees B\'s line', aSeesB && aSeesB[0] < 80, JSON.stringify(aSeesB));
    check('B sees A\'s square', bSeesA && bSeesA[0] < 80, JSON.stringify(bSeesA));
    const hidden = await A.page.evaluate(() => PartyOnGartic.gartic.canvas().style.opacity);
    check('Gartic\'s own canvas hidden under ours', hidden === '0');

    // B fills inside A's square with the bucket: the fill must stop at A's lines
    await B.page.click('.draw .tools .tool.fil');
    await B.page.click('.draw .colors .color >> nth=5').catch(() => {});
    const r = await paper(B);
    await B.page.mouse.click(r.x + r.w * 0.45, r.y + r.h * 0.5);
    await sleep(1200);
    const fillPiece = game.pieces({ tool: 8 }).slice(-1)[0];
    check('bucket piece sent by B', !!fillPiece, fillPiece ? fillPiece.bytes + ' bytes' : '');
    const outside = await pixel(A, 0.15, 0.5);
    const inside = await pixel(A, 0.45, 0.5);
    check('fill inside A\'s square, seen by A', inside && !(inside[0] > 240 && inside[1] > 240 && inside[2] > 240), JSON.stringify(inside));
    check('fill stopped at A\'s lines', outside && outside[0] > 240 && outside[1] > 240 && outside[2] > 240, JSON.stringify(outside));

    // A undoes its last piece: gone for B too (the whole square, without Ps On Gartic)
    const before = await party(B, () => PartyOnGartic.drawing.count());
    await press(A, '.draw .tools .tool.undo');
    await sleep(1000);
    const countB = await party(B, () => PartyOnGartic.drawing.count());
    check('A\'s undo reaches B', countB === before - 1, 'B count ' + before + ' -> ' + countB);
    // redo it
    await press(A, '.draw .tools .tool.redo');
    await sleep(1000);
    check('A\'s redo reaches B', (await party(B, () => PartyOnGartic.drawing.count())) === before);

    // A zooms in with Gartic's + key: the map of the paper shows, B's dot on it while B draws, a
    // press on it moves the view (Gartic's own zoom then goes on from there), and a line drawn
    // there lands in the same place for B
    const ra = await paper(A);
    await A.page.mouse.move(ra.x + ra.w * 0.5, ra.y + ra.h * 0.5);
    for (let i = 0; i < 3; i++) { await A.page.keyboard.press('Equal'); await sleep(150); }
    await sleep(500);
    const mapBox = () => A.page.evaluate(() => {
      const b = PartyOnGartic.minimap.box();
      if (!b || !b.isConnected) return null;
      const r = b.getBoundingClientRect();
      const v = b.querySelector('.view').style;
      return { x: r.left, y: r.top, w: r.width, h: r.height, view: [v.left, v.top, v.width, v.height].map(parseFloat),
        zoom: document.querySelector('.draw .core .drawing').style.transform, dots: b.querySelectorAll('.dot').length };
    });
    const m1 = await mapBox();
    check('zoomed in: the map of the paper shows', !!m1 && /scale\(2\.2/.test(m1.zoom), JSON.stringify(m1));
    await press(B, '.draw .tools .tool.pen');
    const rb2 = await paper(B);
    await B.page.mouse.move(rb2.x + rb2.w * 0.15, rb2.y + rb2.h * 0.2);
    await B.page.mouse.down();
    for (let i = 1; i <= 6; i++) { await B.page.mouse.move(rb2.x + rb2.w * (0.15 + 0.02 * i), rb2.y + rb2.h * 0.2); await sleep(60); }
    await sleep(300);
    const m2 = await mapBox();
    check('B\'s dot on A\'s map while B draws', !!m2 && m2.dots === 1, JSON.stringify(m2 && m2.dots));
    await B.page.mouse.up();
    await A.page.mouse.click(m1.x + 3 + (m1.w - 6) * 0.88, m1.y + 3 + (m1.h - 6) * 0.85);
    await sleep(300);
    const m3 = await mapBox();
    check('a press on the map moves the view there', !!m3 && m3.view[0] > 40 && m3.view[1] > 40, JSON.stringify(m3 && m3.view));
    await A.page.screenshot({ path: path.join(OUT, 'map-A.png') });
    await A.page.keyboard.press('Equal');
    await sleep(400);
    const m4 = await mapBox();
    check('Gartic\'s zoom goes on from the moved view', !!m4 && m4.view[0] > 40 && m4.view[1] > 40 && /scale\(2\.6/.test(m4.zoom), JSON.stringify(m4 && [m4.view, m4.zoom]));
    const whiteBefore = await pixel(B, 0.74, 0.72);
    await stroke(A, [[0.68, 0.72], [0.8, 0.72]], 8);
    await sleep(1500);
    const seen = await pixel(B, 0.74, 0.72);
    check('A\'s line drawn zoomed in lands in the same place for B', whiteBefore && whiteBefore[0] > 240 && seen && seen[0] < 80, JSON.stringify([whiteBefore, seen]));
    await A.page.keyboard.press('Digit0');
    await sleep(500);
    check('zoom back to 100%: the map goes', !(await mapBox()));

    // both press Done: Gartic's own album, the party drawing in it once
    for (const p of [A, B]) await press(p, '.draw .bottom .content-button button');
    await game.waitFor((e) => e.kind === 'album-wait', 15000);
    await sleep(1500);
    await A.page.evaluate((hand) => PartyOnGartic.gartic.store().emit(23, { exhibition: hand ? 0 : 1, narration: 0, orientation: 1 }), BY_HAND);
    const album = () => {
      const d = PartyOnGartic.gartic.store().data;
      const pages = (d.timeline || []).filter((x) => x.type === 1 && Array.isArray(x.data));
      const buttons = [...document.querySelectorAll('.book .timeline button')].map((b) => b.textContent.trim()).filter(Boolean);
      return { book: d.bookNum, author: d.bookAuthor && d.bookAuthor.nick, pages: pages.map((x) => x.data.length), party: PartyOnGartic.drawing.all().length, buttons };
    };
    const hostNick = await party(A, () => PartyOnGartic.state.me.nick);
    const lastBook = WITH_BOT ? 0 : 1; // with only party books after it, the first shows as the last
    if (BY_HAND) {
      // the host shows the first page, as with Gartic's button
      await game.waitFor((e) => e.kind === 'book' && e.book === 0, 15000);
      await sleep(800);
      await party(A, () => { const s = PartyOnGartic.gartic.store(); s.emit(9, s.data.timeline.length - 1); });
      await game.waitFor((e) => e.kind === 'book-end' && e.book === 0, 15000);
    } else {
      await game.waitFor((e) => e.kind === 'page' && e.book === 0, 30000);
    }
    await sleep(1500);
    for (const p of [A, B]) {
      const r = await party(p, album);
      check('first book: the whole party drawing, for ' + p.name, r.book === lastBook && r.author === hostNick && r.pages.length === 1 && r.pages[0] === r.party, JSON.stringify(r));
    }
    await sleep(2500);
    await A.page.screenshot({ path: path.join(OUT, 'album-A.png') });
    if (WITH_BOT) {
      await party(A, () => PartyOnGartic.gartic.store().emit(16, 0));
      // B's book: the server goes through it, the album stays on the drawing
      await game.waitFor((e) => e.kind === 'page' && e.book === 1, 15000);
      check('the host\'s extension showed the second book by itself', true);
      await game.waitFor((e) => e.kind === 'next' && e.from === 1, 15000);
      check('and went on to the next book by itself', true);
      await game.waitFor((e) => e.kind === 'book' && e.book === 2, 15000);
      await sleep(1200);
      await party(A, () => { const s = PartyOnGartic.gartic.store(); s.emit(9, s.data.timeline.length - 1); });
      await game.waitFor((e) => e.kind === 'book-end' && e.book === 2, 15000);
      await sleep(800);
      const r = await party(B, album);
      check('the bot\'s book (outside the party) shows as Gartic sent it', r.book === 2 && /Bot/.test(r.author || '') && r.pages.length === 1 && r.pages[0] === 1, JSON.stringify(r));
      await B.page.screenshot({ path: path.join(OUT, 'album-B-bot.png') });
    } else {
      const h = await party(A, album);
      check('the host gets the end of the album, no "next"', !h.buttons.some((t) => /next|prossim/i.test(t)), JSON.stringify(h.buttons));
      if (BY_HAND) {
        await game.waitFor((e) => e.kind === 'next' && e.from === 0, 15000);
        check('the host\'s extension took the server on to B\'s book', true);
        await game.waitFor((e) => e.kind === 'page' && e.book === 1, 15000);
        check('and through it', true);
      } else {
        await game.waitFor((e) => e.kind === 'page' && e.book === 1, 30000);
      }
      await sleep(1500);
      for (const p of [A, B]) {
        const r = await party(p, album);
        check('B\'s book never shows, for ' + p.name, r.book === 1 && r.author === hostNick && r.pages.length === 1 && r.pages[0] === r.party, JSON.stringify(r));
      }
      await B.page.screenshot({ path: path.join(OUT, 'album-B-end.png') });
    }
    check('no panel of our own over the album', await party(B, () => { const h = document.querySelector('party-on-gartic'); return !h || !h.shadowRoot || !h.shadowRoot.querySelector('.album'); }));
  } catch (e) {
    check('run', false, e.message);
    console.log('--- last Gartic events\n' + game.events.slice(-12).map((x) => JSON.stringify(x).slice(0, 200)).join('\n'));
    for (const p of players) await p.page.screenshot({ path: path.join(OUT, 'error-' + p.name + '.png') }).catch(() => {});
  } finally {
    for (const p of players) { console.log(p.logs.slice(-15).join('\n')); await p.ctx.close().catch(() => {}); fs.rmSync(p.dir, { recursive: true, force: true }); }
    game.close();
    await web.close();
    server.kill();
    console.log('--- server\n' + serverLog.join('\n'));
    const bad = results.filter((r) => !r[0]).length;
    console.log(bad ? bad + ' failed' : 'all passed');
    process.exit(bad ? 1 : 0);
  }
})();
