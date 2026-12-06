// Party on Gartic: passes each player's lines to the others in the same Gartic room and keeps
// the room's drawing for late joiners and reloads. Gartic itself is never touched here.
// It also keeps the hosts' latecomer links: GET /<id> (or /j/<id>, the first ones) sends whoever opens one to the Gartic
// room the host's extension says is open for them.

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8790;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_MESSAGE = 4 * 1024 * 1024;      // a big bucket fill is ~1.5 MB
const MAX_PIECES = 60000;                  // per round
const EMPTY_ROOM_MS = 30 * 60 * 1000;
const RATE = { per: 1000, most: 80 };      // messages per second per connection
const CURSOR_MS = 60;                      // the cursors of a room go out together, this often
const LINKS_FILE = process.env.LINKS_FILE || path.join(__dirname, 'links.json');
// who may connect: the extension's service worker, or Gartic's page
const ORIGIN_OK = (o) => !o || /^chrome-extension:\/\//.test(o) || /^https:\/\/([a-z0-9-]+\.)?garticphone\.com$/.test(o);

const rooms = new Map();  // id -> room
const codes = new Map();  // Gartic room code -> room id
let nextRoom = 1;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function roomFor(code) {
  const id = codes.get(code);
  if (id && rooms.has(id)) return rooms.get(id);
  const room = { id: nextRoom++, codes: new Set([code]), party: false, round: 0, members: new Map(), pieces: [], seq: 0, blocked: new Set(), emptySince: 0, cursors: new Map() };
  rooms.set(room.id, room);
  codes.set(code, room.id);
  log('room', room.id);
  return room;
}

// the name of the extension that keeps a player drawing alone ('' if none)
const soloOf = (v) => (typeof v === 'string' ? v.slice(0, 40) : v ? 'another extension' : '');
const memberList = (room) => [...room.members.values()].map((m) => ({ a: m.a, nick: m.nick, host: m.host, solo: m.solo }));
const visible = (room) => room.pieces.filter((p) => !room.blocked.has(p.a));

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
}
function toAll(room, msg, except = null) {
  const text = JSON.stringify(msg);
  for (const m of room.members.values()) if (m.ws !== except) send(m.ws, text);
}
function state(room, ws = null) {
  const msg = { type: 'state', party: room.party, round: room.round, members: memberList(room), blocked: [...room.blocked], pieces: room.party ? visible(room) : [] };
  if (ws) send(ws, msg); else toAll(room, msg);
}
const members = (room) => toAll(room, { type: 'members', members: memberList(room) });

// ----- latecomer links: id -> { hash of the host's secret, target room, language } -----

const links = new Map();
try { for (const [id, l] of Object.entries(JSON.parse(fs.readFileSync(LINKS_FILE, 'utf8')))) links.set(id, { hash: l.hash, target: null, lang: l.lang || 'en', at: l.at || 0 }); } catch { /* none yet */ }
let saving = 0;
function saveLinks() {
  if (saving) return;
  saving = setTimeout(() => {
    saving = 0;
    const out = {};
    for (const [id, l] of links) out[id] = { hash: l.hash, lang: l.lang, at: l.at };
    fs.writeFile(LINKS_FILE, JSON.stringify(out), () => {});
  }, 2000);
}
const hashOf = (secret) => crypto.createHash('sha256').update(secret).digest('hex');

function setLink(m) {
  if (typeof m.id !== 'string' || !/^[a-z0-9]{6,16}$/.test(m.id) || typeof m.secret !== 'string' || m.secret.length < 16 || m.secret.length > 64) return false;
  const hash = hashOf(m.secret);
  let l = links.get(m.id);
  if (!l) { l = { hash, target: null, lang: 'en', at: 0 }; links.set(m.id, l); log('link', m.id); }
  if (l.hash !== hash) return false;
  l.target = typeof m.target === 'string' && /^[0-9A-Za-z_-]{6,40}$/.test(m.target) ? m.target : null;
  if (typeof m.lang === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(m.lang)) l.lang = m.lang.toLowerCase();
  l.at = Date.now();
  saveLinks();
  return true;
}

const PAGE = (title, text, again) => '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
  + (again ? '<meta http-equiv="refresh" content="' + again + '">' : '') + '<title>' + title + '</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;'
  + 'font:16px/1.4 system-ui,sans-serif;background:#6e46d5;color:#fff;text-align:center}main{max-width:340px;padding:24px}b{display:block;font-size:20px;margin-bottom:8px}'
  + 'small{display:block;opacity:.75;margin-bottom:18px}</style></head><body><main><small>Party on Gartic · Gartic Phone</small><b>' + title + '</b>' + text + '</main></body></html>';

