// The connection to the Party server lives here, not in Gartic's page: the page's own rules
// (https only, its content policy) don't apply, and a ws:// address on the local network works.
// One connection per Gartic tab, for as long as its port is open.

// config.js (not in the repo, see config.example.js) sets the Party server's address
try { importScripts('config.js'); } catch (_) { /* none: this computer's server */ }
const DEFAULT_SERVER = self.PARTY_SERVER || 'ws://127.0.0.1:8790';

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'party') return;
  let ws = null;
  const out = (m) => { try { port.postMessage(m); } catch (_) {} };

  function close() {
    const old = ws;
    ws = null;
    if (old) { try { old.close(); } catch (_) {} }
  }

  async function connect() {
    close();
    const { server } = await chrome.storage.local.get('server');
    const url = (server || DEFAULT_SERVER).trim();
    let me;
    try { me = ws = new WebSocket(url); } catch (e) { out({ op: 'close', reason: String(e && e.message || e) }); return; }
    me.onopen = () => { if (ws === me) out({ op: 'open', url }); };
    me.onmessage = (e) => { if (ws === me && typeof e.data === 'string') out({ op: 'data', data: e.data }); };
    me.onclose = () => { if (ws === me) { ws = null; out({ op: 'close' }); } };
    me.onerror = () => {};
  }

  port.onMessage.addListener((m) => {
    if (!m) return;
    if (m.op === 'connect') connect();
    else if (m.op === 'send') { if (ws && ws.readyState === 1) ws.send(m.data); }
    else if (m.op === 'disconnect') close();
  });
  port.onDisconnect.addListener(close);
});
