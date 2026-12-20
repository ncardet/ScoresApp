// Excitement model v2: Banked + Suspense + Pressure.
//
//   Final:   rating = B (banked) alone, frozen at the final whistle.
//   Live:    core = (wB' B' + wS' S_adj) / (wB' + wS'),  Live = core + min(cap, wP P)
//            where B' is the banked score without the pending measures (finish, late lead changes,
//            extra-time and upset bonuses), whose share of B's weight moves to S;
//            S_adj = S (0.9 + 0.1 m) with stakes m, or min(S, 10) in garbage time;
//            P (0..100) is recent pressure, worth at most config live.pressureMaxPoints, 0 in
//            garbage time.
//   Display: w Predicted + (1 - w) Live, w = (1 - progress)^2.
//
// B uses the v2 constants (config/excitement.json "final"): late-weighted swing, biggest swing or
// surprise, comeback with a 0.5% floor, tension, finish exp(-8 (1 - tau)), late lead changes and a
// quality/pace lift, placed among the league's past games (52 + 17.5 z), then rarity-scaled
// extra-time, upset and novelty bonuses, then stakes above 50.

import { LEAGUE_BY_KEY } from '../../core/leagues.js';
import { componentsFrom, normalize, composite, weightsFor, bonusFrom, applyStakes, sportOf, percentileToRating } from '../score.js';
import { rawToRating, rerank, percentile, omitKeys } from '../calibrate.js';
import { inGameReasons } from '../explain.js';
import { liveBlend } from '../../predict/index.js';
import { R2, XCFG as X, stakesV2 } from './profile.js';
import { suspenseRaw, suspenseScore } from './suspense.js';
import { situation } from './situation.js';
import { nearMisses, withNearMisses } from './nearmiss.js';
import { v2TimelineOpts } from './wp.js';

export const MODEL_VERSION = `2.${X.version}`;
const clamp = (x, a = 0, b = 100) => Math.min(b, Math.max(a, x));

/** Final (banked) rating from base measurements under v2. */
export function finalFromBase(b, cal, league) {
  const comps = componentsFrom(b, league, R2);
  const norm = normalize(comps, cal?.scales || R2.leagues[league]?.scales);
  const raw = composite(norm, weightsFor(league, R2));
  const base = rawToRating(raw, cal, R2);
  const bonus = bonusFrom(b, league, R2);
  const m = stakesV2(b.sm ?? 1);
  const value = clamp(applyStakes(rerank(base + bonus.total, cal, R2), m));
  return { value, raw, base, bonus, norm, stakes: m };
}

/** Banked-so-far rating while live: pending measures and bonuses left out. */
export function bankedLive(b, cal, league) {
  const comps = componentsFrom(b, league, R2);
  const norm = normalize(comps, cal?.scales || R2.leagues[league]?.scales);
  const w = omitKeys(weightsFor(league, R2), X.live.pending);
  const raw = composite(norm, w);
  const p = cal?.finalsBanked?.length >= 20 ? percentile(cal.finalsBanked, raw) : null;
  const base = p != null ? percentileToRating(p, R2) : rawToRating(raw, cal, R2);
  const bonus = bonusFrom(b, league, R2);
  const banked = bonus.novelty; // extra time and upset are pending until the end
  const m = stakesV2(b.sm ?? 1);
  return { value: clamp(applyStakes(base + banked, m)), raw, base, norm, stakes: m, bonus };
}

/** Share of the (non-lift) composite weight held by the pending measures. */
export function pendingShare(league) {
  if (sportOf(league) === 'racing') return 0;
  const w = weightsFor(league, R2);
  let tot = 0;
  let pend = 0;
  for (const [k, v] of Object.entries(w)) {
    if (k === 'quality' || k === 'pace') continue;
    tot += v;
    if (X.live.pending.includes(k)) pend += v;
  }
  return tot ? pend / tot : 0;
}

/**
 * The live mix from banked B', suspense S and pressure P (all 0..100). Exposed for the replay
 * script and tests.
 */
