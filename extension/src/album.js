// The album is Gartic's own, with the party drawing in it once. The first book of someone in the
// party shows the whole drawing instead of that player's lines. The books of the others in the
// party would show it again: while the server goes through them that first book stays on screen,
// and a host with the extension goes through them by itself. When only party books are left
// after it, that first book shows as the album's last one, so at its end Gartic offers what it
// offers at the end of an album (new game, previous) instead of "next". Books of players outside
// the party show as Gartic sent them.
// 42[2,12,{bookNum,bookAuthor,timeline}] starts a book; 42[2,9,item] adds a page (load: true, then
// the same page again with its data) or ends it ({}).

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const DRAWING = 1;
  const EV = { show: 9, next: 16 };

  const inParty = (u) => !!u && u.id != null && S.members.some((m) => m.a === 'g' + u.id && !m.solo) && !S.blocked.includes('g' + u.id);
  // latecomers in the host's list (late.js, ids from 100000) aren't in the party's album
  const players = () => { const d = G.store() && G.store().data; return d && Array.isArray(d.users) ? d.users.filter((u) => !u.viewer && !(u.id >= 100000)) : null; };

  let main = null;  // the book with the party drawing: { num, author, timeline as Gartic has it, shownAs, ended, next }
  let last = false; // only party books after it: it shows as the last book
  let current = -1; // the book the server is on
  let skip = null;  // a book passed over: { num, timeline as the server sends it, shown, early, next }

  function whole(item) {
    if (!item || item.type !== DRAWING || !Array.isArray(item.data) || !inParty(item.user)) return item;
    const all = P.drawing.all();
    if (!all.length) return item;
    // each player numbers their own pieces: one numbering for the whole drawing
    return { ...item, data: all.map((v, i) => [v[0], i + 1, ...v.slice(2)]) };
  }

  // the host takes the server through the books passed over, as Gartic's buttons would
  function step() {
    if (!S.me || !S.me.host) return;
    const st = G.store();
    const list = players();
    if (!st || typeof st.emit !== 'function' || !list) return;
    const automatic = st.data.bookAutomatic !== false && st.data.bookAutomatic !== 0;
    const more = (n) => n < list.length - 1;
    if (last && main && main.ended && current === main.num && !main.next && more(main.num)) {
      main.next = true;
      st.emit(EV.next, main.num);
      return;
    }
    if (!skip) return;
    // nobody sees these books: ask for the next one straight away, and again at the end if needed
    if (last && !skip.early && more(skip.num)) { skip.early = true; st.emit(EV.next, skip.num); }
    const end = skip.timeline[skip.timeline.length - 1];
    if (!end) return;
    if (end.load) {
      if (automatic || skip.shown === skip.timeline.length) return;
      skip.shown = skip.timeline.length;
      st.emit(EV.show, skip.timeline.length - 1);
    } else if (!end.type && !skip.next && (last || !automatic) && more(skip.num)) {
      skip.next = true;
      st.emit(EV.next, skip.num);
    }
  }
  const later = () => setTimeout(P.safe(step), 400);

  // Gartic's own way of adding a page to a timeline
  function add(timeline, item) {
    if (item.load || !item.type) timeline.push(item);
    else timeline[timeline.length - 1] = item;
  }

  function book(m, b) {
    skip = null;
    current = b.bookNum;
    if (!inParty(b.bookAuthor) || !(b.bookNum >= 0)) return m;
    if (Array.isArray(b.timeline)) b.timeline = b.timeline.map(whole);
    if (!main || main.num === b.bookNum) {
      if (!main) {
        const list = players();
        last = !!list && list.slice(b.bookNum + 1).every(inParty);
        main = { num: b.bookNum, author: b.bookAuthor, timeline: [], shownAs: last && list ? list.length - 1 : b.bookNum, ended: false, next: false };
      }
      main.timeline = Array.isArray(b.timeline) ? b.timeline.slice() : [];
      main.ended = false;
      main.next = false;
      b.bookNum = main.shownAs;
      return m;
    }
    skip = { num: b.bookNum, timeline: Array.isArray(b.timeline) ? b.timeline.slice() : [], shown: 0, early: false, next: false };
    later();
    if (last) return null; // the album already shows as ended
    b.bookAuthor = main.author;
    b.timeline = main.timeline.slice();
    return m;
  }

  function page(m, item) {
    if (skip) {
      add(skip.timeline, item);
      later();
      return null;
    }
    m[2] = whole(item);
    if (main && current === main.num) {
      add(main.timeline, m[2]);
      if (!item.type && !item.load) { main.ended = true; later(); }
    }
    return m;
  }

  P.album = {
    // a message from Gartic's server, before Gartic reads it: the same, changed, or null to drop
    incoming(d) {
      if (/^42\[2,(5|20|24)[,\]]/.test(d)) { main = null; last = false; skip = null; current = -1; return d; }
      const isBook = d.startsWith('42[2,12,'), isPage = d.startsWith('42[2,9,');
      if ((!isBook && !isPage) || !S.party || S.solo) return d;
      const m = JSON.parse(d.slice(2));
      const x = m[2];
      if (!x || typeof x !== 'object') return d;
      const out = isBook ? book(m, x) : page(m, x);
      return out === null ? null : '42' + JSON.stringify(out);
    },
  };
})();
