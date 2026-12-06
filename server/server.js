// Party on Gartic: passes each player's lines to the others in the same Gartic room and keeps
// the room's drawing for late joiners and reloads. Gartic itself is never touched here.

const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8790;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_MESSAGE = 4 * 1024 * 1024;      // a big bucket fill is ~1.5 MB
const MAX_PIECES = 60000;                  // per round
const EMPTY_ROOM_MS = 30 * 60 * 1000;
const RATE = { per: 1000, most: 80 };      // messages per second per connection
const CURSOR_MS = 60;                      // the cursors of a room go out together, this often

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
  log('room', room.id, 'for', code);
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

const wss = new WebSocketServer({ host: HOST, port: PORT, maxPayload: MAX_MESSAGE });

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
      log('hello', room.id, me.nick, me.host ? '(host)' : '', me.solo ? '(solo: ' + me.solo + ')' : '');
      state(room, ws);
      members(room);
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

log('Party on Gartic server on ws://' + HOST + ':' + PORT);
