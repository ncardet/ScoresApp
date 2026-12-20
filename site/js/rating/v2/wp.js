// v2 win-probability sources that differ from v1.
//   MLB: ESPN's baseball win probability is unreliable, so v2 uses the Tango-style win-expectancy
//   table (data/mlb-win-expectancy.json) keyed by inning, half, outs, bases and run difference,
//   with the pre-game edge added on the log-odds scale and fading as the game runs out.

import { baseballT } from '../../core/gametime.js';
import { winExpectancyTable, homeWE } from './mlbwe.js';

const logit = (p) => Math.log(p / (1 - p));
const sigm = (x) => 1 / (1 + Math.exp(-x));

/** Points [{t, wp}] for an MLB game from the WE table, or null when the plays lack base state. */
export function mlbWePoints(detail, { progress, final, preProb, result }) {
  const table = winExpectancyTable();
  const plays = (detail.plays || []).filter((p) => p.t != null && p.t <= progress + 1e-9);
  if (!table || !plays.length || !plays.some((p) => p.bases != null && p.outs != null)) return null;
  const edge = preProb != null ? logit(Math.min(0.9, Math.max(0.1, preProb))) : 0;
  const adj = (we, t) => sigm(logit(Math.min(0.999, Math.max(0.001, we))) + edge * Math.max(0, 1 - t));
  const pts = [{ t: 0, wp: adj(homeWE(table, { inning: 1, half: 'top', outs: 0, bases: 0, diff: 0 }), 0) }];
  for (const p of plays) {
    if (p.outs == null || p.hs == null) continue;
    let inning = p.period || 1;
    let half = p.half || 'top';
    let outs = p.outs;
    let bases = p.bases ?? 0;
    const diff = p.hs - p.as;
    if (outs >= 3) {
      outs = 0;
      if (half === 'top') half = 'bottom'; else { half = 'top'; inning++; }
      bases = inning >= 10 ? 2 : 0;
      // Game over: home leads after the top of the 9th+, or anyone leads after a full extra inning.
      if (half === 'bottom' && inning >= 9 && diff > 0) { pts.push({ t: baseballT(inning, 'top', 3), wp: 1 }); continue; }
      if (half === 'top' && inning >= 10 && diff !== 0) { pts.push({ t: baseballT(inning - 1, 'bottom', 3), wp: diff > 0 ? 1 : 0 }); continue; }
    }
    if (p.half === 'bottom' && (p.period || 0) >= 9 && diff > 0) { pts.push({ t: p.t, wp: 1 }); continue; } // walk-off
    const t = baseballT(inning, half, outs);
    pts.push({ t: Math.max(p.t, t - 1e-6), wp: adj(homeWE(table, { inning, half, outs, bases, diff }), t) });
  }
  pts.sort((a, b) => a.t - b.t);
  if (final && result != null) pts.push({ t: Math.max(progress, pts.at(-1).t), wp: result });
  return pts;
}

export function v2TimelineOpts(league) {
  if (league === 'mlb') return { points: mlbWePoints, source: 'we-table' };
  return {};
}
