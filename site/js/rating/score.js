// Engine v5 scoring from base measurements (see measure() in index.js). Shared by the app, the
// calibration loader, the backfill and the tuner, so they all score a game the same way.
//
//   rating = stakes( curve(percentile of [curve(percentile of composite) + bonuses]) )
//   curve     = 52 + 17.5 z, so the median game is 52 and the top 3% are Great (85+)
//   composite = per-sport weighted sum of the in-game components (each 0..1), lifted <=10% by
//               team quality and scoring
//   The second pass re-ranks past games after their bonuses, so overtime and upsets reorder
//   games without inflating the share of Great games.
//   bonuses   = overtime scaled by rarity + upset + novelty (rating points)
//   stakes    = multiplier on the part above 50 (1.00 regular season ... 1.30 winner-take-all)

import RATING from '../../config/rating.js';
import { LEAGUE_BY_KEY } from '../core/leagues.js';
import {
  swingFromBins, maxSwingFromBins, maxSwingScore, comebackScore, finishScore, lateLeadChangeScore, LOCK_LEVELS,
} from './components.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Base measurement columns stored per game in calibration files (arrays allowed). */
export const BASE_COLUMNS = ['swb', 'mxb', 'el', 'su', 'cl', 'mw', 'mt', 'ft', 'fw', 'ff', 'll', 'ot', 'so', 'pn', 'inn', 'sd', 'po', 'np', 'pc', 'q', 'st', 'riv', 'rk', 'sm', 'pp', 'os'];

export const sportOf = (league) => LEAGUE_BY_KEY[league]?.sport || 'football';

/**
 * Finish time: the later of the last lead change / tie and the last moment the winner's win
 * probability was below the lock level (a held lead still in doubt), the latter capped at the
 * end of regulation.
 */
export function finishTau(b, R = RATING) {
  const F = R.finish;
  const i = LOCK_LEVELS.indexOf(F.wpLock);
  const held = Array.isArray(b.fw) && i >= 0 ? Math.min(1, b.fw[i] ?? 0) * (F.heldCredit ?? 1) : 0;
  return Math.max(b.ft ?? 0, held);
}

/** Raw components (0..1 except swing and pace, which are scaled per league) from base measurements. */
export function componentsFrom(b, league, R = RATING) {
  const sport = sportOf(league);
  const k = R.lateK[sport] ?? 2.5;
  const swb = b.swb || new Array(11).fill(0);
  return {
    swing: swingFromBins(swb, b.el ?? 1, k),
    maxSwing: maxSwingScore(maxSwingFromBins(b.mxb || [], k), b.su || 0, R),
    comeback: comebackScore(b.mw ?? 0.5, b.mt ?? 1, R),
    closeness: b.cl ?? 0,
    finish: finishScore(finishTau(b, R), b.ff, R),
    leadChanges: lateLeadChangeScore(b.ll ?? 0, R),
    pace: b.pc ?? 0,
    quality: b.q ?? 0.5,
  };
}

/** Components to 0..1 with the league scales (95th percentiles of swing and pace). */
export function normalize(c, scales = {}) {
  return {
    swing: clamp01(c.swing / (scales.swing || 3)),
    maxSwing: clamp01(c.maxSwing),
    comeback: clamp01(c.comeback),
    closeness: clamp01(c.closeness) * (scales.closeTrust ?? 1),
    finish: clamp01(c.finish),
    leadChanges: clamp01(c.leadChanges),
    pace: clamp01(c.pace / (scales.pace || 1.6)),
    quality: clamp01(c.quality ?? 0.5),
  };
}

export function weightsFor(league, R = RATING) {
  return R.weightsBySport[sportOf(league)] || R.weightsBySport.football;
}

/** Components that lift the in-game composite instead of adding to it. */
const LIFT = ['quality', 'pace'];

/**
 * Weighted composite 0..1 of the in-game components, then lifted by up to 2 x (quality + pace
 * weights), i.e. x1.10 at the defaults. A lift, not a term, so a blowout between good,
 * high-scoring teams stays at the bottom and low scoring never subtracts.
 */
export function composite(norm, weights) {
  let s = 0;
  let w = 0;
  let lift = 0;
  for (const [k, wk] of Object.entries(weights)) {
    if (norm[k] == null || !wk) continue;
    if (LIFT.includes(k)) { lift += 2 * wk * norm[k]; continue; }
    s += wk * norm[k];
    w += wk;
  }
  return w ? (s / w) * (1 + lift) : 0;
}

/** Overtime bonus in rating points, scaled by how rare extra time is in the sport. */
export function overtimeBonus(b, league, R = RATING) {
  const O = R.overtime;
  const sport = sportOf(league);
  const rare = (p) => Math.min(O.cap, O.perLn * Math.log(1 / p));
  let pts = 0;
  if (sport === 'soccer') {
    if (b.ot) pts += O.soccerExtraTime;
    if (b.pn) pts += O.penalties;
  } else if (sport === 'hockey') {
    if (b.ot) pts += (b.po || (b.sm ?? 1) >= 1.08) && !b.so ? O.hockeyPlayoff + O.hockeyExtraOt * (b.ot - 1) : rare(O.rate.nhl ?? 0.23);
  } else if (sport === 'baseball') {
    if (b.inn > 0) pts += rare(O.rate[league] ?? 0.09) + Math.min(O.extraInningCap, O.extraInning * (b.inn - 1));
  } else if (b.ot > 0) {
    pts += rare(O.rate[league] ?? 0.06) + Math.min(O.extraInningCap, O.hockeyExtraOt * (b.ot - 1));
  }
  if (b.sd) pts += Math.min(O.suddenDeathCap, O.suddenDeathRound * b.sd);
  return pts;
}

/** Upset bonus: the winner (leader) was a clear underdog and the game stayed close. */
export function upsetBonus(b, R = RATING) {
  if (b.pp == null || !(b.os || b.ot || b.inn)) return 0;
  const U = R.upset;
  return U.max * clamp01((U.from - b.pp) / U.span);
}

export function bonusFrom(b, league, R = RATING) {
  const ot = overtimeBonus(b, league, R);
  const upset = upsetBonus(b, R);
  const novelty = Math.min(R.noveltyCap ?? 8, b.np || 0);
  return { ot, upset, novelty, total: ot + upset + novelty };
}

/** Stakes lift only the part of a rating above 50, so they can't rescue a dull game. */
export function applyStakes(v, m = 1) {
  return v > 50 ? 50 + (v - 50) * m : v;
}

/** Percentile within the league's past games -> 52 + 17.5 z. */
export function percentileToRating(p, R = RATING) {
  const C = R.calibration;
  const z = invNorm(Math.min(C.pMax, Math.max(C.pMin, p)));
  return C.median + C.sd * z;
}

// Acklam's inverse normal CDF (kept local to avoid an import cycle with wp.js users).
function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const bb = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((bb[0] * r + bb[1]) * r + bb[2]) * r + bb[3]) * r + bb[4]) * r + 1);
}
