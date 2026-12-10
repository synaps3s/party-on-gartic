(() => {
  const P = window.PartyOnGartic;
  function start(settings) {
    P.state.partyMode = !!settings.party;
    P.moderator.start();
    P.party.start();
    P.lobby.start();
    P.canvas.start();
    P.cursors.start();
    P.minimap.start();
    P.late.start();
    P.log('Ready, version ' + P.version + ', Party mode ' + (P.state.partyMode ? 'on' : 'off'));
  }
  const loaded = new Promise((r) => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', r);
    else r();
  });
  Promise.all([P.net.settings(), loaded]).then(([s]) => P.safe(start)(s));
})();
