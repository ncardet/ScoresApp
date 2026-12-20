#!/usr/bin/env node
// Writes reports/excitement-v2.md: v1 (engine v5) against v2 for a sample week per league, every
// fixture in test/fixtures/greatest_games.csv, the great-game pass bar, the rating distribution
// per league and the live replays (reports/replays/*.csv).
//
//   NODE_USE_ENV_PROXY=1 node scripts/excitement-report.mjs

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ADAPTERS } from '../site/js/adapters/index.js';
import { mapLimit } from '../site/js/adapters/espn/client.js';
import { getCalibration, rate, ratingFromBase, measure } from '../site/js/rating/index.js';
import { finalFromBase } from '../site/js/rating/v2/index.js';
import { loadSuspense } from '../site/js/rating/v2/suspense.js';
import { loadWinExpectancy } from '../site/js/rating/v2/mlbwe.js';
import { v2TimelineOpts } from '../site/js/rating/v2/wp.js';
import { LEAGUE_BY_KEY } from '../site/js/core/leagues.js';
import { leagueHistory, SEASONS } from './lib/history.mjs';
import { TARGET_DIR, toGame } from './backfill-targets.mjs';
import { loadLabeled } from '../test/load-labeled.mjs';
import { distribution } from './excitement-distribution.mjs';

await loadSuspense();
await loadWinExpectancy();
const band = (v) => (v >= 85 ? 'Great' : v >= 65 ? 'Good' : v >= 40 ? 'OK' : 'Dull');
const out = [];
const p = (s = '') => out.push(s);

p('# Excitement model v2: before and after');
p();
p(`Generated ${new Date().toISOString().slice(0, 16)}Z by \`scripts/excitement-report.mjs\`. v1 is engine v5 (the model before this change); v2 is the banked + suspense + pressure model in \`config/excitement.json\`. Final ratings under v2 are the banked score alone.`);
p();

// ---------- fixtures ----------
const labeled = await loadLabeled();
const bySlug = new Map(labeled.map((x) => [x.fx.slug, x]));
const csv = (await readFile('test/fixtures/greatest_games.csv', 'utf8')).trim().split('\n').slice(1).map((l) => {
  const [slug, fixture, kind, min, max, status, ...note] = l.split(',');
  return { slug, fixture, kind, min: +min, max: +max, status, note: note.join(',') };
});
const dist2 = await distribution('v2');
const dist1 = await distribution('v1');
p('## Fixtures (report targets)');
p();
p('| Game | Kind | Target | v1 | v2 | In range |');
p('|---|---|---|---|---|---|');
let inRange = 0;
let counted = 0;
for (const r of csv) {
  if (r.status === 'dropped') { p(`| ${r.slug} | ${r.kind} | ${r.min}–${r.max} | – | – | dropped: ${r.note} |`); continue; }
  if (r.status === 'computed') {
    p(`| ${r.slug} | ${r.kind} | ${r.min}–${r.max} | ${dist1.nfl.median} | ${dist2.nfl.median} | ${dist2.nfl.median >= r.min && dist2.nfl.median <= r.max ? 'yes' : 'no'} |`);
    counted++; if (dist2.nfl.median >= r.min && dist2.nfl.median <= r.max) inRange++;
    continue;
  }
  const hit = bySlug.get(r.fixture);
  const v1 = rate(hit.detail, await getCalibration(hit.fx.league, 'v1'), { model: 'v1' }).value;
  const v2 = rate(hit.detail, await getCalibration(hit.fx.league, 'v2'), { model: 'v2' }).value;
  const ok = v2 >= r.min && v2 <= r.max;
  counted++; if (ok) inRange++;
  p(`| ${r.slug} | ${r.kind} | ${r.min}–${r.max} | ${v1} | ${v2} | ${ok ? 'yes' : v2 > r.max ? 'no (high)' : 'no (low)'} |`);
}
p();
p(`**${inRange} of ${counted} verified fixtures are inside their target range.**`);
p();

// ---------- pass bar ----------
let g1 = 0;
let g2 = 0;
let gn = 0;
const misses = [];
for (const { fx, detail } of labeled) {
  if (!/^G(95)?$/.test(fx.band)) continue;
  gn++;
  const a = rate(detail, await getCalibration(fx.league, 'v1'), { model: 'v1' }).value;
  const b = rate(detail, await getCalibration(fx.league, 'v2'), { model: 'v2' }).value;
  if (a >= 85) g1++;
  if (b >= 85) g2++; else misses.push(`${fx.slug} (${b})`);
}
p('## Pass bar: great games at 85+');
p();
p(`The prompt's bar is 66 of the 73 playlist games at 85+. The repo has ${gn} verified great-game fixtures (the report's playlist plus earlier hand-labeled great games; the rest could not be confirmed on ESPN or OpenF1). **v2: ${g2}/${gn} at 85+ (v1: ${g1}/${gn}). The bar is not met.**`);
p();
p(`Below 85 under v2: ${misses.join(', ')}.`);
p();

