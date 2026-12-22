// Dec 2026 update: version label, Look Ahead calendar, European leagues, services-aware ranking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { versionFromCount, appCommitCount, BASE } from '../scripts/stamp-version.mjs';
import { checkUpdated } from '../site/js/core/updated.js';
import { versionLabel } from '../site/version.js';
import { monthGrid, countByDay, addMonths, monthTitle, upcomingCircled } from '../site/js/core/calendar.js';
import { LEAGUES, CORE_LEAGUES, LEAGUE_BY_KEY } from '../site/js/core/leagues.js';
import { ADAPTERS } from '../site/js/adapters/index.js';
import RATING from '../site/config/rating.js';
import CFG from '../site/config/prediction.json' with { type: 'json' };
import { FORMATS } from '../site/js/predict/simulate.js';
import { poolPartners } from '../site/js/predict/elo.js';
import { watchPriority, onYourServices } from '../site/js/predict/index.js';
import { LEAGUE_CARRIERS } from '../site/config/services.js';
import { coverage } from '../site/js/core/watch.js';

const fakeStore = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

test('version: 1.n counts app commits after BASE, the release itself being 1.0', () => {
  assert.equal(versionFromCount(0), '1.0');
  assert.equal(versionFromCount(1), '1.0');
  assert.equal(versionFromCount(2), '1.1');
  assert.equal(versionFromCount(14), '1.13');
  assert.match(BASE, /^[0-9a-f]{40}$/);
  assert.equal(versionLabel(), 'dev', 'unstamped locally');
});

// Shallow checkouts (the nightly workflows) don't have BASE: skip there; the deploy fetches it all.
const hasBase = (() => { try { execFileSync('git', ['cat-file', '-e', `${BASE}^{commit}`], { stdio: 'ignore' }); return true; } catch { return false; } })();
test('version: git counts app commits from BASE', { skip: !hasBase && 'BASE not in this checkout' }, () => {
  assert.ok(Number.isInteger(appCommitCount()) && appCommitCount() >= 0);
});

test('"Updated to": once per new version, never on the first run or for dev builds', () => {
  const s = fakeStore();
  assert.equal(checkUpdated('v1.0', s), null, 'first run just records');
  assert.equal(checkUpdated('v1.0', s), null);
  assert.equal(checkUpdated('v1.1', s), 'v1.1');
  assert.equal(checkUpdated('v1.1', s), null, 'only once');
  assert.equal(checkUpdated('dev', s), null);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(checkUpdated('v1.2', broken), null);
});

test('calendar: Sunday-first weeks, today, counts and best rating per day', () => {
  const counts = countByDay([{ day: '2026-12-06', value: 70 }, { day: '2026-12-06', value: 88 }, { day: '2026-12-06', value: null }, { day: '2026-12-31', value: 40 }]);
  const weeks = monthGrid('2026-12', '2026-12-05', counts);
  assert.equal(weeks.length, 5);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.deepEqual(weeks[0].map((c) => c.date), [29, 30, 1, 2, 3, 4, 5]); // Dec 1 2026 is a Tuesday
  assert.equal(weeks[0][0].inMonth, false);
  const cells = weeks.flat();
  assert.equal(cells.find((c) => c.isToday).key, '2026-12-05');
  assert.ok(cells.find((c) => c.key === '2026-12-04').past);
  const d6 = cells.find((c) => c.key === '2026-12-06');
  assert.equal(d6.n, 3);
  assert.equal(d6.best, 88);
  assert.equal(cells.find((c) => c.key === '2026-12-31').best, 40);
  assert.equal(monthGrid('2026-02', '2026-12-05').length, 4, 'Feb 2026 starts on a Sunday: 4 rows');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(monthTitle('2026-12'), 'December 2026');
});

test('circled games: past days, started games and repeats drop off; soonest first', () => {
  const now = Date.parse('2026-12-22T20:00:00Z');
  const list = [
    { key: 'late', day: '2027-01-07', start: '2027-01-08T03:00Z' },
    { key: 'past', day: '2026-12-18', start: '2026-12-19T03:00Z' },
    { key: 'started', day: '2026-12-22', start: '2026-12-22T19:00Z' },
    { key: 'tonight', day: '2026-12-22', start: '2026-12-23T03:00Z' },
    { key: 'late', day: '2027-01-07', start: '2027-01-08T03:00Z' },
  ];
  assert.deepEqual(upcomingCircled(list, '2026-12-22', now).map((c) => c.key), ['tonight', 'late']);
});

