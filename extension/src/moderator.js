// The moderator's page (mod.garticphone.com, build EMfMudoFpUSPEDWgf41P0). Gartic sends it every
// drawing of the turn, whole, before anyone else sees it (the Rate page's props: data { turnNum,
// list: [{ id, user, type, data }] }, a card per sentence or drawing, in list order), and what is
// blocked there is blocked for everyone: the album shows the block sign instead, with no replay.
// Two things are read from the pieces:
// - hidden lines: what a drawing covered up (rubbed out, painted or drawn over) no longer shows on
//   its card, but the album replays it. Drawn over the card in orange, inside its box so a blocked
//   card blurs it too;
// - bot pictures: blocked by themselves, and Confirm pressed just before the time runs out, since
//   Gartic lets everything through unconfirmed. A card the moderator lets through stays through.

(() => {
  const P = window.PartyOnGartic;
  const W = 1516, H = 848;
  const DRAWING = 1, SENTENCE = 2;
  const PEN = 1, FILL = 8;
  const INK = new Set([1, 3, 4, 5, 6, 7, 8]); // pen, line, the shapes, the bucket: what can leave a mark
  const ORANGE = '#e8590c';
  const results = new Map(); // key -> { bot, flagged, lines, data }
  const queue = [];
  let working = false;

  const rgb = (hex) => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };

  function hsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, d / (1 - Math.abs(2 * l - 1)), l];
  }
  // shading: a colour laid over a close one of the same family is painting, not hiding.
  // Black, white and greys belong to no family, so a dark line under anything still counts
  const family = (a, b) => a[1] > 0.25 && b[1] > 0.25 && a[2] > 0.12 && a[2] < 0.92 && b[2] > 0.12 && b[2] < 0.92
    && Math.min(Math.abs(a[0] - b[0]), 360 - Math.abs(a[0] - b[0])) < 35;

  // Gartic's replay starts after the last "clear": what came before never shows
  const replayed = (pieces) => {
    let from = 0;
    pieces.forEach((p, i) => { if (p[0] === 12) from = i + 1; });
    return pieces.slice(from).filter((p) => p[0] !== 10);
  };

  // A picture sent by a drawing bot. "Gartic Phone DrawBot" (Greasy Fork) numbers its pieces from
  // 100000 up and joins the spots of a colour with rectangles of no size. Neither Gartic nor Ps On
  // Gartic does either: none of the 1526 pieces of the games recorded in the lab, 841 of them buckets
  function bot(pieces) {
    for (const p of pieces) {
      if (!Array.isArray(p)) continue;
      if (p[1] >= 100000) return true;
      if (p[0] === FILL) for (let i = 3; i + 3 < p.length; i += 5) if (p[i + 2] === 0 || p[i + 3] === 0) return true;
    }
    return false;
  }

  // where a piece can paint, in paper units. No spreading into Math.min: a bucket can be tens of
  // thousands of numbers
  function box(p) {
    const tool = p[0];
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    const at = (x, y) => { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; };
    if (tool === FILL) {
      for (let i = 3; i + 3 < p.length; i += 5) { at(p[i], p[i + 1]); at(p[i] + p[i + 2], p[i + 1] + p[i + 3]); }
      return [x1 - 1, y1 - 1, x2 + 1, y2 + 1];
    }
    const half = p[2][1] / 2 + 4;
    if (tool === PEN) {
      let x = p[3], y = p[4];
      at(x, y);
      for (let i = 5; i + 1 < p.length; i += 2) { x += p[i]; y += p[i + 1]; at(x, y); }
    } else { at(p[3], p[4]); at(p[5], p[6]); }
    return [x1 - half, y1 - half, x2 + half, y2 + half];
  }

  // a bucket's rectangles don't overlap: its area is theirs added up
  function spots(p) {
    const rs = [];
    let area = 0;
    for (let i = 3; i + 3 < p.length; i += 5) { rs.push(p.slice(i, i + 4)); area += p[i + 2] * p[i + 3]; }
    return { rs, area, box: box(p) };
  }
  function overlap(as, bs) {
    let n = 0;
    for (const a of as) for (const b of bs) {
      const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
      const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
      if (w > 0 && h > 0) n += w * h;
    }
    return n;
  }
  // a spot filled with the bucket and filled again in another colour: nothing was under it.
  // fills: the buckets after it, read once per drawing
  function refilled(f, fills) {
    const a = f.area, fb = f.box;
    if (!a) return false;
    for (const g of fills) {
      const b = g.area, gb = g.box;
      if (b < a * 0.9 || b > a * 1.25 || gb[0] > fb[2] || gb[2] < fb[0] || gb[1] > fb[3] || gb[3] < fb[1]) continue;
      if (f.rs.length * g.rs.length <= 4e6 && overlap(f.rs, g.rs) >= a * 0.9) return true;
    }
    return false;
  }

  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const breath = () => new Promise((r) => setTimeout(r, 0));

  // A line is hidden when most of it no longer shows; a drawing is flagged when the hidden ink is
  // more than a slip rubbed out. Read at 480 px wide, enough for the thin pens. Gives the page
  // room to breathe every few milliseconds: the moderator's clock is running.
  async function find(pieces, { width = 480, share = 0.6, least = 0.0015 } = {}) {
    const list = replayed(pieces || []);
    const s = width / W, height = Math.round(H * s);
    const done = canvas(width, height).getContext('2d', { willReadFrequently: true });
    done.fillStyle = '#fff';
    done.fillRect(0, 0, width, height);
    P.render.draw(done, list, s);
    const now = done.getImageData(0, 0, width, height).data;
    const one = canvas(width, height).getContext('2d', { willReadFrequently: true });
    const lines = [], again = [];
    const fills =list.map((p) => (p[0] === FILL && Array.isArray(p[2]) && p.length >= 8 ? spots(p) : null));
    let total = 0, t = performance.now();
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (performance.now() - t > 10) { await breath(); t = performance.now(); }
      if (!INK.has(p[0]) || !Array.isArray(p[2]) || p.length < 7) continue;
      const c = rgb(p[2][0]);
      if (!c || Math.min(...c) > 235) continue; // white is an eraser too
      const tone = hsl(c);
      const [x1, y1, x2, y2] = box(p).map((v) => v * s);
      const bx = Math.max(0, Math.floor(x1)), by = Math.max(0, Math.floor(y1));
      const bw = Math.min(width, Math.ceil(x2)) - bx, bh = Math.min(height, Math.ceil(y2)) - by;
      if (!(bw > 0 && bh > 0)) continue;
      one.clearRect(bx, by, bw, bh);
      P.render.draw(one, [p], s);
      const mine = one.getImageData(bx, by, bw, bh).data;
      let ink = 0, gone = 0;
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          const i = (y * bw + x) * 4;
          if (mine[i + 3] < 230) continue; // only where the line is solid: its edges blend with what's under
          ink++;
          const j = ((by + y) * width + bx + x) * 4;
          if (Math.abs(now[j] - c[0]) + Math.abs(now[j + 1] - c[1]) + Math.abs(now[j + 2] - c[2]) > 90
            && !family(tone, hsl([now[j], now[j + 1], now[j + 2]]))) gone++;
        }
      }
      if (!ink || gone / ink < share) continue;
      if (fills[k] && refilled(fills[k], fills.slice(k + 1).filter(Boolean))) { again.push([p, gone]); continue; }
      lines.push(p);
      total += gone;
    }
    // a hand fills a spot again now and then; spot after spot filled again is a picture over a picture
    if (again.length > 20) for (const [p, gone] of again) { lines.push(p); total += gone; }
    return { lines, flagged: total >= width * height * least };
  }

  // the card's picture: the finished drawing faded, the hidden lines over it, never thinner than 2 px
  function picture(pieces, lines, w, h, k = 2.5) {
    const c = canvas(Math.round(w * k), Math.round(h * k));
    const ctx = c.getContext('2d');
    const s = (w * k) / W;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    P.render.draw(ctx, replayed(pieces), s);
    ctx.fillStyle = 'rgba(255, 255, 255, .62)';
    ctx.fillRect(0, 0, c.width, c.height);
    const least = (2 * k) / s;
    P.render.draw(ctx, lines.map((p) => (p[0] === FILL
      ? [FILL, p[1], [ORANGE, 10], ...p.slice(3)]
      : [p[0], p[1], [ORANGE, Math.max(p[2][1], least), 10], ...p.slice(3)])), s);
    c.className = 'pog-pic';
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    return c;
  }

  // A latecomer's pages, which no moderator sees (late.js): a bot's picture comes as a blocked page,
  // and what a drawing covered up is taken out of it, so the album's replay never shows it
  async function clean(items) {
    const out = [];
    for (const it of items) {
      if (it.type !== DRAWING || !Array.isArray(it.data)) out.push(it);
      else if (bot(it.data)) out.push({ ...it, data: [], block: true });
      else {
        // what came before the last clear isn't on the page either
        let from = 0;
        it.data.forEach((p, i) => { if (p[0] === 12) from = i + 1; });
        const hidden = new Set((await find(it.data)).lines);
        out.push(hidden.size || from ? { ...it, data: it.data.slice(from).filter((p) => !hidden.has(p)) } : it);
      }
    }
    return out;
  }

  // ----- on Gartic's page -----

  const CSS = `
    [class*="Rate_filter"] > span { position: relative; }
    #__next .optionRate[data-pog-hit] { background-color: #ff8a3d !important; border-color: #6b2100 !important; }
    .optionRate .pog-pic { position: absolute; inset: 0; margin: auto; pointer-events: none; }
    .optionRate .pog-tag { margin-right: auto; padding: 3px 7px 2px; border-radius: 9px; background: #fff; color: #c2410c;
      font-family: Black, sans-serif; font-style: normal; font-size: 11px; line-height: 1; white-space: nowrap; }
    [class*="Rate_medium"] .pog-tag, [class*="Rate_small"] .pog-tag { font-size: 9px; padding: 2px 5px 1px; }
    .pog-sum { position: absolute; right: 0; top: 8px; height: 40px; min-width: 262px; padding: 0 14px; box-sizing: border-box;
      display: flex; align-items: center; gap: 10px; background-color: rgba(39, 0, 76, .5); border: 2px solid #fff; border-radius: 7px; }
    .pog-sum i { flex: none; width: 18px; height: 6px; border-radius: 3px; background: #ff8a3d; box-shadow: 0 0 0 2px #fff; }
    .pog-sum.none i { background: rgba(255, 255, 255, .45); }
    .pog-sum p { margin: 0; font-family: Black, sans-serif; font-size: 13px; line-height: 1.15; text-align: left; color: #fff; white-space: nowrap; }
    .pog-sum p small { display: block; font-family: Bold, sans-serif; font-size: 10px; color: rgba(255, 255, 255, .7); letter-spacing: .04em; }
    @media (max-width: 640px) { .pog-sum { display: none; } }
  `;

  const rate = () => document.querySelector('[class*="Rate_rate"]');
  const props = (el) => P.react.propsOf(el, (x) => x.data && Array.isArray(x.data.list), 8);
  const blocked = (card) => card.className.includes('Rate_block');
  // a drawing's key: the same id comes back each turn, and the card with it can be the same element
  const keyOf = (turn, item) => {
    const d = Array.isArray(item.data) ? item.data : [];
    return turn + ':' + item.id + ':' + d.length + ':' + (d[0] ? d[0][1] : '') + ':' + (d.length ? d[d.length - 1][1] : '');
  };

  // marked with an attribute, not a class: Gartic writes the card's class again at each click
  function clear(card) {
    delete card.dataset.pogHit;
    card.querySelectorAll('.pog-pic, .pog-tag').forEach((x) => x.remove());
  }

  function tag(section, text) {
    if (section.querySelector('.pog-tag')) return;
    const t = document.createElement('em');
    t.className = 'pog-tag';
    t.textContent = text;
    section.prepend(t);
  }

  function apply(card, r) {
    const span = card.querySelector('[class*="Rate_filter"] > span');
    const section = card.querySelector('section');
    if (!(r.bot || r.flagged) || !span || !section) return;
    card.dataset.pogHit = '';
    const narrow = span.clientWidth < 220;
    // a bot's picture stays as Gartic shows it, blurred once blocked
    if (r.bot) { tag(section, narrow ? 'BOT' : 'DRAWN BY A BOT'); return; }
    if (!span.querySelector('.pog-pic')) span.append(picture(r.data, r.lines, span.clientWidth || 240, span.clientHeight || 134));
    tag(section, narrow ? 'HIDDEN' : 'HIDDEN LINES');
  }

  async function work() {
    if (working) return;
    working = true;
    try {
      while (queue.length) {
        const { key, data } = queue.shift();
        if (results.has(key)) continue;
        const r = bot(data) ? { bot: true, flagged: false, lines: [] } : { bot: false, ...await find(data) };
        results.set(key, { ...r, data });
        if (results.size > 300) results.delete(results.keys().next().value);
        tick();
      }
    } catch (e) {
      P.warn('moderator', e);
    } finally {
      working = false;
    }
  }

  function summary(page, n, bots, hits, pending) {
    const header = page.querySelector('[class*="Header_header"]');
    if (!header) return;
    let sum = header.querySelector('.pog-sum');
    if (!n) { if (sum) sum.remove(); return; }
    if (!sum) {
      sum = document.createElement('div');
      sum.className = 'pog-sum';
      sum.innerHTML = '<i></i><p><small>PARTY ON GARTIC</small><span></span></p>';
      header.append(sum);
    }
    const text = pending ? 'CHECKING THE DRAWINGS'
      : bots && hits ? bots + ' DRAWN BY A BOT, ' + hits + ' WITH HIDDEN LINES'
      : bots ? bots + ' OF ' + n + ' DRAWN BY A BOT'
      : hits ? hits + ' OF ' + n + ' WITH HIDDEN LINES'
      : 'NOTHING HIDDEN IN ' + n;
    const span = sum.querySelector('span');
    if (span.textContent !== text) span.textContent = text;
    sum.classList.toggle('none', !pending && !bots && !hits);
  }

  // The bot pictures, one click a round: Gartic's page sets its list from the one it last drew,
  // so a second click before it draws again would undo the first. A click that didn't take is
  // tried again; once a card has been blocked, it's the moderator's.
  const asked = new Map(); // key -> when we clicked it
  const settled = new Set(); // keys seen blocked
  // the others' clock while the moderator checks, as Gartic sets it: 12 s and 1.5 s a card.
  // Its server goes on about 2 s after, keeping what's blocked only if it was confirmed
  let turn = null;
  document.addEventListener('click', (e) => {
    if (turn && e.target instanceof Element && e.target.closest('[class*="Rate_bottom"] button')) turn.confirmed = true;
  }, true);

  // our click blocked it as soon as Gartic draws it so: a moderator quick to let it through is
  // still the moderator, not a click that didn't take
  function watch(card, key) {
    const seen = new MutationObserver(() => { if (blocked(card)) { settled.add(key); seen.disconnect(); } });
    seen.observe(card, { attributes: true, attributeFilter: ['class'] });
    setTimeout(() => seen.disconnect(), 1500);
  }

  function guard(page, list, cards, keys) {
    if (!turn || turn.list !== list) turn = { list, at: performance.now(), confirmed: false };
    if (turn.confirmed) return;
    let clicked = false;
    keys.forEach((key, i) => {
      const r = key && results.get(key);
      if (clicked || !r || !r.bot) return;
      if (blocked(cards[i])) { settled.add(key); return; }
      if (settled.has(key) || performance.now() - (asked.get(key) || -1e9) < 1500) return;
      asked.set(key, performance.now());
      if (asked.size > 300) asked.delete(asked.keys().next().value);
      if (settled.size > 300) settled.delete(settled.values().next().value);
      watch(cards[i], key);
      cards[i].click();
      clicked = true;
    });
    // not in the round of a click: Gartic's page hasn't drawn it yet, Confirm would send the list before it
    const left = 12 + 1.5 * cards.length - (performance.now() - turn.at) / 1000;
    const button = page.querySelector('[class*="Rate_bottom"] button');
    if (!clicked && left <= 3 && button && cards.some(blocked)) {
      P.log('confirmed by itself, ' + Math.max(0, left).toFixed(1) + ' s before the time ran out');
      button.click();
      turn.confirmed = true;
    }
  }

  function tick() {
    const page = rate();
    if (!page) return;
    const p = props(page);
    if (!p) return; // can't read the cards: Gartic has changed them, its page stays as it is
    const items = p.data.list.filter((x) => x.type === DRAWING || x.type === SENTENCE);
    const cards = [...page.querySelectorAll('.optionRate')];
    if (cards.length !== items.length) return; // not drawn yet
    let n = 0, bots = 0, hits = 0, pending = 0;
    const keys = items.map((item, i) => {
      const card = cards[i];
      if (item.type !== DRAWING || !Array.isArray(item.data)) {
        if (card.dataset.pogKey) { clear(card); delete card.dataset.pogKey; }
        return null;
      }
      n++;
      const key = keyOf(p.data.turnNum, item);
      if (card.dataset.pogKey !== key) { clear(card); card.dataset.pogKey = key; }
      const r = results.get(key);
      if (!r) {
        pending++;
        if (!queue.some((q) => q.key === key)) queue.push({ key, data: item.data });
        return key;
      }
      if (r.bot) bots++;
      else if (r.flagged) hits++;
      apply(card, r);
      return key;
    });
    summary(page, n, bots, hits, pending);
    guard(page, p.data.list, cards, keys);
    if (queue.length) work();
  }

  function start() {
    if (!/^mod\./.test(location.hostname)) return;
    const style = document.createElement('style');
    style.id = 'party-on-gartic-mod';
    style.textContent = CSS;
    (document.head || document.documentElement).append(style);
    setInterval(P.safe(tick), 250);
  }

  P.moderator = { start, find, picture, bot, clean };
})();
