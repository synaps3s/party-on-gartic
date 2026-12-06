'use strict';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const W = 640, H = 360;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { ink: '#22184d', violet: '#6b3fe6', sun: '#ffb81f', mint: '#17c59f', pink: '#ff4d88', sky: '#3d8bff', orange: '#ff7a2f' };


/* Drawings are SVG paths turned into points, so they replay stroke by stroke like Gartic's album. */

const probe = document.createElementNS(NS, 'svg');
probe.setAttribute('aria-hidden', 'true');
probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
document.body.append(probe);

function sample(d, step = 5) {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  probe.append(p);
  const len = p.getTotalLength();
  const pts = [];
  for (let l = 0; l < len; l += step) { const q = p.getPointAtLength(l); pts.push([q.x, q.y]); }
  const e = p.getPointAtLength(len);
  pts.push([e.x, e.y]);
  p.remove();
  return pts;
}

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const rays = (cx, cy, r1, r2, n, off = 0) => Array.from({ length: n }, (_, i) => {
  const a = off + i * 2 * Math.PI / n;
  const pt = (r) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M${pt(r1)}L${pt(r2)}`;
});
const build = (list) => list.map(([c, w, d]) => ({ c, w, pts: sample(d) }));

function drawStroke(ctx, s, n = s.pts.length) {
  const p = s.pts;
  if (!n) return;
  ctx.strokeStyle = ctx.fillStyle = s.c;
  ctx.lineWidth = s.w;
  if (n === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], s.w / 2, 0, Math.PI * 2); ctx.fill(); return; }
  ctx.beginPath();
  ctx.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(p[i][0], p[i][1]);
  ctx.stroke();
}

function surface(canvas, paint) {
  const ctx = canvas.getContext('2d');
  const s = {
    ctx,
    fit() {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      paint();
    },
    clear() { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); },
    at(e) { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; },
  };
  new ResizeObserver(s.fit).observe(canvas);
  return s;
}


/* Players */

const FACES = [
  '<circle cx="12" cy="14" r="1.8"/><circle cx="20" cy="14" r="1.8"/><path d="M11.5 19q4.5 4.5 9 0" fill="none" stroke-width="2.2"/>',
  '<circle cx="12" cy="14" r="1.8"/><circle cx="20" cy="14" r="1.8"/><circle cx="16" cy="21" r="2.5"/>',
  '<circle cx="11.5" cy="14" r="3.2" fill="#fff" stroke-width="1.8"/><circle cx="20.5" cy="14" r="3.2" fill="#fff" stroke-width="1.8"/><path d="M14.7 14h2.6M12.5 20.5h7" fill="none" stroke-width="2"/>',
  '<path d="M10 14h4" fill="none" stroke-width="2.2"/><circle cx="20" cy="14" r="1.8"/><path d="M11.5 19q4.5 4.5 9 0" fill="none" stroke-width="2.2"/>',
  '<circle cx="12" cy="14" r="1.8"/><circle cx="20" cy="14" r="1.8"/><path d="M12 19h8" fill="none" stroke-width="2.2"/><path d="M15.2 19.4q1.6 4.2 3.2 0" fill="#ff4d88" stroke-width="1.4"/>',
  '<path d="M10 15q2-3.2 4 0M18 15q2-3.2 4 0" fill="none" stroke-width="2"/><path d="M11 18.5h10q0 5.5-5 5.5t-5-5.5z" fill="#fff" stroke-width="2" stroke-linejoin="round"/>',
];

function avatar(c, face) {
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.4" fill="${c}" stroke="#22184d" stroke-width="2.4"/>`
    + `<g fill="#22184d" stroke="#22184d" stroke-linecap="round">${FACES[face]}</g></svg>`;
}

const DOODLES = {
  mia: () => [
    [C.sun, 9, circle(320, 180, 78)],
    ...rays(320, 180, 100, 126, 8).map((d) => [C.sun, 8, d]),
    [C.ink, 7, 'M248 160L392 160'],
    [C.ink, 9, 'M258 160Q258 194 286 194Q312 194 312 160'],
    [C.ink, 9, 'M328 160Q328 194 354 194Q382 194 382 160'],
    [C.pink, 7, 'M282 222Q320 250 358 222'],
  ],
  leo: () => [
    [C.ink, 6, 'M320 52Q374 104 366 236L274 236Q266 104 320 52Z'],
    [C.sky, 6, circle(320, 138, 22)],
    [C.pink, 6, 'M276 196L238 254L276 240'],
    [C.pink, 6, 'M364 196L402 254L364 240'],
    [C.orange, 8, 'M288 246Q320 334 352 246'],
    [C.sun, 6, 'M304 250Q320 298 336 250'],
    [C.sun, 5, 'M140 70L140 98'], [C.sun, 5, 'M126 84L154 84'],
    [C.sun, 5, 'M500 100L500 124'], [C.sun, 5, 'M488 112L512 112'],
    [C.sun, 5, 'M470 268L470 288'], [C.sun, 5, 'M460 278L480 278'],
  ],
  ana: () => [
    [C.sky, 6, 'M236 100Q166 196 236 300L404 300Q474 196 404 100'],
    [C.sky, 4, 'M216 150Q320 138 424 150'],
    [C.orange, 7, 'M266 226Q316 176 366 226Q316 276 266 226Z'],
    [C.orange, 7, 'M366 226L404 198L404 254Z'],
    [C.ink, 9, 'M292 218L293 219'],
    [C.sky, 4, circle(300, 178, 6)],
    [C.sky, 4, circle(324, 162, 8)],
    [C.mint, 6, 'M256 300Q244 268 260 244'],
    [C.mint, 6, 'M276 300Q290 272 274 250'],
    [C.mint, 6, 'M390 300Q402 270 386 252'],
  ],
  sam: () => [
    [C.ink, 6, 'M190 300L190 190L270 126L350 190L350 300Z'],
    [C.pink, 9, 'M172 202L270 116L368 202'],
    [C.sun, 6, 'M250 300L250 246L290 246L290 300'],
    [C.sky, 5, 'M306 212L334 212L334 238L306 238Z'],
    [C.orange, 10, 'M460 300L460 214'],
    [C.mint, 8, 'M460 220Q404 222 414 176Q408 130 460 130Q512 130 506 176Q516 222 460 220'],
    [C.mint, 6, 'M120 302Q320 288 540 302'],
    [C.sun, 6, circle(548, 74, 24)],
  ],
  kai: () => [
    [C.violet, 7, 'M250 292L250 164Q250 82 320 82Q390 82 390 164L390 292L367 270L344 292L320 270L296 292L273 270Z'],
    [C.ink, 10, 'M296 150L296 170'],
    [C.ink, 10, 'M344 150L344 170'],
    [C.ink, 6, circle(320, 208, 13)],
    [C.violet, 5, 'M420 136Q442 160 420 184'],
    [C.violet, 5, 'M440 116Q478 160 440 204'],
  ],
};

const ROOM = [
  { name: 'Mia', c: C.pink, face: 0, host: true, book: 'mia' },
  { name: 'Leo', c: C.sun, face: 2, book: 'leo' },
  { name: 'Ana', c: C.mint, face: 3, book: 'ana' },
  { name: 'Sam', c: C.sky, face: 1, book: 'sam' },
  { name: 'Kai', c: C.orange, face: 4, book: 'kai' },
];
const me = { name: 'You', c: C.violet, face: 5, late: true };
const books = {};
const bookOf = (key) => books[key] || (books[key] = build(DOODLES[key]()));

function renderPlayers(list, { on = -1, arrive = -1 } = {}) {
  const ol = $('#players');
  ol.replaceChildren(...list.map((p, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--c', p.c);
    if (i === on) li.className = 'on';
    if (i === arrive) li.classList.add('arrive');
    const av = document.createElement('span');
    av.className = 'av';
    av.innerHTML = avatar(p.c, p.face);
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = p.name;
    li.append(av, nm);
    const badge = p.host ? ['badge', 'i-crown', 'Host'] : p.bot ? ['badge', 'i-bot', 'Bot'] : p.late ? ['latetag', 'i-late', 'Came in late'] : null;
    if (badge) {
      li.insertAdjacentHTML('beforeend', `<svg class="${badge[0]}" role="img" aria-label="${badge[2]}"><title>${badge[2]}</title><use href="#${badge[1]}"/></svg>`);
    }
    return li;
  }));
}


/* The latecomer demo: closed room, a room of your own, the host's album */

const demo = $('#demo');
const TOP = {
  closed: ["Mia's room", 'Masterpiece, round in progress'],
  ready: ['Latecomers room', "Run by Mia's bot"],
  draw: ['Latecomers room', "Run by Mia's bot"],
  album: ["Mia's room", 'Album'],
};
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };

function show(state) {
  demo.dataset.state = state;
  $$('.st').forEach((el) => { el.hidden = el.dataset.for !== state; });
  $('#roomTitle').textContent = TOP[state][0];
  $('#roomStatus').textContent = TOP[state][1];
}

function closed() {
  stopTimers();
  cancelAnimationFrame(albumAnim);
  show('closed');
  renderPlayers(ROOM);
}

$('#joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  me.name = $('#lateName').value.trim().replace(/\s+/g, ' ') || 'You';
  syncMyTag();
  show('ready');
  renderPlayers([{ ...ROOM[0], host: false, bot: true }, me], { arrive: 1 });
  let n = 3;
  $('#countNum').textContent = n;
  const tick = () => {
    n -= 1;
    if (n > 0) { $('#countNum').textContent = n; later(tick, 1000); } else startDrawing();
  };
  later(tick, 1000);
});


/* Drawing */

const DRAW_SECONDS = 45;
const COLORS = [C.ink, C.pink, C.sun, C.mint, C.sky, C.violet];
let mine = [];
let pen = { c: C.ink, w: 5 };
let drawing = null;
let endAt = 0;
let clock = 0;

const late = surface($('#lateCanvas'), paintLate);
function paintLate() { late.clear(); mine.forEach((s) => drawStroke(late.ctx, s)); }