// the privacy policy, for the Chrome Web Store listing: keep it true to what the code does
const PRIVACY = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Privacy | Party on Gartic</title><style>'
  + 'body{margin:0;font:17px/1.6 system-ui,sans-serif;color:#241452;background:#f6f3ff}header{background:#6e46d5;color:#fff;padding:28px 22px}header div,main{max-width:720px;margin:0 auto}'
  + 'header small{opacity:.8}h1{margin:4px 0 0;font-size:34px;line-height:1.1}main{padding:8px 22px 56px}h2{font-size:20px;margin:30px 0 6px}li{margin:6px 0}ul{padding-left:1.2em}'
  + '.short{background:#fff;border:2px solid #241452;border-radius:8px;padding:14px 18px;font-weight:600;margin-top:22px}footer{opacity:.7;font-size:15px;margin-top:36px}</style></head><body>'
  + '<header><div><small>Party on Gartic · Gartic Phone</small><h1>Privacy</h1></div></header><main>'
  + '<p>Party on Gartic, the Chrome extension for Gartic Phone. Last updated 6 December 2026.</p>'
  + '<p class="short">No account, no analytics, no ads. Nothing is sold or shared. What the extension sends goes only to Gartic Phone and to its own small server, and only for the two things it does.</p>'
  + '<h2>Where it runs</h2><p>Only on garticphone.com and its subdomains. The only permission it asks Chrome for is storage, for the server\'s address and the Party mode switch, kept in your browser.</p>'
  + '<h2>Latecomers</h2><p>Only for a host who turns it on in a Masterpiece.</p><ul>'
  + '<li>The extension keeps the host\'s link (an id and a secret) and its switch in your browser, in Gartic Phone\'s site data.</li>'
  + '<li>It tells the server the link\'s id and secret, the code of the Gartic room the link should send people to, and the language. The server keeps the id, a hash of the secret, the language and when the link was last used. The room code stays only in its memory, while the link needs it.</li>'
  + '<li>Whoever opens the link is sent on to that room. Nothing is kept about them.</li>'
  + '<li>The host\'s extension connects to Gartic Phone\'s game servers the way Gartic\'s own page does, to run rooms for latecomers under the host\'s nickname and avatar, and brings their drawings back to the host\'s album. This goes only between the host\'s browser and Gartic Phone.</li></ul>'
  + '<h2>Party mode</h2><p>Off unless you turn it on in the extension\'s popup.</p><ul>'
  + '<li>In a Gartic room, the extension sends the server the room\'s code, your player number and nickname in that room, whether you are the host, which other extension keeps you drawing alone if one does, and, while you draw, your lines and where your pen is.</li>'
  + '<li>The server passes them to the others in the same room who have Party mode on, and keeps the round\'s drawing in memory so whoever reloads gets it back. A room is forgotten 30 minutes after everyone has left.</li></ul>'
  + '<h2>The connection</h2><p>The extension connects to the server only when one of the two needs it. The server is reached through Cloudflare, which sees your IP address as with any website. The server\'s logs have times, room numbers, link ids and the name of the browser. No names, no room codes, no drawings, and your IP address isn\'t kept.</p>'
  + '<h2>Questions</h2><p>Ask through the support tab of the extension\'s Chrome Web Store page.</p>'
  + '<footer>Party on Gartic · Made by synaps3s · An independent fan project, not made by, endorsed by or connected with Gartic Phone.</footer></main></body></html>';

const server = http.createServer((req, res) => {
  const where = (req.url || '').split('?')[0];
  if (req.method === 'GET' && /^\/privacy\/?$/.test(where)) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=3600' });
    res.end(PRIVACY);
    return;
  }
  const m = /^\/(?:j\/)?([a-z0-9]{6,16})\/?$/.exec(where);
  if (req.method !== 'GET' || !m) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); return; }
  const l = links.get(m[1]);
  res.setHeader('cache-control', 'no-store');
  if (l && l.target) {
    res.writeHead(302, { location: 'https://garticphone.com/' + l.lang + '/' + l.target });
    res.end();
    return;
  }
  res.writeHead(l ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
  res.end(l ? PAGE('Not open right now', 'The game you were invited to isn\'t taking players at the moment. This page tries again by itself.', 4)
    : PAGE('Link not found', 'Ask for the link again.'));
});
server.listen(PORT, HOST);

const wss = new WebSocketServer({ server, maxPayload: MAX_MESSAGE, verifyClient: ({ origin }) => ORIGIN_OK(origin) });

