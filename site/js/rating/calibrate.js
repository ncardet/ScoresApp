// Calibration: raw scores -> 0..100 by percentile within each league.
//
// site/data/calibration/<league>.json holds base measurements for a sample of past games
// (BASE_COLUMNS in score.js; written by scripts/backtest.mjs --write and scripts/backfill.mjs).
// On load we compute:
//   scales     95th percentile of swing / pace (normalises those components)
//   finals     sorted composites of past games under the CURRENT weights
//   withBonus  sorted curve values + bonuses of the same games (second ranking pass)
//   prior      sorted pre-game prior scores
// so editing weights in config/rating.js never needs a new backfill.

import RATING from '../../config/rating.js';
import { normCdf } from './wp.js';
import { LEAGUE_BY_KEY } from '../core/leagues.js';
import { f1Bonus } from './f1.js';
import { BASE_COLUMNS, componentsFrom, normalize, composite, weightsFor, percentileToRating, bonusFrom } from './score.js';

export { normalize } from './score.js';
export const COMPONENTS = BASE_COLUMNS;
export const F1_COMPONENTS = ['leadChanges', 'overtakes', 'finalGap', 'incidents', 'stakes', 'recovery', 'margin', 'lateSc'];
const SCALED = ['swing', 'pace'];
const F1_SCALED = ['leadChanges', 'overtakes'];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const omitKeys = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const asc = (a, b) => a - b;

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Mid-rank percentile of x within sorted values, interpolated, in [0, 1]. */
export function percentile(sorted, x) {
  const n = sorted.length;
  if (!n) return 0.5;
  if (x < sorted[0]) return 0; // duller than every sampled game
  if (x > sorted[n - 1]) return 1; // better than every sampled game
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= x) lo = mid; else hi = mid;
  }
  const frac = sorted[hi] > sorted[lo] ? (x - sorted[lo]) / (sorted[hi] - sorted[lo]) : 0;
  return (lo + 0.5 + frac) / n;
}

/**
 * Weighted average of the normalized components, then multiplied by (1 + sum of amplifier × value):
 * an amplifier (stakes) scales the in-game excitement instead of adding to it, so a regular-season
 * classic is not capped below a playoff game and stakes can't rescue a dull game.
 */
export function weighted(norm, weights, amps = null) {
  let s = 0;
  let w = 0;
  for (const [k, wk] of Object.entries(weights)) {
    if (norm[k] == null || !wk) continue;
    s += wk * norm[k];
    w += wk;
  }
  let m = 1;
  if (amps) for (const [k, a] of Object.entries(amps)) if (norm[k] != null && a) m += a * norm[k];
  return (w ? s / w : 0) * m;
}

export function normalizeF1(raw, scales) {
  return {
    leadChanges: clamp01(raw.leadChanges / scales.leadChanges),
    overtakes: clamp01(raw.overtakes / scales.overtakes),
    finalGap: clamp01(raw.finalGap),
    incidents: clamp01(raw.incidents),
    stakes: clamp01(raw.stakes),
    recovery: clamp01(raw.recovery ?? 0),
  };
}

/**
 * Build a usable calibration object from a calibration file (or defaults when missing).
 * Team sports: rows are base measurements (BASE_COLUMNS, engine v5); files from an older engine
 * are ignored until the backfill is re-run (the fallback normal curve is used meanwhile).
 */
export function prepareCalibration(file, league, R = RATING) {
  const isF1 = league === 'f1';
  const defaults = isF1 ? RATING.f1.scales : (RATING.leagues[league]?.scales || { swing: 3, pace: 1.6 });
  const closeTrust = !isF1 && RATING.leagues[league]?.goalsPerGame ? (R.soccerCloseTrust ?? 0.6) : 1;
  const empty = { league, model: R.model || 'v1', provisional: !!R.minCalibrationGames, n: 0, scales: { ...defaults, closeTrust }, finals: null, prior: null, generated: null };
  if (!file?.rows?.length) return empty;
  const cols = file.columns || [];
  if (isF1 ? !cols.includes('recovery') : !cols.includes('swb')) return { ...empty, stale: true };
  const rows = file.rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
  const comps = isF1 ? rows : rows.map((b) => componentsFrom(b, league, R));
  const scales = { ...defaults, closeTrust };
  for (const k of isF1 ? F1_SCALED : SCALED) {
    const v = quantile(comps.map((r) => r[k]).filter(Number.isFinite).sort(asc), 0.95);
    if (v > 0) scales[k] = v;
  }
  const scores = comps.map((c) => (isF1 ? weighted(normalizeF1(c, scales), RATING.f1.weights) : composite(normalize(c, scales), weightsFor(league, R))));
  const finals = [...scores].sort(asc);
  // Live v2: the banked score leaves out measures that can't be judged until the end.
  const pend = !isF1 && R.livePending?.length ? R.livePending : null;
  const finalsBanked = pend ? comps.map((c) => composite(normalize(c, scales), omitKeys(weightsFor(league, R), pend))).sort(asc) : null;
  // Second pass: the same games on the curve plus their bonuses, so a rating is a
  // percentile among past games after overtime / upset / novelty points.
  const bonusOf = (i) => (isF1 ? f1Bonus(rows[i], R).total : bonusFrom(rows[i], league, R).total);
  // v2 skips the second pass (config rerank: false): bonuses simply add on the curve.
  const withBonus = R.rerank === false ? null : scores.map((x, i) => percentileToRating(percentile(finals, x), R) + bonusOf(i)).sort(asc);
  const prior = Array.isArray(file.prior) && file.prior.length ? [...file.prior].filter(Number.isFinite).sort(asc) : null;
  // Fewer past games than the model's minimum: provisional (fixed cut-points, flagged in the UI).
  // (The sample's own cut-points are still used when it has at least 20 games.)
  const provisional = rows.length < (R.minCalibrationGames ?? 0);
  return { league, model: R.model || 'v1', n: rows.length, scales, finals, finalsBanked, withBonus, provisional, prior, generated: file.generated || null, seasons: file.seasons || null };
}

