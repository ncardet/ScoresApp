#!/usr/bin/env node
// Tune the engine v5 post-game rating against the labeled fixtures (test/fixtures/labeled_games.csv),
// the classic/blowout fixtures, and the base rates of the backfilled games (.cache/targets):
// the median game should rate 50-55 and about 3% of regular-season games should be Great.
// Calibration is rebuilt from the backfilled games for every candidate.
// Dev tool: prints the best settings; does not edit config/rating.js.
//
//   node scripts/tune-rating.mjs              # current settings: hits, misses, base rates
//   node scripts/tune-rating.mjs --search 300 # seeded random search + local refinement
//   node scripts/tune-rating.mjs --f1         # F1 weights on the labeled races

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import RATING from '../site/config/rating.js';
import { measure, ratingFromBase, f1RatingFromRaw } from '../site/js/rating/index.js';
import { prepareCalibration, COMPONENTS } from '../site/js/rating/calibrate.js';
import { SEASONS } from './lib/history.mjs';
import { TARGET_DIR } from './backfill-targets.mjs';
import { calibrationFile } from './lib/calibration.mjs';
import { loadFixture, FIXTURE_NAMES } from '../test/load-fixture.mjs';
import { loadLabeled } from '../test/load-labeled.mjs';

const BANDS = {
  G: (v) => v >= 85, G95: (v) => v >= 85, GOOD: (v) => v >= 65 && v < 85, D: (v) => v < 40,
  DOK: (v) => v < 65, OK: (v) => v >= 40 && v < 65, OKMAX: (v) => v <= 64,
  great: (v) => v >= 85, good: (v) => v >= 65 && v < 85, dull: (v) => v < 40,
};
// Signed distance into the target band (negative = outside), for a robustness bonus.
const MARGIN = {
  G: (v) => v - 85, G95: (v) => v - 85, great: (v) => v - 85, GOOD: (v) => Math.min(v - 65, 84.5 - v), good: (v) => Math.min(v - 65, 84.5 - v),
  D: (v) => 39.5 - v, dull: (v) => 39.5 - v, DOK: (v) => 64.5 - v, OK: (v) => Math.min(v - 40, 64.5 - v), OKMAX: (v) => 64.5 - v,
};
const bound = (band) => /^(MIN|MAX)(\d+)$/.exec(band);
const inBand = (band, v) => { const m = bound(band); return m ? (m[1] === 'MIN' ? v >= +m[2] : v <= +m[2]) : BANDS[band](v); };
const marginOf = (band, v) => { const m = bound(band); return m ? (m[1] === 'MIN' ? v - +m[2] : +m[2] - v) : MARGIN[band] ? MARGIN[band](v) : 0; };

