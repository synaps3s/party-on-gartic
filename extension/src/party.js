// The party: which Gartic room we're in, who we are there, whether the host turned Party on.
// With Party mode on in the popup, the extension joins the room on the Party server as soon as
// Gartic knows the room's code; only the host turns Party on (Masterpiece) and starts a new
// drawing each game. With it off, room and player are still read here, for Latecomers.

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;

  const S = P.state = {
    partyMode: false, // from the popup: off, no Party tile and no shared drawing
    room: '',      // Gartic's room code
    me: null,      // { a, nick, host }
    solo: '',      // name of an extension that keeps us out of the drawing
    party: false,
    round: 0,
    members: [],   // { a, nick, host, solo }
    blocked: [],
    joined: '',    // room|a we said hello as
  };

  const changed = () => P.emit('party');

  function hello() {
    if (!S.partyMode || !S.room || !S.me || !P.net.open()) return;
    P.net.send({ type: 'hello', room: S.room, user: { a: S.me.a, nick: S.me.nick }, host: S.me.host, solo: S.solo });
    S.joined = S.room + '|' + S.me.a;
  }

  // reads Gartic: room, me, host; follows the host's game choice
  function tick() {
    const screen = G.screen();
    if (screen === 'home') {
      if (S.room) { S.room = ''; S.party = false; S.joined = ''; P.drawing.reset(); changed(); }
      return;
    }
    const room = G.room();
    const g = G.me();
    const solo = P.others.check();
    if (!room || !g) return;
    const me = { a: 'g' + g.id, nick: g.nick, host: g.host };
    const moved = room !== S.room || !S.me || me.a !== S.me.a;
    const roleChanged = S.me && (me.host !== S.me.host || solo !== S.solo);
    S.room = room;
    S.me = me;
    S.solo = solo;
    if (!S.partyMode) { if (moved) changed(); return; }
    if (moved || S.joined !== S.room + '|' + S.me.a) { hello(); changed(); }
    else if (roleChanged) { P.net.send({ type: 'me', host: me.host, solo }); changed(); }

    // the host picked another game: Party is off
    if (S.party && me.host && screen === 'lobby') {
      const mode = G.mode();
      if (mode != null && mode !== G.MASTERPIECE) P.net.send({ type: 'party', on: false });
    }
  }

  P.on('net-open', () => { S.joined = ''; hello(); changed(); });
  P.on('net-close', () => { S.joined = ''; changed(); });

  P.on('server', (d) => {
    switch (d.type) {
      case 'state':
        S.party = !!d.party;
        S.round = d.round;
        S.members = d.members || [];
        S.blocked = d.blocked || [];
        P.drawing.reset(d.pieces || []);
        changed();
        break;
      case 'members':
        S.members = d.members || [];
        changed();
        break;
      case 'piece':
        if (S.party && !S.solo) P.drawing.add(d.a, d.kind, d.v);
        break;
      case 'undo':
        P.drawing.undo(d.a, d.id);
        break;
      case 'removed':
        if (!S.blocked.includes(d.a)) S.blocked.push(d.a);
        P.drawing.removeAuthor(d.a);
        changed();
        break;
      case 'cursors':
        if (S.party && !S.solo && Array.isArray(d.list)) P.emit('cursors', d.list);
        break;
    }
  });

  const drawing = () => S.party && !S.solo && S.me && G.screen() === 'draw';

  // our own lines: into the drawing here, and to the others
  P.on('own', (o) => {
    if (!drawing() || S.blocked.includes(S.me.a)) return;
    if (o.kind === 'undo') {
      P.drawing.undo(S.me.a, o.id);
      P.net.send({ type: 'piece', kind: 'undo', id: o.id });
      return;
    }
    // our line being drawn is Gartic's own top canvas: here it waits for the pen to lift
    if (o.kind === 'final') P.drawing.add(S.me.a, 'final', o.v);
    P.net.send({ type: 'piece', kind: o.kind, v: o.v });
  });

  // a new game: a new drawing
  P.on('game', () => {
    if (!S.party) return;
    P.drawing.reset();
    if (S.me && S.me.host) P.net.send({ type: 'round' });
  });

  P.party = {
    start() {
      if (S.partyMode) P.net.start();
      setInterval(P.safe(tick), 400);
    },
    drawing,
    others: () => S.members.filter((m) => !m.solo),
    async toggle() {
      if (!S.me || !S.me.host || !P.net.open()) return false;
      if (S.party) { P.net.send({ type: 'party', on: false }); return true; }
      const ok = await G.pickGame(G.MASTERPIECE);
      if (!ok) { P.warn('Gartic did not take Masterpiece'); return false; }
      P.net.send({ type: 'party', on: true });
      return true;
    },
    remove(a) { if (S.me && S.me.host) P.net.send({ type: 'remove', a }); },
  };
})();
