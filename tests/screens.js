// Pictures for the Chrome Web Store, 1280x800, on the bench's Gartic with the real server (the
// address in extension/config.js). Run: node tests/screens.js  ->  tests/output/store/
// Two games, as the two things are apart: a Masterpiece with Latecomers on and Party mode off,
// then two players with Party mode on drawing a small scene together.
// The latecomer's book at the end of the album is the real injection, with the bot's room left out:
// the bench's Gartic has one room, so the room is put where the bot would have opened it.

const fs = require('fs');
const os = require('os');
const path = require('path');
const BENCH = process.env.GARTIC_BENCH || path.join(__dirname, '..', '..', 'strumenti', 'banco-gartic');
const OUT = path.join(__dirname, 'output', 'store');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(path.join(BENCH, 'node_modules', 'playwright-core'));
const { Recording } = require(path.join(BENCH, 'lib', 'recording'));
const { FakeGartic } = require(path.join(BENCH, 'lib', 'fake-gartic'));
const { startWeb, SOCKET_HOST } = require(path.join(BENCH, 'lib', 'web'));

const EXTENSION = path.join(__dirname, '..', 'extension');
const SERVER_HOST = (() => {
  const m = /PARTY_SERVER\s*=\s*'wss?:\/\/([^/']+)/.exec(fs.readFileSync(path.join(EXTENSION, 'config.js'), 'utf8'));
  return m ? m[1] : null;
})();
const W = 1280, H = 800;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let playing = false;

async function player(web, nick, partyMode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-shot-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: true, ignoreDefaultArgs: ['--disable-extensions'], ignoreHTTPSErrors: true,
    viewport: { width: W, height: H }, deviceScaleFactor: 1,
    args: ['--enable-unsafe-extension-debugging', `--host-resolver-rules=MAP garticphone.com 127.0.0.1:${web.port}, MAP ${SOCKET_HOST} 127.0.0.1:${web.port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ${SERVER_HOST}`, '--ignore-certificate-errors'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: EXTENSION });
  const isOurs = (w) => w.url().includes(id);
  const sw = ctx.serviceWorkers().find(isOurs) || await ctx.waitForEvent('serviceworker', { predicate: isOurs, timeout: 5000 });
  if (partyMode) await sw.evaluate(() => chrome.storage.local.set({ partyMode: true }));
  const ours = (u) => u.hostname === 'garticphone.com' || u.hostname === SOCKET_HOST;
  await ctx.route((u) => /^https?:/.test(u.protocol) && !ours(u), (r) => r.abort('blockedbyclient').catch(() => {}));
  // the bench's Gartic has one room: once the game is on, a bot asking for a new one would land
  // in the players' room
  await ctx.route((u) => u.pathname.startsWith('/api/server'), (r) => (playing ? r.abort('blockedbyclient') : r.continue()).catch(() => {}));
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('pageerror', () => {});
  await sleep(500);
  await page.goto('https://garticphone.com/');
  await page.waitForSelector('input', { timeout: 15000 });
  await page.fill('input', nick);
  await page.click('button:has-text("START")');
  await page.waitForSelector('.lobby', { timeout: 15000 });
  return { nick, ctx, page, dir };
}

const run = (p, fn, arg) => p.page.evaluate(fn, arg);
const press = (p, sel) => p.page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const shot = (p, name) => p.page.screenshot({ path: path.join(OUT, name + '.png') });

