// Gartic's page (build 7ZN9U_-DiX_eLmlWfyVr6): the first place to check when Gartic changes.
//   store      React context above each screen: { data: { code, user, users, configs, ... }, emit }
//   lobby      .lobby .list > .game-container > .game(.checked): props { value: game, onClick(value) }
//   drawing    .draw .core .drawingContainer: canvases on top of each other: the drawing
//              (props cache, eraserAlpha), then the line being drawn, then the cursor

(() => {
  const P = window.PartyOnGartic;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const { propsOf } = P.react;

  const isStore = (x) => x && x.value && x.value.data && Array.isArray(x.value.data.users) && x.value.data.user;
  const isConfig = (x) => x && x.value && x.value.data && x.value.data.configs;

  async function until(test, ms = 2500) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) { const v = test(); if (v) return v; await sleep(60); }
    return null;
  }

  const G = P.gartic = {
    MASTERPIECE: 20,
    $, $$, until,

    screen() {
      if ($('.draw .core')) return 'draw';
      if ($('.lobby')) return 'lobby';
      if ($('.book')) return 'book';
      const last = location.pathname.split('/').filter(Boolean).pop() || '';
      if (['draw', 'write', 'book', 'lobby', 'start', 'rank', 'memory'].includes(last)) return last;
      return 'home';
    },

    store() {
      for (const sel of ['.lobby', '.draw', '.book', '#content .screen > *', '#content']) {
        const el = $(sel);
        const p = el && propsOf(el, isStore, 80);
        if (p) return p.value;
      }
      return null;
    },
    // the room's code, the same for everyone in it (Gartic's invite link ends with it)
    // (the server's answer to the join has it, and Gartic copies it into user.access too)
    room() {
      const d = G.store() && G.store().data;
      const code = d && (d.code || (d.user && d.user.access));
      return typeof code === 'string' ? code : '';
    },
    me() {
      const s = G.store();
      const d = s && s.data;
      if (!d || !d.user || d.user.id == null) return null;
      const u = d.users.find((x) => x.id === d.user.id);
      return { id: d.user.id, nick: (u && u.nick) || d.user.nick || '', host: !!(d.user.owner || (u && u.owner)) };
    },

    // lobby
    config() { const p = propsOf($('.lobby'), isConfig, 80); return p ? p.value.data.configs : null; },
    mode() { const c = G.config(); return c ? c.mode : null; },
    gameList: () => $('.lobby .list'),
    games: () => $$('.lobby .game').filter((g) => !g.closest('.party-tile')).map((g) => {
      const p = propsOf(g, (x) => 'value' in x && typeof x.onClick === 'function') || {};
      return { el: g, mode: p.value, pick: () => (p.onClick ? p.onClick(p.value) : g.click()) };
    }),
    showPresets() {
      const t = $$('.lobby .tabs .options-tab-item')[0];
      if (t && !t.classList.contains('active')) t.click();
    },
    popup: () => !!$('.popup-wrapper'),
    // "Discard?" and similar: the last button is yes
    confirm() {
      const w = $('.popup-wrapper');
      if (!w) return false;
      const p = propsOf($('button', w) || w, (x) => Array.isArray(x.buttons) || (x.popup && Array.isArray(x.popup.buttons)), 30);
      const list = p && (p.buttons || p.popup.buttons);
      const yes = list && list.slice().reverse().find((b) => b && typeof b.onClick === 'function');
      if (yes) { yes.onClick(); return true; }
      const b = $$('button', w);
      if (b.length) { b[b.length - 1].click(); return true; }
      return false;
    },
    async pickGame(mode) {
      if (G.mode() === mode) return true;
      G.showPresets();
      const game = await until(() => G.games().find((x) => x.mode === mode));
      if (!game) { P.warn('Gartic\'s games did not show up'); return false; }
      game.pick();
      if (await until(() => G.popup(), 800)) { G.confirm(); await until(() => !G.popup(), 2000); }
      return !!(await until(() => G.mode() === mode));
    },

    // drawing
    container: () => $('.draw .core .drawingContainer'),
    canvas() {
      const all = $$('.draw .core .drawingContainer canvas').filter((c) => !c.classList.contains('party-layer'));
      return all.find((c) => propsOf(c, (x) => 'cache' in x && 'eraserAlpha' in x, 3)) || null;
    },
    selectedTool() {
      const b = $('.draw .tools .tool.sel');
      if (!b) return null;
      return ['pen', 'ers', 'lin', 'reb', 'ellb', 'rec', 'ell', 'fil', 'dropper', 'note'].find((c) => b.classList.contains(c)) || null;
    },
  };
})();
