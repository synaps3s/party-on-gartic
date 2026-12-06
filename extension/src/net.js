// The server, through src/bridge.js and the service worker. Connected only when something needs it
// (Party mode on, or a host's latecomers' link): each connection counts on the Cloudflare worker's
// daily quota. Reconnects on its own.

(() => {
  const P = window.PartyOnGartic;
  const KEY = '__partyOnGartic';
  let open = false, wanted = false, retry = 0, timer = 0, url = '', failed = false;
  const post = (msg) => window.postMessage({ [KEY]: 'out', msg }, location.origin);
  let gotSettings;
  const settings = new Promise((r) => { gotSettings = r; });

  function again() {
    if (!wanted || timer) return;
    const ms = Math.min(60000, 1000 * 2 ** retry++);
    timer = setTimeout(() => { timer = 0; if (wanted && !open) post({ op: 'connect' }); }, ms);
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data[KEY] !== 'in') return;
    const m = e.data.msg || {};
    if (m.op === 'open') {
      open = true;
      failed = false;
      retry = 0;
      url = m.url || '';
      P.log('Connected to ' + m.url);
      P.emit('net-open');
    } else if (m.op === 'close') {
      const was = open;
      open = false;
      failed = true;
      if (was) { P.log('Party server lost'); P.emit('net-close'); }
      again();
    } else if (m.op === 'settings') {
      gotSettings(m);
    } else if (m.op === 'data') {
      let d;
      try { d = JSON.parse(m.data); } catch (_) { return; }
      if (d && d.type !== 'ping') P.emit('server', d);
    }
  });

  P.net = {
    start() { if (wanted) return; wanted = true; post({ op: 'connect' }); },
    open: () => open,
    failed: () => failed,
    url: () => url,
    send(obj) { if (!open) return false; post({ op: 'send', data: JSON.stringify(obj) }); return true; },
    // the popup's settings; with no answer (an extension reloaded under the page), the defaults
    settings() {
      post({ op: 'settings' });
      return Promise.race([settings, new Promise((r) => setTimeout(() => r({}), 2000))]);
    },
  };
})();
