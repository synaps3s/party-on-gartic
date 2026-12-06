// Shared namespace of the page scripts, extended by each file in manifest.json order.

(() => {
  if (window.PartyOnGartic) return;
  const listeners = {};

  const P = window.PartyOnGartic = {
    name: 'Party on Gartic',
    version: '0.5.0',
    on(event, fn) { (listeners[event] = listeners[event] || []).push(fn); },
    emit(event, data) {
      for (const fn of listeners[event] || []) {
        try { fn(data); } catch (e) { P.warn('"' + event + '" listener failed', e); }
      }
    },
    log: (...a) => console.log('[Party on Gartic]', ...a),
    warn: (...a) => console.warn('[Party on Gartic]', ...a),
    safe: (fn) => (...a) => { try { return fn(...a); } catch (e) { P.warn(e); return undefined; } },
  };
})();
