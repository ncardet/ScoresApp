// Excitement model v2 profile: config/rating.js (shared constants: leagues, novelty flags,
// rivalries...) overlaid with config/excitement.json "final". Registered with the calibration
// loader so getCalibration(league, 'v2') scores past games the v2 way.

import RATING from '../../../config/rating.js';
import X from '../../../config/excitement.json' with { type: 'json' };
import { registerProfile } from '../calibrate.js';

export const XCFG = X;

export const R2 = {
  ...RATING,
  ...X.final,
  model: 'v2',
  version: X.version,
  livePending: X.live.pending,
  f1Bonus: X.f1.bonus,
  ownCalibration: X.ownCalibration || [],
};

registerProfile('v2', R2);

/**
 * v5 stakes tiers (stored per game as `sm`) mapped to the v2 table: no rivalry/ranked lift
 * (regular season is 1.00) and a title-series game is 1.18 whether or not it's an elimination.
 */
export function stakesV2(sm = 1) {
  const T = X.final.stakesTiers;
  if (sm >= 1.3 - 1e-9) return T.winnerTakeAll;
  if (sm >= 1.18 - 1e-9) return T.titleSeries;
  if (sm >= 1.15 - 1e-9) return T.semifinal;
  if (sm >= 1.12 - 1e-9) return T.elimination;
  if (sm >= 1.08 - 1e-9) return T.playoff;
  return T.regular;
}