// ---------- distribution ----------
p('## Distribution (last full seasons, regular season)');
p();
p('Target: Dull 25% · OK 52% · Good 20% · Great 3%.');
p();
p('| League | Games | v1 Dull | v1 OK | v1 Good | v1 Great | v2 Dull | v2 OK | v2 Good | v2 Great | v2 median |');
p('|---|---|---|---|---|---|---|---|---|---|---|');
const pct = (x) => `${(x * 100).toFixed(1)}%`;
for (const [k, v] of Object.entries(dist2)) {
  const a = dist1[k];
  p(`| ${LEAGUE_BY_KEY[k]?.short || k} | ${v.n} | ${pct(a.dull)} | ${pct(a.ok)} | ${pct(a.good)} | ${pct(a.great)} | ${pct(v.dull)} | ${pct(v.ok)} | ${pct(v.good)} | ${pct(v.great)} | ${v.median} |`);
}
p();

// ---------- sample week per league ----------
p('## A sample week per league');
p();
p('The most recent full week of each league in the backfill seasons. v1 and v2 are computed from the same measurements (MLB: v2 re-measured on the win-expectancy table).');
p();
for (const league of Object.keys(SEASONS)) {
  const hist = await leagueHistory(league).catch(() => null);
  if (!hist) continue;
  const games = hist.filter((h) => SEASONS[league].eval.includes(h.season)).flatMap((h) => h.games).filter((g) => g.done && !g.x);
  if (!games.length) continue;
  const lastDay = games.map((g) => g.start).sort().at(-1);
  const from = new Date(new Date(lastDay).getTime() - 7 * 864e5).toISOString();
  let week = games.filter((g) => g.start > from);
  const targets = {};
  for (const s of SEASONS[league].eval) {
    try { Object.assign(targets, JSON.parse(await readFile(join(TARGET_DIR, league, `${s}.json`), 'utf8'))); } catch { /* none */ }
  }
  week = week.filter((g) => targets[g.id]?.b);
  if (!week.length) continue;
  const c1 = await getCalibration(league, 'v1');
  const c2 = await getCalibration(league, 'v2');
  const rows = [];
  await mapLimit(week, 6, async (g) => {
    const b = targets[g.id].b;
    const v1 = Math.round(ratingFromBase(b, c1, league).value);
    let b2 = b;
    if (league === 'mlb') {
      try { b2 = measure(await ADAPTERS.mlb.summary(toGame(g), { advanced: false }), { timelineOpts: v2TimelineOpts('mlb') }).base; } catch { /* keep v1 base */ }
    }
    const v2 = Math.round(finalFromBase(b2, c2, league).value);
    rows.push({ g, v1, v2 });
  });
  rows.sort((a, b) => b.v2 - a.v2);
  const mean = (k) => (rows.reduce((s, r) => s + r[k], 0) / rows.length).toFixed(1);
  const moved = rows.filter((r) => band(r.v1) !== band(r.v2)).length;
  p(`### ${LEAGUE_BY_KEY[league].name || league} (${rows.length} games, week ending ${lastDay.slice(0, 10)})`);
  p();
  p(`Mean v1 ${mean('v1')} → v2 ${mean('v2')}; ${moved} game${moved === 1 ? '' : 's'} changed band.`);
  p();
  p('| Date | Game | v1 | v2 |');
  p('|---|---|---|---|');
  const show = rows.length <= 12 ? rows : [...rows.slice(0, 6), ...rows.slice(-3), ...rows.slice(6, -3).sort((a, b) => Math.abs(b.v2 - b.v1) - Math.abs(a.v2 - a.v1)).slice(0, 3)];
  for (const { g, v1, v2 } of show) p(`| ${g.start.slice(0, 10)} | ${g.a.a} ${g.a.s} @ ${g.h.a} ${g.h.s} | ${v1} | ${v2} |`);
  p();
}

// ---------- replays ----------
p('## Live replays');
p();
p('`scripts/replay.mjs` replays a game step by step; plots are in `reports/replays/`. Columns: displayed rating (after the pre-game blend), Live, banked B, suspense S, pressure P.');
p();
const files = (await readdir('reports/replays').catch(() => [])).filter((f) => f.endsWith('.csv')).sort();
for (const f of files) {
  const lines = (await readFile(`reports/replays/${f}`, 'utf8')).trim().split('\n').slice(1).map((l) => l.split(','));
  const pick = lines.filter((_, i) => i % Math.max(1, Math.floor(lines.length / 12)) === 0 || i === lines.length - 1);
  p(`### ${f.replace('.csv', '')}`);
  p();
  p(`![${f.replace('.csv', '')}](replays/${f.replace('.csv', '.svg')})`);
  p();
  p('| Clock | Displayed | Live | B | S | P | Watch now |');
  p('|---|---|---|---|---|---|---|');
  for (const c of pick) p(`| ${c[1]} | ${c[2]} | ${c[3]} | ${c[4]} | ${c[5]} | ${c[6]} | ${(c.slice(7).join(',') || '').replace(/"/g, '')} |`);
  p();
}

await writeFile('reports/excitement-v2.md', `${out.join('\n')}\n`);
console.log('wrote reports/excitement-v2.md');