wss.on('connection', (ws, req) => {
  let room = null;
  let me = null;
  const sent = [];

  ws.on('message', (raw) => {
    const now = Date.now();
    while (sent.length && now - sent[0] > RATE.per) sent.shift();
    if (sent.length >= RATE.most) return;
    sent.push(now);

    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.type !== 'string') return;

    if (m.type === 'hello') {
      if (typeof m.room !== 'string' || !m.room || !m.user) return;
      if (room) leave();
      room = roomFor(m.room.slice(0, 64));
      me = { ws, a: String(m.user.a || '').slice(0, 40), nick: String(m.user.nick || '').slice(0, 40), host: !!m.host, solo: soloOf(m.solo) };
      room.members.set(ws, me);
      room.emptySince = 0;
      log('hello', room.id, me.host ? '(host)' : '', me.solo ? '(solo: ' + me.solo + ')' : '');
      state(room, ws);
      members(room);
      return;
    }
    if (m.type === 'late') {
      // the host's extension says where its latecomer link goes now
      send(ws, { type: 'late', ok: setLink(m) });
      return;
    }
    if (!room || !me) return;

    switch (m.type) {
      case 'me': {
        // host or solo changed (Gartic passes the crown when the host leaves)
        me.host = !!m.host;
        me.solo = soloOf(m.solo);
        members(room);
        break;
      }
      case 'codes': {
        // a new invite code for the same room
        if (!me.host || !Array.isArray(m.codes)) break;
        for (const c of m.codes) if (typeof c === 'string' && c) { room.codes.add(c); codes.set(c, room.id); }
        break;
      }
      case 'party': {
        if (!me.host || room.party === !!m.on) break;
        room.party = !!m.on;
        log('party', room.id, room.party ? 'on' : 'off');
        state(room);
        break;
      }
      case 'round': {
        // a new game: a new drawing
        if (!me.host) break;
        room.round++;
        room.pieces = [];
        room.seq = 0;
        room.cursors.clear();
        log('round', room.id, room.round);
        state(room);
        break;
      }
      case 'piece': {
        if (!room.party || me.solo || room.blocked.has(me.a)) break;
        const kind = m.kind;
        if (kind === 'undo') {
          // also a live line that never got finished
          const key = +m.id;
          room.pieces = room.pieces.filter((p) => !(p.a === me.a && p.v[1] === key));
          toAll(room, { type: 'undo', a: me.a, id: key }, ws);
          break;
        }
        if (!Array.isArray(m.v) || typeof m.v[0] !== 'number' || typeof m.v[1] !== 'number') break;
        if (kind === 'live') { toAll(room, { type: 'piece', kind, a: me.a, nick: me.nick, v: m.v }, ws); break; }
        if (kind !== 'final') break;
        if (room.pieces.length >= MAX_PIECES) break;
        const at = room.pieces.findIndex((p) => p.a === me.a && p.v[1] === m.v[1]);
        const piece = { seq: ++room.seq, a: me.a, nick: me.nick, v: m.v };
        if (at >= 0) room.pieces.splice(at, 1);
        room.pieces.push(piece);
        toAll(room, { type: 'piece', kind, seq: piece.seq, a: me.a, nick: me.nick, v: m.v }, ws);
        break;
      }
      case 'remove': {
        // the host takes someone's lines off the drawing, and keeps them off
        if (!me.host || typeof m.a !== 'string') break;
        room.blocked.add(m.a);
        log('removed', room.id, m.a);
        toAll(room, { type: 'removed', a: m.a });
        break;
      }
      case 'allow': {
        if (!me.host || typeof m.a !== 'string') break;
        room.blocked.delete(m.a);
        state(room);
        break;
      }
      case 'cursor': {
        // where someone's pen is while they draw (fractions of the paper); up: they lifted it
        if (!room.party || me.solo || room.blocked.has(me.a)) break;
        if (m.up) { room.cursors.set(me.a, { a: me.a, up: 1 }); break; }
        const x = +m.x, y = +m.y;
        if (!Number.isFinite(x) || !Number.isFinite(y)) break;
        const clamp = (v) => Math.round(Math.min(1.05, Math.max(-0.05, v)) * 1e4) / 1e4;
        room.cursors.set(me.a, { a: me.a, x: clamp(x), y: clamp(y) });
        break;
      }
    }
  });

  function leave() {
    if (!room) return;
    room.members.delete(ws);
    if (me && [...room.members.values()].every((x) => x.a !== me.a)) room.cursors.set(me.a, { a: me.a, up: 1 });
    if (!room.members.size) room.emptySince = Date.now();
    else members(room);
    room = null;
    me = null;
  }

  ws.on('close', leave);
  ws.on('error', () => {});
});

// the cursors that moved, to everyone in the room in one message
setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.cursors.size) continue;
    const list = [...room.cursors.values()];
    room.cursors.clear();
    if (room.members.size) toAll(room, { type: 'cursors', list });
  }
}, CURSOR_MS);

// keeps the extensions' service workers awake, and drops rooms nobody is in
setInterval(() => {
  for (const c of wss.clients) send(c, { type: 'ping' });
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (room.members.size || !room.emptySince || now - room.emptySince < EMPTY_ROOM_MS) continue;
    for (const c of room.codes) if (codes.get(c) === id) codes.delete(c);
    rooms.delete(id);
  }
}, 20000);

log('Party on Gartic server on http and ws://' + HOST + ':' + PORT);