/**
 * Curve value plus bonuses -> final position among past games (before stakes). Without a sample,
 * the bonuses simply add.
 */
export function rerank(v, cal, R = RATING) {
  if (!(cal?.withBonus?.length >= 20)) return v;
  return percentileToRating(percentile(cal.withBonus, v), R);
}

/** Composite score -> calibrated rating (before bonuses and stakes): 52 + 17.5 z(percentile). */
export function rawToRating(raw, cal, R = RATING) {
  let p;
  if (cal?.finals?.length >= 20) p = percentile(cal.finals, raw);
  else {
    const { median, spread } = R.fallbackDistribution || RATING.fallbackDistribution;
    p = normCdf((raw - median) / spread);
  }
  return percentileToRating(p, R);
}

/**
 * Pre-game prior -> predicted rating. Anchored on the league's past games: the median prior maps
 * to 50 and the 90th / 10th percentiles to +-35 points (before the `spread` shrink). A tanh soft
 * cap keeps the order among exceptional games (a Game 7 still beats a marquee regular-season game)
 * instead of flattening everything above the sample maximum.
 */
export function priorToRating(raw, cal) {
  const { spread, min, max } = RATING.prior;
  let z;
  if (cal?.prior?.length >= 20) {
    const med = quantile(cal.prior, 0.5);
    const hi = quantile(cal.prior, 0.9);
    const lo = quantile(cal.prior, 0.1);
    z = raw >= med ? (raw - med) / Math.max(1e-6, hi - med) : (raw - med) / Math.max(1e-6, med - lo);
  } else {
    z = (raw - 0.45) / 0.15;
  }
  const lin = 35 * z * spread;
  const top = max - 50;
  const bottom = 50 - min;
  return lin >= 0 ? 50 + top * Math.tanh(lin / top) : 50 + bottom * Math.tanh(lin / bottom);
}

// ---------- loading ----------

const CAL_DIR = new URL('../../data/calibration/', import.meta.url);
const cache = new Map();
const files = new Map();
const profiles = { v1: RATING };

/** Register a scoring profile (the v2 model registers itself from rating/v2/profile.js). */
export function registerProfile(name, R) { profiles[name] = R; }

async function readJson(url) {
  if (url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`calibration ${res.status}`);
  return res.json();
}

/** Calibration for a league (cached). Never throws: falls back to defaults. */
export function getCalibration(league, model = 'v1') {
  const R = profiles[model] || RATING;
  const key = `${model}:${league}`;
  if (!cache.has(key)) {
    // Test-only leagues (World Cup, Olympics) borrow a core league's past games.
    const name = LEAGUE_BY_KEY[league]?.calibrateAs || league;
    const load = (fileKey, fileName) => {
      if (!files.has(fileKey)) files.set(fileKey, readJson(new URL(`${fileName}.json`, CAL_DIR)).catch(() => null));
      return files.get(fileKey);
    };
    // A model can have its own measurements of past games (v2 MLB: <league>.v2.json).
    const own = model !== 'v1' && (R.ownCalibration || []).includes(name) ? load(`${league}.${model}`, `${name}.${model}`) : Promise.resolve(null);
    cache.set(key, own.then((f) => f || load(league, name)).then((file) => prepareCalibration(file, league, R)));
  }
  return cache.get(key);
}

/** Tests and scripts can inject calibration files directly. */
export function setCalibration(league, file, model = null) {
  files.set(model && model !== 'v1' ? `${league}.${model}` : league, Promise.resolve(file));
  for (const k of [...cache.keys()]) if (k.endsWith(`:${league}`)) cache.delete(k);
}
