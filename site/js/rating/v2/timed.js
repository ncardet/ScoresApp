// Olympic timed finals (sprints, swims): final rating only, no live rating.
//
//   margin_score = 100 * clamp(1 - log10(margin / m_floor) / log10(m_typ / m_floor), 0, 1)
//   score = 50 + 0.45 * margin_score + 15 * (winner trailed at the last split)
//           + record bonus (WR +6, OR +3, "closest ever" +3; capped at 8)
//   then Olympic-final stakes (x1.30 above 50), clamped to 0..100.
// m_floor: 0.005 s for sprints, 0.01 s for swims. m_typ: the typical winning margin of that final.
// ESPN has no timing data for these events, so ratings are made from entered results.

import { XCFG as X } from './profile.js';
import { applyStakes } from '../score.js';

const O = X.olympic;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function marginScore(margin, mFloor, mTyp) {
  const m = Math.max(margin, mFloor);
  return 100 * clamp(1 - Math.log10(m / mFloor) / Math.log10(mTyp / mFloor), 0, 1);
}

/**
 * @param {{margin: number, kind: 'sprint'|'swim', typical: number, trailedAtLastSplit?: boolean,
 *   records?: ('WR'|'OR'|'closest')[]}} r
 */
export function rateTimedFinal(r) {
  const floor = O.mFloor[r.kind] ?? O.mFloor.sprint;
  const ms = marginScore(r.margin, floor, r.typical);
  const rec = Math.min(O.record.cap, (r.records || []).reduce((a, k) => a + (O.record[k] || 0), 0));
  const raw = 50 + O.weight * ms + (r.trailedAtLastSplit ? O.trailedAtLastSplit : 0) + rec;
  return { value: Math.round(clamp(applyStakes(raw, O.stakes), 0, 100)), marginScore: ms, record: rec };
}
