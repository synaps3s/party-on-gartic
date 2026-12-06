// Isolated world: carries messages between the page (src/*.js, MAIN world) and the service
// worker that holds the connection to the Party server.

(() => {
  const KEY = '__partyOnGartic';
  let port = null;
  const toPage = (msg) => window.postMessage({ [KEY]: 'in', msg }, location.origin);

  function ensure() {
    if (port) return port;
    port = chrome.runtime.connect({ name: 'party' });
    port.onMessage.addListener(toPage);
    port.onDisconnect.addListener(() => { port = null; toPage({ op: 'close' }); });
    return port;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data[KEY] !== 'out') return;
    try { ensure().postMessage(e.data.msg); } catch (_) { port = null; toPage({ op: 'close' }); }
  });
})();
