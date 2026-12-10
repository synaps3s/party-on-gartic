// The moderator's page: headless Chrome with Party on Gartic loaded, and a page at
// mod.garticphone.com built like Gartic's (its Rate page's classes, the cards in list order, the
// props on the page's React fiber, a click writing the card's class again, Confirm).
// Run: node tests/moderator.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const BENCH = process.env.GARTIC_BENCH || path.join(__dirname, '..', '..', 'strumenti', 'banco-gartic');
const { chromium } = require(path.join(BENCH, 'node_modules', 'playwright-core'));

const EXTENSION = path.join(__dirname, '..', 'extension');
const DRAWINGS = fs.readFileSync(path.join(__dirname, 'moderator-drawings.js'), 'utf8');
const results = [];
const check = (name, ok, extra = '') => { results.push([ok, name]); console.log((ok ? 'OK   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

// Gartic's moderator page, as much of it as the extension reads
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  .Rate_rate__SYeMS { display: flex; flex-direction: column; }
  .Header_header__b6rsY { position: relative; min-height: 56px; }
  .Rate_list__LpAeN { display: flex; flex-wrap: wrap; gap: 5px; }
  .Rate_option__MfFJr { width: 240px; height: 164px; padding: 5px; display: flex; flex-direction: column; }
  .Rate_filter__SiOaY { width: 240px; height: 134px; display: flex; }
  .Rate_filter__SiOaY span { flex: 1; display: flex; align-items: center; justify-content: center; }
  .Rate_option__MfFJr section { flex: 1; display: flex; justify-content: flex-end; }
</style></head><body><div id="__next"><div class="Rate_rate__SYeMS" id="rate">
  <div class="Header_header__b6rsY"><div class="moderationMode Header_moderationMode__JO_LB"><p>MODERATION</p></div><span><h3>REVIEW THE INTERACTIONS</h3></span></div>
  <div class="Rate_middle__8OFzs"><div class="Rate_list__LpAeN" id="list"></div></div>
  <div class="Rate_bottom__eruNE"><button class="button" onclick="window.__confirms.push(performance.now())">CONFIRM</button></div>
</div></div>
<script>${DRAWINGS}</script>
<script>
  window.__confirms = [];
  window.__clicks = [];
  window.__drop = 0; // clicks React loses, as when two land before it draws again
  // a turn: React keeps the cards by id, so the same elements come back with the next turn's items
  window.turn = (turnNum, list) => {
    const el = document.getElementById('list');
    const rate = document.getElementById('rate');
    rate.__reactFiber$fake = { memoizedProps: { className: rate.className }, return: { memoizedProps: { lang: {}, socket: {}, data: { turnNum, list } }, return: null } };
    const shown = list.filter((x) => x.type === 1 || x.type === 2);
    while (el.children.length > shown.length) el.lastChild.remove();
    shown.forEach((item, i) => {
      let card = el.children[i];
      if (!card) {
        card = document.createElement('div');
        card.className = 'optionRate Rate_option__MfFJr false ';
        card.innerHTML = '<div class="Rate_filter__SiOaY"><span><canvas width="240" height="134"></canvas></span></div><section><p></p></section>';
        card.addEventListener('click', () => {
          window.__clicks.push([...el.children].indexOf(card));
          if (window.__drop > 0) { window.__drop--; return; }
          card.className = 'optionRate Rate_option__MfFJr ' + (card.className.includes('Rate_block') ? 'false ' : 'Rate_block__HKRpt ');
        });
        el.append(card);
      }
      card.querySelector('section p').textContent = item.user.nick;
    });
  };
</script></body></html>`;

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-mod-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    channel: 'chrome', headless: true, ignoreDefaultArgs: ['--disable-extensions'],
    viewport: { width: 1300, height: 800 }, args: ['--enable-unsafe-extension-debugging'],
  });
  const logs = [];
  try {
    const cdp = await ctx.browser().newBrowserCDPSession();
    await cdp.send('Extensions.loadUnpacked', { path: EXTENSION });
    await ctx.route((u) => /^https?:/.test(u.protocol), (r) => {
      const u = new URL(r.request().url());
      if (u.hostname === 'mod.garticphone.com' && u.pathname.startsWith('/en')) return r.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
      return r.abort('blockedbyclient').catch(() => {});
    });
    const page = ctx.pages()[0] || await ctx.newPage();
    page.on('console', (m) => { if (/Party on Gartic/.test(m.text()) || m.type() === 'error') logs.push(m.type() + ' ' + m.text().slice(0, 200)); });
    page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
    await page.waitForTimeout(500);
    await page.goto('https://mod.garticphone.com/en/12345');
    await page.waitForFunction(() => !!document.getElementById('party-on-gartic-mod'), null, { timeout: 8000 }).catch(() => {});
    check('the moderator\'s page gets our styles', await page.evaluate(() => !!document.getElementById('party-on-gartic-mod')));

    const sum = () => page.evaluate(() => { const s = document.querySelector('.pog-sum span'); return s ? s.textContent : null; });
    const marked = () => page.evaluate(() => [...document.querySelectorAll('.optionRate')].map((c) => 'pogHit' in c.dataset));

    const blockedCards = () => page.evaluate(() => [...document.querySelectorAll('.optionRate')].map((c) => c.className.includes('Rate_block')));
    const t0 = Date.now();
    await page.evaluate(() => window.turn(0, [...window.moderatorDrawings(6), ...window.moderatorDrawings.buckets(6)]));
    await page.waitForFunction(() => /WITH HIDDEN/.test(document.querySelector('.pog-sum span')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    check('nine drawings: what covered something is marked, buckets too, and the bot\'s', JSON.stringify(await marked()) === JSON.stringify([false, true, false, true, false, true, false, true, true]), JSON.stringify(await marked()) + ' in ' + (Date.now() - t0) + ' ms');
    check('the count at the top', (await sum()) === '1 DRAWN BY A BOT, 4 WITH HIDDEN LINES', await sum());
    await page.waitForFunction(() => document.querySelectorAll('.optionRate')[8].className.includes('Rate_block'), null, { timeout: 3000 }).catch(() => {});
    check('the bot\'s picture blocked by itself, with one click, and nothing else', JSON.stringify(await blockedCards()) === JSON.stringify([false, false, false, false, false, false, false, false, true]) && JSON.stringify(await page.evaluate(() => window.__clicks)) === '[8]', JSON.stringify(await page.evaluate(() => window.__clicks)));
    const botCard = await page.evaluate(() => { const c = document.querySelectorAll('.optionRate')[8]; return [c.querySelector('.pog-tag')?.textContent, !!c.querySelector('.pog-pic')]; });
    check('its tag says a bot drew it; its picture stays Gartic\'s', JSON.stringify(botCard) === '["DRAWN BY A BOT",false]', JSON.stringify(botCard));
    check('the hills filled again in another colour and shaded green over green: clean', !(await marked())[6]);
    const pics = await page.evaluate(() => [...document.querySelectorAll('.optionRate')].map((c) => {
      const p = c.querySelector('[class*="Rate_filter"] > span > .pog-pic');
      return p ? parseInt(p.style.width) + 'x' + parseInt(p.style.height) : '';
    }));
    check('their picture inside Gartic\'s box, at its size', pics[1] === '240x134' && !pics[0], JSON.stringify(pics));
    check('and the tag by the name', await page.evaluate(() => document.querySelectorAll('.optionRate section .pog-tag').length === 5 && document.querySelector('.pog-tag').textContent === 'HIDDEN LINES'));
    // the hidden lines are orange on the picture: the skull's middle, where the house has its wall
    const orange = await page.evaluate(() => {
      const c = document.querySelectorAll('.optionRate')[1].querySelector('.pog-pic');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 70 && d[i + 1] < 120 && d[i + 2] < 60) n++;
      return n;
    });
    check('the hidden lines are drawn in orange', orange > 500, orange + ' px');

    // the bucket letters under the white box: orange too
    const orangeBuckets = await page.evaluate(() => {
      const c = document.querySelectorAll('.optionRate')[7].querySelector('.pog-pic');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 70 && d[i + 1] < 120 && d[i + 2] < 60) n++;
      return n;
    });
    check('letters made with the bucket, under a box: in orange', orangeBuckets > 1000, orangeBuckets + ' px');

    // the moderator lets the bot's picture through: it stays through
    await page.click('.optionRate >> nth=8');
    await page.waitForTimeout(2000);
    check('let through by the moderator: not blocked again', !(await blockedCards())[8] && (await page.evaluate(() => window.__clicks.length)) === 2, JSON.stringify(await page.evaluate(() => window.__clicks)));

    await page.click('.optionRate >> nth=1');
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => { const c = document.querySelectorAll('.optionRate')[1]; return [c.className.includes('Rate_block'), 'pogHit' in c.dataset, !!c.querySelector('.pog-pic')]; });
    check('blocking it (Gartic writes its class again): still marked', JSON.stringify(after) === '[true,true,true]', JSON.stringify(after));

    // the next turn: same ids, other drawings, on the same elements
    const clean = await page.evaluate(() => {
      const l = window.moderatorDrawings(6);
      const ok = [0, 2, 4, 0, 2, 4].map((k, i) => ({ ...l[k], id: i, user: l[i].user }));
      window.turn(2, ok);
      return ok.length;
    });
    await page.waitForFunction(() => /NOTHING HIDDEN/.test(document.querySelector('.pog-sum span')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    check('next turn, clean drawings on the same cards: nothing left from before', JSON.stringify(await marked()) === JSON.stringify(Array(clean).fill(false)) && await page.evaluate(() => !document.querySelector('.pog-pic, .pog-tag')), JSON.stringify(await marked()));
    check('and the count says so', (await sum()) === 'NOTHING HIDDEN IN 6', await sum());

    // a sentences turn: nothing of ours
    await page.evaluate(() => window.turn(3, ['a cat on a kite', 'pizza on the moon'].map((t, i) => ({ id: i, user: { id: i + 1, nick: 'P' + i }, type: 2, data: t }))));
    await page.waitForTimeout(600);
    check('sentences: no count, no marks', await page.evaluate(() => !document.querySelector('.pog-sum, .pog-pic, .pog-tag, [data-pog-hit]')));

    // a big room: 50 drawings, the page keeps breathing while they're read
    const t1 = Date.now();
    const gaps = await page.evaluate(async () => {
      const l = Array.from({ length: 50 }, (_, i) => ({ ...window.moderatorDrawings(6)[i % 6], id: i, user: { id: i + 1, nick: 'P' + i } }));
      window.turn(4, l);
      let last = performance.now(), worst = 0;
      const until = performance.now() + 6000;
      while (performance.now() < until && !/OF 50 WITH|NOTHING HIDDEN IN 50/.test(document.querySelector('.pog-sum span')?.textContent || '')) {
        await new Promise((r) => setTimeout(r, 0));
        const now = performance.now();
        worst = Math.max(worst, now - last);
        last = now;
      }
      return Math.round(worst);
    });
    check('fifty drawings read without holding the page', gaps < 120, 'longest pause ' + gaps + ' ms, all read in ' + (Date.now() - t1) + ' ms: ' + await sum());

    // a bot's picture whose first click React loses, and the clock: 12 s and 1.5 s a card
    const t2 = await page.evaluate(() => {
      window.__clicks = [];
      window.__confirms = [];
      window.__drop = 1;
      const [bot] = window.moderatorDrawings.buckets(6).slice(2);
      window.turn(5, [{ ...bot, id: 0 }, { ...window.moderatorDrawings(1)[0], id: 1 }]);
      return performance.now();
    });
    await page.waitForFunction(() => document.querySelectorAll('.optionRate')[0].className.includes('Rate_block'), null, { timeout: 5000 }).catch(() => {});
    check('a click that didn\'t take is tried again', (await blockedCards())[0] && (await page.evaluate(() => window.__clicks)).length === 2, JSON.stringify(await page.evaluate(() => window.__clicks)));
    await page.waitForFunction(() => window.__confirms.length > 0, null, { timeout: 16000 }).catch(() => {});
    await page.waitForTimeout(1000);
    const when = await page.evaluate((t) => window.__confirms.map((x) => Math.round((x - t) / 100) / 10), t2);
    check('confirmed once, by itself, about 3 s before the others\' 15 s run out', when.length === 1 && when[0] >= 11.5 && when[0] <= 13, JSON.stringify(when) + ' s');

    // a latecomer's pages, which no moderator sees (late.js)
    const cleaned = await page.evaluate(async () => {
      const [house] = window.moderatorDrawings(2).slice(1);
      const bot = window.moderatorDrawings.buckets(6)[2];
      const wiped = [[1, 1, ['#000000', 10, 10], 400, 300, 600, 500], [12, 2], [1, 3, ['#000000', 10, 10], 100, 100, 200, 200]];
      const out = await window.PartyOnGartic.moderator.clean([{ ...house, id: 0 }, { ...bot, id: 1 }, { id: 2, type: 2, data: 'a cat' }, { id: 3, type: 1, data: wiped }]);
      return [out[0].data.length + ' of ' + house.data.length, out[1].block, out[1].data.length, out[2].data, out[3].data.map((p) => p[1])];
    });
    check('latecomers: what was covered taken out of the page, a bot\'s picture blocked, a sentence as it is, nothing from before a clear', JSON.stringify(cleaned) === '["11 of 23",true,0,"a cat",[3]]', JSON.stringify(cleaned));
  } catch (e) {
    check('ran to the end', false, e.message);
  } finally {
    const errors = logs.filter((l) => /^(error|pageerror)/.test(l));
    check('no errors on the page', errors.length === 0, errors.join(' | '));
    if (!logs.some((l) => /Ready, version/.test(l))) console.log('(no "Ready" in the log: ' + logs.join(' | ') + ')');
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
    const failed = results.filter((r) => !r[0]).length;
    console.log(failed ? failed + ' failed' : 'all ' + results.length + ' passed');
    process.exit(failed ? 1 : 0);
  }
})();