async function paper(p) {
  return p.page.evaluate(() => {
    const c = document.querySelector('.draw .core .drawingContainer party-paper') || document.querySelector('.draw .core .drawingContainer canvas');
    const r = c.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
}
const colour = (p, n) => p.page.click(`.draw .colors .color >> nth=${n}`).catch(() => {});
const size = (p, n) => p.page.click(`.draw .thickness >> nth=${n}`).catch(() => {});
const tool = (p, t) => press(p, `.draw .tools .tool.${t}`);

// a line through points (fractions of the paper); keep: leave the pen down at the end
async function line(p, pts, { steps = 6, wait = 8, keep = false } = {}) {
  const r = await paper(p);
  const at = ([fx, fy]) => [r.x + r.w * fx, r.y + r.h * fy];
  await p.page.mouse.move(...at(pts[0]));
  await p.page.mouse.down();
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    for (let i = 1; i <= steps; i++) { await p.page.mouse.move(...at([a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps])); if (wait) await sleep(wait); }
  }
  if (!keep) await p.page.mouse.up();
}
const RATIO = 848 / 1516;
const circle = (cx, cy, r, n = 28, from = 0, to = 1) => Array.from({ length: n + 1 }, (_, i) => {
  const a = Math.PI * 2 * (from + (to - from) * i / n);
  return [cx + Math.cos(a) * r * RATIO, cy + Math.sin(a) * r];
});
const curve = (pts, n = 6) => {
  const out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
    for (let i = 0; i < n; i++) {
      const t = i / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
// Gartic's palette, in order
const C = { black: 0, grey: 1, blue: 2, white: 3, light: 4, sky: 5, forest: 6, wine: 7, brown: 8, green: 9, red: 10, orange: 11, ochre: 12, berry: 13, salmon: 14, yellow: 15, pink: 16, rose: 17 };

// a latecomer's drawing in Gartic's format: [tool, id, [colour, size, alpha], x, y, dx, dy, ...]
function latecomerDrawing() {
  const pen = (id, col, sz, pts) => {
    const abs = pts.map(([x, y]) => [Math.round(x * 1516), Math.round(y * 848)]);
    const v = [1, id, [col, sz, 10], abs[0][0], abs[0][1]];
    for (let i = 1; i < abs.length; i++) v.push(abs[i][0] - abs[i - 1][0], abs[i][1] - abs[i - 1][1]);
    return v;
  };
  const head = circle(0.5, 0.52, 0.27, 48);
  const earL = [[0.40, 0.33], [0.405, 0.14], [0.465, 0.27]];
  const earR = [[0.535, 0.27], [0.595, 0.14], [0.60, 0.33]];
  const eyeL = circle(0.45, 0.48, 0.035, 16), eyeR = circle(0.55, 0.48, 0.035, 16);
  const nose = [[0.49, 0.56], [0.51, 0.56], [0.50, 0.585], [0.49, 0.56]];
  const mouth = curve([[0.46, 0.62], [0.48, 0.65], [0.50, 0.62], [0.52, 0.65], [0.54, 0.62]], 4);
  return [
    pen(1, '#000000', 10, head), pen(2, '#000000', 10, earL), pen(3, '#000000', 10, earR),
    pen(4, '#000000', 12, eyeL), pen(5, '#000000', 12, eyeR), pen(6, '#FF008F', 10, nose), pen(7, '#000000', 6, mouth),
    pen(8, '#000000', 5, [[0.40, 0.57], [0.30, 0.55]]), pen(9, '#000000', 5, [[0.40, 0.60], [0.30, 0.62]]),
    pen(10, '#000000', 5, [[0.60, 0.57], [0.70, 0.55]]), pen(11, '#000000', 5, [[0.60, 0.60], [0.70, 0.62]]),
    pen(12, '#FFC200', 14, curve([[0.15, 0.85], [0.3, 0.82], [0.5, 0.86], [0.7, 0.82], [0.85, 0.85]], 6)),
  ];
}

const box = (p) => p.page.evaluate(() => { const h = document.querySelector('party-on-gartic'); const b = h && h.shadowRoot.querySelector('.late'); return b ? b.textContent : ''; });
async function latecomersOn(p) {
  await run(p, () => { const h = document.querySelector('party-on-gartic'); const s = h && h.shadowRoot.querySelector('.late .switch'); if (s && !s.classList.contains('on')) s.click(); });
  await p.page.waitForFunction(() => { const h = document.querySelector('party-on-gartic'); const b = h && h.shadowRoot.querySelector('.late'); return b && /\/[a-z0-9]{8}/.test(b.textContent); }, null, { timeout: 8000 });
  return run(p, () => (JSON.parse(localStorage.getItem('partyOnGartic.late') || '{}').id || null));
}
async function begin(A, B, paperSel) {
  playing = true;
  await A.page.click('.lobby button:has-text("START")');
  const yes = A.page.locator('button:has-text("YES") >> visible=true').first();
  try { await yes.waitFor({ state: 'visible', timeout: 3000 }); await sleep(300); await yes.click(); } catch (_) {}
  await A.page.waitForSelector(paperSel, { timeout: 15000 });
  await B.page.waitForSelector(paperSel, { timeout: 15000 });
  await sleep(1500);
}
async function bench() {
  playing = false;
  const recording = new Recording();
  const game = new FakeGartic({ modes: recording.modes(), bots: 0, botsAfter: 2, screens: [5], turnMs: 600000 });
  const web = await startWeb({ recording, game });
  return { game, web, players: [] };
}
async function close({ game, web, players }) {
  for (const p of players) { await p.ctx.close().catch(() => {}); fs.rmSync(p.dir, { recursive: true, force: true }); }
  game.close();
  await web.close();
}
const lateIds = [];

// Latecomers, Party mode off: a plain Masterpiece picked from Gartic's own list
async function latecomers() {
  const b = await bench();
  const { game, players } = b;
  try {
    const A = await player(b.web, 'Mia', false);
    players.push(A);
    const B = await player(b.web, 'Leo', false);
    players.push(B);
    await sleep(1500);
    if (await A.page.$('.lobby .party-tile')) throw new Error('Party tile with Party mode off');
    if (!(await run(A, () => PartyOnGartic.gartic.pickGame(PartyOnGartic.gartic.MASTERPIECE)))) throw new Error('no Masterpiece');
    await A.page.waitForFunction(() => { const h = document.querySelector('party-on-gartic'); return h && h.shadowRoot.querySelector('.late'); }, null, { timeout: 8000 });
    lateIds.push(await latecomersOn(A));
    await A.page.mouse.move(W - 2, H - 2);
    await sleep(1200);
    await shot(A, '1-latecomers-lobby');

    await begin(A, B, '.draw .core .drawingContainer canvas');
    // the room the bot opened, with Zoe in it, drawing
    await run(A, ([data]) => {
      const L = PartyOnGartic.late.state();
      const zoe = { id: 2, nick: 'Zoe', avatar: 11, owner: false, viewer: false, points: 0, change: 0, alert: false };
      const book = { num: 1, author: zoe, ended: true, items: [{ id: 0, user: zoe, type: 1, data, active: true, block: false }] };
      L.rooms.push({ started: true, collected: true, timer: 0, turn: true, doneAtTurn: false, bot: { closed: false, finished: false, code: '0ZOE0001', books: [book], people: () => 1, close() { this.closed = true; }, done() {}, start() {} } });
    }, [latecomerDrawing()]);

    // Mia's own drawing: the house, the tree, the sun; Leo draws his
    await colour(A, C.green); await size(A, 4);
    await line(A, curve([[-0.02, 0.80], [0.22, 0.73], [0.5, 0.71], [0.78, 0.74], [1.02, 0.81]], 8));
    await colour(A, C.black); await size(A, 2);
    await line(A, [[0.30, 0.47], [0.30, 0.72], [0.48, 0.72], [0.48, 0.47], [0.30, 0.47]]);
    await colour(A, C.wine);
    await line(A, [[0.28, 0.48], [0.39, 0.27], [0.50, 0.48], [0.28, 0.48]]);
    await colour(A, C.black);
    await line(A, [[0.37, 0.72], [0.37, 0.58], [0.41, 0.58], [0.41, 0.72]]);
    await line(A, [[0.43, 0.53], [0.465, 0.53], [0.465, 0.6], [0.43, 0.6], [0.43, 0.53]]);
    await colour(B, C.blue); await size(B, 3);
    await line(B, circle(0.5, 0.5, 0.3, 36));
    await line(B, curve([[0.4, 0.6], [0.5, 0.68], [0.6, 0.6]], 6));
    await colour(A, C.brown); await size(A, 3);
    await line(A, [[0.66, 0.73], [0.66, 0.56]]);
    await colour(A, C.forest); await size(A, 2);
    await line(A, circle(0.66, 0.47, 0.11));
    await tool(A, 'fil');
    const fill = async (col, fx, fy) => { await colour(A, col); const r = await paper(A); await A.page.mouse.click(r.x + r.w * fx, r.y + r.h * fy); await sleep(900); };
    await fill(C.orange, 0.33, 0.66);
    await fill(C.red, 0.39, 0.42);
    await fill(C.green, 0.66, 0.45);
    await tool(A, 'pen');
    await colour(A, C.yellow); await size(A, 3);
    await line(A, circle(0.84, 0.2, 0.08), { keep: true, wait: 20 });
    await sleep(500);
    await shot(A, '2-latecomers-drawing');
    await A.page.mouse.up();
    await sleep(800);

    for (const p of [A, B]) await press(p, '.draw .bottom .content-button button');
    await game.waitFor((e) => e.kind === 'album-wait', 15000);
    await sleep(1500);
    await run(A, () => PartyOnGartic.gartic.store().emit(23, { exhibition: 1, narration: 0, orientation: 1 }));
    await A.page.waitForFunction(() => { const d = PartyOnGartic.gartic.store().data; return d.bookAuthor && d.bookAuthor.nick === 'Zoe'; }, null, { timeout: 60000 });
    await A.page.mouse.move(W - 2, H - 2);
    await sleep(5500);
    await shot(A, '3-latecomers-album');
  } catch (e) {
    console.log('FAIL latecomers', e.message);
    for (const p of players) await p.page.screenshot({ path: path.join(OUT, 'error-' + p.nick + '.png') }).catch(() => {});
  } finally {
    await close(b);
  }
}

// Party mode on for both: the Party tile, one drawing together, the map, the album
async function party() {
  const b = await bench();
  const { game, players } = b;
  try {
    const A = await player(b.web, 'Mia', true);
    players.push(A);
    const B = await player(b.web, 'Leo', true);
    players.push(B);
    await A.page.waitForSelector('.lobby .party-tile', { timeout: 8000 });
    await A.page.waitForFunction(() => PartyOnGartic.net.open() && PartyOnGartic.state.members.length === 2, null, { timeout: 15000 });
    await A.page.click('.lobby .party-tile .game');
    await A.page.waitForFunction(() => PartyOnGartic.state.party, null, { timeout: 8000 });
    await B.page.waitForFunction(() => PartyOnGartic.state.party, null, { timeout: 5000 });
    await A.page.mouse.move(W - 2, H - 2);
    await sleep(1200);
    await shot(A, '4-party-lobby');

    await begin(A, B, '.draw .core party-paper');

    // the scene: Mia the hill, the house and the tree, Leo the sun, the colours and the cloud
    await colour(A, C.green); await size(A, 4);
    await line(A, curve([[-0.02, 0.80], [0.22, 0.73], [0.5, 0.71], [0.78, 0.74], [1.02, 0.81]], 8));
    await colour(B, C.yellow); await size(B, 3);
    await line(B, circle(0.84, 0.2, 0.08));
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * 2 * i / 8;
      await line(B, [[0.84 + Math.cos(a) * 0.11 * RATIO, 0.2 + Math.sin(a) * 0.11], [0.84 + Math.cos(a) * 0.16 * RATIO, 0.2 + Math.sin(a) * 0.16]], { steps: 3 });
    }
    await colour(A, C.black); await size(A, 2);
    await line(A, [[0.30, 0.47], [0.30, 0.72], [0.48, 0.72], [0.48, 0.47], [0.30, 0.47]]);
    await colour(A, C.wine);
    await line(A, [[0.28, 0.48], [0.39, 0.27], [0.50, 0.48], [0.28, 0.48]]);
    await colour(A, C.black);
    await line(A, [[0.37, 0.72], [0.37, 0.58], [0.41, 0.58], [0.41, 0.72]]);
    await line(A, [[0.43, 0.53], [0.465, 0.53], [0.465, 0.6], [0.43, 0.6], [0.43, 0.53]]);
    await colour(A, C.brown); await size(A, 3);
    await line(A, [[0.66, 0.73], [0.66, 0.56]]);
    await colour(A, C.forest); await size(A, 2);
    await line(A, circle(0.66, 0.47, 0.11));
    // Leo fills with Gartic's bucket, which stops at Mia's lines
    await tool(B, 'fil');
    const fill = async (col, fx, fy) => { await colour(B, col); const r = await paper(B); await B.page.mouse.click(r.x + r.w * fx, r.y + r.h * fy); await sleep(900); };
    await fill(C.orange, 0.33, 0.66);
    await fill(C.red, 0.39, 0.42);
    await fill(C.green, 0.66, 0.45);
    await fill(C.sky, 0.45, 0.52);
    await fill(C.yellow, 0.84, 0.2);
    await tool(B, 'pen');
    await colour(B, C.sky); await size(B, 3);
    const cloud = curve([[0.12, 0.26], [0.13, 0.18], [0.19, 0.15], [0.24, 0.11], [0.31, 0.14], [0.35, 0.21], [0.33, 0.27], [0.12, 0.26]], 6);
    await line(B, cloud.slice(0, Math.floor(cloud.length * 0.7)), { keep: true, wait: 25 });
    await sleep(500);
    await A.page.mouse.move(W - 2, H - 2);
    await shot(A, '5-party-drawing-together');
    await line(B, cloud.slice(Math.floor(cloud.length * 0.7) - 1), { wait: 10 });
    await sleep(1500);

    // zoomed in, with the map
    const ra = await paper(A);
    await A.page.mouse.move(ra.x + ra.w * 0.4, ra.y + ra.h * 0.55);
    for (let i = 0; i < 3; i++) { await A.page.keyboard.press('Equal'); await sleep(200); }
    await sleep(600);
    await colour(B, C.pink); await size(B, 1);
    const flowers = [[0.12, 0.84], [0.2, 0.8], [0.86, 0.84]];
    for (const [fx, fy] of flowers) await line(B, circle(fx, fy, 0.018, 10), { steps: 2, wait: 0 });
    await line(B, circle(0.93, 0.86, 0.018, 10), { steps: 2, wait: 30, keep: true });
    await sleep(400);
    await shot(A, '6-party-zoom-map');
    await B.page.mouse.up();
    await A.page.keyboard.press('Digit0');
    await sleep(800);

    // Done: Gartic's own album, the drawing in it once
    for (const p of [A, B]) await press(p, '.draw .bottom .content-button button');
    await game.waitFor((e) => e.kind === 'album-wait', 15000);
    await sleep(1500);
    await run(A, () => PartyOnGartic.gartic.store().emit(23, { exhibition: 1, narration: 0, orientation: 1 }));
    await game.waitFor((e) => e.kind === 'page' && e.book === 0, 30000);
    await sleep(4000);
    await A.page.mouse.move(W - 2, H - 2);
    await shot(A, '7-party-album');
  } catch (e) {
    console.log('FAIL party', e.message);
    for (const p of players) await p.page.screenshot({ path: path.join(OUT, 'error-' + p.nick + '.png') }).catch(() => {});
  } finally {
    await close(b);
  }
}

(async () => {
  if (!SERVER_HOST) throw new Error('no address in extension/config.js');
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.png')) fs.rmSync(path.join(OUT, f));
  if (process.env.SHOTS !== 'party') await latecomers();
  if (process.env.SHOTS !== 'latecomers') await party();
  console.log('late ids', lateIds.join(' '));
  process.exit(0);
})();
