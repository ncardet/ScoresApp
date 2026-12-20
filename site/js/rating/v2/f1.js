// F1 under excitement model v2.
//   Final: the v5 race components (on-track lead changes, passes, the fight for the win,
//          neutralisations, recovery depth) with the v2 bonuses: winning margin under 1 s +15,
//          under 0.25 s +25; each safety car / red flag in the final third +3 (max +9); a title
//          decider's swing in championship chances up to +15.
//   Live:  banked so far (pending: the margin and title bonuses) + suspense from the leader's win
//          chance (gap to 2nd, laps left, safety-car chance) + pressure (cars within a second in
//          the top five, safety car / VSC out, rain), mixed as for team sports.
// Live needs OpenF1 to serve laps during the race. When it doesn't, the prediction is shown
// (marked pending) and the race is rated once its laps are published.

import { measureF1, f1Reasons } from '../f1.js';
import { normCdf } from '../wp.js';
import { liveBlend } from '../../predict/index.js';
import { R2, XCFG as X } from './profile.js';
import { leverage } from './suspense.js';
import { suspenseScore } from './suspense.js';
import { liveMix } from './index.js';

const F = X.f1;
const P = X.pressure.f1;

/** Championship chance of the pre-race points leader, before the race (simple normal model). */
function titleSwing(stakes) {
  if (!stakes || stakes.remaining !== 1 || stakes.gap == null || stakes.gap > 26) return 0;
  const before = normCdf(stakes.gap / 18);
  // Once the decider is in the standings the champion is known: the swing is how far the
  // pre-race leader's chance moved. Before that, half the uncertainty counts.
  if (!stakes.champion) return 2 * before * (1 - before);
  return Math.abs((stakes.champion === stakes.leader ? 1 : 0) - before);
}

/** Leader's win chance: gap to 2nd vs laps left, with the chance a safety car wipes the gap. */
export function leaderWp(gap, lapsLeft) {
  if (lapsLeft <= 0) return gap > 0 ? 1 : 0.5;
  const pSc = 1 - (1 - F.leaderWp.safetyCarPerLap) ** lapsLeft;
  const sd = F.leaderWp.baseSd * Math.sqrt(lapsLeft);
  const clean = normCdf((gap + F.leaderWp.secondsPerLapEdge * 0) / sd);
  return (1 - pSc) * clean + pSc * 0.6;
}

export function rateF1V2(detail, cal, { predict, finish, f1RatingFromRaw, predicted } = {}) {
  const game = detail.game;
  if (!game.isRace) return null;
  const laps = detail.f1?.laps || [];
  if (game.state === 'pre' || !laps.length) {
    const pred = predicted || predict(game, cal);
    return pred ? { ...pred, state: game.state === 'post' ? 'predicted' : pred.state, pending: game.state !== 'pre' } : null;
  }
  const m = measureF1(detail);
  m.raw.titleSwing = titleSwing(m.facts.stakes);
  const live = game.state === 'in';
  const final = f1RatingFromRaw(m.raw, cal, m.facts.stakes, R2);
  const reasons = f1Reasons(m, final.norm);
  if (!live) {
    return finish('final', final.value, reasons, {
      model: 'v2', components: Object.fromEntries(Object.entries(final.norm).map(([k, v]) => [k, +v.toFixed(3)])),
      raw: +final.raw.toFixed(4), banked: Math.round(final.value), facts: m.facts, provisional: !!cal?.provisional,
      bonus: { margin: final.bonus.margin, lateSc: final.bonus.lateSc, title: Math.round(final.bonus.title || 0) },
    });
  }
  // Live: banked without the margin / title bonuses.
  const banked = f1RatingFromRaw({ ...m.raw, margin: 99, titleSwing: 0 }, cal, m.facts.stakes, R2).value;
  const total = detail.f1.totalLaps && detail.f1.totalLaps > laps.length ? detail.f1.totalLaps : game.laps || 58;
  const last = laps.at(-1);
  const lapsLeft = Math.max(0, total - last.lap);
  const t = last.lap / total;
  const gap = last.gap12 ?? 5;
  const wp = leaderWp(gap, lapsLeft);
  let raw = 4 * wp * (1 - wp) * leverage(t);
  const ev = detail.f1.control?.events || [];
  const recent = ev.filter((e) => e.lap != null && e.lap >= last.lap - 1);
  const scOut = recent.some((e) => /SC|VSC|Red flag/.test(e.type)) && !recent.some((e) => e.type === 'Clear');
  const rain = recent.some((e) => e.type === 'Rain');
  const decider = m.facts.stakes?.remaining === 1 && m.facts.stakes.gap <= 26;
  if ((gap < F.suspense.gapSeconds && t >= 1 - F.suspense.finalShare) || rain || decider) raw *= 1.15;
  const S = suspenseScore(raw, 'racing');
  let pressure = 0;
  const facts = [];
  const close = (last.gaps || []).filter((g) => g < 1).length;
  if (close) { pressure += P.closeCarsTop5 * close; facts.push(`${close} battle${close > 1 ? 's' : ''} inside a second in the top five`); }
  if (scOut) { pressure += P.safetyCar; facts.push('Safety car out'); }
  if (rain) { pressure += P.rain; facts.push('Rain reported'); }
  const mix = liveMix({ banked, suspense: S, pressure: Math.min(100, pressure), garbage: false, stakes: decider ? 1.3 : 1, league: 'f1' });
  const value = liveBlend(predicted?.value ?? predict(game, cal)?.value ?? 50, mix.value, t);
  const now = gap < F.suspense.gapSeconds && lapsLeft <= Math.ceil(total * F.suspense.finalShare)
    ? `Gap ${gap.toFixed(1)} s with ${lapsLeft} laps left` : scOut ? `Safety car · ${lapsLeft} laps left` : '';
  if (now) reasons.push({ text: now, tone: '+', score: 1 });
  for (const f of facts.slice(0, 1)) reasons.push({ text: f, tone: '+', score: 0.3 });
  return finish('live', value, reasons, {
    model: 'v2', banked: Math.round(banked), suspense: Math.round(mix.sAdj), pressure: Math.round(pressure),
    pressurePoints: Math.round(mix.nudge), pending: ['margin', 'title'], now, facts: m.facts, provisional: true,
    components: Object.fromEntries(Object.entries(final.norm).map(([k, v]) => [k, +v.toFixed(3)])),
  });
}
