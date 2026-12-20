#!/usr/bin/env node
// Excitement model v2 measures MLB games on the Tango-style win-expectancy table instead of
// ESPN's win probability, so its calibration needs MLB games re-measured that way. Fetches the
// most recent 1,500 finished games of the evaluation seasons and writes
// site/data/calibration/mlb.v2.json (same columns as mlb.json; the pre-game prior is copied).
//
//   NODE_USE_ENV_PROXY=1 node scripts/backfill-mlb-v2.mjs [--n 1500] [--concurrency 6]

import { readFile, writeFile } from 'node:fs/promises';
import { ADAPTERS } from '../site/js/adapters/index.js';
import { mapLimit } from '../site/js/adapters/espn/client.js';
import { measure } from '../site/js/rating/index.js';
import { BASE_COLUMNS } from '../site/js/rating/score.js';
import { loadWinExpectancy } from '../site/js/rating/v2/mlbwe.js';
import { v2TimelineOpts } from '../site/js/rating/v2/wp.js';
import { leagueHistory, SEASONS } from './lib/history.mjs';
import { toGame } from './backfill-targets.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const N = +arg('n', 1500);
const CONC = +arg('concurrency', 6);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : x);

await loadWinExpectancy();
const hist = await leagueHistory('mlb');
const games = hist.filter((h) => SEASONS.mlb.eval.includes(h.season)).flatMap((h) => h.games)
  .filter((g) => g.done && !g.x).sort((a, b) => new Date(b.start) - new Date(a.start)).slice(0, N);
const rows = [];
let errors = 0;
let n = 0;
await mapLimit(games, CONC, async (g) => {
  try {
    const detail = await ADAPTERS.mlb.summary(toGame(g), { advanced: false });
    const m = measure(detail, { timelineOpts: v2TimelineOpts('mlb') });
    if (m.timeline.source !== 'we-table') throw new Error('no base state');
    rows.push(BASE_COLUMNS.map((c) => { const v = m.base[c]; return Array.isArray(v) ? v.map(r4) : r4(v ?? null); }));
  } catch { errors++; }
  if (++n % 100 === 0) console.log(`${n}/${games.length} (${errors} errors)`);
});
const old = JSON.parse(await readFile('site/data/calibration/mlb.json', 'utf8'));
await writeFile('site/data/calibration/mlb.v2.json', JSON.stringify({
  league: 'mlb', engine: 'v2', generated: new Date().toISOString(), window: old.window, n: rows.length,
  columns: BASE_COLUMNS, rows, prior: old.prior,
}));
console.log(`mlb.v2.json: ${rows.length} games, ${errors} skipped`);
