// In Gartic's lobby, with Party mode on: the Party tile among the games (only the host can pick
// it, like Gartic's own), and a banner while Party is on.

(() => {
  const P = window.PartyOnGartic;
  const G = P.gartic;
  const S = P.state;
  const { el, icon } = P.ui;

  const T = {
    name: 'PARTY',
    about: 'One drawing for everyone with Party on Gartic. The others play Masterpiece',
    guestOff: 'One drawing for everyone with Party on Gartic. The host can turn it on',
    guestOn: 'Party is on: you draw one drawing with everyone who has Party on Gartic',
    offline: 'Party server not reachable',
    on: (n) => 'Party is on: everyone with Party on Gartic draws one drawing together (' + n + ' in this room)',
    solo: (x) => 'Party is on, but ' + x + ' is on too: turn it off and reload Gartic to draw together',
  };

  let tile = null;
  let busy = false;

  // Masterpiece's own picture three times, like three people: taken from Gartic's tile
  let picture = null;
  function masterpieceUrl() {
    const mp = G.games().find((g) => g.mode === G.MASTERPIECE);
    const fig = (mp && mp.el.querySelector('figure'))
      || G.$$('.lobby .game figure').find((f) => !f.closest('.party-tile') && /masterpiece/i.test(f.style.backgroundImage));
    const m = fig && /url\("?([^")]+)"?\)/.exec(fig.style.backgroundImage);
    return m ? m[1] : '/images/game/masterpiece.svg';
  }
  function partyPicture() {
    if (picture) return picture;
    picture = fetch(masterpieceUrl()).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((svg) => {
      const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      const one = (x, y, s, r) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ' ' + 42 * s + ' ' + 42 * s + ') scale(' + s + ')">' + inner + '</g>';
      return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 4 88 80">'
        + one(0, 6, 0.6, -9) + one(35, 6, 0.6, 9) + one(13, 24, 0.72, 0) + '</svg>');
    }).catch(() => P.ui.TILE);
    return picture;
  }

  function makeTile(list) {
    const model = list.querySelector('.game-container:not(.party-tile)');
    if (!model) return null;
    const t = model.cloneNode(true);
    t.classList.add('party-tile');
    const gear = t.querySelector('.editSettings');
    if (gear) gear.remove();
    const fig = t.querySelector('figure');
    if (fig) {
      fig.style.backgroundImage = '';
      partyPicture().then((url) => { fig.style.backgroundImage = 'url("' + url + '")'; });
    }
    t.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (busy || !S.me || !S.me.host) return;
      busy = true;
      P.party.toggle().finally(() => { busy = false; });
    }, true);
    return t;
  }

  function updateTile() {
    const list = G.gameList();
    const want = S.partyMode && G.screen() === 'lobby' && S.me && list;
    if (!want) { if (tile && tile.isConnected) tile.remove(); return; }
    if (!tile || !tile.querySelector('.game')) tile = makeTile(list);
    if (!tile) return;
    if (tile.parentNode !== list) list.prepend(tile);
    const game = tile.querySelector('.game');
    game.classList.toggle('checked', S.party);
    game.classList.toggle('others', !S.me.host);
    game.style.opacity = P.net.open() ? '' : '.55';
    const h = tile.querySelector('h4');
    const p = tile.querySelector('p');
    if (h && h.textContent !== T.name) h.textContent = T.name;
    const about = !P.net.open() ? T.offline : S.me.host ? T.about : S.party ? T.guestOn : T.guestOff;
    if (p && p.textContent !== about) p.textContent = about;
  }

  let banner = null;
  function updateBanner() {
    const show = G.screen() === 'lobby' && S.party && S.me;
    if (!show) { if (banner) banner.remove(); banner = null; return; }
    const text = S.solo ? T.solo(S.solo) : T.on(P.party.others().length);
    if (banner && banner.classList.contains('solo') !== !!S.solo) { banner.remove(); banner = null; }
    if (!banner) {
      banner = el('div', { class: 'ui banner' + (S.solo ? ' solo' : '') }, icon(S.solo ? 'warn' : 'party'), el('span'));
      P.ui.mount().append(banner);
    }
    const span = banner.querySelector('span:last-child');
    if (span.textContent !== text) span.textContent = text;
  }

  P.lobby = {
    start() { setInterval(P.safe(() => { updateTile(); updateBanner(); }), 400); },
  };
})();