test('nightly predictions: a run hours late still builds, once per Pacific day', async () => {
  const { shouldRun } = await import('../scripts/build-predictions.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'preds-'));
  const file = join(dir, 'predictions.json');
  await writeFile(file, JSON.stringify({ date: '2026-12-21', scheduled: true }));
  assert.equal((await shouldRun(new Date('2026-12-22T17:10:00Z'), file)).run, true, '9 am Pacific');
  await writeFile(file, JSON.stringify({ date: '2026-12-22', scheduled: true }));
  assert.equal((await shouldRun(new Date('2026-12-22T17:40:00Z'), file)).run, false, 'already built today');
  await rm(dir, { recursive: true });
});

const EURO = ['laliga', 'seriea', 'bundesliga', 'ligue1', 'eredivisie', 'spl', 'uecl', 'ligaf', 'premiereligue', 'vrouwen'];

test('European leagues: core, with adapter, rating scales, Elo, table format and carriers', () => {
  const keys = LEAGUES.map((l) => l.key);
  assert.equal(new Set(keys).size, keys.length, 'unique keys');
  assert.equal(new Set(LEAGUES.map((l) => l.espn)).size, LEAGUES.length, 'unique ESPN slugs');
  for (const k of EURO) {
    const l = LEAGUE_BY_KEY[k];
    assert.ok(CORE_LEAGUES.includes(l), `${k} is core`);
    assert.equal(l.sport, 'soccer');
    assert.ok(ADAPTERS[k]?.scoreboard, `${k} adapter`);
    assert.ok(RATING.leagues[k]?.goalsPerGame, `${k} rating scales`);
    assert.ok(CFG.elo[k] && CFG.base[k], `${k} Elo and base`);
    assert.ok(FORMATS[k], `${k} table format`);
    assert.ok(LEAGUE_CARRIERS[k]?.length, `${k} carriers`);
    assert.ok(l.short.length <= 7, `${k} short label fits a chip`);
  }
  assert.deepEqual(poolPartners('uecl').sort(), ['ucl', 'uel']);
  assert.deepEqual(poolPartners('ucl').sort(), ['uecl', 'uel']);
  assert.deepEqual(poolPartners('epl'), []);
  // ESPN carries no German, Italian or Scottish women's top flight.
  assert.ok(!LEAGUES.some((l) => /ger\.w|ita\.w|sco\.w/.test(l.espn)));
});

test('where to watch: Ligue 1 on beIN needs Fubo; LaLiga on ESPN+ comes with YouTube TV', () => {
  assert.ok(coverage('ligue1', ['YouTube TV']).missing.includes('beIN Sports'));
  assert.deepEqual(coverage('ligue1', ['Fubo']).on, ['Fubo']);
  const g = (league, name) => ({ league, broadcasts: [{ name, market: 'national' }] });
  assert.ok(onYourServices(g('ligue1', 'beIN Sports'), ['Fubo']));
  assert.ok(!onYourServices(g('ligue1', 'beIN Sports'), ['YouTube TV']));
  assert.ok(onYourServices(g('laliga', 'ESPN+'), ['YouTube TV']));
  assert.ok(onYourServices(g('seriea', 'CBSSN'), ['YouTube TV']));
});

test('Watch Priority: +10 on your services; none on means no boost, so all games compete', () => {
  const game = { league: 'epl', home: { id: '1' }, away: { id: '2' }, notes: [], broadcasts: [{ name: 'Peacock', market: 'national' }] };
  const other = { ...game, broadcasts: [{ name: 'beIN Sports', market: 'national' }] };
  const unknown = { ...game, broadcasts: [] };
  const mine = ['Peacock'];
  assert.equal(CFG.priority.watchable, 10);
  assert.equal(watchPriority(game, 60, { services: mine }).value, 70);
  assert.ok(watchPriority(game, 60, { services: mine }).parts.some((p) => p.label === 'On your services'));
  assert.equal(watchPriority(other, 60, { services: mine }).value, 60, 'not on your services: no penalty');
  assert.equal(watchPriority(unknown, 60, { services: mine }).value, 60, 'no broadcaster listed: +0');
  assert.equal(watchPriority(game, 60, { services: [] }).value, 60, 'every service off: no boost');
  assert.equal(watchPriority(game, 60).value, 60, 'not passed: no boost');
});

// ---------- tab bar in a real browser (optional, like test/theme.test.mjs) ----------
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

let playwright = null;
try { playwright = createRequire(import.meta.url)('playwright'); } catch { /* not installed (CI) */ }
const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serveSite() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = await readFile(join(SITE, path.endsWith('/') ? `${path}index.html` : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || (path.endsWith('/') ? 'text/html' : 'application/octet-stream') });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

test('in the browser: only <main> scrolls, so the tab bar stays put on an iPhone', { skip: !playwright && 'Playwright not installed' }, async (t) => {
  let browser;
  try { browser = await playwright.chromium.launch(); } catch { t.skip('Chromium not installed'); return; }
  const server = await serveSite();
  try {
    const ctx = await browser.newContext({ ...playwright.devices['iPhone 15'], serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const page = await ctx.newPage();
    for (const hash of ['#/settings', '#/ahead']) {
      await page.goto(`http://127.0.0.1:${server.address().port}/${hash}`);
      await page.waitForSelector('.tabbar');
      await page.waitForTimeout(400);
      const bar = () => page.$eval('.tabbar', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
      const start = await bar();
      assert.ok(Math.abs(start.bottom - start.vh) < 1, `${hash}: bar sits on the bottom edge`);
      for (const y of [300, 900, 1e6]) {
        await page.$eval('#app > main', (m, v) => { m.scrollTop = v; }, y);
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(80);
        assert.deepEqual(await bar(), start, `${hash}: bar unchanged after scrolling to ${y}`);
        assert.equal(await page.evaluate(() => window.scrollY), 0, 'the page itself never scrolls');
      }
      const lastBottom = await page.$eval('#app > main', (m) => m.lastElementChild.lastElementChild.getBoundingClientRect().bottom);
      assert.ok(lastBottom <= start.top + 1, `${hash}: the last content clears the bar`);
    }
    const header = await page.$eval('.bar-actions .version-pill', (e) => e.textContent);
    assert.equal(header, 'dev', 'version pill in the header');
  } finally {
    await browser.close();
    server.close();
  }
});

// ---------- v1.1: no "Not on your services" without services; calmer load ----------
import { whereToWatch, cantWatch } from '../site/js/core/watch.js';
import { holdOrder } from '../site/js/core/order.js';
import { moduleGraph } from '../scripts/precache.mjs';

test('no services on: where-to-watch says nothing (no "Not on your services")', () => {
  const g = { league: 'ligue1', broadcasts: [{ name: 'beIN Sports', market: 'national' }] };
  const w = whereToWatch(g.broadcasts, [], g.league);
  assert.equal(w.status, 'unknown');
  assert.equal(w.label, '');
  assert.equal(whereToWatch([{ name: 'KCAL', market: 'home' }], [], 'nba').label, '', 'nor "(local TV)"');
  assert.equal(cantWatch(g, []), false);
  assert.equal(onYourServices(g, []), false);
  assert.equal(whereToWatch(g.broadcasts, ['Peacock'], g.league).label, 'Not on your services', 'still shown with a service on');
});

test('holdOrder: seen rows keep their order, new rows go in at their ranked spot', () => {
  const e = (k) => ({ game: { key: k } });
  const fresh = ['c', 'x', 'a', 'b'].map(e);
  const held = new Map([['a', 0], ['b', 1], ['c', 2]]);
  assert.deepEqual(holdOrder(fresh, held).map((x) => x.game.key), ['a', 'x', 'b', 'c']);
  assert.deepEqual(holdOrder(fresh, new Map()).map((x) => x.game.key), ['c', 'x', 'a', 'b']);
});

test('index.html modulepreloads every module app.js reaches', async () => {
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const listed = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(listed, await moduleGraph(), 'run node scripts/precache.mjs');
  assert.ok(listed.includes('js/ui/home.js') && listed.includes('js/core/calendar.js'));
});

/** A minimal ESPN scoreboard: `n` upcoming games for a league, all on beIN Sports. */
function fakeScoreboard(slug, n, date) {
  const team = (id) => ({ id: String(id), abbreviation: `T${id}`, displayName: `Team ${slug} ${id}`, shortDisplayName: `${slug.slice(-6)} ${id}`, name: `T${id}`, location: 'X', logo: '' });
  return {
    events: Array.from({ length: n }, (_, i) => ({
      id: `${slug.replace(/\W/g, '')}${i}`, date: `${date}T${String(18 + i).padStart(2, '0')}:00Z`, name: 'A at B', shortName: 'A @ B',
      status: { type: { state: 'pre', completed: false, detail: 'Sat', shortDetail: 'Sat' } },
      competitions: [{
        id: `${i}`, date: `${date}T${String(18 + i).padStart(2, '0')}:00Z`, neutralSite: false,
        status: { type: { state: 'pre', completed: false, detail: 'Sat', shortDetail: 'Sat' } },
        competitors: [{ homeAway: 'home', team: team(2 * i + 1), score: '0' }, { homeAway: 'away', team: team(2 * i + 2), score: '0' }],
        broadcasts: [{ market: 'national', names: ['beIN Sports'] }],
      }],
    })),
  };
}

test('in the browser: Today fills in one step, holds its order and hides the label with no services', { skip: !playwright && 'Playwright not installed' }, async (t) => {
  let browser;
  try { browser = await playwright.chromium.launch(); } catch { t.skip('Chromium not installed'); return; }
  const server = await serveSite();
  try {
    const ctx = await browser.newContext({ ...playwright.devices['iPhone 15'], serviceWorkers: 'block' });
    // Every service off on this phone.
    const { MY_SERVICES } = await import('../site/config/services.js');
    await ctx.addInitScript((known) => { try { localStorage.setItem('sideline.settings.v1', JSON.stringify({ services: [], servicesKnown: known })); } catch { /* ignore */ } }, MY_SERVICES);
    let n = 0;
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
      const url = route.request().url();
      const m = url.match(/sports\/([a-z-]+\/[a-z0-9.-]+)\/scoreboard\?.*dates=(\d{4})(\d{2})(\d{2})/);
      if (!m) return route.abort();
      // Scoreboards straggle in over ~0.9 s, as on a phone.
      await new Promise((r) => setTimeout(r, 60 + ((n++ * 37) % 900)));
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fakeScoreboard(m[1], 2, `${m[2]}-${m[3]}-${m[4]}`)) });
    });
    await ctx.addInitScript(() => {
      window.__writes = 0;
      const mo = new MutationObserver(() => { window.__writes++; });
      const hook = () => { const l = document.querySelector('.home-list'); if (l) mo.observe(l, { childList: true }); else requestAnimationFrame(hook); };
      requestAnimationFrame(hook);
    });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/#/`);
    await page.waitForFunction(() => document.querySelectorAll('.home-list .game-row').length >= 10, null, { timeout: 15000 });
    await page.waitForTimeout(2500);
    const writes = await page.evaluate(() => window.__writes);
    assert.ok(writes <= 6, `list written ${writes} times while loading (was dozens)`);
    const text = await page.$eval('.home-list', (e) => e.innerText);
    assert.ok(!/not on your services/i.test(text), 'no "Not on your services" with every service off');
    assert.equal(await page.$eval('.bar-actions .bar-btn[aria-label^="Only games"]', (b) => b.getAttribute('aria-disabled')), 'true');

    // Regression (v1.1): going to a game and back emptied the list, on All and on every league chip.
    const rows = () => page.$$eval('.home-list .game-row', (r) => r.length);
    for (const chip of ['All', 'EPL']) {
      await page.click(`.chips .chip:has-text("${chip}")`);
      await page.waitForTimeout(300);
      const before = await rows();
      assert.ok(before > 0, `${chip}: rows shown`);
      await page.click('.home-list a.game-row');
      await page.waitForTimeout(500);
      await page.goBack();
      await page.waitForTimeout(1500);
      assert.equal(await rows(), before, `${chip}: same rows after coming back from a game`);
    }
  } finally {
    await browser.close();
    server.close();
  }
});
