(() => {
  const P = window.PartyOnGartic;
  function start() {
    P.party.start();
    P.lobby.start();
    P.canvas.start();
    P.cursors.start();
    P.minimap.start();
    P.late.start();
    P.log('Ready, version ' + P.version);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', P.safe(start));
  else P.safe(start)();
})();