async function targetBases(league) {
  const out = [];
  for (const s of SEASONS[league]?.eval || []) {
    try {
      const c = JSON.parse(await readFile(join(TARGET_DIR, league, `${s}.json`), 'utf8'));
      for (const v of Object.values(c)) if (v.b?.fw) out.push(v);
    } catch { /* none */ }
  }
  return out;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

/** Rate every fixture, and every backfilled game for the base rates, under the current settings. */
export function evaluate(fixtures, calFiles) {
  const cals = {};
  const rates = {};
  for (const [league, file] of Object.entries(calFiles)) {
    const cal = prepareCalibration(file, league);
    cals[league] = cal;
    const vals = file.rows.map((r) => ({ b: Object.fromEntries(COMPONENTS.map((c, i) => [c, r[i]])) }))
      .map(({ b }) => ({ v: ratingFromBase(b, cal, league).value, reg: (b.sm ?? 1) <= 1.03 }));
    const reg = vals.filter((x) => x.reg);
    rates[league] = {
      n: vals.length,
      median: median(vals.map((x) => x.v)),
      great: reg.filter((x) => x.v >= 85).length / Math.max(1, reg.length),
      greatAll: vals.filter((x) => x.v >= 85).length / Math.max(1, vals.length),
      dull: vals.filter((x) => x.v < 40).length / Math.max(1, vals.length),
    };
  }
  const results = [];
  for (const f of fixtures) {
    const cal = cals[f.calLeague];
    if (!cal) continue;
    const v = Math.round(ratingFromBase(f.base, cal, f.league).value);
    results.push({ ...f, value: v, ok: inBand(f.band, v), margin: marginOf(f.band, v) });
  }
  return { results, rates };
}

async function main() {
  const labeled = await loadLabeled();
  if (process.argv.includes('--f1')) return tuneF1(labeled);
  const { LEAGUE_BY_KEY } = await import('../site/js/core/leagues.js');
  const fixtures = [];
  for (const { fx, detail } of labeled) {
    if (fx.league === 'f1') continue;
    fixtures.push({ slug: fx.slug, league: fx.league, calLeague: LEAGUE_BY_KEY[fx.league]?.calibrateAs || fx.league, band: fx.band, base: measure(detail).base, kind: 'labeled', report: /^Report/.test(fx.note || fx.notes || '') });
  }
  for (const name of FIXTURE_NAMES) {
    const { fx, detail } = await loadFixture(name);
    if (fx.league === 'f1') continue;
    fixtures.push({ slug: name, league: fx.league, calLeague: fx.league, band: fx.expect, base: measure(detail).base, kind: 'classic' });
  }
  const leagues = [...new Set([...fixtures.map((f) => f.calLeague), ...Object.keys(SEASONS)])].filter((l) => l !== 'f1');
  const calFiles = {};
  for (const l of leagues) {
    const entries = await targetBases(l);
    if (entries.length >= 50) calFiles[l] = calibrationFile(l, entries);
  }
  const report = (label) => {
    const { results: r, rates } = evaluate(fixtures, calFiles);
    const lab = r.filter((x) => x.kind === 'labeled');
    const cls = r.filter((x) => x.kind === 'classic');
    const lowGreat = lab.filter((x) => /^G9?5?$/.test(x.band) && x.value < 75);
    const margin = [...lab, ...cls].reduce((t, x) => t + Math.max(-15, Math.min(6, x.margin)), 0) / (lab.length + cls.length);
    const rs = Object.values(rates);
    const greatShare = rs.reduce((t, x) => t + x.great * x.n, 0) / rs.reduce((t, x) => t + x.n, 0);
    const medOff = rs.reduce((t, x) => t + Math.max(0, 50 - x.median, x.median - 55), 0) / rs.length;
    return {
      label,
      hit: lab.filter((x) => x.ok).length / lab.length,
      hits: `${lab.filter((x) => x.ok).length}/${lab.length}`,
      reportHits: `${lab.filter((x) => x.report && x.ok).length}/${lab.filter((x) => x.report).length}`,
      classic: cls.filter((x) => x.ok).length,
      nClassic: cls.length,
      lowGreat: lowGreat.length,
      margin,
      greatShare,
      medOff,
      rates,
      misses: [...lab, ...cls].filter((x) => !x.ok).map((x) => `${x.slug}[${x.band}]=${x.value}`),
      results: r,
    };
  };
  const cur = report('current');
  printReport(cur, process.argv.includes('--all'));
  if (process.argv.includes('--search')) return search(report);
}

function printReport(r, all) {
  console.log(`labeled ${r.hits} in band (report fixtures ${r.reportHits}), classics ${r.classic}/${r.nClassic}, Great<75: ${r.lowGreat}, margin ${r.margin.toFixed(1)}`);
  console.log(`regular-season Great share ${(r.greatShare * 100).toFixed(1)}%`);
  for (const [l, x] of Object.entries(r.rates)) console.log(`  ${l.padEnd(5)} n ${String(x.n).padStart(4)}  median ${x.median.toFixed(1)}  Great ${(x.great * 100).toFixed(1)}% (all ${(x.greatAll * 100).toFixed(1)}%)  Dull ${(x.dull * 100).toFixed(1)}%`);
  console.log(`misses:\n  ${r.misses.join('\n  ')}`);
  if (all) for (const x of r.results) console.log(`  ${x.ok ? '  ' : 'X '}${x.slug.padEnd(40)} ${x.band.padEnd(6)} ${x.value}`);
}

// ---------- random search + local refinement (seeded, reproducible) ----------

const SPORTS = ['football', 'basketball', 'baseball', 'hockey', 'soccer'];
const WKEYS = ['swing', 'maxSwing', 'comeback', 'closeness', 'finish', 'leadChanges'];

function snapshot() {
  return JSON.parse(JSON.stringify({ w: RATING.weightsBySport, k: RATING.lateK, full: RATING.maxSwing.full, decay: RATING.finish.decay, lock: RATING.finish.wpLock, lateBase: RATING.comeback.lateBase, trust: RATING.soccerCloseTrust ?? 0.6 }));
}
function apply(p) {
  RATING.weightsBySport = p.w;
  RATING.lateK = p.k;
  RATING.maxSwing.full = p.full;
  RATING.finish.decay = p.decay;
  RATING.finish.wpLock = p.lock;
  RATING.comeback.lateBase = p.lateBase;
  RATING.soccerCloseTrust = p.trust;
}

function rng(seed) {
  let x = seed >>> 0;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
const r2 = (x) => Math.round(x * 100) / 100;

function perturb(p, rand, scale) {
  const q = JSON.parse(JSON.stringify(p));
  for (const s of SPORTS) {
    for (const k of WKEYS) if (rand() < 0.3) q.w[s][k] = r2(Math.min(0.4, Math.max(0.02, q.w[s][k] + (rand() - 0.5) * 0.1 * scale)));
    if (rand() < 0.2) q.k[s] = r2(Math.min(4, Math.max(1, q.k[s] + (rand() - 0.5) * 1 * scale)));
  }
  if (rand() < 0.3) q.full = r2(Math.min(0.8, Math.max(0.35, q.full + (rand() - 0.5) * 0.2 * scale)));
  if (rand() < 0.3) q.decay = r2(Math.min(12, Math.max(4, q.decay + (rand() - 0.5) * 3 * scale)));
  if (rand() < 0.2) q.lock = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95][Math.floor(rand() * 6)];
  if (rand() < 0.3) q.lateBase = r2(Math.min(0.9, Math.max(0.3, q.lateBase + (rand() - 0.5) * 0.3 * scale)));
  if (rand() < 0.3) q.trust = r2(Math.min(1, Math.max(0.35, q.trust + (rand() - 0.5) * 0.3 * scale)));
  return q;
}

async function search(report) {
  const n = +(process.argv[process.argv.indexOf('--search') + 1]) || 300;
  const rand = rng(20261205);
  const start = snapshot();
  // Labeled hit rate first; classics; no Great below 75; base rates near the report's
  // (Great ~3% of regular-season games, median 50-55); margin as a tie-breaker.
  // A pull toward the report's weights keeps the search from overfitting ~90 fixtures.
  const drift = (p) => SPORTS.reduce((t, s) => t + WKEYS.reduce((u, k) => u + Math.abs(p.w[s][k] - start.w[s][k]), 0), 0)
    + SPORTS.reduce((t, s) => t + Math.abs(p.k[s] - start.k[s]) / 3, 0);
  const score = (r, p) => r.hit * 100 + r.classic * 2 - r.lowGreat * 8 + r.margin * 0.5
    - Math.max(0, Math.abs(r.greatShare - 0.035) - 0.01) * 400 - r.medOff * 3 - drift(p) * 6;
  const evalP = (p) => { apply(p); const r = report(''); return { p, r, s: score(r, p) }; };
  let best = evalP(start);
  console.log(`start score ${best.s.toFixed(1)}`);
  for (let i = 0; i < n; i++) {
    const e = evalP(perturb(best.p, rand, i < n / 2 ? 2 : 0.7));
    if (e.s > best.s) { best = e; console.log(`  ${i}: ${e.s.toFixed(1)} hits ${e.r.hits} great ${(e.r.greatShare * 100).toFixed(1)}%`); }
  }
  apply(start);
  printReport(best.r);
  console.log('best settings:', JSON.stringify(best.p));
}

// ---------- F1: weights for the race rating, on the labeled races ----------

async function tuneF1(labeled) {
  const { measureF1 } = await import('../site/js/rating/f1.js');
  const { raceControlSummary } = await import('../site/js/adapters/f1.js');
  const { F1_COMPONENTS } = await import('../site/js/rating/calibrate.js');
  const cache = JSON.parse(await readFile(join(TARGET_DIR, 'f1', 'races.json'), 'utf8'));
  const rows = Object.entries(cache).filter(([k, r]) => k !== '_standings' && r.input).map(([, r]) => {
    const m = measureF1({ f1: { laps: r.input.laps, control: raceControlSummary(r.input.rc), classification: r.input.classification, standings: cache._standings?.[r.year] || null, raceIndex: r.raceIndex } });
    return F1_COMPONENTS.map((c) => m.raw[c]);
  });
  const fixtures = labeled.filter(({ fx }) => fx.league === 'f1').map(({ fx, detail }) => { const m = measureF1(detail); return { slug: fx.slug, band: fx.band, raw: m.raw, stakes: m.facts.stakes }; });
  console.log(`F1: ${rows.length} re-measured races, ${fixtures.length} labeled`);
  const evalW = (w) => {
    RATING.f1.weights = w;
    const cal = prepareCalibration({ columns: F1_COMPONENTS, rows }, 'f1');
    const all = rows.map((r) => f1RatingFromRaw(Object.fromEntries(F1_COMPONENTS.map((c, i) => [c, r[i]])), cal, null).value);
    const res = fixtures.map((f) => {
      const v = Math.round(f1RatingFromRaw(f.raw, cal, f.stakes).value);
      return { slug: f.slug, band: f.band, v, ok: inBand(f.band, v), margin: marginOf(f.band, v) };
    });
    res.median = median(all);
    res.great = all.filter((v) => v >= 85).length / all.length;
    return res;
  };
  const current = { ...RATING.f1.weights };
  const show = (label, r) => console.log(label, `${r.filter((x) => x.ok).length}/${r.length}`, `median ${r.median.toFixed(1)} Great ${(r.great * 100).toFixed(1)}%`, r.map((x) => `${x.slug}[${x.band}]=${x.v}${x.ok ? '' : ' MISS'}`).join(' · '));
  show('current', evalW(current));
  const keys = Object.keys(current);
  const rand = rng(91);
  const score = (r, w) => r.filter((x) => x.ok).length * 10 + r.reduce((t, x) => t + Math.max(-15, Math.min(6, x.margin)), 0) / r.length * 0.6
    - keys.reduce((t, k) => t + Math.abs(w[k] - current[k]), 0) * 2 - Math.max(0, Math.abs(r.great - 0.04) - 0.02) * 200;
  let best = { w: current, r: evalW(current) };
  best.s = score(best.r, best.w);
  for (let i = 0; i < 3000; i++) {
    const w = Object.fromEntries(keys.map((k) => [k, Math.round((i < 1500 ? 0.04 + rand() * 0.32 : Math.min(0.4, Math.max(0.02, best.w[k] + (rand() - 0.5) * 0.08))) * 100) / 100]));
    const r = evalW(w);
    const sc = score(r, w);
    if (sc > best.s) best = { w, r, s: sc };
  }
  RATING.f1.weights = current;
  show('best', best.r);
  console.log('weights:', JSON.stringify(best.w));
}

main();