export function liveMix({ banked, suspense, pressure, garbage, stakes = 1, league }) {
  const W = X.live.weights;
  const fp = pendingShare(league);
  const wB = W.banked * (1 - fp);
  const wS = W.suspense + W.banked * fp;
  const sAdj = garbage ? Math.min(suspense, X.garbage.suspenseCap) : Math.min(100, suspense * (X.stakesSuspense.base + X.stakesSuspense.perM * stakes));
  const core = (wB * banked + wS * sAdj) / (wB + wS);
  const nudge = garbage ? 0 : Math.min(X.live.pressureMaxPoints, W.pressure * pressure);
  return { core, sAdj, nudge, value: clamp(core + nudge), wB, wS };
}

const SHOWN = ['finish', 'maxSwing', 'comeback', 'swing', 'closeness', 'leadChanges', 'quality', 'pace'];

/**
 * v2 rating for a team-sport GameDetail. `measure` is index.js measure() (passed in to avoid an
 * import cycle). Returns the pieces index.js wraps into a Rating.
 */
export function rateTeamV2(detail, cal, { measure, predicted, end, replay = false } = {}) {
  const game = detail.game;
  const lg = LEAGUE_BY_KEY[game.league];
  const m = measure(detail, { timelineOpts: v2TimelineOpts(game.league) });
  const tl = m.timeline;
  const misses = nearMisses(detail, tl);
  const b = withNearMisses(m.base, misses);
  const live = game.state === 'in';
  const weights = weightsFor(game.league, R2);
  if (!live) {
    const r = finalFromBase(b, cal, game.league);
    const reasons = inGameReasons(m, r.norm, weights, { league: game.league, sport: lg.sport, final: tl.final, live: false, context: m.context, game, bonus: r.bonus });
    for (const x of misses.slice(-2)) reasons.push({ key: 'nearMiss', text: x.label, tone: '+', score: 0.06 });
    return {
      state: 'final', value: r.value, reasons, m, misses,
      extra: {
        components: Object.fromEntries(SHOWN.filter((k) => r.norm[k] != null).map((k) => [k, +r.norm[k].toFixed(3)])),
        raw: +r.raw.toFixed(4), banked: Math.round(r.value), inGame: Math.round(r.value),
        bonus: { ot: Math.round(r.bonus.ot), upset: Math.round(r.bonus.upset), novelty: Math.round(r.bonus.novelty) },
        stakes: r.stakes, provisional: !!cal?.provisional,
      },
    };
  }
  const B = bankedLive(b, cal, game.league);
  const st = situation(detail, tl, { end: end ?? tl.progress, replay });
  const sRaw = suspenseRaw(st);
  const S = suspenseScore(sRaw, sportOf(game.league));
  const mix = liveMix({ banked: B.value, suspense: S, pressure: st.pressure, garbage: st.garbage, stakes: B.stakes, league: game.league });
  const value = liveBlend(predicted?.value ?? 50, mix.value, Math.min(1, tl.progress));
  const reasons = inGameReasons(m, B.norm, weights, { league: game.league, sport: lg.sport, final: false, live: true, context: m.context, game, bonus: B.bonus });
  // Watch-now reason first.
  if (st.reason) reasons.push({ key: 'now', text: st.reason, tone: '+', score: 1 });
  for (const f of st.facts.slice(0, 1)) reasons.push({ key: 'pressure', text: f, tone: '+', score: 0.3 });
  if (st.garbage) reasons.push({ key: 'garbage', text: 'Big lead: little left to decide', tone: '-', score: 0.6 });
  return {
    state: 'live', value, reasons, m, misses,
    extra: {
      components: Object.fromEntries(SHOWN.filter((k) => B.norm[k] != null && !X.live.pending.includes(k)).map((k) => [k, +B.norm[k].toFixed(3)])),
      pending: [...X.live.pending],
      raw: +B.raw.toFixed(4),
      banked: Math.round(B.value),
      inGame: Math.round(mix.value),
      liveCore: Math.round(mix.core),
      suspense: Math.round(mix.sAdj),
      suspenseRaw: +sRaw.toFixed(3),
      pressure: Math.round(st.pressure),
      pressurePoints: Math.round(mix.nudge),
      garbage: st.garbage,
      li: st.li,
      now: st.reason,
      bonus: { ot: null, upset: null, novelty: Math.round(B.bonus.novelty) },
      stakes: B.stakes,
      provisional: !!cal?.provisional,
    },
  };
}
