#!/usr/bin/env node
// Share of Dull / OK / Good / Great final ratings per league over the calibration sample
// (the last full seasons), for excitement model v1 or v2. Regular season only by default.
//
//   node scripts/excitement-distribution.mjs [--model v2] [--all] [--json]

import { readFile, readdir } from 'node:fs/promises';
import { getCalibration, ratingFromBase } from '../site/js/rating/index.js';
import { finalFromBase } from '../site/js/rating/v2/index.js';
import X from '../site/config/excitement.json' with { type: 'json' };

const model = process.argv.includes('--model') ? process.argv[process.argv.indexOf('--model') + 1] : 'v2';
const all = process.argv.includes('--all');

export async function distribution(model = 'v2', { regularOnly = true } = {}) {
  const out = {};
  const files = (await readdir('site/data/calibration')).filter((f) => /^[a-z0-9]+\.json$/.test(f) && !['f1.json', 'suspense.json'].includes(f));
  for (const f of files) {
    const league = f.replace('.json', '');
    const ownFile = model === 'v2' && X.ownCalibration.includes(league) ? `site/data/calibration/${league}.v2.json` : `site/data/calibration/${f}`;
    const file = JSON.parse(await readFile(ownFile, 'utf8'));
    const cal = await getCalibration(league, model);
    const rows = file.rows.map((r) => Object.fromEntries(file.columns.map((c, i) => [c, r[i]])));
    const vals = [];
    for (const b of rows) {
      if (regularOnly && (b.po || (b.sm ?? 1) > 1.031)) continue;
      vals.push(Math.round(model === 'v2' ? finalFromBase(b, cal, league).value : ratingFromBase(b, cal, league).value));
    }
    const n = vals.length;
    const share = (lo, hi) => vals.filter((v) => v >= lo && v < hi).length / n;
    vals.sort((a, b) => a - b);
    out[league] = { n, dull: share(0, 40), ok: share(40, 65), good: share(65, 85), great: share(85, 101), median: vals[Math.floor(n / 2)] };
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const d = await distribution(model, { regularOnly: !all });
  if (process.argv.includes('--json')) console.log(JSON.stringify(d));
  else {
    const pct = (x) => `${(x * 100).toFixed(1)}%`.padStart(6);
    console.log(`model ${model}${all ? ' (all games)' : ' (regular season)'}   target dull 25% · ok 52% · good 20% · great 3%`);
    for (const [k, v] of Object.entries(d)) console.log(`${k.padEnd(14)} n=${String(v.n).padStart(4)}  dull ${pct(v.dull)}  ok ${pct(v.ok)}  good ${pct(v.good)}  great ${pct(v.great)}  median ${v.median}`);
  }
}
