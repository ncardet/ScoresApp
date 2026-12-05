// Dec 2026 update: version label, Look Ahead calendar, European leagues, services-aware ranking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { versionFromCount, appCommitCount, BASE } from '../scripts/stamp-version.mjs';
import { checkUpdated } from '../site/js/core/updated.js';
import { versionLabel } from '../site/version.js';
import { monthGrid, countByDay, addMonths, monthTitle } from '../site/js/core/calendar.js';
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
