// Calibration rows from the backfilled target cache (.cache/targets), shared by the backtest
// (which writes site/data/calibration/<league>.json) and the rating tuner, so both see exactly the
// rows the app will load.
//
// Rows are engine v5 base measurements in BASE_COLUMNS order (site/js/rating/score.js). The app
// derives components, weights and scales from them when it loads a file, so changing any knob in
// config/rating.js only needs the files rewritten when the measurements themselves change.

import RATING from '../../site/config/rating.js';
import { BASE_COLUMNS as COMPONENTS } from '../../site/js/rating/score.js';

export const CAL_ROWS_MAX = 1500;
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);

/** Component row for one cached target entry (base measurements; legacy entries carry raw rows). */
// Per-bin arrays at 3 decimals keep the files small (they are most of each row).
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : 0);

export function targetRow(t) {
  if (!t?.b?.fw) return null;
  return COMPONENTS.map((k) => (Array.isArray(t.b[k]) ? t.b[k].map(r3) : t.b[k] == null ? null : r4(t.b[k])));
}

/** Deterministic sample of n items (same picks for the same input length). */
export function sample(arr, n, seed = 7) {
  if (arr.length <= n) return arr;
  const a = [...arr];
  let s = seed;
  const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** A calibration file for a league from its target entries. */
export function calibrationFile(league, entries, window = '') {
  const rows = sample(entries.map(targetRow).filter(Boolean), CAL_ROWS_MAX);
  return { league, engine: RATING.version, generated: new Date().toISOString(), window, n: rows.length, columns: COMPONENTS, rows };
}
