// A player for live tests: Chrome with a window (Cloudflare doesn't let a headless one in) and
// Party on Gartic loaded, on a room's link. Driven over HTTP:
//   curl -s -X POST 127.0.0.1:9781/run --data-binary 'return await page.title()'
// (the body is an async function of page and ctx). Use: node tests/player.js <room link>
// Playwright comes from the Gartic bench (GARTIC_BENCH), as for tests/party.js.

const fs = require('fs');
const path = require('path');
const http = require('http');
const BENCH = process.env.GARTIC_BENCH || path.join(__dirname, '..', '..', 'strumenti', 'banco-gartic');
const { chromium } = require(path.join(BENCH, 'node_modules', 'playwright-core'));

const EXTENSION = path.join(__dirname, '..', 'extension');
const PROFILE = path.join(__dirname, 'output', 'player-profile');
const URL_ = process.argv[2] || 'https://garticphone.com/';

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  const ctx = await chromium.launchPersistentContext(PROFILE, {
    channel: 'chrome', headless: false, viewport: null,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', '--window-size=1500,950', '--test-type'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  await cdp.send('Extensions.loadUnpacked', { path: EXTENSION });
  const page = ctx.pages()[0] || await ctx.newPage();
  await new Promise((r) => setTimeout(r, 500));
  await page.goto(URL_);

  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      try {
        const out = await new AsyncFunction('page', 'ctx', body)(page, ctx);
        res.end(JSON.stringify(out === undefined ? null : out) + '\n');
      } catch (e) { res.statusCode = 500; res.end(String(e && e.stack || e) + '\n'); }
    });
  }).listen(9781, '127.0.0.1', () => console.log('Player ready on 127.0.0.1:9781'));
})();