$('#swatches').append(...COLORS.map((c, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(i === 0));
  b.setAttribute('aria-label', ['Ink', 'Pink', 'Yellow', 'Mint', 'Blue', 'Violet'][i]);
  b.style.setProperty('--c', c);
  b.addEventListener('click', () => {
    pen.c = c;
    $$('#swatches button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  });
  return b;
}));
$$('[data-size]').forEach((b) => b.addEventListener('click', () => {
  pen.w = +b.dataset.size;
  $$('[data-size]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
$('#lateUndo').addEventListener('click', () => { mine.pop(); paintLate(); });
$('#lateDone').addEventListener('click', () => finishDrawing());

const lateCanvas = $('#lateCanvas');
lateCanvas.addEventListener('pointerdown', (e) => {
  if (demo.dataset.state !== 'draw') return;
  lateCanvas.setPointerCapture(e.pointerId);
  drawing = { c: pen.c, w: pen.w, pts: [late.at(e)] };
  mine.push(drawing);
  drawStroke(late.ctx, drawing);
});
lateCanvas.addEventListener('pointermove', (e) => {
  if (!drawing) return;
  const p = late.at(e);
  const q = drawing.pts[drawing.pts.length - 1];
  if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) return;
  drawing.pts.push(p);
  const ctx = late.ctx;
  ctx.strokeStyle = drawing.c;
  ctx.lineWidth = drawing.w;
  ctx.beginPath();
  ctx.moveTo(q[0], q[1]);
  ctx.lineTo(p[0], p[1]);
  ctx.stroke();
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => lateCanvas.addEventListener(t, () => { drawing = null; }));

function startDrawing() {
  mine = [];
  show('draw');
  late.fit();
  endAt = Date.now() + DRAW_SECONDS * 1000;
  const timer = $('.timer');
  const tick = () => {
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    $('#timeLeft').textContent = `0:${String(left).padStart(2, '0')}`;
    timer.classList.toggle('low', left <= 10);
    if (left === 0) finishDrawing();
  };
  tick();
  clearInterval(clock);
  clock = setInterval(tick, 250);
}

function finishDrawing() {
  if (demo.dataset.state !== 'draw') return;
  clearInterval(clock);
  drawing = null;
  startAlbum();
}


/* Album */

let albumBooks = [];
let albumAt = 0;
let albumStrokes = [];
let albumShown = 0;
let albumAnim = 0;
const album = surface($('#albumCanvas'), paintAlbum);

function paintAlbum() {
  album.clear();
  let left = albumShown;
  for (const s of albumStrokes) {
    if (left <= 0) break;
    const n = Math.min(left, s.pts.length);
    drawStroke(album.ctx, s, n);
    left -= n;
  }
}

function startAlbum() {
  stopTimers();
  show('album');
  albumBooks = [...ROOM.map((p) => ({ who: p, strokes: bookOf(p.book) })), { who: me, strokes: mine }];
  album.fit();
  playBook(0);
}

function playBook(i) {
  stopTimers();
  cancelAnimationFrame(albumAnim);
  albumAt = i;
  const { who, strokes } = albumBooks[i];
  const last = i === albumBooks.length - 1;
  renderPlayers([...ROOM, me], { on: i, arrive: i === 0 ? ROOM.length : -1 });
  $('#bookAvatar').innerHTML = avatar(who.c, who.face);
  $('#bookName').textContent = who.name;
  $('#bookNote').innerHTML = who.late ? '<svg aria-hidden="true"><use href="#i-late"/></svg>Came in late, still in the album' : '';
  $('#bookCount').textContent = `Book ${i + 1} of ${albumBooks.length}`;
  $('#emptyNote').hidden = !(who.late && !strokes.length);
  $('#albumNext').hidden = last;
  $('#albumAgain').hidden = !last;

  albumStrokes = strokes;
  const total = strokes.reduce((n, s) => n + s.pts.length, 0);
  const ms = who.late ? Math.min(4500, Math.max(1400, total * 7)) : 1500;
  const t0 = performance.now();
  const frame = (t) => {
    const k = reduced ? 1 : Math.min(1, (t - t0) / ms);
    albumShown = Math.ceil(total * k);
    paintAlbum();
    if (k < 1) { albumAnim = requestAnimationFrame(frame); return; }
    if (!last) later(() => playBook(i + 1), 1100);
  };
  albumAnim = requestAnimationFrame(frame);
}

$('#albumNext').addEventListener('click', () => { if (albumAt < albumBooks.length - 1) playBook(albumAt + 1); });
$('#albumAgain').addEventListener('click', () => { closed(); $('#lateName').focus(); });

closed();


/* Party mode: one paper, four bots and you */

const SCENE = [
  { name: 'Alex', c: C.sun, dark: true, from: [40, 30], delay: 0,
    lines: [[C.sun, 7, circle(110, 92, 34)], ...rays(110, 92, 50, 68, 8, Math.PI / 8).map((d) => [C.sun, 6, d])] },
  { name: 'Sam', c: C.mint, dark: true, from: [600, 30], delay: 500,
    lines: [[C.mint, 7, 'M430 118Q426 92 452 90Q462 62 497 70Q522 50 548 76Q582 76 580 104Q588 128 560 128L448 128Q430 128 430 118Z'],
      [C.mint, 5, 'M200 70Q210 58 220 70Q230 58 240 70'], [C.mint, 5, 'M252 96Q260 86 268 96Q276 86 284 96']] },
  { name: 'Riley', c: C.ink, dark: false, from: [320, 340], delay: 900,
    lines: [[C.ink, 6, 'M262 268Q248 190 288 172L282 128L316 160Q320 159 324 160L358 128L352 172Q392 190 378 268Q320 292 262 268Z'],
      [C.ink, 5, 'M296 214Q302 205 308 214'], [C.ink, 5, 'M332 214Q338 205 344 214'], [C.ink, 5, 'M313 234Q320 241 327 234'],
      [C.ink, 4, 'M286 228L246 222'], [C.ink, 4, 'M286 240L248 246'], [C.ink, 4, 'M354 228L394 222'], [C.ink, 4, 'M354 240L392 246']] },
  { name: 'Casey', c: C.pink, dark: true, from: [610, 330], delay: 1400,
    lines: [[C.pink, 7, 'M520 272C484 248 470 214 494 204C508 198 518 208 520 216C522 208 532 198 546 204C570 214 556 248 520 272Z'],
      [C.pink, 8, 'M40 320Q130 298 220 320T400 320T600 320']] },
];

const partyCanvas = $('#partyCanvas');
const tagsBox = $('#partyTags');
const sw = $('#partySwitch');
let partyOn = false;
let visible = false;
let bots = [];
let botLines = [];
let myLines = [];
let myLine = null;
let partyAnim = 0;
let lastT = 0;
let holdUntil = 0;
let rect = partyCanvas.getBoundingClientRect();
const party = surface(partyCanvas, paintParty);
new ResizeObserver(() => { rect = partyCanvas.getBoundingClientRect(); placeTags(); }).observe(partyCanvas);

function paintParty() {
  party.clear();
  if (partyOn) botLines.forEach((l) => drawStroke(party.ctx, l, l.n));
  myLines.forEach((l) => drawStroke(party.ctx, l));
}

function makeTag(name, c, dark) {
  const el = document.createElement('div');
  el.className = 'tag' + (dark ? ' dark' : '');
  el.style.setProperty('--c', c);
  el.innerHTML = '<svg viewBox="0 0 20 20"><use href="#i-cursor"/></svg><span></span>';
  el.querySelector('span').textContent = name;
  tagsBox.append(el);
  return el;
}
const moveTag = (el, [x, y]) => {
  el.classList.toggle('flip', x > W * .8);
  el.style.transform = `translate(${(x * rect.width / W).toFixed(1)}px, ${(y * rect.height / H).toFixed(1)}px)`;
};

function resetBots() {
  bots.forEach((b) => b.tag.remove());
  botLines = [];
  bots = SCENE.map((s) => ({
    ...s, strokes: build(s.lines), si: 0, mode: 'wait', wait: s.delay, t: 0, at: [...s.from], from: [...s.from], line: null,
    tag: makeTag(s.name, s.c, s.dark),
  }));
  bots.forEach((b) => { b.tag.dataset.hidden = ''; moveTag(b.tag, b.at); });
}

function finishBots() {
  botLines = [];
  bots.forEach((b) => {
    b.strokes.forEach((s) => botLines.push({ ...s, n: s.pts.length }));
    const s = b.strokes[b.strokes.length - 1];
    b.at = s.pts[s.pts.length - 1];
    b.mode = 'done';
    delete b.tag.dataset.hidden;
    moveTag(b.tag, b.at);
  });
}

function step(b, dt) {
  if (b.mode === 'wait') {
    b.wait -= dt;
    if (b.wait <= 0) { b.mode = 'move'; b.t = 0; delete b.tag.dataset.hidden; }
    return;
  }
  if (b.mode === 'move') {
    const to = b.strokes[b.si].pts[0];
    b.t = Math.min(1, b.t + dt / 420);
    const e = b.t < .5 ? 2 * b.t * b.t : 1 - (-2 * b.t + 2) ** 2 / 2;
    b.at = [b.from[0] + (to[0] - b.from[0]) * e, b.from[1] + (to[1] - b.from[1]) * e];
    if (b.t === 1) { b.mode = 'draw'; b.line = { ...b.strokes[b.si], n: 1, p: 1 }; botLines.push(b.line); }
    return;
  }
  if (b.mode === 'draw') {
    const l = b.line;
    l.p = Math.min(l.pts.length, l.p + dt * 0.055);
    l.n = Math.floor(l.p);
    b.at = l.pts[l.n - 1];
    if (l.n >= l.pts.length) {
      b.si += 1;
      b.from = [...b.at];
      b.t = 0;
      b.mode = b.si < b.strokes.length ? 'move' : 'done';
      if (b.mode === 'move') { b.mode = 'pause'; b.wait = 160; }
    }
    return;
  }
  if (b.mode === 'pause') {
    b.wait -= dt;
    if (b.wait <= 0) b.mode = 'move';
  }
}

function loop(t) {
  const dt = Math.min(50, t - (lastT || t));
  lastT = t;
  if (holdUntil) {
    if (t >= holdUntil) { holdUntil = 0; myLines = []; resetBots(); }
  } else {
    bots.forEach((b) => { step(b, dt); moveTag(b.tag, b.at); });
    if (bots.every((b) => b.mode === 'done')) holdUntil = t + 3500;
  }
  paintParty();
  partyAnim = requestAnimationFrame(loop);
}

function run() {
  cancelAnimationFrame(partyAnim);
  partyAnim = 0;
  lastT = 0;
  if (partyOn && visible && !reduced) partyAnim = requestAnimationFrame(loop);
}

sw.addEventListener('click', () => {
  partyOn = !partyOn;
  sw.setAttribute('aria-checked', String(partyOn));
  $('#switchNote').textContent = partyOn ? 'On. Alex, Sam, Riley and Casey are drawing with you.' : 'Off. Everyone draws on their own sheet.';
  $('#paperHint').toggleAttribute('data-off', partyOn || myLines.length > 0);
  if (partyOn) {
    holdUntil = 0;
    resetBots();
    if (reduced) finishBots();
  } else {
    bots.forEach((b) => b.tag.remove());
    bots = [];
    botLines = [];
  }
  paintParty();
  run();
});

new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(partyCanvas);

const myTag = makeTag('You', C.violet, false);
myTag.dataset.hidden = '';
function syncMyTag() { myTag.querySelector('span').textContent = me.name; }

partyCanvas.addEventListener('pointerdown', (e) => {
  partyCanvas.setPointerCapture(e.pointerId);
  const p = party.at(e);
  $('#paperHint').toggleAttribute('data-off', true);
  myLine = { c: C.violet, w: 6, pts: [p] };
  myLines.push(myLine);
  delete myTag.dataset.hidden;
  moveTag(myTag, p);
  paintParty();
});
partyCanvas.addEventListener('pointermove', (e) => {
  const p = party.at(e);
  if (e.pointerType === 'mouse' || myLine) { delete myTag.dataset.hidden; moveTag(myTag, p); }
  if (!myLine) return;
  const q = myLine.pts[myLine.pts.length - 1];
  if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) return;
  myLine.pts.push(p);
  if (!partyAnim) paintParty();
});
['pointerup', 'pointercancel'].forEach((t) => partyCanvas.addEventListener(t, (e) => {
  myLine = null;
  if (e.pointerType !== 'mouse') myTag.dataset.hidden = '';
}));
partyCanvas.addEventListener('pointerleave', () => { if (!myLine) myTag.dataset.hidden = ''; });

function placeTags() {
  bots.forEach((b) => moveTag(b.tag, b.at));
}
