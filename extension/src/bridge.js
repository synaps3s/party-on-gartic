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

  // the popup's settings: the page can't read them itself
  function settings() {
    const reply = (s) => toPage({ op: 'settings', party: !!(s && s.partyMode) });
    try { chrome.storage.local.get('partyMode').then(reply, () => reply()); } catch (_) { reply(); }
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data[KEY] !== 'out') return;
    if (e.data.msg && e.data.msg.op === 'settings') { settings(); return; }
    try { ensure().postMessage(e.data.msg); } catch (_) { port = null; toPage({ op: 'close' }); }
  });
})();
