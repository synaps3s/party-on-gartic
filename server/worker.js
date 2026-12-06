// Cloudflare Worker in front of the Party server: players and latecomer links see the worker's
// address, never the server's. Variable ORIGIN = the server's address, e.g. https://name.duckdns.org
// The WebSocket goes through as it is (Upgrade passes on), and the links' redirects reach the browser.
// Errors get a plain answer of our own: Cloudflare's and nginx's error pages name the host behind.

const OFFLINE = () => new Response('Party server offline', { status: 503, headers: { 'content-type': 'text/plain' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = new URL(env.ORIGIN);
    url.protocol = origin.protocol;
    url.host = origin.host;
    let res;
    try {
      res = await fetch(url.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
        redirect: 'manual',
      });
    } catch (_) {
      return OFFLINE();
    }
    if (res.status === 403 || res.status >= 500) return OFFLINE();
    return res;
  },
};
